import {canonicalCode,issueOnce,listCards,revokeBatch} from './card-management.mjs';
import {cardVault} from './card-vault.mjs';
import Fastify from 'fastify';
import cookies from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import serve from '@fastify/static';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { chmod, chown } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isIP } from 'node:net';
import { openDatabase, transaction } from './db.mjs';

import {config} from './config.mjs';
const cookieOptions={path:'/',httpOnly:true,secure:true,sameSite:'strict'};
const token=()=>randomBytes(32).toString('base64url');
const fail=(statusCode,message)=>Object.assign(new Error(message),{statusCode, publicMessage:message});
const string=maxLength=>({type:'string',minLength:1,maxLength,pattern:'\\S'});
// Accept the canonical mobile and landline forms produced by the contact parser.
const phoneFormat=/^(?:1[3-9]\d{9}|0(?:10|2\d|[3-9]\d{2})-?\d{7,8}(?:-\d{1,6})?)$/;
const integer=maximum=>({type:'integer',minimum:1,maximum});
const body=(properties,required=Object.keys(properties))=>({
  schema:{body:{type:'object',additionalProperties:false,properties,required}}
});
const limit=max=>({rateLimit:{max,timeWindow:'1 minute'}});
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

// The listener's actual transport, not a forwarding header or an env flag, establishes trust.
function rateKey(req) {
  const socket=req.raw.socket;
  if(typeof socket.server?.address?.()==='string') {
    const ip=req.headers['x-real-ip'];
    if(typeof ip==='string' && !ip.includes('%') && isIP(ip))
      return 'unix:'+ (isIP(ip)===6 ? new URL('http://['+ip+']/').hostname : ip);
    return 'unix:unknown';
  }
  return 'tcp:'+(socket.remoteAddress||'unknown');
}

