package dev.anveshan.skills.domain;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds catalog skills named in a resume's text — by code, no LLM (token diet, RULES §8). Names and aliases match
 * as whole words; very short names ("C", "R", "Go") only in a list ("Java, Go, SQL"); common English words that are
 * also aliases ("rest", "next", "spring") never match on their own.
 */
public final class ResumeMatcher {

	public record CatalogSkill(UUID id, String name, List<String> aliases) {
	}

	/** One found skill and the line it was found on (shown as the evidence's "why"). */
	public record Found(UUID skillId, String name, String line) {
	}

	private static final Set<String> COMMON_WORDS = Set.of("rest", "next", "node", "spring", "express", "testing",
			"shell", "containers", "os", "http", "authentication", "authorization", "statistics", "leadership",
			"collaboration", "networking", "concurrency", "algorithms", "unix", "vue", "mongo", "tailwind", "github",
			"gitlab", "jenkins", "ml", "dl", "ts", "js", "py", "spreadsheets", "normalization", "data structures",
			"deployment", "hosting", "render", "debugging", "auth", "prompting", "accessibility", "dns", "devtools");

	private static final String LIST_SEP = "[,;:|/•·\\-–(\\n]";

	private ResumeMatcher() {
	}

	public static List<Found> find(String text, List<CatalogSkill> catalog) {
		if (text == null || text.isBlank()) {
			return List.of();
		}
		Map<UUID, Found> found = new LinkedHashMap<>();
		for (CatalogSkill skill : catalog) {
			List<String> terms = new ArrayList<>();
			terms.add(skill.name());
			skill.aliases().stream().filter(a -> !COMMON_WORDS.contains(a.toLowerCase(Locale.ROOT))).forEach(terms::add);
			for (String term : terms) {
				Matcher m = pattern(term).matcher(text);
				if (m.find()) {
					found.putIfAbsent(skill.id(), new Found(skill.id(), skill.name(), lineAround(text, m.start())));
					break;
				}
			}
		}
		return List.copyOf(found.values());
	}

	static Pattern pattern(String term) {
		String q = Pattern.quote(term);
		if (term.length() <= 2) { // "C", "R", "Go": case-sensitive, and only as an item of a list
			return Pattern.compile("(?:^|" + LIST_SEP + ")\\s*" + q + "\\s*(?=$|[,;|/•·)\\n])", Pattern.MULTILINE);
		}
		if (COMMON_WORDS.contains(term.toLowerCase(Locale.ROOT))) { // a common-word *name* ("Express"): exact case
			return Pattern.compile("(?<![A-Za-z0-9])" + q + "(?![A-Za-z0-9])");
		}
		return Pattern.compile("(?<![A-Za-z0-9])" + q + "(?![A-Za-z0-9+#])", Pattern.CASE_INSENSITIVE);
	}

	private static String lineAround(String text, int at) {
		int start = text.lastIndexOf('\n', at) + 1;
		int end = text.indexOf('\n', at);
		String line = text.substring(start, end < 0 ? text.length() : end).strip().replaceAll("\\s+", " ");
		return line.length() > 160 ? line.substring(0, 157) + "…" : line;
	}

}
