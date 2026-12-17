import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {DRACOLoader,DRACO_GLTF_CONFIG} from 'three/addons/loaders/DRACOLoader.js'
import {V,pi,scene,simple,halo} from './render.js'
import {vesperRig} from './vesper.js'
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
  const rig=gltf.animations.length?null:vesperRig(mesh)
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
      m.emissive.setScalar(({Gunmetal:.23,Crystal:.44,Satin:.17})[m.name] ?? .17)
      m.side=T.DoubleSide
      if(m.name==='Gunmetal')m.onBeforeCompile=shader=>{
        // Soft reflections from the sky. Keep the silver trim in the palette.
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 viewDir = normalize(vViewPosition);
          vec3 env = reflect(-viewDir,normal);
          float top = pow(max(0.,dot(env,normalize(vec3(-.66,.85,.04)))),5.);
          float strip = pow(max(0.,dot(env,normalize(vec3(.92,.36,-.06)))),10.);
          float fill = smoothstep(-.12,.86,env.y);
          float darkMetal = 1.-smoothstep(.07,.24,diffuseColor.r);
          float metalLight = .054 * top + .046 * strip + .009 * fill;
          outgoingLight += vec3(.96,.96,1.04) * metalLight * (1.65-.65*darkMetal);
          #include <opaque_fragment>`)
      }
    }
    if(rig||!o.isBone)return
    const n=o.name.toLowerCase(),side=/left|[._-]l$/.test(n)?1:-1
    if(/hair|ribbon|skirt|cape|cloth/.test(n))flow.push([o,side,1])
    if(/upperleg|thigh|upleg|upperarm|leftarm|rightarm/.test(n))pose.push([o,side*(n.includes('arm')?-1:1),0])
    if(/lowerleg|calf|shin/.test(n))pose.push([o,side,1])
  })
  console.info('Character loaded',rig?'Vesper procedural rig':gltf.animations.map(a=>a.name))
}
export async function replaceHero(bytes){
  await loadFile(bytes)
  model.traverse(o=>o.layers.enable(1))
}
export async function character(){
  const r=await fetch(window.luminariaAssets?.model || './Vesper_Slim.glb')
  if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('Vesper model not found')
  await replaceHero(await r.arrayBuffer())
  return model
}
export function animateHero(t,dt,speed,phase,turn=0,act){
  if(act){
    const above=act.jumps?act.height:0
    shadow.position.y=.024-above
    shadow.material.opacity=1/(1+.7*above)
    shadow.scale.setScalar(1+.18*above)
  }
  if(animateRig)return animateRig(t,dt,speed,turn,act)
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
