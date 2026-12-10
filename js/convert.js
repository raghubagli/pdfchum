seg('#seg-cv',m=>{$('#c-text').classList.toggle('hid',m!=='text');$('#c-img').classList.toggle('hid',m!=='img')});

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
const TXT=['txt','md','csv','log'],P=.75;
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
    /* a "word" wider than the line (long URL, CSV row with no spaces) is broken into pieces that fit */
    const fit=wd=>{if(font.widthOfTextAtSize(wd,S)<=mw)return[wd];const out=[];let c='',cw=0;
      for(const ch of wd){const x=font.widthOfTextAtSize(ch,S);if(c&&cw+x>mw){out.push(c);c='';cw=0}c+=ch;cw+=x}out.push(c);return out};
    for(const para of text.split('\n')){let cur='';for(const w of para.split(' ').flatMap(fit)){const t=cur?cur+' '+w:w;if(font.widthOfTextAtSize(t,S)<=mw)cur=t;else{if(cur)line(cur);cur=w}}line(cur)}};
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
/* Phone photos often store "rotate me" as an EXIF tag instead of rotating the pixels, and pdf-lib ignores it. */
function jpgOrient(buf){try{const v=new DataView(buf);if(v.byteLength<4||v.getUint16(0)!==0xFFD8)return 1;let o=2;
  while(o+4<=v.byteLength){const mk=v.getUint16(o);if((mk&0xFF00)!==0xFF00||mk===0xFFDA)break;const len=v.getUint16(o+2);
    if(mk===0xFFE1&&v.getUint32(o+4)===0x45786966&&v.getUint16(o+8)===0){const t=o+10,le=v.getUint16(t)===0x4949,ifd=t+v.getUint32(t+4,le),n=v.getUint16(ifd,le);
      for(let i=0;i<n;i++){const e=ifd+2+i*12;if(v.getUint16(e,le)===0x0112)return v.getUint16(e+8,le)}return 1}
    o+=2+len}}catch(_){}return 1}
async function uprightJpg(buf){const bmp=await createImageBitmap(new Blob([buf],{type:'image/jpeg'}),{imageOrientation:'from-image'}),c=document.createElement('canvas');
  c.width=bmp.width;c.height=bmp.height;c.getContext('2d').drawImage(bmp,0,0);bmp.close&&bmp.close();
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));c.width=c.height=0;if(!b)throw new Error('too large');return b.arrayBuffer()}
$('#im-go').onclick=e=>run(e.currentTarget,'Creating…',async()=>{
  if(!ims.length)throw new Error('Add at least one JPG or PNG image.');
  const d=await PDFDocument.create(),W=595,H=842,M=36;
  for(const it of ims){let img;try{img=it.png?await d.embedPng(it.buf):await d.embedJpg(jpgOrient(it.buf)>1?await uprightJpg(it.buf):it.buf)}catch(err){throw new Error('Couldn’t read “'+it.name+'”. The image may be corrupted.')}
    const k=Math.min((W-2*M)/img.width,(H-2*M)/img.height,1),w=img.width*k,h=img.height*k,p=d.addPage([W,H]);
    p.drawImage(img,{x:(W-w)/2,y:(H-h)/2,width:w,height:h})}
  await save(await d.save(),fname('#fn-img','images'))});
