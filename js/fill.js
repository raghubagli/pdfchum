/* ===== fill & add text ===== */
const FAM={H:'Helvetica,Arial,sans-serif',T:'"Times New Roman",Times,serif',C:'"Courier New",Courier,monospace'};
const SF={H:['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique'],T:['TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic'],C:['Courier','CourierBold','CourierOblique','CourierBoldOblique']};
const MARK={tick:[[.12,.55,.4,.82],[.4,.82,.9,.18]],cross:[[.18,.18,.82,.82],[.82,.18,.18,.82]]};
const markSvg=k=>'<svg viewBox="0 0 1 1" aria-hidden="true"><path d="'+MARK[k].map(l=>'M'+l[0]+' '+l[1]+'L'+l[2]+' '+l[3]).join('')+'" fill="none" stroke="currentColor" stroke-width=".13" stroke-linecap="round"/></svg>';
const HINT={text:'Click anywhere on the page to type. Press Enter to finish. Drag text to move it; clear it to delete it.',tick:'Click to place a tick. Drag a tick to move it, or click it to remove it.',cross:'Click to place a cross. Drag a cross to move it, or click it to remove it.'};
let fl=null,flAct=null,flId=0,flWas=false;
const flMode=()=>document.querySelector('#fl-seg [aria-pressed="true"]').dataset.m;
const FV=pageView({box:'#fl-box',cv:'#fl-cv',pg:'#fl-pg',prev:'#fl-prev',next:'#fl-next',forms:true,beforeChange:()=>{if(flAct)flCommit()},onRender:()=>{flFields();flDraw()}});

$('#fl-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{const buf=await rd(f);await loadPdf(buf);await FV.load(buf);
    fl={buf,fields:new Map(),wid:{},items:[]};flAct=null;
    for(let i=1;i<=FV.n;i++){const as=await (await FV.pdf.getPage(i)).getAnnotations();
      fl.wid[i]=as.filter(a=>a.subtype==='Widget'&&!a.hidden&&!a.readOnly&&a.fieldName&&(a.fieldType==='Tx'||a.fieldType==='Ch'||(a.fieldType==='Btn'&&(a.checkBox||a.radioButton))));
      for(const a of fl.wid[i])if(!fl.fields.has(a.fieldName))fl.fields.set(a.fieldName,flField(a))}
    const n=fl.fields.size,info=$('#fl-info');
    info.textContent=n?'This PDF has '+n+' fillable field'+(n>1?'s':'')+'. They’re shaded on the page: click one and type. You can also add text anywhere else.':'This PDF has no fillable fields. Click anywhere on the page to add your text, or use ✓ and ✗ to tick boxes.';
    $('#fl-flatrow').classList.toggle('hid',!n);
    $('#fl-name').textContent=f.name;autoName('#fn-fill',f.name,'filled');$('#fl-ui').classList.remove('hid');await FV.render()}
  catch(err){console.error(err);fl=null;msg(err.message||'Couldn’t open that PDF.','err')}};

function flField(a){
  if(a.fieldType==='Tx')return{t:'text',v:a.fieldValue||'',init:a.fieldValue||''};
  if(a.checkBox){const v=!!a.fieldValue&&a.fieldValue!=='Off'&&a.fieldValue===a.exportValue;return{t:'check',v,init:v}}
  if(a.radioButton){const v=a.fieldValue&&a.fieldValue!=='Off'?a.fieldValue:'';return{t:'radio',v,init:v}}
  const opts=a.options||[],disp=x=>{const o=opts.find(o=>o.exportValue===x||o.displayValue===x);return o?o.displayValue:x};
  let v=[].concat(a.fieldValue||[]).map(disp);v=a.multiSelect?v:(v[0]||'');return{t:'choice',v,init:v,multi:!!a.multiSelect}}

