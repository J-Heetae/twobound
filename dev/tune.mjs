import * as R from '../rules.js';
const gs=()=>Math.sqrt(-2*Math.log(Math.random()))*Math.cos(6.283*Math.random());
for(const p of [[0,4.191],[1.3,.2],[0,2],[2,2],[3,.2],[4,3],[0,6],[5,5],[6.9,.3],[3,8],[0,10]]){
 const d=R.dist(p),c={goal:0,rim:0,air:0},ds=[],N=3000;let lo=9,hi=-9;
 for(let g=0;g<=1;g+=.002)if(R.simulate(p,R.launch(p,g,0)).type=='goal'){lo=Math.min(lo,g-R.sweet(d));hi=Math.max(hi,g-R.sweet(d))}
 for(let i=0;i<N;i++){const r=R.simulate(p,R.launch(p,R.sweet(d)+gs()*.045/R.GAUGE_T,R.swayAmp(d)*Math.sin(6.28*Math.random())));c[r.type]++;if(r.type=='rim')ds.push(R.dist(r.spot))}
 ds.sort((a,b)=>a-b);
 console.log(p,'d',d.toFixed(1),'sweet',R.simulate(p,R.launch(p,R.sweet(d),0)).type,'in',(c.goal/N*100|0),'rim',(c.rim/N*100|0),'air',(c.air/N*100|0),'band',lo.toFixed(3),hi.toFixed(3),'next d',ds[ds.length*.1|0]?.toFixed(1),ds[ds.length>>1]?.toFixed(1),ds[ds.length*.9|0]?.toFixed(1))}
