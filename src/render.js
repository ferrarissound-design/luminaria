import * as T from 'three'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import * as craft from './craft.js'
import {illuminate,stonework} from './lighting.js'
import * as art from './art.js'
export const V=T.Vector3, pi=Math.PI, tau=pi*2
let seed=750
export const rand=()=> (seed=seed*16807%2147483647)/2147483647
export const scene=new T.Scene(), camera=new T.PerspectiveCamera(60,1,.055,480)
export const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',canvas:document.querySelector('#world')})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
scene.background=new T.Color(0xf4af91)
scene.fog=new T.FogExp2(0x827e9d,.0045)
const hemi=new T.HemisphereLight(0xabc9ff,0x8c7794,1.04)
const sun=new T.DirectionalLight(0xffc485,1.68)
sun.castShadow=true
sun.shadow.mapSize.set(1536,1536)
Object.assign(sun.shadow.camera,{left:-23,right:23,bottom:-23,top:23,near:.1,far:160})
sun.shadow.bias=-.0003;sun.shadow.normalBias=.028;sun.shadow.radius=2
scene.add(hemi,sun,sun.target)
const mirror=new T.WebGLRenderTarget(640,360,{type:T.UnsignedByteType})
const reflected=camera.clone(), mirrorVP={value:new T.Matrix4()},timer={value:0}
export const mats={},surfaces=[],lights=[]
const loader=new T.TextureLoader(), ktx=new KTX2Loader().detectSupport(renderer)
async function load(name,color=true){
  let compressed=/^(pave|stone|roof)N?$/.test(name)
  let t
  if(compressed&&!window.luminariaAssets){
    try { t=await ktx.loadAsync('./art/'+name+'.ktx2') }
    catch { console.warn('Using WebP texture:',name) }
  }
  if(!t)t=await loader.loadAsync(window.luminariaAssets?.[name] || (compressed?'./compat/':'./art/')+name+'.webp')
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
  t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace
  return t
}
export const simple=(color,options={})=>new T.MeshBasicMaterial({color,...options})
export const physical=(color,options={})=>new T.MeshStandardMaterial({color,...options})
export const halo=art.glow()
export async function resources(){
  const sky=await load('dusk')
  sky.wrapT=T.ClampToEdgeWrapping
  const dome=new T.Mesh(new T.SphereGeometry(400,72,36),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{sky:{value:sky}},
    vertexShader:`varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D sky; varying vec3 p;
    void main(){vec3 n=normalize(p);vec2 uv=vec2(.575+atan(n.x,-n.z)/6.283, max(.003,asin(n.y)*.83));
    // Blend the last band into the zenith. Looking up a tower must not repeat the horizon.
    vec3 skyColor=texture2D(sky,uv).rgb;
    gl_FragColor=vec4(mix(skyColor,vec3(.003,.007,.024),smoothstep(.93,1.12,uv.y)),1.);
    #include <colorspace_fragment>
    }`}))
  dome.renderOrder=-20;scene.add(dome)
  dome.onBeforeRender=(r,s,cam)=>{dome.position.copy(cam.position);dome.updateMatrixWorld()}
  await Promise.all(['stone','roof','stucco','wood','moss','pave'].map(async key=>{
    let [map,normalMap]=await Promise.all([load(key),load(key+'N',false)])
    const m=mats[key]=physical(0xffffff,{map,normalMap,roughness:.87})
    if(key==='pave')return
    const unit={stone:3.6,roof:3.1,stucco:5,wood:3,moss:3}[key]
    m.customProgramCacheKey=()=>key
    m.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        #ifdef USE_INSTANCING
        vec3 spans=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec3 axis=abs(normal);
        vec2 tiling=mix(spans.xy,spans.zy,axis.x);
        tiling=mix(tiling,spans.xz,axis.y);
        vMapUv=uv*max(tiling/float(${unit}),vec2(.09));
        vNormalMapUv=vMapUv;
        #endif`)
      stonework(s,key)
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        diffuseColor.rgb*=vec3(.78,.84,1.);
        `)
    }
  }))
  ktx.dispose()
  for(let [key,map] of Object.entries({window:craft.sash(),books:craft.display(false),apothecary:craft.display(true),ironwork:craft.ironwork(),portal:craft.portal(),glass:craft.tracery(false),rose:craft.tracery(true),dial:art.dial(),flag:art.flag()})){
    mats[key]=simple(0xffffff,{map,alphaTest:.48,side:T.DoubleSide})
  }
  mats.flat=physical(0xffffff,{roughness:.74})
  mats.flat.onBeforeCompile=s=>{
    illuminate(s)
    // Low-contrast weathering on limestone trim, oriented by world position.
    s.uniforms.grain={value:mats.stucco.map}
    s.fragmentShader='uniform sampler2D grain;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 patchUv=architecturalPosition.xz+architecturalPosition.y*vec2(.31,.94);
      float patina=texture2D(grain,patchUv*.43).g;
      diffuseColor.rgb*=.64+.61*patina;
    `)
  }
  mats.lit=simple(0xffffff)
  mats.gold=physical(0xe6ab53,{metalness:.26,roughness:.38,emissive:0x59330b})
  mats.pave.roughnessMap=await load('wet',false)
  mats.pave.roughness=.68
  mats.pave.normalScale.set(.55,.55)
  mats.pave.color.set(0x9892a1)
  mats.water=mats.pave.clone()
  mats.water.color.set(0x224357)
  mats.water.roughness=.25
  for(const water of [true,false]){
    let m=water?mats.water:mats.pave
    m.customProgramCacheKey=()=>water?'canal':'street'
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{reflection:{value:mirror.texture},mirrorVP,timer})
      s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`
        #include <worldpos_vertex>
        wp=(modelMatrix*vec4(transformed,1.)).xyz;
        vMapUv=wp.xz*.38; vNormalMapUv=vMapUv;vRoughnessMapUv=vMapUv;`)
      s.fragmentShader='varying vec3 wp;uniform sampler2D reflection;uniform mat4 mirrorVP;uniform float timer;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec4 screen=mirrorVP*vec4(wp,1.);
        vec2 coord=screen.xy/screen.w*.5+.5;
        vec2 ripple=texture2D(normalMap,vMapUv${water?'*vec2(.3,1.)+timer*.024':''}).rg-.5;
        ${water?`ripple+=texture2D(normalMap,wp.zx*.24-timer*.014).gr-.5;
        ripple.y+=sin(wp.x*3.+wp.z*24.+timer*2.)*.12;`:''}
        coord+=ripple*vec2(.022,.078);
        vec3 bounce=texture2D(reflection,clamp(coord,.002,.998)).rgb;
        float fres=1.-abs(normalize(cameraPosition-wp).y);
        ${water?`outgoingLight=vec3(.011,.055,.082)+bounce*(.34+.56*fres);`:`
          float puddle=smoothstep(.29,.69,texture2D(roughnessMap,wp.xz*.071).r);
          outgoingLight=outgoingLight*.76+bounce*(.04+.40*puddle)*pow(fres,2.)*(1.-smoothstep(30.,75.,length(cameraPosition-wp)));`}
        #include <opaque_fragment>`)
      if(!water)illuminate(s,true)
    }
  }
}
// Snap the local shadow camera in light space to avoid a crawling shadow edge.
const sunOffset=new V(47,47,-39)
const shadowRight=new V(sunOffset.z,0,-sunOffset.x).normalize()
const shadowUp=new V().crossVectors(sunOffset,shadowRight).normalize()
function centerSun(p){
  const center=sun.target.position.copy(p)
  const texel=46/sun.shadow.mapSize.x
  for(const axis of [shadowRight,shadowUp]){
    const projected=center.dot(axis)
    center.addScaledVector(axis,Math.round(projected/texel)*texel-projected)
  }
  sun.position.copy(center).add(sunOffset)
}
let frame=0,lastMirror=new V(900,900,900),last=new V(999,999,999)
export function render(time,hero,quality){
  timer.value=time
  const p=hero.position
  if(last.distanceToSquared(p)>4){
    centerSun(p)
    last.copy(p)
    lights.sort((a,b)=>a.distanceToSquared(p)-b.distanceToSquared(p))
    sources.forEach((l,i)=>l.position.copy(lights[i]))
  }
  for(const light of sources){
    const distance=light.position.distanceTo(p)
    light.intensity=23*(1-T.MathUtils.smoothstep(distance,5,8.5))
  }
  if(frame++%(quality<.8?3:2)===0||lastMirror.distanceToSquared(camera.position)>4){
    lastMirror.copy(camera.position)
    reflected.copy(camera)
    reflected.position.y=-camera.position.y
    reflected.rotation.x=-camera.rotation.x
    reflected.updateMatrixWorld()
    mirrorVP.value.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
    surfaces.forEach(o=>o.visible=false)
    hero.visible=false
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(mirror);renderer.render(scene,reflected);renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate=true
    surfaces.forEach(o=>o.visible=true)
    hero.visible=true
  }
  renderer.setRenderTarget(main)
  renderer.render(scene,camera)
  renderer.setRenderTarget(null)
  renderer.render(post,flatCam)
}
const sources=Array.from({length:3},()=>new T.PointLight(0xffa454,23,8,1.68))
scene.add(...sources)
export function resize(scale){
  camera.aspect=innerWidth/innerHeight
  camera.fov=camera.aspect<1?76:63
  camera.updateProjectionMatrix()
  renderer.setDrawingBufferSize(innerWidth,innerHeight,scale)
  let f=Math.min(.55*scale,800/Math.max(innerWidth,innerHeight))
  main.setSize(Math.floor(innerWidth*scale),Math.floor(innerHeight*scale))
  mirror.setSize(Math.floor(innerWidth*f),Math.floor(innerHeight*f))
  // Rebuild the reflection before sampling the resized target.
  frame=0
}
const main=new T.WebGLRenderTarget(1,1,{samples:2})
const flatCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
const post=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms:{img:{value:main.texture}},
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D img;varying vec2 v;
    void main(){
      vec3 col=texture2D(img,v).rgb;
      vec2 delta=1./vec2(textureSize(img,0));
      vec3 bloom=vec3(0.);
      for(int i=1;i<18;i++){
        float a=float(i)*2.4;
        vec3 tap=texture2D(img,v+vec2(sin(a),cos(a))*delta*float(i)*1.24).rgb;
        bloom+=max(tap-vec3(.56,.44,.38),0.);
      }
      col+=bloom*.036;
      col=pow(col,vec3(1.13,1.085,1.02))*vec3(1.07,1.04,1.05);
      col*=1.-.76*dot(v-.5,v-.5);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(32.32,53.8)))*31764.)-.5)*.016;
    }`
}))
