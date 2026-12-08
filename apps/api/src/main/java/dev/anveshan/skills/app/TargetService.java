package dev.anveshan.skills.app;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.stereotype.Service;

import dev.anveshan.llm.api.AllRoutesExhaustedException;
import dev.anveshan.llm.api.InvalidLlmOutputException;
import dev.anveshan.research.api.CareerResearch;
import dev.anveshan.research.api.PlanReady;
import dev.anveshan.research.api.RunCompleted;
import dev.anveshan.shared.web.ApiException;
import dev.anveshan.skills.domain.CalibrationMirror;
import dev.anveshan.skills.domain.GapAnalysis;
import dev.anveshan.skills.domain.RoadmapPlanner;
import dev.anveshan.skills.infra.SkillStore;
import dev.anveshan.sources.api.ClaimLibrary;
import dev.anveshan.skills.infra.SkillStore.EvidenceRow;
import dev.anveshan.skills.infra.SkillStore.ResultRow;
import dev.anveshan.skills.infra.SkillStore.TargetRow;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Target roles and their required skills (PRD K.1–K.3, TECHSPEC §14.1). A target starts a Career Roadmap run whose
 * plan is approved automatically; when the run completes, one EXTRACT call turns its findings into required skills.
 * Status: RESEARCHING → EXTRACTING → READY, or FAILED with a reason the user can act on (retry).
 */
@Service
public class TargetService {

	private static final Logger log = LoggerFactory.getLogger(TargetService.class);

	/** SCHEMA §3.7: at most 3 target roles per user. */
	static final int MAX_TARGETS = 3;

	/** {@code readiness}: percent 0–100 once the skill list is READY, else null (K-FR-23, B-FR-5). */
	public record TargetSummary(UUID id, String roleName, String status, String statusReason, UUID researchRunId,
			Instant createdAt, Integer readiness) {
	}

	public record SkillEvidenceView(UUID id, int rung, String sourceKind, boolean passed, Integer demonstratedLevel,
			String reasoning, Map<String, Object> ref, Instant observedAt) {
	}

	/**
	 * One required skill with what the user has for it: self-rating (null = not rated / "Not at all"), the computed
	 * result (label UNVERIFIED with no level when there is no evidence yet) and the evidence behind it.
	 */
	public record RequiredSkillView(UUID skillId, String name, String category, boolean soft, int requiredLevel,
			int priority, List<UUID> claimIds, Integer selfRating, String label, Integer verifiedLevel,
			String confidence, List<SkillEvidenceView> evidence, String origin) {
	}

	public record TargetView(UUID id, String roleName, String status, String statusReason, UUID researchRunId,
			String runStatus, Instant createdAt, List<RequiredSkillView> skills, List<RoadmapNodeView> roadmap,
			ReadinessView readiness, List<GapRowView> gap, MirrorView mirror) {
	}

	/** K-FR-23: priority-weighted share of provable skills verified at the required level (soft skills not counted). */
	public record ReadinessView(int percent, int proven, int counted) {
	}

	/**
	 * One row of the gap table (PRD K.3 step 4), biggest priority × gap first. {@code status}: STRONG, DEVELOPING,
	 * UNVERIFIED or MISSING. {@code verifiedLevel} is only ever set with ≥ 1 evidence link (AC-K3).
	 */
	public record GapRowView(UUID skillId, String name, String category, boolean soft, int requiredLevel,
			Integer verifiedLevel, String confidence, int gap, int priority, String status, boolean claimed,
			Integer selfRating, int evidenceCount) {
	}

	/** Calibration mirror (K-FR-17): self-rating vs evidence per rated skill, and where the user is off. */
	public record MirrorView(List<MirrorEntryView> entries, List<String> overratedCategories,
			List<String> underratedCategories) {
	}

	/** {@code verdict}: OVERRATED, UNDERRATED, NO_EVIDENCE or MATCHED. */
	public record MirrorEntryView(UUID skillId, String name, String category, int selfRating, Integer verifiedLevel,
			String verdict) {
	}

	/** A research finding that says why a skill is needed (the claim's own text). */
	public record FindingView(UUID claimId, String text) {
	}

