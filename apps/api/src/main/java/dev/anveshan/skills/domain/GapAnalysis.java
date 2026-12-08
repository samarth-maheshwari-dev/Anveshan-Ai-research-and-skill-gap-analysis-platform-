package dev.anveshan.skills.domain;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * Gap table and readiness of one target role (PRD K.3 step 4, K-FR-23, TECHSPEC §14.6). Pure and deterministic: the
 * verified level comes from {@link SkillLevel}, never from the model or the user's own rating.
 */
public final class GapAnalysis {

	/** PRD K.3: Strong ✅ / Developing 🟡 / Unverified ❓ / Missing ❌. */
	public enum Category {
		/** Verified at or above the required level. */
		STRONG,
		/** Verified, but below the required level. */
		DEVELOPING,
		/** Claimed (resume), self-rated or a soft skill — no proof of a level. */
		UNVERIFIED,
		/** Nothing at all yet. */
		MISSING
	}

	/**
	 * One required skill as the gap needs it.
	 *
	 * @param verifiedLevel level from evidence, null when nothing proves one
	 * @param claimed       on the user's resume
	 * @param selfRating    1–5, null when not rated
	 */
	public record Skill(UUID id, boolean soft, int requiredLevel, int priority, Integer verifiedLevel, boolean claimed,
			Integer selfRating) {
	}

	/** {@code gap} = required − verified (0 when met; the whole required level when nothing is verified). */
	public record Row(UUID skillId, Category category, int gap) {
	}

	/**
	 * {@code percent} 0–100; {@code proven} skills at the required level out of {@code counted} skills that can be
	 * proven (soft skills are self-reported only and not counted, D-126).
	 */
	public record Readiness(int percent, int proven, int counted) {
	}

	private GapAnalysis() {
	}

	public static Category category(Skill s) {
		if (s.verifiedLevel() != null) {
			return s.verifiedLevel() >= s.requiredLevel() ? Category.STRONG : Category.DEVELOPING;
		}
		return s.soft() || s.claimed() || s.selfRating() != null ? Category.UNVERIFIED : Category.MISSING;
	}

	public static int gap(Skill s) {
		return Math.max(0, s.requiredLevel() - (s.verifiedLevel() == null ? 0 : s.verifiedLevel()));
	}

	/**
	 * Every skill with its category and gap, biggest priority × gap first, then higher priority; soft skills last
	 * because proof can't close them. Ties keep the input order (stable sort).
	 */
	public static List<Row> rows(List<Skill> skills) {
		return skills.stream()
				.sorted(Comparator.comparing(Skill::soft)
						.thenComparing(Comparator.comparingInt((Skill s) -> s.priority() * gap(s)).reversed())
						.thenComparing(Comparator.comparingInt(Skill::priority).reversed()))
				.map(s -> new Row(s.id(), category(s), gap(s))).toList();
	}

	/** K-FR-23: Σ priority over skills verified ≥ required ÷ Σ priority × 100, rounded. */
	public static Readiness readiness(List<Skill> skills) {
		List<Skill> counted = skills.stream().filter(s -> !s.soft()).toList();
		int total = counted.stream().mapToInt(Skill::priority).sum();
		List<Skill> proven = counted.stream().filter(s -> category(s) == Category.STRONG).toList();
		int met = proven.stream().mapToInt(Skill::priority).sum();
		int percent = total == 0 ? 0 : (int) Math.round(100.0 * met / total);
		return new Readiness(percent, proven.size(), counted.size());
	}

}
