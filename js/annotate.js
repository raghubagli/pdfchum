/* ===== annotate ===== */
const AN_HINT={hl:'Drag across text to highlight it. Over text, the highlight snaps to the lines.',ul:'Drag across text to underline it.',st:'Drag across text to strike it through.',pen:'Draw freely with your mouse, finger or stylus.',rect:'Drag to draw a box.',ell:'Drag to draw a circle or oval.',arrow:'Drag from where the arrow starts to where it points.',note:'Click where you want a comment. It becomes a sticky note that opens in any PDF reader.',eraser:'Click a mark or a note to remove it.'};
const AN_GROUP=t=>t==='hl'||t==='note'?t:'ink',SVGNS='http://www.w3.org/2000/svg';
let an=null,anTool='hl',anW=3,anAct=null,anId=0,anText=[],anPop=null;
const anCol={hl:'#facc15',ink:'#ef4444',note:'#facc15'};
const AV=pageView({box:'#an-box',cv:'#an-cv',pg:'#an-pg',prev:'#an-prev',next:'#an-next',beforeChange:()=>anPopClose(true),onRender:anOnRender});
const anSvg=$('#an-svg');

$('#an-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{const buf=await rd(f);await loadPdf(buf);anPopClose(false);an={buf,marks:[]};$('#an-name').textContent=f.name;autoName('#fn-ann',f.name,'annotated');$('#an-ui').classList.remove('hid');await AV.open(buf)}
  catch(err){console.error(err);an=null;msg(err.message||'Couldn’t open that PDF.','err')}};

async function anOnRender(p){anSvg.setAttribute('viewBox','0 0 '+AV.W+' '+AV.H);anText=[];
  try{const one=p.getViewport({scale:1}),tc=await p.getTextContent();
    anText=tc.items.filter(it=>it.str&&it.str.trim()).map(it=>{const m=pdfjsLib.Util.transform(one.transform,it.transform),h=Math.hypot(m[2],m[3]);
      if(Math.abs(m[1])>.01*h||!h)return null;return{x0:m[4],x1:m[4]+it.width,y:m[5],t:m[5]-.82*h,b:m[5]+.24*h}}).filter(Boolean)}catch(_){}
  anDraw()}

/* text lines under a dragged box, so highlights follow the text like a selection */
function anSnap(x0,y0,x1,y1){if(y1<y0)[x0,y0,x1,y1]=[x1,y1,x0,y0];const ym=(y0+y1)/2,its=anText.filter(t=>((t.t<=ym&&t.b>=ym)||(t.b>y0&&t.t<y1&&Math.min(t.b,y1)-Math.max(t.t,y0)>.3*(t.b-t.t)))&&t.x1>Math.min(x0,x1)-2&&t.x0<Math.max(x0,x1)+2);
  if(!its.length)return null;its.sort((a,b)=>a.y-b.y);const lines=[];
  for(const t of its){const l=lines.find(l=>Math.abs(l.y-t.y)<.4*(t.b-t.t));if(l){l.x0=Math.min(l.x0,t.x0);l.x1=Math.max(l.x1,t.x1);l.t=Math.min(l.t,t.t);l.b=Math.max(l.b,t.b)}else lines.push({...t})}
  lines.sort((a,b)=>a.y-b.y);const one=lines.length===1,out=[];
  lines.forEach((l,i)=>{const a=one?Math.max(l.x0,Math.min(x0,x1)):i===0?Math.max(l.x0,x0):l.x0,b=one?Math.min(l.x1,Math.max(x0,x1)):i===lines.length-1?Math.min(l.x1,x1):l.x1;if(b-a>1)out.push([a,l.t,b-a,l.b-l.t])});
  return out.length?out:null}

