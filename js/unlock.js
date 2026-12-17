/* ===== unlock PDF: qpdf (compiled to WebAssembly) removes the encryption, all inside the browser ===== */
const QPDF_WASM='https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/dist/qpdf.wasm';
const UL_NET='Couldn’t load the unlock engine. Check your internet connection and try again.';
let ul=null,ulUrl=null;
/* the engine (about 1.3 MB) is downloaded once and kept as a local blob for every later run */
function ulEngine(){if(!ulUrl)ulUrl=fetch(QPDF_WASM).then(r=>{if(!r.ok)throw 0;return r.blob()})
    .then(b=>URL.createObjectURL(new Blob([b],{type:'application/wasm'}))).catch(()=>{ulUrl=null;throw new Error(UL_NET)});return ulUrl}
/* a fresh qpdf instance for each run, because its main() is meant to run once per process */
async function qpdf(args,input){
  if(typeof Module!=='function')throw new Error(UL_NET);
  const url=await ulEngine(),err=[];
  /* this qpdf build writes its messages with console.log/error, bound when the instance is made,
     so while it is made those are swapped for collectors that belong to this run only */
  const cl=console.log,ce=console.error;console.log=function(){};console.error=function(...a){err.push(a.join(' '))};
  let q;try{q=await Module({locateFile:()=>url,noInitialRun:true})}finally{console.log=cl;console.error=ce}
  q.FS.writeFile('/in.pdf',input);let code;
  try{code=q.callMain(args)}catch(e){if(e&&typeof e.status==='number')code=e.status;else throw e}
  await new Promise(r=>setTimeout(r,0));
  let out=null;try{out=q.FS.readFile('/out.pdf')}catch(e){}
  return {code,err:err.join('\n'),out}}

const ulState=(t,k)=>{const s=$('#ul-state');s.textContent=t;s.dataset.k=k||''};
$('#ul-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;clr();if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  ul=null;$('#ul-name').textContent=f.name;autoName('#fn-unlock',f.name,'unlocked');$('#ul-ui').classList.remove('hid');
  $('#ul-pw-row').classList.add('hid');$('#ul-go-row').classList.add('hid');$('#ul-pw').value='';ulState('Checking the file…');
  try{const buf=new Uint8Array(await rd(f)),r=await qpdf(['--requires-password','/in.pdf'],buf);
    /* qpdf --requires-password: 3 = encrypted but opens without a password (restrictions only), 2 = not encrypted;
       a file that needs a password stops with "invalid password" (or exits 0 in other qpdf builds) */
    if(r.code===0||/invalid password/i.test(r.err)){ul={buf,pw:true};ulState('This PDF needs a password to open. Type it below to remove it.','pw');$('#ul-pw-row').classList.remove('hid')}
    else if(r.code===3){ul={buf,pw:false};ulState('This PDF opens without a password, but it has restrictions, such as on printing, copying or editing. PDFChum can remove them.','rs')}
    else if(r.code===2&&!r.err.trim()){ulState('This PDF isn’t locked, so there’s nothing to remove. You can use it with any PDFChum tool as it is.','no');return}
    else throw new Error('Couldn’t read that PDF. It may be damaged or not a real PDF.');
    $('#ul-go-row').classList.remove('hid');if(ul.pw)$('#ul-pw').focus({preventScroll:true})}
  catch(err){console.error(err);ulState('');msg(err.message||'Couldn’t read that PDF.','err')}};

$('#ul-show').onclick=e=>{const i=$('#ul-pw'),on=i.type==='password';i.type=on?'text':'password';e.currentTarget.textContent=on?'Hide':'Show';e.currentTarget.setAttribute('aria-pressed',on)};
$('#ul-pw').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#ul-go').click()}});

$('#ul-go').onclick=e=>run(e.currentTarget,'Unlocking…',async()=>{
  if(!ul)throw new Error('Upload a locked PDF first.');const pw=$('#ul-pw').value;
  if(ul.pw&&!pw){$('#ul-pw').focus();throw new Error('Type the PDF’s password first.')}
  const r=await qpdf(['--decrypt'].concat(ul.pw?['--password='+pw]:[]).concat(['/in.pdf','/out.pdf']),ul.buf);
  if(/invalid password/i.test(r.err)){$('#ul-pw').select();throw new Error('That password isn’t right. Check it and try again. Passwords are case-sensitive.')}
  if(!r.out||r.code===2){console.warn(r.err);throw new Error('Couldn’t unlock that PDF. It may be damaged or use an unsupported kind of protection.')}
  await save(r.out,fname('#fn-unlock','unlocked'))});
