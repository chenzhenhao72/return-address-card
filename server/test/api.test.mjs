import {issueCards} from '../card-management.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdtemp, rm, writeFile, stat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import pg from 'pg';
import http from 'node:http';
import { once } from 'node:events';
import { buildApp, listen } from '../app.mjs';

const docker = (...args) => execFileSync('docker', args, {encoding:'utf8', timeout:120000}).trim();
const name = 'render-test-' + randomUUID(), password = randomBytes(24).toString('hex');
const origin = 'https://example.test';
const headers = {host: 'example.test', origin};
const fields = {name:'示例',phone:'13800000001',address:'测试地址'};
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXn0AAAAASUVORK5CYII=', 'base64');
let db, app, dir, admin, renderCalls = 0, started = false, env;
const cookie = res => res.headers['set-cookie'].split(';')[0];
function api(method, url, payload, token, extra = {}) {
  if(method==='POST' && url==='/api/admin/cards') payload={requestId:randomUUID(),...payload};
  return app.inject({method, url, payload, headers:{...headers,...(token && {cookie:token}),...extra}});
}
async function mint() {
  const r = await api('POST','/api/admin/cards',{count:1,minutes:15},admin);
  assert.equal(r.statusCode,200,r.body); return r.json().codes[0];
}
const cards = async () => (await api('GET','/api/admin/cards',undefined,admin)).json().cards;
const render = (code, token, more = {}) => api('POST','/api/render',{...fields,...more,...(code && {code})},token);
before(async () => {
  // Never read DATABASE_URL: derive the endpoint solely from our new container.
  docker('run','--detach','--rm','--name',name,'-e','POSTGRES_PASSWORD='+password,
    '-p','127.0.0.1::5432','postgres:16-alpine');
  started = true;
  const port = /^127\.0\.0\.1:(\d+)$/.exec(docker('port',name,'5432/tcp'))[1];
  const url = 'postgresql://postgres:'+password+'@127.0.0.1:'+port+'/postgres';
  db = new pg.Pool({connectionString:url,connectionTimeoutMillis:1000});
  for(let i=0;;i++) { try { await db.query('select 1'); break; } catch(e) { if(i===100) throw e; await sleep(200); } }
  dir = await mkdtemp('/tmp/rac-');
  await writeFile(join(dir,'index.html'),'fixture-index');
  env = {APP_MODE:'production',SOCKET_PATH:join(dir,'app.sock'),SOCKET_GID:String(process.getgid()),APP_ORIGIN:origin,ADMIN_USERNAME:'admin',CARD_ENCRYPTION_KEY:randomBytes(32).toString("hex"), DATABASE_URL:url, ADMIN_PASSWORD:password, APP_SECRET:randomBytes(32).toString('hex'),STATIC_DIR:dir};
  app = await buildApp({env,renderPNG:async input => {
    renderCalls++;
    if (input.name==='overflow') throw Object.assign(new Error('private address'),{statusCode:422});
    if (input.name==='failure') throw new Error('private address');
    assert.deepEqual(input,fields); await sleep(15); return png;
  }});
  const r = await api('POST','/api/admin/login',{username:'admin',password});
  assert.equal(r.statusCode,200,r.body); admin=cookie(r);
  assert.match(r.headers['set-cookie'],/HttpOnly/); assert.match(r.headers['set-cookie'],/Secure/);
});
after(async () => {
  try { await app?.close(); await db?.end(); }
  finally { try { if(started) docker('rm','-f','-v',name); } finally { if(dir) await rm(dir,{recursive:true,force:true}); } }
});

test('health, static serving, copy persistence and admin write origin',async () => {
  assert.equal((await api('GET','/healthz')).statusCode,200);
  assert.equal((await api('GET','/')).body,'fixture-index');
  assert.equal((await api('GET','/admin')).body,'fixture-index');
  const slash=await api('GET','/admin/');assert.equal(slash.statusCode,308);assert.equal(slash.headers.location,'/admin');
  assert.equal((await api('POST','/api/admin/login',{password})).statusCode,400);
  assert.equal((await api('POST','/api/admin/login',{username:'other',password})).statusCode,401);
  assert.equal((await api('GET','/api/admin/cards')).statusCode,401);
  const copy={title:'标题',hint:'提示'};
  for(const originValue of ['https://elsewhere.test','http://example.test','null','']) {
    assert.equal((await api('PUT','/api/admin/copy',copy,admin,{origin:originValue})).statusCode,403);
  }
  assert.equal((await api('PUT','/api/admin/copy',copy,admin)).statusCode,200);
  assert.deepEqual((await api('GET','/api/copy')).json(),copy);
  assert.equal((await api('POST','/api/admin/cards',{count:-1,minutes:15},admin)).statusCode,400);
});

