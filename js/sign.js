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
  const d=await loadPdf(sg),img=await d.embedPng(ink.toDataURL('image/png')),pg=d.getPage(n-1),V=vbox(pg),w=V.W,h=V.H,pos=$('#sg-pos').value,ar=ink.width/ink.height;
  let sw,sh,x,y;
  if(pos==='x'){
    if(!area)throw new Error('Drag on the page preview to mark where the signature should go.');
    const bw=(area.x1-area.x0)*w,bh=(area.y1-area.y0)*h;sw=Math.min(bw,bh*ar);sh=sw/ar;
    x=area.x0*w+(bw-sw)/2;y=h-area.y1*h+(bh-sh)/2;
  }else{sw=Math.min(180,w/3);sh=sw/ar;if(sh>70){sh=70;sw=sh*ar}x=pos==='l'?36:pos==='c'?(w-sw)/2:w-sw-36;y=30}
  const q=V.map(x,y);pg.drawImage(img,{x:q.x,y:q.y,width:sw,height:sh,rotate:degrees(V.r)});
  await save(await d.save(),fname('#fn-sign','signed'))});

/* ===== sign: uploaded signature ===== */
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
