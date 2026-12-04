-- Skill Proof Engine, part 1 (P21): catalog, targets, required skills, self-ratings, evidence, computed results.
-- TECHSPEC §7.9. assessment / roadmap_step / passport / github_link / repo_* arrive with their phases (P22–P27).
-- skill_target.status / status_reason are additions (D-115): the target page must show "researching",
-- "reading the findings", "ready" or "failed, retry" without guessing from the run.

CREATE TABLE skill (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL UNIQUE,
  aliases      text[] NOT NULL DEFAULT '{}',
  category     text NOT NULL,
  is_soft      boolean NOT NULL DEFAULT false,
  is_technical boolean NOT NULL DEFAULT true
);

CREATE TABLE skill_prerequisite (
  skill_id          uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  requires_skill_id uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  PRIMARY KEY (skill_id, requires_skill_id),
  CHECK (skill_id <> requires_skill_id)
);

CREATE TABLE skill_target (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  role_name       text NOT NULL CHECK (length(role_name) BETWEEN 2 AND 120),
  research_run_id uuid REFERENCES research_run(id) ON DELETE SET NULL,
  status          text NOT NULL DEFAULT 'RESEARCHING'
                  CHECK (status IN ('RESEARCHING','EXTRACTING','READY','FAILED')),
  status_reason   text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_skill_target_owner ON skill_target (owner_id, created_at DESC);
CREATE INDEX ix_skill_target_run ON skill_target (research_run_id);

CREATE TABLE target_skill (
  target_id      uuid NOT NULL REFERENCES skill_target(id) ON DELETE CASCADE,
  skill_id       uuid NOT NULL REFERENCES skill(id),
  required_level smallint NOT NULL CHECK (required_level BETWEEN 1 AND 5),
  priority       smallint NOT NULL CHECK (priority BETWEEN 1 AND 5),
  claim_ids      uuid[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (target_id, skill_id)
);

CREATE TABLE self_rating (
  owner_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skill(id),
  rating   smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  rated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, skill_id)
);

CREATE TABLE evidence (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id           uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  skill_id           uuid NOT NULL REFERENCES skill(id),
  rung               smallint NOT NULL CHECK (rung BETWEEN 1 AND 5),
  demonstrated_level smallint CHECK (demonstrated_level BETWEEN 1 AND 5),
  passed             boolean NOT NULL,
  critical_gap       text,
  source_kind        text NOT NULL CHECK (source_kind IN ('RESUME','REPO','DEFENSE','CHALLENGE','SELF_REPORT')),
  ref                jsonb NOT NULL,
  reasoning          text NOT NULL,
  observed_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_evidence_owner_skill ON evidence (owner_id, skill_id);

CREATE TABLE skill_result (
  owner_id       uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  skill_id       uuid NOT NULL REFERENCES skill(id),
  verified_level smallint CHECK (verified_level BETWEEN 1 AND 5),
  label          text NOT NULL CHECK (label IN ('VERIFIED','CLAIMED','UNVERIFIED','SELF_REPORTED')),
  confidence     text NOT NULL CHECK (confidence IN ('HIGH','MEDIUM','LOW','NONE')),
  evidence_ids   uuid[] NOT NULL,
  user_confirmed boolean NOT NULL DEFAULT false,
  computed_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, skill_id)
);

-- research_run.skill_target_id existed without a key; a deleted target leaves its run as a normal report
ALTER TABLE research_run ADD CONSTRAINT fk_run_skill_target
  FOREIGN KEY (skill_target_id) REFERENCES skill_target(id) ON DELETE SET NULL;
