import {createRequire} from 'module';const {chromium,devices}=createRequire('/opt/node-tools/node_modules/')('playwright');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const U='http://localhost:8123/?broker=ws://localhost:8123';const errs=[];
const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:780},hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));return p};
const A=await mk(),B=await mk();const ok=(c,m)=>{console.log(c?'PASS':'FAIL',m);if(!c)process.exitCode=1};
await A.goto(U);await A.waitForTimeout(1500);await A.screenshot({path:'1home.png'});
await A.fill('#name','거위');await A.click('.chips label:has([value="5"])');await A.click('#make');await A.waitForSelector('#code:visible');await A.waitForTimeout(500);await A.screenshot({path:'2lobby.png'});
const code=await A.textContent('#code');await B.goto(U+'#'+code);await B.waitForTimeout(500);await B.screenshot({path:'3invite.png'});
await B.fill('#name','친구');await B.click('.second');await B.waitForSelector('#hud:visible');await A.waitForSelector('#hud:visible');ok(true,'joined');
const st=p=>p.evaluate(()=>JSON.stringify(dev.R.cleanState(dev.game)));const idle=async v=>{for(const p of[A,B])await p.waitForFunction(v=>dev.game.v>=v&&!dev.busy,v,{timeout:60000})};
const act=async()=>{const s=JSON.parse(await st(A));const n=await A.evaluate(()=>localStorage['twobound:id'].replaceAll('"',''));return s.players[s.turn].id==n?A:B};
let v=1;const shot=async(want)=>{const p=await act(),q=p==A?B:A;const was=await st(q);await q.evaluate(()=>dev.shoot({g:.5,yaw:0,pitch:52}));ok(await st(q)==was,'wrong turn ignored');
await p.evaluate(want=>{const s=dev.game,R=dev.R;for(let pitch=50;pitch<72;pitch+=2)for(let g=0;g<=1;g+=.01)for(let yaw=-.16;yaw<=.16;yaw+=.02){const a={g,yaw,pitch};if(R.simulate(s.spot,R.launch(s.spot,a),s.wind).type==want)return dev.shoot(a)}throw Error('none')},want);await idle(++v);ok(await st(A)==await st(B),'same state v'+v);return JSON.parse(await st(A))};
await A.waitForTimeout(1500);
let p=await act();await p.screenshot({path:'4ready.png'});let t0=JSON.parse(await st(A)).turn;
let s=await shot('goal');ok(s.shot.type=='goal'&&s.turn==t0&&s.ft&&s.score[t0]==1,'goal keeps turn at FT');
{const w=await act();setTimeout(()=>w.screenshot({path:'9two.png'}),3300)}s=await shot('rim');ok(s.shot.type=='rim'&&s.turn!=t0&&!s.ft,'rim miss passes, spot '+s.spot);
await A.waitForTimeout(1800);p=await act();await p.screenshot({path:'5rebound.png'});
s=await shot('air');ok(s.shot.type=='air'&&s.turn==t0&&s.ft&&s.spot[1]==4.191,'airball -> next at FT');
// 실제 터치(누르고 떼기)
p=await act();await p.waitForTimeout(800);const a0=await p.evaluate(()=>({...dev.aim}));await p.mouse.move(180,400);await p.mouse.down();await p.mouse.move(230,340,{steps:4});await p.mouse.up();const a1=await p.evaluate(()=>({...dev.aim}));ok(a1.yaw>a0.yaw&&a1.pitch>a0.pitch,'drag aims both ways');
{const bx=await p.locator('#shootBtn').boundingBox();await p.mouse.move(bx.x+50,bx.y+50);await p.mouse.down();await p.waitForTimeout(500);await p.screenshot({path:'6hold.png'});await p.evaluate(()=>document.getElementById('jumpBtn').dispatchEvent(new PointerEvent('pointerdown',{pointerId:9,bubbles:true})));await p.waitForTimeout(200);await p.mouse.up();v++;await p.waitForTimeout(100)}
await p.waitForTimeout(1200);await p.screenshot({path:'7fly.png'});await idle(v);ok(await st(A)==await st(B),'press-release shot synced '+JSON.stringify(JSON.parse(await st(A)).shot));
ok(JSON.parse(await st(A)).shot.y>2.15,'jump raises release '+JSON.parse(await st(A)).shot.y);
// 새로고침 복귀
await B.reload();await B.waitForFunction(()=>window.dev?.game);ok(await st(A)==await st(B),'reload resumes');
// 세 번째 사람
const C=await mk();await C.goto(U+'#'+code);await C.fill('#name','남');await C.click('.second');await C.waitForFunction(()=>document.getElementById('tip').textContent.includes('두 명'),null,{timeout:8000});ok(true,'third rejected');
// 끊겼을 때 던진 슛이 나중에 맞춰지는지
p=await act();const q=p==A?B:A;await q.evaluate(()=>0);
let i=0;while((s=JSON.parse(await st(A))).winner<0&&i++<8)s=await shot('goal');
ok(s.winner>=0,'winner '+s.score);await A.waitForTimeout(1900);await A.screenshot({path:'8over.png'});
await Promise.all([A.click('#again'),B.click('#again')]);v++;await idle(v);await A.waitForTimeout(500);s=JSON.parse(await st(A));ok(await st(A)==await st(B)&&s.game==2&&s.score.join()=='0,0','rematch both pressed');
await B.click('#exit');await B.click('#go');await A.waitForTimeout(600);ok((await A.textContent('#link')).includes('나갔'),'leave notice');
console.log('errors',errs);await b.close();
