package dev.anveshan.sources.infra;

import org.springframework.stereotype.Component;

import dev.anveshan.sources.api.DocumentText;

/** {@link DocumentText} on the upload reader ({@link PageReader#readFile}). */
@Component
class PageReaderDocumentText implements DocumentText {

	private final PageReader reader;

	PageReaderDocumentText(PageReader reader) {
		this.reader = reader;
	}

	@Override
	public Result read(byte[] bytes, String contentType, String filename) {
		return switch (reader.readFile(bytes, contentType, filename == null ? "file" : filename)) {
			case PageReader.Page p -> new Text(p.text());
			case PageReader.Unreadable u -> new Unreadable(u.reason());
		};
	}

}
