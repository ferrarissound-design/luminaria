// Ground patrols, each with two endpoints in world coordinates.
export const routes=[
  [-2,30, 1.6,32.4], [1.8,17, 5,7], [-2,54, 4,57],
  [-29,3, -24,12], [-33,12, -13,12],
  [3,-18, -2,-29], [1,-44, 4,-57], [-5,-90, 9,-96],
  [22,18, 32,18], [24,-9, 24,-26], [27,-52, 13,-52],
  [44,36, 43,10], [42,-24, 44,-41], [48,-52, 49,-83],
  [56,-98, 64,-91], [59,15, 47,16], [79,6, 79,-20],
  [-54,13, -43,13], [-62,0, -55,-24], [-52,-47, -55,-73],
  [-57,34, -56,54], [-81,-2, -79,-30]
]

// Flat, walkable pockets of shade clear of the seven travel destinations.
export const lairs=[
  [-4,38], [4,58], [-16,16], [-43,37], [-63,23], [-62.5,-40.5], [-80,-66],
  [-5,-10], [5,-34], [-6,-66], [5,-102], [25,32], [23,-38],
  [47,1], [48,-68], [58.5,-43], [63,38]
]
export const slowDuration=1.65
export const riseTime=.94, sinkTime=.78, leapTime=.24, leapRange=2.85
export const targetable=g=>g.hp>0&&g.state!=='shadow'&&g.state!=='rise'&&g.state!=='sink'

const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z)
const front=(a,b,yaw)=>Math.sin(yaw)*(b.x-a.x)+Math.cos(yaw)*(b.z-a.z)
const point=a=>({x:a.x,z:a.z})
const turn=(a,yaw,dt)=>{
  const delta=yaw-a.yaw
  a.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-12*dt))
}
export const windup=.68, followThrough=.86

function guard([x,z,u,v],i){
  const end={x:u,z:v}
  return {x,z,path:[{x,z},end],next:1,yaw:Math.atan2(u-x,v-z),state:'patrol',
    hp:100,maxHP:100,lastHit:-1,phase:i*2.34,speed:0,scan:i*.013,delay:0,
    trail:[],seen:null,alert:false,lost:0,stun:0,flash:0,pace:.86+i%4*.085}
}

