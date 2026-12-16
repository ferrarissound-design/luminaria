import * as T from 'three'
import {V,pi,scene,camera,renderer,resources,render,resize,rand,halo} from './render.js'
import {city,animateCity,ground,open,walls,walkHeight,canWalk} from './city.js'
import {character,animateHero,replaceHero} from './hero.js'
import {ambience,sound} from './audio.js'
const $=id=>document.getElementById(id),dialog=document.querySelector('dialog')
const hud=$('hud'),pad=$('pad'),keys=new Set()
const places=[
  ['時計塔広場',1,44,0,.184],['星鐘の塔',2,-48,-.115,.445],
  ['大聖堂',-24,21,.045,.39],['運河橋',13,18,-.12,.14],
  ['東水門',41,-19,-.05,.24],['西の丘',-62,13,-pi/2,.05],
  ['王城遠望台',58,-83,-.19,.39]
]
let hero,yaw,pitch,heading,running=false,stick=null,drag=null,jx=0,jy=0,step=0,speed=0
let last=0,t=0,scale=1,elapsed=0,frames=0
const maxResolution=()=>Math.min(devicePixelRatio,1.8,Math.sqrt(2400000/(innerWidth*innerHeight)))
function fit(reset=false){
  const mode=$('quality').value
  if(reset)scale=mode==='low'?.74:mode==='high'?maxResolution():Math.min(1.36,maxResolution())
  resize(scale)
}
function resetInput(){
  keys.clear();stick=drag=null;jx=jy=0
  pad.firstElementChild.style.transform=''
}
function moveTo(place){
  const [,x,z,a,b]=place
  hero.position.set(x,ground(x,z),z)
  yaw=heading=a;pitch=b;speed=0;hero.rotation.y=a
  resetInput()
  dialog.close()
}
function title(x,z){
  let i=x<-45?5:x>37&&z<-58?6:x>21?4:x>7?3:x<-14&&z<25?2:z<-37?1:0
  if($('district').textContent!==places[i][0])$('district').textContent=places[i][0]
}
function panel(map){
  resetInput()
  $('atlas').hidden=!map;$('options').hidden=map
  if(map)$('here').setAttribute('transform','translate('+hero.position.x+' '+hero.position.z+') rotate('+(-yaw*180/pi)+')')
  if(!dialog.open)dialog.showModal()
}
function interfaceSetup(){
  for(let i=0;i<48;i++)$('bezel').innerHTML+='<path d="M0 -40v'+(i%3?2:4)+'" stroke-width=".85" transform="rotate('+i*7.5+')"/>'
  $('streets').innerHTML='<path fill="#335770" d="M16 -117h12v48q0 6 -4 6t-4 6V71H8V-57q0 -6 4 -6t4 -6Z"/><path stroke="#c9b880" stroke-width="4" d="M63 -50V12"/>'+
    [-94,-52,-13,18,55].map(z=>'<rect x="'+(z<-70?14:6)+'" y="'+(z-3)+'" width="16" height="6" fill="#b99b6b"/>').join('')+
    walls.map(([x,z,w,d])=>'<rect x="'+(x-w/2)+'" y="'+(z-d/2)+'" width="'+w+'" height="'+d+'" fill="#93826677" stroke="#ead7ab" stroke-width=".25"/>').join('')+
    '<circle cx="-4" cy="19" r="5" fill="#6299b3"/><g id="here"><circle r="6" fill="#8de7ff44"/><path d="M0 -5L3 3L0 2L-3 3Z" fill="#9ff7ff"/></g>'
  places.forEach((place,i)=>{
    let button=document.createElement('button')
    button.textContent=place[0]
    let [x,z]=[[-17,31],[-3,-77],[-28,-19],[20,7],[46,-34],[-73,0],[56,-75]][i]
    button.style.cssText='left:'+(x+102)/196*100+'%;top:'+(z+117)/188*100+'%'
    button.onclick=()=>moveTo(place);$('chart').append(button)
  })
  $('map').onclick=()=>panel(true);$('settings').onclick=()=>panel(false)
  $('close').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  $('home').onclick=()=>{ $('distance').value=5.25;moveTo(places[0]) }
  $('audio').onclick=()=>{
    let enabled=$('audio').classList.toggle('active')
    $('audio').ariaLabel=enabled?'環境音をオフ':'環境音をオン';sound(enabled)
  }
  $('clean').onclick=()=>{hud.hidden=true;$('restore').hidden=false;dialog.close()}
  $('restore').onclick=()=>{hud.hidden=false;$('restore').hidden=true}
  $('choose').onclick=()=>$('file').click()
  $('file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    $('choose').disabled=true
    try{
      await replaceHero(await file.arrayBuffer())
      $('message').textContent=file.name+' を読み込みました。'
      dialog.close()
    }catch{
      $('message').textContent='読み込みに失敗しました。GLBファイルをご確認ください。'
    }finally{
      $('choose').disabled=false;e.target.value=''
    }
  }
  $('quality').onchange=()=>fit(true)
  $('run').onclick=()=>{running=!running;$('run').classList.toggle('active',running)}
  window.addEventListener('blur',resetInput)
  window.addEventListener('resize',()=>fit(true))
  window.addEventListener('keydown',e=>{
    if(e.repeat)return
    if(dialog.open){if(e.code==='KeyM')dialog.close();return}
    if(e.code==='KeyM')panel(true)
    else if(e.code==='Escape'){e.preventDefault();if(hud.hidden)$('restore').click();else panel(false)}
    else keys.add(e.code)
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  function joystick(e){
    let r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
    let d=Math.max(35,Math.hypot(x,y));jx=x/d;jy=-y/d
    pad.firstElementChild.style.transform='translate('+jx*31+'px,'+(-jy*31)+'px)'
  }
  pad.onpointerdown=e=>{pad.setPointerCapture(stick=e.pointerId);joystick(e)}
  pad.onpointermove=e=>{if(e.pointerId===stick)joystick(e)}
  pad.onlostpointercapture=()=>{stick=null;jx=jy=0;pad.firstElementChild.style.transform=''}
  const canvas=$('world')
  canvas.onpointerdown=e=>{
    if(drag)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    const rate=$('sensitivity').value*3.2/Math.max(550,innerWidth)
    yaw-=(e.clientX-drag.x)*rate
    pitch=T.MathUtils.clamp(pitch+(e.clientY-drag.y)*rate,-.85,1.08)
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onlostpointercapture=()=>drag=null
  canvas.onwheel=e=>$('distance').value=Number($('distance').value)+e.deltaY*.005
  canvas.oncontextmenu=e=>e.preventDefault()
}
const key=(a,b)=>Number(keys.has(a)||keys.has(b))
function update(dt){
  const p=hero.position
  let dx=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+jx
  let dz=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')+jy
  const length=Math.hypot(dx,dz),fast=running||key('ShiftLeft','ShiftRight')
  const direction=yaw-Math.atan2(dx,dz)
  speed=T.MathUtils.damp(speed,Math.min(length,1)*(fast?4.65:1.86),16,dt)
  if(length>.03)heading=direction
  let oldX=p.x,oldZ=p.z
  const distance=speed*dt
  const x=p.x-Math.sin(heading)*distance,z=p.z-Math.cos(heading)*distance
  if(canWalk(x,p.z,p.y))p.x=x
  if(canWalk(p.x,z,p.y))p.z=z
  p.y=walkHeight(p.x,p.z,p.y)
  const actual=Math.hypot(p.x-oldX,p.z-oldZ)
  step+=actual*(fast?2.35:3.07)
  let delta=heading-hero.rotation.y
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
  hero.rotation.y+=turn*(1-Math.exp(-15*dt))
  animateHero(t,dt,actual/dt,step,T.MathUtils.clamp(turn,-1,1))
  title(p.x,p.z)
  $('rose').setAttribute('transform','rotate('+yaw*180/pi+')')
  // Follow the character and shorten the camera boom at walls.
  let boom=+$('distance').value,ax=Math.sin(yaw),az=Math.cos(yaw)
  for(let d=.24;d<boom;d+=.16){
    if(!open(p.x+d*ax,p.z+d*az,.17,true)){boom=Math.max(.19,d-.19);break}
  }
  const eye=1.38+.4*(boom/5.25)
  const tilt=Math.min(.244,pitch-.18)
  let span=boom*Math.cos(tilt)
  let cx=p.x+ax*span,cz=p.z+az*span
  const cy=Math.max(p.y+eye-Math.sin(tilt)*boom,ground(cx,cz)+.36)
  camera.position.set(cx,cy,cz)
  const correction=boom<4.9?Math.atan2(eye-.96,boom)-.15:0
  camera.rotation.set(pitch-correction,yaw,0,'YXZ')
  ambience(p.x,p.z)
}
const count=330,points=new Float32Array(count*3),attrs=new T.BufferAttribute(points,3)
let stars=Array.from({length:count},()=>[rand()*44-22,rand()*9,rand()*44-22])
const geo=new T.BufferGeometry();geo.setAttribute('position',attrs)
const dust=new T.Points(geo,new T.PointsMaterial({map:halo,size:.185,color:0xffda71,depthWrite:false,transparent:true,blending:T.AdditiveBlending}))
dust.frustumCulled=false;scene.add(dust)
function motes(p){
  const wrap=v=>v-44*Math.floor((v+22)/44)
  stars.forEach(([x,y,z],i)=>attrs.setXYZ(i,p.x+wrap(x-p.x+Math.sin(t*.44+i)),(y+t*.17)%9,p.z+wrap(z-p.z+.42*Math.sin(t*.4+y))))
  attrs.needsUpdate=true
}
function frame(ms){
  const seconds=(ms-last)*.001;last=ms
  const dt=T.MathUtils.clamp(seconds,.001,.065)
  if(!dialog.open){
    t+=dt
    update(dt);motes(hero.position);animateCity(t)
    render(t,hero,scale)
    if(t>.5&&seconds>0&&$('quality').value==='auto'){
      elapsed+=seconds;frames++
      if(frames>=42){
        const fps=frames/elapsed
        let next=T.MathUtils.clamp(scale+(fps<37?-.13:fps>56?.06:0),.65,Math.max(.65,maxResolution()))
        if(Math.abs(next-scale)>.02){scale=next;fit()}
        frames=elapsed=0
      }
    }
  }
  requestAnimationFrame(frame)
}
try{
  await resources();city();hero=await character()
  camera.layers.enable(1)
  interfaceSetup();fit(true);moveTo(places[0])
  frame(performance.now())
  $('loading').style.opacity=0
  setTimeout(()=>$('loading').remove(),600)
}catch(e){
  console.error(e);$('loading').querySelector('p').textContent='読み込めませんでした。WebGL 2 と通信環境をご確認ください。'
}
