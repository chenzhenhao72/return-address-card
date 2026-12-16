import {renderPNG} from '../render/index.mjs';
import {buildApp,listen} from './app.mjs';
process.umask(0o077);
let app;
try {
  app=await buildApp({renderPNG});
  await listen(app);
  for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>app.close().catch(()=>{process.exitCode=1;}));
} catch(e) {
  console.error(/^(Invalid|Missing) [A-Z_]+$|^CARD_ENCRYPTION_KEY must/.test(e.message)?e.message:
    'Startup failed: check DATABASE_URL, migration permissions, listener and socket group.');
  await app?.close();
  process.exitCode=1;
}
