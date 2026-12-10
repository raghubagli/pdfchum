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
  ['merge','wm','sign','conv','edit','cmp'].forEach(k=>$('#p-'+k).classList.toggle('hid',k!==b.dataset.t));clr()});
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
  const ink=await sigCanvas();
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

/* ===== sign: uploaded signature ===== */
const {PDFName,PDFRawStream,PDFNumber,PDFArray}=PDFLib;
const sgSrc=()=>document.querySelector('input[name="sg-src"]:checked').value;let upImg=null;
function cropInk(c){const w=c.width,h=c.height,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let i=0;i<w;i++)if(d[(y*w+i)*4+3]>20){if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)return null;const m=4;x0=Math.max(0,x0-m);y0=Math.max(0,y0-m);x1=Math.min(w-1,x1+m);y1=Math.min(h-1,y1+m);
  const o=document.createElement('canvas');o.width=x1-x0+1;o.height=y1-y0+1;o.getContext('2d').drawImage(c,x0,y0,o.width,o.height,0,0,o.width,o.height);return o}
function procUpload(){if(!upImg)return null;const sc=Math.min(1,900/upImg.width),w=Math.max(1,Math.round(upImg.width*sc)),h=Math.max(1,Math.round(upImg.height*sc)),c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(upImg,0,0,w,h);
  if($('#sg-rmbg').checked){const im=x.getImageData(0,0,w,h),d=im.data;for(let i=0;i<d.length;i+=4){const m=Math.min(d[i],d[i+1],d[i+2]),a=m>=235?0:m<=170?255:Math.round(255*(235-m)/65);d[i+3]=Math.min(d[i+3],a)}x.putImageData(im,0,0)}
  return cropInk(c)}
function upPrev(){const c=procUpload(),v=$('#sg-imgpv');if(!c){v.classList.add('hid');return}v.classList.remove('hid');v.width=c.width;v.height=c.height;v.getContext('2d').drawImage(c,0,0)}
$('#sg-img').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{upImg=await createImageBitmap(f);$('#sg-imgname').textContent=f.name;upPrev()}catch(_){upImg=null;msg('Couldn’t read that image. Please use a PNG or JPG.','err')}};
$('#sg-rmbg').onchange=upPrev;
document.querySelectorAll('input[name="sg-src"]').forEach(r=>r.onchange=()=>{$('#sg-draw').classList.toggle('hid',sgSrc()!=='draw');$('#sg-up').classList.toggle('hid',sgSrc()!=='up')});
async function sigCanvas(){let c;if(sgSrc()==='draw'){c=inkCrop();if(!c)throw new Error('Draw your signature in the box first.')}
  else{if(!upImg)throw new Error('Upload your signature image first.');c=procUpload();if(!c)throw new Error('Couldn’t find a signature in that image. Try unticking “Remove white background”.')}return c}

/* ===== edit pdf ===== */
const FAM={H:'Helvetica,Arial,sans-serif',T:'"Times New Roman",Times,serif',C:'"Courier New",Courier,monospace'};
const SF={H:['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique'],T:['TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic'],C:['Courier','CourierBold','CourierOblique','CourierBoldOblique']};
const FN={H:'Helvetica',T:'Times',C:'Courier'};
let ed=null,edPage=1,edEdits=[],edVp=null,edS=1,edTok=0,edAct=null,edId=0;
const edMode=()=>document.querySelector('#ed-seg [aria-pressed="true"]').dataset.m,h2=(r,g,b)=>'#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
function fontMatch(page,fn,st){let nm='';try{nm=page.commonObjs.get(fn).name||''}catch(_){}nm=nm.toLowerCase();const fam=(st[fn]&&st[fn].fontFamily)||'',b=/bold|black|heavy|semibold|demi/.test(nm),i=/italic|oblique/.test(nm);let f='H';
  if(/courier|mono|consol|typewriter/.test(nm)||fam==='monospace')f='C';
  else if(!/sans|arial|helvet|calibri|verdana|tahoma|gothic/.test(nm)&&(/times|serif|georgia|garamond|cambria|palatino|minion|roman|book/.test(nm)||fam==='serif'))f='T';
  return{f,b,i}}
