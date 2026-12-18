import * as T from 'three'
const tau=Math.PI*2
export function paint(w,h,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  const c=canvas.getContext('2d')
  function line(d,ink='#ffe09a',width=2,fill) {
    const p=new Path2D(d)
    if(fill){c.fillStyle=fill;c.fill(p)}
    c.strokeStyle=ink;c.lineWidth=width;c.stroke(p)
  }
  function circle(x,y,r,ink,width=2,fill) {
    c.beginPath();c.arc(x,y,r,0,tau)
    if(fill){c.fillStyle=fill;c.fill()}
    c.strokeStyle=ink;c.lineWidth=width;c.stroke()
  }
  draw(c,line,circle)
  let t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
export function glow(){
  return paint(128,128,c=>{
    let g=c.createRadialGradient(64,64,0,64,64,64)
    for(let [k,v] of [[0,1],[.06,.8],[.16,.43],[.34,.16],[.6,.055],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+v+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
}
export function dial(){
  return paint(1024,1024,(c,line,ring)=>{
    c.translate(512,512)
    const gold='#ffcb62',sun='#fff693'
    ring(0,0,492,gold,18,'#161a30')
    for(const r of [474,453,431,320,308,261,144,73])ring(0,0,r,gold,5)
    c.textAlign='center';c.textBaseline='middle';c.font='bold 88px serif';c.fillStyle='#ffeb9d'
    for(let i=0;i<60;i++){
      line('M0 -432V-463',sun,i%5?4:10)
      if(i%5===0) c.fillText('XII I II III IV V VI VII VIII IX X XI'.split(' ')[i/5],0,-374)
      line('M0 -62L9 -185L0 -252L-9 -185Z',gold,2,i%5?'#86512a':sun)
      if(i%5===0){ring(0,-284,14,gold,3,sun);ring(0,-198,93,gold,3)}
      c.rotate(tau/60)
    }
    ring(0,0,30,gold,7,'#fffdd3')
  })
}
export function flag(){
  return paint(256,512,(c,line,ring)=>{
    line('M0 0H256V410L128 512L0 410Z','#be8b3a',7,'#112350')
    for(let i of [12,20])line('M'+i+' 0V398L128 '+(502-i*1.6)+'L'+(256-i)+' 398V0','#efbe66',i===12?5:2)
    c.translate(128,222)
    ring(0,0,77,'#e8b35e',4);ring(0,0,69,'#e8b35e')
    for(let i=0;i<8;i++){
      line('M0 -96L12 -28L0 -12L-12 -28Z','#ffe298',2,'#c99644')
      c.rotate(tau/8)
    }
    line('M0 -153L11 -23L60 0L11 19L0 164L-11 19L-60 0L-11 -23Z','#ffecab',4,'#ffe088')
    line('M0 -27L15 0L0 27L-15 0Z','#fff5cc',3,'#265c95')
    line('M-46 -177L-32 -147H32L46 -177L15 -161L0 -186L-15 -161Z','#fddd91',4,'#c88936')
    for(let i=0;i<2;i++){
      for(let j=0;j<8;j++){c.save();c.translate(36+8*j,135-j*10);c.rotate(.78-j*.09);line('M0 0Q-13 -14 0 -32Q9 -18 0 0','#efc476',1,'#efc476');c.restore()}
      c.scale(-1,1)
    }
    ring(0,196,7,'#efc476',4,'#ffda72')
  })
}
