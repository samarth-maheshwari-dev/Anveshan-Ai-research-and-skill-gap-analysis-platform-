package dev.anveshan.skills.app;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import dev.anveshan.llm.api.CallContext;
import dev.anveshan.llm.api.LlmGateway;
import dev.anveshan.llm.api.TaskSlot;
import dev.anveshan.skills.domain.RoleKeys;
import dev.anveshan.skills.domain.SkillNames;
import dev.anveshan.skills.infra.SkillPrompts;
import dev.anveshan.skills.infra.SkillStore;
import dev.anveshan.skills.infra.SkillStore.TargetSkillRow;
import dev.anveshan.sources.api.ClaimLibrary;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * TECHSPEC §14.1 step 2: the Career Roadmap run's verified claims → required skills, in ONE EXTRACT call (token
 * diet). The model only names skills and points at findings; ids, normalization and de-duplication are code.
 * Skills without a finding are kept but marked (D-124): research-backed ones carry ≥ 1 claim (T-21-02).
 */
@Component
class RequiredSkillExtractor {

	private static final Logger log = LoggerFactory.getLogger(RequiredSkillExtractor.class);

	static final String PROMPT = "skills-required";
	static final int PROMPT_VERSION = 3;
	static final int MAX_SKILLS = 35;
	static final int MAX_FINDINGS = 60;
	static final int MAX_FINDING_CHARS = 300;

	record Output(@NotNull @Size(max = 40) List<@Valid Item> skills) {
	}

	record Item(@NotBlank @Size(max = 80) String name, @Size(max = 20) String category,
			@Min(1) @Max(5) int requiredLevel, @Min(1) @Max(5) int priority, @Size(max = 200) String description,
			@Size(max = 8) List<@NotBlank @Size(max = 80) String> topics,
			@Size(max = 5) List<@NotBlank @Size(max = 80) String> requires,
			@NotNull @Size(max = 12) List<@NotBlank @Size(max = 8) String> claims) {

		/** Name, level, priority and findings only (no catalog details). */
		Item(String name, int requiredLevel, int priority, List<String> claims) {
			this(name, null, requiredLevel, priority, null, List.of(), List.of(), claims);
		}

	}

	/** Blueprints are reused for this long, then rebuilt from a fresh run (D-125). */
	static final java.time.Duration BLUEPRINT_FRESH = java.time.Duration.ofDays(60);

	/** The cache key of a role: "Sr. HR Manager" and "hr manager" share one blueprint. */
	static String roleKey(String role) {
		return SkillNames.key(role);
	}

	/** Thrown when the run has nothing to extract from; the message is shown to the user. */
	static class NothingToExtractException extends RuntimeException {

		NothingToExtractException(String message) {
			super(message);
		}

	}

	private final LlmGateway gateway;
	private final SkillPrompts prompts;
	private final ClaimLibrary claims;
	private final SkillCatalog catalog;
	private final SkillStore store;
	private final java.time.Clock clock;

	RequiredSkillExtractor(LlmGateway gateway, SkillPrompts prompts, ClaimLibrary claims, SkillCatalog catalog,
			SkillStore store, java.time.Clock clock) {
		this.clock = clock;
		this.gateway = gateway;
		this.prompts = prompts;
		this.claims = claims;
		this.catalog = catalog;
		this.store = store;
	}

