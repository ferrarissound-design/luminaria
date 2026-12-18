import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Combat, routes, lairs, windup } from '../src/combat.js'
import { Player } from '../src/action.js'

function arena(z=7,passable=()=>true){
  const events=[],player=new Player()
  player.reset(0,z,0,0)
  const world={ground:()=>0,walkHeight:()=>0,canWalk:passable,passable,
    onCombat:kind=>events.push(kind)}
  const combat=world.combat=new Combat(world,[[0,0,0,12]])
  const guard=combat.guards[0]
  const step=(time,hz=60)=>{
    for(let i=0;i<Math.round(time*hz);i++){
      player.advance(1/hz,{move:0,angle:0,run:false},world)
    }
  }
  return {combat,guard,player,events,step}
}

test('patrol is safe at spawn and turns around at the end of a route',()=>{
  const p=new Player()
  p.reset(1,44,0,0)
  const c=new Combat({ground:()=>0,passable:()=>true})
  for(let i=0;i<1200;i++)c.tick(1/60,p)
  assert.equal(c.guards.filter(g=>g.hound).length,lairs.length)
  assert.equal(c.guards.filter(g=>!g.hound).length,routes.length)
  assert.ok(c.guards.every(g=>g.state===(g.hound?'shadow':'patrol')))
  const {step,guard}=arena(-7)
  step(15)
  assert.equal(guard.next,0)
  assert.ok(guard.z>10&&guard.z<12)
})

test('no pursuit or melee damage through solid cover',()=>{
  const {step,guard,events,player}=arena(1.9,(x,z)=>z<.6||z>1.2)
  // Simulate a patrol running parallel to the wall.
  guard.path[1]={x:5,z:0}
  player.held=true
  step(2)
  assert.deepEqual(events,[])
  assert.equal(guard.state,'patrol')
  assert.equal(guard.hp,100)
})

test('line of sight triggers pursuit and losing the target leads back to patrol',()=>{
  const {guard,step,player,events}=arena()
  step(.8)
  assert.equal(guard.state,'chase')
  assert.ok(guard.z>3)
  player.x=40
  step(2.6)
  assert.equal(guard.state,'return')
  step(4)
  assert.equal(guard.state,'patrol')
  assert.deepEqual(events,['alert'])
})

test('a telegraphed strike can be evaded or interrupted',()=>{
  for(const defense of ['dash','attack','jump','none']){
    const {guard,combat,player,step}=arena(1.7)
    combat.invincible=0
    step(.36)
    assert.equal(guard.state,'windup')
    assert.equal(combat.hp,100)
    if(defense!=='none')player.press(defense)
    step(windup)
    assert.equal(combat.hp,defense==='none'?80:100,defense)
  }
})

test('one hit per slash, three swings defeat a patrol at different frame rates',()=>{
  for(const hz of [20,60,120]){
    const {combat,guard,step,player,events}=arena(2)
    player.held=true
    step(1.3,hz)
    assert.equal(guard.hp,0)
    assert.equal(combat.kills,1)
    assert.equal(combat.hp,100)
    assert.deepEqual(events,['alert','wound','wound','kill'])
    step(2,hz)
    assert.equal(guard.delay,0)
    assert.equal(combat.kills,1)
  }
})

test('plunge hits a group once on landing',()=>{
  const {combat,player,guard,step}=arena(2)
  combat.guards.push({...guard,x:1.2})
  player.press('jump');step(.24)
  player.press('attack');step(.21)
  assert.deepEqual(combat.guards.map(g=>g.hp),[32,32])
})

test('health recovers in safety and defeat resets on revival',()=>{
  const {combat,step,player}=arena(2)
  combat.invincible=0
  step(1)
  assert.equal(combat.hp,80)
  player.z=44;step(8)
  assert.equal(combat.hp,100)
  player.z=4;step(15)
  assert.equal(combat.hp,0)
  combat.reset()
  assert.equal(combat.hp,100)
  assert.equal(combat.guards[0].state,'patrol')
})

