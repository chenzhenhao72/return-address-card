import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {transaction} from './db.mjs';

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, 5 bits per character
const group=s=>s.match(/.{4}/g).join('-');
export const newCode=()=>group(Array.from(randomBytes(16),b=>alphabet[b&31]).join(''));
export function canonicalCode(input) {
  const raw=input.trim();
  if(raw.length===43) return raw; // old base64url cards are case-sensitive
  const compact=raw.replace(/\s/g,'');
  return /^[a-hj-np-z2-9]{4}(?:-?[a-hj-np-z2-9]{4}){3}$/i.test(compact)
    ? group(compact.replaceAll('-','').toUpperCase()) : raw;
}

export async function issueCards(db,vault,digest,{count,minutes},generate=newCode,inTransaction=false) {
  // Each INSERT is atomic. Regenerate the whole batch only for a code collision.
  for(let attempt=0;attempt<4;attempt++){
    const codes=Array.from({length:count},()=>generate());
    const ids=codes.map(()=>randomUUID());
    try {
      if(inTransaction) await db.query('SAVEPOINT mint_cards');
      await db.query(`INSERT INTO cards(id,code_digest,duration_minutes,code_encrypted)
        SELECT id,decode(hex,'hex'),$3,encrypted FROM unnest($1::uuid[],$2::text[],$4::bytea[]) AS x(id,hex,encrypted)`,
        [ids,codes.map(s=>digest('code',s).toString('hex')),minutes,codes.map((code,i)=>vault.encrypt(ids[i],code))]);
      return {codes,issued:codes.map((code,i)=>({id:ids[i],code}))};
    } catch(e) {
      if(e.code!=='23505'||e.constraint!=='cards_code_digest_key'||attempt===3) throw e;
      if(inTransaction) await db.query('ROLLBACK TO SAVEPOINT mint_cards');
    }
  }
}

const order='created_at DESC,id';
const snapshot=rows=>createHash('sha256').update(rows.map(r=>r.id).join(',')).digest('hex');
export async function listCards(db,vault) {
  const {rows}=await db.query(`SELECT id,created_at,CASE WHEN revoked_at IS NULL THEN code_encrypted END AS code_encrypted,duration_minutes,activated_at,expires_at,revoked_at,
    CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN activated_at IS NULL THEN 'unused'
      WHEN expires_at<=now() THEN 'expired' ELSE 'active' END AS status
    FROM cards ORDER BY ${order}`);
  return {cards:rows.map(vault.expose),snapshot:snapshot(rows)};
}

const invalid=()=>Object.assign(new Error('Invalid selection'),{statusCode:400});
const changed=()=>Object.assign(new Error('Selection changed'),{statusCode:409});
async function resolveSelection(client,body) {
  if(!body || typeof body!=='object') throw invalid();
  if('cards' in body) {
    if(Object.keys(body).length!==1 || !Array.isArray(body.cards)) throw invalid();
    return body.cards;
  }
  // Large batches use positions bound to the exact ordered UUID list, not mutable page numbers.
  const {snapshot:expected,unused,active}=body;
  if(Object.keys(body).length!==3 || !Array.isArray(unused)||!Array.isArray(active)||
    unused.length+active.length>1000||typeof expected!=='string'||expected.length!==64) throw invalid();
  const {rows}=await client.query('SELECT id FROM cards ORDER BY '+order);
  if(snapshot(rows)!==expected) throw changed();
  return ['unused','active'].flatMap(status=>body[status].map(i=>{
    if(!Number.isSafeInteger(i)||i<0||i>=rows.length) throw invalid();
    return {id:rows[i].id,status};
  }));
}

export function revokeBatch(db,body) {
  return transaction(db,async client=>{
    const selected=await resolveSelection(client,body);
    if(!selected.length||selected.length>1000||selected.some(r=>!r||typeof r.id!=='string'||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(r.id)||
      !['unused','active'].includes(r.status))) throw invalid();
    const ids=selected.map(r=>r.id);
    if(new Set(ids).size!==ids.length) throw invalid();
    // Lock in deterministic order before taking a single server timestamp for all rows.
    await client.query('SELECT id FROM cards WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids]);
    const result=await client.query(`UPDATE cards c SET revoked_at=statement_timestamp()
      FROM unnest($1::uuid[], $2::text[]) AS wanted(id,state)
      WHERE c.id=wanted.id AND c.revoked_at IS NULL AND
        ((wanted.state='unused' AND c.activated_at IS NULL) OR
         (wanted.state='active' AND c.expires_at>statement_timestamp()))`,[ids,selected.map(r=>r.status)]);
    if(result.rowCount!==ids.length) throw changed(); // rollback every row on mismatch
    return {revoked:result.rowCount};
  });
}

// Serialize retries across processes. Both cards and receipt commit or neither does.
export function issueOnce(db,vault,digest,{requestId,count,minutes}) {
  return transaction(db, async c=>{
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text, 1))',[requestId]);
    const {rows:[batch]}=await c.query('SELECT minutes,card_ids FROM card_batches WHERE request_id=$1',[requestId]);
    if(batch) {
      if(batch.minutes!==minutes || batch.card_ids.length!==count) throw changed();
      const {rows}=await c.query(`SELECT id,code_encrypted FROM cards
        WHERE id=ANY($1::uuid[]) AND revoked_at IS NULL
        AND activated_at IS NULL
        ORDER BY array_position($1::uuid[],id) FOR SHARE`,[batch.card_ids]);
      if(rows.length!==count) throw changed();
      const issued=rows.map(vault.expose);
      if(issued.some(row=>!row.code)) throw changed();
      return {codes:issued.map(r=>r.code),issued};
    }
    const result=await issueCards(c,vault,digest,{count,minutes},newCode,true);
    await c.query('INSERT INTO card_batches(request_id,minutes,card_ids) VALUES ($1,$2,$3)',
      [requestId,minutes,result.issued.map(r=>r.id)]);
    return result;
  });
}
