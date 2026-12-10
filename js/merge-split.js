seg('#seg-ms',m=>{$('#m-merge').classList.toggle('hid',m!=='merge');$('#m-split').classList.toggle('hid',m!=='split')});

/* merge */
const mg=[];mg.onchange=()=>mg.length&&autoName('#fn-merge',mg[0].name,'merged');
$('#mg-in').onchange=async e=>{for(const f of e.target.files){if(!isPdf(f)){msg('Skipped “'+f.name+'”: only PDF files can be merged.','err');continue}mg.push({name:f.name,buf:await rd(f)})}e.target.value='';list('#mg-list',mg)};
$('#mg-go').onclick=e=>run(e.currentTarget,'Merging…',async()=>{
  if(mg.length<2)throw new Error('Add at least two PDFs to merge.');
  const out=await PDFDocument.create();
  for(const it of mg){const d=await loadPdf(it.buf);(await out.copyPages(d,d.getPageIndices())).forEach(p=>out.addPage(p))}
  await save(await out.save(),fname('#fn-merge','merged'))});

/* split */
let sp=null;
$('#sp-in').onchange=async e=>{const f=e.target.files[0];if(!f)return;
  if(!isPdf(f)){msg('Please choose a PDF file.','err');return}
  try{sp=await rd(f);const d=await loadPdf(sp);sp.n=d.getPageCount();autoName('#fn-split',f.name,'split');$('#sp-info').textContent=f.name+' · '+sp.n+' page'+(sp.n===1?'':'s')}catch(err){sp=null;$('#sp-info').textContent='';msg(err.message,'err')}};
const spMode=()=>document.querySelector('input[name="sp-mode"]:checked').value;
$('#sp-mode').onchange=()=>{const m=spMode();$('#sp-o-groups').classList.toggle('hid',m!=='groups');$('#sp-o-each').classList.toggle('hid',m!=='each')};
const lab=ix=>{const a=ix[0]+1,b=ix[ix.length-1]+1;return ix.every((v,i)=>v===ix[0]+i)?(a===b?''+a:a+'-'+b):'mixed'};
$('#sp-go').onclick=e=>run(e.currentTarget,'Splitting…',async()=>{
  if(!sp)throw new Error('Upload a PDF first.');
  const mode=spMode(),n=sp.n,d=await loadPdf(sp);let groups;
  if(mode==='each')groups=Array.from({length:n},(_,i)=>[i]);
  else{const s=$('#sp-groups').value;if(!s.trim())throw new Error('Enter the groups, for example 1-3, 4, 5.');
    groups=s.split(',').filter(p=>p.trim()).map(p=>pickRanges(p,n));
    if($('#sp-rest').checked){const used=new Set(groups.flat()),rest=[];for(let i=0;i<n;i++)if(!used.has(i))rest.push(i);if(rest.length)groups.push(rest)}}
  const base=fname('#fn-split','split').replace(/\.pdf$/i,''),parts=[];
  for(const[k,ix]of groups.entries()){const o=await PDFDocument.create();(await o.copyPages(d,ix)).forEach(p=>o.addPage(p));
    parts.push({name:mode==='each'?base+'_page-'+(ix[0]+1)+'.pdf':base+'_part'+(k+1)+'_p'+lab(ix)+'.pdf',bytes:await o.save()})}
  if(parts.length===1)return save(parts[0].bytes,base+'.pdf');
  const z=new JSZip();parts.forEach(p=>z.file(p.name,p.bytes));
  await save(await z.generateAsync({type:'blob'}),base+'.zip','application/zip')});
