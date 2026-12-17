import * as T from 'three'
import {V,pi,scene,camera,renderer,resources,render,resize,rand,halo} from './render.js'
import {city,animateCity,ground,open,walls,walkHeight,canWalk,support,ceiling} from './city.js'
import {character,animateHero,replaceHero} from './hero.js'
import {ambience,sound,actionSound} from './audio.js'
import {effects} from './effects.js'
import {Player,Trial,stages,formatTime} from './action.js'
const $=id=>document.getElementById(id),dialog=document.querySelector('dialog')
const hud=$('hud'),pad=$('pad'),keys=new Set()
const places=[
  ['時計塔広場',1,44,0,.184],['星鐘の塔',2,-48,-.115,.445],
  ['大聖堂',-24,21,.045,.39],['運河橋',13,18,-.12,.14],
  ['東水門',41,-19,-.05,.24],['西の丘',-62,13,-pi/2,.05],
  ['王城遠望台',58,-83,-.19,.39]
]
const player=new Player(),world={canWalk,walkHeight,support,ceiling}
let best=0
try{best=Number(localStorage.getItem('luminaria:bell:v1'))||0}catch{}
const trial=new Trial(best)
let hero,yaw,pitch,running=false,stick=null,drag=null,jx=0,jy=0,step=0
let fx,free=false,fadeAt=0,resultsAt=0,autoView=true,jumpFollow=0,shake=0
let last=0,t=0,scale=1,elapsed=0,frames=0,resizePending=true
const maxResolution=()=>Math.min(devicePixelRatio,1.8,Math.sqrt(2400000/(innerWidth*innerHeight)))
function requestResize(){resizePending=true}

