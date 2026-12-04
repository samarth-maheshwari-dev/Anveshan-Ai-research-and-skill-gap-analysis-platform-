package dev.anveshan.sources.api;

/**
 * Plain text of a user's file (PDF, Markdown, text) with the same cleaning as uploads — without saving it as a
 * source. Used for resumes (Skill Proof Engine rung 1): the text is read, matched and thrown away.
 */
public interface DocumentText {

	sealed interface Result permits Text, Unreadable {
	}

	record Text(String text) implements Result {
	}

	/** {@code reason} is safe to show to the user. */
	record Unreadable(String reason) implements Result {
	}

	Result read(byte[] bytes, String contentType, String filename);

}