/* shapes as path commands in page points (top-left origin); used both on screen and when saving */
function anGeo(m){const R=(x,y,w,h)=>[['M',x,y],['L',x+w,y],['L',x+w,y+h],['L',x,y+h],['Z']];
  switch(m.t){
    case'hl':return m.rects.map(r=>({c:R(...r),fill:1}));
    case'ul':case'st':return m.rects.map(([x,y,w,h])=>{const yy=m.t==='ul'?y+h*.94:y+h*.56;return{c:[['M',x,yy],['L',x+w,yy]],w:Math.max(.8,h*.08)}});
    case'pen':return[{c:m.pts.map((p,i)=>[i?'L':'M',p[0],p[1]]),w:m.w}];
    case'rect':{const[x0,y0,x1,y1]=m.a;return[{c:R(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0)),w:m.w}]}
    case'ell':{const[x0,y0,x1,y1]=m.a,cx=(x0+x1)/2,cy=(y0+y1)/2,rx=Math.abs(x1-x0)/2,ry=Math.abs(y1-y0)/2,k=.5523;
      return[{c:[['M',cx+rx,cy],['C',cx+rx,cy+k*ry,cx+k*rx,cy+ry,cx,cy+ry],['C',cx-k*rx,cy+ry,cx-rx,cy+k*ry,cx-rx,cy],['C',cx-rx,cy-k*ry,cx-k*rx,cy-ry,cx,cy-ry],['C',cx+k*rx,cy-ry,cx+rx,cy-k*ry,cx+rx,cy],['Z']],w:m.w}]}
    case'arrow':{const[x0,y0,x1,y1]=m.a,g=Math.atan2(y1-y0,x1-x0),L=Math.max(9,m.w*4),A=.45;
      return[{c:[['M',x0,y0],['L',x1,y1],['M',x1-L*Math.cos(g-A),y1-L*Math.sin(g-A)],['L',x1,y1],['L',x1-L*Math.cos(g+A),y1-L*Math.sin(g+A)]],w:m.w}]}}
  return[]}
