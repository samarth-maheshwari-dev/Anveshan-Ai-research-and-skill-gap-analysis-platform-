package dev.anveshan.skills.infra;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

import dev.anveshan.skills.domain.SkillLevel;

/**
 * Level/confidence tunables ({@code anveshan.skills.level.*}, TECHSPEC §14.5). All required (RULES §4.7).
 *
 * @param weights            weight per evidence rung, index = rung (0 unused, 1 resume … 5 project defense)
 * @param minEffectiveWeight evidence counts for the level only when weight × decay is at least this
 * @param high               confidence HIGH from this score (and ≥ 2 kinds of evidence)
 * @param medium             confidence MEDIUM from this score
 */
@ConfigurationProperties("anveshan.skills.level")
public record SkillLevelProperties(List<Double> weights, double minEffectiveWeight, double high, double medium) {

	public SkillLevelProperties {
		if (weights == null || weights.size() != 6 || weights.stream().anyMatch(w -> w == null || w < 0 || w > 1)
				|| minEffectiveWeight <= 0 || medium <= 0 || high < medium) {
			throw new IllegalStateException("anveshan.skills.level: weights (6 values 0..1), min-effective-weight, "
					+ "medium > 0 and high >= medium are required");
		}
		weights = List.copyOf(weights);
	}

	public SkillLevel.Thresholds thresholds() {
		return new SkillLevel.Thresholds(weights.stream().mapToDouble(Double::doubleValue).toArray(), minEffectiveWeight,
				high, medium);
	}

}
