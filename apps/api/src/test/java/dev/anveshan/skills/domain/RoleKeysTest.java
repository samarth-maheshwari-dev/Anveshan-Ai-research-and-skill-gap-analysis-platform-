package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RoleKeysTest {

	@ParameterizedTest(name = "{0} → {1}")
	@CsvSource(nullValues = "NONE", value = { "full stack developer, FULL_STACK", "MERN Full-Stack Engineer, FULL_STACK",
			"Frontend Developer (React), FRONTEND", "Front-end engineer, FRONTEND", "Java Backend Developer, BACKEND",
			"Software Engineer, BACKEND", "Data Analyst, DATA_ANALYST", "Product Manager, NONE" })
	@DisplayName("T-21-07 role baseline picked by keywords (full stack before frontend/backend)")
	void match(String role, String key) {
		assertThat(RoleKeys.match(role).orElse(null)).isEqualTo(key);
	}

}
