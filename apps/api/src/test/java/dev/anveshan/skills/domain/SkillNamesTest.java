package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class SkillNamesTest {

	static final UUID SPRING_BOOT = UUID.randomUUID();
	static final UUID SPRING = UUID.randomUUID();
	static final UUID JAVA = UUID.randomUUID();
	static final UUID JS = UUID.randomUUID();
	static final UUID CPP = UUID.randomUUID();
	static final UUID C = UUID.randomUUID();
	static final UUID KUBERNETES = UUID.randomUUID();
	static final UUID OOP = UUID.randomUUID();

	static final List<SkillNames.Named> CATALOG = List.of(
			new SkillNames.Named(SPRING_BOOT, "Spring Boot", List.of("springboot", "spring-boot")),
			new SkillNames.Named(SPRING, "Spring Framework", List.of("spring", "spring mvc")),
			new SkillNames.Named(JAVA, "Java", List.of("core java")),
			new SkillNames.Named(JS, "JavaScript", List.of("js")),
			new SkillNames.Named(CPP, "C++", List.of("cpp")),
			new SkillNames.Named(C, "C", List.of()),
			new SkillNames.Named(KUBERNETES, "Kubernetes", List.of("k8s")),
			new SkillNames.Named(OOP, "Object-oriented programming", List.of("oop")));

	@ParameterizedTest(name = "{0}")
	@ValueSource(strings = { "springboot", "Spring-Boot", "spring boot 3", "Spring Boot", "SPRING BOOT 3.2" })
	@DisplayName("T-21-01 normalize: spelling variants → seeded \"Spring Boot\"")
	void springBootVariants(String raw) {
		assertThat(SkillNames.match(raw, CATALOG)).contains(SPRING_BOOT);
	}

	@Test
	@DisplayName("T-21-01 keys: versions, symbols and case")
	void keys() {
		assertThat(SkillNames.key("Java 17")).isEqualTo("java");
		assertThat(SkillNames.key("C++")).isEqualTo("cpp");
		assertThat(SkillNames.key("C#")).isEqualTo("csharp");
		assertThat(SkillNames.key("Python 3.12")).isEqualTo("python");
		assertThat(SkillNames.key("3D")).isEqualTo("3d");
	}

	@Test
	@DisplayName("T-21-01 similar names stay apart; aliases and fuzzy hits match")
	void distinct() {
		assertThat(SkillNames.match("Java", CATALOG)).contains(JAVA);
		assertThat(SkillNames.match("js", CATALOG)).contains(JS);
		assertThat(SkillNames.match("C++", CATALOG)).contains(CPP);
		assertThat(SkillNames.match("C", CATALOG)).contains(C);
		assertThat(SkillNames.match("K8s", CATALOG)).contains(KUBERNETES);
		assertThat(SkillNames.match("Object oriented programing", CATALOG)).contains(OOP); // fuzzy: trigram ≥ 0.8
		assertThat(SkillNames.match("Terraform", CATALOG)).isEmpty();
	}

	@Test
	@DisplayName("T-21-01 soft-skill keyword rule")
	void soft() {
		assertThat(SkillNames.looksSoft("Stakeholder management")).isTrue();
		assertThat(SkillNames.looksSoft("Terraform")).isFalse();
	}

}
