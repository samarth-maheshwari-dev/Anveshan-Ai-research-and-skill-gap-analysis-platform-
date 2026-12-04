package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ResumeMatcherTest {

	static final List<ResumeMatcher.CatalogSkill> CATALOG = List.of(
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "Java", List.of("core java")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "JavaScript", List.of("js")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "Spring Boot", List.of("springboot")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "REST APIs", List.of("rest", "restful apis")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "Go", List.of("golang")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "C", List.of()),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "C++", List.of("cpp")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "Next.js", List.of("next")),
			new ResumeMatcher.CatalogSkill(UUID.randomUUID(), "Docker", List.of()));

	static List<String> names(String text) {
		return ResumeMatcher.find(text, CATALOG).stream().map(ResumeMatcher.Found::name).toList();
	}

	@Test
	@DisplayName("T-21-04 resume matching: whole words, list-only short names, no common words")
	void matches() {
		String resume = """
				Samarth — B.Tech CSE
				Skills: Java, Spring Boot, C++, Docker
				Built RESTful APIs for a college app. Next I want to go deeper into the rest of the stack.
				""";
		assertThat(names(resume)).containsExactlyInAnyOrder("Java", "Spring Boot", "REST APIs", "C++", "Docker");
	}

	@Test
	@DisplayName("T-21-04 short names only as list items")
	void shortNames() {
		assertThat(names("Languages: C, Go, Python")).contains("C", "Go");
		assertThat(names("I like to go hiking. Grade C in maths.")).doesNotContain("C", "Go");
	}

	@Test
	@DisplayName("T-21-04 the evidence line is the matched line")
	void line() {
		var found = ResumeMatcher.find("Intro\nTools: Docker and Linux\nEnd", CATALOG);
		assertThat(found).singleElement().satisfies(f -> assertThat(f.line()).isEqualTo("Tools: Docker and Linux"));
	}

}
