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

export function actionSound(kind,tier){
  if(context?.state!=='running')return
  if(['hit','clear','finish','double'].includes(kind)){
    const note=kind==='hit'?587:kind==='double'?880:784
    bell(note,0)
    if(kind==='finish'){bell(988,.14);bell(1175,.29);bell(1568,.45)}
    return
  }
  const tone=context.createOscillator(),gain=context.createGain(),t=context.currentTime
  const duration=kind==='impact'?.42:.19
  const freq={jump:330,land:105,swing:440+tier*95,dash:310,dive:650,impact:152}[kind]||220
  tone.type=kind==='swing'?'triangle':'sine'
  tone.frequency.setValueAtTime(freq,t)
  tone.frequency.exponentialRampToValueAtTime(kind==='jump'?640:kind==='impact'?31:64,t+duration)
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.075,t+.013)
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
  tone.connect(gain).connect(master);tone.start(t);tone.stop(t+duration)
}
