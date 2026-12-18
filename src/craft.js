// Architectural surfaces drawn once, then shared across the city.
import {paint} from './art.js'
const tau=Math.PI*2
function random(seed){
  return ()=> (seed=seed*16807%2147483647)/2147483647
}
function halo(c,x,y,r,stops){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color))
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}

// Backlit shop interiors. The mullions, jambs and canopy sit in front in 3D.
export function display(apothecary){
  return paint(512,512,(c,line,ring)=>{
    const rng=random(apothecary?962:77)
    c.fillStyle='#321c21';c.fillRect(0,0,512,512)
    halo(c,244,216,355,['#ffe49b','#d78041','#72362a','#2a1719'])
    for(let i=0;i<10;i++){
      const x=33+i*49
      c.fillStyle='#3921323d';c.fillRect(x,0,7,460)
      c.fillStyle='#ffd69b35';c.fillRect(x+7,0,2,460)
    }
    for(const [x,y] of [[110,165],[383,111]]){
      line('M'+x+' 0v'+y,'#4d241b',4)
      halo(c,x,y,137,['#fff4bc','#ffbd5599','#fe9c3000'])
      ring(x,y,19,'#edba67',2,'#fffbc4')
      line('M'+(x-28)+' '+y+'l17 -20h22l17 20Z','#693520',3,'#823d1a')
    }
    for(let i=0;i<34;i++){
      const x=rng()*512
      c.fillStyle='#69271a40'
      c.fillRect(x,360-rng()*74,30,98)
    }
    for(const base of [285,397,506]){
      c.fillStyle='#25121b';c.fillRect(0,base-3,512,16)
      c.fillStyle='#c68348';c.fillRect(0,base-3,512,3)
      for(let x=12;x<496;){
        let h=25+rng()*61,w=9+rng()*15
        if(rng()<.105){x+=36;continue}
        if(apothecary){
          w=19+rng()*24
          c.save();c.translate(x,base-4);c.scale(w,h)
          const bottle=new Path2D('M0 0Q-.2 -.35 .31 -.6V-1H.62V-.6Q1.18 -.35 .94 0Z')
          c.fillStyle=['#305848','#983a29','#88581f','#442b41','#382432'][Math.floor(rng()*5)]
          c.fill(bottle);c.fillStyle='#ffcb72ba';c.fillRect(.2,-.38,.54,.19)
          c.fillStyle='#ffe4ab';c.fillRect(.25,-.5,.05,.32)
          c.fillStyle='#371b19';c.fillRect(.25,-1,.44,.1);c.restore()
        }else{
          c.save();c.translate(x,base-4);c.rotate(rng()<.1?-.25:0)
          c.fillStyle=['#6b2e1c','#443028','#53211d','#2e2724','#54462b','#194040'][Math.floor(rng()*6)]
          c.fillRect(0,-h,w,h)
          c.fillStyle='#ffd5889c';c.fillRect(1,-h+2,w-2,2);c.fillRect(1,-9,w-2,1)
          c.fillRect(w*.28,-h*.75,w*.44,5);c.restore()
        }
        x+=w+2
      }
    }
    for(let x=0;x<512;x+=20)for(let y=0;y<512;y+=18){
      c.fillStyle='rgba(255,224,163,'+rng()*.045+')';c.fillRect(x,y,20,18)
    }
    for(const y of [80,112])line('M0 '+y+'H512','#392122',9)
    for(let i=-1;i<14;i++)line('M'+(i*44)+' 2l22 73 22 -73','#623329',4)
    for(let k=1;k<6;k++)line('M'+(k*85)+' 0V512','#412428',k%2?4:10)
    const fade=c.createLinearGradient(0,0,512,0)
    for(const [r,v] of [[0,.8],[.14,.15],[.47,.03],[.8,.11],[1,.76]])fade.addColorStop(r,'rgba(27,14,25,'+v+')')
    c.fillStyle=fade;c.fillRect(0,0,512,512)
    c.fillStyle='#ffe2ac13'
    c.fill(new Path2D('M0 350L245 0H327L0 489Z M386 512L512 320V410L451 512Z'))
  })
}

