// The board: one canvas with patches, the thread, the ball and the cat that
// chases it. Lengths are in squares. The canvas is a bit larger than the board,
// so that ears and hops are not cut off.
import atlas from 'pawkit/quilt.json'
import {base} from 'pawkit/base.js'
import {run} from 'pawkit/clock.js'
import {reduce} from 'pawkit/motion.js'
const sheet=new Image()
sheet.src=base+'quilt.webp'
// Things that stand where a blanket has gaps, by place.
const objects=new Image()
objects.src=base+'tiles/gallery.webp'
const things={5:[0,21,12,18],6:[1,19,39,36],7:[7,20,29,48],8:[2,38,6,15],9:[3,13,6,15,49],10:[4,47,54,43],11:[5,30,33,34]}
const rims=['#8d62d6','#1f9fb0']
export const margin=.5
const wide={pad:1.06,cat:1.02,tail:.61,eye:.186,lid:.186}
// The colors of the thread between two numbers, each with its patch.
const wools=[['#f0655c',0],['#f59a3c',7],['#eec02f',2],['#8cc63c',6],['#2fbf8a',1],['#28bcc4',9],['#4a9fe6',3],['#6675de',8],['#a273e0',4],['#ec76b6',5]]
export const wool=k=>wools[k%wools.length]
const rgb=hex=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16))
const mix=(a,b,f)=>{const x=rgb(a),y=rgb(b);return '#'+x.map((v,k)=>Math.round(v+(y[k]-v)*f).toString(16).padStart(2,'0')).join('')}
const canvasOf=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

