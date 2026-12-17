/* Teacher Desk manual-recovery overlay. No private data or credentials. Applied to the decrypted page at unlock. */
(function(root){
'use strict';
function installManualLedger(){
  const subjects=['reading','math','va'];
  const key=(s,i)=>s+':'+String(i.id);
  const clone=x=>JSON.parse(JSON.stringify(x));
  const norm=l=>({entries:{...(l&&l.entries||{})},versions:[...(l&&l.versions||[])]});
  const clean=i=>i&&typeof i==='object'&&typeof i.id==='string'&&i.id&&typeof i.unit==='string';
  const ingest=(l,manuals)=>{
    for(const s of subjects) for(const i of (Array.isArray(manuals&&manuals[s])?manuals[s]:[])) {
      if(!clean(i))continue; const k=key(s,i),r=l.entries[k];
      if(!r)l.entries[k]={subject:s,item:clone(i),rev:Number(i.at)||1,archived:false};
      else if(i.up&&!r.item.up) l.entries[k]={...r,item:{...r.item,up:1}};
    }
    return l;
  };
  function choose(a,b){
    if(!a)return clone(b); if(!b)return clone(a);
    const av=Number(a.rev)||0,bv=Number(b.rev)||0;
    let best=av>bv?a:bv>av?b:a.archived!==b.archived?(a.archived?a:b):JSON.stringify(a)<=JSON.stringify(b)?a:b;
    best=clone(best); if(a.item.up||b.item.up)best.item.up=1; return best;
  }
  const ordered=l=>Object.entries(l.entries).filter(([k,r])=>r&&subjects.includes(r.subject)&&clean(r.item)&&k===key(r.subject,r.item)).sort(([a],[b])=>a.localeCompare(b));
  const active=l=>ordered(l).filter(([,r])=>!r.archived).map(([k])=>k);
  const signature=v=>(v.keys||[]).slice().sort().join('|');
  function versions(l,save=true){
    const ks=active(l),vs=new Map();
    for(const v of l.versions) if(v&&Array.isArray(v.keys)&&v.keys.length&&Number.isFinite(v.at)){
      const sig=signature(v);if(!vs.has(sig)||vs.get(sig).at<v.at)vs.set(sig,{at:v.at,keys:[...new Set(v.keys)].sort()});
    }
    const sig=ks.join('|'); if(save&&ks.length&&!vs.has(sig))vs.set(sig,{at:Date.now(),keys:ks});
    l.versions=[...vs.values()].sort((a,b)=>b.at-a.at||signature(a).localeCompare(signature(b))).slice(0,30);
    l.entries=Object.fromEntries(ordered(l));return l;
  }
  function join(lm,ll,rm,rl){
    const a=ingest(norm(ll),lm), b=ingest(norm(rl),rm), out={entries:{},versions:[...a.versions,...b.versions]};
    for(const k of new Set([...Object.keys(a.entries),...Object.keys(b.entries)])){
      const x=choose(a.entries[k],b.entries[k]);if(x&&clean(x.item)&&subjects.includes(x.subject))out.entries[k]=x;
    }
    // Record both sides before projecting the union, so the pre-merge catalog can be recovered.
    for(const src of [a,b]){versions(src);out.versions.push(...src.versions);}
    return versions(out);
  }
  function project(l){const m={reading:[],math:[],va:[]};for(const [,r] of ordered(l)) if(!r.archived)m[r.subject].push(clone(r.item));for(const s of subjects)m[s].sort((a,b)=>(Number(a.at)||0)-(Number(b.at)||0)||a.id.localeCompare(b.id));return m;}
  function draft(d){const l=versions(ingest(norm(d.manualLedger),d.manuals));d.manualLedger=l;d.manuals=project(l);return l;}
  function change(d,k,archive){const l=draft(d),r=l.entries[k];if(!r||!!r.archived===archive)return false;r.archived=archive;r.rev=Math.max(Date.now(),(Number(r.rev)||0)+1);d.manualLedger=versions(l);d.manuals=project(l);return true;}
  function merge(d,m,remote){
    const r=remote.vals||{},rs=remote.stamps||{},before=JSON.stringify([d.manuals,d.manualLedger]);
    const l=join(d.manuals,d.manualLedger,r.manuals,r.manualLedger), output=project(l);
    d.manualLedger=l;d.manuals=output;
    for(const k of ['manuals','manualLedger']){const j=JSON.stringify(d[k]);m.last[k]=j;m.stamps[k]=j===JSON.stringify(r[k])?(rs[k]||0):Math.max(Date.now(),(rs[k]||0)+1,m.stamps[k]||0);}
    return before!==JSON.stringify([d.manuals,d.manualLedger]);
  }
  return {draft,join,project,change,merge};
}
function pageHelper(){
  // The source is executed earlier than the Unit Plans script but after the dashboard state is declared.
  const engine=installManualLedger();
  let opened=false;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function recoveryHTML(){
    if(!data.manualLedger)return '';
    const entries=data.manualLedger.entries||{},archived=Object.entries(entries).filter(([,r])=>r.archived);
    const versions=data.manualLedger.versions||[];
    return `<details id="td-manual-recovery" style="margin-top:1rem;padding:.8rem;border:1px solid var(--line);border-radius:12px" ${opened?'open':''}><summary><b>Version recovery</b> · ${archived.length} archived plan${archived.length===1?'':'s'} · ${versions.length} saved catalog versions</summary><p class="muted">Plans sync individually. Archived files are retained; restoring adds them back without replacing other subjects.</p>${archived.length?archived.map(([k,r])=>`<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><span>${escape(r.subject==='va'?'VA Studies':r.subject==='math'?'Math':'Reading')} · ${escape(r.item.unit)} · ${escape(r.item.title||r.item.name||r.item.url||'Plan')}</span><button type="button" data-td-manual-restore="${escape(k)}">Restore</button></div>`).join(''):'<p>No archived plans.</p>'}${versions.length?`<label>Saved catalog version <select id="td-manual-version">${versions.map((v,i)=>`<option value="${i}">${escape(new Date(v.at).toLocaleString())} · ${v.keys.length} plans</option>`).join('')}</select></label> <button type="button" id="td-manual-version-restore">Restore missing plans</button>`:''}</details>`;
  }
  document.addEventListener('toggle',e=>{if(e.target.id==='td-manual-recovery')opened=e.target.open;},true);
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-td-manual-restore],#td-manual-version-restore');if(!button)return;
    let keys=button.dataset.tdManualRestore?[button.dataset.tdManualRestore]:((data.manualLedger||{}).versions||[])[Number(document.getElementById('td-manual-version').value)]?.keys||[];
    let changed=false;for(const k of keys) changed=engine.change(data,k,false)||changed;
    if(changed){save();renderManuals();}else alert('All plans from that version are already present.');
  });
  return {...engine,recoveryHTML};
}
function patchPage(html){
  const replace=(s,a,b)=>{if(!s.includes(a))throw new Error('Teacher Desk recovery source mismatch: '+a.slice(0,70));return s.replace(a,b);};
  const patchScript=(s,name,fn)=>{
    const a='<script>/* '+name+' */\n',start=s.indexOf(a),end=s.indexOf('\n</script>',start+a.length);if(start<0||end<0)throw new Error('Missing '+name);
    return s.slice(0,start+a.length)+fn(s.slice(start+a.length,end))+s.slice(end);
  };
  html=patchScript(html,'sync.js',s=>{

    s=replace(s,'const m = loadMeta(), now = Date.now();','tdManualRecovery.draft(data);\n    const m = loadMeta(), now = Date.now();');
    s=replace(s,'let got = false;\n    const rv =','let got = tdManualRecovery.merge(data, m, remote);\n    const rv =');
    s=replace(s,'if (!shared(k) || !(t > (m.stamps[k] || 0))) continue;','if (k === \'manuals\' || k === \'manualLedger\' || !shared(k) || !(t > (m.stamps[k] || 0))) continue;');
    // Compare-and-swap to prevent two browsers overwriting another successful write.
    s=replace(s,"const r = await fetch(where(), { cache: 'no-store' });", "let r; try { r = await fetch(where(), { cache: 'no-store', headers: {'X-Firebase-ETag':'true'} }); } catch (_) { r = await fetch(where(), { cache: 'no-store' }); }");
    s=replace(s,"const doc = await r.json(); if (!doc || !doc.c) return { stamps: {}, vals: {} };", "const doc = await r.json(), etag = r.headers.get('ETag'); if (!doc || !doc.c) return { stamps: {}, vals: {}, etag }; ");
    s=replace(s,"return JSON.parse(new TextDecoder().decode(plain));", "return {...JSON.parse(new TextDecoder().decode(plain)), etag};");
    s=replace(s,'async function push(state) {','async function push(state, etag) {');
    s=replace(s,"method: 'PUT', body: JSON.stringify({ c: b64([...iv, ...new Uint8Array(c)]), t: Date.now() })", "method: 'PUT', headers: etag ? {'If-Match':etag} : {}, body: JSON.stringify({ c: b64([...iv, ...new Uint8Array(c)]), t: Date.now() })");
    s=replace(s,"if (mine) await push(outState(m));", "if (mine) { await push(outState(m), remote.etag); }");
    s=replace(s,"SYNC.lastErr = (e && (e.name + ': ' + e.message))", "if (e && e.message === 'sync 412') { setTimeout(sync, 750); }\n      SYNC.lastErr = (e && (e.name + ': ' + e.message))");
    return s;
  });
  html=patchScript(html,'manuals.js',s=>{
    s='const tdManualRecovery = ('+pageHelper.toString()+')();\n'+installManualLedger.toString()+'\n'+s;
    s=replace(s,"if (!x || !confirm('Remove this Teacher Manual?')) return;", "if (!x || !confirm('Archive this plan? You can restore it from Unit Plans → Version recovery.')) return;");
    s=replace(s,"data.manuals[subj] = tmList(subj).filter(m => m.id !== id);\n    if (x.file) { inboxDel('tm-' + id); if (window.cloudFile) window.cloudFile.del('tm-' + id).catch(() => {}); }", "tdManualRecovery.change(data, subj + ':' + id, true); // Retain the local and encrypted cloud file for recovery.");
    return s;
  });
  html=patchScript(html,'unitplans.js',s=>{
    s=replace(s,"const today = ymd(new Date()), subj = upPick.subj;", "tdManualRecovery.draft(data);\n  const today = ymd(new Date()), subj = upPick.subj;");
    s=replace(s,'<div class="up-cols">${cols}</div>`;', '<div class="up-cols">${cols}</div>${tdManualRecovery.recoveryHTML()}`;');
    s=replace(s,'title="Remove this"','title="Archive (recoverable)"');
    return s;
  });
  return html;
}
root.tdPatchTeacherDesk=patchPage;
if(typeof module==='object'&&module.exports)module.exports={patchPage,installManualLedger};
})(typeof window!=='undefined'?window:globalThis);


