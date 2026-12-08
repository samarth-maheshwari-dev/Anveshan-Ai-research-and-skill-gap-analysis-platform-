package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import dev.anveshan.skills.domain.CalibrationMirror.Input;
import dev.anveshan.skills.domain.CalibrationMirror.Verdict;

class CalibrationMirrorTest {

	@Test
	@DisplayName("T-24-11 mirror (K-FR-17): Docker 4 · no evidence, SQL 2 · evidence 3, Spring Boot 4 · evidence 2")
	void karan() {
		var m = CalibrationMirror.compare(List.of(new Input(UUID.randomUUID(), "Docker", "DEVOPS", 4, null),
				new Input(UUID.randomUUID(), "SQL", "DATA", 2, 3),
				new Input(UUID.randomUUID(), "Spring Boot", "BACKEND", 4, 2),
				new Input(UUID.randomUUID(), "Java", "BACKEND", 3, 3)));
		assertThat(m.entries()).extracting(CalibrationMirror.Entry::name, CalibrationMirror.Entry::verdict)
				.containsExactly(org.assertj.core.groups.Tuple.tuple("Spring Boot", Verdict.OVERRATED),
						org.assertj.core.groups.Tuple.tuple("SQL", Verdict.UNDERRATED),
						org.assertj.core.groups.Tuple.tuple("Docker", Verdict.NO_EVIDENCE),
						org.assertj.core.groups.Tuple.tuple("Java", Verdict.MATCHED));
		// "You overrate backend, underrate data": BACKEND mean (4−2 + 3−3)/2 = 1, DATA 2−3 = −1
		assertThat(m.overratedCategories()).containsExactly("BACKEND");
		assertThat(m.underratedCategories()).containsExactly("DATA");
	}

	@Test
	@DisplayName("T-24-11 skills without evidence never count as over- or underrated")
	void noEvidenceIsNotAVerdictOnCategory() {
		var m = CalibrationMirror.compare(List.of(new Input(UUID.randomUUID(), "Docker", "DEVOPS", 5, null)));
		assertThat(m.entries()).singleElement().extracting(CalibrationMirror.Entry::verdict)
				.isEqualTo(Verdict.NO_EVIDENCE);
		assertThat(m.overratedCategories()).isEmpty();
		assertThat(m.underratedCategories()).isEmpty();
	}

}