function edSample(cx,cy,w,z){const cv=$('#ed-cv'),k=cv.width/parseFloat(cv.style.width),x0=Math.max(0,Math.floor((cx-1)*k)),y0=Math.max(0,Math.floor((cy-.85*z)*k)),W=Math.min(cv.width-x0,Math.ceil((w+2)*k)),H=Math.min(cv.height-y0,Math.ceil(1.05*z*k));
  if(W<1||H<1)return{color:'#000000',bg:'#ffffff'};const d=cv.getContext('2d').getImageData(x0,y0,W,H).data,cnt=new Map();let best=0,bq=0;
  const qf=i=>(d[i]>>4)<<8|(d[i+1]>>4)<<4|d[i+2]>>4;
  for(let i=0;i<d.length;i+=4){const q=qf(i),n=(cnt.get(q)||0)+1;cnt.set(q,n);if(n>best){best=n;bq=q}}
  let s=[0,0,0],n=0;for(let i=0;i<d.length;i+=4)if(qf(i)===bq){s[0]+=d[i];s[1]+=d[i+1];s[2]+=d[i+2];n++}
  const bg=s.map(v=>Math.round(v/n));let far=0,fc=[0,0,0];
  for(let i=0;i<d.length;i+=4){const t=Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2]);if(t>far){far=t;fc=[d[i],d[i+1],d[i+2]]}}
  return{color:far<60?'#000000':h2(...fc),bg:h2(...bg)}}
$('#ed-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{const buf=await rd(f);await loadPdf(buf);const pdf=await pdfjsLib.getDocument({data:new Uint8Array(buf).slice()}).promise;
    ed={buf,pdf,n:pdf.numPages,items:[]};edEdits=[];edPage=1;edAct=null;$('#ed-name').textContent=f.name;autoName('#fn-edit',f.name,'edited');$('#ed-ui').classList.remove('hid');await edRender()}
  catch(err){console.error(err);ed=null;msg(err.message||'Couldn’t open that PDF.','err')}};
async function edRender(){const t=++edTok,page=await ed.pdf.getPage(edPage),w0=page.getViewport({scale:1}).width,avail=$('#ed-wrap').parentElement.clientWidth||700,s=Math.min(900,avail-4)/w0,vp=page.getViewport({scale:s}),cv=$('#ed-cv'),dpr=Math.min(window.devicePixelRatio||1,2);
  cv.width=Math.floor(vp.width*dpr);cv.height=Math.floor(vp.height*dpr);cv.style.width=vp.width+'px';cv.style.height=vp.height+'px';
  const ctx=cv.getContext('2d',{willReadFrequently:true});await page.render({canvasContext:ctx,viewport:vp,transform:[dpr,0,0,dpr,0,0]}).promise;if(t!==edTok)return;
  const tc=await page.getTextContent();edVp=vp;edS=s;
  ed.items=tc.items.filter(it=>it.str&&it.str.trim()).map(it=>{const m=pdfjsLib.Util.transform(vp.transform,it.transform);if(Math.abs(m[1])>.01*Math.hypot(m[2],m[3]))return null;
    const[px,py]=vp.convertToPdfPoint(m[4],m[5]);return{px,py,sz:Math.hypot(m[2],m[3])/s,wpt:it.width,str:it.str,fm:fontMatch(page,it.fontName,tc.styles),key:edPage+':'+Math.round(px)+':'+Math.round(py)}}).filter(Boolean);
  $('#ed-pg').textContent='Page '+edPage+' of '+ed.n;const ov=$('#ed-ov');ov.style.width=vp.width+'px';ov.style.height=vp.height+'px';edDraw();
  if(!ed.items.length)msg('No editable text was found on this page. It is probably a scanned or image-based PDF (this includes PDFs made from Word, PowerPoint or Excel files with the Text / Image to PDF tab, because those pages are pictures). You can still use “Add text” to place new text.','info',true)}
