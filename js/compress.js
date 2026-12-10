/* ===== compress ===== */
const {PDFName,PDFRawStream,PDFNumber,PDFArray}=PDFLib;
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
  try{for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),v1=p.getViewport({scale:1}),v=p.getViewport({scale:dpi/72}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvasContext:x,viewport:v}).promise;
    const img=await out.embedJpg(c.toDataURL('image/jpeg',q));out.addPage([v1.width,v1.height]).drawImage(img,{x:0,y:0,width:v1.width,height:v1.height});c.width=c.height=0}}
  finally{pdf.destroy()}return out.save({useObjectStreams:true})}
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
