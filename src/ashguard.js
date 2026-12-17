import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {scene,camera,halo,simple,V,pi} from './render.js'
import {paint} from './art.js'
import {windup,followThrough} from './combat.js'

const smooth=T.MathUtils.smoothstep
const bladeDir=new V(.67,-.40,.33).normalize()
const plane=new T.PlaneGeometry()
const warning=paint(96,96,(ctx,line)=>{
  line('M48 4L85 48L48 92L11 48Z','#ffe2aa',4,'#af2424')
  line('M44 22H52L50 55H46Z M44 63H52V71H44Z','#fff9d6',2,'#fff9d6')
})

// The supplied rig faces +Z. Convert rotations in model space to each
// joint's bind axes so the shield and sword stay attached to the hands.
function rig(body){
  body.updateMatrixWorld(true)
  const joints={}
  body.traverse(node=>{
    if(node.isBone)joints[node.name]={
      node,inv:node.parent.getWorldQuaternion(new T.Quaternion()).invert(),
      bind:node.getWorldQuaternion(new T.Quaternion())
    }
  })
  const hips=joints.Hips.node,rest=hips.position.y
  const q=new T.Quaternion(),euler=new T.Euler(),dir=new V()
  function pose(name,x,y=0,z=0){
    const {node,inv,bind}=joints[name]
    node.quaternion.copy(inv).multiply(q.setFromEuler(euler.set(x,y,z,'YXZ'))).multiply(bind)
  }
  return (g,t)=>{
    const run=g.speed>3,move=Math.min(1,g.speed*1.35)
    const swing=Math.sin(g.phase)*move,breath=Math.sin(2.8*t+g.phase)
    const hurt=Math.sin(pi*g.flash/.2)
    const fall=g.hp?0:1-smooth(g.delay,.46,1.05)
    // Begin the downstroke during the last part of the warning.
    const elapsed=g.state==='swing'?.136+followThrough-g.delay:
      g.state==='windup'?Math.max(0,.136-g.delay):0
    const raised=g.state==='windup'?smooth(1-g.delay/windup,0,.65):Number(g.state==='swing')
    const pull=raised*(1-smooth(elapsed,0,.22))
    const cut=smooth(elapsed,0,.19)*(1-smooth(elapsed,.24,.71))
    const guard=g.alert?1:0
    hips.position.y=rest-.044*move+.027*Math.abs(swing)-.065*pull-.11*cut-.79*fall
    pose('Hips',0,-.105*swing-.38*pull+.49*cut)
    pose('Spine',.03+.19*move*(run?1:.23)-.27*hurt+.32*cut-.095*pull-1.35*fall,
      .21*swing-.32*pull+.27*cut,.12*hurt)
    pose('Head',-.07*move-.16*cut-.15*hurt,-.09*swing+.48*pull-.49*cut)
    pose('Jaw',.04+.04*breath+.18*guard+.24*hurt)
    pose('Cape01',-.11-.14*move+.064*breath)
    pose('Cape02',-.13-.17*move+.14*swing)
    for(const side of [1,-1]){
      const s=side>0?'L':'R'
      const knee=Math.max(0,-Math.cos(g.phase)*side)*move*(run?1.05:.55)+.13*move+.37*cut+.5*fall
      const hip=-swing*side*(run?.68:.39)-knee*.46-.15*pull
      pose('UpperLeg'+s,hip,0,side*(.07*guard+.16*fall))
      pose('LowerLeg'+s,knee+.24*pull)
      pose('Foot'+s,-hip-knee*.8)
    }
    pose('UpperArmL',.25*swing-.31*guard+.29*pull,0,.09+.15*cut)
    pose('LowerArmL',-.08-.29*guard)
    pose('UpperArmR',-.22*swing-.21*guard-1.79*pull-.95*cut,-.29*pull+.59*cut,-.19-.46*pull)
    pose('LowerArmR',-.10-.24*guard-.36*pull)
    const sword=joints.SwordR
    // Aim the equipped blade high in anticipation and sweep across the body.
    dir.set(.48-.77*pull+.16*cut,-.48+.36*guard+1.05*pull-.34*cut,.66+.23*guard-.98*pull).normalize()
    sword.node.parent.getWorldQuaternion(q).invert()
    sword.node.quaternion.copy(q).multiply(body.getWorldQuaternion(q))
      .multiply(q.setFromUnitVectors(bladeDir,dir)).multiply(sword.bind)
  }
}
function makeView(template){
  const body=clone(template),animate=rig(body),materials=new Map()
  body.traverse(node=>{
    if(!node.isMesh)return
    node.layers.enable(1)
    node.frustumCulled=false
    const source=node.material
    if(!materials.has(source)){
      const m=source.clone()
      if(m.name!=='Ember'){m.emissiveMap=m.map;m.emissive.setScalar(.24)}
      materials.set(source,m)
    }
    node.material=materials.get(source)
  })
  function panel(material,w,h,y){
    const mesh=new T.Mesh(plane,material)
    mesh.scale.set(w,h,1);mesh.position.y=y;scene.add(mesh);return mesh
  }
  const shadow=panel(simple(0x080412,{map:halo,transparent:true,opacity:.91,depthWrite:false}),1.62,1.2,0)
  shadow.rotation.x=-pi/2
  const bar=panel(simple(0x241422),1.12,.074,0)
  const hp=panel(simple(0xe54e39),1.08,.044,0)
  const mark=panel(simple(0xffffff,{map:warning,transparent:true,depthWrite:false}),.36,.36,0)
  const ring=new T.Mesh(new T.RingGeometry(2.20,2.26,48,1,-1.18,2.36),
    simple(0xff683e,{transparent:true,depthWrite:false,side:T.DoubleSide}))
  scene.add(body,ring)
  const meshes=[]
  body.traverse(o=>{if(o.isMesh)meshes.push(o)})
  return (g,t,hud)=>{
    for(const obj of [body,shadow,bar,hp,mark,ring])obj.visible=false
    if(!g)return
    body.visible=shadow.visible=true
    body.position.set(g.x,g.floor-(g.hp?0:1.2*(1-smooth(g.delay,0,.45))),g.z)
    body.rotation.y=g.yaw
    for(const m of materials.values()){
      if(m.name!=='Ember')m.emissive.setRGB(.24+g.flash*5,.24+g.flash,.24)
    }
    for(const mesh of meshes)mesh.castShadow=g.dist<13
    animate(g,t)
    shadow.position.set(g.x,g.floor+.024,g.z)
    if(!g.alert)return
    if(g.state==='windup'){
      ring.visible=true
      ring.rotation.set(pi/2,g.yaw-pi/2,0,'YXZ')
      ring.position.set(g.x,g.floor+.05,g.z)
      ring.material.opacity=.28+.72*(1-g.delay/windup)
    }
    if(!hud)return
    bar.visible=hp.visible=true
    bar.position.set(g.x,g.floor+2.04,g.z)
    hp.scale.x=1.08*g.hp/100
    hp.position.set((hp.scale.x-1.08)/2,0,.008).applyQuaternion(camera.quaternion).add(bar.position)
    for(const obj of [bar,hp,mark])obj.quaternion.copy(camera.quaternion)
    mark.visible=g.state==='windup'
    mark.position.set(g.x,g.floor+2.33,g.z)
  }
}

export async function ashguards(){
  const response=await fetch(window.luminariaAssets?.ashguard||'./Ashguard_Lite.glb')
  if(!response.ok)throw Error('Ashguard model not found')
  const {scene:template}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')
  // Share textures and geometry. Only pose nearby patrols in the camera frustum.
  const views=[],visible=[],projection=new T.Matrix4(),frustum=new T.Frustum()
  const sphere=new T.Sphere(new V(),1.8)
  return (guards,p,t,hud)=>{
    visible.length=0
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const g of guards){
      g.dist=Math.hypot(g.x-p.x,g.z-p.z)
      if(g.dist>34||(!g.hp&&!g.delay))continue
      sphere.center.set(g.x,g.floor+1,g.z)
      if(frustum.intersectsSphere(sphere))visible.push(g)
    }
    visible.sort((a,b)=>a.dist-b.dist)
    const count=Math.min(6,visible.length)
    while(views.length<count)views.push(makeView(template))
    for(let i=0;i<views.length;i++)views[i](visible[i],t,hud)
  }
}
