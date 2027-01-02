-- Migration 001: Initial CloudDeploy Platform Schema
-- Run via: psql "$DATABASE_URL" -f src/models/migrations/001_init.sql

BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(64) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

\ir ../schema.sql

INSERT INTO schema_migrations (version)
VALUES ('001_init')
ON CONFLICT (version) DO NOTHING;

COMMIT;
