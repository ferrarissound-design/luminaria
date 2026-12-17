import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Bone, Group, Vector3 } from 'three'
import { Player } from '../src/action.js'
import { vesperRig } from '../src/vesper.js'

const source = new URL('../public/Vesper_Slim.glb', import.meta.url)

function skeleton(){
  // Only the bind transforms are needed for the solver check, not GPU textures.
  const bytes = readFileSync(source)
  const file = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
  const joints = new Set(file.skins[0].joints)
  const nodes = file.nodes.map((data,i) => {
    const node = joints.has(i) ? new Bone() : new Group()
    node.name = data.name.replaceAll('.','')
    if(data.translation)node.position.fromArray(data.translation)
    if(data.rotation)node.quaternion.fromArray(data.rotation)
    return node
  })
  file.nodes.forEach((node,i) => node.children?.forEach(k => nodes[i].add(nodes[k])))
  const root = nodes[file.scenes[file.scene ?? 0].nodes[0]]
  return {root,nodes,joints}
}

test('Vesper keeps stance feet grounded and returns to idle after moving', () => {
  const {root,nodes,joints} = skeleton()
  const foot = ['FootL','FootR'].map(name => root.getObjectByName(name))
  const soles = foot.map(node => {
    const p = node.getWorldPosition(new Vector3())
    p.y = 0
    return node.worldToLocal(p)
  })
  const animate = vesperRig(root)
  assert.equal(typeof animate,'function')
  assert.equal(joints.size,56)
  const motion = ['Tail01','Tail02','Tail03','Mantle01','Mantle02','Relic'].map(name=>{
    const joint=root.getObjectByName(name)
    return {joint,rest:joint.quaternion.clone(),swing:0}
  })
  let t = 0
  for(const speed of [0,1.86,4.65,0]){
    const maxHeight = [0,0]
    for(let n=0;n<150;n++){
      animate(t+=1/60,1/60,speed,0)
      root.updateMatrixWorld()
      for(const m of motion)m.swing=Math.max(m.swing,m.joint.quaternion.angleTo(m.rest))
      if(n<60)continue
      const heights=foot.map((joint,i)=>soles[i].clone().applyMatrix4(joint.matrixWorld).y)
      assert.ok(Math.min(...heights)>-.01)
      if(speed<2)assert.ok(Math.min(...heights)<.012)
      heights.forEach((y,i)=>maxHeight[i]=Math.max(maxHeight[i],y))
      for(const node of nodes)assert.ok(node.matrixWorld.elements.every(Number.isFinite))
    }
    for(const height of maxHeight)assert.ok(speed ? height>.075 : height<.005)
  }
  for(const m of motion)assert.ok(m.swing>.05,m.joint.name)
})

test('Vesper poses the sword hand, jumps, dashes and recovers without invalid transforms',()=>{
  const {root,nodes}=skeleton()
  const animate=vesperRig(root)
  const a=new Player(),hand=root.getObjectByName('HandR')
  const rest=hand.getWorldPosition(new Vector3())
  const world={canWalk:()=>true,walkHeight:()=>0}
  let reach=0
  for(let n=0;n<210;n++){
    a.held=n<65
    if(n===94||n===111)a.press('jump')
    if(n===124)a.press('dash')
    if(n===141)a.press('attack')
    a.advance(1/60,{move:0,angle:0,run:false},world)
    animate(n/60,1/60,a.travel*60,0,a)
    root.updateMatrixWorld()
    for(const node of nodes)assert.ok(node.matrixWorld.elements.every(Number.isFinite))
    if(a.striking)reach=Math.max(reach,hand.getWorldPosition(new Vector3()).distanceTo(rest))
  }
  assert.ok(reach>.45)
  assert.equal(a.serial,3)
  assert.equal(a.height,0)
})

test('Vesper drives each cut from the hips and plants alternating boots even when blocked',()=>{
  for(const blocked of [false,true]){
    const {root}=skeleton(),a=new Player()
    const hips=root.getObjectByName('Hips')
    const feet=['FootL','FootR'].map(name=>{
      const joint=root.getObjectByName(name)
      const contacts=[-.052,.153].map(z=>{
        const point=joint.getWorldPosition(new Vector3())
        point.y=0
        point.z+=z
        return joint.worldToLocal(point)
      })
      return ()=>({
        y:Math.min(...contacts.map(p=>joint.localToWorld(p.clone()).y)),
        z:joint.getWorldPosition(new Vector3()).z-a.z
      })
    })
    const world={canWalk:()=>!blocked,walkHeight:()=>0}
    const animate=vesperRig(root)
    const planted=[],depth=[],rest=hips.position.clone()
    for(let frame=0;frame<100;frame++){
      a.held=frame<64
      a.advance(1/60,{move:0,angle:0,run:false},world)
      animate(frame/60,1/60,a.travel*60,0,a)
      const boots=feet.map(sample=>sample())
      assert.ok(Math.abs(Math.min(...boots.map(b=>b.y)))<.005,'one sole must support the body')
      const c=a.combo,side=c===2?1:-1
      const lead=boots[side===1?0:1]
      if(a.phase>.17&&a.phase<.24)assert.ok(lead.y>.09)
      if(a.phase>.32&&a.phase<.39){
        assert.ok(side*a.cut>0 && side*hips.quaternion.y<0,'hips turn before blade crosses')
      }
      if(a.phase>.405&&a.phase<.73){
        planted[c]??=lead.z
        assert.ok(Math.abs(lead.y)<.005 && Math.abs(lead.z-planted[c])<.005)
        if(a.phase>.55){
          assert.ok(side*hips.position.x>.085)
          depth[c]=Math.max(depth[c]||0,rest.y-hips.position.y)
        }
      }
    }
    assert.ok(depth[3]>Math.max(depth[1],depth[2])+.07)
    assert.ok(hips.position.distanceTo(rest)<.01)
  }
})
