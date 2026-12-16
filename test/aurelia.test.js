import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { Bone, Group, Vector3 } from 'three'
import { aureliaRig } from '../src/aurelia.js'

const source = new URL('../public/Aurelia.glb', import.meta.url)

test('Aurelia keeps stance feet grounded and returns to idle after moving', {
  skip: !existsSync(source) && 'Place the supplied model at public/Aurelia.glb'
}, () => {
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
  const foot = ['FootL','FootR'].map(name => root.getObjectByName(name))
  const soles = foot.map(node => {
    const p = node.getWorldPosition(new Vector3())
    p.y = 0
    return node.worldToLocal(p)
  })
  const animate = aureliaRig(root)
  assert.equal(typeof animate,'function')
  let t = 0
  for(const speed of [0,1.86,4.65,0]){
    const maxHeight = [0,0]
    for(let n=0;n<150;n++){
      animate(t+=1/60,1/60,speed,0)
      root.updateMatrixWorld()
      if(n<60)continue
      const heights=foot.map((joint,i)=>soles[i].clone().applyMatrix4(joint.matrixWorld).y)
      assert.ok(Math.min(...heights)>-.01)
      if(speed<2)assert.ok(Math.min(...heights)<.012)
      heights.forEach((y,i)=>maxHeight[i]=Math.max(maxHeight[i],y))
      for(const node of nodes)assert.ok(node.matrixWorld.elements.every(Number.isFinite))
    }
    for(const height of maxHeight)assert.ok(speed ? height>.075 : height<.005)
  }
})
