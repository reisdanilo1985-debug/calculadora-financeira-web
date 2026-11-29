() => {
  const vis = e => { const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('.sr-only')&&e.getAttribute('tabindex')!=='-1'||false; };
  const inTicker = e => !!e.closest('.animate-marquee');
  const name = e => (e.getAttribute('aria-label')||e.innerText||e.placeholder||e.value||e.title||e.tagName).trim().replace(/\s+/g,' ').slice(0,36);
  const q = 'button,a[href],input:not([type=hidden]),select,textarea,[role=combobox],[role=tab],[role=switch],[role=checkbox],[role=radio],summary';
  const els=[...document.querySelectorAll(q)].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&!e.closest('.sr-only')&&!inTicker(e)});
  const small=els.map(e=>{const r=e.getBoundingClientRect();return {n:name(e),tag:e.tagName.toLowerCase(),w:Math.round(r.width),h:Math.round(r.height),x:r.x,y:r.y+scrollY}}).filter(t=>t.w<44||t.h<44);
  const fields=[...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]),select,textarea,[role=combobox]')].filter(e=>e.getBoundingClientRect().width>1&&!e.closest('.sr-only')).map(e=>({tag:e.tagName.toLowerCase(),type:e.type||'',inputmode:e.getAttribute('inputmode')||'',ph:(e.placeholder||'').slice(0,16),label:!!(e.labels&&e.labels.length)||!!e.getAttribute('aria-label')||!!e.getAttribute('aria-labelledby'),fs:parseFloat(getComputedStyle(e).fontSize),y:e.getBoundingClientRect().y+scrollY,w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)}));
  const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);const seen=new Set();const sm=[];let tk=0;
  while(tw.nextNode()){const n=tw.currentNode;if(!n.textContent.trim())continue;const e=n.parentElement;if(!e||seen.has(e))continue;seen.add(e);const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;if(e.closest('.sr-only'))continue;const fs=parseFloat(getComputedStyle(e).fontSize);if(fs<12){if(inTicker(e)){tk++;continue}sm.push({t:n.textContent.trim().slice(0,28),fs:Math.round(fs*10)/10})}}
  const op=[...document.querySelectorAll('[class*="text-muted-foreground/"],[class*="opacity-"]')].filter(e=>e.getBoundingClientRect().width>0&&e.innerText&&e.innerText.trim()&&!inTicker(e)).length;
  const ov=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!inTicker(e)&&!e.closest('.overflow-x-auto,.overflow-auto,.sr-only')&&getComputedStyle(e).position!=='fixed'}).slice(0,8).map(e=>e.tagName+'.'+String(e.className).slice(0,40));
  const tables=[...document.querySelectorAll('table')].map(t=>{const p=t.parentElement;return {sw:t.scrollWidth,vw:innerWidth,wrapScroll:getComputedStyle(p).overflowX}});
  return {sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,
    landmarks:Object.fromEntries(['main','nav','header','footer','h1','h2'].map(t=>[t,document.querySelectorAll(t).length])),
    title:document.title,targets_total:els.length,small_targets:small.length,small_targets_lt24:small.filter(t=>t.w<24||t.h<24).length,small_list:small.slice(0,60),
    fields,fields_sem_label:fields.filter(f=>!f.label).length,fields_fs_lt16:fields.filter(f=>f.fs<16).length,
    fonts_lt12:sm.length,fonts_lt12_ex:sm.slice(0,12),ticker_lt12:tk,muted_opacity_els:op,overflow_els:ov,tables,
    btnSemNome:[...document.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0&&!(b.innerText||b.getAttribute('aria-label')||b.title||'').trim()).length,
    h1txt:[...document.querySelectorAll('h1')].map(h=>h.innerText.slice(0,40))};
}
