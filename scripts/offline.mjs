import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
const read=name=>readFileSync('dist/'+name)
const data=(name,mime)=>'data:'+mime+';base64,'+read(name).toString('base64')
const assets={hound:data('ShadowHound_Lite.glb','model/gltf-binary'),actions:data('action-v1.mp3','audio/mpeg'),ashguard:data('Ashguard_Lite.glb','model/gltf-binary'),model:data('Vesper_Slim.glb','model/gltf-binary')}
for(const dir of ['art','compat']){
  for(const f of readdirSync('dist/'+dir)){
    if(f.endsWith('.webp'))assets[f.slice(0,-5)]=data(dir+'/'+f,'image/webp')
  }
}
let page=read('index.html').toString()
page=page.replace(/<link rel="stylesheet"[^>]+href="\.\/([^"]+)">/,(_,path)=>'<style>'+read(path)+'</style>')
page=page.replace(/<script type="module"[^>]+src="\.\/([^"]+)"><\/script>/,(_,path)=>
  '<script>window.luminariaAssets='+JSON.stringify(assets)+'</script><script type="module">'+
  read(path).toString().replace(/<\/script/gi,'<\\/script')+'</script>')
page=page.replaceAll('./star.svg',data('star.svg','image/svg+xml'))
page=page.replace('./apple-touch-icon.png',data('apple-touch-icon.png','image/png'))
for(const name of ['ashguard-portrait','ashguard-city']){
  page=page.replace('./compat/'+name+'.jpg',data('compat/'+name+'.jpg','image/jpeg'))
}
writeFileSync('Luminaria.html',page)
