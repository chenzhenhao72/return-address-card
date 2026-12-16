# Database and migrations

[中文](../zh-CN/DATABASE.md) · [Return Address Card](../../README.en.md)

PostgreSQL 16. Separate volumes return-address-demo_data, return-address-dev_data and return-address-prod_data. [bootstrap.sql](../../database/bootstrap.sql) creates the non-superuser on a fresh volume. At boot an advisory transaction lock protects the sole business [schema.sql](../../server/schema.sql) and sorted migrations. Failures roll back. Only site copy is seeded; no SQL admin.
- `cards`: id uuid PK, code_digest bytea UNIQUE, code_encrypted bytea, session_digest bytea UNIQUE, duration_minutes int, created_at / activated_at / expires_at / revoked_at timestamptz.
- `card_batches`: request_id uuid PK, minutes int, card_ids uuid[], created_at timestamptz.
- `admin_sessions`: digest bytea PK, expires_at timestamptz.
- `site_copy`: id int PK (=1), title / hint text.
- `schema_migrations`: version text PK, applied_at timestamptz.

## Standalone server

New databases only. Connect as an administrator able to create databases, roles and grants. Set PGHOST/PGUSER appropriately. The final command runs the idempotent baseline as the app role; startup can do that instead.

```bash
export APP_DB_ROLE=return_app
export PG_PASSWORD="$(openssl rand -hex 32)"
createdb return_address
psql -X -v ON_ERROR_STOP=1 -d return_address -f database/bootstrap.sql
PGPASSWORD="$PG_PASSWORD" psql -X -h 127.0.0.1 -U return_app -d return_address -v ON_ERROR_STOP=1 -f server/schema.sql
```

Store the generated password securely. Set Node DATABASE_URL using `postgresql://return_app:<PG_PASSWORD>@127.0.0.1:5432/return_address` without printing it. Skip Compose db for this path. Add immutable ordered files like server/migrations/0002_description.sql without transaction boundaries. Inspect `SELECT * FROM schema_migrations ORDER BY version;`. Editing password variables does not update existing roles.