	/**
	 * One box of the roadmap (TECHSPEC §14.6): its step ({@code stage}, 1 = start here), what must come first, and
	 * everything the detail panel shows. {@code progress}: DONE (verified at the needed level), STARTED (claimed or
	 * self-rated) or TODO. {@code addedAsPrerequisite}: not asked for by the research, but needed first.
	 */
	public record RoadmapNodeView(UUID skillId, String name, String category, boolean soft, int stage, int position,
			List<UUID> prerequisites, boolean addedAsPrerequisite, int requiredLevel, int priority, Integer selfRating,
			String label, Integer verifiedLevel, String progress, List<FindingView> findings, String proofTask,
			String origin, String description, List<String> topics) {
	}

	/** A prerequisite the research didn't list: "know the basics" level, below the asked-for skills. */
	static final int PREREQ_LEVEL = 2;
	static final int PREREQ_PRIORITY = 2;

	private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {
	};

	private final SkillStore store;
	private final CareerResearch research;
	private final RequiredSkillExtractor extractor;
	private final ClaimLibrary claims;
	private final JsonMapper json;
	private final Clock clock;

	TargetService(SkillStore store, CareerResearch research, RequiredSkillExtractor extractor, ClaimLibrary claims,
			JsonMapper json, Clock clock) {
		this.claims = claims;
		this.store = store;
		this.research = research;
		this.extractor = extractor;
		this.json = json;
		this.clock = clock;
	}

	/** POST /skills/targets: the target and its Career Roadmap run (uses one of today's runs). */
	public TargetSummary create(UUID owner, String roleName) {
		String role = roleName == null ? "" : roleName.strip().replaceAll("\\s+", " ");
		if (role.length() < 2 || role.length() > 120) {
			throw ApiException.badRequest("The role must be 2–120 characters.");
		}
		if (store.targetCount(owner) >= MAX_TARGETS) {
			throw ApiException.unprocessable("TARGET_LIMIT", "Too many target roles",
					"You can have up to " + MAX_TARGETS + " target roles. Delete one to add another.");
		}
		UUID id = store.insertTarget(owner, role, clock.instant());
		// D-125: someone already researched this role recently → reuse its skill list (no run, no AI call)
		var cached = store.blueprint(RequiredSkillExtractor.roleKey(role),
				clock.instant().minus(RequiredSkillExtractor.BLUEPRINT_FRESH));
		if (!cached.isEmpty()) {
			store.replaceTargetSkills(id, cached);
			store.setStatus(id, "READY", null);
			return summary(store.target(owner, id).orElseThrow());
		}
		try {
			UUID run = research.start(owner, role, id);
			store.setRun(owner, id, run);
			approveIfWaiting(owner, run);
		}
		catch (RuntimeException e) {
			store.deleteTarget(owner, id); // no run, no target: the user just tries again
			throw e;
		}
		return summary(store.target(owner, id).orElseThrow());
	}

	public List<TargetSummary> list(UUID owner) {
		Map<UUID, ResultRow> results = store.results(owner).stream()
				.collect(Collectors.toMap(ResultRow::skillId, r -> r));
		return store.targets(owner).stream().map(t -> {
			TargetRow fresh = refresh(t);
			Integer readiness = null;
			if ("READY".equals(fresh.status())) {
				readiness = GapAnalysis.readiness(store.targetSkills(fresh.id()).stream().map(s -> {
					ResultRow r = results.get(s.skillId());
					return new GapAnalysis.Skill(s.skillId(), s.soft(), s.requiredLevel(), s.priority(),
							r == null || s.soft() ? null : r.level(), false, null);
				}).toList()).percent();
			}
			return summary(fresh, readiness);
		}).toList();
	}