const toD=(c,f=(x,y)=>[x,y])=>c.map(([op,...n])=>{if(op==='Z')return'Z';const o=[];for(let i=0;i<n.length;i+=2)o.push(...f(n[i],n[i+1]).map(v=>+v.toFixed(2)));return op+o.join(' ')}).join(' ');
function anPath(g,col,id,hit){const p=document.createElementNS(SVGNS,'path');p.setAttribute('d',toD(g.c));
  if(hit){p.setAttribute('fill',g.fill?'transparent':'none');p.setAttribute('stroke','transparent');p.setAttribute('stroke-width',Math.max(10,(g.w||0)+8));p.setAttribute('pointer-events',g.fill?'all':'stroke');p.dataset.id=id;p.style.cursor='pointer'}
  else if(g.fill){p.setAttribute('fill',col);p.setAttribute('fill-opacity','.4');p.style.mixBlendMode='multiply'}
  else{p.setAttribute('fill','none');p.setAttribute('stroke',col);p.setAttribute('stroke-width',g.w);p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round')}
  return p}
function anDraw(){anSvg.innerHTML='';const notes=$('#an-notes');notes.innerHTML='';if(!an)return;const er=anTool==='eraser';
  for(const m of an.marks.filter(m=>m.page===AV.page)){
    if(m.t==='note'){const b=document.createElement('button');b.type='button';b.className='an-note';b.style.left=m.x*AV.s+'px';b.style.top=m.y*AV.s+'px';b.style.background=m.color;b.title=m.text;b.setAttribute('aria-label','Comment: '+m.text);
      b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/></svg>';
      b.onclick=ev=>{ev.stopPropagation();if(anTool==='eraser'){an.marks.splice(an.marks.indexOf(m),1);anDraw()}else anPopOpen(m)};notes.append(b);continue}
    for(const g of anGeo(m))anSvg.append(anPath(g,m.color,m.id));
    if(er)for(const g of anGeo(m))anSvg.append(anPath(g,m.color,m.id,true))}
  if(anAct)anPreview()}
function anPreview(){const old=$('#an-pv');if(old)old.remove();const a=anAct;if(!a)return;let geo,col=anCol[AN_GROUP(a.t)];
  if(a.t==='pen')geo=anGeo({t:'pen',pts:a.pts,w:anW});
  else if(a.t==='hl'||a.t==='ul'||a.t==='st'){const[x0,y0]=a.p0,[x1,y1]=a.p1,r=anSnap(x0,y0,x1,y1);geo=anGeo({t:a.t,rects:r||[[Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.max(4,Math.abs(y1-y0))]]})}
  else geo=anGeo({t:a.t,a:[...a.p0,...a.p1],w:anW});
  const g=document.createElementNS(SVGNS,'g');g.id='an-pv';geo.forEach(x=>g.append(anPath(x,col)));anSvg.append(g)}

anSvg.addEventListener('pointerdown',ev=>{if(!an||ev.button>0)return;anPopClose(true);const t=anTool,p=AV.pt(ev);
  if(t==='eraser'){const id=ev.target.dataset&&ev.target.dataset.id;if(id){an.marks=an.marks.filter(m=>m.id!=id);anDraw()}return}
  if(t==='note'){anPopOpen({id:++anId,page:AV.page,t:'note',x:Math.min(p[0],AV.W-22/AV.s),y:Math.min(p[1],AV.H-22/AV.s),text:'',color:anCol.note},true);return}
  ev.preventDefault();anSvg.setPointerCapture(ev.pointerId);anAct={t,p0:p,p1:p,pts:[p]}});
anSvg.addEventListener('pointermove',ev=>{if(!anAct)return;const p=AV.pt(ev);anAct.p1=p;const l=anAct.pts[anAct.pts.length-1];if(anAct.t==='pen'&&Math.hypot(p[0]-l[0],p[1]-l[1])>.7)anAct.pts.push(p);anPreview()});
const anEnd=()=>{const a=anAct;anAct=null;if(!a)return;const[x0,y0]=a.p0,[x1,y1]=a.p1,big=Math.hypot(x1-x0,y1-y0)>=3,base={id:++anId,page:AV.page,t:a.t,color:anCol[AN_GROUP(a.t)]};let m=null;
  if(a.t==='hl'||a.t==='ul'||a.t==='st'){let r=big?anSnap(x0,y0,x1,y1):null;
    if(!r&&!big){const w=anText.find(t=>x0>=t.x0&&x0<=t.x1&&y0>=t.t&&y0<=t.b);if(w)r=[[w.x0,w.t,w.x1-w.x0,w.b-w.t]]}
    if(!r&&big)r=[[Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.max(4,Math.abs(y1-y0))]];if(r)m={...base,rects:r}}
  else if(a.t==='pen'){const pts=a.pts.length>1?a.pts:[a.p0,[a.p0[0]+.1,a.p0[1]]];m={...base,pts,w:anW}}
  else if(big)m={...base,a:[x0,y0,x1,y1],w:anW};
  if(m)an.marks.push(m);anDraw()};
anSvg.addEventListener('pointerup',anEnd);anSvg.addEventListener('pointercancel',anEnd);

/* comment pop-up */
function anPopOpen(m,isNew){anPopClose(true);const p=document.createElement('div');p.className='an-pop';
  p.innerHTML='<label class="lbl" for="an-pop-t">Comment</label><textarea id="an-pop-t" class="inp" rows="3" maxlength="2000"></textarea><div class="flex gap-2 mt-2"><button type="button" class="btn2" data-a="ok">Save</button>'+(isNew?'':'<button type="button" class="btn2" data-a="del">Delete</button>')+'<button type="button" class="btn2" data-a="x">Cancel</button></div>';
  const bw=parseFloat($('#an-box').style.width)||300;p.style.left=Math.max(4,Math.min(m.x*AV.s,bw-232))+'px';p.style.top=(m.y*AV.s+26)+'px';
  $('#an-box').append(p);const ta=p.querySelector('textarea');ta.value=m.text;anPop={el:p,m,isNew};
  p.addEventListener('pointerdown',e=>e.stopPropagation());
  p.onclick=e=>{const a=e.target.dataset&&e.target.dataset.a;if(a==='ok')anPopClose(true);else if(a==='del'){ta.value='';anPopClose(true)}else if(a==='x')anPopClose(false)};
  ta.onkeydown=e=>{if(e.key==='Escape')anPopClose(false);if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))anPopClose(true)};ta.focus()}
