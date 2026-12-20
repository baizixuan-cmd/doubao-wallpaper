import fs from 'node:fs'
import path from 'node:path'
import {execFile,spawn,execFileSync} from 'node:child_process'
import {format,promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {randomInt} from 'node:crypto'
import {catalog,libraries,mediaServer} from './library.mjs'

function logMessage(...args){
  try{fs.appendFileSync(new URL('./launcher.log',import.meta.url),new Date().toISOString()+' '+format(...args)+'\n')}catch{}
}
for(const key of ['log','warn','error']){
  const print=console[key].bind(console)
  console[key]=(...args)=>{print(...args);logMessage(...args)}
}
process.on('uncaughtExceptionMonitor',logMessage)

const app=path.join(process.env.LOCALAPPDATA,'Doubao','Application','Doubao.exe')
const data=path.join(process.env.LOCALAPPDATA,'DoubaoWallpaper')
const config=path.join(data,'settings.json')
fs.mkdirSync(data,{recursive:true})
const panel=fs.readFileSync(new URL('./panel.js',import.meta.url),'utf8')
let local=[],state={}
if(fs.existsSync(config)){
  try{
    const cfg=JSON.parse(fs.readFileSync(config,'utf8'))
    if(!Array.isArray(cfg?.local)||!cfg.state||typeof cfg.state!=='object'||Array.isArray(cfg.state))throw Error()
    local=cfg.local.filter(file=>typeof file==='string'&&path.isAbsolute(file))
    state=cfg.state
    if(!Array.isArray(state.queue))state.queue=[]
  }catch{console.warn('设置文件损坏，将使用默认值')}
}
function save(){
  fs.writeFileSync(config+'.tmp',JSON.stringify({local,state},null,2))
  fs.renameSync(config+'.tmp',config)
}
function running(){
  return /Doubao\.exe/i.test(execFileSync('tasklist',['/FI','IMAGENAME eq Doubao.exe','/NH'],{windowsHide:true}).toString())
}
const port=randomInt(20000,48000)
const roots=libraries()
let items=catalog(roots,local)
const media=await mediaServer(()=>items)
let list=media.list(),version=1
function refresh(){
  const fresh=catalog(roots,local),next=[...fresh.keys()].join(',')
  if(next!==[...items.keys()].join(',')){
    items=fresh;list=media.list();version++
  }
}
let choosing=false
async function choose(cdp){
  if(choosing)return
  choosing=true
  try{
    const script=`[Console]::OutputEncoding=[Text.Encoding]::UTF8
    Add-Type -AssemblyName System.Windows.Forms
    $picker=New-Object System.Windows.Forms.OpenFileDialog
    $picker.Filter='Wallpaper|*.jpg;*.jpeg;*.png;*.avif;*.webp;*.gif;*.mp4;*.m4v;*.webm;theme.json'
    if($picker.ShowDialog() -eq 'OK'){$picker.FileName}`
    const {stdout}=await promisify(execFile)('powershell.exe',['-NoProfile','-STA','-Command',script],{windowsHide:true})
    const file=stdout.trim()
    const id=file&&catalog([],[file]).keys().next().value
    if(id){
      local=[...new Set([...local,file])]
      refresh();save()
    }
    await cdp.eval('window.__dbWallpaper?.refresh('+JSON.stringify(list)+','+JSON.stringify(id||null)+','+JSON.stringify(id?'':file?'不支持此文件或主题包':'已取消')+')')
  }catch(e){console.warn('文件选择失败',e.message)}
  finally{choosing=false}
}

async function connect(target){
  const url=new URL(target.webSocketDebuggerUrl)
  if(url.host!=='127.0.0.1:'+port||url.protocol!=='ws:')throw Error('调试地址不匹配')
  const ws=new WebSocket(url)
  await new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(Error('连接超时')),4500)
    ws.onopen=()=>{clearTimeout(t);resolve()}
    ws.onerror=()=>{clearTimeout(t);reject(Error('无法连接豆包'))}
  })
  const pending=new Map()
  let seq=0
  ws.onmessage=event=>{
    const msg=JSON.parse(event.data)
    pending.get(msg.id)?.(msg)
  }
  return {close:()=>ws.close(),eval:expression=>new Promise((resolve,reject)=>{
    const id=++seq
    const t=setTimeout(()=>{pending.delete(id);reject(Error('页面无响应'))},5000)
    pending.set(id,msg=>{
      pending.delete(id);clearTimeout(t)
      const err=msg.error?.message||msg.result?.exceptionDetails?.exception?.description
      if(err)reject(Error(err.slice(0,240)))
      else resolve(msg.result.result.value)
    })
    ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))
  })}
}
const chat=/^doubao:\/\/doubao-chat\/(?:chat\/?|chat\/[^/?#]+)?(?:[?#].*)?$/i
async function targets(){
  const response=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1800),redirect:'error'})
  return (await response.json()).filter(t=>t.type==='page'&&chat.test(t.url))
}
async function run(){
  if(typeof WebSocket!=='function')throw Error('需要支持 WebSocket 的 Node.js 22.4 或更高版本')
  if(!fs.existsSync(app))throw Error('找不到豆包桌面客户端 '+app)
  console.log('已发现 '+items.size+' 个壁纸项目。主题运行时请保留此窗口，Ctrl+C 可停止。')
  if(process.argv.includes('--check')){
    console.log('自检通过，已找到豆包客户端，媒体服务正常。豆包当前'+(running()?'正在运行':'未运行')+'。自检不会启动客户端。')
    return
  }
  if(running()){
    if(process.argv.includes('--shortcut'))throw Error('豆包已在运行，请先从托盘退出。')
    console.log('请先保存工作，从系统托盘完全退出豆包。退出后会自动以主题模式重新打开。')
    while(running())await delay(1800)
  }
  console.log('正在启动豆包，本次会话使用本机调试端口 '+port+'。')
  const child=spawn(app,['--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port],{stdio:'ignore',detached:true})
  await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject)})
  child.unref()
  let attached,cdp,lastScan=Date.now(),seen=0,hadPage=false,fail=0
  process.on('SIGINT',async()=>{
    try{await cdp?.eval('window.__dbWallpaper?.destroy()')}catch{}
    process.exit()
  })
  while(true){
    try{
      const pages=await targets()
      const page=pages.find(p=>p.id===attached)||pages[0]
      if(!page)throw Error('调试接口已开，等待豆包聊天主页')
      if(attached!==page.id){
        cdp?.close()
        cdp=await connect(page);attached=page.id
      }
      if(Date.now()-lastScan>30000){refresh();lastScan=Date.now()}
      const status=await cdp.eval('window.__dbWallpaper?.poll()')
      if(!status){
        const result=await cdp.eval('('+panel+')('+JSON.stringify(list)+','+JSON.stringify(state)+')')
        if(result==='mounted'){
          console.log('已连接豆包聊天页，右下角可打开「壁纸」。')
          hadPage=true;seen=version
        }
      }else{
        if(status.state){state=status.state;save()}
        if(status.pick)void choose(cdp)
        if(status.report)console.log(status.report)
        if(seen!==version){await cdp.eval('window.__dbWallpaper.refresh('+JSON.stringify(list)+')');seen=version}
      }
      fail=0
    }catch(e){
      cdp?.close();cdp=null;attached=null
      if(++fail%8===0){
        if(!running()){
          if(hadPage)return
          if(fail>=16)throw Error('豆包启动后已退出，请检查客户端安装。')
        }
        console.warn(e.message)
      }
      if(!hadPage&&fail>=40)throw Error('未能加载主题。请检查豆包版本或调试端口是否可用。原客户端可继续使用。')
    }
    await delay(900)
  }
}
try{await run()}catch(e){console.error(e.message);process.exitCode=1}
finally{media.server.close();media.server.closeAllConnections()}
