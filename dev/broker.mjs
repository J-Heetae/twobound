import {Aedes} from 'aedes';import http from 'http';import {WebSocketServer,createWebSocketStream} from 'ws';import fs from 'fs';import path from 'path';
const a=await Aedes.createBroker();const m={html:'text/html',js:'text/javascript',css:'text/css'};
const s=http.createServer((q,r)=>{let p=path.join(new URL('..',import.meta.url).pathname,q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{r.writeHead(e?404:200,{'content-type':(m[p.split('.').pop()]||'text/plain')+';charset=utf-8'});r.end(d)})});
new WebSocketServer({server:s,handleProtocols:()=>'mqtt'}).on('connection',(w,q)=>a.handle(createWebSocketStream(w),q));s.listen(8123,()=>console.log('up'));
