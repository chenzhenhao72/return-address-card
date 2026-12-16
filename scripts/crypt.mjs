import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
// Private staging only. Never feed pg_restore before final() verifies the tag.
const hex=readFileSync('/key','utf8').trim();
if(!/^[a-f0-9]{64}$/i.test(hex)) throw Error('Bad backup key');
const key=Buffer.from(hex,'hex');
async function write(bytes) {
  if(!process.stdout.write(bytes)) await once(process.stdout,'drain');
}
if(process.argv[2]==='seal'){
  const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,nonce);
  await write(nonce);
  for await (const chunk of process.stdin) await write(cipher.update(chunk));
  await write(cipher.final());
  await write(cipher.getAuthTag());
} else {
  let tail=Buffer.alloc(0),cipher;
  for await (const chunk of process.stdin) {
    tail=Buffer.concat([tail,chunk]);
    if(!cipher&&tail.length>=12){
      cipher=createDecipheriv('aes-256-gcm',key,tail.subarray(0,12));tail=tail.subarray(12);
    }
    if(tail.length>16){
      await write(cipher.update(tail.subarray(0,-16)));
      tail=tail.subarray(-16);
    }
  }
  cipher.setAuthTag(tail);
  await write(cipher.final());
}
