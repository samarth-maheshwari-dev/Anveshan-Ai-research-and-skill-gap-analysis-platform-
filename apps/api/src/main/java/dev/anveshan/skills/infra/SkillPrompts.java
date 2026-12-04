package dev.anveshan.skills.infra;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import dev.anveshan.llm.api.Prompt;

/** Prompt files of the skills module ({@code prompts/<name>/v<N>.st}, "=== system ===" then "=== user ==="). */
@Component
public class SkillPrompts {

	private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{([a-zA-Z]+)}}");

	public Prompt load(String name, int version, Map<String, String> values, double temperature, int maxTokens) {
		String resource = "prompts/" + name + "/v" + version + ".st";
		String text;
		try (InputStream in = SkillPrompts.class.getClassLoader().getResourceAsStream(resource)) {
			if (in == null) {
				throw new IllegalStateException("Missing prompt file " + resource);
			}
			text = new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
		}
		catch (IOException e) {
			throw new IllegalStateException("Can't read prompt " + resource, e);
		}
		int s = text.indexOf("=== system ===\n");
		int u = text.indexOf("=== user ===\n");
		if (s < 0 || u < s) {
			throw new IllegalStateException("Prompt " + resource + " needs '=== system ===' then '=== user ==='");
		}
		return new Prompt(name, version, fill(text.substring(s + 15, u).strip(), values),
				fill(text.substring(u + 13).strip(), values), temperature, maxTokens);
	}

	private static String fill(String template, Map<String, String> values) {
		Matcher m = PLACEHOLDER.matcher(template);
		StringBuilder out = new StringBuilder();
		while (m.find()) {
			String value = values.get(m.group(1));
			if (value == null) {
				throw new IllegalStateException("No value for {{" + m.group(1) + "}}");
			}
			m.appendReplacement(out, Matcher.quoteReplacement(value));
		}
		m.appendTail(out);
		return out.toString();
	}

}
