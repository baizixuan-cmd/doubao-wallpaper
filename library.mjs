import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import {randomUUID,createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'

export const mime={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.png':'image/png','.webp':'image/webp','.avif':'image/avif','.mp4':'video/mp4','.webm':'video/webm','.m4v':'video/mp4'}
const ext=f=>path.extname(f).toLowerCase()
const json=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
function within(dir,name){
  const f=fs.realpathSync(path.resolve(dir,name))
  const rel=path.relative(fs.realpathSync(dir),f)
  if(rel.startsWith('..')||path.isAbsolute(rel)||!fs.statSync(f).isFile())throw Error('文件超出项目范围')
  return f
}
export function libraries(){
  let steam=path.join(process.env['ProgramFiles(x86)'] || process.env.ProgramFiles || 'C:/Program Files (x86)','Steam')
  try{steam=execFileSync('powershell.exe',['-NoProfile','-Command','[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ItemPropertyValue -ErrorAction Stop HKCU:\\Software\\Valve\\Steam SteamPath'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim()||steam}catch{}
  const roots=new Set([path.resolve(steam)])
  try{for(const m of fs.readFileSync(path.join(steam,'steamapps/libraryfolders.vdf'),'utf8').matchAll(/"path"\s+"([^"]+)"/gi))roots.add(path.resolve(m[1].replaceAll('\\\\','\\')))}catch{}
  return [...roots].map(p=>path.join(p,'steamapps/workshop/content/431960'))
}
export function catalog(roots,local=[]){
  const items=new Map()
  function add(file,title,preview,kind,theme){
    const id=createHash('sha256').update(file).digest('hex').slice(0,20)
    items.set(id,{id,file,title:String(title||path.basename(file)),preview,kind,theme})
  }
  for(const root of roots){
    let names
    try{names=fs.readdirSync(root)}catch{continue}
    for(const name of names){
      if(!/^\d+$/.test(name))continue
      try{
        const dir=path.join(root,name), p=json(within(dir,'project.json'))
        let preview
        try{preview=within(dir,p.preview)}catch{}
        let kind=String(p.type).toLowerCase()
        let f=dir
        if(kind!=='scene'){
          f=within(dir,p.file)
          if(!mime[ext(f)] && !(kind==='web'&&ext(f)==='.html'))continue
          if(mime[ext(f)])kind=mime[ext(f)].split('/')[0]
        }
        add(f,p.title,preview,kind)
      }catch{}
    }
  }
  for(const input of local)try{
    let file=fs.realpathSync(input),theme,title
    if(path.basename(file).toLowerCase()==='theme.json'){
      const p=json(file),dir=path.dirname(file)
      file=within(dir,p.background.image)
      title=p.name
      theme={x:p.background.focusX,y:p.background.focusY,accent:p.colors?.accent}
    }
    const kind=mime[ext(file)]?.split('/')[0]
    if(kind)add(file,title,kind==='image'?file:null,kind,theme)
  }catch{}
  return items
}
const webMime={...mime,'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'}
export function mediaServer(getItems){
  const key=randomUUID()
  const server=http.createServer((req,res)=>{
    const fail=code=>res.writeHead(code).end()
    try{
      const [,token,id,role,...rest]=req.url.split('?')[0].split('/')
      const item=getItems().get(id)
      if(token!==key||!item||!['GET','HEAD'].includes(req.method))return fail(404)
      let file=role==='preview'?item.preview:role==='file'?item.file:null
      const web=role==='web'&&item.kind==='web'
      if(web){
        file=within(path.dirname(item.file),decodeURIComponent(rest.join('/')))
        res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; base-uri 'none'; form-action 'none'")
        res.setHeader('Referrer-Policy','no-referrer')
      }
      const type=file&&(web?webMime:mime)[ext(file)]
      if(!type)return fail(404)
      const size=fs.statSync(file).size
      let start=0,end=size-1
      const range=req.headers.range
      if(range){
        const m=/^bytes=(\d*)-(\d*)$/.exec(range)
        if(!m||(!m[1]&&!m[2]))return fail(416)
        if(!m[1])start=Math.max(0,size-Number(m[2]))
        else {start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]))}
        if(start>end)return fail(416)
        res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`)
      }
      res.writeHead(range?206:200,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':end-start+1,'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=120'})
      if(req.method==='HEAD'||!size)return res.end()
      const stream=fs.createReadStream(file,{start,end})
      stream.on('error',()=>res.destroy()).pipe(res)
      res.on('close',()=>stream.destroy())
    }catch{fail(404)}
  })
  return new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',()=>{
    const base='http://127.0.0.1:'+server.address().port+'/'+key+'/'
    resolve({server,list:()=>[...getItems().values()].map(({id,title,kind,file,preview,theme})=>({
      id,title,kind,theme,preview:preview?base+id+'/preview':null,
      src:base+id+(kind==='web'?'/web/'+encodeURIComponent(path.basename(file)):'/file')
    }))})
  }))
}
