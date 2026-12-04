package dev.anveshan.skills.domain;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Which seeded role baseline (if any) a typed role matches — keywords, no LLM. Full stack is checked first, so
 * "MERN full stack developer" isn't mistaken for a frontend role.
 */
public final class RoleKeys {

	private static final Pattern FULL_STACK = Pattern.compile("full\\s*-?\\s*stack|\\bmern\\b|\\bmean\\b|\\bmevn\\b");

	private static final Pattern FRONTEND = Pattern
			.compile("front\\s*-?\\s*end|\\bui developer|react developer|angular developer|vue developer|web designer");

	private static final Pattern BACKEND = Pattern.compile(
			"back\\s*-?\\s*end|\\bapi developer|server[- ]side|java developer|spring|node(\\.?js)? developer|django developer|python developer|golang developer|\\bsde\\b|software (developer|engineer)");

	private static final Pattern DATA_ANALYST = Pattern
			.compile("data analyst|business analyst|\\bbi (developer|analyst)|analytics|power bi developer");

	private RoleKeys() {
	}

	public static Optional<String> match(String role) {
		String r = role == null ? "" : role.toLowerCase(Locale.ROOT);
		if (FULL_STACK.matcher(r).find()) {
			return Optional.of("FULL_STACK");
		}
		if (FRONTEND.matcher(r).find()) {
			return Optional.of("FRONTEND");
		}
		if (DATA_ANALYST.matcher(r).find()) {
			return Optional.of("DATA_ANALYST");
		}
		if (BACKEND.matcher(r).find()) {
			return Optional.of("BACKEND");
		}
		return Optional.empty();
	}

}
