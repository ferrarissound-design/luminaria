import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {V,pi,tau,rand,scene,mats,simple,glow,halo,lights,surfaces,camera} from './render.js'
import {paint} from './art.js'
const shapes={
  box:new T.BoxGeometry(),plane:new T.PlaneGeometry(),
  round:new T.CylinderGeometry(.5,.5,1,16),cap:new T.CylinderGeometry(.5,.36,1,16),
  spike:new T.ConeGeometry(.5,1,8),pyramid:new T.ConeGeometry(.705,1,4).rotateY(pi/4),
  orb:new T.SphereGeometry(.5,8,5),leaf:new T.IcosahedronGeometry(.5,0),
  jewel:new T.OctahedronGeometry(.5),hoop:new T.TorusGeometry(.495,.013,6,48),
  cloth:new T.PlaneGeometry(1,1,10,16)
}
const batches=new Map(),lods=[],flickers=[],flags=[],waterfalls=[]
const lastView=new V(500,500,500),lastFacing=new V(),facing=new V()
const frustum=new T.Frustum(),projection=new T.Matrix4()
function cluster(mesh,items,shape,m){
  // Keep one draw per material/shape and cull 18 m cells inside the instance buffers.
  const cells=new Map()
  items.forEach(([mat],i)=>{
    const a=mat.elements,x=Math.floor(a[12]/18),z=Math.floor(a[14]/18)
    let w=Math.hypot(a[0],a[1],a[2]),h=Math.hypot(a[4],a[5],a[6]),d=Math.hypot(a[8],a[9],a[10])
    let radius=Math.max(w,h,d)
    let range=radius>3.4?330:radius>1.7?148:radius>.7?82:47
    if(shape==='box'&&Math.min(w,h,d)<.19&&radius<4)range=54
    if(shape==='plane'&&m==='leaves')range=98
    if(m==='window')range=185
    if(m==='lightpool'||m==='shadow')range=45
    if(range===330&&radius>17)return add('wide',i,0,0,0,500,500)
    const y=Math.floor(a[13]/20)
    add([x,z,y,range].join(),i,x*18+9,y*20+10,z*18+9,range,24)
  })
  function add(key,i,x,y,z,range,radius){
    if(!cells.has(key))cells.set(key,{sphere:new T.Sphere(new V(x,y,z),radius),range,list:[]})
    cells.get(key).list.push(i)
  }
  const matrices=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor.array.slice()
  lods.push(()=>{
    let count=0
    for(const {sphere,range,list} of cells.values()){
      if(sphere.distanceToPoint(camera.position)>range||!frustum.intersectsSphere(sphere))continue
      for(const i of list){
        for(let k=0;k<16;k++)mesh.instanceMatrix.array[count*16+k]=matrices[i*16+k]
        for(let k=0;k<3;k++)mesh.instanceColor.array[count*3+k]=colors[i*3+k]
        count++
      }
    }
    mesh.count=count;mesh.visible=count>0
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges()
      if(count)attr.addUpdateRange(0,count*attr.itemSize)
      attr.needsUpdate=true
    }
  })
}
export const walls=[],obstacles=[]
// Camera-only collision. The player and patrols can still pass under the canvas.
const awnings=[]
const charcoal=0x262333,trim=0xb8ab99,iron=0x282638,dark=0x4d3840,slate=0x585e75,cream=0xdbcab5,bronze=0xe0a855
let root=new T.Matrix4()
const dummy=new T.Object3D()
function place(x,y,z,a,fn){
  let prev=root
  root=root.clone().multiply(new T.Matrix4().makeRotationY(a).setPosition(x,y,z))
  fn();root=prev
}
function pos(x,y,z){return new V(x,y,z).applyMatrix4(root)}
function part(shape,m,x,y,z,w,h,d,c=0xffffff,rx=0,ry=0,rz=0){
  dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.updateMatrix()
  let mat=root.clone().multiply(dummy.matrix)
  if(shape==='orb'&&w<.2&&h<.3)shape='leaf'
  let key=shape+m
  if(!batches.has(key))batches.set(key,{shape,m,items:[]})
  batches.get(key).items.push([mat,c])
}
const box=(...args)=>part('box',...args)
const plane=(m,x,y,z,w,h,c,rx=0,ry=0,rz=0)=>part('plane',m,x,y,z,w,h,1,c,rx,ry,rz)
const cyl=(m,x,y,z,w,h,c)=>part('round',m,x,y,z,w,h,w,c)
const orb=(m,x,y,z,w,h,d,c)=>part('orb',m,x,y,z,w,h,d,c)
const band=(x,y,z,w,d,c=trim,h=.2)=>box('flat',x,y,z,w,h,d,c)
function block(x,z,w,d,building=false,height=Infinity){
  let v=pos(x,0,z),a=root.elements
  let b=[v.x,v.z,Math.abs(a[0])*w+Math.abs(a[8])*d,Math.abs(a[2])*w+Math.abs(a[10])*d]
  if(building)walls.push(b)
  obstacles.push([...b,height])
}
function bake(){
  for(const {shape,m,items} of batches.values()){
    const mesh=new T.InstancedMesh(shapes[shape],mats[m],items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color))})
    mesh.receiveShadow=true
    mesh.castShadow=!['plane','leaf','cloth','hoop'].includes(shape)&&m!=='lit'
    mesh.computeBoundingSphere()
    if(items.length>75)cluster(mesh,items,shape,m)
    scene.add(mesh)
  }
  batches.clear()
}
function floor(x,z,w,d,y=0,mat=mats.pave){
  let geometry=new T.PlaneGeometry(w,d)
  if(d===188&&[110,74,12].includes(w)){
    geometry=new T.PlaneGeometry(w,d,1,188)
    let p=geometry.attributes.position
    for(let i=0;i<p.count;i++){
      if(w===12||w===110&&i%2||w===74&&i%2===0)p.setX(i,p.getX(i)+bend(z-p.getY(i)))
    }
  }
  const mesh=new T.Mesh(geometry,mat)
  mesh.position.set(x,y,z);mesh.rotation.x=-pi/2;mesh.receiveShadow=true
  scene.add(mesh);surfaces.push(mesh);return mesh
}
function pool(x,z,w,d,lit=false,y=.02){
  plane(lit?'lightpool':'shadow',x,y,z,w,d,0xffffff,-pi/2)
}
function aura(x,y,z,col,size,opacity){
  const v=pos(x,y,z)
  let s=glow(v.x,v.y,v.z,col,size,opacity)
  flickers.push(s);return v
}
function finial(x,y,z,w,h){
  part('spike','roof',x,y+h*.46,z,w,h*.92,w,slate)
  for(let i=0;i<3;i++)cyl('gold',x,y+h*i*.26,z,w*(1.02-i*.28),.12)
  cyl('gold',x,y+h*.91,z,.09,h*.28)
  orb('gold',x,y+h*.9,z,.33,.44,.33)
}
function banner(x,y,z,w=1.42){
  box('gold',x,y,z,w+.42,.055,.055)
  for(let i of [-1,1])orb('gold',x+i*(w*.5+.18),y,z,.14,.18,.14)
  let mesh=new T.Mesh(shapes.cloth.clone(),mats.flag)
  mesh.scale.set(w,w*2.28,1);mesh.position.set(x,y-w*1.14,z)
  mesh.updateMatrix();mesh.applyMatrix4(root)
  flags.push(mesh);scene.add(mesh)
}
function lamp(x,z,y=0){
  place(x,y,z,0,()=>{
    block(0,0,.44,.44)
    for(let [h,r,t] of [[.14,.52,.28],[.34,.38,.19],[.78,.235,.78],[1.95,.124,1.88],[2.96,.42,.12],[3.08,.64,.08],[3.94,.75,.09]])cyl('flat',0,h,0,r,t,iron)
    for(let h of [.41,1.11,1.22,2.74,3,3.88])cyl('gold',0,h,0,h>2.9?.66:.26,.058)
    part('cap','lit',0,3.5,0,.54,.78,.54,0xffe3a0)
    for(let i=0;i<6;i++)place(0,0,0,i*tau/6,()=>{
      box('flat',0,3.51,.253,.04,.83,.04,iron,.09)
      box('flat',0,2.75,.19,.038,.62,.04,iron,.59)
      box('flat',0,3.8,.27,.16,.16,.036,iron,0,0,.785)
    })
    part('spike','flat',0,4.15,0,.86,.43,.86,iron)
    orb('gold',0,4.43,0,.13,.27,.13)
    lights.push(aura(0,3.48,0,0xff7923,4.6,.68))
    pool(0,0,7,7,true);pool(0,0,1.8,1.8)
  })
}
function windowBay(x,y,z,w,h,gothic=false){
  const lit=rand()
  const color=gothic?0xffffff:lit<.21?0x524767:lit<.42?0xd69376:0xffdaaf
  plane(gothic?'glass':'window',x,y,z+.03,w,h,color)
  for(let side of [-1,1])box('flat',x+side*w*.51,y-h*.08,z,.105,h*.84,.21,trim)
  band(x,y-h*.5,z,w+.36,.41,trim,.16)
  if(!gothic){
    band(x,y+h*.49,z,w+.35,.33,cream,.14)
    if(lit>.55)plane('lightpool',x,y,z+.08,w*2.5,h*1.7,0xffac54)
  }else for(let side of [-1,1])box('flat',x+side*w*.25,y+h*.34,z,.14,Math.hypot(h*.36,w*.5),.35,cream,0,0,side*Math.atan(w*1.45/h))
}
const signs=['GRIMOIRE','HERBARIUM','LUMEN','AURUM','VESPERS']
function house(x,z,w,d,n,a=0,base=0){
  place(x,base,z,a,()=>{
    const H=n*3.42+.35,f=d/2,steep=.72+rand()*.58,rh=w*.5*steep
    const timber=rand()>.48,roof=rand()>.69?0xba5133:rand()>.4?slate:0x44455b
    const wall=[0xdbbfa0,0xaf9384,0xd5c8ae,0xe2d5ba,0xbdafae,0xa28475][Math.floor(rand()*6)]
    block(0,0,w,d,true)
    box('stone',0,1.54,0,w,4.4,d,0xd3c6b8)
    box(timber?'stucco':'stone',0,H/2+1.8,0,w+.22,H-3.6,d+.25,wall)
    for(let y of [.32,3.6,H])band(0,y,0,w+.52,d+.56,y===3.6?dark:trim,.32)
    pool(0,0,w+7,d+6)
    // Ivy follows the exposed corner posts.
    if((x+z)%3<1&&Math.abs(z)<65){
      for(let j=0;j<7;j++){
        let X=w*.45-j*.24
        for(let k=0;k<17-j*2;k++){
          plane('leaves',X+.105*Math.sin(k),H-k*.37,f+.37+j*.005,.72,.89,k%2?0x485932:0x354128,0,0,Math.cos(k))
        }
      }
    }
    // Two sloping roof planes and masonry gables
    for(let s of [-1,1]){
      box('roof',s*w*.25,H+rh*.5,0,Math.hypot(w/2,rh)+.84,.24,d+.98,roof,0,0,-s*Math.atan(steep))
      for(let j of [-1,1])box('wood',s*w*.25,H+rh*.5,j*(f+.48),Math.hypot(w/2,rh)+.85,.26,.19,dark,0,0,-s*Math.atan(steep))
    }
    part('gable',timber?'stucco':'stone',0,H,0,w,rh,d+.24,wall)
    box('flat',w*.24,H+rh*.77,-d*.2,.83,rh*.75,1,0x927267)
    band(w*.24,H+rh*1.15,-d*.2,1.03,1.21,dark)
    for(let j=0;j<2;j++)place(0,0,0,j*pi,()=>{
      const front=f+.18,k=Math.max(2,Math.floor(w/2.28))
      windowBay(0,H+rh*.34,front,1.05,1.7)
      for(let level=1;level<n;level++){
        let y=level*3.42+1.82
        if(timber||level===n-1)band(0,y-1.66,0,w+.33,d+.4,timber?dark:trim,.16)
        for(let i=0;i<k;i++){
          const X=(i-(k-1)/2)*w/k
          windowBay(X,y,front,1.22,2.08)
          if(timber){
            for(let s of [-1,1])box('wood',X+s*.49*w/k,y,front,.174,3.42,.18,dark)
            box('wood',X,y-1.36,front,w/k,.11,.13,dark,0,0,i%2?.23:-.23)
          }
        }
        if(!timber&&rand()<.45){
          band(0,y-1.15,front+.45,w*.84,1.04,trim)
          band(0,y-.25,front+.95,w*.84,.09,iron,.085)
          for(let X=-w*.42;X<w*.42;X+=.21)box('flat',X,y-.67,front+.95,.044,.88,.045,iron)
        }
      }
      for(let s of [-1,1]){
        box('flat',s*(w*.5-.16),1.86,front,.4,3.44,.36,trim)
        windowBay(s*w*.291,1.78,front,w*.29,2.52)
      }
      box('wood',0,1.46,front,1.61,2.92,.16,0x614347)
      plane('window',0,2.24,front+.1,1.21,.9,0xffce7e)
      orb('gold',.5,1.14,front+.13,.115,.115,.115)
      if(j===0){
        let name='shop'+Math.floor(rand()*5)
        plane(name,0,3.55,front+.33,3.65,.72)
        if(rand()<.59){
          const center=pos(0,2.98,front+.88),m=root.elements
          awnings.push({x:center.x,z:center.z,y:center.y,
            w:Math.abs(m[0])*w*.44+Math.abs(m[8])*.88,
            d:Math.abs(m[2])*w*.44+Math.abs(m[10])*.88})
          for(let i=0;i<13;i++)box('flat',(i-6)*w*.066,2.98,front+.88,w*.067,.083,1.73,i%2?0xf3d7a0:0x773237,.31)
        }else{
          box('flat',-w*.42,4.96,front+1.1,.08,.08,2.3,iron)
          place(-w*.42,4.96,front+1.52,pi/2,()=>banner(0,0,0,.97))
        }
      }
    })
    for(let s of [-1,1])place(s*(w*.5+.16),0,0,s*pi/2,()=>{
      for(let i=0;i<3;i++)for(let l=0;l<n;l++)plane('window',(i-1)*d*.3,l*3.42+1.82,.02,1.19,2.13,rand()>.43?0xffdaaa:0x544765)
    })
  })
}
function arch(x,y,z,r,depth,thickness=.52){
  for(let k=0;k<23;k++){
    let a=pi*(k+.5)/23
    box('stone',x+Math.cos(a)*r,y+Math.sin(a)*r,z,thickness,r*pi/22.6,depth,k%2?cream:trim,0,0,a)
  }
}
function clock(){
  place(6,0,-78,0,()=>{
    block(0,0,17,17,true)
    box('stone',0,36,0,16,72,16,cream)
    for(let h of [1,4,15,17,36,40,43,61,63,71,73]){
      band(0,h,0,18.6,18.6,trim,.83)
      band(0,h+.53,0,18.1,18.1,bronze,.2)
    }
    for(let i=0;i<4;i++)place(0,0,0,i*pi/2,()=>{
      for(let s of [-1,1]){
        box('stone',s*7.65,38,7.65,1.72,76,1.72,cream)
        for(let y of [14,35,42,62,75])band(s*7.65,y,7.65,2.42,2.42,trim,.6)
        finial(s*7.65,75,7.65,2.62,12)
      }
      for(let k=-2;k<=2;k++){
        windowBay(2.53*k,26,8.13,1.85,14,true)
        windowBay(2.53*k,67,8.13,1.8,6.7,true)
        for(let h of [16,39,62,72])box('gold',k*2.94,h,9,.65,1.9,.47)
      }
      for(let s of [-1,1]){
        for(let j of [-1,1]){
          box('gold',s*6.6,52+j*6.53,8.53,2.14,2.14,.51,0xffffff,0,0,.785)
          part('hoop','gold',s*6.6,52+j*6.53,8.9,3.25,3.25,5)
        }
        for(let k=0;k<3;k++)box('flat',s*(7.44+k*.33),40,8.79,.21,69,.42,k%2?bronze:trim)
        finial(s*5.65,73.65,7.58,2,8)
      }
      for(let h of [18,41,64,74])for(let k=-7;k<=7;k++)box('flat',k*1.16,h,8.83,.54,1.78,.88,cream)
      plane('dial',0,52,8.68,15.71,15.71)
      part('hoop','gold',0,52,8.6,16,16,10)
      aura(0,52,9.3,0xffb13b,33,.17)
      for(let j of [-1,1])banner(j*5,14,8.8,3.51)
      windowBay(0,6,8.2,6.8,12,true)
    })
    part('pyramid','roof',0,78,0,19.7,10,19.7,slate)
    cyl('stone',0,83,0,8,8,cream)
    cyl('gold',0,86.7,0,8.9,.72)
    for(let i=0;i<12;i++)place(0,0,0,i*tau/12,()=>plane('window',0,83.55,4.05,1.24,4.8))
    finial(0,87,0,10.9,23)
  })
}
function cathedral(){
  place(-26,0,-24,.0,()=>{
    block(0,0,31,33,true)
    box('stone',0,12,0,30,24,32,0xb0a295)
    box('stone',0,15,0,15,30,33,cream)
    part('gable','stone',0,30,0,15,10,33,trim)
    for(let s of [-1,1]){
      box('roof',s*3.75,35,0,13,.48,34,slate,0,0,-s*.927)
      for(let z of [14,-13]){
        let h=z>0?37:31
        place(11*s,0,z,0,()=>{
          box('stone',0,h/2,0,8,h,8,cream)
          for(let i=0;i<4;i++)place(0,0,0,i*pi/2,()=>{
            box('stone',3.8,h/2,3.8,1.14,h+3,1.14,trim)
            finial(3.8,h+1,3.8,1.82,7)
            for(let j of [-1,1]){
              windowBay(j*1.49,h-5,4.1,2.28,8,true)
              windowBay(j*1.49,h-16,4.1,2.07,10,true)
            }
          })
          for(let y of [1,11,12,h-10,h,h+1])band(0,y,0,9.12,9.12,trim,.57)
          finial(0,h+1,0,9.5,21)
          banner(0,11.8,4.55,2.77)
        })
      }
      for(let z=-7;z<=9;z+=4){
        box('stone',s*15.42,12,z,1.9,24,1.35,cream)
        finial(s*15.42,24,z,2.33,6)
        box('stone',s*11.4,26,z,10,.96,1.22,trim,0,0,-s*.73)
        place(s*15.05,0,z-2,s*pi/2,()=>windowBay(0,13,0,2.8,16,true))
      }
    }
    for(let [y,r] of [[22,11],[34,4]]){
      plane('rose',0,y,16.8,r,r)
      part('hoop','flat',0,y,16.89,r+1,r+1,14,trim)
      part('hoop','gold',0,y,17,r,r,9)
    }
    for(let i=-3;i<=3;i++)windowBay(i*1.86,12.8,16.6,1.16,4.53,true)
    windowBay(0,4,16.65,7.1,8,true)
    for(let i=0;i<3;i++)arch(0,4,17+i*.18,4+i*.65,.72,.6)
    finial(0,39.55,16.38,1.32,5)
  })
}
// An elevated walk between the two markets, with a passable street below.
const galleryX=62.8
function galleryHeight(z){return T.MathUtils.clamp(Math.min(12-z,z+50)*.4,0,4.8)}
function gallery(){
  for(let z=-49.75;z<12;z+=.5){
    let y=galleryHeight(z)
    if(y<4.8){
      box('stone',galleryX,y*.5,z,4.2,y,.51,cream)
    }else if(z===-37.75){
      box('stone',galleryX,4.46,-19,4.2,.68,38,cream)
    }
    for(let s of [-1,1]){
      const x=galleryX+s*2
      box('flat',x,y+.94,z,.13,.125,.55,bronze)
      box('flat',x,y+.46,z,.083,.94,.08,iron)
    }
  }
  for(let z of [-37,-28,-19,-10,-1]){
    block(galleryX,z,4.2,1.4)
    box('stone',galleryX,2.1,z,4.2,4.2,1.4,trim)
    band(galleryX,3.87,z,4.62,1.85,cream,.52)
    if(z<-1)place(galleryX,0,z+4.5,pi/2,()=>arch(0,.18,0,4.09,4.2,.48))
    for(let s of [-1,1])lamp(galleryX+s*2,z,4.8)
  }
}
export function walkHeight(x,z,y){
  if(Math.abs(x-galleryX)<2.1&&(y>4||galleryHeight(z)<4.8))return galleryHeight(z)
  return ground(x,z)
}
export function support(x,z){
  let top=0
  for(const [a,b,w,d,h] of obstacles){
    if(Number.isFinite(h)&&Math.abs(x-a)<w/2+.35&&Math.abs(z-b)<d/2+.35)top=Math.max(top,h)
  }
  return top
}
export function ceiling(x,z,floor){
  return floor<1 && Math.abs(x-galleryX)<2.45 && galleryHeight(z)===4.8 ? 2.17 : Infinity
}
export function canWalk(x,z,y,height=0){
  if(height>ceiling(x,z,y))return false
  const delta=Math.abs(x-galleryX),h=galleryHeight(z)
  if(y>4&&Math.abs(x-galleryX)<3&&h>0)return delta<1.69
  if(delta<2.43&&h>0&&h<4.8){
    return delta<1.69&&Math.abs(h-y)<.33
  }
  if(delta<2.43&&h===4.8&&[-37,-28,-19,-10,-1].some(a=>Math.abs(z-a)<1.35))return false
  return open(x,z,.35,false,height)
}

