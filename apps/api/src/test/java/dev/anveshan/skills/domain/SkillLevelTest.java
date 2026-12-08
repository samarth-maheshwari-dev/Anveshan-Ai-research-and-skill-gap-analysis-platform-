package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

import org.assertj.core.data.Offset;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import dev.anveshan.skills.domain.SkillLevel.Confidence;
import dev.anveshan.skills.domain.SkillLevel.Evidence;
import dev.anveshan.skills.domain.SkillLevel.Label;

class SkillLevelTest {

	static final Instant NOW = Instant.parse("2026-12-05T10:00:00Z");
	static final SkillLevel.Thresholds T = SkillLevel.Thresholds.defaults();

	// rungs as weighted in Thresholds.defaults(): 1 resume, 3 repository, 4 challenge, 5 project defense
	static Evidence resume() {
		return new Evidence(UUID.randomUUID(), 1, null, true, null, NOW.minus(10, ChronoUnit.DAYS));
	}

	static Evidence ev(int rung, Integer level, boolean passed, String criticalGap) {
		return new Evidence(UUID.randomUUID(), rung, level, passed, criticalGap, NOW.minus(30, ChronoUnit.DAYS));
	}

	/** Karan's seeded evidence (PRD persona Karan): one row per skill of the AC-K1 table. */
	static Stream<Arguments> karan() {
		return Stream.of(
				// React: 3 repos with months of commits + defense passed → 3, High
				Arguments.of("React", List.of(resume(), ev(3, 3, true, null), ev(5, 3, true, null)), 3, Label.VERIFIED,
						Confidence.HIGH),
				// SQL: query optimization challenge passed + project evidence → 3, High
				Arguments.of("SQL", List.of(resume(), ev(4, 3, true, null), ev(3, 3, true, null)), 3, Label.VERIFIED,
						Confidence.HIGH),
				// Java: debug challenge passed, little project evidence → 3, Medium
				Arguments.of("Java", List.of(resume(), ev(4, 3, true, null)), 3, Label.VERIFIED, Confidence.MEDIUM),
				// Spring Boot: basic API found, defense not passed (stuck on security) → 2, Medium
				Arguments.of("Spring Boot", List.of(resume(), ev(3, 2, true, null), ev(5, 3, false, null)), 2,
						Label.VERIFIED, Confidence.MEDIUM),
				// Spring Security: not claimed; stores plaintext passwords → 1 (aware), High
				Arguments.of("Spring Security",
						List.of(ev(5, 1, true, "Password hashing (BCrypt)"), ev(4, 1, true, null)), 1, Label.VERIFIED,
						Confidence.HIGH),
				// Docker: on the resume only, no project, no challenge → no level, "Claimed, not verified", None
				Arguments.of("Docker", List.of(resume()), null, Label.CLAIMED, Confidence.NONE));
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("karan")
	@DisplayName("T-24-01 AC-K1: Karan's six skills match level, label and confidence")
	void acK1(String skill, List<Evidence> evidence, Integer level, Label label, Confidence confidence) {
		var r = SkillLevel.compute(evidence, false, NOW, T);
		assertThat(r.level()).as(skill + " level").isEqualTo(level);
		assertThat(r.label()).as(skill + " label").isEqualTo(label);
		assertThat(r.confidence()).as(skill + " confidence").isEqualTo(confidence);
		assertThat(r.evidenceIds()).as(skill + " evidence links (AC-K3)").isNotEmpty();
	}

	@Test
	@DisplayName("T-24-02 decay: evidence 6, 12 and 30 months old → 1.0, 0.7, 0.4 (floor)")
	void decay() {
		assertThat(SkillLevel.decay(NOW.minus(6 * 30, ChronoUnit.DAYS), NOW)).isEqualTo(1.0);
		assertThat(SkillLevel.decay(NOW.minus(12 * 30, ChronoUnit.DAYS), NOW)).isCloseTo(0.7, Offset.offset(1e-9));
		assertThat(SkillLevel.decay(NOW.minus(30 * 30, ChronoUnit.DAYS), NOW)).isEqualTo(0.4);
	}

	@Test
	@DisplayName("T-24-02 old evidence keeps its level but loses confidence")
	void decayLowersConfidence() {
		Evidence fresh = ev(4, 3, true, null);
		Evidence old = new Evidence(UUID.randomUUID(), 4, 3, true, null, NOW.minus(12 * 30, ChronoUnit.DAYS));
		assertThat(SkillLevel.compute(List.of(fresh), false, NOW, T).confidence()).isEqualTo(Confidence.MEDIUM);
		var r = SkillLevel.compute(List.of(old), false, NOW, T);
		assertThat(r.level()).isEqualTo(3);
		assertThat(r.confidence()).isEqualTo(Confidence.LOW);
	}

	@Test
	@DisplayName("T-24-03 a critical gap from Project Defense caps the level at 2")
	void criticalGapCap() {
		var r = SkillLevel.compute(List.of(ev(5, 4, true, null), ev(5, 4, false, "Password hashing (BCrypt)")),
				false, NOW, T);
		assertThat(r.level()).isEqualTo(2);
		assertThat(r.label()).isEqualTo(Label.VERIFIED);
	}

	@Test
	@DisplayName("T-24-01 soft skills are always self-reported (K-FR-19)")
	void soft() {
		var r = SkillLevel.compute(List.of(ev(5, 4, true, null)), true, NOW, T);
		assertThat(r.label()).isEqualTo(Label.SELF_REPORTED);
		assertThat(r.level()).isNull();
	}

}
