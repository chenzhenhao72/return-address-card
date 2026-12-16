import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';

// Exercise Linux's actual ownership rules as the Compose service user, not macOS group names.
test('Linux Compose uid 1000:33 creates a www-data socket (0660, gid 33)',()=>{
  const root=resolve(import.meta.dirname,'..');
  const output=execFileSync('docker',['run','--rm','--network','none','--user','1000:33',
    '--tmpfs','/run/returns:uid=1000,gid=33,mode=0750','-v',root+':/app/server:ro',
    '-w','/app/server','node:24.20.0-bookworm-slim','node','--input-type=module','-e',`
      import Fastify from 'fastify';
      import {stat} from 'node:fs/promises';
      import {listen} from './app.mjs';
      const app=Fastify(), SOCKET_PATH='/run/returns/app.sock';
      try {
        await listen(app,{SOCKET_PATH});
        const s=await stat(SOCKET_PATH);
        console.log(s.isSocket(),s.uid,s.gid,(s.mode & 0o777).toString(8));
      } finally { await app.close(); }
    `],{encoding:'utf8',timeout:120000}).trim();
  assert.equal(output,'true 1000 33 660');
});
