() => {
 const inTicker=e=>!!e.closest('.animate-marquee');
 const out=[];
 for(const e of document.querySelectorAll('body *')){
  const r=e.getBoundingClientRect(); if(!r.width||!r.height||inTicker(e)||e.closest('.sr-only')) continue;
  const s=getComputedStyle(e);
  if(e.tagName==='SELECT'){ const cs=getComputedStyle(e); const c=document.createElement('canvas').getContext('2d'); c.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily; const w=c.measureText(e.selectedOptions[0]?.textContent||'').width; const disp=e.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-20; if(w>disp+1) out.push('select:'+(e.selectedOptions[0]?.textContent||'').slice(0,24)+' '+Math.round(w)+'>'+Math.round(disp)); continue }
  if(e.tagName==='INPUT'){ if(e.type!=='checkbox'&&e.type!=='radio'&&e.scrollWidth>e.clientWidth+1) out.push('campo:'+(e.placeholder||e.value||e.id).slice(0,24)); continue }
  if(e.children.length===0 && e.textContent.trim() && e.scrollWidth>e.clientWidth+1 && (s.textOverflow==='ellipsis'||s.overflow==='hidden') && !e.closest('[data-scroll-x]')) out.push('texto:'+e.textContent.trim().slice(0,30));
 }
 return out.slice(0,12);
}