export class Combat {
  constructor(world,paths=routes,dens=paths===routes?lairs:[]){
    this.dens=dens
    this.world=world
    this.onCombat=world.onCombat||(()=>{})
    this.paths=paths
    this.reset()
  }
  reset(){
    this.guards=this.paths.map(guard)
    for(const [i,[x,z]] of this.dens.entries()){
      const h=guard([x,z,x,z],i)
      this.guards.push({...h,hound:true,state:'shadow',hp:64,maxHP:64,scan:0})
    }
    for(const g of this.guards)g.floor=this.world.ground(g.x,g.z)
    this.focus=0;this.counter=false
    this.maxHP=this.world.journal?.maxHP??100
    this.hp=this.maxHP;this.invincible=1.4;this.healDelay=0;this.kills=0
  }
  // Check the corridor, including obstacles between the endpoints.
  clear(a,b){
    if(Math.abs(a.floor-b.floor)>2.4)return false
    const n=Math.ceil(distance(a,b)/.36)
    for(let i=1;i<n;i++){
      const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
      if(!this.world.passable(x,z))return false
    }
    return true
  }
  // Judge the dodge at take-off, before movement carries the player out of reach.
  threat(p){
    return this.guards.find(g=>{
      if(g.hound?g.state!=='leap':g.state!=='windup')return false
      if(g.delay>.19||Math.abs(p.floor+p.height-g.floor)>=1.15)return false
      const d=distance(p,g)
      return d<(g.hound?2.85:2.26)&&(d<.48||front(g,p,g.yaw)>.38*d)&&this.clear(g,p)
    })
  }
  dodge(p){
    if(this.focus>0||this.hp<=0)return
    const g=this.threat(p)
    if(!g)return
    // The committed blow misses even if the player dashes into a wall.
    g.evaded=true
    this.focus=slowDuration;this.counter=true
    this.onCombat('perfect',g)
  }
  target(p){
    let best=null,range=this.counter?7:3.1
    for(const g of this.guards){
      if(!targetable(g))continue
      const d=distance(g,p)
      if(d<range&&this.clear(g,p)){range=d;best=g}
    }
    return best
  }
  engage(g,p,event){
    if(!g.alert){
      if(g.state==='patrol')g.trail=[point(g)]
      g.alert=true;g.state='chase';g.delay=0
      event('alert',g)
    }
    g.seen=point(p);g.lost=0
  }
  move(g,to,speed,dt,stop=0){
    const d=distance(g,to)
    if(d<.001)return
    turn(g,angle(g,to),dt)
    if(d<=stop)return
    const step=Math.min(d-stop,speed*dt)
    const x=g.x+(to.x-g.x)*step/d,z=g.z+(to.z-g.z)*step/d
    if(g.state!=='patrol'&&!this.world.passable(x,z))return
    if(g.state==='chase'||g.state==='leap'){
      for(const other of this.guards){
        if(other===g||!targetable(other)||Math.abs(other.x-x)>1||Math.abs(other.z-z)>1)continue
        const next=Math.hypot(x-other.x,z-other.z)
        if(next<.85&&next<distance(g,other))return
      }
    }
    g.x=x;g.z=z;g.floor=this.world.ground(x,z)
    g.speed=step/dt
    g.phase+=step*(g.hound?4.1:speed>3?3.03:4.35)
  }
  hit(g,p,event,doubled=false){
    this.engage(g,p,event)
    g.lastHit=p.serial
    const damage=p.impact?(this.world.journal?.complete?100:68):p.combo===3?48:32
    if(doubled){this.counter=false;event('counter',g)}
    g.hp=Math.max(0,g.hp-damage*(doubled?2:1))
    g.flash=.2;g.stun=p.impact?.52:.24
    g.state=g.hp?'chase':'fallen'
    if(!g.hp){g.alert=false;g.delay=1.05;this.kills++}
    event(g.hp?'wound':'kill',g)
  }
  // Keep hidden hounds outside targeting, damage and separation checks.
  shadow(g,p,d,dt,event){
    if(g.state==='shadow'){
      if(d<4.95&&this.clear(g,p)){
        g.yaw=angle(g,p);g.state='rise';g.delay=riseTime
        event('awaken',g)
      }
    }else if(g.state==='rise'){
      turn(g,angle(g,p),dt)
      if(!g.delay){
        if(d>11||!this.clear(g,p)){g.state='sink';g.delay=sinkTime;return}
        g.trail=[point(g)];g.alert=true;g.state='chase'
        g.lost=0;g.seen=point(p);g.scan=0
      }
    }else if(!g.delay)g.state='shadow'
  }
  tick(dt,p,event=this.onCombat){
    if(this.hp<=0)return
    this.invincible=Math.max(0,this.invincible-dt)
    this.healDelay=Math.max(0,this.healDelay-dt)
    const realTime=dt
    this.focus=Math.max(0,this.focus-dt)
    if(this.focus>0)dt*=.28
    else this.counter=false
    // Pick one visible target before iterating, so the counter cannot hit
    // a more distant enemy simply because it comes first in the patrol list.
    const riposte=this.counter&&p.striking?this.target(p):null
    let fighting=false
    for(const g of this.guards){
      if(g.state==='windup'&&g.delay>.17&&g.delay-dt<=.17)event(g.hound?'snarl':'swipe',g)
      g.speed=0;g.delay=Math.max(0,g.delay-dt);g.flash=Math.max(0,g.flash-dt)
      if(g.hp<=0)continue
      const d=distance(g,p),height=p.floor+p.height-g.floor
      if(!targetable(g)){
        this.shadow(g,p,d,dt,event)
        continue
      }
      const slash=p.striking&&p.serial!==g.lastHit&&(d<2.4||g===riposte)&&
        (d<.8||front(p,g,p.heading)<-.18*d)
      if((slash||p.impact&&d<(this.world.journal?.complete?4.25:3.2))&&Math.abs(height)<1.45&&this.clear(g,p))this.hit(g,p,event,g===riposte)
      if(!g.hp)continue
      g.scan-=dt
      if(g.scan<=0){
        g.scan=.12
        const sees=g.hound?d<4.95:d<2.7||d<10.5&&front(g,p,g.yaw)>d*.27
        if((g.alert?d<14:sees)&&this.clear(g,p))this.engage(g,p,event)
      }
      if(g.alert){
        fighting=true
        g.lost+=dt
        if(g.lost>2.3||distance(g,g.trail[0])>23){
          g.alert=false;g.state='return';g.delay=0;g.scan=2.5
        }
      }
      if(g.stun>0){g.stun-=dt;continue}
      if(g.state==='patrol'){
        const goal=g.path[g.next]
        this.move(g,goal,g.pace,dt)
        if(distance(g,goal)<.01)g.next=1-g.next
      }else if(g.state==='return'){
        const back=g.trail.at(-1)
        this.move(g,back,2.3,dt)
        if(distance(g,back)<.001){
          g.trail.pop()
          if(!g.trail.length){
            g.state=g.hound?'sink':'patrol'
            if(g.hound)g.delay=sinkTime
          }
        }
      }else if(g.state==='chase'){
        // Retrace the actual chase around obstacles when the target is lost.
        if(distance(g,g.trail.at(-1))>.35){
          // Discard loops if the chase doubles back on itself.
          const index=g.trail.findIndex(pt=>distance(pt,g)<.25)
          if(index>=0)g.trail.length=index+1
          else g.trail.push(point(g))
        }
        if(g.lost<.15&&d<(g.hound?leapRange:1.78)&&this.clear(g,p)){
          g.state='windup';g.delay=windup;g.evaded=false
          g.yaw=angle(g,p)
        }else this.move(g,g.seen,g.hound?5.85:4.15,dt,g.lost<.15?1.45:0)
      }else if(g.state==='windup'&&!g.delay&&g.hound){
        // Commit to the signalled direction. A sidestep or dash can dodge the bite.
        const reach=Math.min(1.8,Math.max(0,d-.93))
        g.aim={x:g.x+reach*Math.sin(g.yaw),z:g.z+reach*Math.cos(g.yaw)}
        g.state='leap';g.delay=leapTime
      }else if(g.state==='leap'&&g.delay){
        this.move(g,g.aim,8.5,dt)
      }else if((g.state==='windup'||g.state==='leap')&&!g.delay){
        g.state='swing';g.delay=followThrough
        if(!g.evaded&&!this.invincible&&!p.dashing&&Math.abs(height)<1.15&&d<(g.hound?1.54:2.26)&&
          (d<.48||front(g,p,g.yaw)>.38*d)&&this.clear(g,p)){
          this.hp=Math.max(0,this.hp-(g.hound?14:20));this.invincible=.86;this.healDelay=5
          event('hurt',g)
        }
      }else if(g.state==='swing'&&!g.delay)g.state='chase'
    }
    if(this.hp>0&&!fighting&&!this.healDelay)this.hp=Math.min(this.maxHP,this.hp+realTime*12)
  }
}
