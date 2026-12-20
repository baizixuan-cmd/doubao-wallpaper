import {catalog,libraries,mediaServer} from './library.mjs'
import fs from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import path from 'node:path'
const items=catalog(libraries())
const {server,list}=await mediaServer(()=>items)
try{
  const v=list().find(i=>i.kind==='video')
  if(v){
    const r=await fetch(v.src,{headers:{Range:'bytes=1-16'}})
    assert.equal(r.status,206)
    assert.equal((await r.arrayBuffer()).byteLength,16)
    assert.equal((await fetch(v.src.replace('/file','/wrong'))).status,404)
    console.log('PASS video range')
  }
  for(const item of list()){
    if(item.preview)assert.equal((await fetch(item.preview,{method:'HEAD'})).status,200)
    if(item.kind==='scene')assert.equal((await fetch(item.src)).status,404)
    else assert.equal((await fetch(item.src,{method:'HEAD'})).status,200)
  }
  console.log('PASS library',items.size)
  fs.mkdirSync('.test',{recursive:true})
  const page=path.resolve('.test/test.html')
  const html=`<!doctype html><meta charset=utf-8><style>body{margin:0}main{background:white;height:100vh}.greeting-text-test::after{content:"";display:block;position:absolute;background:black}</style><main><div class="greeting-text-test"></div><form><textarea></textarea></form></main><output id="result"></output>
  <script src="../panel.js"></script><script>
  const result=document.getElementById('result')
  try{
    const assert=(c,m)=>{if(!c)throw Error(m)}
    const entries=${JSON.stringify(list()).replaceAll('<','\\u003c')}
    const sidebar=document.createElement('aside')
    sidebar.style.cssText='position:fixed;left:0;top:0;width:220px;height:100vh'
    sidebar.innerHTML='<nav style="height:100%"><div style="height:80vh;background:black"></div></nav>'
    document.body.append(sidebar)
    const bar=document.createElement('header')
    bar.style.cssText='position:fixed;left:220px;right:0;top:0;height:60px;background:black'
    document.body.append(bar)
    mount(entries,{})
    assert(bar.matches('[data-db-clear]'),'top toolbar')
    assert(document.querySelectorAll('[data-db-glass]').length===1&&sidebar.matches('[data-db-glass]'),'one sidebar')
    assert(getComputedStyle(sidebar).borderRadius==='20px'&&!getComputedStyle(sidebar).boxShadow.includes('inset'),'rounded sidebar without outline')
    assert(getComputedStyle(sidebar).backdropFilter.includes('blur'),'frost')
    assert(getComputedStyle(sidebar.querySelector('div')).boxShadow==='none','no nested outlines')
    assert(getComputedStyle(document.querySelector('form')).boxShadow==='none','native input')
    const mask=()=>getComputedStyle(document.querySelector('.greeting-text-test'),'::after').display
    assert(mask()==='none','greeting mask')
    const root=document.querySelector('#db-wallpaper').shadowRoot
    const find=s=>root.querySelector(s)
    find('#toggle').click()
    assert(root.querySelectorAll('figure').length===entries.length+1,'count')
    assert(getComputedStyle(document.querySelector('main')).backgroundColor==='rgba(0, 0, 0, 0)','main')
    const slider=find('input[type=range]')
    slider.value=18;slider.oninput()
    assert(__dbWallpaper.poll().state.blur===18,'slider')
    find('figure input').click()
    assert(__dbWallpaper.poll().state.queue[0]==='rose','queue')
    find('footer button:last-child').click()
    assert(getComputedStyle(document.querySelector('main')).backgroundColor==='rgb(255, 255, 255)','restore')
    find('footer button:last-child').click()
    __dbWallpaper.destroy()
    assert(mask()==='block','restore greeting mask')
    assert(!document.querySelector('#db-wallpaper,[data-db-clear],[data-db-glass]'),'cleanup')
    result.textContent='PASS'
  }catch(e){result.textContent=e.stack}
  </script>`
  fs.writeFileSync(page,html)
  const {stdout}=await promisify(execFile)(path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),['--headless','--disable-gpu','--no-first-run','--user-data-dir='+path.resolve('.test/chrome'),'--dump-dom',pathToFileURL(page).href],{windowsHide:true,timeout:20000})
  assert.equal(stdout.match(/<output id="result">([\s\S]*?)<\/output>/)?.[1],'PASS')
  console.log('PASS panel')
  fs.writeFileSync(page,html.split('  const result=')[0]+'mount([],{})</script>')
  await promisify(execFile)(path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),['--headless','--disable-gpu','--no-first-run','--user-data-dir='+path.resolve('.test/chrome'),'--window-size=900,600','--screenshot='+path.resolve('.test/check.png'),pathToFileURL(page).href],{windowsHide:true,timeout:20000})
  await promisify(execFile)('python',['-c',"from PIL import Image; im=Image.open('.test/check.png'); a,b=im.getpixel((150,120)),im.getpixel((730,460)); assert a!=b and b[0]>b[1]+20,(a,b)"])
  console.log('PASS visible gradient')
  const fixture=html.split('  const result=')[0]
  fs.writeFileSync(page,fixture+`
    const sample=document.createElement('canvas')
    sample.width=200;sample.height=400
    const c=sample.getContext('2d')
    c.fillStyle='blue';c.fillRect(0,0,200,400)
    c.strokeStyle='lime';c.lineWidth=24;c.strokeRect(0,0,200,400)
    mount([{id:'sample',kind:'image',src:sample.toDataURL()}],{id:'sample',blur:0,dim:0,glass:0})
    </script>`)
  await promisify(execFile)(path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),['--headless','--disable-gpu','--no-first-run','--user-data-dir='+path.resolve('.test/chrome'),'--window-size=900,600','--screenshot='+path.resolve('.test/edges.png'),pathToFileURL(page).href],{windowsHide:true,timeout:20000})
  await promisify(execFile)('python',['-c',"from PIL import Image; im=Image.open('.test/edges.png'); points=[(450,4),(450,595),(305,300),(594,300)]; assert all(im.getpixel(p)[1]>220 for p in points); assert im.getpixel((450,300))[2]>220; assert im.getpixel((120,300))[2]>150"])
  console.log('PASS four edges and fill')
  if(v){
    const prefix=html.split('  const result=')[0]
    fs.writeFileSync(page,prefix+`
      mount([${JSON.stringify({...v,title:'Test'}).replaceAll('<','\\u003c')}],{id:'${v.id}'})
      const video=document.querySelector('#db-wallpaper').previousElementSibling.shadowRoot.querySelector('video')
      video.onloadeddata=()=>{
        const fit=document.querySelector('#db-wallpaper').shadowRoot.querySelector('label select')
        const ok=video.offsetWidth===innerWidth&&video.offsetHeight===innerHeight&&video.style.objectFit==='contain'&&video.nextSibling.width<=240
        fit.value='cover';fit.onchange()
        if(ok&&video.style.objectFit==='cover')document.querySelector('#result').textContent='decoded '+video.videoWidth
      }
      video.onerror=()=>document.querySelector('#result').textContent='error '+video.error.message
      </script>`)
    const {stdout:videoPage}=await promisify(execFile)(path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),['--headless','--disable-gpu','--no-first-run','--user-data-dir='+path.resolve('.test/chrome'),'--timeout=5000','--dump-dom',pathToFileURL(page).href],{windowsHide:true,timeout:15000})
    const decoded=videoPage.match(/<output id="result">([^<]*)/)[1]
    assert.match(decoded,/decoded [1-9]/)
    console.log('PASS video',decoded)
  }
}finally{server.close();server.closeAllConnections()}
