export function config(env) {
  const mode=env.APP_MODE, production=mode==='production';
  for(const k of ['APP_MODE','APP_ORIGIN','DATABASE_URL','APP_SECRET','CARD_ENCRYPTION_KEY','ADMIN_PASSWORD',
    ...(production?['SOCKET_PATH','SOCKET_GID']:[])])
    if(!env[k]) throw Error('Missing '+k);
  if(!['demo','development','production'].includes(mode)||(!production&&env.SOCKET_PATH)) throw Error('Invalid APP_MODE');
  const username=env.ADMIN_USERNAME??'123';
  if(!username.trim()||username.length>128) throw Error('Invalid ADMIN_USERNAME');
  if(!/^[0-9a-f]{64}$/i.test(env.APP_SECRET)) throw Error('Invalid APP_SECRET');
  if(production && (env.ADMIN_PASSWORD.trim().length<16||env.ADMIN_PASSWORD.length>1024||
    /example|change.?me|placeholder|password|^123456|^(.)(\1)+$/i.test(env.ADMIN_PASSWORD))) throw Error('Invalid ADMIN_PASSWORD');
  if(production&&!/^\d+$/.test(env.SOCKET_GID)) throw Error('Invalid SOCKET_GID');
  let url;
  try {url=new URL(env.APP_ORIGIN)} catch {throw Error('Invalid APP_ORIGIN')}
  if(url.origin!==env.APP_ORIGIN || (production ? url.protocol!=='https:' :
    url.hostname!=='localhost'||!['http:','https:'].includes(url.protocol))) throw Error('Invalid APP_ORIGIN');
  const origins=new Set([url.origin]);
  if(mode==='development') origins.add('http://localhost:5173');
  return {username,origins,prefix:'__Host-rac-'+mode+'-'};
}
