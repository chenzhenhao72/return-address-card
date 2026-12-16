import { readFile,readdir } from 'node:fs/promises';
import pg from 'pg';

export async function transaction(pool, fn) {
  const client=await pool.connect();
  let broken=false;
  try {
    await client.query('BEGIN');
    const result=await fn(client);
    await client.query('COMMIT');
    return result;
  } catch(e) {
    try { await client.query('ROLLBACK'); } catch { broken=true; }
    throw e;
  } finally { client.release(broken); }
}

export async function openDatabase(url,dir=new URL('./migrations/',import.meta.url)) {
  const pool=new pg.Pool({connectionString:url, connectionTimeoutMillis:4000, max:12});
  pool.on('error',()=>console.error('Idle PostgreSQL connection lost'));
  try {
    const ddl=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
    await transaction(pool,async c=>{
      await c.query('SELECT pg_advisory_xact_lock(28114017)');
      await c.query('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
      const applied=new Set((await c.query('SELECT version FROM schema_migrations')).rows.map(r=>r.version));
      const files=(await readdir(dir)).filter(f=>/^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
      for(const version of ['0000_schema',...files]) {
        if(applied.has(version)) continue;
        await c.query(version==='0000_schema'?ddl:await readFile(new URL(version,dir),'utf8'));
        await c.query('INSERT INTO schema_migrations(version) VALUES ($1)',[version]);
      }
    });
    return pool;
  } catch(e) { await pool.end(); throw e; }
}
