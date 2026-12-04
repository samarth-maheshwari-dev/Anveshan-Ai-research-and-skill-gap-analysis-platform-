-- AI-built role blueprints (D-125): any role (tech or not) gets its skill list from the research + one AI call;
-- the result is cached per role so the next user asking for the same role gets it without a run or an AI call.
-- Fresh for 60 days (code), then the next request rebuilds it, so new trends come in.

CREATE TABLE role_blueprint (
  role_key   text PRIMARY KEY,
  role_name  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE role_blueprint_skill (
  role_key       text NOT NULL REFERENCES role_blueprint(role_key) ON DELETE CASCADE,
  skill_id       uuid NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  required_level smallint NOT NULL CHECK (required_level BETWEEN 1 AND 5),
  priority       smallint NOT NULL CHECK (priority BETWEEN 1 AND 5),
  origin         text NOT NULL CHECK (origin IN ('RESEARCH','ROLE_BASELINE','GENERAL')),
  PRIMARY KEY (role_key, skill_id)
);

-- "test automation" is its own skill now when the AI names it; keep Unit testing for unit tests
UPDATE skill SET aliases = array_remove(aliases, 'test automation') WHERE name = 'Unit testing';