function castle(){
  place(69,0,-172,0,()=>{
    for(let i=0;i<22;i++){
      const a=i*tau/22
      orb('stone',Math.cos(a)*27,-3,Math.sin(a)*17,32,49+rand()*22,33,0x81788a)
    }
    box('stone',0,13,0,65,36,36,trim)
    for(let i=0;i<22;i++){
      let x=rand()*61-30,z=rand()*35-17,h=rand()*21+20-Math.abs(x)*.46,w=5+rand()*7
      cyl('stone',x,30+h/2,z,w,h,cream)
      cyl('flat',x,30+h,z,w+1.2,1.8,trim)
      finial(x,31+h,z,w+1.9,12+rand()*15)
      for(let j=0;j<4;j++)plane('window',x,30+h-4-j*4,z+w*.51,1,2.7)
    }
  })
}
const bridges=[-94,-52,-13,18,55]
const bend=z=>8*T.MathUtils.smoothstep(-z,57,69)
function bridgeHeight(x){return Math.max(0,1.15*(1-((x-14)/9)**2))}
function canal(){
  floor(-47,-23,110,188)
  floor(57,-23,74,188)
  floor(14,-23,12,188,-1.18,mats.water)
  for(let side of [-1,1]){
    for(let z=-116;z<=70;z+=2){
      const x=14+side*6+bend(z)
      let turn=-Math.atan((bend(z+1)-bend(z-1))*.5)
      box('moss',x+side*.35,-1.59,z,.83,3.15,2.15/Math.cos(turn),0xffffff,0,turn)
      if(bridges.some(v=>Math.abs(z-v)<3.6))continue
      box('stone',x, .19,z,.59,.39,2.06/Math.cos(turn),trim,0,turn)
      box('flat',x,.43,z,.69,.1,2.09/Math.cos(turn),cream,0,turn)
      if(z%6===0){
        box('stone',x,.56,z,.72,1.12,.72,cream)
        band(x,1.1,z,.85,.85,trim)
      }
    }
  }
  for(let z of bridges)place(bend(z),0,0,0,()=>{
    for(let i=-12;i<=12;i++){
      const X=i*.72,y=bridgeHeight(X+14),angle=Math.atan(-.0284*X)
      box('stone',14+X,y-.235,z,.77,.47,6.2,cream,0,0,angle)
      for(let s of [-1,1]){
        let H=.48+X*X*.026
        box('stone',14+X,y-H*.5,z+s*2.94,.76,H,.5,trim)
        box('flat',14+X,y+.92,z+s*2.94,.76,.18,.56,cream,0,0,angle)
        box('stone',14+X,y+.46,z+s*2.94,.29,.91,.29,trim)
      }
    }
    for(let s of [-1,1])for(let j of [-1,1])lamp(14+s*7,z+j*2.94,.47)
  })
}
function fountain(){
  place(-4,0,19,0,()=>{
    block(0,0,8.92,8.92)
    pool(0,0,16,16)
    for(let [y,w,h] of [[.14,9.5,.28],[.47,8.7,.48],[.79,8.94,.2],[1.07,2.91,.66],[1.52,2.11,.4],[2.55,1.21,2],[3.57,4.83,.19],[4.44,.74,1.7],[5.26,2.78,.17]])cyl('stone',0,y,0,w,h,cream)
    for(let [y,w] of [[.91,8.2],[3.69,4.63],[5.37,2.62]])cyl('lit',0,y,0,w,.055,0x49798b)
    for(let [y,w] of [[.7,8.81],[1.81,2.26],[3.41,4.69],[5.1,2.69]])cyl('gold',0,y,0,w,.11)
    for(let [y,w] of [[3.02,4.76],[4.82,2.7]])part('cap','stone',0,y,0,w,.9,w,trim)
    for(let i=0;i<16;i++)place(0,0,0,tau*i/16,()=>{
      for(let [y,r,v] of [[.94,3.95,-1.96],[3.7,2.31,.61],[5.37,1.32,.56]]){
        const points=[]
        for(let j=0;j<14;j++){
          let t=j/13
          points.push(pos(0,y+t*(r>3?7:1.1)-t*t*(r>3?7:3.85),r+v*t))
        }
        const mesh=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),14,.038,4,false),mats.spray)
        waterfalls.push(mesh.geometry)
      }
      orb('gold',0,.51,4.33,.34,.35,.22)
    })
    const jewel=new T.Mesh(new T.OctahedronGeometry(1),simple(0xa8fffc))
    jewel.position.copy(pos(0,6.76,0));jewel.scale.set(.46,1.06,.46);scene.add(jewel)
    for(let i of [-1,1])part('hoop','gold',0,6.76,0,2.4,3.2,3,0xffffff,0,i*.68,i*.28)
    aura(0,6.76,.49,0x56eaff,6.9,.75)
    scene.userData.jewel=jewel
  })
}
function tree(x,z,size=1){
  place(x,0,z,0,()=>{
    block(0,0,1.7,1.7)
    pool(0,0,6,6)
    cyl('stone',0,.25,0,2.13,.52,trim)
    cyl('flat',0,.54,0,1.98,.085,dark)
    part('cap','wood',0,2.3*size,0,.39,4.64*size,.39,0x574434,0,0,pi)
    const autumn=rand()>.65||z===33
    for(let i=0;i<8;i++)place(0,0,0,tau*i/8,()=>{
      let y=(2.92+rand()*2)*size
      box('wood',0,y, .78*size,.13,2.62*size,.14,dark,.73)
      for(let k=0;k<13;k++){
        let col=(autumn?[0xb15a29,0x883a20,0x884122,0xcd8734]:[0x223537,0x354834,0x2b4037,0x696c36])[k%4]
        plane('leaves',rand()-.5,y+size*(.9+rand()*1.9),rand()*2.4*size,2.04*size,2.07*size,col,rand()-.5,0,rand()*pi)
      }
    })
    for(let i=0;i<55;i++)plane('flat',rand()*7-3.5,.024,rand()*7-3.5,.08,.14,i%2?0xe38d31:0xa0642b,-pi/2,rand()*pi)
  })
}
function roses(x,z){
  place(x,0,z,0,()=>{
    block(0,0,2.3,1.06,false,1.08)
    box('stone',0,.34,0,2.3,.68,1.02,trim);band(0,.66,0,2.45,1.16)
    pool(0,0,4,2)
    for(let k=0;k<42;k++){
      let x=rand()*2.17-1.08,z=rand()-.5,y=.72+rand()*.36
      part('leaf','flat',x,y,z,.43,.52,.38,k%2?0x425631:0x253a23)
      let col=k%5?0xbf2544:0xffc2bf
      for(let j=0;j<5;j++)orb('flat',x+.043*Math.cos(j*1.26),y+.215,z+.043*Math.sin(j*1.26),.077,.089,.084,j?col:0xf85a68)
      for(let a of [0,pi*.5])plane('leaves',x,y+.06,z,.51,.55,k%2?0x405936:0x2d5027,0,a)
    }
  })
}
function bench(x,z,a){
  place(x,0,z,a,()=>{
    block(0,0,2.48,.78,false,.66)
    for(let i=0;i<4;i++)box('wood',0,.59,i*.18-.27,2.38,.08,.16,0xc98a57)
    for(let i=0;i<3;i++)box('wood',0,.83+i*.16,-.36,2.38,.13,.08,0xc98a57)
    for(let s of [-1,1])for(let j of [-1,1])box('flat',s*.93,j<0?.62:.31,j*.29,.1,j<0?1.2:.62,.1,iron)
    pool(0,0,4,2)
  })
}
function stall(x,z,a){
  place(x,0,z,a,()=>{
    block(0,0,4.8,2.4)
    box('wood',0,.5,0,4,1,1.65,0xb88659)
    for(let i of [-1,1])for(let j of [-1,1])box('wood',1.94*i,1.3,j*.78,.11,2.6,.12,dark)
    for(let i=-6;i<=6;i++){
      box('flat',i*.34,2.64,0,.34,.12,2.68,i%2?0x8d2635:cream,.23)
      box('flat',i*.34,2.21,1.26,.34,.33,.08,i%2?0x8d2635:cream)
      for(let j=0;j<5;j++)orb('flat',i*.29,1.07+rand()*.1,j*.28-.6,.28,.23,.27,i%3?0xb73a19:0xbeb733)
    }
    for(let i of [-1,1]){
      cyl('wood',i*2.55,.57,0,.93,1.14,0xc48f61)
      for(let k of [.16,.93])cyl('flat',i*2.55,k,0,.96,.081,iron)
      box('wood',i*2.48,.39,1.12,.86,.78,.88,0xaf8159)
      box('wood',i*2.48,.39,1.59,1.08,.12,.05,trim,0,0,.69)
    }
  })
}
function gate(x,z,a){
  place(x,0,z,a,()=>{
    for(let i of [-1,1]){
      block(i*6.2,0,4.4,5,true)
      box('stone',i*6.2,6,0,4.4,12,5,cream)
      band(i*6.2,12,0,5.2,5.8)
      finial(i*6.2,12,0,6.76,11)
      for(let s of [-1,1])banner(i*6.2,10.76,s*2.69,2.68)
    }
    arch(0,4,0,4.36,4.9,.82)
    for(let i of [-1,1]){
      for(let h of [.48,1.08,4.1,10.98,11.7])band(i*6.2,h,0,4.88,5.44,trim,.35)
      for(let j of [-1,1]){
        box('stone',i*7.94,6,j*2.48,.62,12,.81,trim)
        finial(i*7.94,12,j*2.48,1.33,4.86)
        windowBay(i*6.22,2.11,j*2.54,1.07,2.18,true)
      }
    }
    box('stone',0,9.5,0,9,2.26,4.69,trim)
    band(0,10.81,0,12,5.3)
    for(let i=-3;i<=3;i++)for(let s of [-1,1])plane('window',i*1.04,9.62,s*2.4,.53,1.41)
  })
}
const high=x=>T.MathUtils.clamp((-x-45)*.28,0,4.2)
export function ground(x,z){
  if(x< -45)return high(x)
  return bridges.some(b=>Math.abs(b-z)<2.84)?bridgeHeight(x-bend(z)):0
}
export function open(x,z,r=.35,cam=false,height=0){
  if(x< -91||x>81||z< -108||z>61)return false
  if(cam&&awnings.some(a=>height>a.y-.78&&height<a.y+.7&&Math.abs(x-a.x)<a.w+r&&Math.abs(z-a.z)<a.d+r))return false
  if(!cam&&x>7.49+bend(z)&&x<20.51+bend(z)&&!bridges.some(b=>Math.abs(z-b)<2.47))return false
  return !(cam?walls:obstacles).some(([a,b,w,d,h])=>(cam||height<h)&&Math.abs(x-a)<w*.5+r&&Math.abs(z-b)<d*.5+r)
}
// Keep street patrols off the elevated gallery and inside the walkable street network.
export function guardPath(x,z){
  return !(Math.abs(x-galleryX)<2.5&&galleryHeight(z)>0)&&open(x,z,.36)
}
export function city(){
  const uv=[0,0,1,0,.5,1]
  shapes.gable=new T.BufferGeometry()
  // Triangular prism
  const p=[-.5,0,.5,.5,0,.5,0,1,.5,-.5,0,-.5,.5,0,-.5,0,1,-.5]
  shapes.gable.setAttribute('position',new T.Float32BufferAttribute(p,3))
  shapes.gable.setAttribute('uv',new T.Float32BufferAttribute([...uv,...uv],2))
  shapes.gable.setIndex([0,1,2,5,4,3]);shapes.gable.computeVertexNormals()
  mats.leaves=simple(0xffffff,{side:T.DoubleSide,alphaTest:.46,map:paint(256,256,c=>{
    for(let k=0;k<1100;k++){
      let a=rand()*tau,r=rand()**.55*118,v=Math.floor(rand()*142+91)
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.beginPath();c.ellipse(128+r*Math.sin(a),128+r*Math.cos(a),3,7,rand()*pi,0,tau);c.fill()
    }
  })})
  signs.forEach((name,i)=>mats['shop'+i]=simple(0xffffff,{map:paint(512,96,c=>{
    c.fillStyle='#231d24';c.fillRect(0,0,512,96)
    c.fillStyle=c.strokeStyle='#fed887';c.lineWidth=4;c.strokeRect(5,5,502,86)
    c.font='44px serif';c.textAlign='center';c.fillText('✧  '+name+'  ✧',256,64)
  })}))
  mats.shadow=simple(0x03010c,{map:halo,transparent:true,depthWrite:false,opacity:.98})
  mats.lightpool=simple(0xff9b35,{map:halo,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.46})
  mats.spray=simple(0xbeffff,{transparent:true,opacity:.66,depthWrite:false})
  canal();clock();cathedral();castle();fountain()
  gate(0,-39,0);gate(-40,13,pi/2);gate(43,-32,0)
  for(let [z,w,n] of [[56,10,3],[45,10,4],[35,9.8,3],[25,9.3,4]])house(-12,z,w,11,n,pi/2)
  for(let z of [3,-50,-61,-72,-83,-98])house(-12.4,z,9.2,9,3,pi/2)
  for(let z=-102;z<61;z+=10.8){
    if(Math.abs(z+13)<6||Math.abs(z-18)<6||Math.abs(z+52)<6)continue
    house(32+bend(z)+rand()*1.7,z,9.88,11,2+Math.floor(rand()*3),-pi/2)
  }
  for(let x of [-84,-71,-34,-23,0,12,29,46,61,75]){
    house(x,68,12,10,3,pi,high(x))
    if(x!==12&&x<46)house(x===29?36:x,-114,11,10,4,0,high(x))
  }
  for(let x of [-93,-72,-36,-24,55,72,87]){
    for(let z=-92;z<60;z+=14){
      if(x===55&&z<-71)continue
      if((x===-36||x===-24)&&(z>-50&&z<22)||Math.abs(z-18)<5||Math.abs(z+52)<5)continue
      house(x,z,9+rand()*2,9.5,2+Math.floor(rand()*3),x<0?pi/2:-pi/2,high(x))
    }
  }
  floor(-81,-23,42,188,4.2)
  const slope=floor(-52.5,-23,Math.hypot(15,4.2),188,2.1)
  slope.rotation.order='ZXY';slope.rotation.z=-Math.atan(.28)
  for(let i=0;i<30;i++)box('stone',-45.25-i*.5,.14*i,13,.51,.28,8,cream)
  for(let z of [-99,-81,-63,-47,-28,-10,6,29,43,60])lamp(7.36+bend(z),z)
  for(let z of [-88,-58,-30,-3,10,27,40,54])lamp(-4.96,z)
  // Matching lamps along the elevated terrace.
  for(let z of [-98,-68,-31,3,35,52])lamp(21+bend(z),z)
  for(let z of [-98,-61,-25,2,28,51])for(let x of [-63,-43,40,66])lamp(x,z,high(x))
  for(let [x,z,s] of [[6.51,33,.99],[5.94,4,1],[-5.18,31,1.04],[-5,50,1],[-19,7,1.48],[-34,1,1.24],[22,27,1.3],[21,-23,1.52],[6,-26,1],[-5,-61,1.4],[6,51,1.13]])tree(x,z,s)
  for(let z of [38,24,10,-4,-22,50]){
    roses(6.95,z)
    bench(6.77,z-2.83,-pi/2)
  }
  for(let z of [36,26,6,-17,49])roses(-5.63,z)
  for(let [x,z,a] of [[-16,4,0],[-34,23,pi],[-12,-3,pi/2],[23,39,-pi/2],[-41,-61,pi/2]])stall(x,z,a)
  for(let s of [-1,1])for(let z of [37,12,-32]){
    let x=s>0?7:-5.35
    cyl('flat',x,3.25,z,.106,6.5,iron)
    orb('gold',x,6.6,z,.17,.39,.17)
    banner(x-s*1.13,6.21,z,1.55)
    box('gold',x-s*.48,5.84,z,1.23,.063,.06,0xffffff,0,0,-s*.68)
  }
  for(let z of [-92,-80,-68,-51,-15,3,23,44]){
    for(let x of [39,66,-42]){
      if(open(x,z,1.2)&&open(x,z+2,1.2))tree(x,z,.7+rand()*.75)
    }
  }
  for(let x of [-64,-82])for(let z of [-80,-38,-12,33,50]){
    place(0,4.2,0,0,()=>tree(x,z,1.17))
  }
  for(let z of [-88,-29,23,48])for(let x of [47,78])if(open(x,z,2.7))stall(x,z,pi/2)
  gallery()
  gate(59,-112,0)
  for(let x of [42,76,92]){
    box('stone',x,5,-112,17,10,5,trim)
    band(x,10,-112,17.2,5.5,cream,.53)
    for(let k=-7;k<=7;k+=2)box('stone',x+k,10.7,-112,1.1,1.33,5,cream)
  }
  floor(62,-135,66,38)
  for(let i=0;i<114;i++){
    let a=i*2.4,r=145+rand()*48,x=Math.sin(a)*r,z=Math.cos(a)*r,h=rand()*21+14
    if(z<-105&&x>31&&x<106)continue
    box('stone',x,h/2,z,14,h,15,trim)
    part('pyramid','roof',x,h+6,z,16,12,17,slate)
    if(i%3===0){cyl('stone',x+6,h*.72,z,5,h*1.44,trim);finial(x+6,h*1.44,z,6,14)}
  }
  scene.add(new T.Mesh(mergeGeometries(waterfalls),mats.spray))
  bake()
  console.log('city',scene.children.length,'objects',obstacles.length,'colliders')
}
export function animateCity(t){
  camera.getWorldDirection(facing)
  if(camera.position.distanceToSquared(lastView)>9||facing.dot(lastFacing)<.993){
    lastView.copy(camera.position);lastFacing.copy(facing)
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const update of lods)update()
  }
  for(let mesh of flags){
    if(camera.position.distanceToSquared(mesh.position)>3600)continue
    let p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      let v=.5-p.getY(i)
      p.setZ(i,v*(.19*Math.sin(3*t+v*5+mesh.position.x)+.135*Math.sin(7*p.getX(i)+v*8-t*2.4))+.032*Math.cos(14*p.getX(i)))
    }
    p.needsUpdate=true
  }
  for(let s of flickers)s.visible=s.position.distanceToSquared(camera.position)<1700||s.position.y>35
  scene.userData.jewel.rotation.y=t
  scene.userData.jewel.position.y=6.76+.16*Math.sin(1.6*t)
}
