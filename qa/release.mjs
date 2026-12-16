import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync} from 'node:fs';
import {dirname,join} from 'node:path';
import assert from 'node:assert/strict';
const paths=new Set(execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean));
let links=0;
for(const f of paths) {
  assert.ok(!lstatSync(f).isSymbolicLink()&&/^[a-zA-Z0-9._/-]+$/.test(f),f);
  assert.ok(!/(^|\/)(?:\.env[^/]*|artifacts|evidence|review|backups|private|run|node_modules|dist|\.git)(\/|$)|\.(?:dump|enc|pem|key|p12|log|bundle|bak|tar\.gz|zip)$/i.test(f)||f==='.env.example',f);
  if(/\.(png|otf|jpg)$/.test(f)) {
    assert.match(f,/^(docs\/sponsor\/(wechat|alipay)\.jpg|docs\/images\/\d\d-[a-z]+\.png|render\/(assets\/(edited-page-base\.png|SourceHanSansSC-Medium\.otf)|samples\/(extension|multiline|short)\.png))$/);
    continue;
  }
  const text=readFileSync(f,'utf8');
  assert.ok(!/\/Users\/|\/home\/[^/]+\/|BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{35,}|^((PG(_ROOT)?_PASSWORD|APP_SECRET|CARD_ENCRYPTION_KEY)=(?!\$)[^\s]+|ADMIN_PASSWORD=(?!123$|\$)[^\s]+)$/m.test(text),f);
  if(f.endsWith('package-lock.json'))for(const item of Object.values(JSON.parse(text).packages))
    if(item.resolved)assert.equal(new URL(item.resolved).origin,'https://registry.npmjs.org');
  if(f.endsWith('.md')||f==='LICENSE')for(const [,dest] of text.matchAll(/\]\(([^)\s]+)\)/g)){
    if(/^(https?:|mailto:|#)/.test(dest))continue;
    assert.ok(paths.has(join(dirname(f),dest.split('#')[0])),f+' -> '+dest);links++;
  }
}
console.log(paths.size,'tracked files;',links,'relative links OK');
