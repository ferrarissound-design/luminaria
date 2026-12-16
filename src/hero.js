import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {DRACOLoader,DRACO_GLTF_CONFIG} from 'three/addons/loaders/DRACOLoader.js'
import {V,pi,tau,scene,physical,simple,halo} from './render.js'
import {aureliaRig} from './aurelia.js'
const group=(parent,x=0,y=0,z=0)=>{
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
}
const model=group(scene), body=group(model)
const shadow=new T.Mesh(new T.PlaneGeometry(1.65,1.23),simple(0x09051a,{map:halo,transparent:true,depthWrite:false,opacity:1}))
shadow.rotation.x=-pi/2;shadow.position.y=.024;model.add(shadow)
const soft=new T.HemisphereLight(0xfffffa,0xffe8cd,1.1)
soft.layers.set(1);scene.add(soft);model.layers.enable(1)
const pose=[],flow=[]
let mixer,idle,walk,running,current,animateRig
const pick=(clips,re)=>clips.find(c=>re.test(c.name))
async function loadFile(buf){
  const draco=new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)
  // Local imports must be self-contained. Do not fetch external assets.
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(/^(data|blob):/.test(url))return url
    throw Error('External model resource')
  })
  let gltf
  try{gltf=await new GLTFLoader(manager).setDRACOLoader(draco).parseAsync(buf,'./')}
  finally{draco.dispose()}
  let mesh=gltf.scene
  const rig=gltf.animations.length?null:aureliaRig(mesh)
  const range=new T.Box3().setFromObject(mesh,true)
  const size=range.getSize(new V()),center=range.getCenter(new V()),scale=rig?1:1.77/size.y
  if(!isFinite(scale))throw Error('Empty model')
  mesh.scale.multiplyScalar(scale)
  if(!rig)mesh.position.sub(new V(center.x,range.min.y,center.z).multiplyScalar(scale))
  const materials=new Set()
  body.traverse(o=>{
    o.geometry?.dispose()
    if(o.material)for(const mat of [o.material].flat())materials.add(mat)
  })
  for(const mat of materials){
    for(const value of Object.values(mat))if(value?.isTexture)value.dispose()
    mat.dispose()
  }
  animateRig=rig
  body.position.set(0,0,0);body.rotation.set(0,0,0)
  body.clear();pose.length=flow.length=0;current=null
  let pivot=group(body);pivot.rotation.y=pi;pivot.add(mesh)
  mixer=new T.AnimationMixer(mesh)
  const clip=re=>{let c=pick(gltf.animations,re);return c?mixer.clipAction(c):null}
  idle=clip(/idle|stand|breath/i);walk=clip(/walk|move/i);running=clip(/run|sprint/i)
  mesh.traverse(o=>{
    if(o.isMesh){o.castShadow=true;o.frustumCulled=false}
    if(rig&&o.isMesh){
      const m=o.material
      m.emissiveMap=m.map
      m.emissive.setScalar(m.name==='Gilt'?.62:m.name==='Crystal'?.42:.24)
    }
    if(rig||!o.isBone)return
    const n=o.name.toLowerCase(),side=/left|[._-]l$/.test(n)?1:-1
    if(/hair|ribbon|skirt|cape|cloth/.test(n))flow.push([o,side,1])
    if(/upperleg|thigh|upleg|upperarm|leftarm|rightarm/.test(n))pose.push([o,side*(n.includes('arm')?-1:1),0])
    if(/lowerleg|calf|shin/.test(n))pose.push([o,side,1])
  })
  console.info('Character loaded',rig?'Aurelia procedural rig':gltf.animations.map(a=>a.name))
}
function substitute(){
  const white=physical(0xfffcf6,{roughness:.6,emissive:0x393145}),black=physical(0x161428,{roughness:.45,emissive:0x060617})
  const gold=physical(0xffbd45,{emissive:0x944513,metalness:.26}),skin=physical(0xffd9be,{emissive:0x61332a})
  const gem=simple(0x60e5ff),blonde=[0xffda80,0xffe7a0,0xeec066,0xffdb7e].map(c=>physical(c,{emissive:0x7a5826,roughness:.62}))
  const sphere=new T.SphereGeometry(1,18,14)
  function mesh(p,geo,mat,x=0,y=0,z=0){
    let o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o
  }
  function oval(p,m,x,y,z,w,h,d){
    const o=mesh(p,sphere,m,x,y,z);o.scale.set(w,h,d);return o
  }
  function strand(p,m,pts,width){
    let curve=new T.CatmullRomCurve3(pts.map(q=>new V(...q))),geo=new T.TubeGeometry(curve,14,1,7,false)
    let att=geo.attributes.position,v=new V()
    for(let i=0;i<=14;i++){
      let c=curve.getPointAt(i/14)
      for(let j=0;j<=7;j++){
        let index=i*8+j
        v.fromBufferAttribute(att,index).sub(c).multiplyScalar(typeof width==='function'?width(i/14):width).add(c)
        att.setXYZ(index,v.x,v.y,v.z)
      }
    }
    geo.computeVertexNormals();mesh(p,geo,m)
  }
  const tail=group(body,0,1.02,0)
  flow.push([tail,1,2])
  function fabric(p,m,rows,angle=pi,pleats=.04,start=-angle,end=angle){
    const vertices=[],idx=[],N=52
    for(let i=0;i<rows.length;i++){
      const [y,w,d,fall=0,z=0]=rows[i]
      for(let j=0;j<=N;j++){
        let a=start+(end-start)*j/N,r=1+pleats*Math.cos(12*a)
        vertices.push(w*r*Math.sin(a),y-fall*Math.cos(a)-.006*Math.cos(12*a),z+r*d*Math.cos(a))
        let k=i*(N+1)+j
        if(i*j)idx.push(k-1,k,k-N-1,k-1,k-N-1,k-N-2)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(idx);g.computeVertexNormals()
    m.side=T.DoubleSide
    mesh(p,g,m)
  }
  fabric(body,white,[[1.429,.101,.076],[1.375,.207,.093],[1.25,.168,.133],[1.07,.124,.083],[.95,.161,.106]],pi,.009)
  fabric(body,black,[[1.23,.17,.135],[1.07,.13,.091],[.95,.168,.115]],pi,.01)
  for(let y of [1.228,1.05,1.015])oval(body,gold,0,y,0,y>1.2?.176:.152,.016,y>1.2?.142:.105)
  fabric(tail,black,[[0,.15,.11],[-.11,.212,.18],[-.38,.316,.282,.048],[-.42,.34,.31,.06]],pi,.07)
  fabric(tail,gold,[[-.385,.333,.301,.053],[-.399,.335,.309,.054]],pi,.07)
  fabric(tail,white,[[-.412,.339,.309,.06],[-.46,.36,.33,.06]],pi,.079)
  for(let s of [-1,1]){
    let leg=group(body,.089*s,.891,0),knee=group(leg,0,-.42,0)
    pose.push([leg,s,0],[knee,s,1])
    oval(leg,black,0,-.218,0,.082,.277,.083)
    oval(knee,black,0,-.166,0,.065,.261,.067)
    oval(knee,black,0,-.397,-.039,.069,.068,.131)
    oval(knee,gold,0,-.322,0,.054,.015,.057)
    oval(knee,white,0,-.09,0,.067,.037,.074)
    const arm=group(body,s*.194,1.337,0)
    arm.rotation.z=s*.155;pose.push([arm,-s,0])
    oval(arm,white,0,-.119,0,.081,.177,.084)
    oval(arm,black,0,-.395,0,.053,.194,.054)
    oval(arm,gold,0,-.252,0,.063,.029,.063)
    oval(arm,white,0,-.462,0,.071,.074,.071)
    oval(arm,gold,0,-.49,0,.074,.013,.074)
    oval(arm,black,0,-.586,0,.042,.087,.05)
    const cloth=group(tail)
    cloth.rotation.y=s*.71;cloth.rotation.z=-s*.055
    const rows=[[-.015,.167,.115,0,0],[-.26,.323,.236,0,.073],[-.615,.431,.344,.05,.101],[-.689,.43,.34,.092,.139]]
    fabric(cloth,white,rows,.62)
    fabric(cloth,gold,[[-.64,.44,.357,.061,.123],[-.656,.442,.354,.069,.129]],.62)
    fabric(cloth,black,rows.map(([y,w,d,f,z])=>[y,w+.012,d+.016,f,z]),.098)
    strand(cloth,gold,[[0,0,.137],[0,-.27,.345],[0,-.67,.534],[0,-.764,.511]],.008)
    oval(cloth,gold,0,-.664,.539,.039,.067,.012)
    oval(cloth,gem,0,-.664,.551,.022,.043,.008)
  }
  oval(body,skin,0,1.437,0,.065,.12,.069)
  const head=group(body,0,1.58,0)
  oval(head,skin,0,0,0,.161,.185,.157)
  oval(head,blonde[0],0,.041,.025,.183,.183,.179)
  for(let s of [-1,1]){
    oval(head,white,s*.068,-.024,-.14,.042,.033,.01)
    oval(head,black,s*.065,-.021,-.15,.025,.034,.007)
    oval(head,simple(0x267ed0),s*.065,-.027,-.155,.021,.025,.004)
    oval(head,white,s*.072,-.014,-.16,.007,.008,.004)
    strand(head,black,[[s*.026,-.013,-.149],[s*.07,.01,-.153],[s*.115,.004,-.122]],.006)
    for(let k=0;k<4;k++)strand(head,blonde[k],[[0,.19,0],[s*(.02+k*.022),.127,-.122],[s*(.035+k*.032),.055,-.154+k*.007],[s*(.02+k*.042),.016-k*.014,-.162+k*.013]],u=>.046*Math.sin(pi*u)**.53)
    strand(head,blonde[1],[[s*.119,.12,-.069],[s*.157,.006,-.088],[s*.155,-.185,-.109],[s*.18,-.332,-.137]],u=>.04*Math.sin(pi*u)**.5)
  }
  strand(head,skin,[[-.026,-.099,-.129],[0,-.103,-.13],[.026,-.099,-.129]],.003)
  const hair=group(head,0,.096,0);flow.push([hair,1,3])
  for(let i=-10;i<=10;i++){
    let u=i/10,dx=Math.sin(i*43)*.035,l=.78-.17*u*u+.054*Math.sin(i*4)
    const points=[[u*.061,.082,.013],[u*.166,.006,.165-.069*u*u],[u*.161,-.175,.197-.069*u*u],[u*.187+dx,-.367,.218],[u*.186-dx,-l*.81,.273+dx],[u*.276+dx,-l,.328+dx]]
    strand(hair,blonde[Math.abs(i)%4],points,v=>(.025+.022*(1-v))*Math.sin(pi*v)**.52)
    if(i%2===0)strand(hair,blonde[1],points.map(([x,y,z])=>[x,y,z+.029]),u=>.005*Math.sin(pi*u))
  }
  for(let s of [-1,1]){
    for(let k=0;k<10;k++){
      let a=k*.163
      oval(head,blonde[k%2],s*.183*Math.cos(a),.008-k*.008,.052+.174*Math.sin(a),.032,.024,.032)
    }
    oval(head,black,s*.073,-.074,.249,.094,.048,.032).rotation.z=s*.36
    strand(hair,black,[[0,-.17,.25],[s*.105,-.32,.27],[s*.142,-.545,.34],[s*.21,-.814,.418]],u=>.024*(1-.39*u))
    strand(hair,gold,[[0,-.17,.275],[s*.105,-.32,.294],[s*.142,-.545,.36],[s*.21,-.814,.433]],.005)
  }
  oval(head,gold,0,-.074,.275,.039,.048,.015)
  oval(head,gem,0,-.074,.29,.02,.032,.009)
}
export async function replaceHero(bytes){
  await loadFile(bytes)
  model.traverse(o=>o.layers.enable(1))
}
export async function character(){
  try{
    let r=await fetch(window.luminariaAssets?.model || './Aurelia.glb')
    if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('GLB not present')
    await loadFile(await r.arrayBuffer())
  }catch(err){
    console.info('Using original stand-in',err.message);substitute()
  }
  model.traverse(o=>o.layers.enable(1))
  return model
}
export function animateHero(t,dt,speed,phase,turn=0){
  if(animateRig)return animateRig(t,dt,speed,turn)
  const action=speed>4?running||walk:speed>.1?walk||running:idle
  if(current!==action){
    current?.fadeOut(.2);action?.reset().fadeIn(.2).play();current=action
  }
  mixer?.update(dt)
  const s=Math.min(1,speed*.35)
  body.position.y=.006*Math.sin(t*2.1)+s*.038*Math.sin(phase)**2
  body.rotation.z=.019*s*Math.sin(phase)
  for(const [o,k,f] of flow.concat(action?[]:pose)){
    if(!o.userData.rest)o.userData.rest=o.rotation.clone()
    let r=o.userData.rest
    if(f>1||flow.some(a=>a[0]===o)){
      o.rotation.z=r.z+k*(.022*Math.sin(t*2.62+f)+.045*s*Math.cos(phase))
      o.rotation.x=r.x+(.018*Math.sin(t*2+f)-s*.074)*f*.5
    }else o.rotation.x=r.x+s*(f?-.61*Math.max(0,k*Math.cos(phase)):.45*k*Math.sin(phase))
  }
}
