import * as T from 'three'
import {V,pi,tau,scene,camera,halo,simple} from './render.js'
import {paint} from './art.js'

const gold=0xffcd72,blue=0x70eaff,lilac=0xc59bff
const colors={strike:gold,combo:gold,slam:0xff9473,dash:blue,air:blue,jump:lilac,double:lilac}
const altitude={strike:1.35,combo:1.35,slam:.24,dash:1.06,air:2.28,jump:2.18,double:3.56}
const glyph=()=>paint(384,384,(c,line,circle)=>{
  c.translate(192,192)
  for(const r of [136,165,171])circle(0,0,r,'white',r===165?4:2)
  for(let i=0;i<48;i++){
    line('M0 -143V-159','white',i%3?2:5)
    if(i%6===0)line('M0 -190L11 -162 0 -123 -11 -162Z','white',2,'white')
    c.rotate(tau/48)
  }
  for(let i=0;i<8;i++){
    line('M-94 -95Q0 -43 94 -95','white',2)
    c.rotate(tau/8)
  }
})
function mesh(parent,geo,mat){
  const obj=new T.Mesh(geo,mat)
  parent.add(obj);return obj
}
function light(color,opacity=1,map=null){
  return simple(color,{map,blending:T.AdditiveBlending,side:T.DoubleSide,transparent:true,depthWrite:false,opacity})
}
function spark(parent,size,color,opacity){
  const obj=new T.Sprite(new T.SpriteMaterial({map:halo,blending:T.AdditiveBlending,depthWrite:false,color,opacity}))
  obj.scale.setScalar(size);parent.add(obj);return obj
}
const flat=new T.PlaneGeometry(),crystal=new T.OctahedronGeometry(1)
function seal(){
  const mark=new T.Group()
  scene.add(mark)
  const ink=glyph(),ring=mesh(mark,flat,light(gold,1,ink))
  const base=mesh(mark,flat,light(gold,.58,ink))
  base.rotation.x=-pi/2
  const core=mesh(mark,crystal,new T.MeshStandardMaterial({flatShading:true,metalness:.28,roughness:.24}))
  core.scale.set(.29,.59,.29)
  const rim=mesh(mark,new T.TorusGeometry(.72,.022,5,64),light(0xfff4ce))
  const shine=spark(mark,2.9,gold,.9)
  const sparks=new T.InstancedMesh(crystal,light(0xffeca4),22)
  mark.add(sparks);sparks.frustumCulled=false
  const temp=new T.Object3D()
  function draw(t,stage,hits){
    mark.visible=!!stage
    if(!stage)return
    const {kind,x,z}=stage,color=colors[kind]
    const y=altitude[kind]+.055*Math.sin(t*2)
    const solid=kind==='strike'||kind==='combo',slam=kind==='slam'
    const size=solid?1.96:slam?4.2:3.15
    mark.position.set(x,0,z)
    ring.position.y=core.position.y=rim.position.y=shine.position.y=y
    ring.scale.setScalar(size);rim.scale.setScalar(size*.365/.72)
    ring.quaternion.copy(camera.quaternion);ring.rotateZ(t*.29)
    if(slam)ring.rotation.set(-pi/2,0,t*.31)
    rim.quaternion.copy(ring.quaternion)
    base.position.y=.052;base.scale.setScalar(solid?2.2:3.7);base.rotation.z=-t*.3
    core.visible=solid;core.rotation.set(.13,1.55*t,.07)
    core.material.color.set(color);core.material.emissive.set(color).multiplyScalar(.34+hits*.24)
    ring.material.color.set(color);base.material.color.set(color);shine.material.color.set(color)
    shine.material.opacity=solid?.79:.27
    for(let i=0;i<sparks.count;i++){
      const a=i*2.4+t*.43,r=solid?.88:1.41
      temp.position.set(Math.sin(a)*r,((i*.7+t*.63)%(y+1.24)),Math.cos(a)*r)
      temp.scale.set(.017,.052,.017);temp.updateMatrix();sparks.setMatrixAt(i,temp.matrix)
    }
    sparks.instanceMatrix.needsUpdate=true
  }
  return draw
}

