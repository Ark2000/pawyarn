import {travel,placeName} from 'pawkit/places.js'
import {musicControl} from 'pawkit/music.js'
import {sound} from 'pawkit/sound.js'
import {makeFx} from 'pawkit/fx.js'
import {makeGarden} from 'pawkit/garden.js'
import {nameOf} from 'pawkit/names.js'
import {reduce,calm} from 'pawkit/motion.js'
import levels from './levels.json'
import {makeBoard,blocked,reached,done,inside} from './trail.js'
import {hint} from './coach.js'
import {makeYarn,thumb,wool} from './yarn.js'

const $=q=>document.querySelector(q),root=$('#board'),section=$('section'),modal=$('dialog'),key='pawyarn.v2'
// One chapter for each place, with a picture that stands for it.
const chapters=[[5,0],[6,1],[7,20],[8,2],[9,3],[10,4],[11,5]].map(([place,badge])=>{
  const from=levels.findIndex(l=>l.place===place)
  return {place,badge,from,to:from+levels.filter(l=>l.place===place).length}
})
const coats=['orange','cream','calico','gray','tuxedo','siamese','brown']
let save={}
try{save=JSON.parse(localStorage.getItem(key))||{}}catch{}
if(typeof save!=='object')save={}
save.games??={}
save.zh??=navigator.language.startsWith('zh')
save.bgm??=75
save.sfx??=100
calm(!!save.still)
const persist=()=>{try{localStorage.setItem(key,JSON.stringify(save))}catch{}}
const t=(zh,en)=>save.zh?zh:en
const buzz=pattern=>{if(!save.muted)navigator.vibrate?.(pattern)}
const fx=makeFx($('#fx'),$('.shell')),garden=makeGarden($('#garden')),yarn=makeYarn(root)

let music
const audio=sound(save,()=>music?.position()||0)
music=musicControl($('#music'),save,persist,t,audio.musicGain,slider)
function slider(name,enabled){
  const input=$('#'+name)
  input.value=enabled?save[name]:0
  input.style.setProperty('--at',input.value+'%')
  $('output[for="'+name+'"]').value=input.value+'%'
}
function panel(){
  const on=!save.muted
  slider('sfx',on)
  $('#sound').setAttribute('aria-pressed',String(on));$('#sound').ariaLabel=t('音效','Sound effects')
  $('#motion').setAttribute('aria-pressed',String(!save.still))
  $('#motionLabel').textContent=t('动画效果','Motion')
  $('#bgmLabel').textContent=t('背景音乐','Music');$('#sfxLabel').textContent=t('音效','Sound effects')
  $('#mixer').title=$('#mixer').ariaLabel=t('声音与动画','Sound and motion')
}
$('#sound').onclick=()=>{save.muted=!save.muted;audio.volume();panel();persist();if(save.muted)audio.stop();else audio.touch(0)}
$('#bgm').oninput=e=>{const v=e.target.valueAsNumber;if(v)save.bgm=v;save.music=v>0;music.sync();persist()}
$('#sfx').oninput=e=>{const v=e.target.valueAsNumber;if(v)save.sfx=v;save.muted=!v;if(save.muted)audio.stop();audio.volume();panel();persist()}
$('#sfx').onchange=()=>audio.touch(0)
$('#motion').onclick=()=>{save.still=!save.still;calm(save.still);panel();persist();yarn.stir()}

let index,level,b,path,won=false,history=[],ptr,timers=[],notice,lesson,stage,lastStep=0,flow=0,focused=false
const n=()=>b.n
const pan=i=>i%n()/(n()-1)*2-1
function spot(i){
  const box=root.getBoundingClientRect(),u=box.width/n()
  return [box.left+(i%n()+.5)*u,box.top+(Math.floor(i/n())+.5)*u,u]
}
const later=(ms,fn)=>timers.push(setTimeout(fn,reduce?Math.min(ms,60):ms))
const cat=()=>nameOf(index,3,t)
const finished=i=>!!save.games[i]?.done
// A save has to be a thread that the rules allow.
const valid=path=>Array.isArray(path)&&path[0]===b.stops[0]&&path.every((i,k)=>!k||!blocked(b,path.slice(0,k),i))&&inside(b,path)<0

