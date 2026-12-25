// Makes levels.json: seven chapters, one for each place, each with a new idea.
// A random way through the board is dotted with numbers and obstacles. Then
// whatever is not needed is taken away again, as long as that way stays the
// only one. So every fence and every door that is left matters. Out of many
// boards the one closest to the wanted effort is kept. Seeds are fixed, and the
// result does not depend on timing.
import fs from 'node:fs'
import os from 'node:os'
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {makeBoard,finish,effort,blocked,done} from './trail.js'
import {shapes} from './shapes.js'

const ramp=(from,to,k,count)=>from+(to-from)*k/(count-1)
const list=(count,make)=>Array.from({length:count},(_,k)=>make(k,(from,to)=>ramp(from,to,k,count)))
const pickOf=(values,k)=>values[k%values.length]
export const plan=[
  ...list(10,(k,r)=>({place:5,n:k<4?4:5,numbers:k<4?[4,5]:[4,7],goal:r(4,20)})),
  ...list(15,(k,r)=>({place:6,n:k<5?5:6,numbers:k<5?[3,5]:[4,7],goal:r(16,52)})),
  ...list(15,(k,r)=>({place:7,n:k<4?5:k<11?6:7,numbers:k<4?[3,5]:[3,7],walls:[k<4?2:3,9],goal:r(15,64)})),
  ...list(15,(k,r)=>({place:8,n:k<4?5:k<11?6:7,numbers:k<4?[3,5]:k<11?[3,7]:[5,10],doors:[k<4?2:3,9],goal:r(15,66)})),
  ...shapes.slice().sort((a,b)=>a.size-b.size)
    .map((s,k)=>({place:9,n:s.n,shape:s,numbers:[4,9],goal:ramp(14,68,k,15)})),
  ...list(15,(k,r)=>({place:10,n:k<4?5:k<10?6:7,numbers:k<4?[3,6]:k<10?[4,8]:[6,11],holes:1,goal:r(14,70)})),
  ...list(15,(k,r)=>({place:11,n:k<3?6:k<10?7:8,numbers:k<10?[4,9]:[7,14],goal:r(45,120),
    ...pickOf([{walls:[2,7],holes:1},{doors:[2,7],walls:[2,6]},{holes:2},{doors:[2,7],holes:1},{gap:4,walls:[2,6]}],k)}))
]

