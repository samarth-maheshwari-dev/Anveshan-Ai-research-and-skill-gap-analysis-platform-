package dev.anveshan.skills.domain;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.OptionalInt;
import java.util.UUID;
import java.util.function.ToDoubleFunction;

/**
 * Level + label + confidence of one skill from its evidence (TECHSPEC §14.5, RULES L12). Pure and deterministic:
 * code decides, never the model. Soft skills are always {@code SELF_REPORTED} (K-FR-19).
 */
public final class SkillLevel {

	public enum Label {
		VERIFIED, CLAIMED, UNVERIFIED, SELF_REPORTED
	}

	public enum Confidence {
		HIGH, MEDIUM, LOW, NONE
	}

	/** One evidence row as the formula needs it. */
	public record Evidence(UUID id, int rung, Integer demonstratedLevel, boolean passed, String criticalGap,
			Instant observedAt) {
	}

	public record Result(Integer level, Label label, Confidence confidence, List<UUID> evidenceIds) {
	}

	/** Weights per rung (index = rung) and confidence cut-offs; values live in config (P24 tunes them). */
	public record Thresholds(double[] weights, double minEffectiveWeight, double high, double medium) {

		public static Thresholds defaults() {
			return new Thresholds(new double[] { 0, 0.2, 0.6, 0.8, 0.9, 1.0 }, 0.5, 1.5, 0.8);
		}

		double weight(int rung) {
			return rung >= 0 && rung < weights.length ? weights[rung] : 0;
		}

	}

	private SkillLevel() {
	}

	public static Result compute(List<Evidence> ev, boolean soft, Instant now, Thresholds t) {
		if (soft) {
			return new Result(null, Label.SELF_REPORTED, Confidence.NONE, ids(ev));
		}
		List<Evidence> passed = ev.stream().filter(Evidence::passed).toList();
		if (passed.isEmpty() || passed.stream().allMatch(e -> e.rung() == 1)) {
			boolean claimed = ev.stream().anyMatch(e -> e.rung() == 1);
			return new Result(null, claimed ? Label.CLAIMED : Label.UNVERIFIED, Confidence.NONE, ids(ev));
		}
		ToDoubleFunction<Evidence> eff = e -> t.weight(e.rung()) * decay(e.observedAt(), now);
		OptionalInt level = passed.stream()
				.filter(e -> e.demonstratedLevel() != null && eff.applyAsDouble(e) >= t.minEffectiveWeight())
				.mapToInt(Evidence::demonstratedLevel).max();
		if (level.isEmpty()) {
			return new Result(null, Label.UNVERIFIED, Confidence.LOW, ids(passed));
		}
		int lvl = level.getAsInt();
		if (ev.stream().anyMatch(e -> e.criticalGap() != null)) {
			lvl = Math.min(lvl, 2); // defense cap
		}
		int finalLvl = lvl;
		List<Evidence> supporting = passed.stream()
				.filter(e -> e.demonstratedLevel() != null && e.demonstratedLevel() >= finalLvl).toList();
		double score = supporting.stream().mapToDouble(eff).sum();
		long types = supporting.stream().map(Evidence::rung).distinct().count();
		Confidence c = score >= t.high() && types >= 2 ? Confidence.HIGH
				: score >= t.medium() ? Confidence.MEDIUM : score > 0 ? Confidence.LOW : Confidence.NONE;
		return new Result(finalLvl, Label.VERIFIED, c, ids(supporting));
	}

	/** 1.0 up to 6 months, then −0.05 per month, never below 0.4. */
	public static double decay(Instant observed, Instant now) {
		long months = ChronoUnit.DAYS.between(observed, now) / 30;
		return months <= 6 ? 1.0 : Math.max(0.4, 1 - (months - 6) * 0.05);
	}

	private static List<UUID> ids(List<Evidence> ev) {
		return ev.stream().map(Evidence::id).toList();
	}

}
