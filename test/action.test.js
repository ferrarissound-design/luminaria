import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player, Trial, formatTime } from '../src/action.js'

const flat = {canWalk:()=>true,walkHeight:()=>0}
const still = {move:0,angle:0,run:false}

test('double jump, air dash limit, plunge and recovery', () => {
  const a=new Player(),events=[]
  const advance=t=>a.advance(t,still,flat,null,type=>events.push(type))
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

test('all eight seals can be cleared in sequence with timed inputs',()=>{
  for(const hz of [20,60,120]){
    const a=new Player(),trial=new Trial(),events=[]
    a.reset(1,44,0,0)
    const frame=(move=0)=>{
      const goal=trial.target
      const angle=goal?Math.atan2(a.x-goal.x,a.z-goal.z):0
      a.advance(1/hz,{move,angle,run:true},flat,trial,type=>events.push(type))
    }
    for(const [i,range] of [1.7,2.4,3.65,2,4.4,4.6,3.75,1].entries()){
      const goal=trial.target
      let count=0
      while(Math.hypot(a.x-goal.x,a.z-goal.z)>range&&count++<hz*5)frame(1)
      assert.ok(count<hz*5)
      if(!i)assert.equal(trial.time,0)
      a.held=i===0||i===3
      if([1,4,5,7].includes(i))a.press('jump')
      if(i===2||i===6)a.press('dash')
      for(let n=0;n<hz&&trial.index===i;n++){
        if(n===hz*.3){
          if(i===4)a.press('jump')
          if(i===5)a.press('dash')
          if(i===7)a.press('attack')
        }
        frame(a.held||i===7?0:1)
      }
      a.held=false
      assert.equal(trial.index,i+1,goal.kind+' at '+hz+'Hz')
      for(let n=0;n<hz;n++)frame()
    }
    assert.equal(events.filter(x=>x==='clear').length,7)
    assert.equal(events.filter(x=>x==='finish').length,1)
    assert.equal(trial.time,trial.best)
    assert.ok(trial.record&&trial.complete)
    const best=trial.best
    trial.reset()
    assert.equal(trial.best,best)
    assert.equal(formatTime(trial.time),'0:00.00')
  }
})
