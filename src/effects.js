import * as T from 'three'
import {V,pi,tau,scene,halo,simple} from './render.js'
import {fragments} from './stars.js'
import {paint} from './art.js'

const gold=0xffcd72,blue=0x70eaff,lilac=0xc59bff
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
// Four polished bevels, a tapered point and a small swept crossguard.
function longsword(){
  const blade=new T.Group()
  scene.add(blade)
  const vertices=[],colors=[]
  const section=[[.12,.036],[.22,.05],[1.19,.031],[1.42,0]]
  const steel=[0xeefaff,0x93acc1,0x456886,0xfaffff]
  for(let i=1;i<section.length;i++){
    const [a,r]=section[i-1],[b,s]=section[i]
    for(const side of [-1,1])for(let j=0;j<3;j++){
      const point=(x,y,w)=>{
        const f=[-1,-.8,.02,1][x]
        vertices.push(f*w,y,side*w*[0,.135,.4,0][x])
        const c=new T.Color(steel[x])
        colors.push(c.r,c.g,c.b)
      }
      point(j,a,r);point(j,b,s);point(j+1,b,s)
      point(j,a,r);point(j+1,b,s);point(j+1,a,r)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const steelBlade=mesh(blade,geo,simple(0xffffff,{vertexColors:true,side:T.DoubleSide}))
  mesh(blade,new T.CylinderGeometry(.018,.022,.31,8),simple(0x452e29)).position.y=-.03
  const brass=new T.MeshStandardMaterial({color:0xf4c27b,metalness:.42,roughness:.31,emissive:0x472810})
  for(const s of [-1,1]){
    const arm=mesh(blade,crystal,brass)
    arm.position.set(.094*s,.121,0)
    arm.scale.set(.115,.026,.034);arm.rotation.z=.22*s
  }
  const pommel=mesh(blade,crystal,brass)
  pommel.scale.set(.036,.055,.036);pommel.position.y=-.18
  const gleam=spark(blade,.33,0xb2e5ff,.73)
  gleam.position.y=1.36
  return {blade,gleam,steelBlade}
}

// A narrow cutting edge and streaks fade into the translucent wake.
function streaks(){
  return paint(512,128,c=>{
    const g=c.createLinearGradient(0,0,0,128)
    for(const [y,a] of [[0,0],[.041,.20],[.058,.96],[.072,.84],[.104,.38],[.19,.18],[.5,.07],[1,0]]){
      g.addColorStop(y,'rgba(255,255,255,'+a+')')
    }
    c.fillStyle=g;c.fillRect(0,0,512,128)
    for(let j=0;j<14;j++){
      c.fillStyle='rgba(255,255,255,'+(.23-j*.014)+')'
      c.fillRect(j*13%76,17+Math.pow(j,1.52)*1.82,226+(j*53)%270,1.3)
    }
    const fade=c.createLinearGradient(0,0,512,0)
    fade.addColorStop(0,'#fff');fade.addColorStop(.45,'#ffffffa0');fade.addColorStop(1,'#ffffff00')
    c.globalCompositeOperation='destination-in';c.fillStyle=fade;c.fillRect(0,0,512,128)
  })
}

function sword(hero,journal,combat){
  const {blade,gleam,steelBlade}=longsword()
  const trail=new T.BufferGeometry(),N=36
  const position=new T.BufferAttribute(new Float32Array((N+1)*6),3)
  const uv=[],index=[]
  for(let i=0;i<=N;i++){
    uv.push(i/N,1,i/N,0)
    if(i<N){const k=i*2;index.push(k,k+1,k+2,k+1,k+3,k+2)}
  }
  trail.setIndex(index);trail.setAttribute('position',position)
  trail.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const arc=mesh(scene,trail,light(0xffffff,1,streaks()))
  arc.frustumCulled=false
  const direction=new V(),up=new V(0,1,0),p=new V(),axis=new V()
  // Keep a history of measured hand poses in world space. Interpolate the
  // directions and renormalize to avoid shortening the blade on slower phones.
  const poses=Array.from({length:36},()=>({time:0,origin:new V(),dir:new V()}))
  let hand,serial=-1,count=0
  return a=>{
    const active=a.attacking||a.plunge
    blade.visible=active;arc.visible=false
    if(!active){count=0;return}
    if(!hand||hero.getObjectById(hand.id)!==hand){
      hand=hero.getObjectByName('HandR')||hero.getObjectByName('Hand.R')
    }
    if(hand)hand.localToWorld(blade.position.set(0,.06,0))
    else blade.position.copy(hero.position).add(direction.set(.32,1.14,-.3).applyQuaternion(hero.quaternion))
    const enchanted=journal.complete||combat.counter
    steelBlade.material.color.set(enchanted?0xffdc8e:0xffffff)
    const heavy=a.combo===3,v=a.cut*(heavy?1.03:1.38)
    direction.set(-Math.sin(v),-a.cut*a.slope,-Math.cos(v)).normalize()
    if(a.plunge)direction.set(.11,-.86,-.5).normalize()
    direction.applyQuaternion(hero.quaternion)
    blade.quaternion.setFromUnitVectors(up,direction)
    blade.scale.setScalar(a.plunge?1:Math.min(1,a.windup*1.6,(1-a.phase)*5.5))
    gleam.material.color.set(enchanted||heavy||a.plunge?gold:0xc0ecff)
    if(a.plunge)return
    gleam.material.opacity=.21+.69*(1-Math.abs(a.cut))
    if(serial!==a.serial){serial=a.serial;count=0}
    const pose=poses.pop()
    pose.time=a.elapsed;pose.origin.copy(blade.position);pose.dir.copy(direction)
    poses.unshift(pose);count=Math.min(count+1,poses.length)
    if(count<2||a.phase<=.18||a.phase>=.83)return
    const span=Math.min(heavy?.173:.132,a.elapsed-poses[count-1].time)
    arc.visible=true
    arc.material.color.set(enchanted?0xffda71:heavy?0xffc284:0xb3e0ff)
    arc.material.opacity=T.MathUtils.smoothstep(a.phase,.18,.36)*(1-T.MathUtils.smoothstep(a.phase,.57,.83))
    let j=1
    for(let i=0;i<=N;i++){
      const u=i/N,at=a.elapsed-span*u
      while(j<count-1&&poses[j].time>at)j++
      const b=poses[j],c=poses[j-1],k=(at-b.time)/Math.max(.00001,c.time-b.time)
      axis.lerpVectors(b.dir,c.dir,k).normalize()
      p.lerpVectors(b.origin,c.origin,k).addScaledVector(axis,1.45)
      position.setXYZ(2*i,p.x,p.y,p.z)
      p.addScaledVector(axis,-(heavy?.84:.72)*(1-.88*u))
      position.setXYZ(2*i+1,p.x,p.y,p.z)
    }
    position.needsUpdate=true
  }
}
// A shared brass orrery with a faceted core. Only nearby, unclaimed pieces
// are attached to the scene and animated.
function starPieces(journal,ground,ink){
  const brass=simple(0xffdc8d),edge=simple(0xfff4ca)
  const circle=new T.TorusGeometry(.38,.014,6,48)
  const gem=new T.OctahedronGeometry(1)
  const colors=[]
  const palette=[0xbdfcff,0x439dca,0x7affff,0x2876c7,0x97f7ff,0x519cfa,0xeaffff,0x5abee1]
  for(const c of palette){
    for(const k of [1.55,.8,1.1]){
      const color=new T.Color(c).multiplyScalar(k)
      colors.push(color.r,color.g,color.b)
    }
  }
  gem.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const facet=simple(0xffffff,{vertexColors:true})
  const seal=light(0xffd67b,.7,ink)
  const marks=new T.InstancedMesh(crystal,edge,12),dummy=new T.Object3D()
  for(let i=0;i<12;i++){
    const a=tau*i/12
    dummy.position.set(Math.sin(a)*.38,Math.cos(a)*.38,0)
    dummy.rotation.z=-a
    dummy.scale.set(.027,i%3?.047:.103,.028)
    dummy.updateMatrix();marks.setMatrixAt(i,dummy.matrix)
  }
  const views=new Map()
  return (t,p)=>{
    for(const f of fragments){
      let view=views.get(f)
      const near=!journal.found.has(f.id)&&Math.hypot(f.x-p.x,f.z-p.z)<27
      if(!near){
        if(view)view.root.visible=false
        continue
      }
      if(!view){
        const root=new T.Group(),orb=new T.Group()
        scene.add(root);root.add(orb)
        root.position.set(f.x,ground(f.x,f.z),f.z)
        const outer=mesh(orb,circle,brass),inner=mesh(orb,circle,brass)
        outer.add(marks.clone());inner.scale.setScalar(.82)
        const core=mesh(orb,gem,facet)
        core.scale.set(.138,.265,.138)
        const glow=spark(orb,1.35,0x3bdfff,.69)
        const disc=mesh(root,flat,seal)
        disc.rotation.x=-pi/2;disc.position.y=.044;disc.scale.setScalar(1.56)
        view={root,orb,outer,inner,core,glow,disc}
        views.set(f,view)
      }
      const {root,orb,outer,inner,core,glow,disc}=view
      root.visible=true
      orb.position.y=1.12+.085*Math.sin(t*2.5)
      outer.rotation.set(.17*Math.sin(t),t*.75,.3*t)
      inner.rotation.set(.72,t*1.1+pi/2,0)
      core.rotation.y=t*1.76
      glow.material.opacity=.66+.18*Math.sin(3*t)
      disc.rotation.z=-t*.25
    }
  }
}
export function effects(hero,journal,ground,combat){
  const swing=sword(hero,journal,combat)
  const ink=glyph(),rings=Array.from({length:6},()=>{
    const disc=mesh(scene,flat,light(blue,1,ink));disc.rotation.x=-pi/2;disc.visible=false
    return {disc,life:0}
  })
  const pieces=starPieces(journal,ground,ink)
  // A luminous ribbon connects a perfect dodge counter to its target.
  const ray=mesh(scene,new T.CylinderGeometry(.014,.044,1,6),light(blue,.9))
  ray.visible=false
  let rayTime=0
  const flashes=Array.from({length:4},()=>{
    const glow=spark(scene,.8,0xffca75,0)
    glow.visible=false
    return {glow,life:0}
  })
  let next=0,flashIndex=0
  const shards=new T.InstancedMesh(crystal,light(0xffffff),120)
  shards.setColorAt(0,new T.Color())
  scene.add(shards);shards.frustumCulled=false
  const particles=Array.from({length:120},()=>({life:0,pos:new V(),v:new V()}))
  let cursor=0
  const o=new T.Object3D(),col=new T.Color(),up=new V(0,1,0),velocity=new V()
  function spawn(x,y,z,color,range,duration,tail=false){
    const p=particles[cursor++%particles.length],a=Math.random()*tau
    const r=range*(.3+.7*Math.random())
    p.life=p.duration=duration*(.6+.4*Math.random())
    p.pos.set(x,y,z);p.v.set(r*Math.sin(a),Math.random()*range,r*Math.cos(a))
    p.color=color;p.tail=tail;p.hot=false;p.size=.012+.022*Math.random()
    return p
  }
  function trigger(type,x,y,z){
    if(type==='counter'){
      const start=hero.position.clone()
      start.y+=1
      const span=new V(x,y,z).sub(start)
      ray.position.copy(start).addScaledVector(span,.5)
      ray.scale.y=span.length()
      ray.quaternion.setFromUnitVectors(up,span.normalize())
      rayTime=.26
      const at=new V()
      for(let i=0;i<22;i++){
        at.copy(start).addScaledVector(span,ray.scale.y*i/22)
        spawn(at.x,at.y,at.z,i%3?blue:gold,.78,.45)
      }
      return
    }
    if(['hurt','kill','wound'].includes(type)){
      const kill=type==='kill'
      if(type!=='hurt'){
        const flash=flashes[flashIndex++%flashes.length]
        flash.life=.12
        flash.glow.position.set(x,y,z)
        flash.glow.scale.set(kill?1.56:1.17,.74,1)
      }
      for(let i=0;i<(kill?43:21);i++){
        const p=spawn(x,y,z,type==='hurt'?0xff6149:i%4?0xffad51:0xfff6dc,kill?5:4.2,kill?.58:.31)
        p.hot=true;p.size*=.49;p.v.y-=1.42
      }
      return
    }
    const reward=type==='fragment'||type==='crown'
    const burst=type==='impact'||type==='perfect'||reward
    const color=type==='perfect'?blue:burst?gold:type==='double'?lilac:blue
    if(!['swing','dive','dash'].includes(type)){
      const ring=rings[next++%rings.length]
      ring.life=ring.duration=burst?.58:.33
      ring.size=type==='impact'&&journal.complete?8.6:reward?4:burst?6.6:2.2
      ring.disc.position.set(x,y+.063,z);ring.disc.material.color.set(color)
    }
    if(type==='swing')return
    if(reward){
      for(let i=0;i<46;i++){
        const p=spawn(x,y+.78,z,i%3?gold:blue,2.25,.98)
        p.v.y+=1.74
      }
      return
    }
    const count=burst?52:11
    for(let i=0;i<count;i++)spawn(x,y+.1,z,color,burst?5:2.2,burst?.73:.4)
  }
  function update(t,dt,a){
    rayTime=Math.max(0,rayTime-dt)
    ray.visible=rayTime>0
    ray.material.opacity=rayTime/.26
    pieces(t,a)
    swing(a)
    for(const flash of flashes){
      flash.life=Math.max(0,flash.life-dt)
      flash.glow.visible=flash.life>0
      flash.glow.material.opacity=(flash.life/.12)**1.5
    }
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
      p.pos.addScaledVector(p.v,dt);p.v.y-=dt*(p.hot?14:6)
      o.position.copy(p.pos)
      const size=p.size*alpha*(p.tail?.61:1)
      o.scale.set(size,p.tail?.45*alpha:size*3,size)
      if(p.hot){
        o.scale.y=Math.min(.135,p.v.length()*.022)*alpha
        o.quaternion.setFromUnitVectors(up,velocity.copy(p.v).normalize())
      }else if(p.tail)o.rotation.set(pi/2,a.facing,0,'YXZ')
      else o.rotation.set(p.v.z,p.life*7,-p.v.x)
      o.updateMatrix();shards.setMatrixAt(n,o.matrix)
      shards.setColorAt(n++,col.set(p.color).multiplyScalar(alpha*(p.hot?3.2:1.9)))
    }
    shards.count=n;shards.instanceMatrix.needsUpdate=true
    if(n)shards.instanceColor.needsUpdate=true
  }
  return {trigger,update}
}
