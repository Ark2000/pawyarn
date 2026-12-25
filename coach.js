import {trouble,reason,blocked,done,reached,steps} from './trail.js'

// What is wrong, in the words of someone looking at the board.
export function describe(b,path,{kind,cells},t){
  const next=reached(b,path)+1
  return {
    dead:t('发光的格子只剩一个口，毛线进去就出不来了。','The glowing square has one opening left. The yarn could go in, but not out.'),
    shut:t('发光的格子没有能进去的路了。','There is no way into the glowing square any more.'),
    hole:t('这对猫洞要一头进、一头出，现在有一头走不通了。','The yarn has to enter one of these holes and leave by the other, but one side is closed now.'),
    torn:t('发光的两格都等着毛线马上过去，只能照顾到一边。','Both glowing squares need the yarn right now, and it can only take one.'),
    island:t('发光的 '+cells.length+' 格被围住了，毛线绕不进去。','The '+cells.length+' glowing squares are walled in. The yarn cannot get there.'),
    cut:t('去 '+next+' 号的路被堵住了。','The way to number '+next+' is blocked.'),
    stuck:t('毛线球四面都没路了。','The ball has nowhere left to go.'),
    early:t('已经到终点了，可是还有 '+cells.length+' 格空着。','This is the last number already, but '+cells.length+' squares are still empty.')
  }[kind]
}
// Walk on from a wrong step until the board shows what is wrong. While there is
// one sane way only, the walk is a proof. After a fork it is just an example.
export function follow(b,path){
  const now=path.slice()
  let sure=true
  for(;;){
    const bad=trouble(b,now)
    if(bad)return {line:now.slice(path.length-1),trouble:bad,sure,path:now}
    if(done(b,now))return
    const ways=steps(b,now).filter(i=>!blocked(b,now,i)),sane=ways.filter(i=>!trouble(b,[...now,i]))
    if(sane.length>1)sure=false
    now.push(sane[0]??ways[0])
  }
}
// Hints explain an idea in stages. `cells` glow, `ghost` is a thread to look at,
// `bad` marks a ghost that fails, and `back` offers to wind the thread back.
export function hint(b,path,way,t){
  let same=0
  while(same<path.length&&path[same]===way[same])same++
  if(same<path.length){
    const wrong=path.slice(0,same+1),seen=trouble(b,path),end=seen?{trouble:seen,path}:follow(b,path)
    return [
      seen?{text:describe(b,path,seen,t),cells:seen.cells}
        :{text:t('这样往下走，会遇到麻烦，比如这样。','Going on from here leads to trouble, like this.')+t('',' ')+describe(b,end.path,end.trouble,t),cells:end.trouble.cells,ghost:end.line,bad:true},
      {text:t('问题出在发光的这一步。拆回它前面，换个方向试试。','It went wrong at the glowing step. Wind back and try another way.'),cells:[wrong.at(-1)],back:same}
    ]
  }
  // Skip steps without a choice, so the hint is about a real question.
  let k=path.length,why
  for(;k<way.length;k++){
    why=reason(b,way.slice(0,k),way,1500)
    if(why.others.length)break
  }
  const from=path.length-1,ghost=way.slice(from,Math.min(way.length,k+1))
  if(!why?.others.length)return [{text:t('接下来每一步都只有一条路，放心往前走。','From here on there is only one way. Just keep going.'),cells:[],ghost:way.slice(from)}]
  const here=way.slice(0,k),lead=way.slice(from,k)
  // Ask about the way that is easiest to rule out.
  const other=why.others.sort((x,y)=>x.work-y.work)[0],tried=[...here,other.i],end=follow(b,tried)
  const sure=other.trouble||end.sure,much=why.others.length>1
  return [
    {text:k>path.length?t('先顺着走到这里。接着往发光的格子走，会怎样？','Follow the yarn to here. What if it went to the glowing square next?')
      :t('如果往发光的格子走，会怎样？','What if the yarn went to the glowing square?'),cells:[other.i],ghost:lead},
    {text:(other.trouble?'':sure?t('后面只能这样走。','It could only go on like this.')+t('',' '):t('怎么绕都会卡住，比如这样。','It gets stuck whichever way it turns, for example like this.')+t('',' '))
      +describe(b,end.path,end.trouble,t),cells:end.trouble.cells,ghost:[...lead,...end.line],bad:true},
    {text:much?t('另一个方向也走不通，所以往这边绕。','The other way fails too, so turn here.'):t('所以往这边绕。','So turn here.'),cells:[way[k]],ghost}
  ]
}
