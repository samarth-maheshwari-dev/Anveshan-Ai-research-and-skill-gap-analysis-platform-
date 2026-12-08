package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import dev.anveshan.skills.domain.GapAnalysis.Category;
import dev.anveshan.skills.domain.GapAnalysis.Skill;

class GapAnalysisTest {

	static final UUID JAVA = UUID.randomUUID();
	static final UUID SQL = UUID.randomUUID();
	static final UUID BOOT = UUID.randomUUID();
	static final UUID DOCKER = UUID.randomUUID();
	static final UUID SECURITY = UUID.randomUUID();
	static final UUID TEAMWORK = UUID.randomUUID();

	/** Karan's SDE-1 Java Backend target after his evidence (AC-K1 levels). */
	static final List<Skill> KARAN = List.of(
			new Skill(JAVA, false, 3, 5, 3, true, 4), // Strong
			new Skill(SQL, false, 3, 4, 3, true, 2), // Strong
			new Skill(BOOT, false, 3, 5, 2, true, 4), // Developing, gap 1
			new Skill(SECURITY, false, 3, 4, 1, false, null), // Developing, gap 2
			new Skill(DOCKER, false, 2, 3, null, true, 4), // Unverified (claimed)
			new Skill(TEAMWORK, true, 3, 3, null, false, 4)); // soft: self-reported, not counted

	@Test
	@DisplayName("T-24-06 readiness % = Σ priority of skills at the required level / Σ priority (TECHSPEC §14.6)")
	void readiness() {
		var r = GapAnalysis.readiness(KARAN);
		// Java 5 + SQL 4 proven; counted: Java 5 + SQL 4 + Boot 5 + Security 4 + Docker 3 = 21 → 9/21 = 42.86 %
		assertThat(r.percent()).isEqualTo(43);
		assertThat(r.proven()).isEqualTo(2);
		assertThat(r.counted()).isEqualTo(5);
	}

	@Test
	@DisplayName("T-24-06 readiness: nothing proven → 0, everything proven → 100, no countable skills → 0")
	void readinessEdges() {
		assertThat(GapAnalysis.readiness(List.of(new Skill(JAVA, false, 3, 5, null, true, 5))).percent()).isZero();
		assertThat(GapAnalysis.readiness(List.of(new Skill(JAVA, false, 3, 5, 4, false, null))).percent())
				.isEqualTo(100);
		assertThat(GapAnalysis.readiness(List.of(new Skill(TEAMWORK, true, 3, 3, null, false, 5))).percent())
				.isZero();
		assertThat(GapAnalysis.readiness(List.of()).counted()).isZero();
	}

	@Test
	@DisplayName("T-24-10 gap categories: Strong, Developing, Unverified (claimed / rated / soft), Missing")
	void categories() {
		var extra = new Skill(UUID.randomUUID(), false, 2, 2, null, false, null);
		Map<UUID, Category> cat = GapAnalysis.rows(append(KARAN, extra)).stream()
				.collect(Collectors.toMap(GapAnalysis.Row::skillId, GapAnalysis.Row::category));
		assertThat(cat).containsEntry(JAVA, Category.STRONG).containsEntry(SQL, Category.STRONG)
				.containsEntry(BOOT, Category.DEVELOPING).containsEntry(SECURITY, Category.DEVELOPING)
				.containsEntry(DOCKER, Category.UNVERIFIED).containsEntry(TEAMWORK, Category.UNVERIFIED)
				.containsEntry(extra.id(), Category.MISSING);
	}

	@Test
	@DisplayName("T-24-10 gap table sorted by priority × gap, biggest first; met skills gap 0; soft skills last")
	void order() {
		var rows = GapAnalysis.rows(KARAN);
		assertThat(rows).extracting(GapAnalysis.Row::skillId).containsExactly(SECURITY, DOCKER, BOOT, JAVA, SQL,
				TEAMWORK);
		// Security 4×2 = 8, Docker 3×2 = 6, Boot 5×1 = 5, then the met ones by priority; soft skills can't be
		// closed with proof, so they come after everything else
		assertThat(rows).extracting(GapAnalysis.Row::gap).containsExactly(2, 2, 1, 0, 0, 3);
	}

	static List<Skill> append(List<Skill> list, Skill s) {
		var out = new java.util.ArrayList<>(list);
		out.add(s);
		return out;
	}

}