const edErr=err=>{console.error(err);msg('Couldn’t show that page: '+(err.message||err),'err')};
const fstyle=(e,z)=>({lineHeight:1.1*z+'px',fontSize:z+'px',fontFamily:FAM[e.f],fontWeight:e.b?700:400,fontStyle:e.i?'italic':'normal',color:e.color});
function edBox(d,e){const[cx,cy]=edVp.convertToViewportPoint(e.px,e.py),z=e.sz*edS;Object.assign(d.style,{left:cx-1+'px',top:cy-.88*z+'px',height:1.1*z+'px',minWidth:Math.max(8,(e.wpt||0)*edS+2)+'px'});return z}
function edDraw(){const ov=$('#ed-ov');ov.innerHTML='';ov.className=edMode()==='add'?'add':'';const done=new Set(edEdits.filter(e=>e.page===edPage&&e.kind==='rep').map(e=>e.key));
  ed.items.forEach(it=>{if(done.has(it.key))return;const d=document.createElement('div');d.className='ti';edBox(d,it);d.onclick=ev=>{ev.stopPropagation();if(edMode()!=='edit')return;try{edStart(mkRep(it))}catch(err){console.error(err);msg('Couldn’t start editing that text: '+err.message,'err')}};ov.append(d)});
  edEdits.filter(e=>e.page===edPage).forEach(e=>{const d=document.createElement('div');d.className='te';const z=edBox(d,e);Object.assign(d.style,fstyle(e,z),{background:e.kind==='rep'?e.bg:'transparent'});d.textContent=e.text;d.onclick=ev=>{ev.stopPropagation();edStart(e)};ov.append(d)})}
function mkRep(it){const[cx,cy]=edVp.convertToViewportPoint(it.px,it.py),c=edSample(cx,cy,it.wpt*edS,it.sz*edS);return{id:++edId,page:edPage,kind:'rep',key:it.key,px:it.px,py:it.py,sz:it.sz,wpt:it.wpt||0,f:it.fm.f,b:it.fm.b,i:it.fm.i,color:c.color,bg:c.bg,text:it.str,orig:it.str}}
function edInpStyle(e){const z=e.sz*edS,[cx,cy]=edVp.convertToViewportPoint(e.px,e.py);Object.assign(e.inp.style,fstyle(e,z),{position:'absolute',left:cx-1+'px',top:cy-.88*z+'px',height:1.1*z+'px',width:Math.max(140,(e.wpt||0)*edS+60)+'px',background:e.kind==='rep'?e.bg:'#fff',border:'1px dashed var(--accent)',padding:0,margin:0,outline:'none',boxSizing:'border-box'})}
function edStart(e){if(edAct)edCommit();edAct=e;const inp=document.createElement('input');e.inp=inp;inp.value=e.text;edInpStyle(e);$('#ed-ov').append(inp);
  $('#ed-font').value=e.f;$('#ed-size').value=Math.round(e.sz*10)/10;$('#ed-color').value=e.color;$('#ed-b').checked=e.b;$('#ed-i').checked=e.i;
  $('#ed-hint').textContent=e.kind==='rep'?'Editing with '+FN[e.f]+(e.b?' Bold':'')+(e.i?' Italic':'')+', the closest standard match to the original font. Change it in the toolbar if it looks off.':'Type your text and press Enter.';
  inp.onkeydown=k=>{if(k.key==='Enter')inp.blur();if(k.key==='Escape'){inp.dataset.cancel=1;inp.blur()}};
  inp.onblur=ev=>{if(ev.relatedTarget&&ev.relatedTarget.closest&&ev.relatedTarget.closest('#ed-tool'))return;edCommit()};inp.focus();inp.select()}
function edCommit(){const e=edAct;if(!e)return;const inp=e.inp,cancel=inp.dataset.cancel,v=inp.value;edAct=null;inp.remove();delete e.inp;
  if(!cancel){e.text=v;const k=edEdits.indexOf(e);
    if(e.kind==='add'){if(v.trim()){if(k<0)edEdits.push(e)}else if(k>=0)edEdits.splice(k,1)}
    else if(v===e.orig&&!e.styled){if(k>=0)edEdits.splice(k,1)}else if(k<0)edEdits.push(e)}
  edDraw()}
