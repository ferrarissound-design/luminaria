import * as T from 'three'
import {paint} from './art.js'
import {scene,pi,V,simple} from './render.js'
import {windup,followThrough,riseTime,sinkTime,leapTime} from './combat.js'

const {smoothstep:smooth,clamp}=T.MathUtils
const {sin,cos}=Math

// The four legs have different bind axes. Measure angles in the sagittal
// plane in model space, then express each bend in its parent's bind frame.
export function houndRig(body){
  body.updateMatrixWorld(true)
  const joints={}
  body.traverse(node=>{
    if(!node.isBone)return
    joints[node.name]={
      node,origin:node.getWorldPosition(new V()),rest:node.position.clone(),
      inverse:node.parent.getWorldQuaternion(new T.Quaternion()).invert(),
      bind:node.getWorldQuaternion(new T.Quaternion())
    }
  })
  const q=new T.Quaternion(),e=new T.Euler(),offset=new V()
  function bend(j,x,y=0,z=0){
    j.node.quaternion.copy(j.inverse).multiply(q.setFromEuler(e.set(x,y,z))).multiply(j.bind)
  }
  const hip=joints.Pelvis
  const legs=[]
  for(const side of [-1,1])for(const front of [false,true]){
    const suffix=side>0?'L':'R'
    const names=front?['UpperArm','Forearm','Wrist','ForePaw']:['Thigh','Shin','Hock','HindPaw']
    const [top,mid,end,paw]=names.map(name=>joints[name+suffix])
    const a=mid.origin.clone().sub(top.origin),b=end.origin.clone().sub(mid.origin)
    const u=Math.hypot(a.y,a.z),v=Math.hypot(b.y,b.z)
    const upper=Math.atan2(-a.z,-a.y),lower=Math.atan2(-b.z,-b.y)
    legs.push((phase,move,drop,load,jump)=>{
      // Diagonal pairs take turns supporting the body. Reach forward during the pounce.
      const angle=phase+(front?0:pi)+(side>0?pi:0)
      const lift=Math.max(0,-sin(angle))*move
      const dz=.245*cos(angle)*move+(front?.12:-.08)*load+(front?.38:-.29)*jump
      const y=a.y+b.y+drop+.17*lift+.18*jump,z=a.z+b.z+dz
      const d=clamp(Math.hypot(y,z),Math.abs(u-v)+.001,u+v-.001)
      const axis=Math.atan2(-z,-y),sign=front?1:-1
      const first=axis+sign*Math.acos((u*u+d*d-v*v)/(2*u*d))-upper
      const second=axis-sign*Math.acos((v*v+d*d-u*u)/(2*v*d))-lower
      const flex=.55*lift+(front?-.42:.52)*jump
      bend(top,first)
      bend(mid,second-first)
      bend(end,flex-second)
      bend(paw,-.65*flex)
    })
  }
  const tail=['Tail01','Tail02','Tail03','Tail04','Tail05'].map(name=>joints[name])
  return (g,t,portal)=>{
    const leap=g.state==='leap',landing=g.state==='swing'
    const move=leap?0:Math.min(1,g.speed*.5)
    const prep=g.state==='windup'?smooth(1-g.delay/windup,0,.8):0
    const progress=leap?1-g.delay/leapTime:0
    const attack=leap?smooth(progress,0,.35):landing?smooth(g.delay,followThrough-.32,followThrough):0
    const jump=sin(progress*pi)
    const load=prep+(leap?1-smooth(progress,0,.32):0)+.6*portal
    const hurt=sin(pi*g.flash/.2),breath=sin(t*3.7+g.phase)
    const drop=.026+.011*breath+.16*load+.06*hurt+move*(.069-.033*cos(2*g.phase))+.068*attack
    hip.node.position.copy(hip.rest).add(offset.set(0,-drop+.36*jump,0).applyQuaternion(hip.inverse))
    for(const leg of legs)leg(g.phase,move,drop,load,jump)
    bend(joints.Neck,.43*load-.19*jump-.33*hurt+.21*attack+.052*move*sin(2*g.phase),.12*hurt)
    bend(joints.Head,-.19*load+.12*jump-.17*attack+.035*breath)
    bend(joints.Jaw,.045+.035*breath+.33*load+.43*jump+.18*move+.25*hurt)
    bend(joints.EarL,-.4*load-.16*move,0,.13*hurt)
    bend(joints.EarR,-.4*load-.16*move,0,-.13*hurt)
    for(let i=0;i<tail.length;i++)bend(tail[i],.085*move+.16*jump+.055*sin(5*t-i),.09*sin(t*3+g.phase-i*.6))
  }
}