	/**
	 * Extracts and saves the target's required skills; returns how many were saved. Research-backed skills
	 * (≥ 1 finding) are RESEARCH; the role's seeded baseline fills in ROLE_BASELINE; skills only the model's
	 * general knowledge adds are GENERAL — shown as "AI suggested, not in the sources" (D-124).
	 */
	int extract(UUID owner, UUID targetId, String roleName, UUID runId) {
		List<ClaimLibrary.ReportClaim> findings = findings(runId);
		Map<String, UUID> alias = new LinkedHashMap<>();
		StringBuilder text = new StringBuilder();
		for (int i = 0; i < findings.size(); i++) {
			String a = "F" + (i + 1);
			alias.put(a, findings.get(i).id());
			String t = findings.get(i).text().strip();
			t = t.length() > MAX_FINDING_CHARS ? t.substring(0, MAX_FINDING_CHARS) : t;
			text.append("<finding id=\"").append(a).append("\">").append(t.replace("<", "‹")).append("</finding>\n");
		}
		if (findings.isEmpty()) {
			text.append("(The research found no usable findings — use general knowledge of the role.)\n");
		}
		var prompt = prompts.load(PROMPT, PROMPT_VERSION, Map.of("role", roleName, "findings", text.toString()), 0.1,
				8192);
		Output out = gateway.call(owner, TaskSlot.EXTRACT, prompt, Output.class, new CallContext(runId, null)).value();

		List<SkillNames.Named> known = new ArrayList<>(catalog.named());
		Map<UUID, Merged> merged = new LinkedHashMap<>();
		Map<String, UUID> resolved = new LinkedHashMap<>();
		for (Item item : out.skills()) {
			Set<UUID> ids = new LinkedHashSet<>();
			for (String c : item.claims()) {
				UUID id = alias.get(c.strip().toUpperCase(java.util.Locale.ROOT));
				if (id != null) {
					ids.add(id);
				}
			}
			UUID skillId = catalog.resolve(item.name(), item.category(), known);
			resolved.put(SkillNames.key(item.name()), skillId);
			store.fillSkillInfo(skillId, clip(item.description(), 200), clean(item.topics(), 6));
			merged.merge(skillId, new Merged(item.requiredLevel(), item.priority(), ids,
					ids.isEmpty() ? "GENERAL" : "RESEARCH"), Merged::plus);
		}
		// prerequisites only between skills of this list (no new skills from a "requires" name); code refuses cycles
		for (Item item : out.skills()) {
			UUID skillId = resolved.get(SkillNames.key(item.name()));
			for (String r : clean(item.requires(), 3)) {
				UUID req = resolved.get(SkillNames.key(r));
				if (req == null) {
					req = SkillNames.match(r, known).orElse(null);
				}
				if (skillId != null && req != null) {
					store.addPrerequisite(skillId, req);
				}
			}
		}
		RoleKeys.match(roleName).ifPresent(key -> {
			for (SkillStore.BaselineRow b : store.baseline(key)) {
				merged.merge(b.skillId(), new Merged(b.requiredLevel(), b.priority(), Set.of(), "ROLE_BASELINE"),
						Merged::plus);
			}
		});
		List<TargetSkillRow> rows = merged.entrySet().stream()
				.sorted((a, b) -> Integer.compare(b.getValue().priority(), a.getValue().priority()))
				.limit(MAX_SKILLS)
				.map(e -> new TargetSkillRow(e.getKey(), null, null, false, e.getValue().level(),
						e.getValue().priority(), List.copyOf(e.getValue().claims()), e.getValue().origin()))
				.toList();
		store.replaceTargetSkills(targetId, rows);
		if (!rows.isEmpty()) {
			store.saveBlueprint(roleKey(roleName), roleName, rows, clock.instant());
		}
		return rows.size();
	}

	private static String clip(String s, int max) {
		if (s == null || s.isBlank()) {
			return null;
		}
		String t = s.strip();
		return t.length() > max ? t.substring(0, max) : t;
	}

	private static List<String> clean(List<String> items, int max) {
		if (items == null) {
			return List.of();
		}
		return items.stream().filter(x -> x != null && !x.isBlank()).map(x -> clip(x, 80)).distinct().limit(max)
				.toList();
	}

	/** Verified findings (SUPPORTED / WEAK) first; all of the run's claims when too few are verified. */
	private List<ClaimLibrary.ReportClaim> findings(UUID runId) {
		List<UUID> ids = claims.runClaims(runId).stream().map(ClaimLibrary.Claim::id).toList();
		if (ids.isEmpty()) {
			return List.of();
		}
		List<ClaimLibrary.ReportClaim> all = claims.reportClaims(runId, ids);
		List<ClaimLibrary.ReportClaim> verified = all.stream()
				.filter(c -> "SUPPORTED".equals(c.label()) || "WEAK".equals(c.label())).toList();
		List<ClaimLibrary.ReportClaim> use = verified.size() >= 3 ? verified : all;
		return use.size() > MAX_FINDINGS ? use.subList(0, MAX_FINDINGS) : use;
	}

	/** Origin strength: research findings > role baseline > the model's general knowledge. */
	private record Merged(int level, int priority, Set<UUID> claims, String origin) {

		private static int rank(String origin) {
			return switch (origin) {
				case "RESEARCH" -> 3;
				case "ROLE_BASELINE" -> 2;
				default -> 1;
			};
		}

		Merged plus(Merged o) {
			Set<UUID> c = new LinkedHashSet<>(claims);
			c.addAll(o.claims);
			String best = rank(o.origin) > rank(origin) ? o.origin : origin;
			return new Merged(Math.max(level, o.level), Math.max(priority, o.priority), c, best);
		}

	}

}