	public TargetView get(UUID owner, UUID id) {
		TargetRow t = refresh(store.target(owner, id).orElseThrow(ApiException::notFound));
		String runStatus = t.runId() == null ? null : research.status(owner, t.runId()).orElse(null);
		var required = store.targetSkills(t.id());
		Map<UUID, Integer> ratings = store.ratings(owner);
		Map<UUID, ResultRow> results = store.results(owner).stream()
				.collect(Collectors.toMap(ResultRow::skillId, r -> r));
		Map<UUID, List<EvidenceRow>> evidence = store
				.evidence(owner, required.stream().map(SkillStore.TargetSkillRow::skillId).toList()).stream()
				.collect(Collectors.groupingBy(EvidenceRow::skillId));
		List<RequiredSkillView> skills = required.stream().map(s -> {
			ResultRow r = results.get(s.skillId());
			return new RequiredSkillView(s.skillId(), s.name(), s.category(), s.soft(), s.requiredLevel(),
					s.priority(), s.claimIds(), ratings.get(s.skillId()), r == null ? "UNVERIFIED" : r.label(),
					r == null ? null : r.level(), r == null ? "NONE" : r.confidence(),
					evidence.getOrDefault(s.skillId(), List.of()).stream().map(this::evidenceView).toList(),
					s.origin());
		}).toList();
		return new TargetView(t.id(), t.roleName(), t.status(), t.statusReason(), t.runId(), runStatus,
				t.createdAt(), skills, roadmap(owner, skills, ratings, results), readiness(skills), gap(skills),
				mirror(skills));
	}

	// ------------------------------------------------------------------ gap, readiness, mirror (pure, by code)

	private static GapAnalysis.Skill gapInput(RequiredSkillView s) {
		boolean claimed = "CLAIMED".equals(s.label()) || s.evidence().stream().anyMatch(e -> e.rung() == 1);
		return new GapAnalysis.Skill(s.skillId(), s.soft(), s.requiredLevel(), s.priority(),
				s.soft() ? null : s.verifiedLevel(), claimed, s.selfRating());
	}

	private static ReadinessView readiness(List<RequiredSkillView> skills) {
		var r = GapAnalysis.readiness(skills.stream().map(TargetService::gapInput).toList());
		return new ReadinessView(r.percent(), r.proven(), r.counted());
	}

	private static List<GapRowView> gap(List<RequiredSkillView> skills) {
		Map<UUID, RequiredSkillView> byId = skills.stream()
				.collect(Collectors.toMap(RequiredSkillView::skillId, s -> s, (a, b) -> a));
		return GapAnalysis.rows(skills.stream().map(TargetService::gapInput).toList()).stream().map(row -> {
			RequiredSkillView s = byId.get(row.skillId());
			Integer verified = s.soft() ? null : s.verifiedLevel();
			return new GapRowView(s.skillId(), s.name(), s.category(), s.soft(), s.requiredLevel(), verified,
					s.soft() ? "NONE" : s.confidence(), row.gap(), s.priority(), row.category().name(),
					gapInput(s).claimed(), s.selfRating(), s.evidence().size());
		}).toList();
	}

	private static MirrorView mirror(List<RequiredSkillView> skills) {
		var m = CalibrationMirror.compare(skills.stream().filter(s -> !s.soft() && s.selfRating() != null)
				.map(s -> new CalibrationMirror.Input(s.skillId(), s.name(), s.category(), s.selfRating(),
						s.verifiedLevel()))
				.toList());
		return new MirrorView(
				m.entries().stream().map(e -> new MirrorEntryView(e.skillId(), e.name(), e.category(), e.selfRating(),
						e.verifiedLevel(), e.verdict().name())).toList(),
				m.overratedCategories(), m.underratedCategories());
	}

