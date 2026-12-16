let context,wind,master,bellTime=0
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
export function sound(on){
  if(!context){
    context=new AudioContext()
    master=context.createGain();master.connect(context.destination)
    let src=context.createBufferSource(),buffer=context.createBuffer(1,context.sampleRate*5,context.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()-.5
    src.buffer=buffer;src.loop=true
    wind=context.createBiquadFilter();wind.type='lowpass';wind.frequency.value=420
    const amp=context.createGain();amp.gain.value=.19
    src.connect(wind).connect(amp).connect(master);src.start()
  }
  if(on){context.resume();bellTime=0}else context.suspend()
}
export function ambience(x,z){
  if(context?.state!=='running')return
  const t=context.currentTime
  const water=Math.min(Math.hypot(x+4,z-19),Math.abs(x-14))
  wind.frequency.setTargetAtTime(315+90*Math.sin(t*.36)+1250/(1+water*.3),t,.3)
  if(t>=bellTime){
    bell(293.66,0);bell(t<5?440:369.99,2.3);bell(220,5.1)
    bellTime=t+35
  }
}