test('retired preview returns no image and never calls renderer or activates a card',async()=>{
  const code=await mint(), before=await cards(), calls=renderCalls;
  for(const body of [fields,{...fields,code}]) {
    const r=await api('POST','/api/preview',body);
    assert.equal(r.statusCode,410); assert.match(r.headers['content-type'],/application\/json/);
    assert.equal(r.headers['cache-control'],'no-store'); assert.equal(r.headers['set-cookie'],undefined);
  }
  assert.equal((await render()).statusCode,401);
  assert.equal(renderCalls,calls);assert.deepEqual(await cards(),before);
});

test('retry keys are required, durable and atomic across concurrent requests; revoked codes stay private',async()=>{
  const data={requestId:randomUUID(),count:2,minutes:20};
  const post=(params=data)=>api('POST','/api/admin/cards',params,admin);
  assert.equal((await post({...data,requestId:undefined})).statusCode,400);
  const before=(await cards()).length;
  const results=await Promise.all([post(),post(),post()]);
  const first=results[0].json();
  for(const r of results) {assert.equal(r.statusCode,200);assert.deepEqual(r.json(),first)}
  assert.equal((await cards()).length,before+2);
  assert.equal((await post({...data,minutes:21})).statusCode,409);
  const {id,code}=first.issued[0];
  assert.equal((await api('POST','/api/admin/cards/'+id+'/revoke',undefined,admin)).statusCode,200);
  assert.equal((await cards()).find(c=>c.id===id).code,null);
  const replay=await post();
  assert.equal(replay.statusCode,409);assert.ok(!replay.body.includes(code));
  assert.equal((await cards()).length,before+2);
});

test('a retry never resends an activated card or reissues its siblings',async()=>{
  const body={requestId:randomUUID(),count:2,minutes:5256000};
  const issue=()=>api('POST','/api/admin/cards',body,admin);
  const before=(await cards()).length;
  const first=await issue();
  assert.equal(first.statusCode,200);
  const {codes}=first.json();
  assert.equal((await render(codes[0])).statusCode,200);
  const retry=await issue();
  assert.equal(retry.statusCode,409);
  for(const code of codes)assert.ok(!retry.body.includes(code));
  assert.equal((await cards()).length,before+2);
  assert.equal((await api('POST','/api/admin/cards',{count:1,minutes:5256001},admin)).statusCode,400);
});

test('malformed phone numbers cannot consume a card',async()=>{
  const code=await mint(), calls=renderCalls;
  for(const phone of ['1','abc','13800000001x','13800000001 13900000002'])
    assert.equal((await render(code,null,{phone})).statusCode,422);
  assert.equal(renderCalls,calls);
  assert.equal((await cards()).find(c=>c.code===code).status,'unused');
  assert.equal((await render(code)).statusCode,200);
});

test('issuance maps every returned code to its revocation ID',async()=>{
  const r=await api('POST','/api/admin/cards',{count:3,minutes:2},admin);
  const {codes,issued}=r.json(); assert.equal(codes.length,3); assert.deepEqual(issued.map(c=>c.code),codes);
  assert.equal(new Set(issued.map(c=>c.id)).size,3);
  for(const {id,code} of issued) {
    assert.equal((await render(code)).statusCode,200);
    assert.equal((await api('POST','/api/admin/cards/'+id+'/revoke',undefined,admin)).statusCode,200);
    assert.equal((await render(code)).statusCode,401);
  }
});