function den(z=4){
  const p=new Player()
  p.z=z
  const events=[]
  const c=new Combat({ground:()=>0,passable:()=>true,onCombat:k=>events.push(k)},[],[[0,0]])
  const h=c.guards[0]
  const step=(s,hz=120)=>{
    for(let i=0;i<Math.round(s*hz);i++)c.tick(1/hz,p)
  }
  return {p,c,h,events,step}
}

test('shadows do not target through walls or take damage during emergence',()=>{
  const {p,c,h,events,step}=den(2)
  c.world.passable=(_,z)=>z<.7||z>1.3
  step(2)
  assert.equal(h.state,'shadow')
  c.world.passable=()=>true
  assert.equal(c.target(p),null)
  p.impact=true
  step(.5)
  assert.equal(h.hp,64)
  assert.deepEqual(events,['awaken'])
  assert.equal(h.state,'rise')
  p.impact=false
  step(.5)
  assert.equal(c.target(p),h)
  assert.equal(h.state,'windup')
})

test('a telegraphed hound leap bites once and can be sidestepped or interrupted',()=>{
  for(const hz of [30,60,120])for(const action of ['stand','sidestep','interrupt']){
    const {p,c,h,events,step}=den()
    c.invincible=0
    step(1.33,hz)
    assert.equal(h.state,'windup')
    if(action==='sidestep')p.x=2.6
    if(action==='interrupt')p.impact=true
    step(1.05,hz)
    assert.equal(c.hp,action==='stand'?86:100)
    assert.equal(events.filter(x=>x==='hurt').length,action==='stand'?1:0)
    if(action==='interrupt')assert.equal(c.kills,1)
    else assert.ok(events.includes('snarl'))
  }
})

test('a lost hound retraces its path, sinks, and can be awakened again',()=>{
  const {p,c,h,events,step}=den()
  step(1.1)
  assert.ok(h.z>0)
  p.z=34
  step(5)
  assert.equal(h.state,'shadow')
  assert.equal(h.z,0)
  p.z=2
  step(1)
  assert.equal(events.filter(k=>k==='awaken').length,2)
  p.combo=1;p.serial=1;p.elapsed=.18
  step(.05)
  assert.equal(h.hp,32)
  p.combo=2;p.serial=2;p.elapsed=.19
  step(.05)
  assert.equal(h.hp,0)
  step(3)
  assert.equal(c.kills,1)
  assert.equal(c.target(p),null)
  c.reset()
  assert.equal(c.guards[0].state,'shadow')
  assert.equal(c.guards[0].hp,64)
})

test('a last-moment sidestep slows the guard and enables one ranged riposte',()=>{
  for(const hz of [30,60,120]){
    const {combat,player,guard,step,events}=arena(1.65)
    combat.invincible=0
    step(.58,hz)
    assert.equal(combat.threat(player),guard)
    player.heading=-Math.PI/2
    player.press('dash')
    step(.27,hz)
    assert.ok(player.x>3.3)
    assert.ok(combat.counter)
    assert.equal(combat.target(player),guard)
    assert.equal(guard.state,'windup')
    player.press('attack')
    step(.35,hz)
    assert.equal(guard.hp,36)
    assert.equal(combat.counter,false)
    assert.equal(events.filter(e=>e==='perfect').length,1)
    assert.equal(events.filter(e=>e==='counter').length,1)
    step(1.2,hz)
    assert.equal(combat.focus,0)
    assert.equal(combat.hp,100)
  }
})

test('early dashes and blocked threats cannot grant a counter',()=>{
  const {combat,player,step}=arena(1.5)
  step(.2)
  combat.dodge(player)
  assert.equal(combat.focus,0)
  step(.35)
  combat.world.passable=()=>false
  combat.dodge(player)
  assert.equal(combat.focus,0)
})

test('an evaded bite cannot land after slow motion outlasts the dash',()=>{
  const {p,c,h,step}=den(2)
  c.invincible=0
  step(1.72)
  assert.equal(h.state,'leap')
  c.dodge(p)
  assert.ok(c.counter)
  step(1.8)
  assert.equal(c.hp,100)
  assert.equal(c.counter,false)
})
