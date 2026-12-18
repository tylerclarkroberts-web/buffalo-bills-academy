import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../server/elhalo/match.js';
import {
  FORT_DECK, FORT_ROUTES, START_BELL, TOWER_ROUTE, fortRects, terrain, groundAt, stepBody,
  ceilingAt, fortStairOnly, onTowerDeck, onFortDeck, mansionZone, rng,
} from '../server/elhalo/map.js';

// Send each predicted step through the same validation as a live player.
// Use ordinary jump velocity and gravity, with no power, vehicle or launch.
function runner(x,z) {
  const match = new Match({rnd:rng(7)});
  const {player} = match.join('p',{name:'P',nowMs:0});
  match.setReady('p',true);
  const p = {x,z,y:terrain(x,z)};
  Object.assign(player,p,{groundY:p.y,airT:0,corr:null});
  function go(x,z,jump=false) {
    const dt=.05;
    let vy=jump ? 7.8 : 0;
    for(let i=0;i<90;i++){
      const dx=x-p.x, dz=z-p.z, d=Math.hypot(dx,dz);
      const scale=Math.min(1,5.4*dt/(d||1)), prev={...p};
      stepBody(p,dx*scale,dz*scale,.38,p.y,1.8);
      vy-=15.2*dt;
      p.y+=vy*dt;
      assert.ok(p.y+1.8 <= ceilingAt(p.x,p.z,prev.y,1.8)+.001,'headroom');
      fortStairOnly(p,prev.x,prev.z,prev.y,.38,p.y);
      const floor=groundAt(p.x,p.z,p.y);
      if(p.y<=floor){p.y=floor;vy=0;}
      match.move(player,p.x,p.y,p.z,dt);
      assert.equal(player.corr,null,'server corrected '+JSON.stringify(p));
      if(d<.01 && !vy) return;
    }
    assert.fail('stuck at '+JSON.stringify(p)+' heading for '+[x,z]);
  }
  return {p,go};
}

test('the two forts admit normal jumps from the crates opposite the working stairs',()=>{
  for(const f of fortRects){
    const s=f.id==='norte'?1:-1, z=-55.65*s;
    const {go,p}=runner(-11*s,z);
    go(-9*s,z,true);
    assert.ok(p.y>f.y+1 && p.y<f.y+2);
    go(-7*s,z,true);
    go(-4*s,z);
    assert.equal(onFortDeck(p.x,p.z,p.y),f);
    assert.equal(p.y,f.y+FORT_DECK);
    const [foot,...way]=FORT_ROUTES[f.id][0], stairs=runner(foot.x,foot.z);
    for(const pt of way) stairs.go(pt.x,pt.z);
    assert.equal(onFortDeck(stairs.p.x,stairs.p.z,stairs.p.y),f);
  }
});

test('the north steps reach both arms of the balcony and both entrances to the upper floor',()=>{
  const {go,p}=runner(-19.9,12.25);
  go(-19.9,16);
  assert.equal(mansionZone(p.x,p.z,p.y),'outsideStair');
  go(-19.9,20.7);
  go(-14.5,20.7);
  assert.equal(mansionZone(p.x,p.z,p.y),'northBalcony');
  go(-14.5,23);
  assert.equal(mansionZone(p.x,p.z,p.y),'up');
  go(-14.5,20.7);
  go(-7.2,20.7);
  go(-7.2,28);
  assert.equal(mansionZone(p.x,p.z,p.y),'balcony');
  go(-9.5,28);
  assert.equal(mansionZone(p.x,p.z,p.y),'up');
});

test('church approaches converge at the bell via separate arches',()=>{
  const nave=runner(-8,-25);
  nave.go(-20,-25);
  for(const pt of TOWER_ROUTE.slice(0,3)) nave.go(pt.x,pt.z);
  const rear=runner(-24.7,-14);
  for(const z of [-16,-18,-20,-22]) rear.go(-24.7,z,true);
  rear.go(-22,-22,true);
  rear.go(-12.2,-28);
  rear.go(-12.2,-33);
  for(const {p} of [nave,rear]){
    assert.ok(onTowerDeck(p.x,p.z,p.y));
    assert.equal(p.y,START_BELL.deck);
    assert.ok(Math.hypot(p.x-START_BELL.x,p.z-START_BELL.z)<START_BELL.range);
  }
});

function chase(x,z,seed,...targets) {
  const m=new Match({rnd:rng(seed),emptyWave:true,calm:true});
  const {player}=m.join('p',{name:'P',nowMs:0});
  m.begin('p'); m.phase='wave'; m.wave=1;
  const e=m.spawn('luchador');
  Object.assign(e,{x,z,y:terrain(x,z),tcool:99});
  for(const [gx,gz,gy=terrain(gx,gz)] of targets){
    Object.assign(player,{x:gx,z:gz,y:gy,groundY:gy,airT:0,hist:[]});
    const distance=()=>Math.hypot(gx-e.x,gz-e.z,gy-e.y);
    for(let i=0;i<650 && distance()>1.65;i++) m.tick(.05);
    assert.ok(distance()<1.7,'enemy at '+[e.x,e.z,e.y]+' chasing '+[gx,gz,gy]);
  }
}

test('ground enemies round the rear crates and porch instead of doubling back',()=>{
  chase(-29,-38,5,[-12.25,-33.5,START_BELL.deck]);
  chase(-22,9,5,[-7.2,25.4,terrain(-15,22)+3]);
});

test('a ground enemy can reach the new roof walk and north gallery, then leave',()=>{
  chase(-6,-23,7,[-19,-23,START_BELL.deck],[-6,-23]);
  chase(-21,10,7,[-15,20.8,terrain(-15,22)+3],[-21,10]);
});
