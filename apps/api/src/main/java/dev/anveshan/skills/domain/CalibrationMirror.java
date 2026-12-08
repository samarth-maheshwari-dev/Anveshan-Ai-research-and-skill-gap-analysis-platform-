package dev.anveshan.skills.domain;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Calibration mirror (PRD K-FR-17): the user's own rating next to what the evidence says. "You rated Docker 4/5,
 * evidence —. You rated SQL 2/5, evidence says 3. You overrate backend, underrate data." Pure, no model.
 */
public final class CalibrationMirror {

	public enum Verdict {
		/** Rated higher than the evidence shows. */
		OVERRATED,
		/** Evidence shows more than the user believes. */
		UNDERRATED,
		/** No evidence yet — neither right nor wrong. */
		NO_EVIDENCE,
		MATCHED
	}

	/** A self-rated, non-soft skill. {@code verifiedLevel} null = no level proven. */
	public record Input(UUID skillId, String name, String category, int selfRating, Integer verifiedLevel) {
	}

	public record Entry(UUID skillId, String name, String category, int selfRating, Integer verifiedLevel,
			Verdict verdict) {
	}

	/** Categories (skill catalog categories, sorted) where the user is off by at least one level on average. */
	public record Summary(List<Entry> entries, List<String> overratedCategories, List<String> underratedCategories) {
	}

	private CalibrationMirror() {
	}

	public static Summary compare(List<Input> inputs) {
		List<Entry> entries = inputs.stream()
				.map(i -> new Entry(i.skillId(), i.name(), i.category(), i.selfRating(), i.verifiedLevel(),
						verdict(i)))
				.sorted(Comparator.comparingInt((Entry e) -> e.verdict().ordinal())
						.thenComparing(Comparator.comparingInt(CalibrationMirror::distance).reversed()))
				.toList();
		Map<String, Double> meanDiff = new TreeMap<>(entries.stream().filter(e -> e.verifiedLevel() != null)
				.collect(Collectors.groupingBy(e -> e.category() == null ? "OTHER" : e.category(),
						Collectors.averagingInt(e -> e.selfRating() - e.verifiedLevel()))));
		List<String> over = meanDiff.entrySet().stream().filter(e -> e.getValue() >= 1).map(Map.Entry::getKey)
				.toList();
		List<String> under = meanDiff.entrySet().stream().filter(e -> e.getValue() <= -1).map(Map.Entry::getKey)
				.toList();
		return new Summary(entries, over, under);
	}

	private static Verdict verdict(Input i) {
		if (i.verifiedLevel() == null) {
			return Verdict.NO_EVIDENCE;
		}
		int d = i.selfRating() - i.verifiedLevel();
		return d > 0 ? Verdict.OVERRATED : d < 0 ? Verdict.UNDERRATED : Verdict.MATCHED;
	}

	/** How far off: the level gap, or the self-rating itself when nothing is proven (a 5 with no proof first). */
	private static int distance(Entry e) {
		return e.verifiedLevel() == null ? e.selfRating() : Math.abs(e.selfRating() - e.verifiedLevel());
	}

}
