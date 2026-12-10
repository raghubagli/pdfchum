const {PDFDocument,StandardFonts,rgb,degrees}=PDFLib;
pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const $=s=>document.querySelector(s);
let mt;
function msg(t,k='info',keep){const m=$('#msg');m.textContent=t;m.className='mb-4';m.style.background=`var(--${k==='err'?'err-bg':k==='ok'?'ok-bg':'info-bg'})`;m.style.color=`var(--${k==='err'?'err':k==='ok'?'ok':'info'})`;clearTimeout(mt);if(k!=='err'&&!keep)mt=setTimeout(clr,7000)}
function clr(){$('#msg').className='hid'}
async function run(b,label,fn){const t=b.textContent;b.disabled=true;b.classList.add('loading');b.textContent=label;clr();try{await fn()}catch(e){console.error(e);msg(e.message||'Something went wrong. Please try again.','err')}finally{b.disabled=false;b.classList.remove('loading');b.textContent=t}}
const isPdf=f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name);
const rd=f=>f.arrayBuffer();
async function loadPdf(buf){try{return await PDFDocument.load(buf)}catch(e){throw new Error('Couldn’t read that PDF. It may be damaged or password-protected.')}}
const stem=n=>n.replace(/\.[^.]+$/,'');
function autoName(id,name,suffix){const el=$(id);if(name&&!el.dataset.dirty)el.value=stem(name)+'_'+suffix}
const fname=(id,d)=>(($(id).value||'').replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]+/g,'_').trim()||d)+'.pdf';
async function save(bytes,name,type='application/pdf'){
  const blob=new Blob([bytes],{type});
  const dl=window.claude?await claude.use('downloads'):null;
  if(dl){
    try{await dl.save({filename:name,data:blob});msg('Done! Saved '+name,'ok')}
    catch(e){if(e&&e.code==='declined')msg('Download cancelled.','info');else throw new Error('Couldn’t save the file'+(e&&e.message?': '+e.message:'.'))}
    return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);msg('Done! Saved '+name,'ok')
}
async function renderPage(bytes,n,cv,w=460){
  const d=await pdfjsLib.getDocument({data:new Uint8Array(bytes).slice()}).promise;
  const p=await d.getPage(Math.min(Math.max(1,n),d.numPages));
  const s=w/p.getViewport({scale:1}).width*(devicePixelRatio>1?2:1),v=p.getViewport({scale:s});
  cv.width=v.width;cv.height=v.height;cv.style.width='100%';cv.style.maxWidth=w+'px';
  await p.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;
}
function seg(id,cb){$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;$(id).querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));clr();cb(b.dataset.m)})}
function list(el,arr,draw){const box=$(el);box.innerHTML='';arr.forEach((it,i)=>{const r=document.createElement('div');r.className='row';
  const n=document.createElement('span');n.className='flex-1 truncate text-sm';n.textContent=(i+1)+'. '+it.name;r.append(n);
  [['↑',()=>i>0&&([arr[i-1],arr[i]]=[arr[i],arr[i-1]]),'Move up'],['↓',()=>i<arr.length-1&&([arr[i+1],arr[i]]=[arr[i],arr[i+1]]),'Move down'],['✕',()=>arr.splice(i,1),'Remove']].forEach(([t,f,a])=>{const b=document.createElement('button');b.className='btn2';b.textContent=t;b.setAttribute('aria-label',a);b.onclick=()=>{f();list(el,arr)};r.append(b)});
  box.append(r)});arr.onchange&&arr.onchange()}
function pickRanges(str,n){
  if(!str.trim())throw new Error('Enter the pages to extract, for example 1-3, 5.');
  const out=[];for(const part of str.split(',')){const m=part.trim().match(/^(\d+|end)(?:\s*-\s*(\d+|end))?$/i),T=x=>/end/i.test(x)?n:+x;
    if(!m)throw new Error('“'+part.trim()+'” isn’t a valid range. Use a format like 1-3, 5.');
    const a=T(m[1]),b=m[2]?T(m[2]):a;if(a<1||b<a||b>n)throw new Error('Range '+part.trim()+' is outside this PDF (1–'+n+').');
    for(let i=a;i<=b;i++)out.push(i-1)}return out}

