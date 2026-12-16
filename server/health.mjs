import {get} from 'node:http';
get({socketPath:process.env.SOCKET_PATH||undefined,host:'127.0.0.1',port:3000,path:'/healthz',timeout:4000},res=>{
  let data='';
  res.on('data',c=>data+=c).on('end',()=>{
    if(res.statusCode!==200||data!=='{"ok":true}') process.exit(1);
    console.log(data);
  });
}).on('error',()=>process.exit(1)).on('timeout',()=>process.exit(1));