function anPopClose(keep){const P=anPop;if(!P)return;anPop=null;const v=P.el.querySelector('textarea').value.trim(),k=an?an.marks.indexOf(P.m):-1;P.el.remove();if(!an)return;
  if(keep){if(v){P.m.text=v;if(k<0)an.marks.push(P.m)}else if(k>=0)an.marks.splice(k,1)}anDraw()}

/* toolbar */
function anSwatches(){const c=anCol[AN_GROUP(anTool)];document.querySelectorAll('#an-sw .sw').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===c))}
$('#an-tools').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;anPopClose(true);anTool=b.dataset.t;
  document.querySelectorAll('#an-tools button').forEach(x=>x.setAttribute('aria-pressed',x===b));$('#an-hint').textContent=AN_HINT[anTool];
  $('#an-box').dataset.t=anTool;$('#an-wrow').classList.toggle('dim',!['pen','rect','ell','arrow'].includes(anTool));anSwatches();anDraw()});
$('#an-sw').addEventListener('click',e=>{const b=e.target.closest('.sw');if(!b)return;anCol[AN_GROUP(anTool)]=b.dataset.c;anSwatches()});
$('#an-w').onchange=()=>anW=+$('#an-w').value;
$('#an-undo').onclick=()=>{anPopClose(true);if(!an)return;for(let i=an.marks.length-1;i>=0;i--)if(an.marks[i].page===AV.page){an.marks.splice(i,1);break}anDraw()};
anSwatches();

$('#an-go').onclick=e=>run(e.currentTarget,'Saving…',async()=>{
  if(!an)throw new Error('Upload a PDF first.');anPopClose(true);
  if(!an.marks.length)throw new Error('Add at least one mark first: pick a tool and draw on the page.');
  const L=PDFLib,d=await loadPdf(an.buf),join=L.setLineJoin&&L.LineJoinStyle;
  for(const m of an.marks){const pg=d.getPage(m.page-1),V=vbox(pg),P=(x,y)=>V.map(x,V.H-y),col=hex(m.color);
    if(m.t==='note'){const a=P(m.x,m.y+20),b=P(m.x+20,m.y);
      const ann=d.context.obj({Type:'Annot',Subtype:'Text',Rect:[Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y)],Contents:L.PDFHexString.fromText(m.text),T:L.PDFHexString.fromText('PDFChum'),Name:'Comment',C:[col.red,col.green,col.blue],F:4,Open:false});
      pg.node.addAnnot(d.context.register(ann));continue}
    for(const g of anGeo(m)){const path=toD(g.c,(x,y)=>{const q=P(x,y);return[q.x,-q.y]}),o={x:0,y:0};
      if(g.fill)Object.assign(o,{color:col,opacity:.4},L.BlendMode?{blendMode:L.BlendMode.Multiply}:{});
      else Object.assign(o,{borderColor:col,borderWidth:g.w,borderLineCap:L.LineCapStyle.Round});
      if(join)pg.pushOperators(L.pushGraphicsState(),L.setLineJoin(L.LineJoinStyle.Round));
      pg.drawSvgPath(path,o);
      if(join)pg.pushOperators(L.popGraphicsState())}}
  await save(await d.save(),fname('#fn-ann','annotated'))});