export function sash(){
  return paint(256,512,(c,line,ring)=>{
    c.fillStyle='#1c1620';c.fillRect(0,0,256,512)
    c.clip(new Path2D('M10 504V55Q128 -30 246 55V504Z'))
    halo(c,144,274,322,['#fff4b7','#ffcc78','#d88752','#834539','#302030'])
    for(let j=0;j<2;j++){
      c.save()
      if(j){c.translate(256,0);c.scale(-1,1)}
      for(let i=7;i>=0;i--){
        const x=9+i*10
        line('M0 0H'+x+'Q'+x+' 231 '+x*.49+' 326L'+x*.94+' 512H0Z','#61312855',2,i%2?'#a43a2290':'#f79a4c88')
      }
      c.restore()
    }
    for(let k=0;k<13;k++)line('M'+(k*38-214)+' 0l92 134 M'+(k*38-82)+' 0l-92 134','#543432',3)
    for(let x=0;x<256;x+=8){
      c.fillStyle='rgba(112,54,22,'+(.055+.055*Math.sin(x*12))+')';c.fillRect(x,0,6,512)
    }
    for(let x of [10,71,128,185,246])line('M'+x+' 0V512','#291e26',x===128?15:5)
    for(let y of [131,267,389,502])line('M0 '+y+'H256','#2e2024',y===131?14:6)
    for(let y of [138,273,395])line('M0 '+y+'H256','#f9b862',2)
    c.fillStyle='#2f1d24'
    for(let i=0;i<4;i++)c.fillRect(66+i*14,468+7*Math.sin(i*2),13,50)
    ring(128,129,10,'#63382a',5,'#b57737')
  })
}

export function ironwork(){
  return paint(256,256,(c,line,ring)=>{
    for(let j=0;j<2;j++){
      c.save()
      if(j){c.translate(256,0);c.scale(-1,1)}
      line('M4 0V256M16 0V256M128 0V256M0 19H256M0 235H256','#141624',8)
      line('M126 121C-2 60 88 3 103 50C112 85 66 76 82 54 M126 131C-2 190 88 253 103 202C112 170 66 177 82 198','#161524',8)
      line('M128 125Q63 115 24 32M128 125Q63 139 24 224','#30252c',6)
      ring(51,126,31,'#171526',9)
      c.restore()
    }
    line('M128 98L151 126L128 156L105 126Z','#c58745',6,'#714632')
  })
}

export function portal(){
  return paint(512,512,(c,line,ring)=>{
    const rng=random(313)
    const arch=new Path2D('M0 512V229Q0 82 256 3Q512 82 512 229V512Z')
    c.clip(arch)
    c.fillStyle='#100e1b';c.fillRect(0,0,512,512)
    for(let i=0;i<16;i++){
      const x=i*32
      c.fillStyle=['#301e21','#392122','#241a21','#462322'][Math.floor(rng()*4)]
      c.fillRect(x,0,30,512)
      for(let k=0;k<80;k++){
        c.fillStyle='#bf804b19';c.fillRect(x+rng()*28,rng()*512,1,100*rng())
      }
    }
    for(let j=0;j<2;j++){
      c.save()
      if(j){c.translate(512,0);c.scale(-1,1)}
      line('M30 512V230Q30 115 241 36V512','#c69052',5)
      line('M50 512V230Q50 127 230 56V512','#9f6a3b',3)
      for(let i=0;i<4;i++){
        const x=63+42*i
        line('M'+x+' 452V215q0 -26 15 -51q15 25 15 51V452Z','#935835',3,'#190f17')
      }
      for(const y of [209,439]){
        c.save();c.translate(0,y)
        line('M0 0H217M28 0Q88 -3 138 -41T148 -18M28 0Q88 3 138 41T148 18','#7c5942',15)
        line('M0 0H217M28 0Q88 -3 138 -41T148 -18M28 0Q88 3 138 41T148 18','#191824',10)
        for(let x=24;x<200;x+=40)ring(x,0,4,'#e7b566',1,'#995a28')
        c.restore()
      }
      ring(202,319,17,'#d8a35c',5,'#4c2919')
      ring(202,338,16,'#edb767',5)
      c.restore()
    }
    line('M256 26V512','#ffd88d',2)
    c.strokeStyle='#16101d';c.lineWidth=33;c.stroke(arch)
  })
}