// A short-lived magic blade follows the animated right hand. The trail
// follows the same swing phase as the character and the contact check.
function sword(hero){
  const blade=new T.Group()
  scene.add(blade)
  const length=1.28
  const prism=mesh(blade,crystal,light(0xbdeeff,.86))
  prism.scale.set(.086,length/2,.055);prism.position.y=.72
  const line=mesh(blade,new T.CylinderGeometry(.006,.018,length,6),light(0xfff7dc))
  line.position.y=.685
  const guard=mesh(blade,crystal,simple(gold))
  guard.scale.set(.22,.056,.054);guard.position.y=.106
  spark(blade,.71,blue,.91).position.y=.12
  const trail=new T.BufferGeometry(),N=40
  const position=new T.BufferAttribute(new Float32Array((N+1)*9),3)
  const tint=new T.BufferAttribute(new Float32Array((N+1)*9),3)
  const index=[]
  for(let i=0;i<N;i++)for(let j=0;j<2;j++){
    const k=i*3+j;index.push(k,k+1,k+3,k+1,k+4,k+3)
  }
  trail.setIndex(index);trail.setAttribute('position',position);trail.setAttribute('color',tint)
  const arc=mesh(scene,trail,light(0xffffff))
  arc.material.vertexColors=true;arc.frustumCulled=false
  const direction=new V(),up=new V(0,1,0),hot=new T.Color(),cool=new T.Color()
  let hand
  return a=>{
    const active=a.attacking||a.plunge
    blade.visible=active
    arc.visible=a.attacking&&a.phase>.13&&a.phase<.93
    if(!active)return
    if(!hand||!hand.parent||hero.getObjectById(hand.id)!==hand){
      hand=hero.getObjectByName('HandR')||hero.getObjectByName('Hand.R')
    }
    if(hand)hand.localToWorld(blade.position.set(0,.06,0))
    else blade.position.copy(hero.position).add(direction.set(.32,1.14,-.3).applyQuaternion(hero.quaternion))
    const heavy=a.combo===3,slope=heavy?.18:a.combo===2?-.36:.44
    const goldHit=heavy||a.plunge
    prism.material.color.set(goldHit?gold:blue)
    hot.set(goldHit?0xfff2cd:0xd6fbff);cool.set(goldHit?0xff9438:0x459dff)
    const v=a.cut*1.38
    direction.set(-Math.sin(v),-a.cut*slope,-Math.cos(v)).normalize()
    if(a.plunge)direction.set(.11,-.86,-.5).normalize()
    direction.applyQuaternion(hero.quaternion)
    blade.quaternion.setFromUnitVectors(up,direction)
    blade.scale.setScalar(a.plunge?1:Math.min(1,a.phase*9,(1-a.phase)*5))
    if(!arc.visible)return
    arc.position.copy(hero.position);arc.rotation.y=hero.rotation.y
    const span=Math.min(1,(a.phase-.13)*3.3)*Math.min(1,(.93-a.phase)*3.7)
    arc.material.opacity=span*.94
    for(let i=0;i<=N;i++){
      const u=i/N,theta=v-(a.combo===2?-1:1)*u*span*2.35
      const taper=(1-u)**.7
      for(let j=0;j<3;j++){
        const radius=(heavy?2.28:1.93)-(j===0?.67:j===1?.058:0)*taper
        const y=1.27-Math.sin(theta)*slope*radius-(j===0?.21:j===1?.044:0)*taper
        position.setXYZ(i*3+j,-Math.sin(theta)*radius,y,-Math.cos(theta)*radius)
        const c=j===2?hot:cool,k=(j===0?.012:j===1?1.25:2.1)*taper
        tint.setXYZ(i*3+j,c.r*k,c.g*k,c.b*k)
      }
    }
    tint.needsUpdate=position.needsUpdate=true
  }
}
export function effects(hero){
  const target=seal(),swing=sword(hero)
  const ink=glyph(),rings=Array.from({length:6},()=>{
    const disc=mesh(scene,flat,light(blue,1,ink));disc.rotation.x=-pi/2;disc.visible=false
    return {disc,life:0}
  })
  let next=0
  const shards=new T.InstancedMesh(crystal,light(0xffffff),120)
  shards.setColorAt(0,new T.Color())
  scene.add(shards);shards.frustumCulled=false
  const particles=Array.from({length:120},()=>({life:0,pos:new V(),v:new V()}))
  let cursor=0
  const o=new T.Object3D(),col=new T.Color()
  function spawn(x,y,z,color,range,duration,tail=false){
    const p=particles[cursor++%particles.length],a=Math.random()*tau
    const r=range*(.3+.7*Math.random())
    p.life=p.duration=duration*(.6+.4*Math.random())
    p.pos.set(x,y,z);p.v.set(r*Math.sin(a),Math.random()*range,r*Math.cos(a))
    p.color=color;p.tail=tail;p.size=.012+.022*Math.random()
  }
  function trigger(type,x,y,z){
    const burst=type==='impact'||type==='finish'||type==='clear'
    const color=burst||type==='hit'?gold:type==='double'?lilac:blue
    if(!['swing','dive','dash','hit'].includes(type)){
      const ring=rings[next++%rings.length]
      ring.life=ring.duration=burst?.58:.33
      ring.size=type==='impact'?6.6:type==='finish'?9:burst?4.4:2.2
      ring.disc.position.set(x,y+.063,z);ring.disc.material.color.set(color)
    }
    if(type==='swing')return
    const count=burst?52:type==='hit'?21:11
    for(let i=0;i<count;i++)spawn(x,y+(type==='hit'||type==='clear'?1.18:.1),z,color,burst?5:2.2,burst?.73:.4)
  }
  function update(t,dt,a,trial,visible){
    target(t,visible?trial.target:null,trial.hits)
    swing(a)
    for(const r of rings){
      r.life-=dt;r.disc.visible=r.life>0
      if(!r.disc.visible)continue
      const u=r.life/r.duration
      r.disc.scale.setScalar(r.size*(1-.87*u*u))
      r.disc.material.opacity=.94*u;r.disc.rotateZ(dt)
    }
    if(a.dashing||a.plunge){
      for(let i=0;i<Math.min(9,Math.round(dt*260));i++)spawn(a.x+Math.random()*.96-.48,hero.position.y+.2+Math.random()*1.18,a.z+Math.random()*.96-.48,blue,.61,.26,true)
    }
    let n=0
    for(const p of particles){
      if((p.life-=dt)<=0)continue
      const alpha=p.life/p.duration
      p.pos.addScaledVector(p.v,dt);p.v.y-=dt*6
      o.position.copy(p.pos)
      const size=p.size*alpha*(p.tail?.61:1)
      o.scale.set(size,p.tail?.45*alpha:size*3,size)
      if(p.tail)o.rotation.set(pi/2,a.facing,0,'YXZ')
      else o.rotation.set(p.v.z,p.life*7,-p.v.x)
      o.updateMatrix();shards.setMatrixAt(n,o.matrix)
      shards.setColorAt(n++,col.set(p.color).multiplyScalar(alpha*1.9))
    }
    shards.count=n;shards.instanceMatrix.needsUpdate=true
    if(n)shards.instanceColor.needsUpdate=true
  }
  return {trigger,update}
}
