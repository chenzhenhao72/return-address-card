# 数据库初始化与迁移

[English](../en/DATABASE.md) · [Return Address Card](../../README.md)

PostgreSQL 16。三个 Compose 项目分别使用 return-address-demo_data、return-address-dev_data、return-address-prod_data。空卷执行 [bootstrap.sql](../../database/bootstrap.sql) 创建无超级权限的应用角色。进程连接后持事务锁，执行唯一业务基线 [schema.sql](../../server/schema.sql) 与按文件名排序的迁移，失败全回滚。首次仅插入文案；账号来自环境。
- `cards`: id uuid PK, code_digest bytea UNIQUE, code_encrypted bytea, session_digest bytea UNIQUE, duration_minutes int, created_at / activated_at / expires_at / revoked_at timestamptz.
- `card_batches`: request_id uuid PK, minutes int, card_ids uuid[], created_at timestamptz.
- `admin_sessions`: digest bytea PK, expires_at timestamptz.
- `site_copy`: id int PK (=1), title / hint text.
- `schema_migrations`: version text PK, applied_at timestamptz.

## 独立数据库

仅对新空库运行。使用可建库、建角色并授权的管理员，配置正确的 PGHOST/PGUSER；最后一条用应用角色手动执行幂等基线，可省略交由启动处理。

```bash
export APP_DB_ROLE=return_app
export PG_PASSWORD="$(openssl rand -hex 32)"
createdb return_address
psql -X -v ON_ERROR_STOP=1 -d return_address -f database/bootstrap.sql
PGPASSWORD="$PG_PASSWORD" psql -X -h 127.0.0.1 -U return_app -d return_address -v ON_ERROR_STOP=1 -f server/schema.sql
```

将随机密码妥善保存，按 `postgresql://return_app:<PG_PASSWORD>@127.0.0.1:5432/return_address` 设置 Node 的 DATABASE_URL，切勿打印。仅使用独立库时跳过 Compose db。新迁移放 server/migrations/0002_description.sql，保持四位递增编号，不改已执行文件，不写事务边界。查看版本：`SELECT * FROM schema_migrations ORDER BY version;`。旧卷修改环境密码不会更新数据库角色。
