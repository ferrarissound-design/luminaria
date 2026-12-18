let context,wind,master,bellTime=0,enabled=false,bank,loading
// Mono MP3 sprite. Each 800 ms slot includes a short decay and a silent guard.
const slot={double:8,dash:11,dive:12,impact:13,alert:14,hurt:15}
const alternates={jump:6,land:9,wound:3}
const takes=new Map()

export function prepareSounds(){
  if(bank||loading)return
  loading=loadBank().catch(error=>{
    loading=null
    console.warn('Action sounds unavailable',error)
  })
}
async function loadBank(){
  const response=await fetch(window.luminariaAssets?.actions||'./action-v1.mp3')
  if(!response.ok)throw Error('Could not fetch action sounds')
  const bytes=await response.arrayBuffer()
  // Prepare the short samples in parallel with the city, before audio unlock.
  const decoder=context||new OfflineAudioContext(1,1,44100)
  bank=await decoder.decodeAudioData(bytes)
}
function bell(hz,delay){
  for(let [ratio,level] of [[1,.056],[2.01,.013],[2.74,.009],[4.1,.004]]){
    const oscillator=context.createOscillator(),amp=context.createGain(),at=context.currentTime+delay
    oscillator.frequency.value=hz*ratio
    amp.gain.setValueAtTime(.00001,at)
    amp.gain.exponentialRampToValueAtTime(level,at+.045)
    amp.gain.exponentialRampToValueAtTime(.00001,at+7/Math.sqrt(ratio))
    oscillator.connect(amp).connect(master)
    oscillator.start(at);oscillator.stop(at+7)
  }
}
// A breathy rising rumble for the pool, a short guttural bark before a leap.
// Generate both once at sound unlock. Irregular vocal pulses excite two resonances.
function houndVoice(bark){
  const rate=24000,length=bark?.42:.93
  const buffer=context.createBuffer(1,Math.floor(rate*length),rate)
  const data=buffer.getChannelData(0)
  let phase=0,rumble=0,breath=0
  for(let i=0;i<data.length;i++){
    const t=i/rate,u=t/length
    const hz=(bark?119-62*u:49+27*u)+6*Math.sin(72*t)+3*Math.sin(131*t)
    phase=(phase+hz/rate)%1
    const noise=Math.random()*2-1
    breath+=.23*(noise-breath)
    rumble+=.062*(noise-rumble)
    const pulse=phase/hz
    const grain=Math.exp(-pulse*245)*(Math.sin(1900*pulse)+.44*Math.sin(4300*pulse))
    const env=Math.sin(Math.PI*u)**.65*(bark?1.36-u:.84)
    data[i]=env*(.45*grain+rumble*1.27+.36*breath*(.4+Math.sin(phase*6.28)))
  }
  return buffer
}
let awakening,snarl
export function sound(on){
  if(!context){
    context=new AudioContext({latencyHint:'interactive'})
    awakening=houndVoice(false);snarl=houndVoice(true)
    master=context.createGain()
    const limiter=context.createDynamicsCompressor()
    limiter.threshold.value=-6;limiter.knee.value=5;limiter.ratio.value=9
    limiter.attack.value=.002;limiter.release.value=.13
    master.connect(limiter).connect(context.destination)
    let src=context.createBufferSource(),buffer=context.createBuffer(1,context.sampleRate*5,context.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()-.5
    src.buffer=buffer;src.loop=true
    wind=context.createBiquadFilter();wind.type='lowpass';wind.frequency.value=420
    const amp=context.createGain();amp.gain.value=.19
    src.connect(wind).connect(amp).connect(master);src.start()
  }
  enabled=on
  if(on){
    context.resume();prepareSounds()
    bellTime=context.currentTime+1.2
  }else{
    for(const source of voices)source.stop()
    voices.clear();context.suspend()
  }
}
export function ambience(x,z){
  if(!enabled||context?.state!=='running')return
  const t=context.currentTime
  const water=Math.min(Math.hypot(x+4,z-19),Math.abs(x-14))
  wind.frequency.setTargetAtTime(315+90*Math.sin(t*.36)+1250/(1+water*.3),t,.3)
  if(t>=bellTime){
    bell(293.66,0);bell(t<5?440:369.99,2.3);bell(220,5.1)
    bellTime=t+35
  }
}

const voices=new Set()
let swingGain
function take(kind,tier){
  if(kind==='swing')return tier-1
  if(kind==='swipe')return 0
  if(kind==='kill')return 5
  if(kind in alternates){
    const next=1-(takes.get(kind)??1)
    takes.set(kind,next)
    return alternates[kind]+next
  }
  return slot[kind]
}
export function actionSound(kind,tier,strength=1){
  if(enabled&&context?.state==='running'){
    if(kind==='perfect'){bell(880,0);bell(1318.51,.09);return}
    if(kind==='counter'){bell(659.26,0);return}
    if(kind==='fragment'||kind==='crown'){
      const notes=kind==='crown'?[293.66,440,587.33,739.99,880,1174.66]:[440,659.26,880]
      notes.forEach((hz,i)=>bell(hz,i*.14))
      return
    }
  }
  if(!enabled||!bank||!context||context.state==='suspended')return
  const voice=kind==='awaken'?awakening:kind==='snarl'?snarl:null
  const index=voice?0:take(kind,tier)
  if(index===undefined||voices.size>=18)return
  const now=context.currentTime
  if(swingGain&&['dash','jump','swing'].includes(kind)){
    swingGain.gain.setTargetAtTime(0,now,.023)
    swingGain=null
  }
  const source=context.createBufferSource(),gain=context.createGain()
  source.buffer=voice||bank
  source.playbackRate.value=(kind==='swipe'?.82:1)*(.976+Math.random()*.048)
  gain.gain.value=.58*strength
  source.connect(gain)
  if(kind==='swing'&&context.createStereoPanner){
    // Follow the direction of the blade without hard-panning the close sound.
    const pan=context.createStereoPanner(),side=tier===2?-1:1
    pan.pan.setValueAtTime(.37*side,now+.04)
    pan.pan.linearRampToValueAtTime(-.37*side,now+(tier===3?.37:.26))
    gain.connect(pan).connect(master)
    swingGain=gain
  }else gain.connect(master)
  voices.add(source)
  source.onended=()=>{voices.delete(source);if(swingGain===gain)swingGain=null}
  if(voice)source.start(now)
  else source.start(now,index*.8,.776)
}
