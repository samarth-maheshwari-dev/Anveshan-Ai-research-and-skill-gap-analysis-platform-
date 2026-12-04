package dev.anveshan.skills.infra;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Skills tables via SQL. Everything about a user (targets, ratings, evidence, results) is scoped by
 * {@code owner_id = :owner} in the WHERE clause (RULES rule 6); the {@code skill} catalog is global.
 */
@Repository
public class SkillStore {

	public record SkillRow(UUID id, String name, List<String> aliases, String category, boolean soft,
			boolean technical, String description, List<String> topics) {
	}

	public record TargetRow(UUID id, UUID ownerId, String roleName, UUID runId, String status, String statusReason,
			Instant createdAt) {
	}

	/** {@code origin}: RESEARCH, ROLE_BASELINE or GENERAL (D-124). */
	public record TargetSkillRow(UUID skillId, String name, String category, boolean soft, int requiredLevel,
			int priority, List<UUID> claimIds, String origin) {
	}

	public record BaselineRow(UUID skillId, int requiredLevel, int priority) {
	}

	public record EvidenceRow(UUID id, UUID skillId, int rung, Integer demonstratedLevel, boolean passed,
			String criticalGap, String sourceKind, String refJson, String reasoning, Instant observedAt) {
	}

	public record ResultRow(UUID skillId, Integer level, String label, String confidence, List<UUID> evidenceIds,
			Instant computedAt) {
	}

	private static final String SKILL_COLS = "id, name, aliases, category, is_soft, is_technical, description, topics";

	private static final String TARGET_COLS = "id, owner_id, role_name, research_run_id, status, status_reason, created_at";

	private final JdbcClient jdbc;

	SkillStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	// ------------------------------------------------------------------ catalog

	public List<SkillRow> catalog() {
		return jdbc.sql("SELECT " + SKILL_COLS + " FROM skill ORDER BY name").query(SkillStore::skill).list();
	}

	public Optional<SkillRow> skill(UUID id) {
		return jdbc.sql("SELECT " + SKILL_COLS + " FROM skill WHERE id = :id").param("id", id)
				.query(SkillStore::skill).optional();
	}

	/** Inserts a new catalog skill, or returns the one a concurrent insert created with the same name. */
	public UUID insertSkill(String name, String category, boolean soft, boolean technical) {
		return jdbc.sql("""
				INSERT INTO skill (name, category, is_soft, is_technical) VALUES (:name, :category, :soft, :technical)
				ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
				RETURNING id""").param("name", name).param("category", category).param("soft", soft)
				.param("technical", technical).query(UUID.class).single();
	}

	// ------------------------------------------------------------------ targets

	public int targetCount(UUID owner) {
		return jdbc.sql("SELECT count(*) FROM skill_target WHERE owner_id = :owner").param("owner", owner)
				.query(Integer.class).single();
	}

	public UUID insertTarget(UUID owner, String roleName, Instant now) {
		return jdbc.sql("""
				INSERT INTO skill_target (owner_id, role_name, created_at) VALUES (:owner, :role, :now) RETURNING id""")
				.param("owner", owner).param("role", roleName).param("now", Timestamp.from(now)).query(UUID.class)
				.single();
	}

	public void setRun(UUID owner, UUID targetId, UUID runId) {
		jdbc.sql("UPDATE skill_target SET research_run_id = :run WHERE id = :id AND owner_id = :owner")
				.param("run", runId).param("id", targetId).param("owner", owner).update();
	}

	public void setStatus(UUID targetId, String status, String reason) {
		jdbc.sql("UPDATE skill_target SET status = :status, status_reason = :reason WHERE id = :id")
				.param("status", status).param("reason", reason).param("id", targetId).update();
	}

	/** Moves a target from {@code from} to {@code to}; false when it wasn't in {@code from} (another worker won). */
	public boolean moveStatus(UUID targetId, String from, String to) {
		return jdbc.sql("UPDATE skill_target SET status = :to, status_reason = NULL WHERE id = :id AND status = :from")
				.param("to", to).param("from", from).param("id", targetId).update() == 1;
	}

	public List<TargetRow> targets(UUID owner) {
		return jdbc.sql("SELECT " + TARGET_COLS + " FROM skill_target WHERE owner_id = :owner ORDER BY created_at DESC")
				.param("owner", owner).query(SkillStore::target).list();
	}

	public Optional<TargetRow> target(UUID owner, UUID id) {
		return jdbc.sql("SELECT " + TARGET_COLS + " FROM skill_target WHERE id = :id AND owner_id = :owner")
				.param("id", id).param("owner", owner).query(SkillStore::target).optional();
	}