function random(seed){
  return ()=>{
    seed=seed+0x6d2b79f5|0
    let t=Math.imul(seed^seed>>>15,1|seed)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function design(want,seed){
  const next=random(seed),pick=list=>list[Math.floor(next()*list.length)]
  const shuffle=list=>{for(let j=list.length-1;j>0;j--){const k=Math.floor(next()*(j+1));[list[j],list[k]]=[list[k],list[j]]}return list}
  const {n}=want,shape=want.shape?.gaps||[],beside=makeBoard({n,stops:[],gaps:shape}).beside
  const all=beside.flatMap((l,i)=>l.length?[i]:[]),target=all.length-(want.gap||0)
  // Grow a path, reconnecting its ends again and again, until it is long
  // enough. With holes it falls into pieces, which trade tails.
  function wander(){
    let way=[pick(all)]
    for(let k=0;way.length<target;k++){
      if(k>40000)return
      if(next()<.5)way.reverse()
      const fresh=beside[way[0]].filter(j=>!way.includes(j))
      if(fresh.length){way.unshift(pick(fresh));continue}
      const at=way.indexOf(pick(beside[way[0]]))
      if(at>1)way=[...way.slice(0,at).reverse(),...way.slice(at)]
    }
    let parts=[way]
    for(let k=0;k<(want.holes||0);k++){
      const long=parts.sort((a,b)=>b.length-a.length)[0],cut=Math.floor(long.length*(.3+next()*.4))
      parts.splice(0,1,long.slice(0,cut),long.slice(cut))
    }
    for(let k=0;k<n*n*14;k++){
      const p=Math.floor(next()*parts.length);let mine=parts[p]
      if(next()<.5)mine=parts[p]=mine.reverse()
      const w=pick(beside[mine[0]]),q=parts.findIndex(l=>l.includes(w))
      if(q<0)continue
      const other=parts[q],at=other.indexOf(w)
      if(q===p){if(at>1)parts[p]=[...mine.slice(0,at).reverse(),...mine.slice(at)];continue}
      const [stay,go]=next()<.5?[other.slice(0,at),other.slice(at)]:[other.slice(at+1),other.slice(0,at+1).reverse()]
      if(stay.length<4)continue
      parts[p]=[...mine.reverse(),...go];parts[q]=stay
    }
    shuffle(parts)
    if(parts.length>1&&parts.some(l=>l.length<5))return
    return parts
  }
  let best
  for(let round=0;round<(want.rounds||600);round++){
    const parts=wander();if(!parts)continue
    const way=parts.flat(),holes=parts.slice(1).map((l,k)=>[parts[k].at(-1),l[0]])
    // Holes next to each other would be no more than a step.
    if(holes.some(([p,q])=>Math.abs(p%n-q%n)+Math.abs(Math.floor(p/n)-Math.floor(q/n))<3))continue
    const turns=way.filter((v,k)=>k>1&&v-way[k-1]!==way[k-1]-way[k-2]).length
    if(turns<way.length*(want.shape?.3:.4))continue
    const gaps=beside.flatMap((_,i)=>way.includes(i)?[]:[i]),hole=new Set(holes.flat())
    const after=new Map(way.slice(1).map((v,k)=>[way[k],v])),used=(i,j)=>after.get(i)===j
    const edges=shuffle(beside.flatMap((l,i)=>l.filter(j=>j>i&&way.includes(i)&&way.includes(j)).map(j=>[i,j])))
    let walls=want.walls?edges.filter(([i,j])=>!used(i,j)&&!used(j,i)).slice(0,Math.ceil(way.length*.3)):[]
    let doors=want.doors?edges.filter(e=>!walls.includes(e)).slice(0,Math.ceil(way.length*.4)).map(([i,j])=>used(i,j)||!used(j,i)&&next()<.5?[i,j]:[j,i]):[]
    let marks=way.flatMap((i,k)=>k===0||k===way.length-1||k%2===0&&!hole.has(i)?[k]:[])
    const rivals=[]
    const make=(m,w,d)=>makeBoard({n,stops:m.map(k=>way[k]),walls:w,doors:d,holes,gaps})
    const only=(m,w,d)=>{
      const b=make(m,w,d)
      // Ways found earlier often still work, which settles it at once.
      for(const r of rivals)if(r.every((i,k)=>!k||!blocked(b,r.slice(0,k),i))&&done(b,r))return false
      const count={nodes:0},found=finish(b,[way[0]],2,count,want.budget||4000)
      const rival=found.find(r=>r.join()!==way.join())
      if(rival)rivals.unshift(rival)
      return !rival&&count.nodes<=(want.budget||4000)
    }
    if(!only(marks,walls,doors))continue
    const [few,many]=want.numbers
    for(const k of shuffle(marks.slice(1,-1))){
      if(marks.length<=few)break
      const less=marks.filter(m=>m!==k)
      if(only(less,walls,doors))marks=less
    }
    if(marks.length>many)continue
    for(const w of walls.slice()){const less=walls.filter(x=>x!==w);if(only(marks,less,doors))walls=less}
    for(const d of doors.slice()){const less=doors.filter(x=>x!==d);if(only(marks,walls,less))doors=less}
    if(want.walls&&(walls.length<want.walls[0]||walls.length>want.walls[1]))continue
    if(want.doors&&(doors.length<want.doors[0]||doors.length>want.doors[1]))continue
    const b=make(marks,walls,doors),work=effort(b,way,8000),off=Math.abs(work.score-want.goal)
    if(!best||off<best.off)best={off,work,round,level:{n,place:want.place,...(want.shape?{name:want.shape.name}:{}),stops:b.stops,
      ...(walls.length?{walls}:{}),...(doors.length?{doors}:{}),...(holes.length?{holes}:{}),...(gaps.length?{gaps}:{}),way}}
    if(off<want.goal*.05)break
  }
  return best
}

if(isMainThread){
  const only=process.argv[2]?process.argv[2].split(',').map(Number):plan.map((_,k)=>k),made=[],begin=Date.now()
  let at=0
  await Promise.all(Array.from({length:Math.max(1,Math.min(10,os.availableParallelism()-3))},()=>new Promise((finished,fail)=>{
    const worker=new Worker(new URL(import.meta.url)),feed=()=>{
      if(at<only.length)worker.postMessage(only[at++]);else{worker.terminate();finished()}
    }
    worker.on('error',fail)
    worker.on('message',({k,best})=>{
      made[k]=best
      console.log(k,'place',plan[k].place,'n',plan[k].n,'goal',plan[k].goal.toFixed(0),best?JSON.stringify(best.work)+' round '+best.round+' numbers '+best.level.stops.length+' walls '+(best.level.walls?.length||0)+' doors '+(best.level.doors?.length||0):'NOTHING',((Date.now()-begin)/1000).toFixed(0)+'s')
      feed()
    })
    feed()
  })))
  if(!process.argv[2]){
    if(plan.some((_,k)=>!made[k]))throw Error('Some levels are missing')
    const order=made.slice().sort((a,b)=>a.level.place-b.level.place||a.work.score-b.work.score)
    fs.writeFileSync('levels.json','[\n'+order.map(x=>JSON.stringify(x.level)).join(',\n')+'\n]\n')
  }
}else parentPort.on('message',k=>parentPort.postMessage({k,best:design(plan[k],4100+k*17)}))
