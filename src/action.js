import { targetable } from './combat.js'

// All distances are in metres. Keep inputs and hit windows independent of render rate.
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const damp=(x,y,k,dt)=>y+(x-y)*Math.exp(-k*dt)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const durations=[0,.39,.43,.61]
export class Player {
  constructor(){
    this.serial=0
    this.reset(0,0,0,0)
  }
  reset(x,z,floor,heading){
    Object.assign(this,{x,z,floor,heading,facing:heading,speed:0,travel:0,
      height:0,vy:0,jumps:0,airDash:false,landing:0,dashTime:0,cooldown:0,
      combo:0,elapsed:0,chain:0,plunge:false,impact:false,stomp:0,
      lunge:0,plantTravel:0,chained:false,queued:false,held:false,commands:new Set()})
  }
  get dashing(){return this.dashTime>0}
  get attacking(){return this.combo>0&&this.elapsed<durations[this.combo]}
  get motionPhase(){return this.combo?this.elapsed/durations[this.combo]:0}
  get phase(){return clamp(this.motionPhase)}
  get windup(){return this.chained?1:clamp(this.phase/.16)}
  get slope(){
    if(this.combo===3)return .44+.58*clamp(this.phase/.23)
    return .44
  }
  get cut(){
    const sweep=clamp((this.phase-.17)/.49)
    return (this.combo===2?-1:1)*(sweep*sweep*(3-2*sweep)*2-1)
  }
  get striking(){return this.attacking&&this.phase>=.365&&this.phase<=.67}
  press(type){this.commands.add(type)}
  stopInput(){this.commands.clear();this.held=false;this.queued=false}
  cancelStrike(){this.combo=0;this.queued=false;this.chain=0;this.elapsed=0}
  attack(event){
    this.lunge=this.plantTravel=0
    this.chained=this.attacking&&this.combo<3
    this.combo=this.combo%3+1
    this.elapsed=0;this.queued=false;this.serial++
    this.chain=durations[this.combo]+.29
    event('swing')
  }
  advance(dt,input,world,event=()=>{}){
    // Small steps keep dashes out of walls and make short hit windows reliable.
    const steps=Math.ceil(dt*120)
    const oldX=this.x,oldZ=this.z
    for(let i=0;i<steps;i++){
      this.tick(dt/steps,input,world,event)
      world.combat?.tick(dt/steps,this)
      if(world.combat?.hp===0)break
    }
    this.travel=Math.hypot(this.x-oldX,this.z-oldZ)
  }
  tick(dt,input,world,event){
    const {move,angle,run}=input
    const pressed=this.commands
    this.impact=false
    for(const k of ['cooldown','dashTime','landing','chain','stomp'])this[k]=Math.max(0,this[k]-dt)
    if(this.combo)this.elapsed+=dt
    if(!this.chain)this.cancelStrike()
    if(move>.06&&!this.dashing&&!this.plunge&&!this.attacking)this.heading=angle
    if(pressed.has('dash')&&!this.cooldown&&!this.plunge&&(!this.jumps||!this.airDash)){
      this.cancelStrike()
      if(move>.06)this.heading=angle
      this.dashTime=.235;this.cooldown=.68
      if(this.jumps){this.airDash=true;this.vy=0}
      world.combat?.dodge?.(this)
      event('dash')
    }
    if(pressed.has('jump')&&this.jumps<2&&!this.plunge){
      this.cancelStrike();this.dashTime=0;this.landing=0
      this.vy=this.jumps===0?7.95:7.45
      this.jumps++
      event(this.jumps===1?'jump':'double')
    }
    if(pressed.has('attack')&&!this.plunge){
      if(this.jumps){
        this.plunge=true;this.dashTime=0;this.vy=-14;event('dive')
      }else this.queued=true
    }
    pressed.clear()
    if(!this.jumps&&!this.dashing&&!this.stomp&&(this.queued||this.held)&&
       (!this.attacking||(this.combo<3&&this.phase>.77))){
      const enemy=world.combat?.target(this)
      if(enemy)this.heading=Math.atan2(this.x-enemy.x,this.z-enemy.z)
      else if(move>.06)this.heading=angle
      this.attack(event)
    }
    this.facing+=wrap(this.heading-this.facing)*(1-Math.exp(-dt*(this.attacking||this.dashing?31:16)))
    const activity=this.dashing||this.attacking||this.plunge||this.stomp
    this.speed=damp(this.speed,activity?0:move*(run?6.55:3.45),this.jumps?10:18,dt)
    let velocity=this.speed
    if(this.dashing)velocity=12+11*this.dashTime/.235
    else if(this.plunge||this.stomp)velocity=0
    else if(this.attacking){
      const close=world.combat?.guards.some(g=>targetable(g)&&Math.hypot(g.x-this.x,g.z-this.z)<1.28)
      velocity=close?0:(this.combo===3?4.4:3.2)*Math.sin(Math.PI*clamp((this.phase-.08)*2.3))
    }
    const oldX=this.x,oldZ=this.z
    const x=this.x-Math.sin(this.heading)*velocity*dt
    const z=this.z-Math.cos(this.heading)*velocity*dt
    if(world.canWalk(x,this.z,this.floor,this.height))this.x=x
    if(world.canWalk(this.x,z,this.floor,this.height))this.z=z
    if(this.attacking){
      this.lunge+=Math.hypot(this.x-oldX,this.z-oldZ)
      if(this.phase<=.395)this.plantTravel=this.lunge
    }
    const base=world.walkHeight(this.x,this.z,this.floor)
    const support=world.support?.(this.x,this.z)??0
    if(!this.jumps&&this.height>support+.05){this.jumps=1;this.vy=0}
    if(this.jumps){
      this.height+=this.floor-base
      if(!this.dashing){
        this.height+=this.vy*dt-10.75*dt*dt
        this.vy-=21.5*dt
      }
      const clearance=world.ceiling?.(this.x,this.z,base)??Infinity
      if(this.height>clearance){this.height=clearance;this.vy=Math.min(0,this.vy)}
      if(this.height<=support&&this.vy<=0){
        const speed=-this.vy
        this.height=support;this.vy=0;this.jumps=0;this.airDash=false;this.landing=.19
        this.impact=this.plunge
        if(this.plunge)this.stomp=.26
        this.plunge=false
        event(this.impact?'impact':'land',this.impact?1:clamp(speed/8,.35,1.1))
      }
    }else this.height=support
    this.floor=base
  }
}