	/** The target researched by a run (event listeners have only the run id). */
	public Optional<TargetRow> targetForRun(UUID owner, UUID runId) {
		return jdbc.sql("SELECT " + TARGET_COLS
				+ " FROM skill_target WHERE research_run_id = :run AND owner_id = :owner")
				.param("run", runId).param("owner", owner).query(SkillStore::target).optional();
	}

	public boolean deleteTarget(UUID owner, UUID id) {
		return jdbc.sql("DELETE FROM skill_target WHERE id = :id AND owner_id = :owner").param("id", id)
				.param("owner", owner).update() == 1;
	}

	public void replaceTargetSkills(UUID targetId, List<TargetSkillRow> rows) {
		jdbc.sql("DELETE FROM target_skill WHERE target_id = :t").param("t", targetId).update();
		for (TargetSkillRow r : rows) {
			jdbc.sql("""
					INSERT INTO target_skill (target_id, skill_id, required_level, priority, claim_ids, origin)
					VALUES (:t, :s, :lvl, :p, CAST(:claims AS uuid[]), :origin)""").param("t", targetId)
					.param("s", r.skillId()).param("origin", r.origin() == null ? "RESEARCH" : r.origin())
					.param("lvl", r.requiredLevel()).param("p", r.priority()).param("claims", uuidArray(r.claimIds()))
					.update();
		}
	}

