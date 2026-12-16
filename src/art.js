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
    for(let [angle,scale] of [[-1.09,.85],[.89,1]]) {
      c.save();c.rotate(angle);c.scale(1,scale)
      line('M0 98L-19 58L-10 -186L-31 -229L0 -351L31 -229L10 -186L19 58Z','#502511',8,'#fffed0')
      c.restore()
    }
    ring(0,0,30,gold,7,'#fffdd3')
  })
}
export function glass(type){
  return paint(256,512,(c,line,ring)=>{
    let gothic=type===1
    const frame='#352531'
    let shape=new Path2D(gothic?'M5 510V200Q5 86 128 2Q251 86 251 200V510Z':'M4 510V76C4 -12 252 -12 252 76V510Z')
    c.clip(shape)
    let g=c.createLinearGradient(0,0,0,512)
    g.addColorStop(0,'#a9431a');g.addColorStop(.65,'#ffe697');g.addColorStop(1,'#ff9335')
    c.fillStyle=g;c.fillRect(0,0,256,512)
    if(gothic){
      for(let x=0;x<256;x+=16)for(let y=0;y<512;y+=24){
        c.fillStyle=['#c57ec6','#4865b1','#ffba5d','#6cbfff','#dc6258','#243972','#f9c381'][Math.abs(Math.floor(y/24+x/16*3+3*Math.sin(x+y)))%7]
        c.fillRect(x,y,15,23)
      }
      for(let k of [0,120])line('M'+(k+10)+' 510v-243q0 -41 58 -90q58 49 58 90v243',frame,14)
      ring(128,121,58,frame,15)
      for(let i=0;i<8;i++)ring(128+34*Math.cos(i*tau/8),121+34*Math.sin(i*tau/8),21,'#563531',6,'#ffd376')
    }else{
      for(let i=0;i<55;i++){c.fillStyle='rgba(94,28,12,.08)';c.fillRect(i*5,0,Math.sin(i*43)*6,512)}
      for(let k=0;k<2;k++){
        c.save();if(k){c.translate(256,0);c.scale(-1,1)}
        line('M0 0H70Q56 237 26 320L62 512H0Z','#9f4c2a',3,'#b64f22aa')
        c.restore()
      }
    }
    for(let i=0;i<5;i++)line('M'+i*64+' 0v512',frame,i%2?5:13)
    for(let i=1;i<6;i++)line('M0 '+i*85+'h256',frame,i===2?15:6)
    c.strokeStyle=frame;c.lineWidth=25;c.stroke(shape)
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
export function rose(){
  return paint(512,512,(c,line,ring)=>{
    c.translate(256,256)
    ring(0,0,250,'#b98b58',10,'#182743')
    for(let i=0;i<16;i++){
      line('M0 -48Q-67 -153 0 -233Q67 -153 0 -48','#efc578',4,i%2?'#9374cb':'#379dd4')
      ring(0,-177,22,'#fff3a1',6,'#dc4363')
      ring(0,-110,12,'#ffa75f',3,'#73c6fb')
      c.rotate(tau/16)
    }
    ring(0,0,59,'#ffe09a',6,'#ed6555')
    for(let i=0;i<8;i++){ring(0,-33,16,'#ffc980',3,'#ffe587');c.rotate(tau/8)}
  })
}
