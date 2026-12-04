package dev.anveshan.skills.domain;

import java.text.Normalizer;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure skill-name rules (TECHSPEC §14.1 step 3). {@link #key} turns a name into a comparison key: lower case,
 * {@code ++ → pp}, {@code # → sharp}, punctuation and spaces removed, a trailing version dropped — so "springboot",
 * "Spring-Boot" and "spring boot 3" share the key {@code springboot}. {@link #similarity} is trigram similarity
 * (same idea as pg_trgm) for the fuzzy step.
 */
public final class SkillNames {

	/** A trailing version: "spring boot 3", "java 17", "python 3.12", "vue v3". */
	private static final Pattern TRAILING_VERSION = Pattern.compile("\\s*\\bv?\\d+(\\.\\d+)*\\+?$");

	private static final Pattern NOT_ALNUM = Pattern.compile("[^a-z0-9]");

	/** K-FR-21 helper: words that make a new, unknown skill non-technical (editable later). */
	private static final List<String> SOFT_WORDS = List.of("communication", "teamwork", "leadership", "collaboration",
			"presentation", "negotiation", "management", "mentoring", "empathy", "adaptability", "time management",
			"public speaking", "interpersonal", "stakeholder", "ownership", "attitude", "creativity", "critical thinking");

	private SkillNames() {
	}

	public static String key(String name) {
		if (name == null) {
			return "";
		}
		String s = Normalizer.normalize(name, Normalizer.Form.NFKC).strip().toLowerCase(Locale.ROOT);
		s = s.replace("c++", "cpp").replace("c#", "csharp").replace("f#", "fsharp");
		String withoutVersion = TRAILING_VERSION.matcher(s).replaceFirst("");
		if (!NOT_ALNUM.matcher(withoutVersion).replaceAll("").isEmpty()) {
			s = withoutVersion; // never strip a name down to nothing ("3D" stays, "C 99" → "c")
		}
		return NOT_ALNUM.matcher(s).replaceAll("");
	}

	/** Display form of a new skill: trimmed, inner spaces collapsed, at most 80 characters. */
	public static String display(String name) {
		String s = name == null ? "" : name.strip().replaceAll("\\s+", " ");
		return s.length() > 80 ? s.substring(0, 80).strip() : s;
	}

	/** Trigram similarity of two keys, 0..1 (|A∩B| / |A∪B| over padded 3-grams). */
	public static double similarity(String a, String b) {
		Set<String> ta = trigrams(a);
		Set<String> tb = trigrams(b);
		if (ta.isEmpty() || tb.isEmpty()) {
			return 0;
		}
		Set<String> both = new HashSet<>(ta);
		both.retainAll(tb);
		int union = ta.size() + tb.size() - both.size();
		return (double) both.size() / union;
	}

	private static Set<String> trigrams(String key) {
		Set<String> out = new HashSet<>();
		if (key == null || key.isEmpty()) {
			return out;
		}
		String padded = "  " + key + " ";
		for (int i = 0; i + 3 <= padded.length(); i++) {
			out.add(padded.substring(i, i + 3));
		}
		return out;
	}

	/** A small keyword rule: soft-skill words → not technical. */
	public static boolean looksSoft(String name) {
		String s = name == null ? "" : name.toLowerCase(Locale.ROOT);
		return SOFT_WORDS.stream().anyMatch(s::contains);
	}

	/** A catalog entry for {@link #match}. */
	public record Named(java.util.UUID id, String name, List<String> aliases) {
	}

	/** Fuzzy step threshold (TECHSPEC §14.1: trigram similarity ≥ 0.8). */
	public static final double FUZZY = 0.8;

	/**
	 * Finds the catalog skill a raw name means: exact name key → alias key → trigram similarity ≥ 0.8 (best wins).
	 * Empty → the caller adds a new skill.
	 */
	public static java.util.Optional<java.util.UUID> match(String raw, List<Named> catalog) {
		String k = key(raw);
		if (k.isEmpty()) {
			return java.util.Optional.empty();
		}
		for (Named n : catalog) {
			if (key(n.name()).equals(k)) {
				return java.util.Optional.of(n.id());
			}
		}
		for (Named n : catalog) {
			if (n.aliases().stream().anyMatch(a -> key(a).equals(k))) {
				return java.util.Optional.of(n.id());
			}
		}
		java.util.UUID best = null;
		double bestScore = 0;
		for (Named n : catalog) {
			double score = similarity(k, key(n.name()));
			for (String a : n.aliases()) {
				score = Math.max(score, similarity(k, key(a)));
			}
			if (score >= FUZZY && score > bestScore) {
				best = n.id();
				bestScore = score;
			}
		}
		return java.util.Optional.ofNullable(best);
	}

}