/* form fields on the current page, drawn as real inputs over the page */
function flFields(){const L=$('#fl-fields');L.innerHTML='';if(!fl)return;const s=FV.s;
  for(const a of fl.wid[FV.page]||[]){const F=fl.fields.get(a.fieldName),[x1,y1,x2,y2]=FV.vp.convertToViewportRectangle(a.rect),h=Math.abs(y2-y1);let el;
    if(F.t==='text'){el=document.createElement(a.multiLine?'textarea':'input');if(!a.multiLine)el.type='text';el.value=F.v;if(a.maxLen)el.maxLength=a.maxLen;
      const fs=a.defaultAppearanceData&&a.defaultAppearanceData.fontSize;el.style.fontSize=(fs?fs*s:a.multiLine?11*s:Math.min(h*.68,13*s))+'px';el.style.textAlign=['left','center','right'][a.textAlignment||0]||'left';
      el.oninput=()=>{F.v=el.value;L.querySelectorAll('[data-n]').forEach(o=>{if(o!==el&&o.dataset.n===a.fieldName)o.value=el.value})}}
    else if(F.t==='check'){el=document.createElement('input');el.type='checkbox';el.checked=F.v;el.onchange=()=>{F.v=el.checked;L.querySelectorAll('[data-n]').forEach(o=>{if(o!==el&&o.dataset.n===a.fieldName)o.checked=el.checked})}}
    else if(F.t==='radio'){el=document.createElement('input');el.type='radio';el.name='r:'+a.fieldName;el.checked=!!F.v&&F.v===a.buttonValue;el.onchange=()=>{if(el.checked)F.v=a.buttonValue}}
    else{el=document.createElement('select');el.multiple=F.multi;if(!F.multi)el.add(new Option('',''));
      (a.options||[]).forEach(o=>{const op=new Option(o.displayValue,o.displayValue);op.selected=F.multi?F.v.includes(o.displayValue):F.v===o.displayValue;el.add(op)});
      el.onchange=()=>{F.v=F.multi?[...el.selectedOptions].map(o=>o.value):el.value}}
    el.className='ff';el.dataset.n=a.fieldName;el.setAttribute('aria-label',a.alternativeText||a.fieldName);el.title=a.alternativeText||a.fieldName;
    Object.assign(el.style,{left:Math.min(x1,x2)+'px',top:Math.min(y1,y2)+'px',width:Math.abs(x2-x1)+'px',height:h+'px'});L.append(el)}}

/* text, ticks and crosses the user has placed */
const fstyle=(e,z)=>({lineHeight:1.1*z+'px',fontSize:z+'px',fontFamily:FAM[e.f],fontWeight:e.b?700:400,fontStyle:e.i?'italic':'normal',color:e.color});
function flPlace(d,e){const s=FV.s;if(e.k==='text')Object.assign(d.style,{left:(e.x-1)*s+'px',top:(e.y-.88*e.sz)*s+'px'});else{const z=e.sz*s;Object.assign(d.style,{left:e.x*s-z/2+'px',top:e.y*s-z/2+'px',width:z+'px',height:z+'px'})}}
function flDraw(){const ov=$('#fl-ov');[...ov.children].forEach(c=>{if(!flAct||c!==flAct.inp)c.remove()});if(!fl)return;
  fl.items.filter(e=>e.page===FV.page&&e!==flAct).forEach(e=>{const d=document.createElement('div');
    if(e.k==='text'){d.className='te';Object.assign(d.style,fstyle(e,e.sz*FV.s));d.textContent=e.text}else{d.className='tk';d.style.color=e.color;d.innerHTML=markSvg(e.k)}
    flPlace(d,e);flDrag(d,e);ov.append(d)})}