document.querySelectorAll('[id^="fn-"]').forEach(el=>el.addEventListener('input',()=>el.dataset.dirty=1));
/* tabs */
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('.tab');if(!b)return;
  document.querySelectorAll('.tab').forEach(t=>t.setAttribute('aria-selected',t===b));
  ['merge','wm','sign','conv'].forEach(k=>$('#p-'+k).classList.toggle('hid',k!==b.dataset.t));clr()});
seg('#seg-ms',m=>{$('#m-merge').classList.toggle('hid',m!=='merge');$('#m-split').classList.toggle('hid',m!=='split')});
seg('#seg-cv',m=>{$('#c-text').classList.toggle('hid',m!=='text');$('#c-img').classList.toggle('hid',m!=='img')});

/* merge */
const mg=[];mg.onchange=()=>mg.length&&autoName('#fn-merge',mg[0].name,'merged');
$('#mg-in').onchange=async e=>{for(const f of e.target.files){if(!isPdf(f)){msg('Skipped “'+f.name+'”: only PDF files can be merged.','err');continue}mg.push({name:f.name,buf:await rd(f)})}e.target.value='';list('#mg-list',mg)};
$('#mg-go').onclick=e=>run(e.currentTarget,'Merging…',async()=>{
  if(mg.length<2)throw new Error('Add at least two PDFs to merge.');
  const out=await PDFDocument.create();
  for(const it of mg){const d=await loadPdf(it.buf);(await out.copyPages(d,d.getPageIndices())).forEach(p=>out.addPage(p))}
  await save(await out.save(),fname('#fn-merge','merged'))});

/* split */
let sp=null;
$('#sp-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;
  if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{sp=await rd(f);const d=await loadPdf(sp);sp.n=d.getPageCount();autoName('#fn-split',f.name,'split');$('#sp-info').textContent=f.name+' · '+sp.n+' page'+(sp.n===1?'':'s')}catch(err){sp=null;$('#sp-info').textContent='';msg(err.message,'err')}};
const spMode=()=>document.querySelector('input[name="sp-mode"]:checked').value;
$('#sp-mode').onchange=()=>{const m=spMode();$('#sp-o-groups').classList.toggle('hid',m!=='groups');$('#sp-o-each').classList.toggle('hid',m!=='each')};
const lab=ix=>{const a=ix[0]+1,b=ix[ix.length-1]+1;return ix.every((v,i)=>v===ix[0]+i)?(a===b?''+a:a+'-'+b):'mixed'};
$('#sp-go').onclick=e=>run(e.currentTarget,'Splitting…',async()=>{
  if(!sp)throw new Error('Upload a PDF first.');
  const mode=spMode(),n=sp.n,d=await loadPdf(sp);let groups;
  if(mode==='each')groups=Array.from({length:n},(_,i)=>[i]);
  else{const s=$('#sp-groups').value;if(!s.trim())throw new Error('Enter the groups, for example 1-3, 4, 5.');
    groups=s.split(',').filter(p=>p.trim()).map(p=>pickRanges(p,n));
    if($('#sp-rest').checked){const used=new Set(groups.flat()),rest=[];for(let i=0;i<n;i++)if(!used.has(i))rest.push(i);if(rest.length)groups.push(rest)}}
  const base=fname('#fn-split','split').replace(/\.pdf$/i,''),parts=[];
  for(const[k,ix]of groups.entries()){const o=await PDFDocument.create();(await o.copyPages(d,ix)).forEach(p=>o.addPage(p));
    parts.push({name:mode==='each'?base+'_page-'+(ix[0]+1)+'.pdf':base+'_part'+(k+1)+'_p'+lab(ix)+'.pdf',bytes:await o.save()})}
  if(parts.length===1)return save(parts[0].bytes,base+'.pdf');
  const z=new JSZip();parts.forEach(p=>z.file(p.name,p.bytes));
  await save(await z.generateAsync({type:'blob'}),base+'.zip','application/zip')});