// Feathered ink pool with broken, spiralling violet edges.
const ink=paint(256,256,c=>{
  c.translate(128,128)
  const fill=c.createRadialGradient(0,0,30,0,0,124)
  for(const [r,color] of [[0,'#050212'],[.45,'#08051aff'],[.74,'#160d28c0'],[1,'#14072800']])fill.addColorStop(r,color)
  c.fillStyle=fill;c.fillRect(-128,-128,256,256)
  for(let i=0;i<68;i++){
    const a=i*2.4,r=48+i*.93
    c.beginPath();c.arc(0,0,r,a,a+.16+.25*(1+sin(i*17)))
    c.lineWidth=i%4?1.1:4
    c.strokeStyle=i%5?'#080316b0':'#b395ffbb';c.stroke()
  }
})
const smoke=paint(128,256,c=>{
  const fill=c.createLinearGradient(0,0,0,256)
  fill.addColorStop(0,'#bc8fff00');fill.addColorStop(.42,'#734ece99')
  fill.addColorStop(.78,'#1a0c34ed');fill.addColorStop(1,'#08031900')
  c.fillStyle=fill
  c.fill(new Path2D('M4 256 Q6 177 63 119 C105 81 19 30 101 0 C46 47 122 72 91 126 Q70 190 125 256Z'))
})
const plane=new T.PlaneGeometry()
const dummy=new T.Object3D()

export function shadowView(){
  const mat=map=>simple(0xffffff,{map,transparent:true,depthWrite:false,side:T.DoubleSide})
  const pool=new T.Mesh(plane,mat(ink)),wisps=new T.InstancedMesh(plane,mat(smoke),17)
  pool.rotation.order='YXZ';pool.rotation.x=-pi/2
  wisps.frustumCulled=false
  scene.add(pool,wisps)
  return (g,t)=>{
    pool.visible=wisps.visible=false
    if(!g)return 0
    const hidden=g.state==='shadow'
    const depth=hidden?1:g.state==='rise'?smooth(g.delay/riseTime,.09,.81):
      g.state==='sink'?smooth(1-g.delay/sinkTime,.08,.94):!g.hp?smooth(1-g.delay/1.05,.08,.83):0
    const energy=hidden?.12:sin(pi*depth)
    const phase=t+g.phase
    pool.visible=true
    pool.position.set(g.x,g.floor+.027,g.z)
    pool.rotation.y=phase*(hidden?.27:.68)
    const size=hidden?2.05+.12*sin(phase*3):1.6+1.65*energy+.42*depth
    pool.scale.set(size,size,1)
    pool.material.opacity=(hidden?.78:.63+.37*energy)*(g.hp?1:smooth(g.delay,0,.32))
    pool.material.color.setScalar(hidden?.74:.1+energy*1.6)
    if(energy>.01){
      wisps.visible=true
      wisps.position.copy(pool.position)
      wisps.material.opacity=hidden?.52:.94
      wisps.count=hidden?5:17
      for(let i=0;i<wisps.count;i++){
        const a=i*2.4+phase*1.6,r=(.48+.31*sin(i*21))*(.58+energy)
        const h=(.55+.34*sin(phase*5+i)+.42*(i%2))*energy
        dummy.position.set(r*cos(a),h*.46,r*sin(a))
        dummy.rotation.set(.17*sin(a),-a,.16*cos(a))
        dummy.scale.set(.09+.31*energy,h,1)
        dummy.updateMatrix()
        wisps.setMatrixAt(i,dummy.matrix)
      }
      wisps.instanceMatrix.needsUpdate=true
    }
    return depth
  }
}
