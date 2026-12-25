import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeBoard,finish,trouble,blocked,done,steps,inside} from './trail.js'
import {hint} from './coach.js'
const levels=JSON.parse(readFileSync('levels.json'))
let stages=0
for(const [id,level] of levels.entries()){
  const b=makeBoard(level),{way,n}=level
  assert.equal(new Set(way).size,b.size)
  assert(way.every((i,k)=>!k||!blocked(b,way.slice(0,k),i)),'way '+(id+1))
  assert((level.walls||[]).every(([i,j])=>b.beside[i].includes(j)))
  assert(done(b,way))
  // Counted without any of the shortcuts the hints rely on.
  if(b.size<33){
    let count=0
    const used=new Set([way[0]])
    // `through` tells that the thread has just come out of a hole.
    const visit=(i,next,through)=>{
      if(used.size===b.size){count+=i===b.last;return}
      for(const j of b.twin[i]>=0&&!through?[b.twin[i]]:b.near[i])if(!used.has(j)&&(!b.number[j]||b.number[j]===next)){
        used.add(j);visit(j,next+(b.number[j]?1:0),b.twin[i]===j);used.delete(j)
      }
    }
    visit(way[0],2,false)
    assert.equal(count,1,'level '+(id+1))
  }
  assert.deepEqual(finish(b,[way[0]],2),[way])
  const check=path=>{
    for(const t of [(a,b)=>a,(a,b)=>b])for(const s of hint(b,path,way,t)){
      stages++
      assert(s.text&&!/undefined|NaN/.test(s.text))
      assert((s.cells||[]).every(i=>i>=0&&i<n*n))
      const line=s.ghost||[]
      assert(line.every((i,k)=>!k||b.near[line[k-1]].includes(i)||b.twin[i]===line[k-1]),'ghost is a thread')
      if(line.length)assert.equal(line[0],path.at(-1))
      if(s.back)assert.deepEqual(path.slice(0,s.back),way.slice(0,s.back))
    }
  }
  for(let k=1;k<way.length;k++){
    const path=way.slice(0,k)
    if(inside(b,path)>=0)continue // The game never rests here.
    assert.equal(blocked(b,path,way[k]),undefined)
    assert.equal(trouble(b,path),undefined,'no false alarm')
    check(path)
    // Every wrong turn gets an explanation, right away and some steps later.
    for(const i of steps(b,path))if(i!==way[k]&&!blocked(b,path,i)){
      const lost=[...path,i]
      check(lost)
      for(let m=0;m<4;m++){const j=steps(b,lost).find(j=>!blocked(b,lost,j));if(j==null)break;lost.push(j)}
      check(lost)
    }
  }
}
// On random boards the quick checks must never object to a way that works.
let boards=0
const pick=list=>list[Math.floor(Math.random()*list.length)]
for(let round=0;round<6000;round++){
  const n=3+round%4,open=makeBoard({n,stops:[]}).beside,way=[Math.floor(Math.random()*n*n)],holes=[]
  for(;;){
    const next=pick(open[way.at(-1)].filter(j=>!way.includes(j)))
    if(next!=null){way.push(next);continue}
    const far=Array.from({length:n*n},(_,j)=>j).filter(j=>!way.includes(j)&&!open[way.at(-1)].includes(j))
    // A dead end becomes a hole that leads somewhere else.
    if(far.length&&holes.length<3&&!holes.flat().includes(way.at(-1))&&way.length>1){const out=pick(far);holes.push([way.at(-1),out]);way.push(out);continue}
    break
  }
  if(way.length<5||holes.flat().includes(way.at(-1)))continue
  const used=(i,j)=>way.indexOf(j)===way.indexOf(i)+1,edges=open.flatMap((l,i)=>l.filter(j=>j>i&&way.includes(i)&&way.includes(j)).map(j=>[i,j]))
  const walls=edges.filter(([i,j])=>!used(i,j)&&!used(j,i)&&Math.random()<.3),doors=edges.filter(e=>!walls.includes(e)&&Math.random()<.3).map(([i,j])=>used(j,i)?[j,i]:[i,j])
  const inner=way.slice(1,-1).filter(i=>!holes.flat().includes(i)&&Math.random()<.25)
  const b=makeBoard({n,stops:[way[0],...inner,way.at(-1)],walls,doors,holes,gaps:open.flatMap((_,i)=>way.includes(i)?[]:[i])})
  for(let k=1;k<way.length;k++){
    const path=way.slice(0,k)
    assert.equal(blocked(b,path,way[k]),undefined);assert.equal(trouble(b,path),undefined,JSON.stringify({n,way,walls,doors,holes,k}))
  }
  boards++
}
console.log(boards,'random boards without a false alarm')
console.log(levels.length,'levels with one way each,',stages,'hint stages checked')