/* watermark */
let wm=null,wmTok=0,wmT;
const hex=h=>rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
async function makeWM(onlyFirst){
  if(!wm)throw new Error('Upload a PDF first.');
  const text=$('#wm-text').value.trim();if(!text)throw new Error('Enter the watermark text.');
  const size=Math.min(200,Math.max(8,+$('#wm-size').value||64)),th=+$('#wm-ang').value*Math.PI/180;
  const d=await loadPdf(wm),font=await d.embedFont(StandardFonts.HelveticaBold);
  let tw;try{tw=font.widthOfTextAtSize(text,size)}catch(e){throw new Error('The watermark uses characters this font can’t draw. Please use standard Latin letters.')}
  const pages=d.getPages();if(onlyFirst)pages.slice(1).forEach((_,i)=>d.removePage(1));
  d.getPages().forEach(p=>{const {width:w,height:h}=p.getSize(),a=tw/2,b=size*.35,c=Math.cos(th),s=Math.sin(th);
    p.drawText(text,{x:w/2-(a*c-b*s),y:h/2-(a*s+b*c),size,font,color:hex($('#wm-color').value),opacity:$('#wm-op').value/100,rotate:degrees(th*180/Math.PI)})});
  return d.save()}
function wmPreview(){clearTimeout(wmT);if(!wm)return;wmT=setTimeout(async()=>{const t=++wmTok;try{const b=await makeWM(true);if(t!==wmTok)return;await renderPage(b,1,$('#wm-pv'));$('#wm-ph').classList.add('hid')}catch(e){$('#wm-ph').classList.remove('hid');$('#wm-ph').textContent=e.message}},250)}
$('#wm-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{wm=await rd(f);await loadPdf(wm);$('#wm-name').textContent=f.name;autoName('#fn-wm',f.name,'watermarked');wmPreview()}catch(err){wm=null;msg(err.message,'err')}};
['#wm-text','#wm-color','#wm-size','#wm-op','#wm-ang'].forEach(s=>$(s).addEventListener('input',()=>{$('#wm-opv').textContent=$('#wm-op').value;wmPreview()}));
$('#wm-go').onclick=e=>run(e.currentTarget,'Applying…',async()=>save(await makeWM(false),fname('#fn-wm','watermarked')));

/* sign */
let sg=null,drawn=false;
const pad=$('#pad'),px=pad.getContext('2d');px.lineWidth=3;px.lineCap=px.lineJoin='round';px.strokeStyle='#111';
let down=false;const pt=e=>{const r=pad.getBoundingClientRect();return[(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]};
pad.addEventListener('pointerdown',e=>{down=true;pad.setPointerCapture(e.pointerId);const[x,y]=pt(e);px.beginPath();px.moveTo(x,y);px.lineTo(x+.01,y);px.stroke();drawn=true});
pad.addEventListener('pointermove',e=>{if(!down)return;const[x,y]=pt(e);px.lineTo(x,y);px.stroke()});
['pointerup','pointercancel'].forEach(t=>pad.addEventListener(t,()=>down=false));
$('#sg-clear').onclick=()=>{px.clearRect(0,0,pad.width,pad.height);drawn=false};
async function sgPreview(){if(!sg)return;try{await renderPage(sg,+$('#sg-page').value||1,$('#sg-pv'),380);$('#sg-ph').classList.add('hid')}catch(e){}}
$('#sg-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{sg=await rd(f);const d=await loadPdf(sg);sg.n=d.getPageCount();$('#sg-name').textContent=f.name;autoName('#fn-sign',f.name,'signed');$('#sg-of').textContent='(of '+sg.n+')';$('#sg-page').max=sg.n;sgPreview()}catch(err){sg=null;msg(err.message,'err')}};
$('#sg-page').addEventListener('change',sgPreview);
function inkCrop(){const d=px.getImageData(0,0,pad.width,pad.height).data;let x0=pad.width,y0=pad.height,x1=-1,y1=-1;
  for(let y=0;y<pad.height;y++)for(let x=0;x<pad.width;x++)if(d[(y*pad.width+x)*4+3]>0){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)return null;const m=6;x0=Math.max(0,x0-m);y0=Math.max(0,y0-m);x1=Math.min(pad.width-1,x1+m);y1=Math.min(pad.height-1,y1+m);
  const c=document.createElement('canvas');c.width=x1-x0+1;c.height=y1-y0+1;c.getContext('2d').drawImage(pad,x0,y0,c.width,c.height,0,0,c.width,c.height);return c}
let area=null,ds=null;const wrap=$('#sg-wrap'),box=$('#sg-box');
function showBox(){if(!area){box.classList.add('hid');return}box.classList.remove('hid');Object.assign(box.style,{left:area.x0*100+'%',top:area.y0*100+'%',width:(area.x1-area.x0)*100+'%',height:(area.y1-area.y0)*100+'%'})}
const fr=e=>{const r=$('#sg-pv').getBoundingClientRect();return[Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))]};
wrap.addEventListener('pointerdown',e=>{if(!sg)return;wrap.setPointerCapture(e.pointerId);ds=fr(e)});
wrap.addEventListener('pointermove',e=>{if(!ds)return;const p=fr(e);if(Math.abs(p[0]-ds[0])<.02&&Math.abs(p[1]-ds[1])<.02)return;
  area={x0:Math.min(ds[0],p[0]),y0:Math.min(ds[1],p[1]),x1:Math.max(ds[0],p[0]),y1:Math.max(ds[1],p[1])};$('#sg-pos').value='x';showBox()});
wrap.addEventListener('pointerup',e=>{if(!ds)return;const p=fr(e);
  if(Math.abs(p[0]-ds[0])<.02&&Math.abs(p[1]-ds[1])<.02){const w=.3,h=.1,x0=Math.min(Math.max(p[0]-w/2,0),1-w),y0=Math.min(Math.max(p[1]-h/2,0),1-h);area={x0,y0,x1:x0+w,y1:y0+h};$('#sg-pos').value='x';showBox()}
  ds=null});
$('#sg-pos').addEventListener('change',()=>{if($('#sg-pos').value!=='x'){area=null;showBox()}else if(!area)msg('Now drag on the page preview to mark the signature area.','info')});
$('#sg-go').onclick=e=>run(e.currentTarget,'Signing…',async()=>{
  if(!sg)throw new Error('Upload a PDF first.');
  const n=parseInt($('#sg-page').value,10);if(!(n>=1&&n<=sg.n))throw new Error('Page number must be between 1 and '+sg.n+'.');
  const ink=inkCrop();if(!ink)throw new Error('Draw your signature in the box first.');
  const d=await loadPdf(sg),img=await d.embedPng(ink.toDataURL('image/png')),pg=d.getPage(n-1),{width:w,height:h}=pg.getSize(),pos=$('#sg-pos').value,ar=ink.width/ink.height;
  let sw,sh,x,y;
  if(pos==='x'){
    if(!area)throw new Error('Drag on the page preview to mark where the signature should go.');
    const bw=(area.x1-area.x0)*w,bh=(area.y1-area.y0)*h;sw=Math.min(bw,bh*ar);sh=sw/ar;
    x=area.x0*w+(bw-sw)/2;y=h-area.y1*h+(bh-sh)/2;
  }else{sw=Math.min(180,w/3);sh=sw/ar;if(sh>70){sh=70;sw=sh*ar}x=pos==='l'?36:pos==='c'?(w-sw)/2:w-sw-36;y=30}
  pg.drawImage(img,{x,y,width:sw,height:sh});
  await save(await d.save(),fname('#fn-sign','signed'))});

/* documents -> pdf */
const docs=[];docs.onchange=()=>docs.length&&autoName('#fn-text',docs[0].name,'converted');const ext=n=>(n.split('.').pop()||'').toLowerCase(),OK=['txt','md','csv','log','docx','xlsx','xls','pptx'];
const dec=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
async function extractText(f){const e=ext(f.name);
  if(['txt','md','csv','log'].includes(e))return f.text();
  if(e==='docx')return(await mammoth.extractRawText({arrayBuffer:await rd(f)})).value;
  if(e==='xlsx'||e==='xls'){const wb=XLSX.read(await rd(f),{type:'array'});return wb.SheetNames.map(n=>'=== '+n+' ===\n'+XLSX.utils.sheet_to_csv(wb.Sheets[n],{FS:'  |  '}).trim()).join('\n\n')}
  const z=await JSZip.loadAsync(await rd(f)),names=Object.keys(z.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.match(/\d+/g).pop())-parseInt(b.match(/\d+/g).pop())),out=[];
  for(const[i,n]of names.entries()){const x=await z.files[n].async('string');out.push('--- Slide '+(i+1)+' ---\n'+dec(x.replace(/<\/a:p>/g,'\n').replace(/<[^>]+>/g,'')).trim())}
  return out.join('\n\n')}