function edTool(fn){return()=>{const e=edAct;if(!e)return;fn(e);e.styled=true;edInpStyle(e);e.inp.focus()}}
['#ed-font','#ed-b','#ed-i'].forEach(s=>$(s).addEventListener('input',edTool(e=>{e.f=$('#ed-font').value;e.b=$('#ed-b').checked;e.i=$('#ed-i').checked})));
$('#ed-color').addEventListener('input',edTool(e=>e.color=$('#ed-color').value));
$('#ed-size').addEventListener('input',edTool(e=>{const v=+$('#ed-size').value;if(v>=4)e.sz=v}));
$('#ed-ov').onclick=ev=>{if(edMode()!=='add'||!ed||edAct)return;const r=$('#ed-ov').getBoundingClientRect(),sz=+$('#ed-size').value||12,[px,py]=edVp.convertToPdfPoint(ev.clientX-r.left,ev.clientY-r.top+.85*sz*edS);
  edStart({id:++edId,page:edPage,kind:'add',px,py,sz,wpt:0,f:$('#ed-font').value,b:$('#ed-b').checked,i:$('#ed-i').checked,color:$('#ed-color').value,text:''})};
seg('#ed-seg',m=>{if(edAct)edCommit();$('#ed-hint').textContent=m==='edit'?'Click any text on the page to edit it. Press Enter to apply.':'Click anywhere on the page to place new text, then type and press Enter.';if(ed)edDraw()});
$('#ed-prev').onclick=()=>{if(!ed||edPage<=1)return;if(edAct)edCommit();edPage--;edRender().catch(edErr)};
$('#ed-next').onclick=()=>{if(!ed||edPage>=ed.n)return;if(edAct)edCommit();edPage++;edRender().catch(edErr)};
$('#ed-undo').onclick=()=>{if(edAct)edCommit();edEdits.pop();if(ed)edDraw()};
$('#ed-go').onclick=e=>run(e.currentTarget,'Saving…',async()=>{
  if(!ed)throw new Error('Upload a PDF first.');if(edAct)edCommit();if(!edEdits.length)throw new Error('Make at least one change first: click some text to edit it.');
  const d=await loadPdf(ed.buf),fc={},fo=async e=>{const n=SF[e.f][(e.b?1:0)+(e.i?2:0)];return fc[n]||(fc[n]=await d.embedFont(StandardFonts[n]))};
  for(const e of edEdits){const pg=d.getPage(e.page-1),font=await fo(e);let w;
    try{w=font.widthOfTextAtSize(e.text,e.sz)}catch(_){throw new Error('One of your edits has characters the PDF font can’t draw (such as emoji or non-Latin scripts). Please use standard Latin text.')}
    if(e.kind==='rep')pg.drawRectangle({x:e.px-1,y:e.py-.27*e.sz,width:Math.max(e.wpt,w)+2,height:1.15*e.sz,color:hex(e.bg),borderWidth:0});
    if(e.text)pg.drawText(e.text,{x:e.px,y:e.py,size:e.sz,font,color:hex(e.color)})}
  await save(await d.save(),fname('#fn-edit','edited'));
  msg('Saved. Note: the original text under an edit is covered, not erased, so it could still be extracted from the file.','info',true)});

