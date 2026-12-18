import * as T from 'three'
import {V,pi,scene,camera,renderer,resources,render,resize,rand,halo} from './render.js'
import {city,animateCity,ground,open,walls,walkHeight,canWalk,support,ceiling,guardPath} from './city.js'
import {character,animateHero,replaceHero} from './hero.js'
import {ambience,sound,actionSound,prepareSounds} from './audio.js'
import {Journal,fragments} from './stars.js'
import {Combat,slowDuration} from './combat.js'
import {enemies} from './ashguard.js'
import {effects} from './effects.js'
import {Player} from './action.js'
const $=id=>document.getElementById(id),dialog=document.querySelector('dialog')
const hud=$('hud'),pad=$('pad'),keys=new Set()
const places=[
  ['時計塔広場',1,44,0,.184],['星鐘の塔',2,-48,-.115,.445],
  ['大聖堂',-24,21,.045,.39],['運河橋',13,18,-.12,.14],
  ['東水門',41,-19,-.05,.24],['西の丘',-62,13,-pi/2,.05],
  ['王城遠望台',58,-83,-.19,.39]
]
const journal=new Journal()
const player=new Player(),world={canWalk,walkHeight,support,ceiling}
const combat=world.combat=new Combat({journal,ground,passable:guardPath,onCombat})
let drawEnemies,damageUntil=0
let hero,yaw,pitch,running=false,stick=null,drag=null,jx=0,jy=0,step=0
let rewardUntil=0,hitPause=0,boomLength=0
let fx,autoView=true,jumpFollow=0,shake=0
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
  combat.reset();damageUntil=rewardUntil=hitPause=0
  $('defeat').hidden=true;$('close').hidden=false
  jumpFollow=shake=boomLength=0;autoView=true
  resetInput()
  dialog.close()
}
function title(x,z){
  let i=x<-45?5:x>37&&z<-58?6:x>21?4:x>7?3:x<-14&&z<25?2:z<-37?1:0
  if($('district').textContent!==places[i][0])$('district').textContent=places[i][0]
}
function panel(map){
  resetInput()
  $('controls').hidden=true;$('atlas').hidden=!map;$('options').hidden=map
  if(map){
    chartProgress()
    $('here').setAttribute('transform','translate('+hero.position.x+' '+hero.position.z+') rotate('+(-yaw*180/pi)+')')
  }
  dialog.scrollTop=0
  if(!dialog.open)dialog.showModal()
}
function guide(){
  resetInput()
  $('controls').hidden=false;$('atlas').hidden=$('options').hidden=true
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function defeated(){
  resetInput()
  $('options').hidden=$('atlas').hidden=$('controls').hidden=$('close').hidden=true
  $('defeat').hidden=false
  $('defeatedCount').textContent='倒した敵　'+combat.kills+' 体'
  dialog.showModal()
}
function actionInput(){
  dialog.oncancel=e=>{if(combat.hp<=0)e.preventDefault()}
  $('revive').onclick=()=>moveTo(places[0])
  $('guide').onclick=guide
  $('back').onclick=()=>panel(false)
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
    '<circle cx="-4" cy="19" r="5" fill="#6299b3"/><g id="here"><circle r="5" fill="#dc8850" stroke="#ffdc9e" stroke-width=".6"/><path d="M0 -5L3 3L0 2L-3 3Z" fill="#ffffff" stroke="none"/></g>'
  places.forEach((place,i)=>{
    let button=document.createElement('button')
    button.textContent=place[0]
    let [x,z]=[[-23,35],[-6,-83],[-30,-17],[17,-1],[51,-24],[-69,14],[56,-79]][i]
    button.style.cssText='left:'+(x+102)/196*100+'%;top:'+(z+117)/188*100+'%'
    button.onclick=()=>moveTo(place);$('chart').append(button)
  })
  $('stars').onclick=$('map').onclick=()=>panel(true);$('settings').onclick=()=>panel(false)
  $('close').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog&&combat.hp>0)dialog.close()}
  $('home').onclick=()=>{ $('distance').value=5.25;$('distance').onchange();moveTo(places[0]) }
  $('audio').onclick=()=>{
    let enabled=$('audio').classList.toggle('active')
    $('audio').ariaLabel=enabled?'音をオフ':'音をオン';sound(enabled)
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
  for(const id of ['quality','distance','sensitivity','vibration']){
    const node=$(id),key=id==='vibration'?'checked':'value'
    const saved=journal.settings[id]
    if(typeof saved===typeof node[key]&&(id!=='quality'||['auto','high','low'].includes(saved)))node[key]=saved
    node.onchange=()=>{
      journal.settings[id]=node[key]
      journal.save()
      if(id==='quality')requestResize()
    }
  }
  $('run').onclick=()=>{
    running=!running;$('run').classList.toggle('active',running)
    $('run').setAttribute('aria-pressed',running)
    $('run').querySelector('span').textContent=running?'歩く':'走る'
  }
  window.addEventListener('blur',resetInput)
  document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(!dialog.open)panel(false)}})
  window.addEventListener('resize',requestResize)
  window.addEventListener('keydown',e=>{
    if(e.repeat){if(e.code==='Space'&&!dialog.open)e.preventDefault();return}
    if(dialog.open){if(e.code==='KeyM'&&combat.hp>0)dialog.close();return}
    const action=({Space:'jump',KeyJ:'attack',KeyK:'dash'})[e.code]
    if(action){
      e.preventDefault();player.press(action)
      if(action==='attack')player.held=true
      return
    }
    if(e.code==='KeyH')guide()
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
function onCombat(kind,g){
  const distance=Math.hypot(g.x-player.x,g.z-player.z)
  actionSound(kind,player.combo,kind==='swipe'?.58:Math.min(1,4/Math.max(1,distance)))
  if(kind==='perfect'){
    journal.parries++;journal.save()
    fx.trigger(kind,player.x,player.floor,player.z)
  }else if(kind==='counter'){
    fx.trigger(kind,g.x,g.floor+(g.hound?.88:1.23),g.z)
  }else if(kind==='wound'||kind==='kill'){
    if(kind==='kill'){
      journal.kills++;journal.save()
      hitPause=.055
    }
    // Contact is on the near side of the armour, clear of the skinned mesh.
    const offset=Math.min(.5,.28/Math.max(distance,.01))
    fx.trigger(kind,g.x+(player.x-g.x)*offset,g.floor+(player.impact?.56:g.hound?.88:1.23),g.z+(player.z-g.z)*offset)
    shake=player.combo===3?.066:.035
  }else if(kind==='hurt'){
    damageUntil=t+.42;shake=.063
    fx.trigger('hurt',player.x,player.floor+1,player.z)
  }
}
function onAction(kind,strength){
  actionSound(kind,player.combo,strength)
  fx.trigger(kind,player.x,player.floor+player.height,player.z)
  if(kind==='impact')shake=.085
}
function label(node,text){
  if(node.textContent!==text)node.textContent=text
}
function chartProgress(){
  const count=journal.found.size
  label($('gems'),count+' / '+fragments.length)
  label($('goal'),journal.complete?'星鐘の剣  ·  急降下攻撃を強化':'青い菱形を集めると最大体力が５ずつ上昇。全７個で星鐘の剣を解放。')
  label($('totals'),'討伐  '+journal.kills+' 体　 ·　 見切り  '+journal.parries+' 回')
  label($('saveNote'),journal.unsaved?'このブラウザでは記録を保存できません。':'欠片と戦績はこのブラウザに自動保存されます。')
  $('stones')?.remove()
  const marks=fragments.map(f=>{
    const found=journal.found.has(f.id)
    return '<g transform="translate('+f.x+' '+f.z+')"><circle r="5.3" fill="#081928" stroke="none"/><path d="M0 -4L3 0L0 4L-3 0Z" fill="'+(found?'#665135':'#7cecff')+'" stroke="#ffe5aa" stroke-width=".7"/></g>'
  }).join('')
  $('here').insertAdjacentHTML('beforebegin','<g id="stones">'+marks+'</g>')
}
// Clockwise angle on the display, relative to camera forward (-Z at yaw zero).
function bearing(point){
  return Math.atan2(point.x-player.x,player.z-point.z)+yaw
}
function explore(){
  let f=journal.nearest(player)
  if(combat.hp&&journal.collect(player,f,ground)){
    combat.maxHP=journal.maxHP
    combat.hp=Math.min(combat.maxHP,combat.hp+5)
    const kind=journal.complete?'crown':'fragment'
    fx.trigger(kind,f.x,ground(f.x,f.z),f.z)
    actionSound(kind)
    rewardUntil=t+(journal.complete?5:2.65)
    label($('gift'),journal.complete?'VII  ·  LUMINARIA':'星鐘の欠片　'+journal.found.size+' / 7')
    label($('prize'),journal.complete?'星鐘の剣を解放':f.name)
    label($('power'),journal.complete?'最大体力 ＋５　急降下攻撃を強化':'最大体力 ＋５')
    f=journal.nearest(player)
  }
  label($('tally'),journal.found.size+' / 7')
  $('bearing').toggleAttribute('hidden',!f)
  if(f){
    $('bearing').style.transform='rotate('+bearing(f)+'rad)'
    label($('meters'),Math.ceil(Math.hypot(f.x-player.x,f.z-player.z))+' m')
  }else label($('meters'),'星鐘の剣')
}
function updateHUD(){
  const life=Math.ceil(combat.hp)
  const threat=!combat.focus&&!player.cooldown&&!player.airDash&&!player.plunge&&combat.threat(player)
  $('dash').classList.toggle('perfect',!!threat)
  $('evadeKey').classList.toggle('lit',!!threat)
  $('strikeKey').classList.toggle('lit',combat.counter)
  $('attack').classList.toggle('charged',combat.counter)
  $('veil').hidden=$('focus').hidden=!combat.focus
  if(combat.focus){
    label($('timing'),combat.counter?'見切り  ·  反撃２倍':'時の余韻')
    $('focus').style.setProperty('--remaining',combat.focus/slowDuration*100+'%')
  }
  let warning=false
  for(const g of combat.guards){
    if(!g.alert||g.evaded||(g.state!=='windup'&&g.state!=='leap'))continue
    const angle=bearing(g)
    if(Math.cos(angle)>.6)continue
    warning=true
    $('incoming').style.transform='rotate('+angle+'rad)'
    break
  }
  $('incoming').hidden=!warning
  $('reward').hidden=rewardUntil<=t
  $('health').style.setProperty('--life',life/combat.maxHP*100+'%')
  label($('life'),life+' / '+combat.maxHP)
  const danger=combat.guards.some(g=>g.alert)
  $('health').classList.toggle('danger',danger)
  $('hurt').classList.toggle('show',damageUntil>t)
  if(!life){defeated();return}
  $('combo').hidden=!player.combo
  label($('combo'),player.combo+' CHAIN')
  $('dash').classList.toggle('cool',player.cooldown>0||player.airDash)
  $('dash').style.setProperty('--ready',player.airDash?'0%':(100-player.cooldown/.0068)+'%')
  label($('attack').querySelector('span'),player.jumps?'急降下':'斬撃')
  label($('jump').querySelector('span'),player.jumps===1?'二段':'跳躍')
}
function update(dt){
  const p=hero.position
  const dx=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+jx
  const dz=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')+jy
  const length=Math.hypot(dx,dz),fast=running||key('ShiftLeft','ShiftRight')
  const move=length>.075?Math.min(1,length):0
  if(drag?.start!=null&&!drag.moved&&!drag.held&&t-drag.start>.16){drag.held=true;player.held=true}
  player.advance(dt,{move,angle:yaw-Math.atan2(dx,dz),run:fast},world,onAction)
  p.set(player.x,player.floor+player.height,player.z)
  step+=player.travel*(fast?2.35:3.07)
  const delta=player.heading-player.facing
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
  hero.rotation.y=player.facing
  animateHero(t,dt,player.travel/dt,step,T.MathUtils.clamp(turn,-1,1),player)
  explore()
  updateHUD()
  // A low enemy directly ahead can disappear behind Vesper's shoulders.
  // Only raise the automatic view. Touch-dragged cameras remain under player control.
  if(autoView){
    // Keep the attacker in frame after a sidestep, without steering a moving player.
    if(combat.counter&&!move&&!drag){
      const target=combat.target(player)
      if(target){
        const a=bearing(target)
        const delta=Math.atan2(Math.sin(a),Math.cos(a))
        yaw-=T.MathUtils.clamp(delta*(1-Math.exp(-9*dt)),-4*dt,4*dt)
      }
    }
    const ambush=combat.guards.some(g=>{
      if(!g.hound||(!g.alert&&g.state!=='rise'))return false
      const x=p.x-g.x,z=p.z-g.z,d=Math.hypot(x,z)
      return d<6&&x*Math.sin(yaw)+z*Math.cos(yaw)>.87*d
    })
    if(ambush||move||player.combo||player.dashing||player.jumps)
      pitch=T.MathUtils.damp(pitch,ambush?-.39:-.046,4,dt)
  }
  title(p.x,p.z)
  $('rose').setAttribute('transform','rotate('+yaw*180/pi+')')
  // Follow the character and shorten the camera boom at walls.
  let boom=+$('distance').value
  const ax=Math.sin(yaw),az=Math.cos(yaw),tilt=Math.min(.244,pitch-.18)
  jumpFollow=T.MathUtils.damp(jumpFollow,Math.min(1.45,player.height*.59),11,dt)
  const base=player.floor+jumpFollow+1.38,rise=.4/5.25-Math.sin(tilt)
  const sx=ax*Math.cos(tilt),sz=az*Math.cos(tilt)
  for(let d=.24;d<boom+.16;d+=.16){
    if(!open(p.x+d*sx,p.z+d*sz,.24,true,base+d*rise)){boom=Math.max(.19,d-.28);break}
  }
  // Shorten immediately at an obstacle, ease back out after clearing it.
  boomLength=boomLength&&boom>boomLength?T.MathUtils.damp(boomLength,boom,6,dt):boom
  boom=boomLength
  const eye=1.38+.4*(boom/5.25)
  const cx=p.x+sx*boom,cz=p.z+sz*boom
  shake*=Math.exp(-dt*17)
  const cy=Math.max(base+rise*boom,ground(cx,cz)+.36)+($('vibration').checked?shake*Math.sin(t*107):0)
  camera.position.set(cx,cy,cz)
  const correction=boom<4.9?Math.atan2(eye-.96,boom)-.15:0
  camera.rotation.set(pitch-correction,yaw,0,'YXZ')
  drawEnemies(combat.guards,player,t,!hud.hidden)
  fx.update(t,dt,player)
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
  const frameTime=T.MathUtils.clamp(seconds,.001,.065)
  const dt=frameTime-Math.min(frameTime,hitPause)*.82
  if(!dialog.open){
    hitPause=Math.max(0,hitPause-frameTime)
    t+=dt
    adjustResolution(seconds)
    update(dt);motes(hero.position);animateCity(t)
    render(t,hero,scale)
  }
  requestAnimationFrame(frame)
}
try{
  prepareSounds()
  await resources();city()
  ;[hero,drawEnemies]=await Promise.all([character(),enemies()])
  fx=effects(hero,journal,ground,combat)
  camera.layers.enable(1)
  interfaceSetup();moveTo(places[0])
  frame(performance.now())
  $('loading').style.opacity=0
  setTimeout(()=>$('loading').remove(),600)
}catch(e){
  console.error(e);window.showGameError('読み込めませんでした。WebGL 2 と通信環境をご確認ください。')
}
