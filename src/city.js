import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {V,pi,tau,rand,scene,mats,simple,halo,lights,surfaces,camera} from './render.js'
import {paintLight} from './lighting.js'
import {paint} from './art.js'
const shapes={
  detail:new T.BoxGeometry(),box:new T.BoxGeometry(),plane:new T.PlaneGeometry(),
  shaft:new T.CylinderGeometry(.5,.5,1,8),round:new T.CylinderGeometry(.5,.5,1,16),cap:new T.CylinderGeometry(.5,.36,1,16),
  spike:new T.ConeGeometry(.5,1,8),pyramid:new T.ConeGeometry(.705,1,4).rotateY(pi/4),
  orb:new T.SphereGeometry(.5,8,5),leaf:new T.IcosahedronGeometry(.5,0),
  jewel:new T.OctahedronGeometry(.5),hoop:new T.TorusGeometry(.495,.013,6,48),
  cloth:new T.PlaneGeometry(1,1,10,16)
}
const batches=new Map(),lods=[],flags=[],waterfalls=[]
const lastView=new V(500,500,500),lastFacing=new V(),facing=new V()
const frustum=new T.Frustum(),projection=new T.Matrix4()
function cluster(mesh,items,shape,m){
  // Cull finer cells for small ornaments. Leave a margin for camera movement between updates.
  const cells=new Map()
  items.forEach(([mat],i)=>{
    const a=mat.elements
    let w=Math.hypot(a[0],a[1],a[2]),h=Math.hypot(a[4],a[5],a[6]),d=Math.hypot(a[8],a[9],a[10])
    let radius=Math.max(w,h,d)
    let range=radius>3.4?330:radius>1.7?148:radius>.7?82:47
    if(shape==='box'&&Math.min(w,h,d)<.19&&radius<4)range=54
    if(shape==='plane'&&m==='leaves')range=98
    if(m==='haze')range=radius>10?190:46
    if(m==='window')range=135
    if(m.startsWith('shop'))range=55
    if(m==='books'||m==='apothecary')range=120
    if(shape==='leaf')range=radius<.25?21:43
    if(shape==='orb'&&radius<1.5)range=radius<.6?30:59
    if(shape==='detail')range=radius>3.3?66:radius>.9?39:23
    if(m==='ironwork')range=39
    if(m==='lightpool'||m==='shadow')range=45
    if(m==='window'&&a[14]<-130)range=240
    if(range===330&&radius>17)return add('wide',i,0,0,0,500,500)
    const span=range<83?9:18
    const x=Math.floor(a[12]/span),y=Math.floor(a[13]/span),z=Math.floor(a[14]/span)
    add([x,z,y,range].join(),i,(x+.5)*span,(y+.5)*span,(z+.5)*span,range,span===9?14:26)
  })
  function add(key,i,x,y,z,range,radius){
    if(!cells.has(key))cells.set(key,{sphere:new T.Sphere(new V(x,y,z),radius),range,list:[]})
    cells.get(key).list.push(i)
  }
  const matrices=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor.array.slice()
  lods.push(()=>{
    let count=0
    for(const {sphere,range,list} of cells.values()){
      if(sphere.center.distanceToSquared(camera.position)>(range+sphere.radius)**2||!frustum.intersectsSphere(sphere))continue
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
  if(shape==='round'&&w<.8&&m!=='stone')shape='shaft'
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
    mesh.castShadow=!['plane','leaf','cloth','hoop','detail'].includes(shape)&&m!=='lit'
    mesh.computeBoundingSphere()
    if(items.length>75||shape==='plane')cluster(mesh,items,shape,m)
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
  plane('haze',x,y,z,size,size,new T.Color(col).multiplyScalar(opacity))
  return v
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
    paintLight(0,pos(0,0,0),6.85,6.85,1)
    lights.push(aura(0,3.48,0,0xff9744,5.45,.53))
    aura(0,3.48,0,0xffbf64,1.66,.8)
    pool(0,0,7,7,true);pool(0,0,1.8,1.8)
  })
}
// Short-range trim uses one instanced draw and never enters the shadow map.
const detail=(x,y,z,w,h,d,c,tilt=0)=>part('detail','flat',x,y,z,w,h,d,c,0,0,tilt)
function brace(x1,y1,x2,y2,z,width,depth,color){
  detail((x1+x2)/2,(y1+y2)/2,z,Math.hypot(x1-x2,y1-y2),width,depth,color,Math.atan2(y2-y1,x2-x1))
}
function lantern(x,y,z){
  detail(x,y+.19,z-.16,.062,.075,.48,iron)
  detail(x,y,z,.25,.42,.25,iron)
  box('lit',x,y,z+.015,.221,.335,.267,0xffdb93)
  for(const s of [-1,1])detail(x+s*.102,y,z+.159,.022,.36,.026,iron)
  detail(x,y+.2,z,.34,.055,.34,bronze)
  detail(x,y-.2,z,.32,.065,.32,bronze)
  part('pyramid','flat',x,y+.303,z,.35,.17,.35,iron)
  plane('lightpool',x,y,z+.18,1.74,1.74,0xffb562)
}
function windowBay(x,y,z,w,h,gothic=false,style=0){
  const lit=rand()
  const color=gothic?0xffefdd:lit<.27?0x41476a:lit<.47?0xc49989:lit<.81?0xffefcd:0xffcd8a
  plane(gothic?'glass':'window',x,y,z+.03,w,h,color)
  const edge=gothic?.15:.095
  for(const s of [-1,1]){
    box('flat',x+s*(w*.5+.02),y-h*.08,z,edge,h*.84,.215,trim)
    if(!gothic){
      detail(x+s*(w*.5-.033),y,z+.075,.054,h,.078,0x432a22)
      detail(x+s*w*.44,y-h*.59,z+.06,.14,.26,.26,0x857263)
      if(style===1){
        const sx=x+s*(w*.5+.29)
        detail(sx,y,z+.09,.38,h*.98,.083,0x37464a)
        for(const k of [-1,0,1])detail(sx,y+k*h*.4,z+.15,.39,.066,.076,0x222d31)
        for(const k of [-1,1])detail(sx+k*.15,y,z+.146,.05,h*.98,.044,0x54635d)
      }
    }
  }
  band(x,y-h*.5,z,w+.36,.41,trim,.16)
  if(!gothic){
    band(x,y+h*.49,z,w+.35,.33,cream,.14)
    detail(x,y+h*.436,z+.09,w-.06,.075,.08,dark)
    detail(x,y+h*.49+.087,z+.04,w+.46,.065,.37,0x9f8b70)
    detail(x,y+h*.47,z+.17,.135,.227,.12,trim)
    if(lit>.53)plane('lightpool',x,y,z+.144,w*2.09,h*1.67,0xffba6b)
  }else{
    for(const s of [-1,1]){
      const head=y+h*.5,base=y+h*.17
      const a=x+s*w*.5,b=x+s*w*.347
      brace(a,base,b,head-h*.145,z+.032,edge*1.24,.38,trim)
      brace(b,head-h*.145,x,head,z+.032,edge*1.24,.38,cream)
      detail(x+s*(w*.5+.02),base,z+.04,edge*1.87,.25,.46,bronze)
    }
    detail(x,y-h*.156,z+.048,w*.047,h*.68,.19,0x504346)
    if(h>6)plane('lightpool',x,y,z+.12,w*1.8,h*1.24,0xe19bb4)
  }
}

// Recessed, framed display cases, carved wood doors and stone plinths.
function storefront(w,f,shop,style,tints){
  const front=shop>=0,paint=[0x274a43,0x552e34,0x2a3850,0x49322a,0x433945][style]
  const lintel=front?paint:0x46382d
  const orientation=Math.atan2(root.elements[8],root.elements[0])
  paintLight(3,pos(0,0,f-.16),w*.77,1.36,.95,orientation)
  detail(0,3.4,f+.07,w,.51,.25,lintel)
  detail(0,3.72,f+.07,w+.2,.105,.49,0x987352)
  detail(0,3.17,f+.11,w,.055,.25,bronze)
  for(const s of [-1,1]){
    const x=s*w*.291,bay=w*.303
    // Preserve the layout RNG used by the street generator.
    const lit=tints[s<0?0:1]
    if(front){
      plane(shop===1||shop===2?'apothecary':'books',x,1.826,f+.029,bay,2.16,
        lit>.5?0xfff2dc:0xf7c691)
      paintLight(1,pos(x,0,f+.28),bay*.97,3.75,.78,orientation)
      plane('lightpool',x,1.81,f+.079,bay*1.64,3.42,0xffbc69)
      detail(x,.56,f+.046,bay,.46,.2,lintel)
      for(const k of [-1,0,1]){
        const xx=x+k*bay*.32
        detail(xx,.55,f+.151,bay*.289,.31,.045,0x90704d)
        detail(xx,.55,f+.178,bay*.276,.27,.026,paint)
      }
      for(const k of [-1,1]){
        detail(x+k*bay/6,1.82,f+.103,.08,2.17,.12,lintel)
        detail(x+k*bay/6,1.82,f+.172,.017,2.17,.03,bronze)
      }
    }else plane('window',x,1.81,f+.025,bay,2.17,lit>.4?0xe5ccaa:0x393651)
    detail(x,.746,f+.08,bay+.33,.115,.42,0xb99978)
    detail(x,2.96,f+.085,bay+.4,.17,.36,lintel)
    detail(x,3.06,f+.096,bay+.46,.055,.4,bronze)
    for(const k of [-1,1]){
      const xx=x+k*(bay*.5+.063)
      detail(xx,1.8,f+.089,.21,2.8,.25,lintel)
      detail(xx,1.8,f+.228,.088,2.62,.05,0x866343)
      for(const y of [.56,2.85,3.04])detail(xx,y,f+.12,.31,.12,.35,y===2.85?bronze:lintel)
    }
    const pillar=s*(w*.5-.16)
    box('stone',pillar,1.86,f,.4,3.44,.36,trim)
    for(let i=0;i<7;i++)detail(pillar, .63+i*.398,f+.13,i%2?.48:.37,.368,.22,i%2?0x978778:0xb19b84)
  }
  box('wood',0,1.59,f,1.76,2.91,.16,0x995f36)
  plane('window',0,2.44,f+.1,1.36,.75,0xffe7bd)
  for(const s of [-1,1]){
    detail(s*.889,1.62,f+.11,.157,2.99,.24,lintel)
    detail(s*.783,1.6,f+.118,.042,2.82,.083,bronze)
    for(const y of [.76,1.57]){
      detail(s*.355,y,f+.113,.621,.71,.059,0x8d5e3e)
      detail(s*.355,y,f+.154,.55,.64,.028,0x361f1e)
      detail(s*.355,y,f+.173,.46,.54,.024,0x68412b)
    }
    if(front)lantern(s*1.053,2.32,f+.43)
  }
  for(const y of [.21,2.02,2.86])detail(0,y,f+.13,1.66,.092,.11,lintel)
  detail(0,3.021,f+.082,2.32,.17,.47,lintel)
  detail(0,.084,f+.13,2.01,.168,.46,trim)
  detail(0,.19,f+.083,1.87,.098,.32,cream)
  detail(.178,1.27,f+.203,.117,.253,.039,bronze)
  orb('gold',.178,1.29,f+.259,.113,.113,.136)
}
function gableTrim(w,h,rh,f,timber,style){
  const rim=timber?0x3d2821:0x887365
  for(const s of [-1,1]){
    brace(0,h+rh,s*w*.52,h-.04,f+.173,.264,.23,rim)
    brace(0,h+rh-.3,s*w*.485,h-.035,f+.18,.065,.27,0xc19a68)
    if(timber){
      for(let i=1;i<=3;i++){
        const x=i*w*.105
        const l=rh*(1-2*x/w)
        detail(s*x,h+l/2,f+.044,.154,l,.173,dark)
      }
      brace(s*w*.418,h+.15,s*w*.118,h+rh*.64,f+.064,.165,.18,dark)
      brace(s*w*.13,h+.15,s*w*.326,h+rh*.318,f+.062,.124,.18,dark)
    }else{
      for(let k=1;k<6;k++)detail(s*(.77+k*.58),h+.216,f+.06,.226,.426,.29,trim)
    }
  }
  detail(0,h+rh*.81,f+.046,.147,rh*.394,.2,rim)
  detail(0,h+rh*.68,f+.173,.38,.38,.16,bronze,pi/4)
  if(style%2===0){
    detail(0,h+rh+.54,f+.16,.066,1.55,.062,iron)
    part('jewel','gold',0,h+rh+.84,f+.16,.26,.55,.26)
  }
}
const signs=['GRIMOIRE','HERBARIUM','LUMEN','AURUM','VESPERS']
function house(x,z,w,d,n,a=0,base=0){
  place(x,base,z,a,()=>{
    const H=n*3.42+.35,f=d/2,steep=.72+rand()*.58,rh=w*.5*steep
    const timber=rand()>.48,roof=rand()>.69?0xba5133:rand()>.4?slate:0x44455b
    const wall=[0xdbbfa0,0xaf9384,0xd5c8ae,0xe2d5ba,0xbdafae,0xa28475][Math.floor(rand()*6)]
    const style=Math.abs(Math.floor(11*x+17*z))%5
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
    for(const s of [-1,1]){
      // Ridge cap, clustered clay pots and copper rain gutters.
      detail(w*.24,H+rh*1.15+s*.14,-d*.2,.93,.08,1.14,trim)
      detail(w*.24+s*.21,H+rh*1.15+.36,-d*.2,.26,.62,.28,0x97563c)
      detail(w*.24+s*.21,H+rh*1.15+.67,-d*.2,.34,.115,.36,0x633937)
      detail(s*(w/2+.25),H-.15,0,.24,.23,d+.79,0x53403b)
    }
    detail(0,H+rh+.079,0,.31,.22,d+1.12,0x69423a)
    for(let i=-1;i<=1;i++){
      // Vary depth and height of the small attic dormers along each roof.
      if((style===2&&i!==0)||(style!==2&&i===0))continue
      const dz=i*d*.261,ry=H+rh*.41
      for(const s of [-1,1])place(s*w*.347,ry,dz,s*pi/2,()=>{
        detail(0,.16,-.45,1.41,1.25,1.52,0x736051)
        detail(0,.16,.33,1.08,1.17,.09,dark)
        plane('window',0,.153,.39,.78,.93,style%2?0xebc18d:0x727085)
        for(const j of [-1,1])detail(j*.39,.98,-.34,1.12,.127,1.97,slate,-j*.65)
        detail(0,.812,.21,.951,.951,.22,0x554038,pi/4)
      })
    }
    for(let j=0;j<2;j++)place(0,0,0,j*pi,()=>{
      const front=f+.18,k=Math.max(2,Math.floor(w/2.28))
      gableTrim(w,H,rh,front,timber,style)
      windowBay(0,H+rh*.34,front,1.05,1.7)
      for(const side of [-1,1]){
        const x=side*(w*.5-.16)
        detail(x,H*.49,front+.15,.106,H*.98,.112,0x483730)
        for(let y=4;y<H-.3;y+=3.42)detail(x,y,front+.145,.167,.088,.18,bronze)
      }
      for(let level=1;level<n;level++){
        let y=level*3.42+1.82
        if(timber||level===n-1)band(0,y-1.66,0,w+.33,d+.4,timber?dark:trim,.16)
        for(let i=0;i<k;i++){
          const X=(i-(k-1)/2)*w/k
          windowBay(X,y,front,1.22,2.08,false,(style+level)%3===0?1:0)
          if(timber){
            for(let s of [-1,1])box('wood',X+s*.49*w/k,y,front,.174,3.42,.18,dark)
            box('wood',X,y-1.36,front,w/k,.11,.13,dark,0,0,i%2?.23:-.23)
            for(const side of [-1,1])brace(X+side*w/k*.49,y+.44,X+side*.4,y+1.74,front+.089,.106,.12,dark)
          }else if(i===0||i===k-1){
            for(let slot=0;slot<6;slot++){
              const side=i===0?-1:1
              detail(side*(w*.5-.137),y-1.45+slot*.57,front,.36+slot%2*.22,.54,.238,trim)
            }
          }
        }
        if(!timber&&rand()<.45){
          band(0,y-1.15,front+.45,w*.84,1.04,trim)
          band(0,y-.25,front+.95,w*.84,.09,iron,.085)
          const panels=Math.ceil(w*.91)
          for(let k=0;k<panels;k++){
            const xx=w*.84*((k+.5)/panels-.5)
            plane('ironwork',xx,y-.68,front+.95,w*.84/panels,.86)
            if(k%2===0)brace(xx-.208,y-1.58,xx+.208,y-1.18,front+.57,.236,.68,trim)
          }
          for(const sign of [-1,1])plane('ironwork',sign*w*.42,y-.68,front+.5,.93,.86,0xffffff,0,pi/2)
        }
      }
      const tints=[rand(),rand()]
      const shop=j===0?Math.floor(rand()*5):-1
      storefront(w,front,shop,style,tints)
      if(j===0){
        const name='shop'+shop
        detail(0,3.55,front+.272,3.81,.826,.124,0x523822)
        plane(name,0,3.55,front+.346,3.65,.72)
        if(rand()<.59){
          const center=pos(0,2.98,front+.88),m=root.elements
          awnings.push({x:center.x,z:center.z,y:center.y,
            w:Math.abs(m[0])*w*.44+Math.abs(m[8])*.88,
            d:Math.abs(m[2])*w*.44+Math.abs(m[10])*.88})
          for(let i=0;i<13;i++){
            const tint=i%2?0xcaae85:[0x35534d,0x68303a,0x243754,0x71323b,0x473451][style]
            box('flat',(i-6)*w*.066,2.98,front+.88,w*.067,.083,1.73,tint,.31)
            detail((i-6)*w*.066,2.626,front+1.694,w*.066,.185,.052,tint)
          }
          for(const sign of [-1,1])place(sign*w*.392,2.67,front+.05,pi/2,()=>{
            brace(0,-.51,-1.45,.03,0,.055,.047,iron)
          })
        }else{
          box('flat',-w*.42,4.96,front+1.1,.08,.08,2.3,iron)
          place(-w*.42,4.96,front+1.52,pi/2,()=>banner(0,0,0,.97))
        }
      }
    })
    for(let s of [-1,1])place(s*(w*.5+.16),0,0,s*pi/2,()=>{
      for(let i=0;i<3;i++)for(let l=0;l<n;l++){
        const x=(i-1)*d*.3,y=l*3.42+1.82
        plane('window',x,y,.02,1.19,2.13,rand()>.43?0xffdaaa:0x544765)
        detail(x,y-1.07,.013,1.52,.145,.31,trim)
        detail(x,y+1.07,.017,1.47,.155,.27,trim)
        for(const s of [-1,1])detail(x+s*.636,y,.009,.105,2.14,.16,timber?dark:trim)
      }
    })
  })
}
function arch(x,y,z,r,depth,thickness=.52){
  for(let k=0;k<23;k++){
    let a=pi*(k+.5)/23
    box('stone',x+Math.cos(a)*r,y+Math.sin(a)*r,z,thickness,r*pi/22.6,depth,k%2?cream:trim,0,0,a)
  }
}
// Repeated archivolts follow the quadratic profile of the oak doors.
function entrance(z,width,height){
  rand() // Keep the original bay's slot in the seeded city layout.
  const spring=height*.55
  plane('portal',0,height*.5+.04,z,width,height)
  const direction=Math.atan2(root.elements[8],root.elements[0])
  paintLight(3,pos(0,0,z),width,1.42,.86,direction)
  paintLight(1,pos(0,0,z+.56),width*.66,4.9,.46,direction)
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=side*(width*.5+.13+i*.49),depth=z+.13+i*.16
      const tone=[0x998773,cream,0x89745f,0xc6b499][i]
      cyl('stone',x,spring*.5,depth,.52,spring,tone)
      for(const [y,h,w] of [[.52,1.04,.62],[1.05,.15,.68],[spring-.16,.36,.67],[spring+.11,.16,.74]]){
        box('stone',x,y,depth,w,h,w,tone)
      }
      for(const y of [1.19,spring-.4])cyl('gold',x,y,depth,.57,.1)
      let a=x,b=spring
      for(let j=1;j<=10;j++){
        const u=j*.1,v=x*(1-u*u),y=spring+(.45*height+.16+i*.57)*u*(1.3-.3*u)
        box('stone',(a+v)/2,(b+y)/2,depth,Math.hypot(a-v,b-y)+.035,.53,.55,j%2?tone:trim,0,0,Math.atan2(y-b,v-a))
        a=v;b=y
      }
    }
    const x=side*(width*.5+1.6)
    lantern(x,3,z+1.12)
    aura(x,3,z+1.23,0xffb144,5,.63)
    paintLight(0,pos(x,0,z+.83),3.9,4.5,.91,direction)
    paintLight(2,pos(x,0,z),3.8,2.65,1,direction)
  }
  part('jewel','gold',0,height+1,z+.98,.8,1.55,.47)
}
const hands=new T.InstancedMesh(new T.PlaneGeometry(),simple(0xffffff,{map:clockHand(),alphaTest:.45}),8)
function clockHand(){
  return paint(128,512,(c,line,ring)=>{
    c.translate(64,399)
    line('M0 86L-23 55L-11 -205L-31 -244L0 -390L31 -244L11 -205L23 55Z','#431d13',10,'#fff4b0')
    line('M0 55V-322','#d97a1d',5)
    ring(0,-246,15,'#703713',6,'#abdfef')
    ring(0,0,30,'#8b4915',6,'#fff8c1')
  })
}
let lastTick=0
function turnClock(t){
  const minutes=10*60+9+t/10
  for(let i=0;i<4;i++){
    const angle=i*pi/2
    for(let j=0;j<2;j++){
      const rot=-minutes*tau/(j?60:720),length=j?8.71:6.47
      dummy.rotation.set(0,angle,rot,'YXZ')
      dummy.position.set(0,0,0)
      dummy.translateY(length*143/512)
      dummy.position.x+=6+(8.97+j*.1)*Math.sin(angle)
      dummy.position.y+=52
      dummy.position.z+=-78+(8.97+j*.1)*Math.cos(angle)
      dummy.scale.set(2.16,length,1)
      dummy.updateMatrix()
      hands.setMatrixAt(2*i+j,dummy.matrix)
    }
  }
  hands.instanceMatrix.needsUpdate=true
}
function clock(){
  turnClock(0)
  hands.frustumCulled=false
  scene.add(hands)
  place(6,0,-78,0,()=>{
    block(0,0,17,17,true)
    box('stone',0,36,0,16,72,16,cream)
    for(let h of [15,17,36,40,43,61,63,71,73]){
      band(0,h,0,18.6,18.6,trim,.83)
      band(0,h+.53,0,18.1,18.1,bronze,.2)
    }
    for(let i=0;i<4;i++)place(0,0,0,i*pi/2,()=>{
      // The next face supplies the other corner.
      box('stone',7.65,38,7.65,1.72,76,1.72,cream)
      for(let y of [14,35,42,62,75])band(7.65,y,7.65,2.42,2.42,trim,.6)
      finial(7.65,75,7.65,2.62,12)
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
      for(const side of [-1,1])for(const h of [.66,1.2,4])band(side*7.07,h,8.51,3.45,1.27,trim,h<1?.73:.32)
      entrance(8.16,6.45,11.72)
      for(const s of [-1,1]){
        paintLight(2,pos(s*7,0,8.5),3.6,3.6,1)
        for(const y of [24,30,49,55,68])part('jewel','gold',s*7.8,y,9.32,.66,2,.65)
        for(const j of [-1,1]){
          part('jewel','lit',s*6.6,52+j*6.53,9.03,1.08,1.09,.47,0xffcf6f)
          box('gold',s*4.9,52+j*4.94,8.26,5.08,.19,.38,0xffffff,0,0,-s*j*pi/4)
        }
      }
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
    entrance(16.66,6.58,7.95)
    for(const y of [10.07,15.38,28.78]){
      band(0,y,16.8,14.47,.86,cream,.34)
      band(0,y-.25,16.72,14.42,.58,bronze,.11)
      for(let k=-8;k<=8;k++)box('stone',k*.824,y-.54,16.78,.32,.59,.57,trim)
    }
    for(let i=0;i<32;i++){
      const a=tau*i/32
      box('stone',Math.cos(a)*6.24,22+Math.sin(a)*6.24,16.73,.53,1.23,.59,i%2?cream:trim,0,0,a)
      if(i%2===0)part('jewel','gold',Math.cos(a)*5.9,22+Math.sin(a)*5.9,17.11,.36,.46,.31)
    }
    for(const side of [-1,1]){
      for(const x of [7.3,14.7]){
        paintLight(2,pos(x*side,0,18.45),3.34,3.1,1)
        for(let j=0;j<3;j++){
          const h=10-j*2.42
          box('stone',x*side,h/2,18.24+j*.36,1.52-j*.23,h,.91,cream)
          band(x*side,h,18.31+j*.36,1.77-j*.23,1.13,trim,.33)
        }
      }
      paintLight(0,pos(side*11,0,19),4.23,6,.6)
      for(const z of [-7,-3,1,5,9])paintLight(2,pos(side*16,0,z),3.5,1.84,.97)
      for(let i=0;i<2;i++){
        const x=side*(3.51+i*2.54),h=34.64-i*3.4
        box('stone',x,(h+29)*.5,16.81,.59,h-29,.6,trim)
        finial(x,h,16.8,1.08,3.31)
      }
    }
    aura(0,22,17.42,0xffac6f,16,.19)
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
      // A lit arcade underneath the crown of each keep.
      for(let n=-2;n<=2;n++)place(x,30+h,z,n*.58,()=>{
        plane('window',0,-3.18,w*.51,1.29,3.46,n===0||i%3?0xffce82:0x625775)
        if(n%2===0)plane('window',0,-8.72,w*.51,1.03,3.74,0xffd8ae)
        if(n===0)plane('window',0,-14.2,w*.51,1,2.7)
        box('stone',-w*.14,-2.91,w*.476,.47,4.1,.48,trim)
      })
      cyl('stone',x,30+h-5.57,z,w+.68,.62,cream)
      cyl('gold',x,30+h-5.19,z,w+.56,.18)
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
        box('stone',14+X,y+.92,z+s*2.94,.737,.18,.56,cream,0,0,angle)
        const post=i%4===0
        const width=post?.5:.23,depth=z+s*2.94
        box('stone',14+X,y+.46,depth,width,.91,width,trim)
        for(const sign of [-1,1])detail(14+X,y+.465+sign*.305,depth,width+.105,.125,width+.105,0x8f7e6f)
        if(post){
          detail(14+X,y+1.07,depth,.62,.155,.62,0x92816f,angle)
          part('pyramid','gold',14+X,y+1.19,depth,.43,.16,.43)
        }else{
          detail(14+X,y+.47,depth,.307,.117,.307,0x847262)
        }
        detail(14+X,y-H+.19,z+s*3.21,.724,.42,.24,i%2?trim:cream,Math.atan(-.08*X))
        if(i===0){
          part('jewel','gold',14,y-.17,z+s*3.4,.86,1.27,.27)
          paintLight(2,pos(14,0,depth),3.45,2.4,.46)
        }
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
    for(const side of [-1,1])place(0,0,0,side<0?pi:0,()=>{
      for(let j=0;j<19;j++){
        const a=(j+.5)*pi/19
        const key=j===9
        box('stone',4.41*Math.cos(a),4+4.41*Math.sin(a),2.5,key?1.24:.89,.75,key?.6:.27,j%2?trim:cream,0,0,a)
        if(key)part('jewel','gold',0,8.43,2.87,.56,.96,.27)
      }
      for(let j=-3;j<=3;j++)detail(j*1.04+.5,9.67,2.51,.13,1.57,.29,trim)
      for(const x of [-4.41,4.41]){
        box('stone',x,2,2.52,.72,4,.45,cream)
        band(x,4.06,2.58,1.2,.9,cream,.41)
        lantern(x,3.42,3.04)
        aura(x,3.46,3.16,0xffac50,4.44,.55)
        paintLight(0,pos(x,0,3),4.12,4.12,.86)
        paintLight(2,pos(x,0,2.5),2.88,2.88,.92)
      }
    })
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
  // The orbit camera can approach a bridge from the water, below the parapet.
  if(cam)for(const b of bridges){
    const dz=Math.abs(b-z),local=x-bend(b)
    if(dz>3.29+r||Math.abs(local-14)>9+r)continue
    const top=bridgeHeight(local)+(dz>2.59-r?1.29:0)
    if(height<top+.12)return false
  }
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
  signs.forEach((name,i)=>mats['shop'+i]=simple(0xffffff,{map:paint(768,144,(c,line,ring)=>{
    c.fillStyle=['#251623','#102725','#172039','#41211a','#302035'][i];c.fillRect(0,0,768,144)
    c.strokeStyle='#dda15d';c.lineWidth=6;c.strokeRect(6,6,756,132)
    c.lineWidth=2;c.strokeRect(15,15,738,114)
    c.fillStyle='#ffdb8d';c.font='bold 68px serif';c.textAlign='center';c.fillText(name,384,96,458)
    for(const x of [91,677]){
      c.save();c.translate(x,72)
      for(let j=0;j<4;j++){
        line('M0 0Q-32 -48 0 -29Q32 -48 0 0L0 -48','#d8a362',3)
        c.rotate(pi/2)
      }
      ring(0,0,10,'#f7d389',4,'#e3a745')
      c.restore()
    }
  })}))
  // One instanced camera-facing quad batch for the lamps, including the mirror pass.
  mats.haze=simple(0xffffff,{map:halo,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})
  mats.haze.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=modelViewMatrix*instanceMatrix[3];
      float size=length(instanceMatrix[0].xyz);
      mvPosition.xy+=position.xy*size;
      mvPosition.z+=.47;
      gl_Position=projectionMatrix*mvPosition;
    `)
  }
  mats.shadow=simple(0x03010c,{map:halo,transparent:true,depthWrite:false,opacity:.98})
  mats.lightpool=simple(0xff9b35,{map:halo,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.32})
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
  if(Math.floor(t*4)!==lastTick){turnClock(t);lastTick=Math.floor(t*4)}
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
  scene.userData.jewel.rotation.y=t
  scene.userData.jewel.position.y=6.76+.16*Math.sin(1.6*t)
}