function enter(i,replay=false,first=false){
  dismiss();timers.forEach(clearTimeout);timers=[];drop();modal.close()
  index=save.index=i;level=levels[i];b=makeBoard(level)
  const game=save.games[i]??={}
  if(replay||!valid(game.path))game.path=[b.stops[0]]
  path=game.path;won=done(b,path);history=[]
  section.classList.toggle('over',won)
  root.style.setProperty('--n',b.n)
  labels()
  garden.set(level.place,reached(b,path)-1,i)
  yarn.reset(b,path,coats[i%coats.length],won,level.place)
  update()
  if(!first)audio.unfold()
  if(won)finale(true)
  else if(first||path.length===1)greet()
}
function greet(){
  if(!save.taught&&index===0)teach()
  else if(level.name)message(t('这次织一块'+level.name[0]+'形状的毯子','This blanket has the shape of '+level.name[1]),4500)
  // The first levels of a chapter say what is new.
  else if(index-chapterOf(index).from<2){
    const news={7:['小栅栏过不去，绕着走','The yarn cannot cross a fence. Go around it'],8:['猫门只能顺着箭头钻过去','A cat flap only opens the way its arrow points'],
      10:['钻进一个猫洞，会从另一个猫洞出来','Go into one cat hole and come out of the other'],11:['最后一章，花样全都混在一起啦','The last chapter mixes everything']}[level.place]
    if(news)message(t(...news),6000)
  }
}
function labels(){
  travel(level.place);fx.theme(level.place);audio.theme(level.place);music.musicTheme(level.place)
  document.documentElement.lang=save.zh?'zh-CN':'en'
  $('#theme').textContent=placeName(level.place,t)+' · '+b.n+'×'+b.n
  $('#lang').textContent=t('EN','中文')
  $('#level').textContent=t('第 '+(index+1)+' 关','Level '+(index+1))
  $('#undo span').textContent=t('撤销','Undo');$('#reset span').textContent=t('重来','Reset')
  $('#hint span').textContent=t('提示','Hint')
  $('#help').ariaLabel=t('玩法说明','How to play');$('#close').ariaLabel=t('关闭','Close')
  root.ariaLabel=t('绕线棋盘，方向键移动毛线球','Yarn board. Arrow keys move the ball')
  panel()
}
function update(){
  save.games[index].path=path
  $('#score').textContent=path.length+' / '+b.size
  $('.meter').style.setProperty('--fill',path.length/b.size)
  $('#undo').disabled=won||!history.length
  $('#reset').disabled=!won&&path.length<2
  persist()
}
function message(text='',ms=3000){
  clearTimeout(notice)
  const note=$('#note')
  if(note.textContent!==text&&text&&!reduce)note.animate([{opacity:0,transform:'translateY(9px) scale(.86)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.3,2,.5,1)'})
  note.textContent=text
  if(text&&ms)notice=setTimeout(()=>message(),ms)
}

// ---- Moving the thread
function remember(){
  if(history.length>200)history.shift()
  history.push(path.slice())
}
function extend(i){
  const before=reached(b,path),now=performance.now(),quick=now-lastStep<95
  path=[...path,i];flow=now-lastStep<1600?flow+1:0;lastStep=now
  const [x,y,u]=spot(i),k=b.number[i]
  audio.mark(pan(i),flow,quick?1:0);buzz(6)
  if(k>before){
    // A number: the thread changes its color and something grows outside.
    yarn.bump(i);yarn.jump(3)
    audio.cue(['row','ring','column','patch'][k%4],pan(i),.05);buzz([10,34,16])
    fx.sparks(x,y,9,u);fx.petals(x,y,6,u);fx.gust(1.6)
    const slot=garden.next()
    fx.seed([x,y],slot.at,.1,()=>{slot.up();audio.sprout(pan(i))})
  }else fx.sparks(x,y,2,u*.8,[wool(Math.max(0,before-1))[0],'#fff8d6'])
  yarn.go(path)
  if(inside(b,path)>=0){dive(inside(b,path));return}
  if(done(b,path))win()
  else if(i===b.last)message(t('到终点啦，不过还有 '+(b.size-path.length)+' 格空着，往回拆一点吧','The end already, but '+(b.size-path.length)+' squares are still empty. Wind back a little'),5000)
}
// The thread goes into a hole and comes out of the other one by itself. The
// finger is still at the first, so it has to pick the ball up again.
function dive(out){
  const from=path.at(-1)
  audio.puff(pan(from));buzz([6,40,12])
  path=[...path,out];if(ptr)ptr.wait=true
  yarn.go(path)
  later(170,()=>{const [x,y,u]=spot(out);yarn.pop(out,5);audio.puff(pan(out));fx.sparks(x,y,8,u);fx.petals(x,y,3,u)})
}
function retreat(length){
  // Nobody can stay halfway through a hole.
  if(inside(b,path.slice(0,length))>=0)length--
  const lost=reached(b,path)-reached(b,path.slice(0,length))
  for(let k=0;k<lost;k++)garden.pull()
  path=path.slice(0,length);flow=0
  audio.guess(pan(path.at(-1)),-1);buzz(4)
  yarn.go(path)
}
let knocked=0
function refuse(i,why){
  const now=performance.now()
  if(why==='far'||why==='used'&&!b.beside[path.at(-1)].includes(i)||now-knocked<420)return
  knocked=now
  yarn.knock(path.at(-1),i);audio.miss(pan(i));buzz([8,40,8])
  if(why==='order')message(t('先去 '+(reached(b,path)+1)+' 号','Number '+(reached(b,path)+1)+' comes first'))
  else if(why==='fence')message(t('小栅栏挡住啦，绕过去吧','A fence! Go around it'))
  else if(why==='door')message(t('猫门只能顺着箭头走','The flap only opens the way of the arrow'))
  else if(why==='end')message(t('终点之后就不能再绕啦，先往回拆','The yarn ends here. Wind it back first'))
}
// Bring the ball towards a square, as far as the way there is plain.
function pull(to){
  if(won)return
  const at=path.lastIndexOf(to)
  if(at>=0){
    // Going back over the last squares winds the thread up again.
    if(at<path.length-1&&path.length-1-at<=3)retreat(at+1)
    return
  }
  for(let guard=0;guard<2*n()&&path.at(-1)!==to&&!won;guard++){
    const head=path.at(-1),dx=to%n()-head%n(),dy=Math.floor(to/n())-Math.floor(head/n())
    const ways=[dx&&[Math.abs(dx),head+Math.sign(dx)],dy&&[Math.abs(dy),head+Math.sign(dy)*n()]].filter(Boolean).sort((p,q)=>q[0]-p[0])
    const go=ways.find(([,i])=>!blocked(b,path,i))
    if(!go){refuse(ways[0][1],blocked(b,path,ways[0][1]));return}
    extend(go[1])
    if(ptr?.wait)return
  }
}
function win(){
  won=true
  const game=save.games[index];game.done=true
  message();unteach();drop()
  later(260,()=>{
    const pans=b.stops.map(pan),ms=Math.min(2600,Math.max(1100,b.size*46))
    audio.finale(pans,ms/1000/pans.length)
    fx.shower(50,3.2);fx.gust(3.4);buzz([20,60,20,60,40])
    yarn.parade(ms,()=>{
      const [x,y,u]=spot(b.last)
      yarn.jump(7);fx.hearts(x,y,7,u);fx.petals(x,y,10,u);audio.cat(1,pan(b.last))
      finale()
    })
  })
}
const chapterOf=i=>chapters.find(c=>i>=c.from&&i<c.to)
const complete=c=>levels.every((_,i)=>i<c.from||i>=c.to||finished(i))
function finale(quiet){
  const next=levels.findIndex((_,i)=>i>index&&!finished(i)),any=next<0?levels.findIndex((_,i)=>!finished(i)):next,all=any<0
  const here=chapterOf(index),shape=level.name?t(...level.name):''
  $('#card').innerHTML='<h2></h2><p></p><button class="go"></button>'
  $('#card h2').textContent=all?t(levels.length+' 块毯子都织好了','All '+levels.length+' blankets are done')
    :complete(here)?t(placeName(level.place,t)+'织完啦',placeName(level.place,t)+' is all knitted')
    :shape?t(cat()+'织出了'+shape,cat()+' knitted '+shape):t(cat()+'的毯子织好了',cat()+'’s blanket is ready')
  $('#card p').textContent=t(b.size+' 格，一根毛线',b.size+' squares, one thread')
  $('#card .go').textContent=all?t('选关','Levels'):t('下一块','Next one')
  $('#card .go').onclick=()=>{audio.click();all?list():enter(any)}
  section.classList.add('over');update()
}

// ---- Pointer and keys
function locate(e){
  const box=root.getBoundingClientRect()
  return [(e.clientX-box.left)*n()/box.width,(e.clientY-box.top)*n()/box.height]
}
const within=v=>Math.max(0,Math.min(n()-1,Math.floor(v)))
function drop(){
  if(!ptr)return
  clearTimeout(ptr.timer);clearInterval(ptr.beat)
  if(ptr.purring)audio.purr(false)
  if(ptr.before&&ptr.before.join()!==path.join()){history.push(ptr.before);if(history.length>200)history.shift()}
  ptr=null
  if(b)update()
}
function pet(i){
  const [x,y,u]=spot(i)
  yarn.jump(4);audio.mew(index%3,pan(i));buzz(12);fx.hearts(x,y,2,u)
  ptr.timer=setTimeout(()=>{
    if(!ptr)return
    ptr.purring=true;audio.purr(true,pan(i))
    ptr.beat=setInterval(()=>fx.hearts(x,y,1,u),320)
  },300)
}
root.oncontextmenu=e=>e.preventDefault()
root.onpointerdown=e=>{
  if($('#volume:popover-open')||ptr||!e.isPrimary||e.button>0)return
  const at=locate(e),x=within(at[0]),y=within(at[1]),i=y*n()+x
  root.setPointerCapture(e.pointerId)
  dismiss();yarn.stir();hand.hidden=true
  ptr={id:e.pointerId,cell:[x,y],before:path.slice()}
  if(won){
    ptr.toy=true
    if(b.gone.has(i))return
    if(i===yarn.catCell)pet(i)
    else{yarn.pop(i);audio.touch(pan(i));const [px,py,u]=spot(i);fx.petals(px,py,3,u)}
    return
  }
  if(b.gone.has(i)){ptr.wait=true;return}
  const k=path.indexOf(i)
  if(k>=0){
    // Picking the thread up somewhere winds it back to there. The square behind
    // the ball belongs to the cat, so a clumsy grab costs nothing.
    if(k<path.length-2)retreat(k+1)
    else if(k===path.length-2)ptr.hold=true
    else yarn.jump(2)
  }else pull(i)
  if(ptr)update()
}
root.onpointermove=e=>{
  if(!ptr||e.pointerId!==ptr.id)return
  const trail=e.getCoalescedEvents?.()
  for(const step of trail?.length?trail:[e]){
    if(!ptr)return
    const [px,py]=locate(step),[x,y]=ptr.cell
    // A finger that wobbles over an edge stays where it was.
    const slack=.14,pick=(v,k)=>v<k-slack||v>k+1+slack?within(v):k
    const cell=[pick(px,x),pick(py,y)]
    if(cell[0]===x&&cell[1]===y)continue
    ptr.cell=cell
    const i=cell[1]*n()+cell[0]
    if(ptr.wait){
      if(i!==path.at(-1))continue
      ptr.wait=false
    }
    if(ptr.toy){
      clearTimeout(ptr.timer)
      if(b.gone.has(i))continue
      yarn.pop(i,3.4);audio.mark(pan(i),0,1)
      const [sx,sy,u]=spot(i);fx.sparks(sx,sy,2,u)
      continue
    }
    if(ptr.hold){
      // From the square of the cat the finger first has to pass the ball.
      ptr.hold=false
      if(i===path.at(-1))continue
      retreat(path.length-1)
    }
    pull(i)
    if(ptr)$('#score').textContent=path.length+' / '+b.size
  }
  if(lesson?.teach)teach()
}
root.onpointerup=root.onpointercancel=e=>{
  if(!ptr||e.pointerId!==ptr.id)return
  if(ptr.hold&&e.type==='pointerup')retreat(path.length-1)
  drop()
  if(!won&&!save.taught&&index===0)teach()
}
root.onkeydown=e=>{
  const way={ArrowUp:-n(),ArrowDown:n(),ArrowLeft:-1,ArrowRight:1}[e.key]
  if(won||ptr||!way&&e.key!=='Backspace')return
  e.preventDefault();dismiss();yarn.stir()
  const head=path.at(-1),i=head+way
  if(e.key==='Backspace'||path.at(-2)===i){
    if(path.length>1){remember();retreat(path.length-1);update()}
    return
  }
  if(i<0||i>=b.size||Math.abs(way)===1&&Math.floor(i/n())!==Math.floor(head/n()))return
  const why=blocked(b,path,i)
  if(why){refuse(i,why);return}
  remember();extend(i);if(!won)update()
}

// ---- First steps: three short lines and a paw that shows the way
const hand=document.createElement('i')
hand.className='hand slide';hand.hidden=true;root.append(hand)
let waving
function teach(){
  if(won||save.taught)return
  const k=reached(b,path)
  if(path.length>b.size*.6){save.taught=true;unteach();message(t('学会啦！铺满每一格，在 '+b.stops.length+' 号收尾','You’ve got it! Fill every square and finish at '+b.stops.length),5000);persist();return}
  message(path.length<3?t('按住毛线球，沿着格子拖','Hold the ball of yarn and drag it along the squares')
    :k<3?t('按 1、2、3 的顺序经过数字，走错了就往回拖','Pass the numbers in order. Drag back to unwind')
    :t('毛线要铺满每一格，最后停在有耳朵的数字上','Fill every square and end on the number with ears'),0)
  clearTimeout(waving);hand.hidden=true
  let same=0
  while(same<path.length&&path[same]===level.way[same])same++
  if(same<path.length||ptr)return
  waving=setTimeout(()=>{
    if(ptr||won||save.taught)return
    const from=path.at(-1);let to=from
    // As far as the next bit of the way is straight.
    for(let j=path.length,d;j<level.way.length&&j<path.length+2;j++){
      const step=level.way[j]-level.way[j-1];if(d&&step!==d)break
      d=step;to=level.way[j]
    }
    for(const [name,i] of [['0',from],['1',to]]){
      hand.style.setProperty('--x'+name,(i%n()+.5)*100/n()+'%');hand.style.setProperty('--y'+name,(Math.floor(i/n())+.5)*100/n()+'%')
    }
    hand.hidden=false
  },800)
}
function unteach(){clearTimeout(waving);hand.hidden=true}

// ---- Hints
function dismiss(){
  if(!lesson)return
  lesson=null;yarn.show();$('#note').classList.remove('coaching');message()
  $('#hint span').textContent=t('提示','Hint')
}
function explain(){
  const {text,cells,ghost,bad}=lesson[stage],end=stage===lesson.length-1
  yarn.show(cells,ghost&&{line:ghost,bad})
  clearTimeout(notice)
  $('#note').classList.add('coaching')
  $('#note').textContent=(lesson.length>1?(stage+1)+'/'+lesson.length+' · ':'')+text
  $('#hint span').textContent=!end?t('继续','More'):lesson[stage].back?t('拆回去','Unwind'):t('收起','Close')
}
$('#hint').onclick=()=>{
  if(won||ptr)return
  audio.click();unteach();yarn.stir()
  if(lesson){
    if(stage<lesson.length-1){stage++;explain();return}
    const {back}=lesson[stage]
    dismiss()
    if(back){remember();retreat(back);update()}
    return
  }
  lesson=hint(b,path,level.way,t);stage=0;explain()
}
$('#undo').onclick=()=>{
  if(!history.length||won||ptr)return
  dismiss()
  const before=reached(b,path);path=history.pop()
  const now=reached(b,path)
  for(let k=now;k<before;k++)garden.pull()
  if(now>before)garden.set(level.place,now-1,index)
  audio.erase(0);yarn.go(path);update()
}
// Undo brings everything back, so there is no need to ask first.
$('#reset').onclick=()=>{
  if(ptr)return
  if(won){enter(index,true);return}
  if(path.length<2)return
  dismiss();remember();retreat(1);update()
}

// ---- Lists and help
function show(title,html,action,fn){
  dismiss()
  $('dialog h2').textContent=title
  $('article').innerHTML=html+(action?'<button class="go">'+action+'</button>':'')
  if(action)$('article .go').onclick=fn
  if(!modal.open)modal.showModal()
}
const idea=c=>({5:t('从一数到底','Count your way through'),6:t('数字变少了','Fewer numbers'),7:t('小栅栏','Little fences'),8:t('单向猫门','One-way cat flaps'),
  9:t('有形状的毯子','Blankets with a shape'),10:t('猫洞','Cat holes'),11:t('全都混在一起','Everything at once')})[c.place]
function list(from){
  audio.click()
  const c=chapters.includes(from)?from:chapterOf(index)
  show(t('毛线毯子','Yarn blankets')+' · '+levels.filter((_,i)=>finished(i)).length+' / '+levels.length,
    '<div class="spots">'+chapters.map(o=>'<button class="'+(complete(o)?'done':'')+'" aria-pressed="'+(o===c)+'" aria-label="'+placeName(o.place,t)+'"><i style="--kx:'+o.badge%11+';--ky:'+Math.floor(o.badge/11)+'"></i></button>').join('')+'</div>'
    +'<h3><span>'+placeName(c.place,t)+' · '+idea(c)+'</span><small>'+levels.slice(c.from,c.to).filter((_,i)=>finished(c.from+i)).length+' / '+(c.to-c.from)+'</small></h3>'
    +'<div class="list">'+levels.slice(c.from,c.to).map((l,k)=>{const i=c.from+k;return '<button class="'+(finished(i)?'done':save.games[i]?.path?.length>1?'begun':'')+(i===index?' current':'')+'" title="'+l.n+'×'+l.n+'">'+(finished(i)?'<canvas></canvas>':'')+'<span>'+(i+1)+'</span></button>'}).join('')+'</div>')
  document.querySelectorAll('.spots button').forEach((el,k)=>{el.onclick=()=>list(chapters[k])})
  document.querySelectorAll('.list button').forEach((el,k)=>{
    const i=c.from+k,canvas=el.querySelector('canvas')
    if(canvas)thumb(canvas,makeBoard(levels[i]),levels[i].way)
    el.onclick=()=>enter(i,finished(i)&&i!==index)
  })
}
$('#levels').onclick=()=>list()
$('#lang').onclick=()=>{save.zh=!save.zh;dismiss();labels();if(won)finale(true);else if(!save.taught&&index===0)teach();else message();persist()}
$('#help').onclick=()=>show(t('怎么玩？','How to play'),t(
  '<p>按住毛线球，沿着格子拖。小猫会跟在后面。</p><p>从 1 开始，<b>按顺序</b>经过所有数字，<b>铺满每一格</b>，最后停在有耳朵的数字上。毛线不能交叉。</p><p><b>小栅栏</b>过不去，<b>猫门</b>只能顺着箭头走，钻进一个<b>猫洞</b>会从另一个出来。</p><p>往回拖就是拆线，点一下走过的格子会直接拆到那里。没有倒计时，也不会失败。</p><h3>解题思路</h3><p><b>先看角落</b> 每一格都要一进一出。角落只有两个口，毛线一定从那里穿过。</p><p><b>别留死胡同</b> 只剩一个口的空格，进得去出不来。</p><p><b>别围孤岛</b> 毛线贴到边上或自己身上时，看看有没有把空格隔成两半。</p>',
  '<p>Hold the ball of yarn and drag it along the squares. The cat runs after it.</p><p>Start at 1, pass all numbers <b>in order</b>, <b>fill every square</b>, and end on the number with ears. The yarn cannot cross itself.</p><p>It cannot cross a <b>fence</b> either. A <b>cat flap</b> only opens the way of its arrow. Go into one <b>cat hole</b> and come out of the other.</p><p>Drag back to unwind, or tap a square of the yarn to wind back to it. There is no clock and no way to lose.</p><h3>Ways to reason</h3><p><b>Corners first</b> Every square needs a way in and a way out. A corner has just two, so the yarn must pass through both.</p><p><b>No dead ends</b> An empty square with one opening left can be entered, but not left.</p><p><b>No islands</b> When the yarn touches an edge or itself, check whether it cut the empty squares in two.</p>'),
  t('开始吧','Let’s play'),()=>modal.close())
$('#close').onclick=()=>modal.close()
document.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss()})
for(const event of ['pointerdown','pointermove','keydown'])document.addEventListener(event,()=>yarn.stir(),{passive:true})
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();else yarn.stir()})
window.onpagehide=persist
enter(levels[save.index]?save.index:0,false,true)
;(window.requestIdleCallback||(f=>setTimeout(f,500)))(()=>audio.prepare(),{timeout:1500})
