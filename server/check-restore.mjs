import {createHmac,timingSafeEqual} from 'node:crypto';
import pg from 'pg';
import {cardVault} from './card-vault.mjs';
const url=new URL(process.env.DATABASE_URL);
if(!/^rac_check_[a-f0-9]{12}$/.test(process.argv[2])) throw Error('Expected temporary database');
url.pathname='/'+process.argv[2];
const db=new pg.Client({connectionString:url.href});
try{
  await db.connect();
  const vault=cardVault(process.env);
  for(const table of ['site_copy','admin_sessions','card_batches','schema_migrations','cards']){
    const n=Number((await db.query('SELECT count(*) FROM '+table)).rows[0].count);
    if((table==='site_copy'&&n!==1)||(table==='schema_migrations'&&!n)) throw Error('Missing rows');
    console.log(table,n);
  }
  await db.query('SELECT id,title,hint FROM site_copy LIMIT 0');
  await db.query('SELECT request_id,minutes,card_ids,created_at FROM card_batches LIMIT 0');
  await db.query('SELECT digest,expires_at FROM admin_sessions LIMIT 0');
  const states={unused:0,active:0,expired:0,revoked:0};
  let cursor=null;
  for(;;){
    const {rows}=await db.query(`SELECT id,code_digest,code_encrypted,session_digest,duration_minutes,created_at,
      activated_at,expires_at,revoked_at,expires_at<=now() AS expired FROM cards
      WHERE $1::uuid IS NULL OR id>$1 ORDER BY id LIMIT 500`,[cursor]);
    if(!rows.length)break;
    for(const row of rows){
      const {code}=vault.expose(row);
      if(!code||!timingSafeEqual(row.code_digest,createHmac('sha256',process.env.APP_SECRET).update('code\0'+code).digest()))
        throw Error('Card key mismatch');
      if(row.activated_at && row.expires_at-row.activated_at!==row.duration_minutes*60000)
        throw Error('Invalid card lifetime');
      states[row.revoked_at?'revoked':!row.activated_at?'unused':row.expired?'expired':'active']++;
      cursor=row.id;
    }
  }
  console.log('Verified',states);
} catch {
  console.error('Restore validation failed: check schema and both application keys.');
  process.exitCode=1;
} finally {await db.end()}