	/** The roadmap of the required skills plus their missing prerequisites — computed by code, no LLM. */
	private List<RoadmapNodeView> roadmap(UUID owner, List<RequiredSkillView> skills, Map<UUID, Integer> ratings,
			Map<UUID, ResultRow> results) {
		if (skills.isEmpty()) {
			return List.of();
		}
		Map<UUID, RequiredSkillView> nodes = new java.util.LinkedHashMap<>();
		skills.forEach(s -> nodes.put(s.skillId(), s));
		List<RoadmapPlanner.Edge> edges = new java.util.ArrayList<>();
		java.util.Set<UUID> added = new java.util.HashSet<>();
		for (String[] e : store.prerequisiteClosure(nodes.keySet())) {
			UUID skill = UUID.fromString(e[0]);
			UUID requires = UUID.fromString(e[1]);
			edges.add(new RoadmapPlanner.Edge(skill, requires));
			if (!nodes.containsKey(requires)) {
				store.skill(requires).ifPresent(sk -> {
					ResultRow r = results.get(sk.id());
					nodes.put(sk.id(), new RequiredSkillView(sk.id(), sk.name(), sk.category(), sk.soft(), PREREQ_LEVEL,
							PREREQ_PRIORITY, List.of(), ratings.get(sk.id()), r == null ? "UNVERIFIED" : r.label(),
							r == null ? null : r.level(), r == null ? "NONE" : r.confidence(), List.of(),
							"PREREQUISITE"));
					added.add(sk.id());
				});
			}
		}
		var plan = RoadmapPlanner.plan(nodes.values().stream()
				.map(n -> new RoadmapPlanner.Node(n.skillId(), n.name(), n.priority(),
						Math.max(0, n.requiredLevel() - (n.verifiedLevel() == null ? 0 : n.verifiedLevel()))))
				.toList(), edges);
		if (!plan.brokenEdges().isEmpty()) {
			log.info("skills: roadmap broke {} prerequisite cycle edge(s)", plan.brokenEdges().size());
		}
		Map<UUID, String> findingText = claims
				.claims(skills.stream().flatMap(s -> s.claimIds().stream()).distinct().toList()).stream()
				.collect(Collectors.toMap(ClaimLibrary.Claim::id, ClaimLibrary.Claim::text, (a, b) -> a));
		Map<UUID, SkillStore.SkillRow> info = store.skills(nodes.keySet());
		return plan.steps().stream().map(step -> {
			RequiredSkillView n = nodes.get(step.skillId());
			SkillStore.SkillRow sk = info.get(n.skillId());
			String progress = n.verifiedLevel() != null && n.verifiedLevel() >= n.requiredLevel() ? "DONE"
					: "CLAIMED".equals(n.label()) || "VERIFIED".equals(n.label()) || n.selfRating() != null ? "STARTED"
							: "TODO";
			List<FindingView> findings = n.claimIds().stream().filter(findingText::containsKey)
					.map(id -> new FindingView(id, findingText.get(id))).toList();
			return new RoadmapNodeView(n.skillId(), n.name(), n.category(), n.soft(), step.stage(), step.position(),
					step.prerequisites(), added.contains(n.skillId()), n.requiredLevel(), n.priority(), n.selfRating(),
					n.soft() ? "SELF_REPORTED" : n.label(), n.verifiedLevel(), progress, findings,
					RoadmapPlanner.proofTask(n.name(), n.category()), n.origin(),
					sk == null ? null : sk.description(), sk == null ? List.of() : sk.topics());
		}).toList();
	}

	public void delete(UUID owner, UUID id) {
		if (!store.deleteTarget(owner, id)) {
			throw ApiException.notFound();
		}
	}

	/**
	 * A FAILED or READY target tries again: when its run completed, only the extraction is repeated (one AI call, no
	 * new run — also "Refresh skill list" after a better prompt); otherwise a new Career Roadmap run starts.
	 */
	public TargetSummary retry(UUID owner, UUID id) {
		TargetRow t = refresh(store.target(owner, id).orElseThrow(ApiException::notFound));
		if (!"FAILED".equals(t.status()) && !"READY".equals(t.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "TARGET_NOT_FAILED", "Nothing to retry",
					"This target is still being researched.");
		}
		boolean runDone = t.runId() != null
				&& research.status(owner, t.runId()).map("COMPLETED"::equals).orElse(false);
		if (runDone) {
			if (store.moveStatus(t.id(), t.status(), "EXTRACTING")) {
				extract(t);
			}
		}
		else {
			// FAILED, or READY from a shared blueprint / a deleted run: research the role again (fresh trends)
			UUID run = research.start(owner, t.roleName(), t.id());
			store.setRun(owner, t.id(), run);
			store.setStatus(t.id(), "RESEARCHING", null);
			approveIfWaiting(owner, run);
		}
		return summary(store.target(owner, id).orElseThrow());
	}

	// ------------------------------------------------------------------ research events

