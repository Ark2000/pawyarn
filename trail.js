// The rules. A level is {n, stops, walls, doors, holes, gaps}:
//   stops  squares of the numbers, in order
//   walls  pairs of neighboring squares with a fence between them
//   doors  pairs [a,b] of neighbors that can only be crossed from a to b
//   holes  pairs of squares: the thread goes in at one and comes out of the other
//   gaps   squares that are not part of the blanket
// The thread starts at the first number, visits all numbers in order, fills the
// board and ends at the last number.
export function makeBoard({n,stops,walls=[],doors=[],holes=[],gaps=[]}){
  const cells=n*n,key=(a,b)=>a*cells+b,shut=new Set(),oneway=new Set(),gone=new Set(gaps)
  for(const [a,b] of walls){shut.add(key(a,b));shut.add(key(b,a))}
  for(const [a,b] of doors)oneway.add(key(b,a))
  const beside=Array.from({length:cells},(_,i)=>gone.has(i)?[]:[i-n,i%n<n-1?i+1:-1,i+n,i%n?i-1:-1]
    .filter(j=>j>=0&&j<cells&&!gone.has(j)))
  // `near` lists where the thread may go from a square, `into` where it may
  // come from. Both leave out the way through a hole, which is in `twin`.
  const near=beside.map((list,i)=>list.filter(j=>!shut.has(key(i,j))&&!oneway.has(key(i,j))))
  const into=beside.map((list,i)=>list.filter(j=>!shut.has(key(j,i))&&!oneway.has(key(j,i))))
  const number=Array(cells).fill(0),twin=Array(cells).fill(-1)
  stops.forEach((i,k)=>{number[i]=k+1})
  for(const [a,b] of holes){twin[a]=b;twin[b]=a}
  return {n,cells,stops,walls,doors,holes,gaps,gone,near,into,beside,twin,number,size:cells-gaps.length,last:stops.at(-1),
    fenced:(a,b)=>shut.has(key(a,b)),wrongWay:(a,b)=>oneway.has(key(a,b))}
}
export const reached=(b,path)=>path.reduce((m,i)=>Math.max(m,b.number[i]),0)
// The thread has just gone into a hole and has to come out of the other one.
export const inside=(b,path)=>{
  const out=b.twin[path.at(-1)]
  return out>=0&&path.at(-2)!==out?out:-1
}
export const steps=(b,path)=>{const out=inside(b,path);return out>=0?[out]:b.near[path.at(-1)]}
// Why the thread cannot go from its head to `i`, or nothing when it can.
export function blocked(b,path,i){
  const head=path.at(-1)
  if(head===b.last)return 'end'
  if(path.includes(i))return 'used'
  if(!steps(b,path).includes(i)){
    if(!b.beside[head].includes(i))return 'far'
    return b.fenced(head,i)?'fence':b.wrongWay(head,i)?'door':'far'
  }
  if(b.number[i]&&b.number[i]!==reached(b,path)+1)return 'order'
}
export const done=(b,path)=>path.length===b.size&&path.at(-1)===b.last

// What a glance at the board can tell is wrong with a thread, easiest first.
// `cells` shows where to look. It may miss trouble, but never invents any.
export function trouble(b,path){
  if(done(b,path))return
  const head=path.at(-1),free=Array(b.cells).fill(true),out=inside(b,path)
  for(const i of b.gaps)free[i]=false
  for(const i of path)free[i]=false
  const rest=()=>free.flatMap((f,i)=>f?[i]:[])
  if(head===b.last)return {kind:'early',cells:rest()}
  // Ways into and out of an empty square. The head counts while it can go on.
  const from=(i,h)=>b.into[i].filter(j=>free[j]||h&&j===head&&out<0)
  const onto=i=>b.near[i].filter(j=>free[j])
  // Tells what is wrong with a square, with or without the head beside it.
  const fault=(i,h)=>{
    if(i===out)return onto(i).length?'':'dead'
    const ins=from(i,h)
    if(i===b.last)return ins.length?'':'shut'
    const outs=onto(i),pair=b.twin[i]
    if(pair>=0){
      if(ins.length&&onto(pair).length||from(pair,h).length&&outs.length)return ''
      return 'hole'
    }
    if(!ins.length)return 'shut'
    return outs.length&&(ins.length>1||outs.length>1||ins[0]!==outs[0])?'':'dead'
  }
  for(let i=0;i<b.cells;i++)if(free[i]){
    const kind=fault(i,true)
    if(kind)return {kind,cells:kind==='hole'?[i,b.twin[i]]:[i]}
  }
  const ways=steps(b,path).filter(i=>free[i])
  // Two squares that both rely on the head cannot both be served.
  const needy=ways.filter(i=>i!==b.last&&i!==out&&fault(i,false))
  if(needy.length>1&&!(needy.length===2&&b.twin[needy[0]]===needy[1]))return {kind:'torn',cells:needy}
  // Everything must be in reach of the head, and the end in reach of it.
  const flood=(start,next)=>{
    const seen=new Set(start),todo=[...start]
    while(todo.length){
      const i=todo.pop(),pair=b.twin[i]
      for(const j of pair>=0?[...next(i),pair]:next(i))if(free[j]&&!seen.has(j)){seen.add(j);todo.push(j)}
    }
    return seen
  }
  const ahead=flood(ways,i=>b.near[i]),behind=flood([b.last],i=>b.into[i])
  const lost=rest().filter(i=>!ahead.has(i)||!behind.has(i))
  if(lost.length)return {kind:'island',cells:lost}
  if(!ways.some(i=>!blocked(b,path,i)))return {kind:'stuck',cells:[head]}
  // The next number must be in reach without crossing later ones.
  const next=b.stops[reached(b,path)],pass=j=>!b.number[j]||j===next
  const walk=flood(ways.filter(pass),i=>i===next?[]:b.near[i].filter(pass))
  if(!walk.has(next))return {kind:'cut',cells:[next]}
}

// Finds up to `limit` ways to finish from `path`. `count.nodes` tells the work.
export function finish(b,path,limit=2,count={nodes:0},budget=Infinity){
  const found=[],now=path.slice()
  const visit=()=>{
    if(done(b,now)){found.push(now.slice());return}
    if(++count.nodes>budget||trouble(b,now))return
    for(const i of steps(b,now)){
      if(blocked(b,now,i))continue
      now.push(i);visit();now.pop()
      if(found.length>=limit||count.nodes>budget)return
    }
  }
  visit()
  return found
}

// The next step with its reason. Every other way is refuted, if possible by
// something visible right after taking it, otherwise by looking further ahead.
export function reason(b,path,solution,budget=Infinity){
  const next=solution[path.length],others=[]
  for(const i of steps(b,path)){
    if(i===next||blocked(b,path,i))continue
    const count={nodes:0},now=trouble(b,[...path,i])
    if(!now)finish(b,[...path,i],1,count,budget)
    others.push({i,trouble:now,work:now?0:count.nodes})
  }
  return {next,others}
}
// How much thinking the whole way takes. `quiet` counts the wrong turns that
// look fine at first.
export function effort(b,solution,budget=Infinity){
  let score=0,choices=0,quiet=0,deepest=0
  for(let k=1;k<solution.length;k++)for(const o of reason(b,solution.slice(0,k),solution,budget).others){
    choices++
    if(!o.trouble)quiet++
    score+=o.trouble?.4:1+Math.log2(1+o.work)
    deepest=Math.max(deepest,o.work)
  }
  return {score:Math.round(score*10)/10,choices,quiet,deepest}
}
