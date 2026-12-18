import * as T from 'three'

// One shared, linear irradiance map for stationary light sources. The channels
// represent lanterns, shopfronts, uplights and contact darkening respectively.
// Draw in world coordinates, including the west terrace.
const side=512,scale=side/224
const pixels=new Uint8Array(side*side*4)
const field=new T.DataTexture(pixels,side,side,T.RGBAFormat)
field.minFilter=field.magFilter=T.LinearFilter
field.needsUpdate=true
export function paintLight(channel,p,rx,rz,intensity,angle=0){
  const cx=(p.x+112)*scale-.5,cz=(p.z+132)*scale-.5
  const radius=Math.ceil(Math.max(rx,rz)*scale)
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let j=Math.max(0,Math.floor(cz-radius));j<=Math.min(side-1,cz+radius);j++){
    for(let i=Math.max(0,Math.floor(cx-radius));i<=Math.min(side-1,cx+radius);i++){
      const x=i-cx,z=j-cz
      const q=((x*c-z*s)/(rx*scale))**2+((x*s+z*c)/(rz*scale))**2
      if(q>=1)continue
      const k=(j*side+i)*4+channel
      pixels[k]=Math.min(255,pixels[k]+Math.round(255*intensity*(1-q)**2))
    }
  }
}
const lightCode=`
  vec4 field=texture2D(lightField,(architecturalPosition.xz+vec2(112.,132.))/224.);
  float height=max(0.,architecturalPosition.y-clamp((-architecturalPosition.x-45.)*.28,0.,4.2));
  float contact=field.a*(1.-smoothstep(.0,1.6,height));
  float lantern=field.r*(1.-smoothstep(1.8,7.6,abs(height-3.25)));
  float shop=field.g*(1.-smoothstep(.8,4.8,abs(height-1.8)));
  float wash=field.b*(1.-smoothstep(2.,24.,height));
`
export function illuminate(shader,street=false){
  shader.uniforms.lightField={value:field}
  shader.vertexShader='varying vec3 architecturalPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    vec4 location=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      location=instanceMatrix*location;
    #endif
    architecturalPosition=(modelMatrix*location).xyz;
  `)
  shader.fragmentShader='varying vec3 architecturalPosition; uniform sampler2D lightField;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    ${lightCode}
    vec3 tungsten=vec3(1.,.405,.117)*(lantern*.78+shop*1.12+wash*1.67);
    outgoingLight*=1.-contact*.68;
    outgoingLight+=diffuseColor.rgb*tungsten*${street?'1.85':'.83'}*(1.-contact*.65);
    ${street?'outgoingLight+=vec3(.065,.022,.005)*pow(lantern+shop*.67,2.)*(1.-contact);':''}
    #include <opaque_fragment>
  `)
}

// Add wear around the base, recessed bays and the underside of cornices.
// Derive dimensions from each instance so these stay aligned across different plots.
export function stonework(shader,material){
  const facade=material==='stone'||material==='stucco'
  const timber=material==='stucco'
  shader.vertexShader='varying vec3 localBay; varying vec3 sectionSize;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    localBay=position;
    sectionSize=vec3(1.);
    #ifdef USE_INSTANCING
    sectionSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    #endif
  `)
  shader.fragmentShader='varying vec3 localBay; varying vec3 sectionSize;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float vertical=1.-step(.499,abs(localBay.y));
    float upper=(.5-localBay.y)*sectionSize.y;
    float lower=(.5+localBay.y)*sectionSize.y;
    float cavity=vertical*(.45*(1.-smoothstep(.0,.55,upper))+.31*(1.-smoothstep(.0,.53,lower)));
    ${facade?`
      vec2 drift=architecturalPosition.xz+architecturalPosition.zx*.31;
      vec3 weather=texture2D(map,vec2(drift.x+drift.y,architecturalPosition.y*.38)*.17).rgb;
      float damp=(1.-smoothstep(.06,1.7,architecturalPosition.y+weather.g*.57));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.4,.44,.39),damp);
      diffuseColor.rgb*=.82+.38*weather.g;
      // Floor pitch and bay count match the street houses.
      if(sectionSize.x>8.8 && sectionSize.x<12.6 && sectionSize.z>8.7 && sectionSize.z<12.){
        float bayCount=floor((sectionSize.x-.22)/2.28);
        float width=(sectionSize.x-.22)/bayCount;
        vec2 bay=vec2(abs(fract(localBay.x*bayCount)-.5)*width,abs(mod(lower,3.42)-1.64));
        vec2 opening=max(bay-vec2(.62,1.03),0.);
        float ao=1.-smoothstep(.035,.33,length(opening));
        cavity+=vertical*(.53*ao+.26*(1.-smoothstep(.02,.42,mod(upper,3.42))))*step(.49,abs(localBay.z));
        ${timber?'cavity+=.25*(1.-smoothstep(.0,.2,width*.5-bay.x))*vertical;':''}
      }
    `:''}
    diffuseColor.rgb*=1.-clamp(cavity,0.,.76);
  `)
  illuminate(shader)
}