function flDrag(d,e){d.addEventListener('pointerdown',ev=>{if(ev.button>0)return;ev.stopPropagation();ev.preventDefault();flWas=true;if(flAct)flCommit();
  const sx=ev.clientX,sy=ev.clientY,ox=e.x,oy=e.y;let moved=false;d.setPointerCapture(ev.pointerId);
  const mv=m=>{if(!moved&&Math.hypot(m.clientX-sx,m.clientY-sy)<4)return;moved=true;e.x=Math.min(FV.W,Math.max(0,ox+(m.clientX-sx)/FV.s));e.y=Math.min(FV.H,Math.max(0,oy+(m.clientY-sy)/FV.s));flPlace(d,e)};
  const up=()=>{d.removeEventListener('pointermove',mv);d.removeEventListener('pointerup',up);d.removeEventListener('pointercancel',up);
    if(moved)return;if(e.k==='text')flStart(e);else{fl.items.splice(fl.items.indexOf(e),1);flDraw()}};
  d.addEventListener('pointermove',mv);d.addEventListener('pointerup',up);d.addEventListener('pointercancel',up)})}
function flInpStyle(e){const z=e.sz*FV.s;Object.assign(e.inp.style,fstyle(e,z),{position:'absolute',left:(e.x-1)*FV.s+'px',top:(e.y-.88*e.sz)*FV.s+'px',height:1.1*z+'px',width:Math.max(150,(e.text.length+4)*z*.6)+'px',background:'rgba(255,255,255,.92)',border:'1px dashed var(--accent)',padding:0,margin:0,outline:'none',boxSizing:'border-box'})}
function flStart(e){if(flAct)flCommit();flAct=e;const inp=document.createElement('input');e.inp=inp;inp.value=e.text;flInpStyle(e);flDraw();$('#fl-ov').append(inp);
  $('#fl-font').value=e.f;$('#fl-size').value=Math.round(e.sz*10)/10;$('#fl-color').value=e.color;$('#fl-b').checked=e.b;$('#fl-i').checked=e.i;
  inp.oninput=()=>{e.text=inp.value;flInpStyle(e)};
  inp.onkeydown=k=>{if(k.key==='Enter')inp.blur();if(k.key==='Escape'){inp.dataset.cancel=1;inp.blur()}};
  inp.onblur=ev=>{if(ev.relatedTarget&&ev.relatedTarget.closest&&ev.relatedTarget.closest('#fl-tool'))return;flCommit()};inp.focus({preventScroll:true})}
function flCommit(){const e=flAct;if(!e)return;const inp=e.inp;flAct=null;inp.remove();delete e.inp;
  e.text=inp.dataset.cancel?e.orig:inp.value;const k=fl.items.indexOf(e);
  if(e.text.trim()){if(k<0)fl.items.push(e)}else if(k>=0)fl.items.splice(k,1);
  e.orig=e.text;flDraw()}
function flTool(fn){return()=>{const e=flAct;if(!e)return;fn(e);flInpStyle(e);e.inp.focus({preventScroll:true})}}
['#fl-font','#fl-b','#fl-i'].forEach(s=>$(s).addEventListener('input',flTool(e=>{e.f=$('#fl-font').value;e.b=$('#fl-b').checked;e.i=$('#fl-i').checked})));
$('#fl-color').addEventListener('input',flTool(e=>e.color=$('#fl-color').value));
$('#fl-size').addEventListener('input',flTool(e=>{const v=+$('#fl-size').value;if(v>=4&&v<=144)e.sz=v}));
const flOv=$('#fl-ov');
flOv.addEventListener('pointerdown',()=>{flWas=!!flAct});
flOv.addEventListener('click',ev=>{if(ev.target!==flOv||!fl||flWas){flWas=false;return}const[x,y]=FV.pt(ev),m=flMode(),sz=Math.min(144,Math.max(4,+$('#fl-size').value||12));
  if(m==='text')flStart({id:++flId,page:FV.page,k:'text',x,y:y+.35*sz,sz,f:$('#fl-font').value,b:$('#fl-b').checked,i:$('#fl-i').checked,color:$('#fl-color').value,text:'',orig:''});
  else{fl.items.push({id:++flId,page:FV.page,k:m,x,y,sz:Math.max(8,sz*1.1),color:$('#fl-color').value});flDraw()}});
