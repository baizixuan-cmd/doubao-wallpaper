function mount(items,saved){
  if(!document.body)return 'waiting'
  window.__dbWallpaper?.destroy()
  const state={id:'rose',fit:'contain',blur:3,dim:8,line:22,glass:55,minutes:0,shuffle:false,queue:[],enabled:true,paused:false,...saved}
  const host=document.createElement('div'),back=document.createElement('div'),css=document.createElement('style')
  host.id='db-wallpaper'
  host.style.cssText='position:fixed;right:14px;bottom:16px;z-index:2147483646'
  back.style.cssText='position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:-1'
  const root=host.attachShadow({mode:'open'})
  const bg=back.attachShadow({mode:'open'})
  document.body.append(back,host,css)
  function make(tag,parent,label){
    const el=document.createElement(tag)
    parent.append(el)
    if(label!=null)el.textContent=label
    return el
  }
  const style=make('style',root)
  style.textContent=`
  :host{all:initial;font:13px/1.5 "Microsoft YaHei",sans-serif;color:#392e32;--red:#a13949}
  *{box-sizing:border-box}button,select{font:inherit;color:inherit;background:#f3eeed;border:none;border-radius:9px;padding:7px 11px;cursor:pointer}
  button:hover,button.on{background:#f5dce0;color:var(--red)}button:disabled{opacity:.55;cursor:default}
  #toggle{float:right;background:var(--red);color:white;box-shadow:0 3px 14px #48112333;border-radius:24px}
  section{width:min(390px,94vw);max-height:calc(100vh - 88px);overflow:auto;background:#fffcfa;border:1px solid #eadedb;padding:18px;border-radius:19px;margin-bottom:10px;box-shadow:0 12px 54px #32101c33}
  header,nav,label,footer{display:flex;gap:8px;align-items:center;margin:6px 0}header{justify-content:space-between}strong{font-size:17px}
  small{color:var(--red)}input{accent-color:var(--red)}input[type=range]{flex:1}output{min-width:42px;text-align:right}
  article{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;max-height:32vh;overflow:auto;margin:11px 0}
  figure{margin:0;position:relative}figure>button{width:100%;padding:4px;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px}
  figure input{position:absolute;top:6px;right:6px;width:18px;height:18px}
  img,i{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#e7dbd8;margin-bottom:4px}
  footer{flex-wrap:wrap}p{margin:8px 0;color:#795860;font-size:12px}
  `
  const panel=make('section',root),toggle=make('button',root,'壁纸')
  toggle.id='toggle'
  panel.hidden=true
  toggle.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)grid()}
  const header=make('header',panel)
  make('strong',header,'Wallpaper · 豆包主题')
  let pick=false,dirty=false,report='',timer,revision=0
  make('button',header,'＋ 本地文件').onclick=()=>{pick=true;note.textContent='请选择图片、视频或 theme.json'}
  const tabs=make('nav',panel),gallery=make('article',panel),note=make('p',panel)
  const rose='radial-gradient(ellipse at 15% 12%,#fff6de,transparent 58%),radial-gradient(ellipse at 95% 90%,#99243f,transparent 57%),linear-gradient(128deg,#d9c5bf,#f7e8e0 56%,#cf8993)'
  const all=()=>[{id:'rose',title:'红围巾 · 暖霞',kind:'default'},...items]
  const current=()=>all().find(i=>i.id===state.id)
  let filter='全部'
  for(const name of ['全部','视频','图片','网页','场景']){
    make('button',tabs,name).onclick=()=>{filter=name;grid()}
  }
  const types={video:'视频',image:'图片',web:'网页',scene:'场景',default:'内置'}
  function save(){dirty=true}
  function grid(){
    for(const b of tabs.children)b.classList.toggle('on',b.textContent===filter)
    gallery.replaceChildren()
    const entries=all().filter(i=>filter==='全部'||types[i.kind]===filter)
    entries.sort((a,b)=>(a.kind==='scene')-(b.kind==='scene'))
    for(const item of entries){
      const fig=make('figure',gallery),b=make('button',fig)
      b.title=item.title
      b.classList.toggle('on',state.id===item.id)
      if(item.preview){
        const img=make('img',b)
        img.loading='lazy';img.alt='';img.src=item.preview
      }else if(item.id==='rose')make('i',b).style.background=rose
      else make('i',b)
      b.append((item.kind==='scene'?'仅预览':types[item.kind])+' · '+item.title)
      if(item.kind==='scene'){b.disabled=true;continue}
      b.onclick=()=>{state.id=item.id;state.enabled=true;state.paused=false;apply();save()}
      const check=make('input',fig)
      check.type='checkbox';check.title='加入轮播';check.checked=state.queue.includes(item.id)
      check.onchange=()=>{
        state.queue=state.queue.filter(id=>id!==item.id)
        if(check.checked)state.queue.push(item.id)
        schedule();save()
      }
    }
  }
  const fit=make('select',make('label',panel,'图片 / 视频'))
  for(const [value,text] of [['contain','完整显示 · 虚化填边'],['main','完整显示 · 避开侧栏'],['cover','铺满窗口 · 允许裁切']]){
    make('option',fit,text).value=value
  }
  fit.value=state.fit
  fit.onchange=()=>{state.fit=fit.value;paint();surfaces();save()}
  for(const [key,label,max] of [['blur','模糊',32],['dim','暗化',85],['line','侧栏阴影',100],['glass','玻璃',100]]){
    const row=make('label',panel,label),slider=make('input',row),out=make('output',row)
    slider.type='range';slider.max=max;slider.value=state[key]
    slider.oninput=()=>{state[key]=+slider.value;out.value=slider.value+(key==='blur'?' px':' %');paint();save()}
    out.value=slider.value+(key==='blur'?' px':' %')
  }
  const row=make('footer',panel),interval=make('select',row)
  for(const n of [0,1,5,10,30,60,120])make('option',interval,n?n+' 分钟':'轮播关闭').value=n
  interval.value=state.minutes
  interval.onchange=()=>{state.minutes=+interval.value;schedule();save()}
  const order=make('button',row),pause=make('button',row),off=make('button',row)
  order.onclick=()=>{state.shuffle=!state.shuffle;sync();save()}
  pause.onclick=()=>{state.paused=!state.paused;sync();schedule();save()}
  off.onclick=()=>{state.enabled=!state.enabled;apply();save()}
  make('p',panel,'勾选缩略图加入轮播，按勾选顺序播放。失焦时自动暂停。')
  const dark=()=>matchMedia('(prefers-color-scheme: dark)').matches
  function paint(){
    const tone=dark()?'24,24,28':'255,253,250'
    back.style.background='#b99496'
    const media=bg.querySelector('img,video')
    if(media)media.style.objectFit=state.fit==='cover'?'cover':'contain'
    const fill=bg.querySelector('canvas')
    if(fill)fill.style.filter='blur(32px) brightness('+(86-state.dim*.8)+'%)'
    if(bg.firstChild)bg.firstChild.style.filter='blur('+state.blur+'px) brightness('+(100-state.dim)+'%)'
    css.textContent=state.enabled?`
      html{isolation:isolate!important}
      /* The greeting reveal mask remains visible when the page is transparent. */
      main [class*="greeting-text-"]::before,main [class*="greeting-text-"]::after{display:none!important}
      body,[data-db-clear]{background:transparent!important}
      [data-db-glass]{
        background:rgba(${dark()?'18,21,29':'226,230,238'},${.36+state.glass*.0058})!important;
        backdrop-filter:blur(20px) saturate(90%)!important;
        border-color:transparent!important;
        border-radius:20px!important;
        box-shadow:4px 0 24px rgba(8,11,19,${state.line/400})!important;
      }
      [data-db-glass] [data-db-clear]{
        box-shadow:none!important;border-color:transparent!important;border-radius:14px!important;
      }
    `:''
    if(state.enabled){
      tint.style.background='rgba('+tone+','+state.glass/150+')'
    }
  }
  const tint=document.createElement('div')
  tint.style.cssText='position:absolute;inset:0'
  function surfaces(){
    if(!state.enabled)return
    const found=new Map()
    let sidebar=null,area=0
    for(const x of [Math.min(48,innerWidth*.1),innerWidth*.1,innerWidth*.35,innerWidth*.6,innerWidth*.9]){
      for(const y of [.24,.64,.86]){
        for(const el of document.elementsFromPoint(x,innerHeight*y)){
          if(el===host||el===back||found.has(el)||!el.matches('main,aside,section,div,nav')||el.closest('[role=dialog]'))continue
          const r=el.getBoundingClientRect()
          if(r.height<innerHeight*.56||r.width<130)continue
          found.set(el,'data-db-clear')
          // Nested scroll panes share one frosted surface at the left edge.
          if(r.left>=-2&&r.left<=24&&r.width<=Math.min(480,innerWidth*.48)&&r.height>=innerHeight*.75){
            const size=r.width*r.height
            if(size>area||(size===area&&el.contains(sidebar))){
              sidebar=el
              area=size
            }
          }
        }
      }
    }
    if(sidebar)found.set(sidebar,'data-db-glass')
    const edge=sidebar?.getBoundingClientRect().right||0
    // Only clear shallow, wide toolbar wrappers, leaving controls and menus alone.
    for(const y of [10,36,68]){
      for(const el of document.elementsFromPoint((innerWidth+edge)/2,y)){
        if(!el.matches('header,nav,div,section,[role=toolbar]')||el.closest('[role=dialog],[role=menu],button'))continue
        const r=el.getBoundingClientRect()
        if(r.top>=-1&&r.top<54&&r.height>=28&&r.height<=112&&r.width>=(innerWidth-edge)*.78)
          found.set(el,'data-db-clear')
      }
    }
    const media=bg.querySelector('img,video')
    if(media){
      const left=state.fit==='main'?edge:0
      media.style.left=left+'px'
      media.style.width='calc(100% - '+left+'px)'
    }
    for(const el of document.querySelectorAll('[data-db-clear],[data-db-glass]')){
      if(!found.has(el)){
        el.removeAttribute('data-db-clear')
        el.removeAttribute('data-db-glass')
      }
    }
    for(const [el,key] of found){
      if(!el.hasAttribute(key)){
        el.removeAttribute(key==='data-db-clear'?'data-db-glass':'data-db-clear')
        el.setAttribute(key,'')
      }
    }
  }
  function inspect(){
    if(!state.enabled||document.hidden||!innerWidth||!innerHeight)return ''
    if(!back.offsetWidth||!back.offsetHeight||!css.sheet)return '背景层未显示，请检查页面样式限制'
    let covered=0
    for(const x of [.35,.65])for(const y of [.28,.72]){
      const stack=document.elementsFromPoint(innerWidth*x,innerHeight*y)
      if(stack.some(el=>{
        if(el===host||el===document.documentElement)return false
        const style=getComputedStyle(el)
        return style.backgroundColor.startsWith('rgb(')&&style.opacity==='1'
      }))covered++
    }
    return covered===4?'背景可能被页面遮挡，请检查聊天区域':''
  }
  function sync(){
    order.textContent=state.shuffle?'随机':'顺序'
    pause.textContent=state.paused?'继续':'暂停'
    off.textContent=state.enabled?'恢复官方':'启用主题'
    const stopped=state.paused||document.hidden||!document.hasFocus()
    const v=bg.querySelector('video')
    if(v){if(stopped)v.pause();else v.play().catch(()=>{})}
    const frame=bg.querySelector('iframe')
    if(frame){
      if(stopped)frame.removeAttribute('src')
      else if(!frame.hasAttribute('src'))frame.src=current().src
    }
  }
  function schedule(){
    clearTimeout(timer)
    if(!state.minutes||!state.enabled||state.paused)return
    timer=setTimeout(()=>{
      const ids=state.queue.filter(id=>all().some(i=>i.id===id))
      if(!ids.length||document.hidden||!document.hasFocus())return schedule()
      const rest=ids.filter(id=>id!==state.id)
      state.id=state.shuffle&&rest.length?rest[Math.floor(Math.random()*rest.length)]:ids[(ids.indexOf(state.id)+1)%ids.length]
      apply();save()
    },state.minutes*60000)
  }
  function apply(){
    const rev=++revision
    bg.replaceChildren()
    back.hidden=!state.enabled
    if(!state.enabled){note.textContent='已恢复官方背景';paint();sync();schedule();return}
    let item=current()
    if(!item){state.id='rose';item=current();save()}
    const el=make(({image:'img',video:'video',web:'iframe'})[item.kind]||'div',bg)
    el.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;border:none'
    el.style.objectPosition=(item.theme?.x??.5)*100+'% '+(item.theme?.y??.5)*100+'%'
    host.style.setProperty('--red',/^#[a-f0-9]{6}$/i.test(item.theme?.accent)?item.theme.accent:'#a13949')
    if(el.matches('img,video')){
      // Reuse the decoded frame at low resolution instead of opening a second video.
      const fill=make('canvas',bg)
      fill.style.cssText='position:absolute;inset:-48px;width:calc(100% + 96px);height:calc(100% + 96px);object-fit:cover;z-index:-1'
      const ctx=fill.getContext('2d')
      let last=-1
      const update=()=>{
        if(rev!==revision||!ctx)return
        const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight
        if(!w||!h)return
        if(last===-1){
          fill.width=Math.max(1,Math.round(240*w/Math.max(w,h)))
          fill.height=Math.max(1,Math.round(240*h/Math.max(w,h)))
        }
        if(last!==-1&&(state.fit==='cover'||document.hidden||performance.now()-last<450))return
        ctx.drawImage(el,0,0,fill.width,fill.height)
        last=performance.now()
      }
      for(const event of ['load','loadeddata','timeupdate'])el.addEventListener(event,update)
    }
    bg.append(tint)
    note.textContent='正在载入 · '+item.title
    function ready(){if(rev===revision){note.textContent='当前 · '+item.title;report='已挂载背景层 · '+types[item.kind]}}
    el.onerror=()=>{
      if(rev!==revision)return
      state.id='rose';apply();save()
      report=note.textContent='媒体加载失败，已回退到内置背景'
    }
    if(item.kind==='default'){el.style.background=rose;ready()}
    if(item.kind==='image'){el.onload=ready;el.src=item.src}
    if(item.kind==='video'){el.preload='auto';el.muted=true;el.loop=true;el.playsInline=true;el.onloadeddata=ready;el.src=item.src}
    if(item.kind==='web'){el.setAttribute('sandbox','allow-scripts');el.tabIndex=-1;el.onload=ready}
    paint();surfaces();sync();schedule()
    if(!panel.hidden)grid()
  }
  const events=['blur','focus','visibilitychange']
  events.forEach(e=>window.addEventListener(e,sync))
  function destroy(){
    revision++;clearInterval(watch);clearTimeout(timer)
    events.forEach(e=>window.removeEventListener(e,sync))
    document.querySelectorAll('[data-db-clear],[data-db-glass]').forEach(el=>{el.removeAttribute('data-db-clear');el.removeAttribute('data-db-glass')})
    bg.replaceChildren();host.remove();back.remove();css.remove();delete window.__dbWallpaper
  }
  let heartbeat=Date.now()
  const watch=setInterval(()=>{if(Date.now()-heartbeat>18000)destroy();else if(!document.hidden)surfaces()},2200)
  window.__dbWallpaper={destroy,poll(){
    heartbeat=Date.now()
    if(!host.isConnected||!back.isConnected||!css.isConnected){destroy();return null}
    const result={state:dirty?state:null,pick,report:report?inspect()||report:''}
    dirty=pick=false;report=''
    return result
  },refresh(next,id,message){
    items=next
    if(id){state.id=id;state.enabled=true;apply();save()}
    else if(!panel.hidden)grid()
    if(message)note.textContent=message
  }}
  apply()
  return 'mounted'
}
