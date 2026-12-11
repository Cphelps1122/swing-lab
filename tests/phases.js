// Run: node tests/phases.js  — phase timeline (load, stride, foot down) and ball gap-fill math on made-up swings, pitches and ball paths.
global.window={}; require(require('path').join(__dirname,'..','js','phases.js')); const P=window.SLPhase;
let pass=0,fail=0; const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);c?pass++:fail++};
// hitting: pitch travels +x (dirX=+1), so pitcher is to the left; front foot = smaller x
const S=[]; const dirX=1, k=1;
for(let i=0;i<=60;i++){ const t=i/50; // 50 samples a second
  let hx=500; if(t>0.30&&t<0.7) hx=500+(t-0.30)*120; if(t>=0.7) hx=548-(t-0.7)*2000*Math.max(0,1); // load back then swing forward
  let fx=400, fy=900; if(t>=0.45&&t<0.65){ const u=(t-0.45)/0.2; fx=400-60*u; fy=900-35*Math.sin(Math.PI*u); } if(t>=0.65) fx=340;
  const noise=()=>(Math.sin(i*12.9)*1.2);
  S.push({t, la:{x:fx+noise(),y:fy+noise()}, ra:{x:560+noise(),y:900}, hand:{x:hx+noise(),y:500}, hip:{x:480,y:700}, bh:330});
}
P.frontFoot(S,{dirX});
const r=P.hit(S,{tc:0.95,launchT:0.8,k,dirX});
console.log(JSON.stringify(r));
ok(r && Math.abs(r.at.load-0.30)<0.05, 'load found near 0.30');
ok(r && Math.abs(r.at.up-0.45)<0.05, 'foot up near 0.45');
ok(r && Math.abs(r.at.down-0.65)<0.06, 'foot down near 0.65');
ok(r && Math.abs(r.tm.footToContact-0.30)<0.06, 'foot down to contact ~0.30 s');
// slow-mo: same clip recorded at 1/4 speed -> same real times
const S4=S.map(q=>({...q,t:q.t*4})); P.frontFoot(S4,{dirX}); const r4=P.hit(S4,{tc:3.8,launchT:3.2,k:4,dirX});
ok(r4 && Math.abs(r4.tm.footToContact-r.tm.footToContact)<0.02, 'slow-motion gives the same real times');
// pitching: right-hander strides with the left ankle
const Q=[]; for(let i=0;i<=50;i++){ const t=i/50; let ly=800, lx=300; if(t>0.3&&t<0.7){const u=(t-0.3)/0.4; ly=800-80*u; lx=300+10*u} if(t>=0.7){ly=720;lx=310}
  Q.push({t, la:{x:lx,y:ly}, ra:{x:340,y:800}, hand:{x:320,y:500}, hip:{x:320,y:600}, bh:280}); }
P.frontFoot(Q,{hand:'R'}); const rp=P.pitch(Q,{release:0.78,k:1});
console.log(JSON.stringify(rp));
ok(rp && Math.abs(rp.at.up-0.3)<0.05 && Math.abs(rp.at.down-0.7)<0.06, 'pitch stride start + foot down');
// gap fill: ball on a parabola with frames 4-7 missing
const B=[]; for(let i=0;i<14;i++){ if(i>=4&&i<=7) continue; const t=i/60; B.push({t,x:100+900*t,y:400-300*t+500*t*t}); }
const G=P.gapFill(B,1/60); const filled=G.filter(p=>p.f);
ok(filled.length===4, 'fills the 4 missing frames');
ok(filled.every(p=>Math.abs(p.y-(400-300*p.t+500*p.t*p.t))<1.5 && Math.abs(p.x-(100+900*p.t))<1.5), 'filled points sit on the ball path');
// outliers: one bad blob
const O=[]; for(let i=0;i<8;i++){ const t=i/60; O.push({t,x:100+900*t,y:400-300*t}); } O[4].y+=30;
const D=P.dropOutliers(O); ok(D.length===7 && !D.includes(O[4]), 'drops the one far-off point');
const D2=P.dropOutliers(O.filter((_,i)=>i!==4)); ok(D2.length===7, 'keeps clean points');
// body loads: hips turn from square (wide) to open (narrow) over 0.1 s before contact
const BL=[]; for(let i=0;i<=40;i++){ const t=i/60; const u=Math.max(0,Math.min(1,(t-0.45)/0.1)); const hw=40*Math.cos(u*Math.PI/2*0.95), sw=50*Math.cos(Math.max(0,Math.min(1,(t-0.48)/0.1))*Math.PI/2*0.95);
  BL.push({t, lh:{x:300-hw/2,y:500}, rh:{x:300+hw/2,y:500}, ls:{x:300-sw/2,y:400}, rs:{x:300+sw/2,y:400}, la:{x:250,y:700}, ra:{x:400,y:700}, lk:{x:260,y:600}, rk:{x:390,y:600}, hip:{x:300+40*t,y:500}, bh:300}); }
P.frontFoot(BL,{dirX:1}); const bl=P.bodyLoad(BL,{k:1,at:{contact:0.6,down:0.4,load:0.1}});
console.log(JSON.stringify(bl));
ok(bl && bl.hipSpeed>600 && bl.hipSpeed<1000, 'hip turn speed ~850 deg/s');
ok(bl && bl.hipLead>0, 'hips turn before shoulders');
console.log(pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
