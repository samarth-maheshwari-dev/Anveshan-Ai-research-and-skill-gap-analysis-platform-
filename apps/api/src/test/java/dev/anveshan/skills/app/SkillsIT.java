package dev.anveshan.skills.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import dev.anveshan.TestcontainersConfig;
import dev.anveshan.identity.infra.security.SessionUser;
import dev.anveshan.llm.api.LlmGateway;
import dev.anveshan.llm.api.LlmResult;
import dev.anveshan.llm.api.TaskSlot;
import dev.anveshan.research.api.CareerResearch;
import dev.anveshan.research.api.RunCompleted;
import dev.anveshan.sources.api.ClaimLibrary;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * P21 through the API with a real database: research, claims and the LLM are stand-ins (no providers in tests).
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class SkillsIT {

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	JsonMapper json;

	@Autowired
	ApplicationEventPublisher events;

	@Autowired
	PlatformTransactionManager txm;

	@MockitoBean
	CareerResearch research;

	@MockitoBean
	ClaimLibrary claims;

	@MockitoBean
	LlmGateway gateway;

	UUID alice;

	UUID bob;

	@BeforeEach
	void setUp() {
		alice = newUser("alice");
		bob = newUser("bob");
		jdbc.sql("DELETE FROM role_blueprint").update();
		when(research.start(any(), any(), any())).thenAnswer(inv -> newRun(inv.getArgument(0)));
		when(research.status(any(), any())).thenReturn(Optional.of("RUNNING"));
	}

	// ------------------------------------------------------------------ T-21-02

	@Test
	@DisplayName("T-21-02 target run completes → target_skill rows with level 1–5, priority, ≥ 1 claim id each")
	void targetRunCompletes() throws Exception {
		JsonNode created = jsonOf(perform(alice, post("/api/v1/skills/targets").contentType(MediaType.APPLICATION_JSON)
				.content("{\"roleName\":\"Java Backend Developer\"}")), 202);
		UUID target = UUID.fromString(created.path("id").asString());
		UUID run = UUID.fromString(created.path("researchRunId").asString());
		assertThat(created.path("status").asString()).isEqualTo("RESEARCHING");

		UUID c1 = UUID.randomUUID();
		UUID c2 = UUID.randomUUID();
		UUID c3 = UUID.randomUUID();
		when(claims.runClaims(run)).thenReturn(List.of(claim(c1), claim(c2), claim(c3)));
		when(claims.reportClaims(eq(run), anyList())).thenReturn(List.of(
				reportClaim(c1, "Most Java backend job posts ask for Spring Boot and REST APIs.", "SUPPORTED"),
				reportClaim(c2, "Employers expect working knowledge of SQL databases such as PostgreSQL.", "SUPPORTED"),
				reportClaim(c3, "Docker is listed in many backend job descriptions.", "WEAK")));
		var out = new RequiredSkillExtractor.Output(List.of(
				new RequiredSkillExtractor.Item("springboot", 3, 5, List.of("F1")),
				new RequiredSkillExtractor.Item("Spring-Boot", 4, 4, List.of("F1", "F2")), // duplicate → merged
				new RequiredSkillExtractor.Item("REST API", 3, 5, List.of("F1")),
				new RequiredSkillExtractor.Item("PostgreSQL 16", 2, 4, List.of("F2")),
				new RequiredSkillExtractor.Item("Docker", 2, 3, List.of("F3")),
				new RequiredSkillExtractor.Item("Kafka", 2, 2, List.of("F9")))); // no such finding → dropped
		when(gateway.call(eq(alice), eq(TaskSlot.EXTRACT), any(), eq(RequiredSkillExtractor.Output.class), any()))
				.thenReturn(new LlmResult<>(out, "fake", "fake", 10, 10, 1));
		when(research.status(alice, run)).thenReturn(Optional.of("COMPLETED"));

		new TransactionTemplate(txm).executeWithoutResult(s -> events.publishEvent(new RunCompleted(run, alice)));
		await().atMost(Duration.ofSeconds(20)).until(() -> "READY".equals(targetStatus(target)));

		var rows = jdbc.sql("""
				SELECT s.name, ts.required_level, ts.priority, cardinality(ts.claim_ids), ts.origin
				  FROM target_skill ts JOIN skill s ON s.id = ts.skill_id WHERE ts.target_id = :t ORDER BY s.name""")
				.param("t", target).query((rs, n) -> new Object[] { rs.getString(1), rs.getInt(2), rs.getInt(3),
						rs.getInt(4), rs.getString(5) })
				.list();
		java.util.Map<String, Object[]> byName = new java.util.HashMap<>();
		rows.forEach(r -> byName.put((String) r[0], r));
		for (Object[] r : rows) {
			assertThat((int) r[1]).isBetween(1, 5);
			assertThat((int) r[2]).isBetween(1, 5);
			if ("RESEARCH".equals(r[4])) {
				assertThat((int) r[3]).as("research skill %s cites a finding", r[0]).isGreaterThanOrEqualTo(1);
			}
		}
		assertThat(byName).containsKeys("Spring Boot", "REST APIs", "PostgreSQL", "Docker");
		assertThat(byName.get("Spring Boot")[4]).isEqualTo("RESEARCH");
		assertThat(byName.get("Spring Boot")[3]).isEqualTo(2);
		assertThat(byName.get("SQL")[4]).isEqualTo("ROLE_BASELINE");
		assertThat(byName.get("Authentication")[4]).isEqualTo("ROLE_BASELINE");
		assertThat(byName.get("Message queues")[4]).isEqualTo("ROLE_BASELINE");
		assertThat(byName.get("Message queues")[3]).isEqualTo(0);
		assertThat(rows.size()).isGreaterThan(15);

		JsonNode view = jsonOf(perform(alice, get("/api/v1/skills/targets/" + target)), 200);
		assertThat(view.path("skills")).hasSize(rows.size());
		assertThat(view.path("skills").get(0).path("label").asString()).isEqualTo("UNVERIFIED");

		// roadmap: required skills + missing prerequisites, ordered by code
		JsonNode roadmap = view.path("roadmap");
		java.util.Map<String, JsonNode> byNode = new java.util.HashMap<>();
		roadmap.forEach(n -> byNode.put(n.path("name").asString(), n));
		assertThat(byNode).containsKeys("Spring Boot", "Spring Framework", "Java", "SQL");
		assertThat(byNode.get("SQL").path("topics")).isNotEmpty();
		assertThat(byNode.get("SQL").path("description").asString()).isNotBlank();
		assertThat(byNode.get("SQL").path("origin").asString()).isEqualTo("ROLE_BASELINE");
		assertThat(byNode.get("Spring Framework").path("addedAsPrerequisite").asBoolean()).isTrue();
		assertThat(byNode.get("Spring Boot").path("addedAsPrerequisite").asBoolean()).isFalse();
		assertThat(byNode.get("Spring Boot").path("stage").asInt())
				.isGreaterThan(byNode.get("Spring Framework").path("stage").asInt());
		assertThat(byNode.get("Java").path("stage").asInt()).isEqualTo(1);
		assertThat(byNode.get("Spring Boot").path("proofTask").asString()).contains("Spring Boot");
		assertThat(byNode.get("Spring Boot").path("progress").asString()).isEqualTo("TODO");
	}

	@Test
	@DisplayName("T-21-02 IDOR: another user's target is a 404; a 4th target is refused")
	void ownershipAndLimit() throws Exception {
		JsonNode created = jsonOf(perform(alice, post("/api/v1/skills/targets").contentType(MediaType.APPLICATION_JSON)
				.content("{\"roleName\":\"Data Analyst\"}")), 202);
		String id = created.path("id").asString();
		assertThat(perform(bob, get("/api/v1/skills/targets/" + id)).getResponse().getStatus()).isEqualTo(404);
		assertThat(perform(bob, delete("/api/v1/skills/targets/" + id)).getResponse().getStatus()).isEqualTo(404);
		for (int i = 0; i < 2; i++) {
			jsonOf(perform(alice, post("/api/v1/skills/targets").contentType(MediaType.APPLICATION_JSON)
					.content("{\"roleName\":\"Role " + i + "\"}")), 202);
		}
		var fourth = perform(alice, post("/api/v1/skills/targets").contentType(MediaType.APPLICATION_JSON)
				.content("{\"roleName\":\"One too many\"}"));
		assertThat(fourth.getResponse().getStatus()).isEqualTo(422);
		assertThat(jsonOf(perform(alice, get("/api/v1/skills/targets")), 200).path("items")).hasSize(3);
	}

	// ------------------------------------------------------------------ T-21-03

	@Test
	@DisplayName("T-21-03 self-rating 0 or 6 → 400; 1–5 saved; \"Not at all\" deletes the row")
	void selfRating() throws Exception {
		UUID java = skillId("Java");
		for (int bad : new int[] { 0, 6 }) {
			assertThat(perform(alice, put("/api/v1/skills/" + java + "/rating").contentType(MediaType.APPLICATION_JSON)
					.content("{\"rating\":" + bad + "}")).getResponse().getStatus()).isEqualTo(400);
		}
		assertThat(perform(alice, put("/api/v1/skills/" + java + "/rating").contentType(MediaType.APPLICATION_JSON)
				.content("{\"rating\":4}")).getResponse().getStatus()).isEqualTo(204);
		assertThat(rating(alice, java)).contains(4);
		assertThat(perform(alice, delete("/api/v1/skills/" + java + "/rating")).getResponse().getStatus())
				.isEqualTo(204);
		assertThat(rating(alice, java)).isEmpty();
		assertThat(perform(alice, put("/api/v1/skills/" + UUID.randomUUID() + "/rating")
				.contentType(MediaType.APPLICATION_JSON).content("{\"rating\":3}")).getResponse().getStatus())
				.isEqualTo(404);
	}

	// ------------------------------------------------------------------ T-21-04 / T-21-05

	@Test
	@DisplayName("T-21-04 resume fixture → rung-1 evidence rows with source_kind RESUME")
	void resume() throws Exception {
		JsonNode res = jsonOf(perform(alice, multipart("/api/v1/skills/resume").file(resumeFile())), 200);
		assertThat(res.path("skills")).isNotEmpty();
		var rows = jdbc.sql("""
				SELECT s.name, e.rung, e.source_kind, e.passed, e.demonstrated_level
				  FROM evidence e JOIN skill s ON s.id = e.skill_id WHERE e.owner_id = :o""").param("o", alice)
				.query((rs, n) -> new Object[] { rs.getString(1), rs.getInt(2), rs.getString(3), rs.getBoolean(4),
						rs.getObject(5) })
				.list();
		assertThat(rows).extracting(r -> (String) r[0]).contains("Java", "Spring Boot", "PostgreSQL", "Docker", "Git")
				.doesNotContain("Kubernetes");
		assertThat(rows).allSatisfy(r -> {
			assertThat(r[1]).isEqualTo(1);
			assertThat(r[2]).isEqualTo("RESUME");
			assertThat(r[4]).isNull();
		});
		// a second upload replaces the first, never duplicates
		jsonOf(perform(alice, multipart("/api/v1/skills/resume").file(resumeFile())), 200);
		assertThat(jdbc.sql("SELECT count(*) FROM evidence WHERE owner_id = :o").param("o", alice)
				.query(Integer.class).single()).isEqualTo(rows.size());
		assertThat(jdbc.sql("SELECT count(*) FROM evidence WHERE owner_id = :o").param("o", bob)
				.query(Integer.class).single()).isZero();
	}

	@Test
	@DisplayName("T-21-05 only rung-1 evidence → label CLAIMED, level null, confidence NONE")
	void claimedOnly() throws Exception {
		jsonOf(perform(alice, multipart("/api/v1/skills/resume").file(resumeFile())), 200);
		UUID java = skillId("Java");
		var r = jdbc.sql("SELECT label, verified_level, confidence FROM skill_result WHERE owner_id = :o AND skill_id = :s")
				.param("o", alice).param("s", java)
				.query((rs, n) -> new Object[] { rs.getString(1), rs.getObject(2), rs.getString(3) }).single();
		assertThat(r[0]).isEqualTo("CLAIMED");
		assertThat(r[1]).isNull();
		assertThat(r[2]).isEqualTo("NONE");
		// removing the resume removes the claim
		perform(alice, delete("/api/v1/skills/resume"));
		assertThat(jdbc.sql("SELECT count(*) FROM skill_result WHERE owner_id = :o").param("o", alice)
				.query(Integer.class).single()).isZero();
	}

	@Test
	@DisplayName("T-21-04 unreadable file → 400 with a clear message")
	void unreadableResume() throws Exception {
		var file = new MockMultipartFile("file", "resume.exe", "application/octet-stream", new byte[] { 1, 2, 3 });
		var res = perform(alice, multipart("/api/v1/skills/resume").file(file));
		assertThat(res.getResponse().getStatus()).isEqualTo(400);
	}

	// ------------------------------------------------------------------ helpers

	MockMultipartFile resumeFile() throws Exception {
		try (var in = getClass().getResourceAsStream("/skills/resume.txt")) {
			return new MockMultipartFile("file", "resume.txt", "text/plain", in.readAllBytes());
		}
	}

	UUID newUser(String name) {
		return jdbc.sql("INSERT INTO app_user (email, email_verified) VALUES (:e, true) RETURNING id")
				.param("e", name + "-" + UUID.randomUUID() + "@example.com").query(UUID.class).single();
	}

	// ------------------------------------------------------------------ T-21-08 (D-125)

	@Test
	@DisplayName("T-21-08 any role (HR): AI skills get category, description, topics, prerequisites; cycle refused; next user reuses the blueprint")
	void aiBlueprintForAnyRole() throws Exception {
		JsonNode created = jsonOf(perform(alice, post("/api/v1/skills/targets").contentType(MediaType.APPLICATION_JSON)
				.content("{\"roleName\":\"HR Manager\"}")), 202);
		UUID target = UUID.fromString(created.path("id").asString());
		UUID run = UUID.fromString(created.path("researchRunId").asString());
		UUID c1 = UUID.randomUUID();
		when(claims.runClaims(run)).thenReturn(List.of(claim(c1)));
		when(claims.reportClaims(eq(run), anyList())).thenReturn(List.of(
				reportClaim(c1, "HR managers run recruitment and must know labour law.", "SUPPORTED")));
		var out = new RequiredSkillExtractor.Output(List.of(
				new RequiredSkillExtractor.Item("Recruitment", "BUSINESS", 4, 5, "Finding and hiring the right people.",
						List.of("Job descriptions", "Sourcing", "Interviewing"), List.of("Labour law"), List.of("F1")),
				new RequiredSkillExtractor.Item("Labour law", "DOMAIN", 3, 5, "Rules about work, pay and rights.",
						List.of("Contracts", "Wages"), List.of("Recruitment"), List.of("F1")), // cycle → refused
				new RequiredSkillExtractor.Item("Communication", "SOFT", 4, 4, null, List.of(), List.of(),
						List.of())));
		when(gateway.call(eq(alice), eq(TaskSlot.EXTRACT), any(), eq(RequiredSkillExtractor.Output.class), any()))
				.thenReturn(new LlmResult<>(out, "fake", "fake", 10, 10, 1));
		when(research.status(alice, run)).thenReturn(Optional.of("COMPLETED"));
		new TransactionTemplate(txm).executeWithoutResult(s -> events.publishEvent(new RunCompleted(run, alice)));
		await().atMost(Duration.ofSeconds(20)).until(() -> "READY".equals(targetStatus(target)));

		UUID recruitment = skillId("Recruitment");
		UUID law = skillId("Labour law");
		assertThat(jdbc.sql("SELECT category, is_technical, description, cardinality(topics) FROM skill WHERE id = :id")
				.param("id", recruitment).query((rs, n) -> rs.getString(1) + "|" + rs.getBoolean(2) + "|"
						+ rs.getString(3) + "|" + rs.getInt(4)).single())
				.isEqualTo("BUSINESS|false|Finding and hiring the right people.|3");
		long edges = jdbc.sql("""
				SELECT count(*) FROM skill_prerequisite WHERE (skill_id = :a AND requires_skill_id = :b)
				    OR (skill_id = :b AND requires_skill_id = :a)""").param("a", recruitment).param("b", law)
				.query(Long.class).single();
		assertThat(edges).as("one direction kept, the cycle refused").isEqualTo(1);

		JsonNode view = jsonOf(perform(alice, get("/api/v1/skills/targets/" + target)), 200);
		JsonNode node = null;
		for (JsonNode n : view.path("roadmap")) {
			if ("Recruitment".equals(n.path("name").asString())) {
				node = n;
			}
		}
		assertThat(node).isNotNull();
		assertThat(node.path("proofTask").asString()).contains("one-page plan");

		// bob asks for the same role (other spelling): instant, no run, no AI call, no alice claims
		org.mockito.Mockito.clearInvocations(research, gateway);
		JsonNode again = jsonOf(perform(bob, post("/api/v1/skills/targets").contentType(MediaType.APPLICATION_JSON)
				.content("{\"roleName\":\"hr  manager\"}")), 202);
		assertThat(again.path("status").asString()).isEqualTo("READY");
		org.mockito.Mockito.verify(research, org.mockito.Mockito.never()).start(any(), any(), any());
		org.mockito.Mockito.verifyNoInteractions(gateway);
		UUID bobTarget = UUID.fromString(again.path("id").asString());
		assertThat(jdbc.sql("SELECT count(*) FROM target_skill WHERE target_id = :t AND cardinality(claim_ids) > 0")
				.param("t", bobTarget).query(Long.class).single()).isZero();
		assertThat(jdbc.sql("SELECT count(*) FROM target_skill WHERE target_id = :t").param("t", bobTarget)
				.query(Long.class).single()).isEqualTo(3L);

		// "Refresh" on a reused list researches the role again
		JsonNode refreshed = jsonOf(perform(bob, post("/api/v1/skills/targets/" + bobTarget + "/retry")), 202);
		assertThat(refreshed.path("status").asString()).isEqualTo("RESEARCHING");
	}

	// ------------------------------------------------------------------ P24 core: gap, readiness, mirror

	@Autowired
	ResultService results;

	@Test
	@DisplayName("T-24-06/08/10/11 target view: gap table by priority × gap, readiness %, mirror; every level has evidence")
	void gapReadinessMirror() throws Exception {
		UUID target = jdbc.sql("""
				INSERT INTO skill_target (owner_id, role_name, status) VALUES (:o, 'Java Backend Developer', 'READY')
				RETURNING id""").param("o", alice).query(UUID.class).single();
		UUID java = skillId("Java");
		UUID sql = skillId("SQL");
		UUID docker = skillId("Docker");
		UUID k8s = skillId("Kubernetes");
		requireSkill(target, java, 3, 5);
		requireSkill(target, sql, 3, 4);
		requireSkill(target, docker, 2, 3);
		requireSkill(target, k8s, 2, 2);
		// resume claims Java, SQL, Docker (not Kubernetes); challenges passed for Java and SQL at level 3
		jsonOf(perform(alice, multipart("/api/v1/skills/resume").file(resumeFile())), 200);
		passedChallenge(alice, java, 3);
		passedChallenge(alice, sql, 3);
		results.recompute(alice, List.of(java, sql));
		rate(alice, docker, 4);
		rate(alice, sql, 2);

		JsonNode view = jsonOf(perform(alice, get("/api/v1/skills/targets/" + target)), 200);

		// readiness = (5 + 4) / (5 + 4 + 3 + 2) = 64 %
		assertThat(view.path("readiness").path("percent").asInt()).isEqualTo(64);
		assertThat(view.path("readiness").path("proven").asInt()).isEqualTo(2);
		assertThat(view.path("readiness").path("counted").asInt()).isEqualTo(4);

		JsonNode gap = view.path("gap");
		assertThat(gap).extracting(r -> r.path("name").asString()).containsExactly("Docker", "Kubernetes", "Java",
				"SQL");
		java.util.Map<String, JsonNode> row = new java.util.HashMap<>();
		gap.forEach(r -> row.put(r.path("name").asString(), r));
		assertThat(row.get("Java").path("status").asString()).isEqualTo("STRONG");
		assertThat(row.get("Java").path("verifiedLevel").asInt()).isEqualTo(3);
		assertThat(row.get("Java").path("gap").asInt()).isZero();
		assertThat(row.get("Docker").path("status").asString()).isEqualTo("UNVERIFIED");
		assertThat(row.get("Docker").path("claimed").asBoolean()).isTrue();
		assertThat(row.get("Docker").path("gap").asInt()).isEqualTo(2);
		assertThat(row.get("Kubernetes").path("status").asString()).isEqualTo("MISSING");
		// T-24-08 / AC-K3: no level is ever shown without evidence
		gap.forEach(r -> {
			if (!r.path("verifiedLevel").isNull()) {
				assertThat(r.path("evidenceCount").asInt()).as(r.path("name").asString()).isGreaterThanOrEqualTo(1);
			}
		});

		// mirror: "You said 2 · evidence 3" (SQL), "You said 4 · evidence —" (Docker)
		JsonNode mirror = view.path("mirror").path("entries");
		assertThat(mirror).extracting(e -> e.path("name").asString() + ":" + e.path("verdict").asString())
				.containsExactly("SQL:UNDERRATED", "Docker:NO_EVIDENCE");

		// the list shows the same readiness (dashboard / skills page)
		JsonNode list = jsonOf(perform(alice, get("/api/v1/skills/targets")), 200);
		assertThat(list.path("items").get(0).path("readiness").asInt()).isEqualTo(64);
	}

	void requireSkill(UUID target, UUID skill, int level, int priority) {
		jdbc.sql("INSERT INTO target_skill (target_id, skill_id, required_level, priority) VALUES (:t, :s, :l, :p)")
				.param("t", target).param("s", skill).param("l", level).param("p", priority).update();
	}

	void passedChallenge(UUID owner, UUID skill, int level) {
		jdbc.sql("""
				INSERT INTO evidence (owner_id, skill_id, rung, demonstrated_level, passed, source_kind, ref, reasoning)
				VALUES (:o, :s, 4, :l, true, 'CHALLENGE', '{}'::jsonb, 'Challenge passed')""").param("o", owner)
				.param("s", skill).param("l", level).update();
	}

	void rate(UUID owner, UUID skill, int rating) throws Exception {
		assertThat(perform(owner, put("/api/v1/skills/" + skill + "/rating").contentType(MediaType.APPLICATION_JSON)
				.content("{\"rating\":" + rating + "}")).getResponse().getStatus()).isEqualTo(204);
	}

	UUID newRun(UUID owner) {
		return jdbc.sql("""
				INSERT INTO research_run (owner_id, topic, config, status)
				VALUES (:o, 'Skills employers expect from a role', '{}'::jsonb, 'RUNNING') RETURNING id""")
				.param("o", owner).query(UUID.class).single();
	}

	UUID skillId(String name) {
		return jdbc.sql("SELECT id FROM skill WHERE name = :n").param("n", name).query(UUID.class).single();
	}

	Optional<Integer> rating(UUID owner, UUID skill) {
		return jdbc.sql("SELECT rating FROM self_rating WHERE owner_id = :o AND skill_id = :s").param("o", owner)
				.param("s", skill).query(Integer.class).optional();
	}

	String targetStatus(UUID id) {
		return jdbc.sql("SELECT status FROM skill_target WHERE id = :id").param("id", id).query(String.class).single();
	}

	static ClaimLibrary.Claim claim(UUID id) {
		return new ClaimLibrary.Claim(id, UUID.randomUUID(), UUID.randomUUID(), "x", "x", 0, 1);
	}

	static ClaimLibrary.ReportClaim reportClaim(UUID id, String text, String label) {
		return new ClaimLibrary.ReportClaim(id, UUID.randomUUID(), UUID.randomUUID(), text, text, 0, text.length(),
				label, null);
	}

	<B extends AbstractMockHttpServletRequestBuilder<B>> MvcResult perform(UUID user, B req) throws Exception {
		var token = new OAuth2AuthenticationToken(new SessionUser(user),
				List.of(new SimpleGrantedAuthority("ROLE_USER")), "google");
		return mvc.perform(req.with(authentication(token)).with(csrf())).andReturn();
	}

	JsonNode jsonOf(MvcResult r, int status) {
		String body = new String(r.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
		assertThat(r.getResponse().getStatus()).as(body).isEqualTo(status);
		return json.readTree(body);
	}

}
