import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Journal,fragments} from '../src/stars.js'
import {Combat} from '../src/combat.js'
import {Player} from '../src/action.js'

function memory(){
  const data=new Map()
  return ()=>({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)})
}

test('seven unique fragments persist once each, including across travel and defeat',()=>{
  const storage=memory(),j=new Journal(storage)
  const p=new Player(),ground=()=>0
  p.reset(1,44,0,0)
  assert.equal(j.nearest(p),fragments[0])
  assert.equal(j.collect(p,fragments[0],ground),false)
  for(const f of fragments){
    p.reset(f.x,f.z,0,0)
    assert.equal(j.collect(p,f,()=>4.2),false)
    assert.equal(j.collect(p,f,ground),true)
    assert.equal(j.collect(p,f,ground),false)
  }
  j.parries=2;j.kills=8;j.settings.quality='low';j.save()
  const saved=new Journal(storage)
  assert.equal(saved.complete,true)
  assert.equal(saved.nearest(p),null)
  assert.equal(saved.parries,2)
  assert.equal(saved.kills,8)
  assert.equal(saved.settings.quality,'low')
  const c=new Combat({ground,journal:saved},[])
  assert.equal(c.hp,135)
  c.hp=31;c.tick(1,p)
  assert.equal(c.hp,43)
  c.hp=0;c.reset()
  assert.equal(c.hp,135)
})

test('a blocked save still grants the reward for this session',()=>{
  const j=new Journal(()=>{throw Error('unavailable')})
  const p=new Player(),f=fragments[0]
  p.reset(f.x,f.z,0,0)
  j.collect(p,f,()=>0)
  assert.equal(j.unsaved,true)
  assert.equal(j.maxHP,105)
})

test('the completed sword expands plunge radius and damage, but cannot hit through walls',()=>{
  const p=new Player()
  p.impact=true
  const ground=()=>0,passable=(x,z)=>x>-.6
  for(const complete of [false,true]){
    const c=new Combat({ground,passable,journal:{complete}},[[0,2,0,3],[0,4,0,5],[-3,0,-4,0]])
    c.tick(1/120,p)
    assert.deepEqual(c.guards.map(g=>g.hp),complete?[0,0,100]:[32,100,100])
  }
})