$('#dc-in').onchange=e=>{for(const f of e.target.files){const x=ext(f.name);
  if(['doc','ppt','odt','odp','ods'].includes(x)){msg('“'+f.name+'” is an older format. Save it as .docx, .pptx or .xlsx first.','err');continue}
  if(!OK.includes(x)){msg('Skipped “'+f.name+'”: unsupported file type.','err');continue}
  docs.push({name:f.name,f,ext:x})}
  e.target.value='';list('#dc-list',docs)};
const TXT=['txt','md','csv','log'],P=.75,sleep=t=>new Promise(r=>setTimeout(r,t));
function stage(){const s=document.createElement('div');s.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none;z-index:-1;background:#fff;color:#000';s.className='dpv';
  s.innerHTML='<style>.dpv,.dpv *{box-sizing:content-box}.dpv p,.dpv span{margin-block:0}.xl{padding:16px;display:inline-block;background:#fff;font:12px Arial,sans-serif}.xl h3{font:bold 15px Arial;margin:0 0 8px}.xl table{border-collapse:collapse}.xl td{border:1px solid #b5b5b5;padding:3px 7px;white-space:pre;vertical-align:top}</style>';document.body.append(s);return s}
const flat=c=>{const t=document.createElement('canvas');t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,t.width,t.height);x.drawImage(c,0,0);return t};
const blank=c=>{const t=document.createElement('canvas');t.width=t.height=24;const x=t.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,24,24);const d=x.getImageData(0,0,24,24).data;let mn=255,mx=0;for(let i=0;i<d.length;i+=4){const v=d[i]+d[i+1]+d[i+2];mn=Math.min(mn,v);mx=Math.max(mx,v)}return mx-mn<12};
async function shot(el,sc){const o={scale:sc,backgroundColor:'#ffffff',useCORS:true,logging:false};
  try{const c=flat(await html2canvas(el,{...o,foreignObjectRendering:true}));if(!blank(c))return c}catch(_){}
  return flat(await html2canvas(el,o))}