// Changing canvas dimensions clears WebGL. Only resize inside a frame
// that will immediately draw the scene, never while a dialog is open.
function adjustResolution(seconds){
  const mode=$('quality').value
  if(resizePending){
    resizePending=false
    frames=elapsed=0
    scale=mode==='low'?.74:mode==='high'?maxResolution():Math.min(1.36,maxResolution())
    resize(scale)
    return
  }
  if(t<=.5||seconds<=0||mode!=='auto')return
  elapsed+=seconds
  if(++frames<42)return
  const fps=frames/elapsed
  frames=elapsed=0
  const next=T.MathUtils.clamp(scale+(fps<37?-.13:fps>56?.06:0),.65,Math.max(.65,maxResolution()))
  if(Math.abs(next-scale)>.02){
    scale=next
    resize(scale)
  }
}
function resetInput(){
  keys.clear();stick=drag=null;jx=jy=0
  player.stopInput()
  for(const b of document.querySelectorAll('.pressed'))b.classList.remove('pressed')
  pad.firstElementChild.style.transform=''
}
function moveTo(place){
  const [,x,z,a,b]=place
  hero.position.set(x,ground(x,z),z)
  yaw=a;pitch=b;hero.rotation.y=a
  player.reset(x,z,hero.position.y,a)
  trial.reset();resultsAt=fadeAt=jumpFollow=shake=0;autoView=true
  resetInput()
  dialog.close()
}
function title(x,z){
  let i=x<-45?5:x>37&&z<-58?6:x>21?4:x>7?3:x<-14&&z<25?2:z<-37?1:0
  if($('district').textContent!==places[i][0])$('district').textContent=places[i][0]
}
function panel(map){
  resetInput()
  $('challenge').hidden=true;$('atlas').hidden=!map;$('options').hidden=map
  $('here').nextElementSibling?.remove()
  if(map&&!free&&trial.target){
    const {x,z}=trial.target
    $('streets').insertAdjacentHTML('beforeend','<path transform="translate('+x+' '+z+')" fill="#ffcd72" d="M0 -6L4 0L0 6L-4 0Z"/>')
  }
  if(map)$('here').setAttribute('transform','translate('+hero.position.x+' '+hero.position.z+') rotate('+(-yaw*180/pi)+')')
  if(!dialog.open)dialog.showModal()
}
function guide(){
  resetInput();resultsAt=0
  $('challenge').hidden=false;$('atlas').hidden=$('options').hidden=true
  $('challengeTitle').textContent=trial.complete?'星鐘の試練 達成':'星鐘の試練'
  $('times').textContent=(trial.active||trial.complete?'記録 '+formatTime(trial.time)+(trial.record?'　新記録':'')+'\n':'')+
    (trial.best?'自己ベスト '+formatTime(trial.best):'')
  $('restart').textContent=trial.active||trial.complete?'広場から再挑戦':'広場で試練を始める'
  $('free').textContent=free?'試練を表示':'自由探索に切替'
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function actionInput(){
  $('quest').onclick=$('guide').onclick=guide
  $('restart').onclick=()=>{free=false;moveTo(places[0])}
  $('free').onclick=()=>{free=!free;trial.reset();dialog.close()}
  for(const name of ['attack','jump','dash']){
    const b=$(name)
    b.onpointerdown=e=>{
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      b.classList.add('pressed')
      player.press(name)
      if(name==='attack')player.held=true
    }
    b.onlostpointercapture=()=>{
      b.classList.remove('pressed')
      if(name==='attack')player.held=false
    }
    b.oncontextmenu=e=>e.preventDefault()
    b.onclick=e=>{if(e.detail===0)player.press(name)}
  }
}
function interfaceSetup(){
  actionInput()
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
  $('quality').onchange=requestResize
  $('run').onclick=()=>{
    running=!running;$('run').classList.toggle('active',running)
    $('run').setAttribute('aria-pressed',running)
    $('run').querySelector('span').textContent=running?'歩く':'走る'
  }
  window.addEventListener('blur',resetInput)
  document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(trial.active&&!dialog.open)guide()}})
  window.addEventListener('resize',requestResize)
  window.addEventListener('keydown',e=>{
    if(e.repeat){if(e.code==='Space'&&!dialog.open)e.preventDefault();return}
    if(dialog.open){if(e.code==='KeyM')dialog.close();return}
    const action=({Space:'jump',KeyJ:'attack',KeyK:'dash'})[e.code]
    if(action){
      e.preventDefault();player.press(action)
      if(action==='attack')player.held=true
      return
    }
    if(e.code==='KeyT')guide()
    else if(e.code==='KeyM')panel(true)
    else if(e.code==='Escape'){e.preventDefault();if(hud.hidden)$('restore').click();else panel(false)}
    else keys.add(e.code)
  })
  window.addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='KeyJ')player.held=false})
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
    if(e.pointerType==='mouse'&&e.button===2){player.press('dash');return}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)
    if(e.pointerType==='mouse'&&e.button===0)drag.start=t
  }
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    if(Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y)>0){
      drag.moved=true;autoView=false
    }
    const rate=$('sensitivity').value*3.2/Math.max(550,innerWidth)
    yaw-=(e.clientX-drag.x)*rate
    pitch=T.MathUtils.clamp(pitch+(e.clientY-drag.y)*rate,-.85,1.08)
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onpointerup=e=>{
    if(drag?.id===e.pointerId&&!drag.moved&&!drag.held&&e.pointerType==='mouse'&&e.button===0)player.press('attack')
  }
  canvas.onlostpointercapture=()=>{if(drag?.held)player.held=false;drag=null}
  canvas.onwheel=e=>$('distance').value=Number($('distance').value)+e.deltaY*.005
  canvas.oncontextmenu=e=>e.preventDefault()
}
const key=(a,b)=>Number(keys.has(a)||keys.has(b))
function onAction(kind,x,z){
  actionSound(kind,player.combo)
  fx.trigger(kind,x??player.x,x==null?player.floor+player.height:ground(x,z),z??player.z)
  if(kind==='impact'||kind==='clear'||kind==='finish'||kind==='hit')shake=kind==='impact'?.085:.044
  if(kind==='finish'){
    if(trial.record)try{localStorage.setItem('luminaria:bell:v1',String(trial.best))}catch{}
    resultsAt=t+1.6
  }
  if(kind==='clear'||kind==='finish'){
    const msg=trial.complete?'星鐘の試練 達成':trial.index===1?'計測開始':'✧  '+trial.index+' / '+stages.length+'  ✧'
    $('feedback').textContent=msg;fadeAt=t+1.15
  }
}
function label(node,text){
  if(node.textContent!==text)node.textContent=text
}
function updateHUD(){
  const target=trial.target
  label($('progress'),free?'':trial.index+' / '+stages.length)
  label($('quest').querySelector('b'),free?'自由探索':'星鐘の試練')
  label($('clock'),trial.active||trial.complete?formatTime(trial.time):'')
  label($('hint'),free?'操作方法・試練':trial.complete?'達成　記録を見る':target.hint+(trial.hits?' '+trial.hits+'/3':''))
  $('pointer').parentElement.hidden=free||!target
  if(target&&!free){
    const dx=target.x-player.x,dz=target.z-player.z
    label($('meters'),Math.ceil(Math.hypot(dx,dz))+' m')
    $('pointer').style.transform='rotate('+(Math.atan2(dx,-dz)+yaw)+'rad)'
  }
  $('feedback').classList.toggle('show',fadeAt>t)
  $('combo').hidden=!player.combo
  label($('combo'),player.combo+' CHAIN')
  $('dash').classList.toggle('cool',player.cooldown>0||player.airDash)
  $('dash').style.setProperty('--ready',player.airDash?'0%':(100-player.cooldown/.0068)+'%')
  label($('attack').querySelector('span'),player.jumps?'急降下':'斬撃')
  label($('jump').querySelector('span'),player.jumps===1?'二段':'跳躍')
  if(resultsAt&&resultsAt<t)guide()
}
function update(dt){
  const p=hero.position
  const dx=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+jx
  const dz=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')+jy
  const length=Math.hypot(dx,dz),fast=running||key('ShiftLeft','ShiftRight')
  const move=length>.075?Math.min(1,length):0
  if(drag?.start!=null&&!drag.moved&&!drag.held&&t-drag.start>.16){drag.held=true;player.held=true}
  player.advance(dt,{move,angle:yaw-Math.atan2(dx,dz),run:fast},world,free?null:trial,onAction)
  p.set(player.x,player.floor+player.height,player.z)
  step+=player.travel*(fast?2.35:3.07)
  const delta=player.heading-player.facing
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
  hero.rotation.y=player.facing
  animateHero(t,dt,player.travel/dt,step,T.MathUtils.clamp(turn,-1,1),player)
  updateHUD()
  if(autoView&&(move||player.combo||player.dashing||player.jumps))pitch=T.MathUtils.damp(pitch,-.046,4,dt)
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
  jumpFollow=T.MathUtils.damp(jumpFollow,Math.min(1.45,player.height*.59),11,dt)
  shake*=Math.exp(-dt*17)
  const cy=Math.max(player.floor+jumpFollow+eye-Math.sin(tilt)*boom,ground(cx,cz)+.36)+shake*Math.sin(t*107)
  camera.position.set(cx,cy,cz)
  const correction=boom<4.9?Math.atan2(eye-.96,boom)-.15:0
  camera.rotation.set(pitch-correction,yaw,0,'YXZ')
  fx.update(t,dt,player,trial,!free)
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
    // Count slow frames in the trial even when physics has to cap the step.
    if(trial.active&&seconds>dt)trial.time+=seconds-dt
    t+=dt
    adjustResolution(seconds)
    update(dt);motes(hero.position);animateCity(t)
    render(t,hero,scale)
  }
  requestAnimationFrame(frame)
}
try{
  await resources();city();hero=await character();fx=effects(hero)
  camera.layers.enable(1)
  interfaceSetup();moveTo(places[0])
  frame(performance.now())
  $('loading').style.opacity=0
  setTimeout(()=>$('loading').remove(),600)
}catch(e){
  console.error(e);window.showGameError('読み込めませんでした。WebGL 2 と通信環境をご確認ください。')
}
