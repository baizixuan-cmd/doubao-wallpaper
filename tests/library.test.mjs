import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {catalog,mediaServer} from '../library.mjs'

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'doubao-test-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  function write(name,data){
    const file=path.join(dir,name)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,typeof data==='string'?data:JSON.stringify(data))
    return file
  }
  return {dir,write}
}

test('工坊项目异常时保留正常项目和本地文件',t=>{
  const {dir,write}=fixture(t)
  const image=write('本地/风景.jpg','image')
  write('1/project.json',{file:'movie.mp4',type:'Video',title:'视频'})
  write('1/movie.mp4','movie')
  write('2/project.json','{')
  write('3/project.json',{file:'missing.mp4',type:'video'})
  write('4/project.json',{type:'scene'})
  write('5/project.json',{file:'../本地/风景.jpg',type:'image'})
  const items=catalog([image,dir],[image])
  assert.deepEqual([...items.values()].map(x=>x.kind).sort(),['image','scene','video'])
})

test('皮肤包焦点、配色与中文文件名',t=>{
  const {write}=fixture(t)
  write('主题/背景.png','image')
  const file=write('主题/theme.json',{name:'暖霞',background:{image:'背景.png',focusX:0.3,focusY:0.7},colors:{accent:'#ab1234'}})
  const [item]=catalog([],[file]).values()
  assert.equal(item.title,'暖霞')
  assert.deepEqual(item.theme,{x:0.3,y:0.7,accent:'#ab1234'})
})

test('本机媒体服务支持按段读取、尾部读取与 HEAD',async t=>{
  const {write}=fixture(t)
  const items=catalog([],[write('片段.mp4','0123456789')])
  const {server,list}=await mediaServer(()=>items)
  t.after(()=>{server.close();server.closeAllConnections()})
  assert.equal(server.address().address,'127.0.0.1')
  const [{src}]=list()
  const head=await fetch(src,{method:'HEAD'})
  assert.equal(head.headers.get('content-length'),'10')
  assert.equal(await head.text(),'')
  for(const [range,expected] of [['1-3','123'],['8-','89'],['-3','789'],['8-30','89']]){
    const response=await fetch(src,{headers:{Range:'bytes='+range}})
    assert.equal(response.status,206)
    assert.equal(await response.text(),expected)
  }
  const invalid=await fetch(src,{headers:{Range:'bytes=20-'}})
  assert.equal(invalid.status,416)
  assert.equal((await fetch(src.replace(/\/[a-f0-9-]{36}\//,'/missing/'))).status,404)
})
