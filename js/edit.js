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
    if(ed&&ed.pdf)ed.pdf.destroy();ed={buf,pdf,n:pdf.numPages,items:[]};edEdits=[];edPage=1;edAct=null;$('#ed-name').textContent=f.name;autoName('#fn-edit',f.name,'edited');$('#ed-ui').classList.remove('hid');await edRender()}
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