	/** Target runs skip Plan Review (TECHSPEC §14.1: "auto-approved plan"). */
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void on(PlanReady e) {
		background.execute(() -> planReady(e));
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	void on(RunCompleted e) {
		background.execute(() -> runCompleted(e));
	}

	/**
	 * Listener work runs on its own (virtual) thread after the research transaction committed: its writes get their
	 * own transactions, and the research worker isn't held up by an LLM call.
	 */
	private final java.util.concurrent.Executor background = java.util.concurrent.Executors
			.newVirtualThreadPerTaskExecutor();

	void planReady(PlanReady e) {
		if (store.targetForRun(e.ownerId(), e.runId()).isEmpty()) {
			return;
		}
		try {
			research.approvePlan(e.ownerId(), e.runId());
		}
		catch (RuntimeException ex) {
			// e.g. too many runs at once: the plan waits; the user can approve it from the run page
			store.targetForRun(e.ownerId(), e.runId()).ifPresent(t -> store.setStatus(t.id(), "RESEARCHING",
					"The research plan is waiting for you to start it."));
			log.info("skills: plan of run {} not auto-approved: {}", e.runId(), ex.getClass().getSimpleName());
		}
	}

	void runCompleted(RunCompleted e) {
		store.targetForRun(e.ownerId(), e.runId()).ifPresent(t -> {
			if (store.moveStatus(t.id(), "RESEARCHING", "EXTRACTING")) {
				extract(t);
			}
		});
	}

	private void extract(TargetRow t) {
		try {
			int n = extractor.extract(t.ownerId(), t.id(), t.roleName(), t.runId());
			store.setStatus(t.id(), n == 0 ? "FAILED" : "READY",
					n == 0 ? "No required skills could be linked to the research findings. Try again." : null);
		}
		catch (RequiredSkillExtractor.NothingToExtractException ex) {
			store.setStatus(t.id(), "FAILED", ex.getMessage() + " Try again.");
		}
		catch (AllRoutesExhaustedException ex) {
			store.setStatus(t.id(), "FAILED", "The AI is busy right now. Try again in a few minutes.");
		}
		catch (InvalidLlmOutputException ex) {
			store.setStatus(t.id(), "FAILED", "The AI's answer could not be used. Try again.");
		}
		catch (RuntimeException ex) {
			log.warn("skills: extraction failed for target {}: {}", t.id(), ex.getClass().getSimpleName());
			store.setStatus(t.id(), "FAILED", "Reading the findings failed. Try again.");
		}
	}

	// ------------------------------------------------------------------ helpers

	/** The plan may have become ready before the target knew its run (PlanReady then found no target). */
	private void approveIfWaiting(UUID owner, UUID run) {
		try {
			research.approvePlan(owner, run);
		}
		catch (RuntimeException ex) {
			log.info("skills: plan of run {} not auto-approved: {}", run, ex.getClass().getSimpleName());
		}
	}

	/** A RESEARCHING target whose run failed, was cancelled or deleted is FAILED (no event tells us). */
	private TargetRow refresh(TargetRow t) {
		if (!"RESEARCHING".equals(t.status())) {
			return t;
		}
		Optional<String> run = t.runId() == null ? Optional.empty() : research.status(t.ownerId(), t.runId());
		String reason = run.isEmpty() ? "The research for this role was deleted."
				: switch (run.get()) {
					case "FAILED" -> "The research for this role failed.";
					case "CANCELLED" -> "The research for this role was cancelled.";
					default -> null;
				};
		if (reason == null) {
			return t;
		}
		store.setStatus(t.id(), "FAILED", reason + " Try again.");
		return store.target(t.ownerId(), t.id()).orElse(t);
	}

	private static TargetSummary summary(TargetRow t) {
		return summary(t, null);
	}

	private static TargetSummary summary(TargetRow t, Integer readiness) {
		return new TargetSummary(t.id(), t.roleName(), t.status(), t.statusReason(), t.runId(), t.createdAt(),
				readiness);
	}

	private SkillEvidenceView evidenceView(EvidenceRow e) {
		return new SkillEvidenceView(e.id(), e.rung(), e.sourceKind(), e.passed(), e.demonstratedLevel(), e.reasoning(),
				json.readValue(e.refJson(), MAP), e.observedAt());
	}

}