export function tracery(rose){
  return paint(512,rose?512:1024,(c,line,ring)=>{
    const rng=random(423)
    const outline=rose?new Path2D():new Path2D('M4 1024V338Q4 142 256 4Q508 142 508 338V1024Z')
    if(rose)outline.arc(256,256,250,0,tau)
    c.clip(outline)
    c.fillStyle='#100f26';c.fillRect(0,0,512,1024)
    for(let j=0;j<=(rose?26:52);j++)for(let i=0;i<26;i++){
      c.fillStyle=['#433e8e','#6069b6','#3585b5','#142d61','#5b2875','#2277a1','#e68955','#47a3c7'][Math.floor(rng()*8)]
      c.fillRect(i*20,j*20,18,18)
    }
    const lead='#17142a',rim='#ca965c'
    function wheel(x,y,r,count){
      c.save();c.translate(x,y);c.scale(r/240,r/240)
      ring(0,0,237,lead,16,'#121632')
      ring(0,0,226,rim,5)
      for(let i=0;i<count;i++){
        const a=196*tau/count*.53
        c.save();c.scale(a/45,1)
        line('M0 -50Q-72 -147 -10 -208L0 -218L10 -208Q72 -147 0 -50Z',rim,3,i%2?'#455898':'#8b355c')
        line('M0 -62Q-50 -139 0 -195Q50 -139 0 -62Z',lead,5,i%2?'#63bed8':'#f5a150')
        line('M0 -96L-12 -137L0 -169L12 -137Z',lead,4,'#ffebb3')
        ring(0,-192,12,'#422344',5,'#ffb55e')
        c.restore();c.rotate(tau/count)
      }
      ring(0,0,68,lead,12,'#8c365d');ring(0,0,64,rim,4)
      for(let j=0;j<8;j++){ring(0,-38,16,'#341838',5,'#ffb353');c.rotate(tau/8)}
      ring(0,0,21,rim,4,'#fff6bd');c.restore()
    }
    if(rose)wheel(256,256,251,16)
    else{
      for(let j=0;j<3;j++){
        c.save();c.translate(99+j*157,0)
        line('M-76 1024V466Q-76 383 0 334Q76 383 76 466V1024',lead,27)
        line('M-64 1024V466Q-64 398 0 351Q64 398 64 466V1024',rim,5)
        for(let k=0;k<4;k++){
          const y=479+k*149
          c.save();c.translate(0,y)
          line('M0 -83Q-110 0 0 83Q110 0 0 -83Z',lead,8,k%2?'#822f61':'#155690')
          line('M0 -68L-40 0L0 68L40 0Z',rim,5,k%2?'#ffac56':'#59c7ea')
          line('M0 -43L9 -12L28 0L9 12L0 43L-9 12L-28 0L-9 -12Z',lead,4,'#ffefa6')
          c.restore()
        }
        c.restore()
      }
      wheel(256,216,128,8)
      for(let y=547;y<1024;y+=150)line('M0 '+y+'H512',lead,8)
    }
    c.strokeStyle=lead;c.lineWidth=30;c.stroke(outline)
    c.strokeStyle=rim;c.lineWidth=6;c.stroke(outline)
  })
}
