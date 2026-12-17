import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Combat, routes, windup } from '../src/combat.js'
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
  assert.equal(c.guards.length,routes.length)
  assert.ok(c.guards.every(g=>g.state==='patrol'))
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