async function putPage(d,c,w,h){const img=await d.embedJpg(c.toDataURL('image/jpeg',.92)),p=d.addPage([w*P,h*P]);p.drawImage(img,{x:0,y:0,width:w*P,height:h*P})}
async function putSliced(d,c,cssW,pw,ph,m){const k=Math.min(1,(pw-2*m)/(cssW*P)),r=c.width/cssW,pt=P*k,sh=Math.floor((ph-2*m)/pt*r);
  for(let y=0;y<c.height;y+=sh){const hh=Math.min(sh,c.height-y),t=document.createElement('canvas');t.width=c.width;t.height=hh;const x=t.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,t.width,hh);x.drawImage(c,0,y,c.width,hh,0,0,c.width,hh);
    const img=await d.embedJpg(t.toDataURL('image/jpeg',.92)),p=d.addPage([pw,ph]);p.drawImage(img,{x:m,y:ph-m-hh/r*pt,width:c.width/r*pt,height:hh/r*pt})}}
async function addRich(d,it){const buf=await rd(it.f),st=stage();
  try{
    if(it.ext==='docx'){await docx.renderAsync(buf,st,null,{inWrapper:false,breakPages:true});await sleep(200);
      const secs=[...st.querySelectorAll('section.docx')];if(!secs.length)throw new Error('No pages rendered');
      for(const s of secs)await putPage(d,await shot(s,secs.length>25?1.5:2),s.offsetWidth,s.offsetHeight)}
    else if(it.ext==='pptx'){const w=960,h=540,pv=pptxPreview.init(st,{width:w,height:h});await pv.preview(buf);await sleep(400);
      const sl=[...st.querySelectorAll('.pptx-preview-slide-wrapper')];if(!sl.length)throw new Error('No slides rendered');
      for(const s of sl)await putPage(d,await shot(s,sl.length>25?1.5:2),w,h)}
    else{const wb=XLSX.read(buf,{type:'array'});
      for(const n of wb.SheetNames){const box=document.createElement('div');box.className='xl';const t=document.createElement('h3');t.textContent=n;box.append(t);
        const w=document.createElement('div');w.innerHTML=XLSX.utils.sheet_to_html(wb.Sheets[n],{header:'',footer:''});box.append(w);st.append(box);
        await putSliced(d,await shot(box,2),box.offsetWidth,842,595,28);box.remove()}}
  }finally{st.remove()}}
