/* PDFChum: one-page PDF viewer shared by Fill & Add Text and Annotate.
   Renders the current page to fit the available width and handles page navigation.
   v.W, v.H = page size in PDF points as shown (rotation and crop applied); v.s = screen pixels per point. */
function pageView(o){
  const v={pdf:null,n:0,page:1,W:0,H:0,s:1,vp:null,tok:0,task:null},box=$(o.box),cv=$(o.cv);
  let lastW=0;
  const fail=e=>{console.error(e);msg('Couldn’t show that page: '+(e.message||e),'err')};
  v.load=async buf=>{if(v.pdf){v.pdf.destroy();v.pdf=null}v.pdf=await pdfjsLib.getDocument({data:new Uint8Array(buf).slice()}).promise;v.n=v.pdf.numPages;v.page=1};
  v.render=async()=>{if(!v.pdf)return;const t=++v.tok,p=await v.pdf.getPage(v.page);if(t!==v.tok)return;
    const one=p.getViewport({scale:1}),host=box.parentElement;lastW=host.clientWidth;
    const s=Math.min(1.5,Math.max(180,lastW-26)/one.width),vp=p.getViewport({scale:s}),dpr=Math.min(window.devicePixelRatio||1,2);
    if(v.task){v.task.cancel();v.task=null}
    const off=document.createElement('canvas');off.width=Math.floor(vp.width*dpr);off.height=Math.floor(vp.height*dpr);
    const AM=pdfjsLib.AnnotationMode,task=p.render({canvasContext:off.getContext('2d'),viewport:vp,transform:[dpr,0,0,dpr,0,0],annotationMode:o.forms?AM.ENABLE_FORMS:AM.ENABLE});v.task=task;
    try{await task.promise}catch(e){if(e&&e.name==='RenderingCancelledException')return;throw e}finally{if(v.task===task)v.task=null}
    if(t!==v.tok)return;
    cv.width=off.width;cv.height=off.height;cv.getContext('2d').drawImage(off,0,0);
    cv.style.width=box.style.width=vp.width+'px';cv.style.height=box.style.height=vp.height+'px';
    v.W=one.width;v.H=one.height;v.s=s;v.vp=vp;
    $(o.pg).textContent='Page '+v.page+' of '+v.n;$(o.prev).disabled=v.page<=1;$(o.next).disabled=v.page>=v.n;
    if(o.onRender)await o.onRender(p,vp)};
  v.open=async buf=>{await v.load(buf);await v.render()};
  v.go=n=>{if(!v.pdf||n<1||n>v.n||n===v.page)return;if(o.beforeChange)o.beforeChange();v.page=n;v.render().catch(fail)};
  $(o.prev).onclick=()=>v.go(v.page-1);$(o.next).onclick=()=>v.go(v.page+1);
  let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(v.pdf&&Math.abs(box.parentElement.clientWidth-lastW)>40){if(o.beforeChange)o.beforeChange();v.render().catch(fail)}},250)});
  /* pointer event -> page point in PDF points, measured from the top-left of the page as shown */
  v.pt=e=>{const r=box.getBoundingClientRect();return[Math.min(v.W,Math.max(0,(e.clientX-r.left)/r.width*v.W)),Math.min(v.H,Math.max(0,(e.clientY-r.top)/r.height*v.H))]};
  return v}
