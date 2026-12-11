/* ===== rotate & delete pages ===== */
const PG_ICO={l:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',r:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',d:'<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',u:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'};
const pgIco=k=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+PG_ICO[k]+'</svg>';
let pr=null,prObs=null,prQ=Promise.resolve();const prGrid=$('#pr-grid');

$('#pr-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{const buf=await rd(f);await loadPdf(buf);const pdf=await pdfjsLib.getDocument({data:new Uint8Array(buf).slice()}).promise;
    if(pr&&pr.pdf)pr.pdf.destroy();pr={buf,pdf,n:pdf.numPages,pages:Array.from({length:pdf.numPages},(_,i)=>({i,turn:0,del:false}))};
    $('#pr-name').textContent=f.name;autoName('#fn-pages',f.name,'edited');$('#pr-ui').classList.remove('hid');prBuild()}
  catch(err){console.error(err);pr=null;msg(err.message||'Couldn’t open that PDF.','err')}};

const prRot=p=>((p.turn%360)+360)%360;
function prBuild(){prGrid.innerHTML='';if(prObs)prObs.disconnect();
  prObs='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){prObs.unobserve(en.target);prThumb(en.target)}}),{rootMargin:'400px'}):null;
  for(const p of pr.pages){const c=document.createElement('div');c.className='pcard';c.dataset.i=p.i;
    c.innerHTML='<div class="pthumb"><canvas></canvas><span class="pdel">Deleted</span></div><div class="pbar"><span class="pnum">'+(p.i+1)+'</span>'+
      '<button type="button" class="pbtn" data-a="l" aria-label="Rotate page '+(p.i+1)+' left" title="Rotate left">'+pgIco('l')+'</button>'+
      '<button type="button" class="pbtn" data-a="r" aria-label="Rotate page '+(p.i+1)+' right" title="Rotate right">'+pgIco('r')+'</button>'+
      '<button type="button" class="pbtn pdel-btn" data-a="d"></button></div>';
    prGrid.append(c);if(prObs)prObs.observe(c);else prThumb(c);prShow(c,p)}
  prCount()}
function prThumb(c){const P=pr,p=P.pages[+c.dataset.i];prQ=prQ.then(async()=>{if(pr!==P)return;const pg=await P.pdf.getPage(p.i+1),v1=pg.getViewport({scale:1}),k=130/Math.max(v1.width,v1.height),
    dpr=Math.min(window.devicePixelRatio||1,2),v=pg.getViewport({scale:k*dpr}),cv=c.querySelector('canvas');
  cv.width=Math.round(v.width);cv.height=Math.round(v.height);cv.style.width=Math.round(v1.width*k)+'px';cv.style.height=Math.round(v1.height*k)+'px';
  await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;pg.cleanup()}).catch(err=>console.warn(err))}
function prShow(c,p){c.querySelector('canvas').style.transform='rotate('+p.turn+'deg)';c.classList.toggle('del',p.del);const b=c.querySelector('[data-a="d"]');
  b.innerHTML=pgIco(p.del?'u':'d');b.title=p.del?'Restore page':'Delete page';b.setAttribute('aria-label',(p.del?'Restore page ':'Delete page ')+(p.i+1))}
function prCount(){if(!pr)return;const del=pr.pages.filter(p=>p.del).length,rot=pr.pages.filter(p=>!p.del&&prRot(p)).length;
  $('#pr-count').textContent=pr.n+' page'+(pr.n>1?'s':'')+(del?' · '+del+' to delete':'')+(rot?' · '+rot+' rotated':'')}
function prAll(fn){if(!pr)return;pr.pages.forEach(fn);prGrid.querySelectorAll('.pcard').forEach(c=>prShow(c,pr.pages[+c.dataset.i]));prCount()}

prGrid.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!pr)return;const c=b.closest('.pcard'),p=pr.pages[+c.dataset.i];
  if(b.dataset.a==='l')p.turn-=90;else if(b.dataset.a==='r')p.turn+=90;else p.del=!p.del;prShow(c,p);prCount()});
$('#pr-all-l').onclick=()=>prAll(p=>{if(!p.del)p.turn-=90});
$('#pr-all-r').onclick=()=>prAll(p=>{if(!p.del)p.turn+=90});
$('#pr-reset').onclick=()=>prAll(p=>{p.turn=0;p.del=false});
$('#pr-del').onclick=()=>{if(!pr)return;clr();const v=$('#pr-range').value;if(!v.trim()){msg('Type the pages to delete, for example 2, 5-7.','err');return}
  let idx;try{idx=pickRanges(v,pr.n)}catch(err){msg(err.message,'err');return}const s=new Set(idx);prAll(p=>{if(s.has(p.i))p.del=true});$('#pr-range').value=''};
$('#pr-range').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#pr-del').click()}});

$('#pr-go').onclick=e=>run(e.currentTarget,'Saving…',async()=>{
  if(!pr)throw new Error('Upload a PDF first.');const keep=pr.pages.filter(p=>!p.del);
  if(!keep.length)throw new Error('You can’t delete every page. Keep at least one.');
  if(keep.length===pr.n&&keep.every(p=>!prRot(p)))throw new Error('Rotate or delete at least one page first.');
  /* kept pages are copied into a fresh file, so deleted pages are really gone and not just hidden */
  const src=await loadPdf(pr.buf),out=await PDFDocument.create(),cp=await out.copyPages(src,keep.map(p=>p.i));
  cp.forEach((pg,k)=>{const r=prRot(keep[k]);if(r)pg.setRotation(degrees((((pg.getRotation().angle+r)%360)+360)%360));out.addPage(pg)});
  await save(await out.save(),fname('#fn-pages','edited'))});
