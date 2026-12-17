/* PDFChum shared helpers: messages, saving, previews, page geometry. Loaded on every tool page. */
const {PDFDocument,StandardFonts,rgb,degrees}=window.PDFLib||{};
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const $=s=>document.querySelector(s);
let mt;
function msg(t,k='info',keep){const m=$('#msg');m.textContent=t;m.className='mb-4';m.style.background=`var(--${k==='err'?'err-bg':k==='ok'?'ok-bg':'info-bg'})`;m.style.color=`var(--${k==='err'?'err':k==='ok'?'ok':'info'})`;clearTimeout(mt);if(k!=='err'&&!keep)mt=setTimeout(clr,7000)}
function clr(){$('#msg').className='hid'}
async function run(b,label,fn){const t=b.textContent;b.disabled=true;b.classList.add('loading');b.textContent=label;clr();try{await fn()}catch(e){console.error(e);msg(e.message||'Something went wrong. Please try again.','err')}finally{b.disabled=false;b.classList.remove('loading');b.textContent=t}}
const isPdf=f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name);
const rd=f=>f.arrayBuffer();
async function loadPdf(buf){try{return await PDFDocument.load(buf)}catch(e){throw new Error(/encrypt/i.test(e&&e.message||'')?'This PDF is password-protected or locked. Unlock it first with the Unlock PDF tool, then try again.':'Couldn’t read that PDF. It may be damaged or password-protected.')}}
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
  try{
    const p=await d.getPage(Math.min(Math.max(1,n),d.numPages));
    const s=w/p.getViewport({scale:1}).width*(devicePixelRatio>1?2:1),v=p.getViewport({scale:s});
    cv.width=v.width;cv.height=v.height;cv.style.width='100%';cv.style.maxWidth=w+'px';
    await p.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;
  }finally{d.destroy()}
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
const sleep=t=>new Promise(r=>setTimeout(r,t));
/* The page as the viewer shows it: honours /Rotate and a CropBox that doesn't start at 0,0.
   W,H = visible width/height; map(u,v) turns a visible point (from bottom-left) into PDF coordinates;
   r = degrees to add to anything drawn so it appears upright. */
function vbox(pg){const r=((pg.getRotation().angle%360)+360)%360,b=pg.getCropBox(),sw=r===90||r===270;
  return{r,W:sw?b.height:b.width,H:sw?b.width:b.height,map:(u,v)=>{let x=u,y=v;
    if(r===90){x=b.width-v;y=u}else if(r===180){x=b.width-u;y=b.height-v}else if(r===270){x=v;y=b.height-u}
    return{x:x+b.x,y:y+b.y}}}}
const hex=h=>rgb(parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255);
