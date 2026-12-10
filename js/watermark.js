/* watermark */
let wm=null,wmTok=0,wmT;
async function makeWM(onlyFirst){
  if(!wm)throw new Error('Upload a PDF first.');
  const text=$('#wm-text').value.trim();if(!text)throw new Error('Enter the watermark text.');
  const size=Math.min(200,Math.max(8,+$('#wm-size').value||64)),th=+$('#wm-ang').value*Math.PI/180;
  const d=await loadPdf(wm),font=await d.embedFont(StandardFonts.HelveticaBold);
  let tw;try{tw=font.widthOfTextAtSize(text,size)}catch(e){throw new Error('The watermark uses characters this font can’t draw. Please use standard Latin letters.')}
  const pages=d.getPages();if(onlyFirst)pages.slice(1).forEach((_,i)=>d.removePage(1));
  d.getPages().forEach(p=>{const V=vbox(p),a=tw/2,b=size*.35,c=Math.cos(th),s=Math.sin(th),q=V.map(V.W/2-(a*c-b*s),V.H/2-(a*s+b*c));
    p.drawText(text,{x:q.x,y:q.y,size,font,color:hex($('#wm-color').value),opacity:$('#wm-op').value/100,rotate:degrees(th*180/Math.PI+V.r)})});
  return d.save()}
function wmPreview(){clearTimeout(wmT);if(!wm)return;wmT=setTimeout(async()=>{const t=++wmTok;try{const b=await makeWM(true);if(t!==wmTok)return;await renderPage(b,1,$('#wm-pv'));$('#wm-ph').classList.add('hid')}catch(e){$('#wm-ph').classList.remove('hid');$('#wm-ph').textContent=e.message}},250)}
$('#wm-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{wm=await rd(f);await loadPdf(wm);$('#wm-name').textContent=f.name;autoName('#fn-wm',f.name,'watermarked');wmPreview()}catch(err){wm=null;msg(err.message,'err')}};
['#wm-text','#wm-color','#wm-size','#wm-op','#wm-ang'].forEach(s=>$(s).addEventListener('input',()=>{$('#wm-opv').textContent=$('#wm-op').value;wmPreview()}));
$('#wm-go').onclick=e=>run(e.currentTarget,'Applying…',async()=>save(await makeWM(false),fname('#fn-wm','watermarked')));
