package dev.anveshan.skills.app;

import java.time.Clock;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.anveshan.shared.web.ApiException;
import dev.anveshan.skills.domain.ResumeMatcher;
import dev.anveshan.skills.infra.SkillStore;
import dev.anveshan.sources.api.DocumentText;
import tools.jackson.databind.json.JsonMapper;

/**
 * What the user says about themselves (PRD K.2): self-ratings 1–5 ("Not at all" = no row, SCHEMA §13 S-8) and a
 * resume → rung-1 evidence, "Claimed, not verified". The resume is read by code (no LLM) and not stored: only the
 * matched line of each skill is kept as the evidence's reason.
 */
@Service
public class ProfileService {

	public record FoundSkill(UUID skillId, String name, String line) {
	}

	public record ResumeResult(String fileName, List<FoundSkill> skills) {
	}

	static final int MAX_RESUME_BYTES = 5 * 1024 * 1024;

	private final SkillStore store;
	private final ResultService results;
	private final DocumentText documents;
	private final JsonMapper json;
	private final Clock clock;

	ProfileService(SkillStore store, ResultService results, DocumentText documents, JsonMapper json, Clock clock) {
		this.store = store;
		this.results = results;
		this.documents = documents;
		this.json = json;
		this.clock = clock;
	}

	/** T-21-03: 1–5 only; anything else is a 400. */
	@Transactional
	public void rate(UUID owner, UUID skillId, Integer rating) {
		if (rating == null || rating < 1 || rating > 5) {
			throw ApiException.badRequest("A rating is 1–5. Choose \"Not at all\" to remove it.");
		}
		store.skill(skillId).orElseThrow(ApiException::notFound);
		store.upsertRating(owner, skillId, rating, clock.instant());
	}

	/** "Not at all": the rating row is removed (the mirror shows "—"). */
	@Transactional
	public void clearRating(UUID owner, UUID skillId) {
		store.skill(skillId).orElseThrow(ApiException::notFound);
		store.deleteRating(owner, skillId);
	}

	/** A new resume replaces the previous one's evidence. */
	@Transactional
	public ResumeResult uploadResume(UUID owner, String fileName, String contentType, byte[] bytes) {
		if (bytes == null || bytes.length == 0) {
			throw ApiException.badRequest("The file is empty.");
		}
		if (bytes.length > MAX_RESUME_BYTES) {
			throw ApiException.badRequest("The resume must be 5 MB or smaller.");
		}
		String name = fileName == null || fileName.isBlank() ? "resume" : fileName.strip();
		name = name.length() > 120 ? name.substring(0, 120) : name;
		String text = switch (documents.read(bytes, contentType, name)) {
			case DocumentText.Text t -> t.text();
			case DocumentText.Unreadable u -> throw ApiException.badRequest(u.reason());
		};
		var catalog = store.catalog().stream()
				.map(s -> new ResumeMatcher.CatalogSkill(s.id(), s.name(), s.aliases())).toList();
		List<ResumeMatcher.Found> found = ResumeMatcher.find(text, catalog);

		Set<UUID> touched = new LinkedHashSet<>(store.deleteEvidence(owner, "RESUME"));
		for (ResumeMatcher.Found f : found) {
			String ref = json.writeValueAsString(Map.of("file", name, "line", f.line()));
			store.insertEvidence(owner, f.skillId(), 1, null, true, "RESUME", ref,
					"Listed on your resume: \u201c" + f.line() + "\u201d", clock.instant());
			touched.add(f.skillId());
		}
		results.recompute(owner, touched);
		return new ResumeResult(name,
				found.stream().map(f -> new FoundSkill(f.skillId(), f.name(), f.line())).toList());
	}

	@Transactional
	public void deleteResume(UUID owner) {
		results.recompute(owner, new LinkedHashSet<>(store.deleteEvidence(owner, "RESUME")));
	}

}
