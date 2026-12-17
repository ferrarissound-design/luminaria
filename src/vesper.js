import { Euler, Float32BufferAttribute, MathUtils, Quaternion, Vector3 } from 'three'
import { strikeMotion } from './strike.js'

const { damp, lerp, smoothstep, clamp } = MathUtils
const { sin, cos, PI } = Math
const tau = 2 * PI

// The skirt and trim share the leg weights. Add an in-memory
// hem shape so both layers flare together without altering the source GLB.
function prepareHem(root) {
  const skirts=[]
  root.traverse(obj=>{
    if(!obj.isSkinnedMesh)return
    const {position,skinIndex,skinWeight}=obj.geometry.attributes
    const waist=obj.skeleton.bones.findIndex(b=>b.name==='Hips')
    const flare=new Float32Array(position.count*3)
    let used=false
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      if(y<.71||y>.95||Math.abs(x)>.21)continue
      let fabric=false
      for(let k=0;k<4;k++)if(skinIndex.getComponent(i,k)===waist&&skinWeight.getComponent(i,k)>.01)fabric=true
      if(!fabric)continue
      const radius=Math.hypot(x/.185,z/.144)
      const hem=smoothstep(.95-y,0,.22)*smoothstep(radius,.83,.96)
      flare[3*i]=x*.07*hem
      flare[3*i+1]=.009*hem
      flare[3*i+2]=z*(z>0?.29:.18)*hem
      used=true
    }
    if(!used)return
    obj.geometry.morphTargetsRelative=true
    obj.geometry.morphAttributes.position=[new Float32BufferAttribute(flare,3)]
    obj.updateMorphTargets()
    skirts.push(obj)
  })
  return skirts
}