$('#tx-go').onclick=e=>run(e.currentTarget,'Creating…',async()=>{
  if(!docs.length)throw new Error('Add at least one document first.');
  const d=await PDFDocument.create(),font=await d.embedFont(StandardFonts.Helvetica),W=595,H=842,M=50,S=11,L=15,mw=W-2*M,ok=new Map(),fell=[];let bad=0,pg,y;
  const clean=t=>Array.from(t).map(c=>{if(c==='\n')return c;let v=ok.get(c);if(v===undefined){try{font.widthOfTextAtSize(c,S);v=true}catch(_){v=false}ok.set(c,v)}if(!v){bad++;return'?'}return c}).join('');
  const np=()=>{pg=d.addPage([W,H]);y=H-M},line=t=>{if(y<M)np();if(t)pg.drawText(t,{x:M,y,size:S,font});y-=L};
  const addText=raw=>{np();const text=clean(raw.replace(/\r/g,'').replace(/\u00a0/g,' ').replace(/\t/g,'    '));
    for(const para of text.split('\n')){let cur='';for(const w of para.split(' ')){const t=cur?cur+' '+w:w;if(font.widthOfTextAtSize(t,S)<=mw)cur=t;else{if(cur)line(cur);cur=w}}line(cur)}};
  for(const it of docs){
    if(!TXT.includes(it.ext)){const n0=d.getPageCount();
      try{await addRich(d,it);continue}catch(err){console.error(err);while(d.getPageCount()>n0)d.removePage(d.getPageCount()-1);fell.push(it.name)}}
    try{addText(await extractText(it.f))}catch(err){console.error(err);throw new Error('Couldn’t read “'+it.name+'”. It may be damaged or password-protected.')}}
  await save(await d.save(),fname('#fn-text','document'));
  const notes=[];if(fell.length)notes.push('Couldn’t keep the original layout of '+fell.join(', ')+', so plain text was used.');if(bad)notes.push(bad+' unsupported character(s) were replaced with “?”.');
  if(notes.length)msg('Saved. '+notes.join(' '),'info',true)});

/* images -> pdf */
const ims=[];ims.onchange=()=>ims.length&&autoName('#fn-img',ims[0].name,'converted');
$('#im-in').onchange=async e=>{for(const f of e.target.files){const png=f.type==='image/png'||/\.png$/i.test(f.name),jpg=/jpe?g/i.test(f.type)||/\.jpe?g$/i.test(f.name);
  if(!png&&!jpg){msg('Skipped “'+f.name+'”: only JPG and PNG images are supported.','err');continue}ims.push({name:f.name,buf:await rd(f),png})}e.target.value='';list('#im-list',ims)};
$('#im-go').onclick=e=>run(e.currentTarget,'Creating…',async()=>{
  if(!ims.length)throw new Error('Add at least one JPG or PNG image.');
  const d=await PDFDocument.create(),W=595,H=842,M=36;
  for(const it of ims){let img;try{img=it.png?await d.embedPng(it.buf):await d.embedJpg(it.buf)}catch(err){throw new Error('Couldn’t read “'+it.name+'”. The image may be corrupted.')}
    const k=Math.min((W-2*M)/img.width,(H-2*M)/img.height,1),w=img.width*k,h=img.height*k,p=d.addPage([W,H]);
    p.drawImage(img,{x:(W-w)/2,y:(H-h)/2,width:w,height:h})}
  await save(await d.save(),fname('#fn-img','images'))});
