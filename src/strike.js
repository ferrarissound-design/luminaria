import { MathUtils } from 'three'

const {smoothstep,lerp}=MathUtils
const arch=u=>Math.sin(Math.PI*u)
const foot=()=>({x:0,z:0,lift:0,roll:0,yaw:0})
const body=()=>({weight:0,x:0,z:0,drop:0,pelvis:0,ribs:0,lean:0,bank:0,cut:0,raise:0})

// Right step, left return, then a deeper right-foot lunge. Distances are
// relative to the hips at rest, +Z forward and +X towards Vesper's left.
const forms=[
  null,
  {lead:-1,width:.19,reach:.31,load:.105,depth:.145,lean:.28,twist:.61},
  {lead: 1,width:.21,reach:.27,load:.14, depth:.132,lean:.17,twist:.53},
  {lead:-1,width:.22,reach:.39,load:.125,depth:.235,lean:.52,twist:.68}
]

export function strikeMotion(){
  const pose=body(),start=body(),rest=body()
  const feet=[foot(),foot()],previous=[foot(),foot()]
  let serial=-1
  function update(a){
    if(!a?.combo){
      serial=-1
      Object.assign(pose,rest)
      for(const leg of feet)leg.x=leg.z=leg.lift=leg.roll=leg.yaw=0
      return
    }
    // Capture the actual outgoing pose, including late buffered inputs.
    if(serial!==a.serial){
      serial=a.serial
      Object.assign(start,pose)
      for(let i=0;i<2;i++)Object.assign(previous[i],feet[i])
    }
    const form=forms[a.combo],heavy=a.combo===3
    const p=a.motionPhase,dir=-form.lead
    const ease=(from,to)=>smoothstep(p,from,to)
    const hold=1-ease(.76,1.19)
    const load=ease(0,.21),drive=ease(.155,.51),settle=ease(.56,.82)
    // The pelvis leads the ribs, and the wrist is the last to cross centre.
    const through=(initial,back,forward,u)=>lerp(lerp(initial,back,load),forward,u)*hold
    pose.weight=lerp(start.weight,1,load)*hold
    pose.pelvis=through(start.pelvis,-dir*.42,dir*form.twist,ease(.12,.5))
    pose.ribs=through(start.ribs,-dir*.53,dir*.54,ease(.18,.59))
    pose.x=through(start.x,dir*.08,-dir*(heavy?.128:.104),drive)
    pose.z=through(start.z,-.065,(heavy?.185:.135)-.045*settle,drive)
    pose.drop=through(start.drop,form.load,form.depth-.044*settle,ease(.245,.58))
    pose.lean=through(start.lean,heavy?-.14:.06,form.lean-.12*settle,ease(.25,.60))
    pose.bank=through(start.bank,-dir*.16,dir*.17,ease(.22,.58))
    pose.cut=lerp(start.cut,a.cut,load)*hold
    pose.raise=through(start.raise,heavy?.65:0,0,ease(.25,.53))

    for(let i=0;i<2;i++){
      const side=i===0?1:-1,lead=side===form.lead
      const from=previous[i],to=feet[i]
      // One foot stays planted while the other travels. Subtract real
      // root movement so a nearby guard or a wall shortens the step too.
      const u=lead?ease(.025,.395):ease(.405,.735)
      const recover=lead?ease(.955,1.22):ease(.76,.955)
      const planted=lead?form.reach-(a.lunge-a.plantTravel):-.18
      to.z=lerp(from.z-a.lunge,planted,u)*(1-recover)
      to.x=lerp(from.x,side*(form.width-.115),u)*(1-recover)
      to.lift=from.lift*(1-load)+(lead?(heavy?.17:.115):.061)*arch(u)+.053*arch(recover)
      const heel=lead?-.14*arch(u):.46*ease(.19,.47)*(1-u)
      to.roll=from.roll*(1-load)+heel
      to.yaw=lerp(from.yaw,side*(lead?.12:.56),u)*(1-recover)
    }
  }
  return {pose,feet,update}
}
