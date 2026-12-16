import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {config} from '../config.mjs';
const key=()=>randomBytes(32).toString('hex');
const prod={APP_MODE:'production',APP_ORIGIN:'https://returns.example.test',DATABASE_URL:'fixture',
  APP_SECRET:key(),CARD_ENCRYPTION_KEY:key(),ADMIN_PASSWORD:key(),SOCKET_GID:'33',SOCKET_PATH:'app.sock'};
test('production fails closed',()=>{
  for(const field in prod) assert.throws(()=>config({...prod,[field]:''}),new RegExp(field));
  for(const password of ['123','example-password-123456','1234567890123456'])
    assert.throws(()=>config({...prod,ADMIN_PASSWORD:password}),/ADMIN_PASSWORD/);
  assert.throws(()=>config({...prod,APP_MODE:'demo'}));
  assert.throws(()=>config({...prod,APP_ORIGIN:'http://example.test'}));
  assert.equal(config(prod).username,'123');
});
test('HMR origin and cookies are local to development',()=>{
  const local={...prod,APP_ORIGIN:'http://localhost:18767',SOCKET_PATH:'',ADMIN_PASSWORD:'123'};
  const demo=config({...local,APP_MODE:'demo'}),dev=config({...local,APP_MODE:'development'});
  assert.notEqual(dev.prefix,demo.prefix);
  assert.ok(dev.origins.has('http://localhost:5173')&&!demo.origins.has('http://localhost:5173'));
});