/* ===== compress ===== */
let cp=null;const fmt=b=>b>=1048576?(b/1048576).toFixed(2)+' MB':Math.max(1,Math.round(b/1024))+' KB';
$('#cp-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{const b=await rd(f);await loadPdf(b);cp=b;$('#cp-name').textContent=f.name;$('#cp-info').textContent='Current size: '+fmt(b.byteLength);autoName('#fn-cmp',f.name,'compressed')}catch(err){cp=null;msg(err.message,'err')}};
$('#cp-pre').onclick=e=>{const b=e.target.closest('button');if(!b)return;const kb=+b.dataset.kb,mb=kb>=1024;$('#cp-size').value=mb?kb/1024:kb;$('#cp-unit').value=mb?'MB':'KB'};
function csOK(ctx,cs){const N=PDFName.of;if(cs===N('DeviceRGB')||cs===N('DeviceGray'))return true;
  if(cs instanceof PDFArray&&cs.get(0)===N('ICCBased')){const s=ctx.lookup(cs.get(1)),n=s&&s.dict&&s.dict.get(N('N'));return !!n&&(n.asNumber()===3||n.asNumber()===1)}return false}
async function cpImg(buf,q,sc){const d=await PDFDocument.load(buf),ctx=d.context,N=PDFName.of;
  if(q)for(const[ref,o]of ctx.enumerateIndirectObjects()){if(!(o instanceof PDFRawStream))continue;const dc=o.dict;
    if(dc.get(N('Subtype'))!==N('Image')||dc.get(N('Filter'))!==N('DCTDecode')||dc.get(N('ImageMask'))||!csOK(ctx,dc.get(N('ColorSpace'))))continue;
    const W=dc.get(N('Width')).asNumber(),H=dc.get(N('Height')).asNumber();let bmp;try{bmp=await createImageBitmap(new Blob([o.contents],{type:'image/jpeg'}))}catch(_){continue}
    const w=Math.max(1,Math.round(W*sc)),h=Math.max(1,Math.round(H*sc)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(bmp,0,0,w,h);bmp.close&&bmp.close();
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q)),nb=new Uint8Array(await blob.arrayBuffer());if(nb.length>=o.contents.length)continue;
    const nd=dc.clone();nd.set(N('Width'),PDFNumber.of(w));nd.set(N('Height'),PDFNumber.of(h));nd.set(N('ColorSpace'),N('DeviceRGB'));nd.set(N('BitsPerComponent'),PDFNumber.of(8));nd.delete(N('Decode'));nd.set(N('Length'),PDFNumber.of(nb.length));
    ctx.assign(ref,PDFRawStream.of(nd,nb))}
  return d.save({useObjectStreams:true})}
async function cpRas(buf,dpi,q){const pdf=await pdfjsLib.getDocument({data:new Uint8Array(buf).slice()}).promise,out=await PDFDocument.create();
  for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),v1=p.getViewport({scale:1}),v=p.getViewport({scale:dpi/72}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvasContext:x,viewport:v}).promise;
    const img=await out.embedJpg(c.toDataURL('image/jpeg',q));out.addPage([v1.width,v1.height]).drawImage(img,{x:0,y:0,width:v1.width,height:v1.height});c.width=c.height=0}
  pdf.destroy();return out.save({useObjectStreams:true})}
$('#cp-go').onclick=e=>run(e.currentTarget,'Compressing…',async()=>{
  if(!cp)throw new Error('Upload a PDF first.');const v=parseFloat($('#cp-size').value);if(!(v>0))throw new Error('Enter the size you want, for example 500 KB.');
  const target=v*($('#cp-unit').value==='MB'?1048576:1024),btn=e.currentTarget;
  if(cp.byteLength<=target){msg('This file is already '+fmt(cp.byteLength)+', which is under your target of '+fmt(target)+'.','info');return}
  const L=[['Optimizing',()=>cpImg(cp,0,0)]];[[.85,1],[.7,.85],[.55,.7],[.45,.55],[.35,.45],[.25,.35]].forEach(([q,s])=>L.push(['Shrinking images',()=>cpImg(cp,q,s)]));
  if($('#cp-ras').checked)[[130,.7],[100,.55],[80,.45],[60,.35],[45,.3]].forEach(([dpi,q])=>L.push(['Converting pages',()=>cpRas(cp,dpi,q)]));
  let best=null;for(const[i,[t,fn]]of L.entries()){btn.textContent=t+' ('+(i+1)+'/'+L.length+')…';await sleep(20);const out=await fn();if(!best||out.length<best.length)best=out;if(out.length<=target)break}
  if(best.length>=cp.byteLength)throw new Error('This PDF is already well optimized, so it couldn’t be made smaller'+($('#cp-ras').checked?'.':'. Try allowing pages to be converted to images.'));
  const ok=best.length<=target;await save(best,fname('#fn-cmp','compressed'));
  msg('Compressed '+fmt(cp.byteLength)+' → '+fmt(best.length)+(ok?'.':'. That’s the smallest this file can get, so your target of '+fmt(target)+' wasn’t reachable.'),ok?'ok':'info',true)});
