// All distances are in metres. Keep inputs and hit windows independent of render rate.
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const damp=(x,y,k,dt)=>y+(x-y)*Math.exp(-k*dt)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const durations=[0,.39,.43,.61]
export const stages=[
  {x:2.6,z:35,kind:'strike',hint:'金の封印を斬る'},
  {x:2,z:24,kind:'jump',hint:'跳んで光の輪をくぐる'},
  {x:2,z:11,kind:'dash',hint:'回避で青い輪を抜ける'},
  {x:-1,z:0,kind:'combo',hint:'斬撃長押しで３連斬り'},
  {x:-3,z:-12,kind:'double',hint:'二段ジャンプで輪をくぐる'},
  {x:2,z:-25,kind:'air',hint:'空中ダッシュで輪を抜ける'},
  {x:0,z:-39,kind:'dash',hint:'回避で門を抜ける'},
  {x:1,z:-53,kind:'slam',hint:'封印の上で急降下'}
]
export const formatTime=t=>{
  const cs=Math.floor(t*100)
  return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')
}

export class Trial {
  constructor(best=0){
    this.best=best
    this.reset()
  }
  reset(){
    this.index=0;this.time=0;this.record=false;this.hits=0;this.lastSwing=-1
  }
  get target(){return stages[this.index]}
  get complete(){return !this.target}
  get active(){return this.index>0&&!this.complete}
  check(dt,a,event){
    if(!this.target)return
    if(this.active)this.time+=dt
    const {x,z,kind}=this.target
    const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz)
    const front=-(dx*Math.sin(a.heading)+dz*Math.cos(a.heading))
    let passed=false
    if(kind==='strike'||kind==='combo'){
      if(this.hits&&(!a.combo||a.serial!==this.lastSwing&&a.combo===1))this.hits=0
      if(a.striking&&this.lastSwing!==a.serial&&d<2.65&&(d<.8||front>d*.34)){
        this.lastSwing=a.serial
        this.hits=a.combo===this.hits+1?this.hits+1:0
        passed=kind==='strike'||this.hits===3
        if(!passed)event('hit',x,z)
      }
    }else if(kind==='slam'){
      passed=a.impact&&d<3.1
    }else if(d<1.56){
      if(kind==='dash')passed=a.dashing&&a.height<1.3
      if(kind==='jump')passed=a.height>.77&&a.height<2.6
      if(kind==='double')passed=a.jumps===2&&a.height>1.92
      if(kind==='air')passed=a.dashing&&a.height>.6
    }
    if(passed){
      this.index++;this.hits=0
      if(this.complete){
        this.record=!this.best||this.time<this.best
        if(this.record)this.best=this.time
      }
      event(this.complete?'finish':'clear',x,z)
    }
  }
}

export class Player {
  constructor(){
    this.serial=0
    this.reset(0,0,0,0)
  }
  reset(x,z,floor,heading){
    Object.assign(this,{x,z,floor,heading,facing:heading,speed:0,travel:0,
      height:0,vy:0,jumps:0,airDash:false,landing:0,dashTime:0,cooldown:0,
      combo:0,elapsed:0,chain:0,plunge:false,impact:false,stomp:0,
      queued:false,held:false,commands:new Set()})
  }
  get dashing(){return this.dashTime>0}
  get attacking(){return this.combo>0&&this.elapsed<durations[this.combo]}
  get phase(){return this.combo?clamp(this.elapsed/durations[this.combo]):0}
  get cut(){
    const sweep=clamp((this.phase-.17)/.49)
    return (this.combo===2?-1:1)*(sweep*sweep*(3-2*sweep)*2-1)
  }
  get striking(){return this.attacking&&this.phase>=.27&&this.phase<=.67}
  press(type){this.commands.add(type)}
  stopInput(){this.commands.clear();this.held=false;this.queued=false}
  cancelStrike(){this.combo=0;this.queued=false;this.chain=0;this.elapsed=0}
  attack(event){
    this.combo=this.combo%3+1
    this.elapsed=0;this.queued=false;this.serial++
    this.chain=durations[this.combo]+.29
    event('swing')
  }
  advance(dt,input,world,trial,event=()=>{}){
    // Small steps keep dashes out of walls and make short hit windows reliable.
    const steps=Math.ceil(dt*120)
    const oldX=this.x,oldZ=this.z
    for(let i=0;i<steps;i++){
      this.tick(dt/steps,input,world,trial,event)
    }
    this.travel=Math.hypot(this.x-oldX,this.z-oldZ)
  }
  tick(dt,input,world,trial,event){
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
      const target=trial?.target
      if(target&&['strike','combo'].includes(target.kind)&&Math.hypot(target.x-this.x,target.z-this.z)<3.1){
        this.heading=Math.atan2(this.x-target.x,this.z-target.z)
      }else if(move>.06)this.heading=angle
      this.attack(event)
    }
    this.facing+=wrap(this.heading-this.facing)*(1-Math.exp(-dt*(this.attacking||this.dashing?31:16)))
    const activity=this.dashing||this.attacking||this.plunge||this.stomp
    this.speed=damp(this.speed,activity?0:move*(run?6.55:3.45),this.jumps?10:18,dt)
    let velocity=this.speed
    if(this.dashing)velocity=12+11*this.dashTime/.235
    else if(this.plunge||this.stomp)velocity=0
    else if(this.attacking){
      const target=trial?.target
      const close=target&&Math.hypot(this.x-target.x,this.z-target.z)<1.33
      velocity=close?0:(this.combo===3?4.4:3.2)*Math.sin(Math.PI*clamp((this.phase-.08)*2.3))
    }
    const x=this.x-Math.sin(this.heading)*velocity*dt
    const z=this.z-Math.cos(this.heading)*velocity*dt
    if(world.canWalk(x,this.z,this.floor,this.height))this.x=x
    if(world.canWalk(this.x,z,this.floor,this.height))this.z=z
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
        this.height=support;this.vy=0;this.jumps=0;this.airDash=false;this.landing=.19
        this.impact=this.plunge
        if(this.plunge)this.stomp=.26
        this.plunge=false
        event(this.impact?'impact':'land')
      }
    }else this.height=support
    this.floor=base
    trial?.check(dt,this,event)
  }
}
