// 사람 비슷한 오차로 던져서 자리별 성공률과 튕기는 거리를 재요.
import * as R from '../rules.js';
const gs=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(6.283*Math.random());
for(const p of [[0,4.191],[1.3,.2],[2,2],[4,3],[0,6.75],[6.6,.3],[5,5],[0,10]]){
 const d=R.dist(p),row=[];
 for(const pitch of [44,52,60]){
  const best=R.idealPower(p,pitch),c={goal:0,rim:0,air:0},ds=[];if(best==null){row.push(pitch+' unreachable');continue}
  for(let i=0;i<1200;i++){
   const w=R.windAt(i*7,1),ux=-p[0]/d,uz=-p[1]/d,side=w[0]*-uz+w[1]*ux,along=w[0]*ux+w[1]*uz,T=.55+.09*d;
   const yaw=-.65*(.0219*7.5*side*T*T/2)/d+gs()*R.swayAmp(d,1,0)*.7,g=best-.65*(along*.0219*9*T*T/2/d*.5)+gs()*.05/R.GAUGE_T;
   const r=R.simulate(p,R.launch(p,{g,yaw,pitch:pitch+gs()*.7}),w);c[r.type]++;if(r.type=='rim')ds.push(R.dist(r.spot))}
  ds.sort((a,b)=>a-b);const q=k=>ds[ds.length*k|0]?.toFixed(1);
  row.push(`${pitch}도 힘${best.toFixed(2)} 골${c.goal/12|0} 링${c.rim/12|0} 에어${c.air/12|0} 튕김 ${q(.1)}/${q(.5)}/${q(.9)}`)}
 console.log(p.join(),d.toFixed(1)+'m |',row.join(' | '))}
