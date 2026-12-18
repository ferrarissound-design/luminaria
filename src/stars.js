// Each fragment is in a flat, walkable pocket near one of the travel points.
export const fragments=[
  {id:'plaza',name:'広場の灯',x:3.5,z:37},
  {id:'clock',name:'真夜中の針',x:3,z:-67.5},
  {id:'cathedral',name:'聖堂の祈り',x:-31,z:1},
  {id:'canal',name:'水面の月',x:23,z:14},
  {id:'gate',name:'東門の鍵',x:43,z:-38},
  {id:'hill',name:'丘の夕星',x:-78.5,z:-3},
  {id:'castle',name:'王冠の光',x:58,z:-103}
]
const key='luminaria:stars:v1'
export class Journal {
  constructor(storage=()=>globalThis.localStorage){
    this.found=new Set()
    this.kills=0
    this.parries=0
    this.settings={}
    try{
      this.store=storage()
      const data=JSON.parse(this.store.getItem(key))||{}
      for(const {id} of fragments)if(Array.isArray(data.found)&&data.found.includes(id))this.found.add(id)
      for(const k of ['kills','parries'])if(Number.isSafeInteger(data[k])&&data[k]>0)this[k]=data[k]
      if(data.settings&&typeof data.settings==='object')this.settings=data.settings
    }catch{this.unsaved=true}
  }
  save(){
    try{
      this.store.setItem(key,JSON.stringify({
        found:[...this.found],kills:this.kills,parries:this.parries,settings:this.settings
      }))
      this.unsaved=false
    }catch{this.unsaved=true}
  }
  get maxHP(){return 100+this.found.size*5}
  get complete(){return this.found.size===fragments.length}
  nearest(p){
    let best=null,d=Infinity
    for(const f of fragments){
      if(this.found.has(f.id))continue
      const r=Math.hypot(f.x-p.x,f.z-p.z)
      if(r<d){best=f;d=r}
    }
    return best
  }
  collect(p,f,ground){
    if(!f||this.found.has(f.id)||Math.hypot(f.x-p.x,f.z-p.z)>1.35||
       Math.abs(ground(f.x,f.z)-p.floor-p.height)>1.55)return false
    this.found.add(f.id)
    this.save()
    return true
  }
}