// Work in the unscaled GLB's coordinates. Forward is +Z and the soles rest at Y=0.
export function vesperRig(root) {
  root.updateMatrixWorld(true)
  const bones = new Map()
  root.traverse(node => {
    if (!node.isBone) return
    // GLTFLoader removes dots in names such as UpperLeg.L.
    bones.set(node.name.replace(/[._]/g, ''), {
      node, origin: node.getWorldPosition(new Vector3()),
      bind: node.getWorldQuaternion(new Quaternion()),
      local: node.quaternion.clone(), global: new Quaternion()
    })
  })
  const bone = name => bones.get(name)
  const hips = bone('Hips')
  const sides = ['L','R']
  const limbs = ['UpperLeg','LowerLeg','Foot','Toes','UpperArm','LowerArm','Hand']
  if (!hips || !['Tail01','Tail02','Tail03','Mantle01','Mantle02','Relic','Head','Spine','Chest'].every(b => bone(b)) ||
      !sides.every(s => limbs.every(b => bone(b+s)))) return null

  const skirts=prepareHem(root)
  const delta = new Quaternion(), euler = new Euler()
  const hipRest = hips.node.position.clone()
  const from = new Vector3(), to = new Vector3()
  function rotation(x,y,z) {
    return delta.setFromEuler(euler.set(x,y,z,'YXZ'))
  }
  function local(name,x,y,z) {
    const joint=bone(name)
    joint.node.quaternion.copy(joint.local).multiply(rotation(x,y,z))
  }
  function orient(joint,parent,change) {
    joint.global.multiplyQuaternions(change,joint.bind)
    joint.node.quaternion.copy(parent.global).invert().multiply(joint.global)
  }
  function aim(joint,parent,child,a,b) {
    from.subVectors(child.origin,joint.origin).normalize()
    to.subVectors(b,a).normalize()
    orient(joint,parent,delta.setFromUnitVectors(from,to))
  }
  const legs = sides.map((s,i) => {
    const [thigh,shin,foot] = limbs.map(n => bone(n+s))
    const upper = thigh.origin.distanceTo(shin.origin)
    const lower = shin.origin.distanceTo(foot.origin)
    return {s,side:i?-1:1,thigh,shin,foot,upper,lower,
      offset:thigh.origin.clone().sub(hips.origin)}
  })
  const hip=new Vector3(),ankle=new Vector3(),knee=new Vector3()
  const axis=new Vector3(),pole=new Vector3(),sole=new Vector3()
  const strike=strikeMotion()
  let weight=0, run=0, phase=0, wind=0, windRate=0, clothYaw=0
  return function animate(t,dt,speed,turn=0,act) {
    const air=act?.jumps?1:0, plunge=act?.plunge?1:0
    const dash=act?.dashing?sin(PI*act.dashTime/.235)**.55:0
    const land=act?.landing?sin(PI*act.landing/.19):0
    strike.update(act)
    const pose=strike.pose,{weight:attack,cut}=pose
    const crouch=.155*dash+.092*land+pose.drop
    const locked=air||dash||attack
    weight=damp(weight,locked?0:smoothstep(speed,0,1.35),locked?28:14,dt)
    run=damp(run,locked?0:smoothstep(speed,3.55,6.4),10,dt)
    const stride=lerp(1.31,2.61,run)
    phase=(phase+Math.min(speed,5.45)*dt/stride)%1
    const angle=tau*phase
    const swing=sin(angle), breath=sin(2.25*t)
    const shift=weight*lerp(.030,.016,run)*swing+(1-weight)*.007*sin(t*1.37)
    const drop=lerp(.052+.029*cos(2*angle),.028+.05*cos(2*angle-PI*.52),run)
    hips.node.position.copy(hipRest)
    hips.node.position.x+=shift+pose.x
    hips.node.position.z+=pose.z
    hips.node.position.y+=.003-weight*drop-crouch
    hips.global.copy(rotation(0,-weight*.115*cos(angle)+pose.pelvis,-.045*swing*weight-.08*dash+.042*cut))
    hips.node.quaternion.copy(hips.global)
    local('Spine',.012+weight*(.065+run*.14)+.36*dash+.23*land+.58*pose.lean+.15*air+.22*plunge,
      weight*.137*cos(angle)+.53*pose.ribs,shift*1.7+.55*pose.bank)
    local('Chest',-.012+.016*breath+.42*pose.lean,weight*.095*cos(angle)+.47*pose.ribs,
      -.016*weight*swing+.45*pose.bank)
    const torso=pose.pelvis+pose.ribs
    if(bone('Neck'))local('Neck',-.23*pose.lean,-.31*torso,-.23*pose.bank)
    local('Head',-.03-weight*(.05+run*.11)-.22*dash-.11*air-.46*pose.lean,
      -.086*weight*cos(angle)+.028*sin(t*1.19)-.48*torso,.014*sin(t*1.4)-.42*pose.bank)
    for(const s of sides){
      const shoulder=bone('Shoulder'+s)
      if(!shoulder)continue
      const right=s==='R'
      shoulder.node.quaternion.copy(rotation(0,.135*cut,right?-.32*pose.raise-.08*attack:.045*attack))
        .multiply(shoulder.local)
    }

    const flutter=.09+.28*attack+.28*Math.abs(pose.ribs)+.06*sin(2.1*t)+weight*(.36+.34*run+.11*sin(2*angle-.8))
    for(const obj of skirts)obj.morphTargetInfluences[0]=flutter

    for (const {s,side,thigh,shin,foot,upper,lower,offset} of legs) {
      const cycle=(phase+(side===1?0:.5))%1
      // During stance the boot moves backward at ground speed. A Hermite
      // return curve matches that velocity at both ends of the swing.
      const stance=lerp(.51,.245,run), travel=stride*stance
      const u=clamp((cycle-stance)/(1-stance),0,1)
      const arc=sin(PI*u)
      const z=cycle<=stance ? travel*.5-cycle*stride :
        travel*(u*u*(3-2*u)-.5)-Math.min(.82,stride*(1-stance))*u*(1-u)*(1-2*u)
      const lift=arc*arc*(.112+run*.135)*(1.65-1.35*u)**2
      const plant=strike.feet[side===1?0:1]
      const roll=plant.roll+weight*(arc*(.31+run*.72)*(1.3-u)**2-.09*cos(tau*cycle))
      hip.copy(offset).applyQuaternion(hips.global).add(hips.node.position)
      // The model's Foot pivot is high on the boot. Rotate around the
      // contact patch, then solve the knee in a forward-facing bend plane.
      sole.set(0,-foot.origin.y,roll>0?.153:-.052).applyQuaternion(rotation(roll,0,0))
      ankle.set(side*lerp(.115,.078,weight),weight*lift-sole.y,
        foot.origin.z+weight*(z-arc*arc*(.052+run*.15)*(1.55-u))+(roll>0?.153:-.052)-sole.z)
      ankle.x+=plant.x+side*.03*dash
      ankle.z+=plant.z+side*(.32*dash+.19*air)
      ankle.y+=plant.lift
      if(air)ankle.y+=(side>0?.18:.115)*(1-.78*plunge)
      axis.subVectors(ankle,hip)
      const distance=clamp(axis.length(),.08,upper+lower-.0001)
      axis.normalize()
      ankle.copy(hip).addScaledVector(axis,distance)
      pole.set((.055+.24*attack)*side+sin(plant.yaw)*.43,0,1)
      pole.addScaledVector(axis,-pole.dot(axis)).normalize()
      const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
      knee.copy(hip).addScaledVector(axis,along)
        .addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
      aim(thigh,hips,shin,hip,knee)
      aim(shin,thigh,foot,knee,ankle)
      orient(foot,shin,rotation(roll,plant.yaw,0))

      const arm=side*cos(angle+.14+run*.84)*weight
      // Apply the shoulder swing in character space, preserving the imported twist.
      for(const [name,flex,adduction] of [
        ['UpperArm',.08+arm*(.37+.31*run)+.34*run,.132],
        ['LowerArm',-.095+arm*(.37+.28*run)-.58*run,.303],
        ['Hand',-.09+arm*(.37+.28*run)-.59*run,.325]
      ]){
        const joint=bone(name+s),parent=bone(joint.node.parent.name.replace(/[._]/g,''))
        if(!parent)continue
        if(name==='UpperArm')parent.global.copy(parent.bind)
        const lower=name!=='UpperArm'
        let pitch=flex+.021*breath+dash*(lower?.18:.59)+air*(lower?.06:.27)
        let spread=adduction-.038*weight-.45*air-.12*dash
        let yaw=0
        if(side<0){
          // Lead with the elbow and let the sword hand follow the turn.
          const bend=attack*(1-Math.abs(cut))
          const slope=.42+.18*((act?.slope??.44)-.44)
          pitch=lerp(pitch,-1.24-(lower?.34:0),attack)+slope*cut-pose.raise
          yaw=cut*(lower?.59:.32)-.13*bend
          spread=lerp(spread,.31,attack)
          if(plunge){pitch=-.59;spread=.28}
        }else{
          // Counterbalance the sword with a bent free arm.
          pitch=lerp(pitch,lower?-.87:.13,attack)+.48*cut
          spread-=attack*.41
          yaw=-.55*attack-.28*cut
        }
        orient(joint,parent,rotation(pitch,yaw,-side*spread))
      }
      for(const name of ['Index','Middle','Ring','Little']){
        for(let i=1;i<=3;i++){
          const finger=name+i+s
          if(bone(finger))local(finger,.085+.12*run+.39*attack,0,0)
        }
      }
    }
    // A damped response keeps the hair moving briefly after a stop or turn.
    const target=.065+.24*dash+.1*air+.22*attack+weight*(.125+.14*run)+.026*sin(2*t)+.027*weight*sin(2*angle)
    windRate+=((target-wind)*100-16*windRate)*dt
    wind+=windRate*dt
    clothYaw=damp(clothYaw,torso,10,dt)
    const lag=clamp(clothYaw-torso,-1,1)
    const sway=.028*sin(2*t)+.046*weight*swing+.28*lag
    const trail=.75*wind-.023*windRate
    local('Tail01',.48*wind,0,.64*sway+turn*.09)
    local('Tail02',.65*trail,.016*sin(2*t),sway+turn*.13)
    local('Tail03',.51*trail+.03*sin(2*t-.7),0,.04*sin(2*t-.9)+turn*.16)
    local('Mantle01',.075+.74*wind,.03*sin(1.7*t),.025+.35*sway+turn*.05)
    local('Mantle02',trail+.041*sin(2.2*t-.6),.025*sin(2*t),.5*sway+turn*.08)
    local('Relic',.035+.09*weight+.035*weight*cos(angle),0,.027+.012*swing*weight)
  }
}