export function makeYarn(root,events){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.setAttribute('aria-hidden','true')
  root.prepend(canvas)
  let b,n=0,unit=0,pads={},cells=[],trail=[],goal=[],drawn=0,cat=0,last=0,coat='orange',colors=[]
  let ball={size:1,v:0,roll:0,push:[0,0]},hop={x:0,v:0},blink=0,place=5,parade,wave=0,ghost,glow=[],stamps=new Map(),lift=0,gone=0,swish=0,face=0,arrived=0,fresh=true
  const at=i=>[i%n+.5,Math.floor(i/n)+.5]
  // The thread vanishes between the two ends of a hole.
  const leap=(way,k)=>k>0&&k<way.length&&b.twin[way[k]]===way[k-1]
  const wake=()=>run(draw)
  const later=[]
  const after=(ms,fn)=>{later.push([performance.now()+ms,fn]);wake()}

  function fit(){
    if(!n)return
    const w=root.clientWidth
    if(!w)return
    unit=Math.min(1500,w*Math.min(3,devicePixelRatio))/n
    canvas.width=canvas.height=Math.round((n+2*margin)*unit)
    canvas.style.cssText='inset:auto;left:'+-margin*100/n+'%;top:'+-margin*100/n+'%;width:'+(n+2*margin)*100/n+'%;height:'+(n+2*margin)*100/n+'%'
    pads={};stamps.clear();fresh=true;wake()
  }
  new ResizeObserver(fit).observe(root)
  for(const image of [sheet,objects])image.decode().then(()=>{pads={};stamps.clear();fresh=true;wake()},()=>{})

  // A patch in its size on screen. The bare cloth is pale, the finished one soft
  // enough for the thread to stand out.
  function pad(name,veil,strength){
    const key=name+veil+strength
    if(!pads[key]){
      const s=Math.max(2,Math.round(unit*wide.pad)),[made,c]=canvasOf(s),[x,y,w]=atlas[name]
      c.imageSmoothingQuality='high'
      c.drawImage(sheet,x,y,w,w,0,0,s,s)
      c.globalCompositeOperation='source-atop';c.globalAlpha=strength;c.fillStyle=veil;c.fillRect(0,0,s,s)
      pads[key]=made
    }
    return pads[key]
  }
  function picture(name,x,y,sx=1,sy=sx,turn=0){
    const kind=name.split('-')[0],key='p-'+name
    if(!stamps.has(key)){
      const s=Math.max(2,Math.round(unit*wide[kind]*1.1)),[made,c]=canvasOf(s),[u,v,w]=atlas[name]
      c.imageSmoothingQuality='high'
      // Halve large pictures first, or fur turns into noise.
      if(w>s*2){const [half,h]=canvasOf(w/2);h.imageSmoothingQuality='high';h.drawImage(sheet,u,v,w,w,0,0,w/2,w/2);c.drawImage(half,0,0,s,s)}
      else c.drawImage(sheet,u,v,w,w,0,0,s,s)
      stamps.set(key,made)
    }
    ctx.save();ctx.translate(x,y);ctx.rotate(turn)
    const w=wide[kind]*sx,h=wide[kind]*sy
    ctx.drawImage(stamps.get(key),-w/2,-h/2,w,h);ctx.restore()
  }

  // A point on the thread, `s` squares from its start. Corners are round.
  function point(s,way=trail){
    s=clamp(s,0,way.length-1)
    const k=Math.round(s),c=at(way[k]),u=s-k+.5
    const p=k&&!leap(way,k)?at(way[k-1]):null,q=k<way.length-1&&!leap(way,k+1)?at(way[k+1]):null
    // Halfway through a hole there is no thread, just one of its ends.
    if(!p&&u<.5||!q&&u>.5)return [...c,...(p?[c[0]-p[0],c[1]-p[1]]:q?[q[0]-c[0],q[1]-c[1]]:[1,0])]
    if(!p&&!q)return [...c,1,0]
    const a=p?[(p[0]+c[0])/2,(p[1]+c[1])/2]:[2*c[0]-(q[0]+c[0])/2,2*c[1]-(q[1]+c[1])/2]
    const z=q?[(q[0]+c[0])/2,(q[1]+c[1])/2]:[2*c[0]-a[0],2*c[1]-a[1]]
    const x=(1-u)**2*a[0]+2*u*(1-u)*c[0]+u*u*z[0],y=(1-u)**2*a[1]+2*u*(1-u)*c[1]+u*u*z[1]
    const dx=(1-u)*(c[0]-a[0])+u*(z[0]-c[0]),dy=(1-u)*(c[1]-a[1])+u*(z[1]-c[1]),d=Math.hypot(dx,dy)||1
    return [x,y,dx/d,dy/d]
  }
  // Two plies twisted around each other: a dark edge, a body, and slanted
  // strands with light on their upper side.
  function thread(from,to){
    for(let k=Math.floor(from)+1;k<=Math.ceil(to);k++)if(leap(trail,k)){strand(from,Math.min(to,k-1));thread(k,to);return}
    strand(from,to)
  }
  // How much can be seen of something that travels through a hole.
  const seen=s=>{const k=Math.ceil(s);return leap(trail,k)?Math.abs(2*(s-k+1)-1):1}
  function strand(from,to){
    if(to-from<.02)return
    const step=.125,points=[]
    for(let s=from;s<to;s+=step/2)points.push([...point(s),s])
    points.push([...point(to),to])
    const line=(shift=0)=>{ctx.beginPath();points.forEach(([x,y],k)=>k?ctx.lineTo(x,y+shift):ctx.moveTo(x,y+shift))}
    ctx.lineCap=ctx.lineJoin='round'
    line(.075);ctx.strokeStyle='#4a2a1a3d';ctx.lineWidth=.43;ctx.stroke()
    const hue=s=>{
      const k=clamp(Math.floor(s),0,colors.length-1),here=colors[k],next=colors[Math.min(k+1,colors.length-1)]
      return here===next?here:mix(here,next,s-k)
    }
    for(const [width,shade] of [[.4,.3],[.35,.17]]){
      ctx.lineWidth=width
      // Neighbors of one color share a stroke.
      for(let k=0;k<points.length-1;){
        const color=hue(points[k][4])
        let j=k+1
        ctx.beginPath();ctx.moveTo(points[k][0],points[k][1])
        do{ctx.lineTo(points[j][0],points[j][1]);j++}while(j<points.length&&hue(points[j-1][4])===color)
        ctx.strokeStyle=shade?mix(color,'#4d1f2a',shade):color;ctx.stroke()
        k=j-1
      }
    }
    // Plump strands side by side, each with a soft light on top.
    const strands=(offset,width,tint,amount,r,l,bend)=>{
      ctx.lineWidth=width
      let color
      ctx.beginPath()
      for(let s=Math.ceil(from/ply)*ply;s<to;s+=ply){
        const now=mix(hue(s),tint,amount)
        if(color&&now!==color){ctx.strokeStyle=color;ctx.stroke();ctx.beginPath()}
        color=now
        const [x,y,dx,dy]=point(s+offset)
        ctx.moveTo(x-dy*r-dx*l,y+dx*r-dy*l)
        ctx.bezierCurveTo(x-dy*r*.4-dx*l*bend,y+dx*r*.4-dy*l*bend,x+dy*r*.4+dx*l*bend,y-dx*r*.4+dy*l*bend,x+dy*r+dx*l,y-dx*r+dy*l)
      }
      if(color){ctx.strokeStyle=color;ctx.stroke()}
    }
    const ply=.17
    strands(0,.125,'#ffffff',.1,.125,.1,1.1)
    strands(-.022,.05,'#ffffff',.34,.085,.07,1.1)
    // Loose fibers make it look like wool.
    ctx.lineWidth=.013;ctx.globalAlpha=.75
    for(let k=Math.ceil(from/.085);k*.085<to;k++){
      const s=k*.085,[x,y,dx,dy]=point(s),side=k%2?1:-1,part=v=>v-Math.floor(v),e=part(k*.618),f=part(k*.414)-.5,r=side*.185,q=side*(.215+e*.045)
      ctx.beginPath();ctx.moveTo(x-dy*r,y+dx*r)
      ctx.quadraticCurveTo(x-dy*q+dx*f*.05,y+dx*q+dy*f*.05,x-dy*q+dx*(f*.16+.03),y+dx*q+dy*(f*.16+.03))
      ctx.strokeStyle=mix(hue(s),'#ffffff',.25);ctx.stroke()
    }
    ctx.globalAlpha=1
  }
  function wrapped(x,y,r,roll,color){
    ctx.save();ctx.translate(x,y)
    ctx.beginPath();ctx.ellipse(.02,r*.86,r*.92,r*.34,0,0,7);ctx.fillStyle='#3b201050';ctx.fill()
    ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fillStyle=mix(color,'#4d1f2a',.3);ctx.fill()
    ctx.clip();ctx.lineCap='round'
    // Three bundles of loops lie across each other and roll along.
    for(const [turn,tint,amount] of [[.4,color,0],[2.5,'#ffffff',.14],[1.35,'#ffffff',.26]]){
      ctx.save();ctx.rotate(turn+roll)
      for(let k=-3;k<=3;k++){
        const h=k*r*.3
        ctx.beginPath();ctx.moveTo(-r*1.05,h*.55);ctx.quadraticCurveTo(0,h*1.5,r*1.05,h*.55)
        ctx.lineWidth=r*.23;ctx.strokeStyle=mix(color,'#4d1f2a',.3);ctx.stroke()
        ctx.lineWidth=r*.16;ctx.strokeStyle=mix(color,tint,amount);ctx.stroke()
        if(turn!==1.35&&k===0)break
      }
      ctx.restore()
    }
    const light=ctx.createRadialGradient(-r*.4,-r*.5,0,0,0,r*1.1)
    light.addColorStop(0,'#ffffff70');light.addColorStop(.45,'#ffffff00');light.addColorStop(1,'#4d1f2a55')
    ctx.fillStyle=light;ctx.fillRect(-r,-r,2*r,2*r)
    ctx.restore()
  }
  function kitten(x,y,now){
    const size=seen(cat)
    if(size<.05)return
    ctx.save();ctx.translate(x,y);ctx.scale(size,size);ctx.translate(-x,-y)
    const up=Math.max(0,hop.x),w=1-hop.x*.28,h=1+hop.x*.4,cy=y-.06-up*.55
    ctx.beginPath();ctx.ellipse(x,y+.4,.4*(1-up*.3),.12,0,0,7);ctx.fillStyle='#3b201048';ctx.fill()
    picture('tail-'+coat,x+.24*w,cy+.2,1,1,Math.sin(now/620)*.13+swish)
    picture('cat-'+coat,x,cy,w,h)
    const closed=now%4300<130||parade,look=Math.hypot(face[0],face[1])||1
    for(const side of [-1,1]){
      if(closed)picture('lid',x+side*.139*w,cy-.005,1,1)
      else picture('eye',x+side*.139*w+face[0]/look*.012,cy-.01+face[1]/look*.012,w,h)
    }
    ctx.restore()
  }
  function button(i,now){
    const k=b.number[i];if(!k)return
    const [x,y]=at(i),mark=cells[i],on=k<=arrived,next=k===arrived+1&&!parade
    const beat=next&&!reduce?.035*Math.sin(now/260):0,r=.31*(1+beat+mark.bump*.5),end=i===b.last
    const color=wool(Math.max(0,k-2))[0]
    ctx.save();ctx.translate(x+Math.sin(now/28)*mark.shake*.07,y)
    ctx.beginPath();ctx.arc(.01,.05,r,0,7);ctx.fillStyle='#3b20104d';ctx.fill()
    ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fillStyle=on?mix(color,'#4d1f2a',.12):'#fffaf0';ctx.fill()
    ctx.lineWidth=.045;ctx.strokeStyle=on?mix(color,'#4d1f2a',.38):next||end?'#ef8f34':'#c9a77e';ctx.stroke()
    ctx.setLineDash([.07,.05]);ctx.lineWidth=.022;ctx.strokeStyle=on?'#ffffffb0':'#b48b62'
    ctx.beginPath();ctx.arc(0,0,r*.8,0,7);ctx.stroke();ctx.setLineDash([])
    // The last number wears ears: this is where the cat wants to sleep.
    ctx.fillStyle=on?'#fffdf4':'#59392a';ctx.font='1000 '+r*1.12+'px ui-rounded,"Trebuchet MS",sans-serif'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(k,0,r*.07)
    ctx.restore()
  }
  function ears(i){
    const [x,y]=at(i),on=b.number[i]<=arrived,color=on?mix(wool(b.stops.length-2)[0],'#4d1f2a',.2):'#ef8f34'
    ctx.fillStyle=color;ctx.lineJoin='round';ctx.strokeStyle=color;ctx.lineWidth=.05
    for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(x+s*.09,y-.29);ctx.lineTo(x+s*.25,y-.42);ctx.lineTo(x+s*.29,y-.14);ctx.closePath();ctx.fill();ctx.stroke()}
  }
  function hole([p,q],k){
    for(const i of [p,q]){
      const [x,y]=at(i)
      ctx.beginPath();ctx.arc(x,y+.02,.37,0,7);ctx.fillStyle='#3b201040';ctx.fill()
      ctx.beginPath();ctx.arc(x,y,.35,0,7);ctx.fillStyle=mix(rims[k],'#2d1424',.25);ctx.fill()
      // A knitted rim around the dark.
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8
        ctx.beginPath();ctx.ellipse(x+Math.cos(a)*.3,y+Math.sin(a)*.3,.075,.043,a+.75,0,7);ctx.fillStyle=mix(rims[k],'#ffffff',j%2?.28:.12);ctx.fill()
      }
      const dark=ctx.createRadialGradient(x,y+.05,.02,x,y,.25)
      dark.addColorStop(0,'#1d0f1c');dark.addColorStop(1,'#4b2b45')
      ctx.beginPath();ctx.arc(x,y,.24,0,7);ctx.fillStyle=dark;ctx.fill()
      if(!cells[i].on){
        // Two eyes blink in the dark until the thread has been here.
        const shut=(performance.now()+i*700)%3900<140
        ctx.fillStyle='#ffe58a'
        for(const side of [-1,1]){ctx.beginPath();ctx.ellipse(x+side*.075,y-.01,.038,shut?.006:.045,0,0,7);ctx.fill()}
      }
    }
  }
  // A cat flap: the arrow shows the one way through.
  function door([p,q]){
    const [ax,ay]=at(p),[bx,by]=at(q)
    ctx.save();ctx.translate((ax+bx)/2,(ay+by)/2);ctx.rotate(Math.atan2(by-ay,bx-ax))
    const block=(x,y,w,h,r,color)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill()}
    ctx.shadowColor='#3b201080';ctx.shadowBlur=unit*.05;ctx.shadowOffsetY=unit*.02
    block(-.06,-.5,.12,1,.05,'#8a5128')
    block(-.155,-.24,.31,.48,.12,'#8a5128');ctx.shadowColor='transparent'
    block(-.04,-.48,.045,.96,.02,'#c98a4d')
    block(-.12,-.205,.24,.41,.09,'#fff3d6')
    ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#ea6f2c';ctx.lineWidth=.075
    ctx.beginPath();ctx.moveTo(-.045,-.11);ctx.lineTo(.055,0);ctx.lineTo(-.045,.11);ctx.stroke()
    ctx.restore()
  }
  function gap(i,k){
    const [x,y]=at(i),list=things[place]
    ctx.beginPath();ctx.roundRect(x-.47,y-.47,.94,.94,.12);ctx.fillStyle='#7d5544';ctx.fill()
    ctx.lineWidth=.025;ctx.setLineDash([.08,.07]);ctx.strokeStyle='#a87f69';ctx.stroke();ctx.setLineDash([])
    // Next to each other the same thing would look like wallpaper.
    if((i%n+Math.floor(i/n)*2+k)%3===1||b.gaps.length<7){
      const face=list[(i*7+k)%list.length]
      if(objects.complete&&objects.naturalWidth)ctx.drawImage(objects,face%11*144,Math.floor(face/11)*144,144,144,x-.39,y-.41,.78,.78)
    }
  }
  function fence([p,q]){
    const [ax,ay]=at(p),[bx,by]=at(q)
    ctx.save();ctx.translate((ax+bx)/2,(ay+by)/2);if(ay===by)ctx.rotate(Math.PI/2)
    const bar=(x,y,w,h,color)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,.045);ctx.fillStyle=color;ctx.fill()}
    ctx.shadowColor='#3b201080';ctx.shadowBlur=unit*.05;ctx.shadowOffsetY=unit*.03
    bar(-.52,-.065,1.04,.13,'#8a5128');ctx.shadowColor='transparent'
    bar(-.5,-.05,1,.055,'#c98a4d')
    for(const x of [-.47,-.17,.13,.41]){bar(x-.035,-.12,.13,.24,'#8a5128');bar(x-.018,-.1,.095,.17,'#e0a565')}
    ctx.restore()
  }

  function step(dt,now){
    let busy=false
    for(let k=later.length;k--;)if(later[k][0]<=now)later.splice(k,1)[0][1]()
    if(later.length)busy=true
    // Follow the wanted path: first wind back to where both agree, then go on.
    let same=0
    while(same<trail.length&&same<goal.length&&trail[same]===goal[same])same++
    const back=same<trail.length,want=back?same-1:goal.length-1,before=drawn
    if(!back&&trail.length!==goal.length)trail=goal.slice()
    const pace=reduce?1:1-Math.exp(-dt*(back?20:27))
    drawn+=(want-drawn)*pace
    if(Math.abs(want-drawn)<.004)drawn=want
    else busy=true
    if(back&&drawn<=want+.03){trail=goal.slice();drawn=Math.min(drawn,want);busy=true}
    ball.roll+=(drawn-before)*3.1
    const spring=(o,to,stiff,damp)=>{
      const f=(to-o.x)*stiff-o.v*damp
      o.v+=f*dt;o.x+=o.v*dt
      if(Math.abs(to-o.x)+Math.abs(o.v)*.05<.002){o.x=to;o.v=0;return}
      busy=true
    }
    const chase=parade?parade.at:Math.max(0,drawn-.98)
    if(parade){
      parade.at=reduce?goal.length-1:Math.min(goal.length-1,parade.at+dt*parade.pace)
      if(parade.at<goal.length-1)busy=true
      else if(!parade.over){parade.over=true;parade.done?.()}
      cat=parade.at
    }else{
      cat+=(chase-cat)*(reduce?1:1-Math.exp(-dt*15))
      if(Math.abs(chase-cat)<.004)cat=chase
      else busy=true
    }
    if(!reduce&&seen(cat)===1&&Math.abs(chase-cat)>.12&&hop.x<.03)hop.v+=1.1
    spring(hop,0,320,17)
    for(const p of [0,1]){ball.push[p]*=Math.exp(-dt*13);if(Math.abs(ball.push[p])>.003)busy=true;else ball.push[p]=0}
    const shrink=parade?0:1
    ball.size+=(shrink-ball.size)*(reduce?1:1-Math.exp(-dt*9));if(Math.abs(shrink-ball.size)>.004)busy=true
    cells.forEach((c,i)=>{
      const k=goal.indexOf(i),on=k>=0&&k<=drawn+.45
      if(on&&!c.on){if(!reduce)c.v+=5.4;c.color=padOf(k)}
      c.on=on
      const to=on?1:0
      c.cover+=(to-c.cover)*(reduce?1:1-Math.exp(-dt*13))
      if(Math.abs(to-c.cover)>.004)busy=true;else c.cover=to
      spring(c,0,300,13)
      c.bump*=Math.exp(-dt*7);c.shake*=Math.exp(-dt*6)
      if(c.bump>.004||c.shake>.004)busy=true;else c.bump=c.shake=0
    })
    return busy
  }
  // The patch below square `k` of the path takes the color of its thread.
  const segments=way=>{let s=-1;return way.map(i=>{if(b.number[i]&&b.number[i]<b.stops.length)s++;return Math.max(0,s)})}
  const padOf=k=>wool(segments(goal)[k]??0)[1]

  function draw(now){
    if(!n||!unit)return false
    const dt=clamp((now-last)/1000,.001,.034);last=now
    const busy=step(dt,now)
    // Small idle movements need no more than thirty pictures a second.
    if(!busy&&!fresh&&now-draw.at<32)return idle()
    draw.at=now;fresh=false
    const m=margin
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.setTransform(unit,0,0,unit,m*unit,m*unit)
    if(sheet.complete&&sheet.naturalWidth)cells.forEach((c,i)=>{
      if(b.gone.has(i))return
      const [x,y]=at(i),k=1+clamp(c.x,-.2,.3),s=wide.pad*k
      if(c.cover<1)ctx.drawImage(pad('pad-10','#fff9ea',(i+Math.floor(i/n)*(n%2?0:1))%2?.62:.48),x-s/2,y-s/2,s,s)
      if(c.cover>0){ctx.globalAlpha=c.cover;ctx.drawImage(pad('pad-'+c.color,'#fffdf5',.4),x-s/2,y-s/2,s,s);ctx.globalAlpha=1}
    })
    b.gaps.forEach(gap)
    b.holes.forEach(hole)
    for(const i of glow){
      const [x,y]=at(i),r=.44+(reduce?0:.02*Math.sin(now/230))
      ctx.beginPath();ctx.roundRect(x-r,y-r,2*r,2*r,.16);ctx.fillStyle='#fff3a899';ctx.fill()
      ctx.lineWidth=.1;ctx.strokeStyle='#7a4513';ctx.stroke();ctx.lineWidth=.055;ctx.strokeStyle='#ffd83d';ctx.stroke()
    }
    colors=segments(trail).map(k=>wool(k)[0])
    thread(0,drawn)
    b.walls.forEach(fence);b.doors.forEach(door)
    if(ghost?.line.length>1){
      const color=ghost.bad?'#d8453c':'#2b9a5b'
      ctx.beginPath();ghost.line.forEach((i,k)=>k&&!leap(ghost.line,k)?ctx.lineTo(...at(i)):ctx.moveTo(...at(i)))
      ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=.2;ctx.strokeStyle='#fffdf4d9';ctx.stroke()
      ctx.setLineDash([.12,.19]);ctx.lineDashOffset=reduce?0:-now/900%.31;ctx.lineWidth=.11;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([])
      const [x,y]=at(ghost.line.at(-1))
      ctx.beginPath();ctx.arc(x,y,.15,0,7);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=.04;ctx.strokeStyle='#fffdf4';ctx.stroke()
    }
    ears(b.last)
    for(const i of b.stops)button(i,now)
    const [hx,hy]=point(drawn),[cx,cy]=point(cat),near=clamp(drawn,0,1)
    const bx=hx+(1-near)*.27+ball.push[0],by=hy+(1-near)*.27+ball.push[1],color=wool(segments(goal).at(-1)??0)[0]
    face=parade?[0,1]:[bx-cx,by-cy]
    const showBall=()=>{const r=ball.size*seen(drawn);if(r>.03)wrapped(bx,by,(.21+.1*near)*r,ball.roll,color)}
    if(by<cy-.2){showBall();kitten(cx,cy,now)}
    else{kitten(cx,cy,now);showBall()}
    if(busy)return true
    return idle()
  }
  draw.at=0
  // After a while without a touch even the tail lies still.
  let stirred=0
  const idle=()=>!reduce&&!document.hidden&&performance.now()-stirred<45000

  return {
    // `path` is shown at once. `look` picks the fur.
    reset(board,path,look,won,where){
      b=board;place=where;n=b.n;goal=path.slice();trail=path.slice();drawn=path.length-1;cat=won?drawn:Math.max(0,drawn-.98)
      cells=Array.from({length:n*n},()=>({cover:0,on:false,color:10,x:0,v:0,bump:0,shake:0}))
      goal.forEach((i,k)=>Object.assign(cells[i],{cover:1,on:true,color:padOf(k)}))
      coat=look;later.length=0;parade=won?{at:drawn,over:true}:null;ball.size=won?0:1;hop.x=hop.v=0;ghost=null;glow=[]
      arrived=goal.reduce((v,i)=>Math.max(v,b.number[i]),0)
      stirred=performance.now();fit()
      // Squares come up in a wave when a board is laid out.
      if(!reduce)cells.forEach((c,i)=>{c.x=-.18;c.v=0;after((i%n+Math.floor(i/n))*24,()=>{c.v+=3})})
    },
    go(path){
      goal=path.slice();arrived=goal.reduce((v,i)=>Math.max(v,b.number[i]),0);stirred=performance.now();wake()
    },
    bump(i){cells[i].bump=1;wake()},
    // The ball knocks against something and bounces back.
    knock(from,to){
      const [ax,ay]=at(from),[bx,by]=at(to)
      ball.push=[(bx-ax)*.24,(by-ay)*.24];if(b.number[to])cells[to].shake=1
      wake()
    },
    pop(i,v=4){cells[i].v+=v;wake()},
    jump(v=5){hop.v+=reduce?0:v;wake()},
    show(cellsToGlow=[],line){glow=cellsToGlow;ghost=line;fresh=true;wake()},
    // The cat runs along the finished thread while a wave follows it.
    parade(ms,done){
      parade={at:0,pace:(goal.length-1)/(ms/1000),done}
      if(!reduce)goal.forEach((i,k)=>after(k*ms/goal.length,()=>{cells[i].v+=5;hop.v+=.5}))
      wake()
    },
    stir(){const slept=!idle();stirred=performance.now();if(slept)wake()},
    get catCell(){const [x,y]=point(cat);return Math.floor(y)*n+Math.floor(x)}
  }
}
// A finished board in small, for the list of levels.
export function thumb(canvas,b,way){
  const s=112,ctx=canvas.getContext('2d'),u=s/b.n
  canvas.width=canvas.height=s
  let k=-1
  const seg=way.map(i=>{if(b.number[i]&&b.number[i]<b.stops.length)k++;return Math.max(0,k)})
  way.forEach((i,j)=>{ctx.fillStyle=mix(wool(seg[j])[0],'#fffdf5',.55);ctx.fillRect(i%b.n*u,Math.floor(i/b.n)*u,u+.5,u+.5)})
  ctx.lineCap='round';ctx.lineWidth=u*.4
  const at=i=>[(i%b.n+.5)*u,(Math.floor(i/b.n)+.5)*u]
  for(let j=1;j<way.length;j++)if(b.twin[way[j]]!==way[j-1]){ctx.beginPath();ctx.moveTo(...at(way[j-1]));ctx.lineTo(...at(way[j]));ctx.strokeStyle=wool(seg[j-1])[0];ctx.stroke()}
}
