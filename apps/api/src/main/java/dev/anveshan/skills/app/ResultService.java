package dev.anveshan.skills.app;

import java.time.Clock;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import dev.anveshan.skills.domain.SkillLevel;
import dev.anveshan.skills.infra.SkillLevelProperties;
import dev.anveshan.skills.infra.SkillStore;
import dev.anveshan.skills.infra.SkillStore.EvidenceRow;

/** Recomputes {@code skill_result} from evidence with the pure {@link SkillLevel#compute} (RULES L12). */
@Component
class ResultService {

	private final SkillStore store;
	private final Clock clock;
	private final SkillLevel.Thresholds thresholds;

	ResultService(SkillStore store, Clock clock, SkillLevelProperties level) {
		this.store = store;
		this.clock = clock;
		this.thresholds = level.thresholds();
	}

	void recompute(UUID owner, Collection<UUID> skillIds) {
		if (skillIds.isEmpty()) {
			return;
		}
		Map<UUID, List<EvidenceRow>> bySkill = store.evidence(owner, skillIds).stream()
				.collect(Collectors.groupingBy(EvidenceRow::skillId));
		for (UUID skillId : skillIds.stream().distinct().toList()) {
			List<EvidenceRow> rows = bySkill.getOrDefault(skillId, List.of());
			if (rows.isEmpty()) {
				store.deleteResult(owner, skillId); // no evidence → no result: shown as "Unverified"
				continue;
			}
			boolean soft = store.skill(skillId).map(SkillStore.SkillRow::soft).orElse(false);
			var ev = rows.stream().map(r -> new SkillLevel.Evidence(r.id(), r.rung(), r.demonstratedLevel(),
					r.passed(), r.criticalGap(), r.observedAt())).toList();
			var result = SkillLevel.compute(ev, soft, clock.instant(), thresholds);
			store.upsertResult(owner, skillId, result.level(), result.label().name(), result.confidence().name(),
					result.evidenceIds(), clock.instant());
		}
	}

}