	/** Required skills, highest priority first. Callers check target ownership first. */
	public List<TargetSkillRow> targetSkills(UUID targetId) {
		return jdbc.sql("""
				SELECT s.id, s.name, s.category, s.is_soft, ts.required_level, ts.priority, ts.claim_ids, ts.origin
				  FROM target_skill ts JOIN skill s ON s.id = ts.skill_id
				 WHERE ts.target_id = :t
				 ORDER BY ts.priority DESC, ts.required_level DESC, s.name""").param("t", targetId)
				.query((rs, n) -> new TargetSkillRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
						rs.getBoolean(4), rs.getInt(5), rs.getInt(6), uuids(rs.getArray(7)), rs.getString(8)))
				.list();
	}

	// ------------------------------------------------------------------ self-rating

	public void upsertRating(UUID owner, UUID skillId, int rating, Instant now) {
		jdbc.sql("""
				INSERT INTO self_rating (owner_id, skill_id, rating, rated_at) VALUES (:owner, :skill, :r, :now)
				ON CONFLICT (owner_id, skill_id) DO UPDATE SET rating = EXCLUDED.rating, rated_at = EXCLUDED.rated_at""")
				.param("owner", owner).param("skill", skillId).param("r", rating).param("now", Timestamp.from(now))
				.update();
	}

	public void deleteRating(UUID owner, UUID skillId) {
		jdbc.sql("DELETE FROM self_rating WHERE owner_id = :owner AND skill_id = :skill").param("owner", owner)
				.param("skill", skillId).update();
	}

	public Map<UUID, Integer> ratings(UUID owner) {
		return jdbc.sql("SELECT skill_id, rating FROM self_rating WHERE owner_id = :owner").param("owner", owner)
				.query((rs, n) -> Map.entry(rs.getObject(1, UUID.class), rs.getInt(2))).list().stream()
				.collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
	}

	// ------------------------------------------------------------------ evidence + results

	/** Deletes the owner's evidence of one kind; returns the skills it was about (their results need recomputing). */
	public List<UUID> deleteEvidence(UUID owner, String sourceKind) {
		return jdbc.sql("DELETE FROM evidence WHERE owner_id = :owner AND source_kind = :kind RETURNING skill_id")
				.param("owner", owner).param("kind", sourceKind).query(UUID.class).list();
	}

	public UUID insertEvidence(UUID owner, UUID skillId, int rung, Integer level, boolean passed, String sourceKind,
			String refJson, String reasoning, Instant now) {
		return jdbc.sql("""
				INSERT INTO evidence (owner_id, skill_id, rung, demonstrated_level, passed, source_kind, ref, reasoning,
				                      observed_at)
				VALUES (:owner, :skill, :rung, :lvl, :passed, :kind, CAST(:ref AS jsonb), :why, :now) RETURNING id""")
				.param("owner", owner).param("skill", skillId).param("rung", rung).param("lvl", level)
				.param("passed", passed).param("kind", sourceKind).param("ref", refJson).param("why", reasoning)
				.param("now", Timestamp.from(now)).query(UUID.class).single();
	}

	public List<EvidenceRow> evidence(UUID owner, Collection<UUID> skillIds) {
		if (skillIds.isEmpty()) {
			return List.of();
		}
		return jdbc.sql("""
				SELECT id, skill_id, rung, demonstrated_level, passed, critical_gap, source_kind, ref::text, reasoning,
				       observed_at
				  FROM evidence WHERE owner_id = :owner AND skill_id = ANY (CAST(:skills AS uuid[]))
				 ORDER BY rung DESC, observed_at DESC""").param("owner", owner).param("skills", uuidArray(skillIds))
				.query((rs, n) -> new EvidenceRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
						rs.getInt(3), (Integer) rs.getObject(4), rs.getBoolean(5), rs.getString(6), rs.getString(7),
						rs.getString(8), rs.getString(9), rs.getTimestamp(10).toInstant()))
				.list();
	}

	public void upsertResult(UUID owner, UUID skillId, Integer level, String label, String confidence,
			List<UUID> evidenceIds, Instant now) {
		jdbc.sql("""
				INSERT INTO skill_result (owner_id, skill_id, verified_level, label, confidence, evidence_ids, computed_at)
				VALUES (:owner, :skill, :lvl, :label, :conf, CAST(:ids AS uuid[]), :now)
				ON CONFLICT (owner_id, skill_id) DO UPDATE SET verified_level = EXCLUDED.verified_level,
				  label = EXCLUDED.label, confidence = EXCLUDED.confidence, evidence_ids = EXCLUDED.evidence_ids,
				  computed_at = EXCLUDED.computed_at""").param("owner", owner).param("skill", skillId)
				.param("lvl", level).param("label", label).param("conf", confidence).param("ids", uuidArray(evidenceIds))
				.param("now", Timestamp.from(now)).update();
	}

	public void deleteResult(UUID owner, UUID skillId) {
		jdbc.sql("DELETE FROM skill_result WHERE owner_id = :owner AND skill_id = :skill").param("owner", owner)
				.param("skill", skillId).update();
	}

	public List<ResultRow> results(UUID owner) {
		return jdbc.sql("""
				SELECT skill_id, verified_level, label, confidence, evidence_ids, computed_at
				  FROM skill_result WHERE owner_id = :owner""").param("owner", owner)
				.query((rs, n) -> new ResultRow(rs.getObject(1, UUID.class), (Integer) rs.getObject(2),
						rs.getString(3), rs.getString(4), uuids(rs.getArray(5)), rs.getTimestamp(6).toInstant()))
				.list();
	}

	/** The seeded skill list of a role (D-124). */
	public List<BaselineRow> baseline(String roleKey) {
		return jdbc.sql("SELECT skill_id, required_level, priority FROM role_baseline WHERE role_key = :k")
				.param("k", roleKey).query((rs, n) -> new BaselineRow(rs.getObject(1, UUID.class), rs.getInt(2),
						rs.getInt(3)))
				.list();
	}

	/** A cached AI-built role skill list (D-125) made after {@code since}; empty when there is none that fresh. */
	public List<TargetSkillRow> blueprint(String roleKey, Instant since) {
		return jdbc.sql("""
				SELECT b.skill_id, b.required_level, b.priority, b.origin
				  FROM role_blueprint r JOIN role_blueprint_skill b ON b.role_key = r.role_key
				 WHERE r.role_key = :k AND r.created_at >= :since""").param("k", roleKey).param("since",
				java.sql.Timestamp.from(since))
				.query((rs, n) -> new TargetSkillRow(rs.getObject(1, UUID.class), null, null, false, rs.getInt(2),
						rs.getInt(3), List.of(), rs.getString(4)))
				.list();
	}

	/** Replaces the role's cached blueprint. Claims are not cached: they belong to one user's run. */
	public void saveBlueprint(String roleKey, String roleName, List<TargetSkillRow> rows, Instant now) {
		jdbc.sql("DELETE FROM role_blueprint WHERE role_key = :k").param("k", roleKey).update();
		jdbc.sql("INSERT INTO role_blueprint (role_key, role_name, created_at) VALUES (:k, :n, :now)")
				.param("k", roleKey).param("n", roleName).param("now", java.sql.Timestamp.from(now)).update();
		for (TargetSkillRow r : rows) {
			jdbc.sql("""
					INSERT INTO role_blueprint_skill (role_key, skill_id, required_level, priority, origin)
					VALUES (:k, :s, :lvl, :p, :o) ON CONFLICT DO NOTHING""").param("k", roleKey)
					.param("s", r.skillId()).param("lvl", r.requiredLevel()).param("p", r.priority())
					.param("o", r.origin()).update();
		}
	}

	/** Fills description / topics the catalog doesn't have yet; curated text is never overwritten. */
	public void fillSkillInfo(UUID skillId, String description, List<String> topics) {
		jdbc.sql("""
				UPDATE skill SET description = COALESCE(description, :d),
				       topics = CASE WHEN topics IS NULL OR cardinality(topics) = 0 THEN CAST(:t AS text[]) ELSE topics END
				 WHERE id = :id""").param("id", skillId).param("d", description).param("t", textArray(topics))
				.update();
	}

	/** Adds "skill needs requires first" unless it would close a cycle (requires already reaches skill). */
	public boolean addPrerequisite(UUID skillId, UUID requiresId) {
		if (skillId.equals(requiresId)) {
			return false;
		}
		Boolean cycle = jdbc.sql("""
				WITH RECURSIVE reach(id) AS (
				    SELECT requires_skill_id FROM skill_prerequisite WHERE skill_id = :r
				  UNION
				    SELECT p.requires_skill_id FROM skill_prerequisite p JOIN reach ON p.skill_id = reach.id
				)
				SELECT EXISTS (SELECT 1 FROM reach WHERE id = :s)""").param("r", requiresId).param("s", skillId)
				.query(Boolean.class).single();
		if (Boolean.TRUE.equals(cycle)) {
			return false;
		}
		return jdbc.sql("""
				INSERT INTO skill_prerequisite (skill_id, requires_skill_id) VALUES (:s, :r) ON CONFLICT DO NOTHING""")
				.param("s", skillId).param("r", requiresId).update() == 1;
	}

	/** A Postgres text[] literal; every element quoted and escaped. */
	static String textArray(List<String> items) {
		return items.stream().map(s -> "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"")
				.collect(Collectors.joining(",", "{", "}"));
	}

	public Map<UUID, SkillRow> skills(Collection<UUID> ids) {
		if (ids.isEmpty()) {
			return Map.of();
		}
		return jdbc.sql("SELECT " + SKILL_COLS + " FROM skill WHERE id = ANY (CAST(:ids AS uuid[]))")
				.param("ids", uuidArray(ids)).query(SkillStore::skill).list().stream()
				.collect(Collectors.toMap(SkillRow::id, r -> r));
	}

	// ------------------------------------------------------------------ prerequisites

	/** Every prerequisite edge reachable from {@code skillIds} (their prerequisites, theirs, …). */
	public List<String[]> prerequisiteClosure(Collection<UUID> skillIds) {
		if (skillIds.isEmpty()) {
			return List.of();
		}
		return jdbc.sql("""
				WITH RECURSIVE reach(skill_id, requires_skill_id) AS (
				    SELECT skill_id, requires_skill_id FROM skill_prerequisite
				     WHERE skill_id = ANY (CAST(:skills AS uuid[]))
				  UNION
				    SELECT p.skill_id, p.requires_skill_id FROM skill_prerequisite p
				      JOIN reach r ON p.skill_id = r.requires_skill_id
				)
				SELECT skill_id::text, requires_skill_id::text FROM reach""").param("skills", uuidArray(skillIds))
				.query((rs, n) -> new String[] { rs.getString(1), rs.getString(2) }).list();
	}

	// ------------------------------------------------------------------ mapping

	private static SkillRow skill(ResultSet rs, int n) throws SQLException {
		return new SkillRow(rs.getObject(1, UUID.class), rs.getString(2), strings(rs.getArray(3)), rs.getString(4),
				rs.getBoolean(5), rs.getBoolean(6), rs.getString(7), strings(rs.getArray(8)));
	}

	private static TargetRow target(ResultSet rs, int n) throws SQLException {
		return new TargetRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
				rs.getObject(4, UUID.class), rs.getString(5), rs.getString(6), rs.getTimestamp(7).toInstant());
	}

	private static List<String> strings(Array a) throws SQLException {
		return a == null ? List.of() : List.of((String[]) a.getArray());
	}

	private static List<UUID> uuids(Array a) throws SQLException {
		return a == null ? List.of() : List.of((UUID[]) a.getArray());
	}

	/** A Postgres array literal of UUIDs (bound as text and cast in SQL; UUIDs need no escaping). */
	static String uuidArray(Collection<UUID> ids) {
		return ids.stream().map(UUID::toString).collect(Collectors.joining(",", "{", "}"));
	}

}