seg('#fl-seg',m=>{if(flAct)flCommit();$('#fl-hint').textContent=HINT[m];flOv.dataset.m=m});
$('#fl-undo').onclick=()=>{if(flAct)flCommit();if(!fl)return;for(let i=fl.items.length-1;i>=0;i--)if(fl.items[i].page===FV.page){fl.items.splice(i,1);break}flDraw()};

function flSet(form,name,F){const L=PDFLib,f=form.getField(name);
  if(f instanceof L.PDFTextField)f.setText(F.v===''?undefined:F.v);
  else if(f instanceof L.PDFCheckBox)F.v?f.check():f.uncheck();
  else if(f instanceof L.PDFRadioGroup){if(!F.v)f.clear();else try{f.acroField.setValue(L.PDFName.of(F.v))}catch(_){f.select(F.v)}}
  else if(f instanceof L.PDFDropdown)F.v?f.select(F.v):f.clear();
  else if(f instanceof L.PDFOptionList)F.v.length?f.select(F.v):f.clear();
  else throw new Error('Unsupported field type')}
$('#fl-go').onclick=e=>run(e.currentTarget,'Saving…',async()=>{
  if(!fl)throw new Error('Upload a PDF first.');if(flAct)flCommit();
  const L=PDFLib,changed=[...fl.fields].filter(([,F])=>JSON.stringify(F.v)!==JSON.stringify(F.init)),flat=fl.fields.size>0&&$('#fl-flat').checked;
  if(!changed.length&&!fl.items.length&&!flat)throw new Error(fl.fields.size?'Fill in at least one field or add some text first.':'Add some text first: click anywhere on the page.');
  const d=await loadPdf(fl.buf),bad=[];let form=null;
  if(changed.length||flat){form=d.getForm();for(const[n,F]of changed){try{flSet(form,n,F)}catch(err){console.warn(n,err);bad.push(n)}}}
  const fc={},fo=async e=>{const n=SF[e.f][(e.b?1:0)+(e.i?2:0)];return fc[n]||(fc[n]=await d.embedFont(StandardFonts[n]))};
  for(const e of fl.items){const pg=d.getPage(e.page-1),V=vbox(pg),P=(x,y)=>V.map(x,V.H-y),col=hex(e.color);
    if(e.k==='text'){const font=await fo(e);try{font.widthOfTextAtSize(e.text,e.sz)}catch(_){throw new Error('Some of your text has characters the standard PDF fonts can’t show (such as emoji or non-Latin letters). Please use standard Latin text.')}
      const q=P(e.x,e.y);pg.drawText(e.text,{x:q.x,y:q.y,size:e.sz,font,color:col,rotate:degrees(V.r)})}
    else{const z=e.sz,o=(u,w)=>P(e.x-z/2+u*z,e.y-z/2+w*z);for(const l of MARK[e.k])pg.drawLine({start:o(l[0],l[1]),end:o(l[2],l[3]),thickness:z*.13,color:col,lineCap:L.LineCapStyle.Round})}}
  if(flat){try{form.flatten()}catch(err){console.error(err);throw new Error('Couldn’t lock this form. It may contain characters the standard PDF font can’t show. Untick “Lock the form” and try again.')}}
  let out;try{out=await d.save()}catch(err){if(!form)throw err;console.warn(err);form.acroForm.dict.set(L.PDFName.of('NeedAppearances'),L.PDFBool.True);out=await d.save({updateFieldAppearances:false})}
  await save(out,fname('#fn-fill','filled'));
  if(bad.length)msg('Saved, but '+bad.length+' field'+(bad.length>1?'s':'')+' couldn’t be filled: '+bad.slice(0,3).join(', ')+(bad.length>3?'…':'')+'. You can add text over them instead.','info',true)});