test('encrypted codes survive restart; legacy cards still work; ciphertext is bound to row', async()=>{
  const issue=await api('POST','/api/admin/cards',{count:2,minutes:10},admin);
  const [one,two]=issue.json().issued;
  const listed=await api('GET','/api/admin/cards',undefined,admin);
  assert.equal(listed.headers['cache-control'],'no-store');
  assert.ok(listed.json().cards.some(c=>c.id===one.id && c.code===one.code));
  const {rows:[row]}=await db.query('SELECT code_encrypted FROM cards WHERE id=$1',[one.id]);
  assert.ok(Buffer.isBuffer(row.code_encrypted) && !row.code_encrypted.includes(one.code));
  const next=await buildApp({env,renderPNG:()=>png});
  try {
    const res=await next.inject({method:'GET',url:'/api/admin/cards',headers:{...headers,cookie:admin}});
    assert.ok(res.json().cards.some(c=>c.id===two.id && c.code===two.code));
  } finally {await next.close()}
  await db.query('UPDATE cards SET code_encrypted=NULL WHERE id=$1',[one.id]);
  await db.query('UPDATE cards SET code_encrypted=$1 WHERE id=$2',[row.code_encrypted,two.id]);
  const list=await cards();
  assert.equal(list.find(c=>c.id===one.id).code,null);
  const bad=list.find(c=>c.id===two.id);
  assert.ok(bad.code===null && bad.code_unavailable===true);
  const used=await render(one.code);
  assert.equal(used.statusCode,200);
  assert.equal((await api('GET','/api/admin/cards',undefined,cookie(used))).statusCode,401);
  assert.equal((await render(two.code)).statusCode,200);
});
test('reject missing, invalid or shared encryption key',async()=>{
  for(const key of [undefined,'bad',env.APP_SECRET]) {
    await assert.rejects(buildApp({env:{...env,CARD_ENCRYPTION_KEY:key},renderPNG:()=>png}),/CARD_ENCRYPTION_KEY/);
  }
});

test('first successful render activates once; overflow/failure roll back; cookie reuse and revocation',async () => {
  const code=await mint(), card=(await cards())[0];
  assert.equal(card.status,'unused');
  assert.deepEqual(Object.keys(card).sort(), ['code','id','created_at','duration_minutes','activated_at','expires_at','revoked_at','status'].sort());
  const stored=await db.query('SELECT * FROM cards WHERE id=$1',[card.id]);
  assert.ok(!JSON.stringify(stored.rows).includes(code));
  const n=renderCalls; assert.equal((await render('not-a-card')).statusCode,401); assert.equal(renderCalls,n);
  for(const [name,status] of [['overflow',422],['failure',500]]) {
    const r=await render(code,null,{name}); assert.equal(r.statusCode,status); assert.ok(!r.body.includes('private address'));
    assert.ok(!r.headers['set-cookie']); assert.equal((await cards())[0].activated_at,null);
  }
  await db.query(`CREATE TABLE activation_updates(id uuid);
    CREATE FUNCTION record_activation() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN INSERT INTO activation_updates VALUES (NEW.id); RETURN NEW; END $$;
    CREATE TRIGGER track_activation AFTER UPDATE OF activated_at ON cards FOR EACH ROW EXECUTE FUNCTION record_activation()`);
  const pair = await Promise.all([render(code),render(code)]);
  assert.deepEqual(pair.map(r=>r.statusCode),[200,200]);
  const r=pair.find(r=>r.statusCode===200), token=cookie(r);
  assert.deepEqual(r.rawPayload,png); assert.equal(r.headers['content-type'],'image/png');
  assert.match(r.headers['content-disposition'],/^attachment; filename="[\da-f-]+\.png"$/);
  assert.match(r.headers['set-cookie'],/HttpOnly/); assert.match(r.headers['set-cookie'],/Secure/);
  const active=(await cards())[0]; assert.equal(active.status,'active');
  assert.equal(Date.parse(active.expires_at)-Date.parse(active.activated_at),900000);
  const fresh=await render(code); assert.equal(fresh.statusCode,200);
  for(const session of [cookie(pair[1]),cookie(fresh)]) {
    assert.equal((await render(null,session)).statusCode,200);
  }
  assert.equal((await render(null,token+'x')).statusCode,401);
  assert.equal((await db.query('SELECT * FROM activation_updates WHERE id=$1',[card.id])).rowCount,1);
  assert.equal((await cards())[0].activated_at,active.activated_at);
  const again=await render(null,token); assert.equal(again.statusCode,200);
  assert.notEqual(again.headers['content-disposition'],r.headers['content-disposition']);
  assert.equal((await cards())[0].expires_at,active.expires_at);
  assert.equal((await api('POST','/api/admin/cards/'+card.id+'/revoke',undefined,admin)).statusCode,200);
  assert.equal((await render(null,token)).statusCode,401); assert.equal((await cards())[0].status,'revoked');
  assert.equal((await render(code)).statusCode,401);
});

