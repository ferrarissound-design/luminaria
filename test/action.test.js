import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/action.js'

const flat = {canWalk:()=>true,walkHeight:()=>0}
const still = {move:0,angle:0,run:false}

test('double jump, air dash limit, plunge and recovery', () => {
  const a=new Player(),events=[]
  const advance=t=>a.advance(t,still,flat,type=>events.push(type))
  a.press('jump');advance(.35)
  assert.ok(a.height>1.4 && a.height<1.5)
  a.press('jump');advance(.3)
  a.press('jump');advance(.01)
  assert.equal(a.jumps,2)
  assert.ok(a.height>2.6)
  a.press('dash');advance(.7)
  a.press('dash');advance(.01)
  assert.equal(a.dashing,false)
  assert.ok(a.height>0)
  a.press('attack');advance(.2)
  assert.ok(a.stomp>0)
  assert.deepEqual(events,['jump','double','dash','dive','impact'])
  assert.equal(a.height,0)
  assert.equal(a.jumps,0)
  assert.equal(a.airDash,false)
})

test('dash stops at walls and cannot be repeated during cooldown', () => {
  for(const hz of [20,60,120]){
    const a=new Player()
    const world={...flat,canWalk:(x,z)=>z>=-2||z< -2.3}
    a.press('dash')
    for(let i=0;i<hz/2;i++)a.advance(1/hz,still,world)
    assert.ok(a.z>=-2&&a.z< -1.8)
    a.press('dash');a.advance(.05,still,flat)
    assert.equal(a.dashing,false)
    a.advance(.2,still,flat)
    a.press('dash');a.advance(.25,still,flat)
    assert.ok(a.z< -5.8&&a.z> -6.3)
  }
})

test('can clear a low obstacle and land on its top',()=>{
  const a=new Player()
  const support=(x,z)=>z< -1&&z> -4?.66:0
  const world={...flat,support,canWalk:(x,z,y,h)=>h>=support(x,z)}
  const move={...still,move:1}
  a.advance(.5,move,world)
  assert.ok(a.z>=-1)
  a.press('jump');a.advance(.72,move,world)
  assert.equal(a.height,.66)
  assert.equal(a.jumps,0)
  a.advance(.75,move,world)
  assert.ok(a.z< -4)
  assert.equal(a.height,0)
})

test('buffered attacks chain, dodge cancels the combo',()=>{
  const a=new Player()
  a.press('attack');a.advance(.18,still,flat)
  assert.ok(a.striking)
  a.press('attack');a.advance(.19,still,flat)
  assert.equal(a.combo,2)
  a.press('dash');a.advance(.01,still,flat)
  assert.equal(a.combo,0)
  assert.ok(a.dashing)
})

test('three cuts alternate direction and connect at the recorded swing accents',()=>{
  const a=new Player(),contact=[],starts=[]
  a.held=true
  const dt=1/120
  for(let i=0;i<145;i++){
    a.advance(dt,still,flat,kind=>{
      if(kind==='swing')starts.push([a.combo,a.cut,a.windup])
    })
    if(a.striking&&!contact[a.combo-1])contact.push(a.elapsed)
  }
  assert.deepEqual(starts,[[1,-1,0],[2,1,1],[3,-1,1]])
  assert.equal(contact.length,3)
  // The impact samples reach their first peak about 25 ms after contact.
  for(const [i,peak] of [.159,.166,.237].entries()){
    assert.ok(Math.abs(contact[i]+.025-peak)<.03)
  }
})

test('a short drop produces a softer landing than a full jump',()=>{
  const levels=[]
  for(const dropped of [true,false]){
    const a=new Player()
    if(dropped){a.jumps=1;a.height=.22}
    else a.press('jump')
    a.advance(.9,still,flat,(kind,strength)=>{if(kind==='land')levels.push(strength)})
  }
  assert.equal(levels.length,2)
  assert.ok(levels[0]<.5&&levels[1]>.95)
})
