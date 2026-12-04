package dev.anveshan.skills.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import dev.anveshan.skills.domain.RoadmapPlanner.Edge;
import dev.anveshan.skills.domain.RoadmapPlanner.Node;

class RoadmapPlannerTest {

	static final UUID JAVA = UUID.randomUUID();
	static final UUID OOP = UUID.randomUUID();
	static final UUID SPRING = UUID.randomUUID();
	static final UUID BOOT = UUID.randomUUID();
	static final UUID SECURITY = UUID.randomUUID();
	static final UUID DOCKER = UUID.randomUUID();

	static final Map<UUID, String> NAMES = Map.of(JAVA, "Java", OOP, "OOP", SPRING, "Spring Framework", BOOT,
			"Spring Boot", SECURITY, "Spring Security", DOCKER, "Docker");

	static Node node(UUID id, int priority, int gap) {
		return new Node(id, NAMES.get(id), priority, gap);
	}

	static List<String> order(RoadmapPlanner.Plan p) {
		return p.steps().stream().map(s -> NAMES.get(s.skillId())).toList();
	}

	@Test
	@DisplayName("T-24-04 roadmap order (AC-K2): Java basics → OOP → Spring → Spring Boot → Spring Security")
	void order() {
		var plan = RoadmapPlanner.plan(
				List.of(node(SECURITY, 5, 3), node(BOOT, 5, 3), node(SPRING, 3, 2), node(OOP, 3, 2), node(JAVA, 4, 1)),
				List.of(new Edge(OOP, JAVA), new Edge(SPRING, JAVA), new Edge(SPRING, OOP), new Edge(BOOT, SPRING),
						new Edge(SECURITY, BOOT)));
		assertThat(order(plan)).containsExactly("Java", "OOP", "Spring Framework", "Spring Boot", "Spring Security");
		Map<String, Integer> stages = plan.steps().stream()
				.collect(Collectors.toMap(s -> NAMES.get(s.skillId()), RoadmapPlanner.Step::stage));
		assertThat(stages).containsEntry("Java", 1).containsEntry("OOP", 2).containsEntry("Spring Framework", 3)
				.containsEntry("Spring Security", 5);
		assertThat(plan.brokenEdges()).isEmpty();
	}

	@Test
	@DisplayName("T-24-04 skills ready together: bigger gap × priority first, both on step 1")
	void tieBreak() {
		var plan = RoadmapPlanner.plan(List.of(node(JAVA, 2, 1), node(DOCKER, 5, 3)), List.of());
		assertThat(order(plan)).containsExactly("Docker", "Java");
		assertThat(plan.steps()).allSatisfy(s -> assertThat(s.stage()).isEqualTo(1));
	}

	@Test
	@DisplayName("T-24-05 prerequisite cycle: lowest-priority edge broken and reported, no crash")
	void cycle() {
		var plan = RoadmapPlanner.plan(List.of(node(JAVA, 5, 2), node(OOP, 2, 2)),
				List.of(new Edge(JAVA, OOP), new Edge(OOP, JAVA)));
		assertThat(plan.steps()).hasSize(2);
		assertThat(plan.brokenEdges()).containsExactly(new Edge(OOP, JAVA));
		assertThat(order(plan)).containsExactly("OOP", "Java");
	}

	@Test
	@DisplayName("T-24-04 every skill gets a concrete proof task")
	void proofTask() {
		assertThat(RoadmapPlanner.proofTask("Spring Boot", "FRAMEWORK")).contains("Spring Boot").contains("GitHub");
		assertThat(RoadmapPlanner.proofTask("Kafka", "OTHER")).contains("Kafka");
	}

}