test('retries only the code digest uniqueness constraint',async()=>{
  let attempts=0;
  const fake={query:async()=>{if(++attempts===1)throw Object.assign(new Error(),{code:'23505',constraint:'cards_code_digest_key'})}};
  const result=await issueCards(fake,{encrypt:()=>Buffer.alloc(1)},()=>Buffer.alloc(32),{count:2,minutes:5});
  assert.equal(attempts,2);assert.equal(result.issued.length,2);
});
const batch=(body,session=admin)=>api('POST','/api/admin/cards/batch-revoke',body,session);
test('grouped codes accept lowercase, spaces, no hyphens; 43-char old codes remain exact',async()=>{
  const code=await mint();
  assert.match(code,/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
  for(const val of [code.toLowerCase(),code.replaceAll('-',''),code.replaceAll('-','  -  ').toLowerCase()])
    assert.equal((await render(val)).statusCode,200);
  const old='Aa-_b'+'x'.repeat(38);
  await db.query('INSERT INTO cards(id,code_digest,duration_minutes) VALUES($1,$2,60)',
    [randomUUID(),createHmac('sha256',env.APP_SECRET).update('code\0'+old).digest()]);
  assert.equal((await render(old.toUpperCase())).statusCode,401);
  assert.equal((await render(old)).statusCode,200);
});
test('batch revoke is private, validates states atomically, blocks active cookie',async()=>{
  const {issued:[a,b,untouched]}=(await api('POST','/api/admin/cards',{count:3,minutes:10},admin)).json();
  const rows=[a,b].map(c=>({id:c.id,status:'unused'}));
  assert.equal((await batch({cards:rows},null)).statusCode,401);
  assert.equal((await batch({cards:[rows[0],rows[0]]})).statusCode,400);
  assert.equal((await batch({cards:[]})).statusCode,400);
  const session=cookie(await render(b.code));
  assert.equal((await batch({cards:rows})).statusCode,409);
  assert.equal((await cards()).find(c=>c.id===a.id).status,'unused');
  rows[1].status='active';
  assert.deepEqual((await batch({cards:rows})).json(),{revoked:2});
  assert.equal((await render(null,session)).statusCode,401);
  assert.equal((await render(a.code)).statusCode,401);
  assert.equal((await render(untouched.code)).statusCode,200);
});
test('1000 unique codes and compact atomic revoke through 16KiB gateway',async()=>{
  const {codes,issued}=(await api('POST','/api/admin/cards',{count:1000,minutes:60},admin)).json();
  assert.equal(new Set(codes).size,1000);
  assert.ok(codes.every(c=>/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/.test(c)));
  const ids=new Set(issued.map(c=>c.id));
  const list=async()=> (await api('GET','/api/admin/cards',undefined,admin)).json();
  const payload=({cards,snapshot})=>({snapshot,active:[],unused:cards.flatMap((c,i)=>ids.has(c.id)?[i]:[])});
  const first=payload(await list());
  assert.ok(JSON.stringify(first).length<16384);assert.equal(first.unused.length,1000);
  await mint();
  assert.equal((await batch(first)).statusCode,409);
  const current=payload(await list());
  assert.equal((await batch({...current,active:[0]})).statusCode,400);
  assert.deepEqual((await batch(current)).json(),{revoked:1000});
  assert.ok((await cards()).filter(c=>ids.has(c.id)).every(c=>c.status==='revoked'));
});

test('expiry enforced on DB clock; logout invalidates captured admin token',async () => {
  const code=await mint(), id=(await cards())[0].id, r=await render(code);
  await db.query("UPDATE cards SET activated_at=now()-interval '16 min',expires_at=now()-interval '1 min' WHERE id=$1",[id]);
  assert.equal((await render(null,cookie(r))).statusCode,401); assert.equal((await cards())[0].status,'expired'); assert.ok((await cards())[0].code===code);
  assert.equal((await render(code)).statusCode,401);
  assert.equal((await api('POST','/api/admin/logout',undefined,admin)).statusCode,200);
  assert.equal((await api('GET','/api/admin/cards',undefined,admin)).statusCode,401);
});

test('rate limits repeated failed logins',async () => {
  let r; for(let i=0;i<12;i++) r=await api('POST','/api/admin/login',{username:'admin',password:'wrong'});
  assert.equal(r.statusCode,429);
});

test('TCP listener on an ephemeral loopback port',async () => {
  const tcp=await buildApp({env,renderPNG:()=>png});
  try {
    await listen(tcp,{HOST:'127.0.0.1',PORT:'0'});
    const base='http://127.0.0.1:'+tcp.server.address().port;
    const res=await fetch(base+'/healthz');
    assert.equal(res.status,200); assert.deepEqual(await res.json(),{ok:true});
    for(let i=0;i<11;i++){
      const r=await fetch(base+'/api/admin/login',{method:'POST',headers:{
        origin,'content-type':'application/json','x-real-ip':'192.0.2.'+(i+1)},
        body:JSON.stringify({username:'admin',password:'wrong'})});
      assert.equal(r.status,i===10?429:401);
    }
  } finally { await tcp.close(); }
});

test('production entrypoint with sibling renderer over a real Unix socket',async () => {
  const socketPath=join(dir,'real.sock'), publicOrigin='https://returns.example.test';
  const child=spawn(process.execPath,[resolve(import.meta.dirname,'../index.mjs')],{
    env:{...process.env,...env,NODE_ENV:'production',APP_ORIGIN:publicOrigin,SOCKET_PATH:socketPath,SOCKET_GID:String(process.getgid())},stdio:['ignore','pipe','pipe']
  });
  const exited=once(child,'exit'); let output='';
  for(const stream of [child.stdout,child.stderr]) stream.on('data',b=>output+=b);
  function request(method,path,payload,token,extra={}) {
    return new Promise((ok,fail)=>{
      const req=http.request({socketPath,method,path,headers:{...headers,origin:publicOrigin,'content-type':'application/json',...(token&&{cookie:token}),...extra}},res=>{
        const chunks=[]; res.on('data',b=>chunks.push(b)); res.on('end',()=>ok({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
      }); req.on('error',fail); req.end(payload?JSON.stringify(payload):undefined);
    });
  }
  try {
    for(let i=0;;i++){
      if(child.exitCode!==null) assert.fail('entrypoint exited: '+output);
      try { await stat(socketPath); break; } catch(e) { if(i===200) throw e; await sleep(50); }
    }
    assert.equal((await request('POST','/api/admin/login',{username:'admin',password},null,{origin})).status,403);
    for(let i=0;i<11;i++){
      const r=await request('POST','/api/admin/login',{username:'admin',password:'wrong'},null,{'x-real-ip':'192.0.2.1','x-forwarded-for':'192.0.2.'+(i+1)});
      assert.equal(r.status,i===10?429:401);
    }
    assert.equal((await request('POST','/api/admin/login',{username:'admin',password:'wrong'},null,{'x-real-ip':'192.0.2.2'})).status,401);
    const auth=await request('POST','/api/admin/login',{username:'admin',password}); assert.equal(auth.status,200);
    const mint=await request('POST','/api/admin/cards',{requestId:randomUUID(),count:2,minutes:1},auth.headers['set-cookie'][0].split(';')[0]);
    assert.equal(mint.status,200); const [code]=JSON.parse(mint.body).codes;
    const r=await request('POST','/api/render',{...fields,code});
    assert.equal(r.status,200,r.status===200?'':r.body.toString());
    assert.deepEqual(r.body.subarray(0,8),Buffer.from('89504e470d0a1a0a','hex'));
    assert.ok(!output.includes(password)&&!output.includes(code)&&!output.includes(fields.address));
  } finally { child.kill('SIGTERM'); await exited; }
});

test('repeat migration preserves data; a failed upgrade is rolled back',async()=>{
  const {openDatabase}=await import('../db.mjs');
  const {pathToFileURL}=await import('node:url');
  const before=await db.query('SELECT * FROM site_copy');
  const reopened=await openDatabase(env.DATABASE_URL);
  await reopened.end();
  await writeFile(join(dir,'9999_bad.sql'),"DELETE FROM site_copy; SELECT 1/0;");
  await assert.rejects(openDatabase(env.DATABASE_URL,pathToFileURL(dir+'/')),/division by zero/);
  assert.deepEqual((await db.query('SELECT * FROM site_copy')).rows,before.rows);
  assert.equal((await db.query('SELECT * FROM schema_migrations')).rowCount,2);
});

test('Unix listener permissions and health failure when database stops',async () => {
  const socket=join(dir,'test.sock');
  await listen(app,{SOCKET_PATH:socket, SOCKET_GID:String(process.getgid())});
  assert.equal((await stat(socket)).mode & 0o777,0o660);
  await db.end(); db=null; // no idle control connection during the deliberate outage
  docker('stop','-t','1',name); started=false;
  assert.equal((await api('GET','/healthz')).statusCode,503);
});