export async function buildApp({env=process.env,renderPNG}={}) {
  const {username,origins,prefix}=config(env);
  const ADMIN=prefix+'admin', CARD=prefix+'card';
  if(typeof renderPNG!=='function') throw new Error('Missing renderer');
  const vault=cardVault(env);
  const digest=(scope,value)=>createHmac('sha256',env.APP_SECRET).update(scope+'\0').update(value).digest();
  const expectedPassword=digest('password',env.ADMIN_PASSWORD);
  const adminSessionDigest=value=>digest('admin-session-v3:'+username+':'+expectedPassword.toString('hex'),value);
  const app=Fastify({logger:false,bodyLimit:16384,trustProxy:false,
    ajv:{customOptions:{coerceTypes:false,removeAdditional:false}}});
  const db=await openDatabase(env.DATABASE_URL);
  app.addHook('onClose',async()=>db.end());
  try {
    await app.register(cookies);
    await app.register(rateLimit,{max:300,timeWindow:'1 minute',keyGenerator:rateKey});
    app.addHook('onRequest',async(req,reply)=>{
      if(req.url.startsWith('/api/')||req.url.startsWith('/healthz')) reply.header('Cache-Control','no-store');
      reply.header('X-Content-Type-Options','nosniff');
    });
    app.setErrorHandler((e,req,reply)=>{
      const status=e.statusCode>=400&&e.statusCode<=599?e.statusCode:500;
      const message=e.publicMessage||({400:'Invalid request',413:'Request too large',415:'Unsupported content type',
        429:'Too many requests',500:'Internal server error'}[status])||'Request failed';
      return reply.code(status).send({error:message,message});
    });
    app.get('/healthz',{config:{rateLimit:false}},async(req,reply)=>{
      try { await db.query('SELECT 1'); return {ok:true}; }
      catch { return reply.code(503).send({ok:false}); }
    });
    app.get('/api/copy',async()=> (await db.query('SELECT title,hint FROM site_copy WHERE id=1')).rows[0]);
    await app.register(async admin=>{
      admin.addHook('onRequest',async(req)=>{
        if(!['GET','HEAD'].includes(req.method)) {
          if(!origins.has(req.headers.origin)) throw fail(403,'Origin rejected');
        }
      });
      admin.post('/login',{...body({username:string(128),password:string(1024)}),config:limit(10)},async(req,reply)=>{
        if(!timingSafeEqual(digest('password',req.body.password),expectedPassword) || req.body.username!==username) throw fail(401,'Invalid credentials');
        const session=token();
        await transaction(db,async c=>{
          await c.query('DELETE FROM admin_sessions WHERE expires_at <= now() OR digest=$1',
            [adminSessionDigest(req.cookies[ADMIN]||'')]);
          await c.query("INSERT INTO admin_sessions VALUES ($1,clock_timestamp()+interval '8 hours')",[adminSessionDigest(session)]);
        });
        reply.setCookie(ADMIN,session,{...cookieOptions,maxAge:8*3600});
        return {ok:true};
      });
      await admin.register(async protectedApi=>{
        protectedApi.addHook('onRequest',async req=>{
          const session=req.cookies[ADMIN];
          if(!session||!(await db.query('SELECT 1 FROM admin_sessions WHERE digest=$1 AND expires_at>clock_timestamp()',
            [adminSessionDigest(session)])).rowCount) throw fail(401,'Admin login required');
        });
        protectedApi.post('/logout',async(req,reply)=>{
          await db.query('DELETE FROM admin_sessions WHERE digest=$1',[adminSessionDigest(req.cookies[ADMIN])]);
          reply.clearCookie(ADMIN,cookieOptions); return {ok:true};
        });
        protectedApi.get('/cards',async()=>listCards(db,vault));
        protectedApi.post('/cards',body({count:integer(1000),minutes:integer(5256000),
          requestId:{type:'string',maxLength:36,pattern:uuid.source}}),
          async req=>issueOnce(db,vault,digest,req.body));
        protectedApi.post('/cards/batch-revoke',{bodyLimit:96*1024},
          async req=>revokeBatch(db,req.body));
        protectedApi.post('/cards/:id/revoke',async req=>{
          const {id}=req.params;
          if(!uuid.test(id)||!(await db.query('UPDATE cards SET revoked_at=coalesce(revoked_at,clock_timestamp()) WHERE id=$1',[id])).rowCount)
            throw fail(404,'Card not found');
          return {ok:true};
        });
        protectedApi.put('/copy',body({title:string(256),hint:{type:'string',maxLength:4096}}),async req=>{
          const {title,hint}=req.body;
          if((title+hint).includes('\0')) throw fail(400,'Invalid copy');
          await db.query('UPDATE site_copy SET title=$1,hint=$2 WHERE id=1',[title,hint]);
          return {title,hint};
        });
      });
    },{prefix:'/api/admin'});

    // Cached clients may still ask for a draft. Never render or consult cards here.
    app.post('/api/preview', async()=>{ throw fail(410,'Preview retired'); });

    app.post('/api/render',{...body({name:string(256),phone:string(128),address:string(4096),code:string(256)},
      ['name','phone','address']),config:limit(60)},async(req,reply)=>{
      const {name,phone,address,code}=req.body, session=req.cookies[CARD];
      const denied=()=>fail(401,'Valid card required');
      if(!code&&!session) throw denied();
      if(!phoneFormat.test(phone)) throw fail(422,'请输入完整手机号或带区号的座机号码。');
      // Signed, unguessable row reference. Re-issuing it never rotates another browser out.
      const sign=ref=>digest('card-reference-v1',ref).toString('base64url');
      let sessionDigest;
      if(!code) {
        const match=/^([0-9a-f]{64})\.([A-Za-z0-9_-]{43})$/.exec(session);
        if(match) {
          if(!timingSafeEqual(Buffer.from(match[2]),Buffer.from(sign(match[1])))) throw denied();
          sessionDigest=Buffer.from(match[1],'hex');
        } else if(/^[A-Za-z0-9_-]{43}$/.test(session)) {
          sessionDigest=digest('card',session); // previously issued opaque cookies
        } else throw denied();
      }
      const {png,newSession,expires}=await transaction(db,async c=>{
        // Lock before rendering so concurrent redemptions and revocations have one order.
        const result=code
          ? await c.query('SELECT id,activated_at,revoked_at,session_digest,expires_at FROM cards WHERE code_digest=$1 FOR UPDATE',[digest('code',canonicalCode(code))])
          : await c.query('SELECT id,activated_at,revoked_at,session_digest,expires_at FROM cards WHERE session_digest=$1 FOR UPDATE',[sessionDigest]);
        const card=result.rows[0];
        if(!card||card.revoked_at) throw denied();
        const live=async()=> (await c.query('SELECT 1 FROM cards WHERE id=$1 AND expires_at>clock_timestamp()',[card.id])).rowCount;
        if(card.activated_at && !await live()) throw denied();
        let png;
        try { png=await renderPNG({name,phone,address}); }
        catch(e) { if(e?.statusCode===422) throw fail(422,'文字过长或包含不支持的字符，请缩短地址（最多三行）并检查收件人信息。'); throw fail(500,'Render failed'); }
        if(!Buffer.isBuffer(png)||!png.length) throw fail(500,'Render failed');
        if(card.activated_at) {
          if(!await live()) throw denied(); // lifespan may have ended during render
        } else {
          const result=await c.query(`UPDATE cards SET activated_at=statement_timestamp(),
            expires_at=statement_timestamp()+duration_minutes*interval '1 minute',session_digest=$2
            WHERE id=$1 RETURNING session_digest,expires_at`,[card.id,digest('card',token())]);
          Object.assign(card,result.rows[0]);
        }
        if(!code) return {png};
        const ref=card.session_digest.toString('hex');
        return {png,newSession:ref+'.'+sign(ref),expires:card.expires_at};
      });
      if(newSession) reply.setCookie(CARD,newSession,{...cookieOptions,expires});
      return reply.header('Content-Disposition','attachment; filename="'+randomUUID()+'.png"').type('image/png').send(png);
    });
    await app.register(serve,{root:resolve(env.STATIC_DIR||'web/dist'),dotfiles:'deny'});
    app.get('/admin/',(_req,reply)=>reply.redirect('/admin',308));
    app.get('/admin',(_req,reply)=>reply.sendFile('index.html'));
    await app.ready();
    return app;
  } catch(e) { await app.close(); throw e; }
}

export async function listen(app,env=process.env) {
  if(!env.SOCKET_PATH) return app.listen({host:env.HOST||'127.0.0.1',port:Number(env.PORT??env.APP_PORT??18767)});
  const path=resolve(env.SOCKET_PATH);
  const gid=Number(env.SOCKET_GID??(process.platform==='linux'?33:process.getgid()));
  if(!Number.isSafeInteger(gid)||gid<0) throw new Error('Invalid SOCKET_GID');
  const result=await app.listen({path});
  try { await chown(path,-1,gid); await chmod(path,0o660); }
  catch(e) { await app.close(); throw e; }
  return result;
}
