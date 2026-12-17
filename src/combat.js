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
    hp:100,lastHit:-1,phase:i*2.34,speed:0,scan:i*.013,delay:0,
    trail:[],seen:null,alert:false,lost:0,stun:0,flash:0,pace:.86+i%4*.085}
}

export class Combat {
  constructor(world,paths=routes){
    this.world=world
    this.onCombat=world.onCombat||(()=>{})
    this.paths=paths
    this.reset()
  }
  reset(){
    this.guards=this.paths.map(guard)
    for(const g of this.guards)g.floor=this.world.ground(g.x,g.z)
    this.hp=100;this.invincible=1.4;this.healDelay=0;this.kills=0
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
  target(p){
    let best=null,range=3.1
    for(const g of this.guards){
      if(g.hp<=0)continue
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
    if(g.state==='chase'){
      for(const other of this.guards){
        if(other===g||other.hp<=0||Math.abs(other.x-x)>1||Math.abs(other.z-z)>1)continue
        const next=Math.hypot(x-other.x,z-other.z)
        if(next<.85&&next<distance(g,other))return
      }
    }
    g.x=x;g.z=z;g.floor=this.world.ground(x,z)
    g.speed=step/dt
    g.phase+=step*(speed>3?3.03:4.35)
  }
  hit(g,p,event){
    this.engage(g,p,event)
    g.lastHit=p.serial
    g.hp=Math.max(0,g.hp-(p.impact?68:p.combo===3?48:32))
    g.flash=.2;g.stun=p.impact?.52:.24
    g.state=g.hp?'chase':'fallen'
    if(!g.hp){g.alert=false;g.delay=1.05;this.kills++}
    event(g.hp?'wound':'kill',g)
  }
  tick(dt,p,event=this.onCombat){
    if(this.hp<=0)return
    this.invincible=Math.max(0,this.invincible-dt)
    this.healDelay=Math.max(0,this.healDelay-dt)
    let fighting=false
    for(const g of this.guards){
      if(g.state==='windup'&&g.delay>.17&&g.delay-dt<=.17)event('swipe',g)
      g.speed=0;g.delay=Math.max(0,g.delay-dt);g.flash=Math.max(0,g.flash-dt)
      if(g.hp<=0)continue
      const d=distance(g,p),height=p.floor+p.height-g.floor
      const slash=p.striking&&p.serial!==g.lastHit&&d<2.4&&
        (d<.8||front(p,g,p.heading)<-.18*d)
      if((slash||p.impact&&d<3.2)&&Math.abs(height)<1.45&&this.clear(g,p))this.hit(g,p,event)
      if(!g.hp)continue
      g.scan-=dt
      if(g.scan<=0){
        g.scan=.12
        const sees=d<2.7||d<10.5&&front(g,p,g.yaw)>d*.27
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
          if(!g.trail.length)g.state='patrol'
        }
      }else if(g.state==='chase'){
        // Retrace the actual chase around obstacles when the target is lost.
        if(distance(g,g.trail.at(-1))>.35){
          // Discard loops if the chase doubles back on itself.
          const index=g.trail.findIndex(pt=>distance(pt,g)<.25)
          if(index>=0)g.trail.length=index+1
          else g.trail.push(point(g))
        }
        if(g.lost<.15&&d<1.78&&this.clear(g,p)){
          g.state='windup';g.delay=windup
          g.yaw=angle(g,p)
        }else this.move(g,g.seen,4.15,dt,g.lost<.15?1.45:0)
      }else if(g.state==='windup'&&!g.delay){
        g.state='swing';g.delay=followThrough
        if(!this.invincible&&!p.dashing&&Math.abs(height)<1.15&&d<2.26&&
          (d<.48||front(g,p,g.yaw)>.38*d)&&this.clear(g,p)){
          this.hp=Math.max(0,this.hp-20);this.invincible=.86;this.healDelay=5
          event('hurt',g)
        }
      }else if(g.state==='swing'&&!g.delay)g.state='chase'
    }
    if(this.hp>0&&!fighting&&!this.healDelay)this.hp=Math.min(100,this.hp+dt*12)
  }
}
