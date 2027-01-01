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
function tdDisplayCss(){
  return String.raw`
html {background-color:#e1e9f4}
html[data-theme="winter"] {background-color:#dce9f0}
html[data-theme="fall"] {background-color:#f6dcc9}
html[data-theme="dark"],html[data-theme="night"] {background-color:#14243c}
#kidView {--td-ticker-edge:40px;--td-panel-gap:12px}
#kidView:has(#kvDockPop:not([hidden])) .kv-inner {z-index:auto}
#kvDockPop.full {inset:var(--td-ticker-edge) 0 0 !important;padding:var(--td-panel-gap)!important;box-sizing:border-box}
#kvDockPop.full .kv-dock-box {height:calc(100dvh - var(--td-ticker-edge) - 2 * var(--td-panel-gap))!important;max-height:100%;width:100%!important;min-width:0;box-sizing:border-box}
#kvDockPop.win .kv-dock-box {top:max(calc(var(--td-ticker-edge) + var(--td-panel-gap)),88px);left:max(var(--td-panel-gap),calc(100vw - 640px));max-width:calc(100vw - 2 * var(--td-panel-gap));max-height:calc(100dvh - var(--td-ticker-edge) - 2 * var(--td-panel-gap));min-width:min(320px,calc(100vw - 2 * var(--td-panel-gap)));min-height:min(190px,calc(100dvh - var(--td-ticker-edge) - 2 * var(--td-panel-gap)));box-sizing:border-box;overflow:auto;resize:both;overscroll-behavior:contain}
#kvDockPop.win[data-mode="timer"]:not([data-td-timer-dragged]) > .kv-dock-box {left:auto!important;right:var(--td-panel-gap)!important;top:max(calc(var(--td-ticker-edge) + var(--td-panel-gap)),64px)!important}
#kvDockPop .kv-dock-tools {position:sticky;top:0;z-index:5;flex-wrap:wrap;gap:4px 6px}
#kvDockPop .kv-dock-grab {flex:1 0 112px;touch-action:none}
#kvDockPop .kv-dock-box iframe,#kvDockPop .kv-dock-box img,#kvDockPop .kv-dock-box video {max-width:100%}
#kvDockPop.win .kv-dock-box iframe {max-height:calc(100dvh - var(--td-ticker-edge) - 95px)}
#kvDockPop .td-fit-window {white-space:nowrap}
#kvDockPop.full .td-fit-window {display:none}

/* Classroom navigation: snow-glazed buttons with a clear selected state. */
#kidView{--td-nav-ink:#25365d;--td-nav-edge:#a19ccf;--td-nav-fill:linear-gradient(145deg,#f9fcff,#eee9fb 70%,#e3effc);--td-nav-sel:linear-gradient(145deg,#ded8ff,#e7ebfa 62%,#d2eaff);--td-nav-focus:#5e4fa6;--td-nav-shadow:#8390b34b}
html:is([data-theme=night],[data-theme=dark]) #kidView{--td-nav-ink:#f3f2ff;--td-nav-edge:#7779ad;--td-nav-fill:linear-gradient(145deg,#334568,#343354);--td-nav-sel:linear-gradient(145deg,#4e5088,#3b547c);--td-nav-focus:#cfc5ff;--td-nav-shadow:#0b152a80}
#kidView .kv-nav button[data-kv-tab="work"], #kidView #mmView .mm.mm-ex>.mm-banner button.mm-back{
  color:var(--td-nav-ink)!important;background:var(--td-nav-fill)!important;border:1px solid var(--td-nav-edge)!important;border-radius:.86em;
  font-weight:800;white-space:nowrap;box-shadow:inset 0 1px 0 #ffffff59,0 .13em 0 var(--td-nav-shadow)!important;text-shadow:none!important;
}
#kidView .kv-nav button[data-kv-tab="work"].on,
#kidView .kv-nav button[data-kv-tab="work"][aria-selected="true"],
#kidView .kv-nav button[data-kv-tab="work"]:hover,
#kidView #mmView .mm.mm-ex>.mm-banner button.mm-back:hover{background:var(--td-nav-sel)!important;border-color:var(--td-nav-focus)!important}
#kidView .kv-nav button[data-kv-tab="work"].on{box-shadow:inset 0 -.16em 0 var(--td-nav-focus),0 .1em 0 var(--td-nav-shadow)!important}
#kidView .kv-nav button[data-kv-tab="work"]:focus-visible,
#kidView #mmView .mm.mm-ex>.mm-banner button.mm-back:focus-visible{outline:2px solid var(--td-nav-focus)!important;outline-offset:2px}
#kidView .kv-nav > .td-meeting-launch{display:inline-flex;align-items:center;justify-content:center;gap:.5em;align-self:stretch;flex:0 0 auto;background:linear-gradient(145deg,#fff4b8,#ffcc72);color:#3a260c;border:2px solid #a36415;border-radius:12px;box-shadow:0 2px 0 #85511d;padding-inline:.85em;transform:none}
#kidView .kv-nav > .td-meeting-launch:hover,#kidView .kv-nav > .td-meeting-launch:focus-visible{background:#ffdc88;outline:2px solid #683b13;outline-offset:1px}
#kidView .kv-nav > .td-meeting-launch .td-meeting-mark{font-size:1.05em;font-weight:900;border:1px solid #99642e;border-radius:.3em;display:grid;place-items:center;width:1.25em;height:1.25em;line-height:1}
#kidView.td-week-mode .kv-inner{overflow:hidden!important}
#kidView.td-week-mode .kv-head{padding:clamp(6px,1.1vh,12px) clamp(9px,1.2vw,22px)!important;min-height:0!important}
#kidView.td-week-mode .kv-head h1{font-size:clamp(1.18rem,3.5vh,2rem)!important;line-height:1.08!important;margin:0}
#kidView.td-week-mode .kv-head .kv-date{font-size:clamp(.72rem,1.8vh,1rem)!important;line-height:1.2;margin:.25em 0 0}
#kidView.td-week-mode .kv-nav{padding-block:3px!important;margin-block:3px!important;gap:3px .4em!important}
#kidView.td-week-mode .kv-nav button{font-size:clamp(.69rem,1.7vh,.95rem)!important;min-height:28px!important;padding-block:.27em!important}
#kidView.td-week-mode .kv-ng{min-height:0!important}
#kidView .kv-wkcard{height:var(--td-week-available,auto);min-height:0!important;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;padding:.5rem .62rem;gap:.3rem}
#kidView .kv-wkcard>h2{flex:none;font-size:clamp(1rem,2.6vh,1.4rem);margin:0;line-height:1.15}
#kidView .kv-wkcard .wk{display:flex;flex-direction:column;min-height:0;flex:1;gap:.34rem;font-size:clamp(.73rem,2vh,1rem);margin:0}
#kidView .kv-wkcard .wk-nav{flex:none;display:flex;align-items:center;gap:.24rem .38rem;flex-wrap:wrap;margin:0}
#kidView .kv-wkcard .wk-nav button{padding:.25em .55em;min-height:1.6em;margin:0;font:inherit;font-weight:780}
#kidView .kv-wkcard .wk-title{font-size:1.02em;line-height:1.1}
#kidView .kv-wkcard .wk-grid{display:grid;flex:1;min-height:0;grid-template-columns:repeat(5,minmax(0,1fr));grid-template-rows:none;grid-auto-rows:minmax(0,1fr);gap:.34rem;margin:0}
#kidView .kv-wkcard .wk-day{display:flex;flex-direction:column;min-height:0!important;min-width:0;overflow:hidden}
#kidView .kv-wkcard .wk-head{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto;justify-items:start;align-items:baseline;gap:.17em .25em;padding:.32em .48em;text-align:left;line-height:1.13}
#kidView .kv-wkcard .wk-head>b{font-size:1em;overflow-wrap:anywhere}
#kidView .kv-wkcard .wk-dot{display:none}
#kidView .kv-wkcard .wk-date{font-size:.75em;white-space:nowrap}
#kidView .kv-wkcard .td-week-lunch{grid-column:1/-1;display:grid;width:100%;min-width:0;align-content:start;gap:0;margin:.21em 0 0;padding:.27em .44em;border:1px solid #5e4a4540;border-radius:.38em;background:#fff9;color:#3c5571;text-align:left;font:inherit;font-size:clamp(.82rem,1.95vh,1rem);font-weight:650;line-height:1.18;cursor:pointer}
#kidView .kv-wkcard .td-week-lunch>b{color:var(--td-week-ink);font-weight:850;margin-bottom:.11em}
#kidView .kv-wkcard .td-week-lunch>span{display:block;overflow-wrap:anywhere;font-size:inherit;font-weight:inherit;line-height:inherit;border-top:1px solid var(--td-day-edge,#c7d8e8a1);padding:.14em .02em}
@media(max-height:540px){#kidView .kv-wkcard .td-week-lunch{font-size:.79rem;line-height:1.11;max-height:6.65em;overflow:hidden}#kidView .kv-wkcard .td-week-lunch>span{padding:.1em .02em}}
#kidView .kv-wkcard .wk-list{flex:1;min-height:0;overflow:hidden;padding:.18em .45em;margin:0;line-height:1.16}
#kidView .kv-wkcard .wk-list>li{padding:.27em 0;margin:0;line-height:1.17;overflow-wrap:anywhere}
#kidView .kv-wkcard .wk-list>li[data-td-week-over]{display:none!important}
#kidView .kv-wkcard .td-week-more{flex:none;font:inherit;font-size:.77em;padding:.27em .35em;margin:.15em .35em .3em;border:1px solid #afbadc;border-radius:.35em;background:#edeafb;color:#2c3966;cursor:pointer}
#kidView .kv-wkcard .wk-wx{flex:none;font-size:.71em;line-height:1.12;padding:.15em .42em}
#kidView .kv-wkcard .wk-wx:empty{display:none}
#kidView .kv-wkcard .wk-form{flex:none;font-size:.78em;gap:.25em;flex-wrap:wrap;margin:0}
#kidView .kv-wkcard .wk-form :is(input,select,button){font:inherit;padding:.21em .34em;margin:0;min-width:0}
#kidView .kv-wkcard .wk-note{margin:0;font-size:.67em;line-height:1.1;flex:none}
#kidView .kv-wkcard.td-week-tight .wk-note{display:none}
#kidView .kv-wkcard.td-week-tight .wk-list{font-size:.89em}
#td-week-details{box-sizing:border-box;width:min(34rem,calc(100% - 1rem));color:#283859;background:#f8f6ff;border:1px solid #a9a2cc;border-radius:.8rem;padding:.75rem 1rem;max-height:calc(100vh - 1.25rem);overflow:auto}
#td-week-details::backdrop{background:#17234470}
#td-week-details .td-week-detail-bar{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
#td-week-details h2{margin:0}#td-week-details li{margin:.32em 0}
#td-week-details button{color:#243457;background:#fff;border:1px solid #a5add0;border-radius:.4em;padding:.32em .58em;cursor:pointer}
@media(max-width:720px){#kidView .kv-wkcard .wk-grid{grid-template-columns:repeat(3,minmax(0,1fr))}#kidView .kv-wkcard .wk-head{grid-template-columns:1fr}}
@media(max-width:420px){#kidView .kv-wkcard .wk-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#kidView .kv-wkcard .wk-form{font-size:.68em}}
/* Week: same frosted pastels, navy type and soft seasonal art as the class boards. */
#kidView .kv-wkcard,#td-week-details{
 --td-week-ink:#182e54;--td-week-muted:#465c80;--td-week-edge:#b7c7e3;
 --td-week-glass:#f4f2ff;--td-week-paper:#fbfdff;--td-week-btn:#f8fbff;--td-week-active:#62539c;
 --td-week-flakes:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22120%22%20height%3D%2296%22%20viewBox%3D%220%200%20120%2096%22%20fill%3D%22none%22%3E%3Cg%20stroke%3D%22%237089bf%22%20stroke-opacity%3D%22.19%22%20stroke-width%3D%221.4%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22M17%209v15m-6-11%2012%207m0-7-12%207m77%2041v18m-8-13%2016%209m0-9-16%209%22%2F%3E%3Cpath%20d%3D%22M58%2031v9m-4-7%208%205m0-5-8%205%22%2F%3E%3C%2Fg%3E%3Cg%20fill%3D%22%239682c1%22%20fill-opacity%3D%22.17%22%3E%3Ccircle%20cx%3D%2242%22%20cy%3D%2273%22%20r%3D%222%22%2F%3E%3Ccircle%20cx%3D%22103%22%20cy%3D%2226%22%20r%3D%221.7%22%2F%3E%3Ccircle%20cx%3D%2217%22%20cy%3D%2266%22%20r%3D%221.3%22%2F%3E%3Ccircle%20cx%3D%22113%22%20cy%3D%2280%22%20r%3D%221.2%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E");
}
html[data-theme=winter] #kidView .kv-wkcard{--td-week-glass:#e8f1ff;--td-week-paper:#f9fbff;--td-week-edge:#bbcee8}
html[data-theme=fall] :is(#kidView .kv-wkcard,#td-week-details){--td-week-glass:#fff2de;--td-week-paper:#fffaf1;--td-week-edge:#dfc7a7;--td-week-ink:#422b22;--td-week-muted:#644637;--td-week-btn:#fff9ee;--td-week-active:#8d532e;--td-week-flakes:none}
html[data-theme=ocean] :is(#kidView .kv-wkcard,#td-week-details){--td-week-glass:#dff3ff;--td-week-paper:#f7fdff;--td-week-edge:#a4cadf;--td-week-active:#306d91}
html:is([data-theme=night],[data-theme=dark]) :is(#kidView .kv-wkcard,#td-week-details){--td-week-glass:#253354;--td-week-paper:#192746;--td-week-edge:#52638a;--td-week-ink:#f0f4ff;--td-week-muted:#c9d5ef;--td-week-btn:#2d3b60;--td-week-active:#cebcff}
#kidView .kv-wkcard{
 color:var(--td-week-ink);border-color:var(--td-week-edge)!important;
 background:linear-gradient(145deg,var(--td-week-glass),var(--td-week-paper) 56%)!important;
 box-shadow:inset 0 1px 0 #fff8,0 .2em .65em #36518224;
}
#kidView .kv-wkcard>h2{color:var(--td-week-ink);font-weight:880;letter-spacing:.01em}
#kidView .kv-wkcard .wk-title{
 color:var(--td-week-ink);padding:.23em .62em;border:1px solid var(--td-week-edge);
 border-radius:999px;background:var(--td-week-glass);font-weight:800
}
#kidView .kv-wkcard .wk-nav button,#kidView .kv-wkcard .wk-form :is(button,input,select),#kidView .kv-wkcard .td-week-more,#td-week-details button{
 background:var(--td-week-btn)!important;color:var(--td-week-ink)!important;border:1px solid var(--td-week-edge)!important;
 border-radius:.62em;box-shadow:inset 0 1px 0 #ffffff47;
}
#kidView .kv-wkcard .wk-nav [data-wk-go="0"]{background:var(--td-week-glass)!important}
#kidView .kv-wkcard button:focus-visible,#td-week-details button:focus-visible{outline:2px solid var(--td-week-active);outline-offset:1px}
#kidView .kv-wkcard .wk-day{--td-day-tint:#f0e7ff;--td-day-strong:#9c84c7;--td-day-edge:#cebee9;
 border:1px solid var(--td-day-edge)!important;border-radius:.85em;
 background:var(--td-week-flakes) repeat,linear-gradient(160deg,var(--td-day-tint) 0%,var(--td-week-paper) 52%)!important;
 box-shadow:0 .12em .32em #45659b20;isolation:isolate
}
#kidView .kv-wkcard .wk-day:nth-child(1){--td-day-tint:#fae8f0;--td-day-strong:#d397ac;--td-day-edge:#e4bfd0}
#kidView .kv-wkcard .wk-day:nth-child(2){--td-day-tint:#fff1d5;--td-day-strong:#d2a457;--td-day-edge:#e4c99a}
#kidView .kv-wkcard .wk-day:nth-child(3){--td-day-tint:#e1f5eb;--td-day-strong:#6caf9d;--td-day-edge:#acd4c7}
#kidView .kv-wkcard .wk-day:nth-child(4){--td-day-tint:#e2effd;--td-day-strong:#7fa7d2;--td-day-edge:#b5cde7}
html:is([data-theme=night],[data-theme=dark]) #kidView .kv-wkcard .wk-day{--td-day-tint:#342b4f;--td-day-strong:#a990d2;--td-day-edge:#655784}
html:is([data-theme=night],[data-theme=dark]) #kidView .kv-wkcard .wk-day:nth-child(1){--td-day-tint:#473346;--td-day-strong:#ce91b1;--td-day-edge:#795c77}
html:is([data-theme=night],[data-theme=dark]) #kidView .kv-wkcard .wk-day:nth-child(2){--td-day-tint:#463d38;--td-day-strong:#c9a668;--td-day-edge:#7c6952}
html:is([data-theme=night],[data-theme=dark]) #kidView .kv-wkcard .wk-day:nth-child(3){--td-day-tint:#203f43;--td-day-strong:#7dbeb0;--td-day-edge:#436f71}
html:is([data-theme=night],[data-theme=dark]) #kidView .kv-wkcard .wk-day:nth-child(4){--td-day-tint:#233857;--td-day-strong:#85aee0;--td-day-edge:#4c6692}
#kidView .kv-wkcard .wk-day.closed{--td-day-tint:var(--td-week-glass);--td-day-edge:var(--td-week-edge);opacity:1}
#kidView .kv-wkcard .wk-day.today{border-color:var(--td-week-active)!important;box-shadow:inset 0 0 0 1px var(--td-week-active),0 .17em .37em #4c528b38}
#kidView .kv-wkcard .wk-head{
 background:linear-gradient(105deg,var(--td-day-tint),var(--td-week-paper))!important;
 border-bottom:1px solid var(--td-day-edge);box-shadow:inset 0 3px var(--td-day-strong);
 color:var(--td-week-ink);padding-top:.44em
}
#kidView .kv-wkcard .wk-head>b{font-weight:850}
#kidView .kv-wkcard .wk-date{
 color:var(--td-week-muted);opacity:1;background:var(--td-week-paper);
 border:1px solid var(--td-day-edge);border-radius:999px;padding:.13em .36em;line-height:1
}
#kidView .kv-wkcard .td-week-lunch{
 background:var(--td-week-btn)!important;border-color:var(--td-day-edge)!important;
 border-radius:.56em;box-shadow:inset 2px 0 var(--td-day-strong);padding:.27em .4em .27em .51em
}
html:is([data-theme=night],[data-theme=dark]) #kidView .kv-wkcard .td-week-lunch{color:var(--td-week-ink)}
#kidView .kv-wkcard .wk-list>li{border-color:var(--td-day-edge);color:var(--td-week-ink)}
#kidView .kv-wkcard .wk-list :is(.wk-letter,.wk-off){color:var(--td-week-muted);font-weight:840}
#kidView .kv-wkcard .wk-note,#kidView .kv-wkcard .wk-wx{color:var(--td-week-muted)}
#td-week-details{background:linear-gradient(160deg,var(--td-week-glass),var(--td-week-paper))!important;color:var(--td-week-ink)!important;border-color:var(--td-week-edge);box-shadow:0 1em 2.8em #1a284960}
#kidView .kv-today:not(:has(> .kv-c-lemon.kv-span2)){grid-template-areas:"wx day spec lunch" "word day quote quote"}
body > .hk-cam{top:var(--td-ticker-edge,0px)}
body > .hk-cam .hk-cam-say{position:relative;z-index:2;box-sizing:border-box}
body > .hk-cam .hk-dog{z-index:1}
@media(max-height:550px){
 body > .hk-cam .hk-dog svg{width:min(65dvh,82vw);max-height:calc(75dvh - var(--td-ticker-edge,0px))}
 body > .hk-cam .hk-cam-say{font-size:clamp(21px,min(4.4vw,8dvh),40px);padding:.35em .6em}
}

#td-drill-bar{display:flex;flex:0 0 auto;align-items:center;justify-content:flex-end;gap:4px;min-width:0;padding:3px 6px;background:#182649;color:#fff;border-left:1px solid #53638a}
#kidView > #td-drill-bar{position:sticky;top:0;z-index:66;box-sizing:border-box;min-height:40px}
#td-drill-bar button{display:grid;place-items:center;box-sizing:border-box;flex:none;width:clamp(29px,4vw,36px);height:32px;padding:0;border:1px solid #6d7da3;border-radius:8px;background:#293d65;color:#fff;font:inherit;font-size:18px;line-height:1;cursor:pointer}
#kidView #kvFull{display:none!important}
#td-drill-bar>.td-ticker-cog{margin-inline-start:2px}
#kidView:has(#td-drill-bar .td-ticker-cog) #kvCogPop{
 top:calc(var(--td-ticker-edge,40px) + 7px)!important;right:clamp(6px,1vw,15px)!important;left:auto!important;
 max-width:calc(100vw - 18px);max-height:calc(100vh - var(--td-ticker-edge,40px) - 18px);overflow:auto;z-index:2400;
}
#td-drill-bar button:hover{background:#3e5380} #td-drill-bar button:focus-visible{outline:2px solid #ffd975;outline-offset:-2px}
@media(max-width:480px){#td-drill-bar{gap:2px;padding-inline:4px}#td-drill-bar button{font-size:16px}#kidView #kvTicker .vt-nowtag{display:none}}
#kidView #kvDrill:not([hidden]){top:var(--td-ticker-edge,0px);padding:clamp(6px,1.6vmin,16px);box-sizing:border-box}
#kvDrill .kv-drill{width:min(690px,100%);max-height:100%;min-height:0;box-sizing:border-box;padding:clamp(10px,2vmin,22px);border-width:5px;border-radius:18px}
#kvDrill .kv-drill h2{font-size:clamp(1.25em,3vw,1.7em);line-height:1.1;padding-inline-end:47px}
#kvDrill .td-drill-guide{margin-block:.8em 0;line-height:1.25}
#kvDrill .td-drill-guide summary{cursor:pointer;font-weight:700}
#kvDrill .kv-drill-ref{border-top:0;margin-top:.4em;padding-top:.15em}
#mmView {background-color:#e1e9f4}
#mmView .td-board-layout {font:inherit;font-size:clamp(12px,.8em,18px);color:#152744;background:#f4f7ff;border:1px solid #9bafd5;border-radius:8px;padding:4px;max-width:100%}
#td-update-notice {position:fixed;right:clamp(9px,2vw,24px);bottom:55px;z-index:9000;background:#eaf1ff;color:#182e52;border:1px solid #a9beda;border-radius:9px;padding:8px 11px;font:600 12px/1.2 system-ui;box-shadow:0 4px 16px #13264722;cursor:pointer}
#td-update-notice[hidden],html.mm-on #td-update-notice,body.kv-on #td-update-notice {display:none!important}
@media (max-width:950px) {
 #kidView {--td-panel-gap:8px}
 #kvDockPop.win .kv-dock-box {width:min(600px,calc(100vw - 16px));border-radius:15px}
 #kvDockPop .kv-dock-tools button {font-size:clamp(11px,1.75vw,14px)}
 #kvDockPop .kv-dock-grab {min-width:104px}
}
@media (max-height:490px) {
 #kvDockPop .kv-dock-tools {padding-block:4px}
 #kvDockPop.win .kv-dock-box {min-height:0}
}
`;
}
function tdDisplayTools(){
  'use strict';
  const root=document.documentElement;
  function measure(){
    const t=document.getElementById('kvTicker')||document.querySelector('#kidView:not([hidden]) > #td-drill-bar');
    const r=t?.getBoundingClientRect();
    const edge=r&&r.width>0&&r.height>0?Math.max(0,Math.round(r.bottom)):0;
    const width=Math.max(1,Math.floor(window.visualViewport?.width||innerWidth));
    const height=Math.max(1,Math.floor(window.visualViewport?.height||innerHeight));
    return {edge,width,height,gap:width<=950?8:12};
  }
  function bounds(x,y,w,h,m=measure()){
    const g=m.gap, top=Math.min(m.height-g,m.edge+g);
    const maxW=Math.max(1,m.width-g*2),maxH=Math.max(1,m.height-top-g);
    const num=(v,d)=>Number.isFinite(v)?v:d;
    w=Math.min(maxW,Math.max(Math.min(320,maxW),num(w,Math.min(600,maxW))));
    h=Math.min(maxH,Math.max(Math.min(165,maxH),num(h,Math.min(500,maxH))));
    return {x:Math.max(g,Math.min(m.width-g-w,num(x,m.width-g-w))),y:Math.max(top,Math.min(m.height-g-h,num(y,top))),w,h};
  }
  function currentBox(){
    return document.querySelector('#kvDockPop.win:not([hidden]) > .kv-dock-box');
  }
  function place(){
    const m=measure(), kid=document.getElementById('kidView');
    if(kid&&kid.style.getPropertyValue('--td-ticker-edge')!==m.edge+'px')kid.style.setProperty('--td-ticker-edge',m.edge+'px');
    if(root.style.getPropertyValue('--td-ticker-edge')!==m.edge+'px')root.style.setProperty('--td-ticker-edge',m.edge+'px');
    const b=currentBox();
    if(b){
      const r=b.getBoundingClientRect(),p=bounds(r.left,r.top,r.width,r.height,m);
      if(Math.abs(r.left-p.x)>.6)b.style.left=Math.round(p.x)+'px';
      if(Math.abs(r.top-p.y)>.6)b.style.top=Math.round(p.y)+'px';
      if(r.width>p.w+.6)b.style.width=Math.floor(p.w)+'px';
      if(r.height>p.h+.6)b.style.height=Math.floor(p.h)+'px';
    }
  }
  function fitWindow(){
    const b=currentBox();if(!b)return;
    // Fit the view pane, not the physical desktop. Refit without changing the browser zoom.
    const m=measure(), edge=m.edge+m.gap;
    const w=Math.min(720,m.width-m.gap*2);
    b.style.removeProperty('height');b.style.removeProperty('width');
    b.style.width=Math.max(1,w)+'px';
    b.style.left=Math.max(m.gap,Math.floor((m.width-w)/2))+'px';
    b.style.top=edge+'px';
    try{localStorage.removeItem('td-dockpos');}catch(_){}
    place();
  }
  function preference(){
    try{const v=localStorage.getItem('td-board-layout');return ['wide','split'].includes(v)?v:'auto';}catch(_){return 'auto';}
  }
  function stacked(w,h){
    const p=preference();
    return p==='split'||(p!=='wide'&&(w<=1050||w/h<1.28));
  }
  let trackedBox=null,trackedTicker=null,frame=0;
  const queue=()=>{
    if(frame)return;
    const flush=()=>{frame=0;mount();place();};
    frame=tdLiteBoard?setTimeout(flush,100):requestAnimationFrame(flush);
  };
  const rr=typeof ResizeObserver==='function'?new ResizeObserver(queue):null;
  function syncBoardSky(){
    if(tdLiteBoard)return;
    const kid=document.querySelector('#kidView:not([hidden])');
    if(!kid)return;
    const enabled=root.dataset.fxoff!=='1';
    kid.classList.toggle('td-sky-global-active',enabled);
    // Use one persistent pair, not a new animated sky for every subject view.
    const art='<svg class="td-cloud-shape" viewBox="0 0 244 119" focusable="false"><path d="M40 108C18 108 9 95 11 79c1-14 13-25 30-25 5-21 24-36 46-34 9 0 19 4 26 10 10-15 28-24 46-21 20 3 35 17 39 34 17-2 33 8 36 25 5 23-10 40-33 40Z"/><path d="M33 76c4-9 12-13 23-12 4-16 16-26 32-26m40 0c7-11 18-16 28-14"/></svg>';
    for(const [side,period] of [['back',26500],['front',31900]]){
      let layer=kid.querySelector(':scope > .td-global-sky-'+side);
      if(!layer){
        layer=document.createElement('div');layer.className='td-global-sky td-global-sky-'+side;
        layer.setAttribute('aria-hidden','true');layer.innerHTML=art;
        layer.style.setProperty('--td-cloud-period',period+'ms');
        layer.style.setProperty('--td-cloud-phase',-(Date.now()%(period*2))+'ms');
        if(side==='back')kid.prepend(layer);else kid.append(layer);
      }
      if(layer.hidden===enabled)layer.hidden=!enabled;
    }
  }
  let drillBar=null;
  function mountDrillBar(){
    const kid=document.querySelector('#kidView:not([hidden])');
    if(!kid||typeof DRILLS==='undefined'||typeof drillShow!=='function')return;
    if(!drillBar){
      drillBar=document.createElement('div');drillBar.id='td-drill-bar';
      drillBar.setAttribute('role','group');drillBar.setAttribute('aria-label','Classroom shortcuts');
      for(const [id,kind] of Object.entries(DRILLS)){
        const btn=document.createElement('button');btn.type='button';btn.dataset.drill=id;
        btn.title=kind.name+' reflection';btn.setAttribute('aria-label',btn.title);
        btn.setAttribute('aria-haspopup','dialog');btn.setAttribute('aria-controls','kvDrill');
        btn.textContent=kind.icon;drillBar.append(btn);
      }
    }
    const ticker=kid.querySelector('#kvTicker');
    const cog=kid.querySelector('.kv-head button[data-kv-cog]');
    if(cog){
      drillBar.querySelector('button[data-kv-cog]')?.remove();
      cog.textContent='⚙️';cog.classList.add('td-ticker-cog');
      cog.setAttribute('aria-label','Settings');cog.setAttribute('aria-controls','kvCogPop');
      drillBar.append(cog);
    }
    const existing=drillBar.querySelector('.td-ticker-cog'),pop=kid.querySelector('#kvCogPop');
    if(existing)existing.setAttribute('aria-expanded',String(!!pop&&!pop.hidden));
    if(drillBar.parentElement!==(ticker||kid)){
      if(ticker)ticker.append(drillBar);else kid.prepend(drillBar);
      if(typeof vtFitMeeting==='function')vtFitMeeting();
    }
  }
  function mount(){
    mountDrillBar();syncBoardSky();fitClassWeek();
    if(tdLiteBoard){
      const banner=document.querySelector('#kidView #mmView .mm-banner');
      if(banner&&!banner.querySelector('.td-lite-badge')){
        const el=document.createElement('span');el.className='td-lite-badge';el.textContent='Board Lite';
        const back=banner.querySelector('.mm-back');if(back)back.before(el);else banner.append(el);
      }
    }
    const box=currentBox(),ticker=document.getElementById('kvTicker')||document.querySelector('#kidView > #td-drill-bar');
    if(rr&&(box!==trackedBox||ticker!==trackedTicker)){
      rr.disconnect();trackedBox=box;trackedTicker=ticker;
      if(box)rr.observe(box);
      if(ticker)rr.observe(ticker);
    }
    const tools=document.querySelector('#kvDockPop .kv-dock-tools');
    if(tools&&!tools.querySelector('.td-fit-window')){
      const b=document.createElement('button');b.type='button';b.className='td-fit-window';b.textContent='Fit pane';
      b.title='Fit this window inside the current split-screen pane';
      b.addEventListener('click',fitWindow);
      const x=tools.querySelector('.kv-dock-x');if(x)tools.insertBefore(b,x);else tools.append(b);
      const full=tools.querySelector('[data-kv-look=full]');if(full){full.textContent='Fill pane';full.title='Fill this pane below the ticker';}
    }
    // Move the actual tab group so touch, keyboard, and screen-reader order agree.
    const nav=document.querySelector('#kidView .kv-nav');
    if(nav){
      const work=nav.querySelector('button[data-kv-tab="work"]')?.closest('.kv-ng');
      const end=nav.querySelector('button[data-kv-tab="dismiss"]')?.closest('.kv-ng');
      if(work&&end&&work!==end&&work.parentElement===nav&&end.parentElement===nav&&work.nextElementSibling!==end)end.before(work);
    }
    // Keep the date tabs together and style the presentation launcher as a separate control.
    const dayTabs=document.querySelector('#kidView .kv-nav .kv-g-day');
    const meeting=dayTabs?.querySelector('button[data-kv-tab="meeting"]');
    if(meeting){
      meeting.classList.add('td-meeting-launch');
      meeting.setAttribute('aria-controls','mmView');
      meeting.title='Open the Morning Meeting board';
      const mark=document.createElement('span');
      mark.className='td-meeting-mark';mark.setAttribute('aria-hidden','true');mark.textContent='↗';
      meeting.append(mark);dayTabs.after(meeting);
    }
    const mm=document.querySelector('#mmView .mm-banner');
    if(mm&&!mm.querySelector('.td-board-layout')){
      const list=document.createElement('select');list.className='td-board-layout';list.setAttribute('aria-label','Board layout');
      for(const [val,label] of [['auto','Auto fit'],['split','Stacked'],['wide','Wide']]){
        const opt=document.createElement('option');opt.value=val;opt.textContent=label;list.append(opt);
      }
      list.value=preference();
      list.addEventListener('change',()=>{
        try{localStorage.setItem('td-board-layout',list.value);}catch(_){}
        if(typeof vtFitMeeting==='function')vtFitMeeting();
        else if(typeof mmScale==='function')mmScale();
        if(typeof mmFitSoon==='function')mmFitSoon();
      });
      const back=mm.querySelector('.mm-back');if(back?.parentElement)back.parentElement.insertBefore(list,back);else mm.append(list);
    }
  }
  let weekBox=null,weekStamp='';
  function weekDetail(day,opener){
    let d=document.getElementById('td-week-details');
    if(!d){
      d=document.createElement('dialog');d.id='td-week-details';d.setAttribute('aria-labelledby','td-week-details-heading');
      d.addEventListener('click',event=>{if(event.target===d)d.close();});document.body.append(d);
    }
    const bar=document.createElement('div'),h=document.createElement('h2'),close=document.createElement('button');
    bar.className='td-week-detail-bar';h.id='td-week-details-heading';
    h.textContent=[day.querySelector('.wk-head>b')?.textContent,day.querySelector('.wk-date')?.textContent].filter(Boolean).join(' · ');
    close.type='button';close.textContent='Close';close.onclick=()=>d.close();bar.append(h,close);d.replaceChildren(bar);
    const food=[...day.querySelectorAll('.td-week-lunch span')].map(n=>n.textContent);
    if(food.length){const p=document.createElement('p');p.textContent='🍔 Lunch: '+food.join(' · ');d.append(p);}
    const list=document.createElement('ul');
    for(const r of day.querySelectorAll('.wk-list>li')){
      const clone=r.cloneNode(true);clone.querySelectorAll('button,input,textarea,select').forEach(n=>n.remove());
      const row=document.createElement('li');row.textContent=clone.textContent.trim();if(row.textContent)list.append(row);
    }
    d.append(list);d.addEventListener('close',()=>{if(opener.isConnected)opener.focus({preventScroll:true});},{once:true});d.showModal();close.focus();
  }
  function fitClassWeek(){
    const kid=document.getElementById('kidView'),box=kid&&!kid.hidden?kid.querySelector('.kv-inner>.kv-wkcard'):null;
    if(!box){kid?.classList.remove('td-week-mode');weekBox=null;weekStamp='';return;}
    kid.classList.add('td-week-mode');
    const grid=box.querySelector('.wk-grid'),dates=[...box.querySelectorAll('.wk-form select[name="date"]>option')].map(n=>n.value);
    if(!grid||grid.children.length!==dates.length)return;
    const ar=document.getElementById('aheadBar')?.getBoundingClientRect(),H=window.innerHeight;
    const room=Math.max(150,Math.floor((ar&&ar.height&&ar.top>0&&ar.top<H?ar.top:H)-box.getBoundingClientRect().top-9));
    const rows=[...grid.children].map((day,i)=>({day,food:day.classList.contains('closed')?[]:typeof tdLunchData!=='undefined'?tdLunchData.get(dates[i]):[]}));
    const sign=[Math.round(box.clientWidth),room,dates[0],...rows.map(x=>(x.day.querySelector('.wk-list')?.textContent||'')+'|'+x.food.join('|'))].join('/');
    if(weekBox===box&&weekStamp===sign)return;
    weekBox=box;weekStamp=sign;
    box.style.setProperty('--td-week-available',room+'px');box.classList.toggle('td-week-tight',room<465||box.clientWidth<750);
    for(const {day,food} of rows){
      const head=day.querySelector('.wk-head');if(!head)continue;
      let meal=head.querySelector('.td-week-lunch');
      if(!food.length)meal?.remove();
      else if(!meal||meal.dataset.menu!==food.join('|')){
        if(!meal){meal=document.createElement('button');meal.type='button';meal.className='td-week-lunch';meal.setAttribute('aria-haspopup','dialog');meal.addEventListener('click',()=>weekDetail(day,meal));head.append(meal);}
        meal.dataset.menu=food.join('|');meal.setAttribute('aria-label','Lunch: '+food.join(', '));
        const title=document.createElement('b');title.textContent='🍔 Lunch';
        meal.replaceChildren(title,...food.map(name=>{const item=document.createElement('span');item.textContent=name;return item;}));
      }
      day.querySelector('.td-week-more')?.remove();
      day.querySelectorAll('[data-td-week-over]').forEach(n=>n.removeAttribute('data-td-week-over'));
    }
    for(const {day} of rows){
      const list=day.querySelector('.wk-list');if(!list||list.scrollHeight<=list.clientHeight+1)continue;
      const b=document.createElement('button');b.type='button';b.className='td-week-more';b.textContent='See day';b.setAttribute('aria-haspopup','dialog');b.onclick=()=>weekDetail(day,b);day.append(b);
      let n=0;for(const row of [...list.children].reverse()){if(list.scrollHeight<=list.clientHeight+1)break;row.setAttribute('data-td-week-over','');n++;}
      if(n)b.textContent='+'+n+' more · See day';
    }
  }
  function updateAvailable(){
    let b=document.getElementById('td-update-notice');
    if(!b&&document.body){
      b=document.createElement('button');b.id='td-update-notice';b.type='button';b.textContent='Teacher Desk update ready · Reload';
      b.addEventListener('click',()=>{
        if(document.querySelector('dialog[open]'))return;
        try{if(typeof kvStateSave==='function')kvStateSave();}catch(_){}
        location.reload();
      });
      document.body.append(b);
    }
  }
  let lastFrame='';
  function classSignature(){
    if(typeof ymd!=='function'||typeof SCHEDULE==='undefined'||typeof extrasFor!=='function')return '';
    const now=tdClassroom.read(), y=now.k, t=now.live?now.min:-1;
    const mins=x=>{const n=String(x||'').split(':').map(Number);return n.length===2?n[0]*60+n[1]:NaN;};
    const sign=[y,now.hr<12?0:now.hr<17?1:2,
      ...[...SCHEDULE,...extrasFor(y).filter(s=>KID_KEEP_EXTRAS.includes(s.name))].map(s=>{
        const a=mins(s.start), b=s.end?mins(s.end):a+10;return t<a?'before':t<b?'now':'done';
      })].join('|');
    return sign;
  }
  function stampClass(){lastFrame=classSignature();}
  function heartbeat(render){
    const sign=classSignature();
    if(!sign||sign===lastFrame)return;
    lastFrame=sign;render();
  }
  addEventListener('resize',queue,{passive:true});
  window.visualViewport?.addEventListener('resize',queue,{passive:true});
  document.addEventListener('click',queue,true);
  document.addEventListener('pointerup',queue,true);
  new MutationObserver(queue).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-wx','data-fxoff']});
  queue();
  if(typeof tdLunchData!=='undefined')tdLunchData.ready.then(()=>{weekStamp='';queue();});
  return {bounds,measure,place,stacked,updateAvailable,heartbeat,stampClass};
}
function tdJarMotionTools(){
  const ns='http://www.w3.org/2000/svg', active=new Map();
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  let serial=0, frame=0, previous=0;
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const tiltKick=(a,n)=>{a.spinV=clamp((a.spinV||0)+n,-50,50);};
  function walls(a){
    const r=18+3*a.z;
    const tuck=a.y<99?(99-a.y)*.34:a.y>211?(a.y-211)*.27:0;
    const lo=28+r+tuck, hi=200-r-tuck, top=58+r, bot=250-r;
    if(a.x<=lo){a.x=lo;if(a.vx<0)tiltKick(a,a.vy*.45);a.vx=Math.abs(a.vx);}
    if(a.x>=hi){a.x=hi;if(a.vx>0)tiltKick(a,-a.vy*.45);a.vx=-Math.abs(a.vx);}
    if(a.y<=top){a.y=top;if(a.vy<0)tiltKick(a,-a.vx*.45);a.vy=Math.abs(a.vy);}
    if(a.y>=bot){a.y=bot;if(a.vy>0)tiltKick(a,a.vx*.45);a.vy=-Math.abs(a.vy);}
  }
  function step(stars,dt){
    for(const a of stars){
      a.x+=a.vx*dt;a.y+=a.vy*dt;a.z+=a.vz*dt;
      if(a.z<0||a.z>1){a.z=clamp(a.z,0,1);a.vz=a.z===0?Math.abs(a.vz):-Math.abs(a.vz);}
      walls(a);
    }
    for(let i=0;i<stars.length;i++)for(let j=i+1;j<stars.length;j++){
      const a=stars[i],b=stars[j];
      if(Math.abs(a.z-b.z)>.22)continue; // Different depths can pass in front or behind.
      const dx=b.x-a.x,dy=b.y-a.y,min=29+4*(a.z+b.z),dist=Math.hypot(dx,dy);
      if(dist>=min)continue;
      const nx=dist>.001?dx/dist:1,ny=dist>.001?dy/dist:0, push=(min-dist)*.5;
      a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
      const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      if(rel<0){const jolt=-rel*.94;a.vx-=jolt*nx;a.vy-=jolt*ny;b.vx+=jolt*nx;b.vy+=jolt*ny;const tangent=(b.vx-a.vx)*-ny+(b.vy-a.vy)*nx;tiltKick(a,tangent*.38);tiltKick(b,-tangent*.38);}
    }
    for(const a of stars){
      walls(a);
      // A contact rotates the star subtly, then damping returns it to its normal drift.
      a.spinV=(a.spinV||0)+(-(a.spin||0)*10-(a.spinV||0)*5)*dt;a.spin=clamp((a.spin||0)+a.spinV*dt,-14,14);
      const speed=Math.hypot(a.vx,a.vy);
      if(speed<7&&speed>.001){a.vx*=7/speed;a.vy*=7/speed;}
      else if(speed<=.001){a.vx=7;a.vy=5;}
      else if(speed>29){a.vx*=29/speed;a.vy*=29/speed;}
    }
  }
  function el(tag,props={}){
    const x=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(props))x.setAttribute(k,v);
    return x;
  }
  function mount(svg){
    const gems=[...svg.children].filter(e=>e.hasAttribute('data-si')||e.hasAttribute('data-td-jar-star'));
    if(!gems.length)return null;
    const id='td-jar-glass-clip-'+(++serial);
    const defs=svg.querySelector('defs')||svg.insertBefore(el('defs'),svg.firstChild);
    const cut=el('clipPath',{id});
    cut.append(el('path',{d:'M71 50 Q31 58 28 101 L28 226 Q28 256 62 256 L166 256 Q200 256 200 226 L200 101 Q197 58 157 50 Z'}));
    defs.append(cut);
    const layer=el('g',{'clip-path':'url(#'+id+')','data-td-float-layer':''});
    gems[0].before(layer);
    const stars=gems.map((g,i)=>{
      const old=g.getAttribute('transform')||'';
      const coords=/translate\(\s*([\d.]+)[,\s]+([\d.]+)\)/.exec(old);
      const angle=i*2.399+1.17;
      layer.append(g);
      return {g,i,x:coords?+coords[1]:72+i%3*41,y:coords?+coords[2]:113+i%4*28,z:((i*.381966+.17)%1),
        vx:20*Math.cos(angle),vy:21*Math.sin(angle),vz:(i%2?1:-1)*(.05+(i%3)*.012),
        tilt:i%2?1:-1,base:(i*37)%30-15};
    });
    const glint=el('path',{d:'M0 -8 L1.7 -1.7 L8 0 L1.7 1.7 L0 8 L-1.7 1.7 L-8 0 L-1.7 -1.7 Z',fill:'#fff9ce',stroke:'#f2a424','stroke-width':'.7','aria-hidden':'true','pointer-events':'none',opacity:'0'});
    layer.append(glint);
    return {stars,layer,glint,time:0,next:2.4,flash:-1,target:0,order:''};
  }
  function paint(state,dt,quiet=false){
    state.time+=dt;
    const {stars,layer,glint}=state;
    // Fixed bounded substeps keep contacts stable even on a dropped board frame.
    const count=Math.max(1,Math.ceil(dt/.025));for(let i=0;i<count;i++)step(stars,dt/count);
    const order=[...stars].sort((a,b)=>a.z-b.z).map(s=>s.i);
    if(order.join(',')!==state.order){
      order.forEach(i=>layer.insertBefore(stars[i].g,glint));
      state.order=order.join(',');
    }
    for(const a of stars){
      const s=.8+.19*a.z, r=a.base+Math.sin(state.time*1.24+a.i)*(quiet?4:8)*a.tilt+(a.spin||0)*(quiet?.5:1);
      a.g.setAttribute('transform','translate('+a.x.toFixed(2)+' '+a.y.toFixed(2)+') rotate('+r.toFixed(2)+') scale('+s.toFixed(3)+')');
    }
    if(state.time>=state.next){
      state.flash=state.time;
      state.target=(state.target+1+Math.floor(Math.random()*Math.max(1,stars.length-1)))%stars.length;
      state.next=state.time+4.6+Math.random()*3;
    }
    const age=state.time-state.flash, visible=state.flash>=0&&age<.74;
    if(visible){
      const a=stars[state.target], scale=.55+age*1.1;
      glint.setAttribute('transform','translate('+(a.x+13).toFixed(1)+' '+(a.y-15).toFixed(1)+') scale('+scale.toFixed(2)+')');
      glint.setAttribute('opacity',((quiet ? .55 : 1)*Math.sin(age/.74*Math.PI)).toFixed(2));
    }else if(glint.getAttribute('opacity')!=='0')glint.setAttribute('opacity','0');
  }
  const states=new WeakMap();
  function sync(root){
    const wanted=root&&!document.hidden?[...root.querySelectorAll('#mmView:not([hidden]) .td-mm-jar svg.kv-jarsvg, #kvDockPop:not([hidden]) svg.kv-jarsvg')].filter(x=>x.getClientRects().length):[];
    for(const svg of active.keys())if(!wanted.includes(svg))active.delete(svg);
    for(const svg of wanted)if(!active.has(svg)){
      let state=states.get(svg);
      if(!state){state=mount(svg);if(state)states.set(svg,state);}
      if(state)active.set(svg,state);
    }
    if(!active.size){
      if(frame)cancelAnimationFrame(frame);
      frame=0;previous=0;
    }else if(!frame)frame=requestAnimationFrame(run);
  }
  function run(now){
    if(!active.size||document.hidden){frame=0;previous=0;return;}
    if(!previous)previous=now;
    const elapsed=now-previous;
    if(elapsed>=38){
      previous=now;
      // Amy wants this jar to stay animated on the classroom board. Use a calm version in reduced-motion mode.
      const quiet=!!reduced?.matches, dt=Math.min(.065,elapsed/1000)*(quiet ? .78 : 1);
      for(const [svg,state] of active)if(svg.isConnected)paint(state,dt,quiet);
    }
    frame=requestAnimationFrame(run);
  }
  return {sync,step};
}
function tdExitPosterTools(){
  function e(tag,txt,cl){const n=document.createElement(tag);if(txt)n.textContent=txt;if(cl)n.className=cl;return n;}
  const state=new WeakMap();
  function unfold(details,target){
    const prior=state.get(details);if(prior?.target===target)return;
    const paper=details.querySelector('.td-ex-poster-roll'), summary=details.querySelector('summary');
    if(!paper||!summary)return;
    const from=details.open?paper.getBoundingClientRect().height:0;
    prior?.animation?.cancel();
    const current={target};state.set(details,current);
    summary.setAttribute('aria-expanded',String(target));
    const finish=()=>{
      if(state.get(details)!==current)return;
      details.open=target;paper.style.removeProperty('overflow');
      if(!details.closest('.td-ex-compact')&&typeof exFit==='function')try{exFit();}catch(_){}
    };
    if(document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches||typeof paper.animate!=='function'){finish();return;}
    details.open=true;
    const to=target?paper.scrollHeight:0;
    if(from===to){finish();return;}
    paper.style.overflow='hidden';
    const a=paper.animate([{height:from+'px',clipPath:'inset(0 0 '+(from?'0':'100%')+' 0)'},{height:to+'px',clipPath:'inset(0 0 '+(target?'0':'100%')+' 0)'}],{
      duration:target?285:220,easing:target?'cubic-bezier(.2,.75,.3,1)':'cubic-bezier(.5,0,.8,.35)',fill:'both'
    });
    current.animation=a;a.onfinish=()=>{finish();a.cancel();};
  }
  function sync(subs,t,want){
    const reading=[...subs.children].find(s=>s.querySelector('[data-mm-go="reading"]'));
    const box=reading?.querySelector('.ex-tkt');if(!box)return;
    let d=reading.querySelector('.td-ex-poster');
    const scheduled=typeof CAL==='undefined'?null:CAL[t.k];
    const guideDay=t.k==='2027-01-05'&&(!scheduled||scheduled.kind!=='closed');
    if(!guideDay){if(d)d.remove();return;}
    const active=want==='reading';
    if(!d){
      d=e('details',null,'td-ex-poster');
      const summary=e('summary','Who is telling the story?','td-ex-poster-tab');
      summary.setAttribute('aria-expanded','false');summary.append(e('span','Anchor chart · 4.RL.2.D','td-ex-poster-label'));
      const roll=e('div',null,'td-ex-poster-roll'), content=e('div',null,'td-ex-poster-paper');
      for(const [title,example] of [
        ['First person','A character tells the story: “I opened the door.”'],
        ['Third person','A narrator tells about the characters: “Mia opened the door.”'],
        ['Prove it','Find a clue in the narration, not just inside dialogue.']
      ]){
        const bubble=e('div',null,'td-ex-poster-bubble');bubble.append(e('b',title),e('span',example));content.append(bubble);
      }
      roll.append(content);d.append(summary,roll);box.append(d);
      summary.addEventListener('click',ev=>{ev.preventDefault();unfold(d,!(state.get(d)?.target??d.open));});
    }
    if(d.dataset.tdScheduled!==String(active)){d.dataset.tdScheduled=String(active);unfold(d,active);}
  }
  return {sync};
}
function tdClassroomTools(){
  const zone='America/New_York', locale='en-US', TZ={timeZone:zone};
  const parts=new Intl.DateTimeFormat(locale,{...TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const label=new Intl.DateTimeFormat(locale,{...TZ,hour:'numeric',minute:'2-digit',hour12:true});
  const dayLabel=new Intl.DateTimeFormat(locale,{...TZ,weekday:'long',month:'long',day:'numeric'});
  const previewLabel=new Intl.DateTimeFormat(locale,{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'});
  let offset=0, checked=0, pending=false;
  function read(ms=Date.now()+offset, preview=window.VIEW_DAY){
    const real=new Date(ms), p={};
    parts.formatToParts(real).forEach(v=>{p[v.type]=v.value;});
    const actual=p.year+'-'+p.month+'-'+p.day, hr=Number(p.hour)%24, min=hr*60+Number(p.minute);
    const k=preview||actual, live=!preview||preview===actual;
    const date=live?dayLabel.format(real):previewLabel.format(new Date(k+'T12:00:00Z'))+' (preview)';
    return {k,hr,min,dow:new Date(k+'T12:00:00Z').getUTCDay(),live,date,time:label.format(real)+' ET',iso:real.toISOString()};
  }
  function morningWorkDate(t){
    if(!t.live||typeof CAL==='undefined')return '';
    const school=(k,dow)=>dow>=1&&dow<=5&&CAL[k]&&CAL[k].kind!=='closed';
    if(t.min<565&&school(t.k,t.dow))return t.k;
    if(t.min>=990){
      const d=new Date(t.k+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);
      const k=d.toISOString().slice(0,10);
      if(school(k,d.getUTCDay()))return k;
    }
    return '';
  }
  function beforeMorningWork(t){return !!morningWorkDate(t);}
  function syncMorning(root,t){
    const meeting=root.querySelector('#mmView:not([hidden]) [data-td-mm-day]');
    if(!meeting)return;
    const target=morningWorkDate(t);
    if(t.live&&(meeting.dataset.tdMmDay!==t.k||(meeting.classList.contains('td-mm-closed')&&meeting.classList.contains('td-mm-overnight')!==!!target))){
      if(typeof renderKidView==='function')renderKidView();
      return;
    }
    const board=meeting.querySelector('.mm-board'), card=meeting.querySelector('.td-mm-morning');
    if(board&&card){
      const early=!!target;
      const day=card.querySelector('[data-td-morning-day]');
      if(day&&target&&day.dataset.tdMorningDay!==target){
        const n=typeof schoolDayNo==='function'?schoolDayNo(target):0;
        if(n){day.textContent='Day '+n;day.hidden=false;}
        day.dataset.tdMorningDay=target;
      }
      if(board.classList.contains('td-mm-before')!==early){
        board.classList.toggle('td-mm-before',early);
        if(typeof mmFitSoon==='function')mmFitSoon();
      }
    }
    const jar=meeting.querySelector('.td-mm-jar [data-td-jar-count]');
    if(jar&&typeof pet==='function'&&typeof tdMeetingJar==='function'){
      const n=Math.max(0,Math.min(10,Number(pet().stars)||0));
      if(jar.dataset.tdJarCount!==String(n))jar.outerHTML=tdMeetingJar(n);
    }
  }
  const jarMotion=tdJarMotionTools();
  const lessonPoster=tdExitPosterTools();
  const lessonWatermarks={"camp":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Ccircle%20cx%3D%22160%22%20cy%3D%2230%22%20r%3D%2217%22%20fill%3D%22%23fde68a%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(0%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(45%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(90%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(135%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(180%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(225%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(270%20160%2030)%22%2F%3E%3Crect%20x%3D%22158%22%20y%3D%223%22%20width%3D%224%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23fde68a%22%20transform%3D%22rotate(315%20160%2030)%22%2F%3E%3Ccircle%20cx%3D%22155%22%20cy%3D%2228%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Ccircle%20cx%3D%22165%22%20cy%3D%2228%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Cpath%20d%3D%22M156%2032%20q4%204%208%200%22%20stroke%3D%22%236b5b7b%22%20stroke-width%3D%221.6%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M0%20105%20Q40%2085%2085%20100%20T200%2095%20V140%20H0Z%22%20fill%3D%22%23fcdcb8%22%2F%3E%3Cpath%20d%3D%22M0%20120%20Q60%20105%20120%20118%20T200%20115%20V140%20H0Z%22%20fill%3D%22%23f9c99a%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2245%22%20cy%3D%22118%22%20rx%3D%2214%22%20ry%3D%224.5%22%20fill%3D%22%23d9a77a%22%2F%3E%3Cellipse%20cx%3D%2295%22%20cy%3D%22126%22%20rx%3D%2213%22%20ry%3D%224%22%20fill%3D%22%23d9a77a%22%2F%3E%3Cellipse%20cx%3D%22150%22%20cy%3D%22122%22%20rx%3D%2212%22%20ry%3D%224%22%20fill%3D%22%23d9a77a%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%22108%22%20y%3D%2288%22%20width%3D%224%22%20height%3D%2232%22%20rx%3D%222%22%20fill%3D%22%23c4a484%22%20transform%3D%22rotate(12%20110%20104)%22%2F%3E%3Cpath%20d%3D%22M104%20118%20h14%20l-2%2010%20h-10z%22%20fill%3D%22%23cbd5e1%22%20transform%3D%22rotate(12%20110%20104)%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%22166%22%20y%3D%2272%22%20width%3D%2212%22%20height%3D%2240%22%20rx%3D%226%22%20fill%3D%22%23bbf7d0%22%2F%3E%3Crect%20x%3D%22156%22%20y%3D%2282%22%20width%3D%228%22%20height%3D%2218%22%20rx%3D%224%22%20fill%3D%22%23bbf7d0%22%2F%3E%3Crect%20x%3D%22180%22%20y%3D%2278%22%20width%3D%228%22%20height%3D%2216%22%20rx%3D%224%22%20fill%3D%22%23bbf7d0%22%2F%3E%3Ccircle%20cx%3D%22167%22%20cy%3D%2284%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Ccircle%20cx%3D%22177%22%20cy%3D%2284%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Cpath%20d%3D%22M168%2088%20q4%204%208%200%22%20stroke%3D%22%236b5b7b%22%20stroke-width%3D%221.6%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Ccircle%20cx%3D%22172%22%20cy%3D%2271%22%20r%3D%223%22%20fill%3D%22%23fbcfe8%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2218%22%20y%3D%2262%22%20width%3D%224%22%20height%3D%2240%22%20fill%3D%22%23c4a484%22%2F%3E%3Crect%20x%3D%224%22%20y%3D%2252%22%20width%3D%2258%22%20height%3D%2220%22%20rx%3D%225%22%20fill%3D%22%23fef3c7%22%20stroke%3D%22%23e9c58f%22%20stroke-width%3D%222%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2233%22%20y%3D%2265.5%22%20font-size%3D%228%22%20font-family%3D%22Comic%20Sans%20MS%2C%20Segoe%20UI%2C%20sans-serif%22%20font-weight%3D%22700%22%20fill%3D%22%23b08968%22%20text-anchor%3D%22middle%22%3ECamp%20Green%20Lake%3C%2Ftext%3E%3C%2Fsvg%3E\")","carriage":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Cpath%20d%3D%22M0%20118%20Q100%20108%20200%20118%20V140%20H0Z%22%20fill%3D%22%23dcfce7%22%2F%3E%3Crect%20x%3D%220%22%20y%3D%22116%22%20width%3D%22200%22%20height%3D%226%22%20rx%3D%223%22%20fill%3D%22%23e7d5c0%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2296%22%20y%3D%2258%22%20width%3D%2274%22%20height%3D%2240%22%20rx%3D%2210%22%20fill%3D%22%23bfdbfe%22%2F%3E%3Cpath%20d%3D%22M92%2058%20Q133%2030%20174%2058Z%22%20fill%3D%22%23c4b5fd%22%2F%3E%3Crect%20x%3D%22108%22%20y%3D%2266%22%20width%3D%2220%22%20height%3D%2216%22%20rx%3D%224%22%20fill%3D%22%23eff6ff%22%2F%3E%3Crect%20x%3D%22138%22%20y%3D%2266%22%20width%3D%2220%22%20height%3D%2216%22%20rx%3D%224%22%20fill%3D%22%23eff6ff%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%22112%22%20cy%3D%22106%22%20r%3D%2213%22%20fill%3D%22%23fde68a%22%20stroke%3D%22%23f5c76b%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%22111%22%20y%3D%2295%22%20width%3D%222%22%20height%3D%2222%22%20fill%3D%22%23f5c76b%22%20transform%3D%22rotate(0%20112%20106)%22%2F%3E%3Crect%20x%3D%22111%22%20y%3D%2295%22%20width%3D%222%22%20height%3D%2222%22%20fill%3D%22%23f5c76b%22%20transform%3D%22rotate(60%20112%20106)%22%2F%3E%3Crect%20x%3D%22111%22%20y%3D%2295%22%20width%3D%222%22%20height%3D%2222%22%20fill%3D%22%23f5c76b%22%20transform%3D%22rotate(120%20112%20106)%22%2F%3E%3Ccircle%20cx%3D%22112%22%20cy%3D%22106%22%20r%3D%223%22%20fill%3D%22%23f5c76b%22%2F%3E%3Ccircle%20cx%3D%22158%22%20cy%3D%22104%22%20r%3D%2215%22%20fill%3D%22%23fde68a%22%20stroke%3D%22%23f5c76b%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%22157%22%20y%3D%2291%22%20width%3D%222%22%20height%3D%2226%22%20fill%3D%22%23f5c76b%22%20transform%3D%22rotate(0%20158%20104)%22%2F%3E%3Crect%20x%3D%22157%22%20y%3D%2291%22%20width%3D%222%22%20height%3D%2226%22%20fill%3D%22%23f5c76b%22%20transform%3D%22rotate(60%20158%20104)%22%2F%3E%3Crect%20x%3D%22157%22%20y%3D%2291%22%20width%3D%222%22%20height%3D%2226%22%20fill%3D%22%23f5c76b%22%20transform%3D%22rotate(120%20158%20104)%22%2F%3E%3Ccircle%20cx%3D%22158%22%20cy%3D%22104%22%20r%3D%223%22%20fill%3D%22%23f5c76b%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2270%22%20y%3D%2284%22%20width%3D%2230%22%20height%3D%223%22%20rx%3D%221.5%22%20fill%3D%22%23c4a484%22%2F%3E%0A%20%20%20%20%3Cellipse%20cx%3D%2245%22%20cy%3D%2284%22%20rx%3D%2226%22%20ry%3D%2214%22%20fill%3D%22%23f5d0b5%22%2F%3E%3Crect%20x%3D%2226%22%20y%3D%2290%22%20width%3D%226%22%20height%3D%2224%22%20rx%3D%223%22%20fill%3D%22%23f5d0b5%22%2F%3E%3Crect%20x%3D%2236%22%20y%3D%2290%22%20width%3D%226%22%20height%3D%2224%22%20rx%3D%223%22%20fill%3D%22%23f5d0b5%22%2F%3E%3Crect%20x%3D%2254%22%20y%3D%2290%22%20width%3D%226%22%20height%3D%2224%22%20rx%3D%223%22%20fill%3D%22%23f5d0b5%22%2F%3E%3Crect%20x%3D%2264%22%20y%3D%2290%22%20width%3D%226%22%20height%3D%2224%22%20rx%3D%223%22%20fill%3D%22%23f5d0b5%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M58%2078%20L70%2052%20Q80%2046%2084%2056%20L76%2080Z%22%20fill%3D%22%23f5d0b5%22%2F%3E%3Cellipse%20cx%3D%2279%22%20cy%3D%2258%22%20rx%3D%229%22%20ry%3D%227%22%20fill%3D%22%23f5d0b5%22%2F%3E%3Ccircle%20cx%3D%2280%22%20cy%3D%2255%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Cpath%20d%3D%22M81%2061%20q3%202%205%200%22%20stroke%3D%22%236b5b7b%22%20stroke-width%3D%221.4%22%20fill%3D%22none%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M62%2060%20Q60%2050%2070%2048%20Q64%2058%2068%2070Z%22%20fill%3D%22%23fbcfe8%22%2F%3E%3Cpath%20d%3D%22M18%2078%20Q8%2086%2014%20100%22%20stroke%3D%22%23fbcfe8%22%20stroke-width%3D%225%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M73%2048%20l3%20-7%20l3%207z%22%20fill%3D%22%23f5d0b5%22%2F%3E%3C%2Fsvg%3E\")","pizza":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Ccircle%20cx%3D%2288%22%20cy%3D%2278%22%20r%3D%2248%22%20fill%3D%22%23fed7aa%22%2F%3E%3Ccircle%20cx%3D%2288%22%20cy%3D%2278%22%20r%3D%2241%22%20fill%3D%22%23fde68a%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2287%22%20y%3D%2237%22%20width%3D%222%22%20height%3D%2282%22%20fill%3D%22%23fdba74%22%20transform%3D%22rotate(0%2088%2078)%22%2F%3E%3Crect%20x%3D%2287%22%20y%3D%2237%22%20width%3D%222%22%20height%3D%2282%22%20fill%3D%22%23fdba74%22%20transform%3D%22rotate(45%2088%2078)%22%2F%3E%3Crect%20x%3D%2287%22%20y%3D%2237%22%20width%3D%222%22%20height%3D%2282%22%20fill%3D%22%23fdba74%22%20transform%3D%22rotate(90%2088%2078)%22%2F%3E%3Crect%20x%3D%2287%22%20y%3D%2237%22%20width%3D%222%22%20height%3D%2282%22%20fill%3D%22%23fdba74%22%20transform%3D%22rotate(135%2088%2078)%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2272%22%20cy%3D%2260%22%20r%3D%225.5%22%20fill%3D%22%23fecaca%22%2F%3E%3Ccircle%20cx%3D%22104%22%20cy%3D%2262%22%20r%3D%225.5%22%20fill%3D%22%23fecaca%22%2F%3E%3Ccircle%20cx%3D%2270%22%20cy%3D%2296%22%20r%3D%225.5%22%20fill%3D%22%23fecaca%22%2F%3E%3Ccircle%20cx%3D%22106%22%20cy%3D%2294%22%20r%3D%225.5%22%20fill%3D%22%23fecaca%22%2F%3E%3Ccircle%20cx%3D%2288%22%20cy%3D%2250%22%20r%3D%225.5%22%20fill%3D%22%23fecaca%22%2F%3E%3Ccircle%20cx%3D%2283%22%20cy%3D%2278%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Ccircle%20cx%3D%2293%22%20cy%3D%2278%22%20r%3D%221.8%22%20fill%3D%22%236b5b7b%22%2F%3E%3Cpath%20d%3D%22M84%2082%20q4%204%208%200%22%20stroke%3D%22%236b5b7b%22%20stroke-width%3D%221.6%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M150%2070%20L190%2058%20A42%2042%200%200%201%20186%2096Z%22%20fill%3D%22%23fde68a%22%20stroke%3D%22%23fed7aa%22%20stroke-width%3D%224%22%2F%3E%3Ccircle%20cx%3D%22176%22%20cy%3D%2276%22%20r%3D%224.5%22%20fill%3D%22%23fecaca%22%2F%3E%0A%20%20%20%20%3Cg%20font-family%3D%22Comic%20Sans%20MS%2C%20Segoe%20UI%2C%20sans-serif%22%20font-weight%3D%22700%22%20text-anchor%3D%22middle%22%3E%3Ccircle%20cx%3D%22168%22%20cy%3D%2226%22%20r%3D%2217%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Ctext%20x%3D%22168%22%20y%3D%2231%22%20font-size%3D%2213%22%20fill%3D%22%237c6bb0%22%3E%E2%85%9B%3C%2Ftext%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2224%22%20cy%3D%2230%22%20r%3D%2215%22%20fill%3D%22%23bbf7d0%22%2F%3E%3Ctext%20x%3D%2224%22%20y%3D%2235%22%20font-size%3D%2212%22%20fill%3D%22%234d8a63%22%3E%C2%BD%3C%2Ftext%3E%3Ccircle%20cx%3D%2230%22%20cy%3D%22120%22%20r%3D%2214%22%20fill%3D%22%23fbcfe8%22%2F%3E%3Ctext%20x%3D%2230%22%20y%3D%22125%22%20font-size%3D%2211%22%20fill%3D%22%23a3577f%22%3E%C2%BE%3C%2Ftext%3E%3C%2Fg%3E%3C%2Fsvg%3E\")","math":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Cg%20font-family%3D%22Comic%20Sans%20MS%2C%20Segoe%20UI%2C%20sans-serif%22%20font-weight%3D%22700%22%20font-size%3D%2226%22%20text-anchor%3D%22middle%22%3E%0A%20%20%20%20%3Crect%20x%3D%2220%22%20y%3D%2278%22%20width%3D%2244%22%20height%3D%2244%22%20rx%3D%228%22%20fill%3D%22%23bfdbfe%22%2F%3E%3Ctext%20x%3D%2242%22%20y%3D%22109%22%20fill%3D%22%235a7fb5%22%3E1%3C%2Ftext%3E%3Crect%20x%3D%2268%22%20y%3D%2278%22%20width%3D%2244%22%20height%3D%2244%22%20rx%3D%228%22%20fill%3D%22%23fbcfe8%22%2F%3E%3Ctext%20x%3D%2290%22%20y%3D%22109%22%20fill%3D%22%23a3577f%22%3E2%3C%2Ftext%3E%0A%20%20%20%20%3Crect%20x%3D%2244%22%20y%3D%2230%22%20width%3D%2244%22%20height%3D%2244%22%20rx%3D%228%22%20fill%3D%22%23bbf7d0%22%2F%3E%3Ctext%20x%3D%2266%22%20y%3D%2261%22%20fill%3D%22%234d8a63%22%3E3%3C%2Ftext%3E%3C%2Fg%3E%0A%20%20%20%20%3Cpath%20d%3D%22M150%2040%20l30%2052%20h-60z%22%20fill%3D%22%23fde68a%22%2F%3E%3Ccircle%20cx%3D%22160%22%20cy%3D%22110%22%20r%3D%2216%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Cpath%20d%3D%22M128%2020%20l5%2010%2011%201%20-8%208%202%2011%20-10-5%20-10%205%202-11%20-8-8%2011-1z%22%20fill%3D%22%23fed7aa%22%2F%3E%3C%2Fsvg%3E\")","book":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Cpath%20d%3D%22M100%2050%20Q70%2036%2030%2042%20V118%20Q70%20112%20100%20126Z%22%20fill%3D%22%23ede9fe%22%20stroke%3D%22%23c4b5fd%22%20stroke-width%3D%223%22%2F%3E%3Cpath%20d%3D%22M100%2050%20Q130%2036%20170%2042%20V118%20Q130%20112%20100%20126Z%22%20fill%3D%22%23fdf2f8%22%20stroke%3D%22%23fbcfe8%22%20stroke-width%3D%223%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M42%2060%20Q66%2056%2090%2062%22%20stroke%3D%22%23d8ccf5%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M110%2062%20Q134%2056%20158%2060%22%20stroke%3D%22%23f7cfe2%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M42%2072%20Q66%2068%2090%2074%22%20stroke%3D%22%23d8ccf5%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M110%2074%20Q134%2068%20158%2072%22%20stroke%3D%22%23f7cfe2%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M42%2084%20Q66%2080%2090%2086%22%20stroke%3D%22%23d8ccf5%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M110%2086%20Q134%2080%20158%2084%22%20stroke%3D%22%23f7cfe2%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M42%2096%20Q66%2092%2090%2098%22%20stroke%3D%22%23d8ccf5%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M110%2098%20Q134%2092%20158%2096%22%20stroke%3D%22%23f7cfe2%22%20stroke-width%3D%223%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M60%2014%20l4%208%209%201%20-7%206%202%209%20-8-5%20-8%205%202-9%20-7-6%209-1z%22%20fill%3D%22%23fde68a%22%2F%3E%3Cpath%20d%3D%22M146%2010%20l3%206%207%201%20-5%205%201%207%20-6-4%20-6%204%201-7%20-5-5%207-1z%22%20fill%3D%22%23bfdbfe%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M102%2026%20c-6%20-8%20-16%200%200%2010%20c16%20-10%206%20-18%200%20-10z%22%20fill%3D%22%23fecaca%22%2F%3E%3C%2Fsvg%3E\")","pencil":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Crect%20x%3D%2270%22%20y%3D%2228%22%20width%3D%2296%22%20height%3D%22104%22%20rx%3D%228%22%20fill%3D%22%23fdf2f8%22%20stroke%3D%22%23fbcfe8%22%20stroke-width%3D%223%22%2F%3E%3Crect%20x%3D%2282%22%20y%3D%2250%22%20width%3D%2272%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23f7cfe2%22%2F%3E%3Crect%20x%3D%2282%22%20y%3D%2266%22%20width%3D%2272%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23f7cfe2%22%2F%3E%3Crect%20x%3D%2282%22%20y%3D%2282%22%20width%3D%2272%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23f7cfe2%22%2F%3E%3Crect%20x%3D%2282%22%20y%3D%2298%22%20width%3D%2272%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23f7cfe2%22%2F%3E%3Crect%20x%3D%2282%22%20y%3D%22114%22%20width%3D%2272%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23f7cfe2%22%2F%3E%0A%20%20%20%20%3Ccircle%20cx%3D%2270%22%20cy%3D%2240%22%20r%3D%223.5%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Ccircle%20cx%3D%2270%22%20cy%3D%2256%22%20r%3D%223.5%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Ccircle%20cx%3D%2270%22%20cy%3D%2272%22%20r%3D%223.5%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Ccircle%20cx%3D%2270%22%20cy%3D%2288%22%20r%3D%223.5%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Ccircle%20cx%3D%2270%22%20cy%3D%22104%22%20r%3D%223.5%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Ccircle%20cx%3D%2270%22%20cy%3D%22120%22%20r%3D%223.5%22%20fill%3D%22%23ddd6fe%22%2F%3E%3Cpath%20d%3D%22M126%2038%20c-5%20-7%20-14%200%200%209%20c14%20-9%205%20-16%200%20-9z%22%20fill%3D%22%23fecaca%22%2F%3E%0A%20%20%20%20%3Cg%20transform%3D%22rotate(-38%2060%2090)%22%3E%3Crect%20x%3D%2220%22%20y%3D%2280%22%20width%3D%2280%22%20height%3D%2220%22%20rx%3D%224%22%20fill%3D%22%23fde68a%22%2F%3E%3Crect%20x%3D%2220%22%20y%3D%2280%22%20width%3D%2280%22%20height%3D%226%22%20fill%3D%22%23fcd34d%22%20opacity%3D%22.5%22%2F%3E%3Crect%20x%3D%228%22%20y%3D%2280%22%20width%3D%2214%22%20height%3D%2220%22%20rx%3D%225%22%20fill%3D%22%23fbcfe8%22%2F%3E%3Crect%20x%3D%2220%22%20y%3D%2280%22%20width%3D%226%22%20height%3D%2220%22%20fill%3D%22%23cbd5e1%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M100%2080%20L122%2090%20L100%20100Z%22%20fill%3D%22%23fed7aa%22%2F%3E%3Cpath%20d%3D%22M114%2086.5%20L122%2090%20L114%2093.5Z%22%20fill%3D%22%236b5b7b%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E\")","capitol":"url(\"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20200%20140%22%3E%3Cpath%20d%3D%22M0%20124%20Q100%20112%20200%20124%20V140%20H0Z%22%20fill%3D%22%23dcfce7%22%2F%3E%3Crect%20x%3D%2240%22%20y%3D%2262%22%20width%3D%22120%22%20height%3D%2258%22%20rx%3D%224%22%20fill%3D%22%23e0f2fe%22%2F%3E%3Cpath%20d%3D%22M32%2064%20L100%2030%20L168%2064Z%22%20fill%3D%22%23c4b5fd%22%2F%3E%0A%20%20%20%20%3Crect%20x%3D%2252%22%20y%3D%2270%22%20width%3D%2210%22%20height%3D%2246%22%20rx%3D%223%22%20fill%3D%22%23fff%22%2F%3E%3Crect%20x%3D%2272%22%20y%3D%2270%22%20width%3D%2210%22%20height%3D%2246%22%20rx%3D%223%22%20fill%3D%22%23fff%22%2F%3E%3Crect%20x%3D%2292%22%20y%3D%2270%22%20width%3D%2210%22%20height%3D%2246%22%20rx%3D%223%22%20fill%3D%22%23fff%22%2F%3E%3Crect%20x%3D%22112%22%20y%3D%2270%22%20width%3D%2210%22%20height%3D%2246%22%20rx%3D%223%22%20fill%3D%22%23fff%22%2F%3E%3Crect%20x%3D%22132%22%20y%3D%2270%22%20width%3D%2210%22%20height%3D%2246%22%20rx%3D%223%22%20fill%3D%22%23fff%22%2F%3E%3Crect%20x%3D%2234%22%20y%3D%22116%22%20width%3D%22132%22%20height%3D%228%22%20rx%3D%223%22%20fill%3D%22%23bfdbfe%22%2F%3E%0A%20%20%20%20%3Cpath%20d%3D%22M168%2022%20v30%20M168%2024%20h22%20l-6%207%206%207%20h-22%22%20stroke%3D%22%23c4a484%22%20stroke-width%3D%222.5%22%20fill%3D%22%23fecaca%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E\")"};
  const wmSubject={reading:'book',writing:'pencil',va:'capitol',math:'math'};
  function syncWatermarks(subs){
    for(const card of subs.children){
      const key=card.querySelector('[data-mm-go]')?.getAttribute('data-mm-go');
      if(!wmSubject[key])continue;
      const t=[card.querySelector('.ex-tkt textarea')?.value||'',card.textContent].join(' ');
      const pic=/stanley|camp green lake|\bholes\b|\bzero\b/i.test(t)?'camp':
        /westward|carriage|wagon|stagecoach|washington|madison|constitution|declaration of rights|statute|new american nation/i.test(t)?'carriage':
        /fraction|pizza|numerator|denominator/i.test(t)?'pizza':wmSubject[key];
      if(card.dataset.tdLessonWm===pic)continue;
      card.dataset.tdLessonWm=pic;
      card.style.setProperty('--td-lesson-wm',lessonWatermarks[pic]);
    }
  }

  let signalStart=null, frame=0;
  function phase(ms,start){return Math.floor(Math.max(0,ms-start)/4000)%4;}
  function jan5Schedule(t){
    if(t.k!=='2027-01-05')return;
    const revise=(el,regex,value)=>{
      const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      for(let n=walk.nextNode();n;n=walk.nextNode()){
        if(n.parentElement?.closest('select,button'))continue;
        if(regex.test(n.nodeValue)){n.nodeValue=n.nodeValue.replace(regex,value);return;}
      }
    };
    const teacher=document.getElementById('schedule');
    if(teacher)revise(teacher,/Math Planning \(no specials today, so check if it[’']s still on\)/,'Math Planning (teacher) · Town Hall Assembly (students)');
    const slots=[...document.querySelectorAll('#kidView #mmView .mm-sched [data-td-start="785"]')];
    for(const time of document.querySelectorAll('#kidView .kv-sched .kv-time')){
      if(time.textContent.trim()==='1:05'&&time.parentElement.querySelector('.kv-what'))slots.push(time.parentElement);
    }
    for(const slot of slots){
      revise(slot,/(?:E\s*-\s*Day\s*·\s*🎨\s*Specials|No Related Arts today|No specials today|🎨\s*Specials(?: \(Related Arts\))?|Specials \(Related Arts\)|Related Arts|Specials)/i,'📣 Town Hall Assembly');
    }
  }
  const vocabSource={reading:'📖',writing:'✍',math:'🧮',va:'🏛'};
  let vocabSet=null,vocabID=0,vocabCache={};
  function wordsFromTicker(kid){
    const set=kid.querySelector('#kvTicker .vt-set');
    if(vocabSet===set)return;
    vocabSet=set;vocabID++;
    vocabCache=Object.fromEntries(Object.keys(vocabSource).map(k=>[k,[]]));
    for(const item of set?.querySelectorAll('.vt-item')||[]){
      const icon=item.querySelector('.vt-ico')?.textContent.replace(/\uFE0F/g,'').trim();
      const k=Object.keys(vocabSource).find(x=>vocabSource[x]===icon), word=item.querySelector('b')?.textContent.trim(), def=item.querySelector('i')?.textContent.trim();
      if(k&&word&&def&&!vocabCache[k].some(x=>x[0].toLowerCase()===word.toLowerCase()))vocabCache[k].push([word,def]);
    }
  }
  function exitVocabulary(kid,subs,want,t){
    wordsFromTicker(kid);
    const story=typeof window.tdExitBenchmarkWords==='function'?window.tdExitBenchmarkWords(t.k):null;
    function el(tag,txt,cl){const n=document.createElement(tag);if(txt)n.textContent=txt;if(cl)n.className=cl;return n;}
    const now=Date.now();
    for(const card of subs.children){
      const k=card.querySelector('[data-mm-go]')?.getAttribute('data-mm-go');
      if(!vocabSource[k])continue;
      const host=card.querySelector('.ex-tkt')||card, on=want===k;
      const bench=(k==='reading'||k==='writing')&&story?story.words:[], names=new Set(bench.map(x=>x[1].toLowerCase()));
      const units=(vocabCache[k]||[]).filter(x=>!names.has(x[0].toLowerCase())).map(([word,def])=>({word,def,kind:'unit'}));
      const words=units.concat(bench.map(([title,word,def])=>({word,def,kind:'bench',title})));
      let panel=card.querySelector('.td-ex-vocab');
      if(!panel){
        panel=el('details',null,'td-ex-vocab');panel.dataset.subject=k;
        const summary=el('summary','Vocabulary','td-ex-vocab-toggle');summary.append(el('small',null,'td-ex-vocab-count'));
        const area=el('div',null,'kv-vocab td-ex-vocab-words');panel.append(summary,area);host.append(panel);
        panel.addEventListener('toggle',()=>{if(!panel.closest('.td-ex-compact')&&typeof exFit==='function')try{exFit();}catch(_){}});
        area.addEventListener('click',ev=>{
          const row=ev.target.closest?.('[data-vocab-pos]');
          if(!row||!area.contains(row))return;
          const st=panel._tdWords,next=Number(row.dataset.vocabPos);
          if(st&&Number.isInteger(next)&&st.words[next]){
            st.pick=next;st.nextAt=Date.now()+10500;paintVocabSpotlight(panel,st);
          }
        });
      }
      const version=[k,t.k,vocabID,story?.week||0,words.length].join('|');
      let st=panel._tdWords;
      if(!st||st.version!==version){
        st={version,words,pick:0,nextAt:now+7200,last:-1};
        panel._tdWords=st;
        const area=panel.querySelector('.td-ex-vocab-words');
        area.replaceChildren();
        if(words.length){
          const hero=el('ul',null,'kv-vlist td-ex-vocab-hero'),rail=el('div',null,'td-ex-vocab-rail');
          rail.setAttribute('role','group');rail.setAttribute('aria-label','Choose a vocabulary word');area.append(hero,rail);
          for(const [kind,title] of [['unit','Unit Words'],['bench','Benchmark Story Words']]){
            const list=el('ul',null,'kv-vlist td-ex-vocab-index');
            list.dataset.kind=kind;
            words.forEach((w,i)=>{
              if(w.kind!==kind)return;
              const row=el('li');row.dataset.vocabPos=String(i);row.dataset.wordKind=w.kind;
              const bold=el('b'),pick=el('button',w.word,'td-ex-vocab-pick');pick.type='button';
              bold.append(pick);row.append(bold);list.append(row);
            });
            if(list.children.length){rail.append(el('h4',title,'td-ex-vocab-section-label'),list);}
          }
          paintVocabSpotlight(panel,st);
        }else area.append(el('p','No vocabulary is listed for this subject on the board yet.'));
        panel.querySelector('.td-ex-vocab-count').textContent=words.length?words.length+' words':'';
      }
      if(panel.dataset.tdScheduled!==String(on)){
        panel.dataset.tdScheduled=String(on);panel.open=on;
        if(on){st.pick=0;st.nextAt=now+7200;paintVocabSpotlight(panel,st);}
      }
      if(panel.open&&typeof window.tdExitSpotlightImage==='function'){
        const picture=panel.querySelector('.td-ex-vocab-picture');if(picture)window.tdExitSpotlightImage(st.words[st.pick]?.word,picture);
      }
      if(on&&panel.open&&st.words.length>1&&now>=st.nextAt){
        if(panel.matches(':hover')||panel.contains(document.activeElement)||panel.querySelector('.td-vv-pinned')||document.querySelector('#td-ex-vocab-photo[open]'))st.nextAt=now+900;
        else{st.pick=(st.pick+1)%st.words.length;st.nextAt=now+7200;paintVocabSpotlight(panel,st);}
      }
    }
  }
  function paintVocabSpotlight(panel,st){
    const el=(tag,txt,cl)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cl)n.className=cl;return n;};
    if(st.last===st.pick)return;
    const w=st.words[st.pick],hero=panel.querySelector('.td-ex-vocab-hero');if(!w||!hero)return;
    st.last=st.pick;
    const li=el('li',null,'td-ex-vocab-feature td-motion-new'),b=el('b',w.word);
    const tag=el('small',w.kind==='bench'?'Benchmark Story Word'+(w.title?' · '+w.title:''):'Word spotlight','td-ex-vocab-kicker');
    const pic=el('button',null,'td-ex-vocab-picture');pic.type='button';pic.disabled=true;
    pic.setAttribute('aria-label','Enlarge picture for '+w.word);pic.setAttribute('aria-haspopup','dialog');
    const zoom=el('span','⤢ Enlarge','td-ex-vocab-enlarge');zoom.setAttribute('aria-hidden','true');
    pic.append(el('span','No approved picture yet','td-ex-vocab-no-picture'),zoom);
    pic.addEventListener('click',()=>{
      const img=pic.querySelector('img');
      if(!pic.hasAttribute('data-picture-ready')||!img?.complete||!img.naturalWidth)return;
      openVocabPhoto(pic,img,w);
    });
    li.dataset.wordKind=w.kind;
    li.append(tag,pic,b,el('span',w.def,'td-ex-vocab-definition'));hero.replaceChildren(li);
    if(typeof window.tdExitSpotlightImage==='function')window.tdExitSpotlightImage(w.word,pic);
    for(const x of panel.querySelectorAll('.td-ex-vocab-index > li')){
      const on=Number(x.dataset.vocabPos)===st.pick;x.toggleAttribute('data-current',on);x.querySelector('button')?.setAttribute('aria-pressed',String(on));
    }
  }
  // The subject views and Exit Ticket share the same spotlight and zoom behavior.
  window.tdPaintWordSpotlight=paintVocabSpotlight;
  window.tdOpenWordSpotlight=(trigger,img,w)=>openVocabPhoto(trigger,img,w,true);
  function openVocabPhoto(trigger,img,w,wholeWord=false){
    let d=document.getElementById('td-ex-vocab-photo');
    if(!d){
      d=document.createElement('dialog');d.id='td-ex-vocab-photo';d.setAttribute('aria-labelledby','td-ex-vocab-photo-title');
      d.addEventListener('click',ev=>{if(ev.target===d)d.close();});
      d.addEventListener('close',()=>{const back=d._tdReturn;d._tdReturn=null;d.replaceChildren();if(back?.isConnected&&!back.disabled)back.focus({preventScroll:true});});
      document.body.append(d);
    }
    const card=document.createElement('div');card.className='td-ex-photo-card';
    const header=document.createElement('div');header.className='td-ex-photo-head';
    const h=document.createElement('h2');h.id='td-ex-vocab-photo-title';h.textContent=w.word;
    const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>d.close();
    const shown=img&&(wholeWord?img:img.cloneNode(false));
    const text=document.createElement('p');text.textContent=w.def;
    d.classList.toggle('td-ex-photo-whole-word',wholeWord);
    header.append(h,close);card.append(header);
    if(shown){
      shown.className='td-ex-photo-image';shown.loading='eager';
      if(wholeWord){
        const syncImage=()=>{shown.hidden=!(shown.complete&&shown.naturalWidth);};
        shown.addEventListener('load',syncImage,{once:true});shown.addEventListener('error',syncImage,{once:true});
        syncImage();
      }
      card.append(shown);
    }
    card.append(text);d.replaceChildren(card);d._tdReturn=trigger;
    if(!d.open)d.showModal();close.focus();return d;
  }
  function timeText(min){
    const h=Math.floor(min/60),m=min%60;
    return (h%12||12)+':'+String(m).padStart(2,'0')+(h>=12?' PM':' AM');
  }
  function exitTimeControl(subs,t){
    const bar=subs.closest('.mm-ex')?.querySelector('.mm-banner');if(!bar)return;
    let control=bar.querySelector('.td-ex-time-control');
    if(!control){
      const el=(tag,txt,cl)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cl)n.className=cl;return n;};
      control=el('details',null,'td-ex-time-control');const caption=el('summary','Preview time','td-ex-time-button');
      const form=el('form',null,'td-ex-time-form'),label=el('label','Preview a class time (Eastern)'),input=el('input');
      input.type='time';input.required=true;input.step='60';label.append(input);
      const row=el('div',null,'td-ex-time-actions'),submit=el('button','Preview'),now=el('button','Live time');
      submit.type='submit';now.type='button';row.append(submit,now);
      form.append(label,row,el('small','Changes the board preview only. It does not start timers or change the schedule.'));
      control.append(caption,form);
      const apply=value=>{
        const url=new URL(location.href);if(value)url.searchParams.set('tdtime',value);else url.searchParams.delete('tdtime');
        history.replaceState(history.state,'',url.href);control.open=false;tick();
      };
      form.onsubmit=e=>{e.preventDefault();if(/^\d{2}:\d{2}$/.test(input.value))apply(input.value);};
      now.onclick=()=>apply('');
      control.addEventListener('toggle',()=>{if(control.open){
        const current=fakeMin()??read().min;
        input.value=String(Math.floor(current/60)).padStart(2,'0')+':'+String(current%60).padStart(2,'0');input.focus();
      }});
      const back=bar.querySelector('.mm-back');if(back)back.before(control);else bar.append(control);
    }
    const selected=fakeMin(),cap=control.querySelector('summary');
    const text=selected===null?'Preview time':'Preview · '+timeText(selected);
    if(cap.textContent!==text)cap.textContent=text;
    control.dataset.preview=String(selected!==null);
  }
  const compactResources=new WeakMap();
  function syncCompactResources(subs,want){
    for(const card of subs.querySelectorAll(':scope > .ex-subj')){
      const key=card.querySelector('[data-mm-go]')?.dataset.mmGo;
      if(!key)continue;
      const compact=!want||key!==want;
      let pack=compactResources.get(card);
      card.classList.toggle('td-ex-compact',compact);
      if(!compact){
        if(pack){
          for(const [node,slot] of pack.moved){if(node.isConnected&&slot.isConnected)slot.replaceWith(node);else slot.remove();}
          pack.wrap.remove();compactResources.delete(card);
        }
        continue;
      }
      if(!pack){
        const wrap=document.createElement('details');wrap.className='td-ex-more';
        const label=document.createElement('summary');label.textContent='More for this subject';
        const body=document.createElement('div');body.className='td-ex-more-content';
        wrap.append(label,body);card.append(wrap);pack={wrap,body,moved:new Map()};
        compactResources.set(card,pack);
      }
      const nodes=card.querySelectorAll(':scope > .ex-tkt > .td-ex-poster, :scope > .ex-tkt > .td-ex-vocab, :scope > .ex-turn, :scope > .ex-ixlrow, :scope > .kv-timer, :scope > .ex-charts');
      for(const node of nodes){
        if(pack.moved.has(node))continue;
        const slot=document.createComment('subject resource');node.before(slot);pack.body.append(node);pack.moved.set(node,slot);
      }
    }
  }
  function tick(){
    const root=document.querySelector('#kidView:not([hidden])');
    if(document.hidden){signalStart=null;jarMotion.sync(null);return;}
    const t=read();
    jan5Schedule(t);
    if(!root){signalStart=null;jarMotion.sync(null);return;}
    syncMorning(root,t);
    if(!tdLiteBoard)jarMotion.sync(root);
    for(const clock of root.querySelectorAll('[data-td-class-clock]')){
      const vt=clock.closest('.mm-ex')?fakeMin():null;
      const val=vt===null?t.time:'Preview · '+timeText(vt)+' ET';
      if(clock.textContent!==val){clock.textContent=val;if(vt===null)clock.dateTime=t.iso;else clock.removeAttribute('datetime');}
    }
    const light=root.querySelector('#mmView:not([hidden]) .ex-tl');
    if(light){
      const n=Date.now();
      if(signalStart===null||signalStart>n)signalStart=n;
      const phaseNow=phase(n,signalStart);
      for(let i=0;i<light.children.length;i++)light.children[i].classList.toggle('td-lamp-on',i===phaseNow);
    }else signalStart=null;
    const mm=root.querySelector('#mmView:not([hidden]) .mm-sched');
    if(mm)for(const row of mm.querySelectorAll('[data-td-start]')){
      const active=t.live&&t.min>=+row.dataset.tdStart&&t.min<+row.dataset.tdEnd;
      row.classList.toggle('now',active);row.classList.toggle('done',t.live&&t.min>=+row.dataset.tdEnd);
      const badge=row.querySelector('.mm-now');
      if(active&&!badge){const b=document.createElement('span');b.className='mm-now';b.textContent='NOW!';row.append(b);}
      else if(!active&&badge)badge.remove();
    }
    const subs=root.querySelector('#mmView:not([hidden]) .ex-subs');
    if(subs){
      const want=focusSubj(t);
      lessonPoster.sync(subs,t,want);
      exitVocabulary(root,subs,want,t);
      exitTimeControl(subs,t);
      syncWatermarks(subs);
      syncCompactResources(subs,want);
      if(subs.dataset.tdFocus!==want){
        subs.dataset.tdFocus=want;subs.classList.toggle('td-focus',!!want);
        for(const sec of subs.children){
          const go=sec.querySelector('[data-mm-go]');
          sec.classList.toggle('td-focus-big',!!want&&!!go&&go.dataset.mmGo===want);
        }
        if(typeof exFit==='function')try{exFit();}catch(_){}
      }
    }
  }
  // 12-17 her ask: during a subject's class time (SCHEDULE) its Exit Ticket card is big and the other three stack small
  // beside it; any other time = 4 equal boxes. ?tdtime=9:40 pretends it's that time (for this layout only).
  function fakeMin(){
    const v=new URLSearchParams(location.search).get('tdtime');if(!v)return null;
    const m=/^(\d{1,2}):?(\d{2})\s*(am|pm)?$/i.exec(v.trim());if(!m)return null;
    let h=+m[1];const ap=(m[3]||'').toLowerCase();
    const tickMin=+m[2];if(tickMin>59||h>23||ap&&(h<1||h>12))return null;
    if(ap==='pm'&&h<12)h+=12;if(ap==='am'&&h===12)h=0;if(!ap&&m[1].length===1&&h>=1&&h<=6)h+=12;
    return h*60+tickMin;
  }
  function focusSubj(t){
    if(typeof SCHEDULE==='undefined')return '';
    if(typeof CAL!=='undefined'&&CAL[t.k]?.kind==='closed')return '';
    const fake=fakeMin();let min=t.min;
    if(fake!==null)min=fake;else if(!t.live||t.dow===0||t.dow===6)return '';
    const mins=x=>{const n=String(x||'').split(':').map(Number);return n[0]*60+n[1];};
    const row=SCHEDULE.find(s=>s.end&&min>=mins(s.start)&&min<mins(s.end));
    if(!row)return '';
    return row.reading?'reading':row.writing?'writing':row.math?'math':/VA Studies/i.test(row.name||'')?'va':'';
  }
  function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;tick();});}
  async function calibrate(force=false){
    if(pending||document.hidden||location.protocol!=='https:'||(!force&&Math.abs(Date.now()-checked)<120000))return;
    pending=true;const start=Date.now();checked=start;
    try{
      const u=new URL('manifest.json',location.href);
      u.searchParams.set('clock',String(start)+'-'+Math.random().toString(36).slice(2,9));
      const r=await fetch(u.href,{method:'HEAD',cache:'no-store',credentials:'omit'});
      const end=Date.now(), header=Date.parse(r.headers.get('Date')||''), age=Number(r.headers.get('Age')||0);
      if(r.ok&&Number.isFinite(header)&&header>=Date.UTC(2025,0,1)&&age===0&&end>=start&&end-start<=4000){
        offset=header+500-(start+end)/2;queue();
      }
    }catch(_){}finally{pending=false;}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const kv=document.getElementById('kidView');
    if(kv&&!tdLiteBoard)new MutationObserver(queue).observe(kv,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    queue();calibrate();
  },{once:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){queue();calibrate();}});
  window.addEventListener('pageshow',()=>{queue();calibrate();});
  window.addEventListener('online',()=>calibrate(true));
  setInterval(tick,tdLiteBoard?1000:250);setInterval(calibrate,300000);
  return {read,phase,beforeMorningWork,morningWorkDate};
}
function tdClassroomCss(){
  return `
#kidView .ex-tkt .td-ex-poster{min-width:0;margin:.28em 0 0;color:#402850;text-align:left}
#kidView .td-ex-poster-tab{display:flex;align-items:center;justify-content:space-between;gap:.28em;flex-wrap:wrap;list-style:none;padding:.24em .6em;border-radius:.72em;background:linear-gradient(#e6d4fa,#cdb2e4 54%,#dfcdea);border:1px solid #b893cf;color:#3c2452;font-weight:850;font-size:.8em;line-height:1.15;cursor:pointer}
#kidView .td-ex-poster-tab::-webkit-details-marker{display:none}
#kidView .td-ex-poster-tab:focus-visible{outline:2px solid #713fa3;outline-offset:2px}
#kidView .td-ex-poster-label{font-size:.8em;font-weight:730}
#kidView .td-ex-poster-roll{transform-origin:top;min-width:0}
#kidView .td-ex-poster-paper{max-height:min(19vh,10em);overflow:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,7.3em),1fr));gap:.32em;background:#fff5dd;border:1px solid #d3b99c;border-bottom:3px solid #bd9dce;border-radius:0 0 .42em .42em;padding:.32em;margin:0 .12em;box-sizing:border-box;font-size:.87em}
#kidView .td-ex-poster-bubble{min-width:0;background:#eee0fa;border:1px solid #cdb5e3;border-radius:.72em .53em .72em .48em;padding:.26em .37em;line-height:1.2;overflow-wrap:anywhere;color:#362450}
#kidView .td-ex-poster-bubble:nth-child(2){background:#ffe6dc;border-color:#e1b5a6}
#kidView .td-ex-poster-bubble:nth-child(3){background:#e1f5e9;border-color:#a9cbb7}
#kidView .td-ex-poster-bubble b,#kidView .td-ex-poster-bubble span{display:block}


#mmView .td-mm-overnight-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:.75em;min-height:0;padding:.4em .9em .65em}
#mmView .td-mm-overnight-grid aside{display:grid;grid-template-rows:repeat(2,minmax(0,1fr));gap:.65em;min-height:0}
#mmView .td-mm-morning [data-td-morning-day][hidden]{display:none!important}
#kidView .td-wx-stale{font-size:.78em}
html.mm-tall #mmView .mm-wx .kv-wx-word{display:block;font-size:.86em}
#mmView .td-mm-meeting .mm-board.td-mm-before {background:#fff9e8;color:#172c4d;border-color:#d2a547;padding:.55em .75em}
#mmView .td-mm-meeting .mm-board:not(.td-mm-before) .td-mm-morning,
#mmView .td-mm-meeting .td-mm-before > :not(.td-mm-morning){display:none!important}
#mmView .td-mm-morning{height:100%;min-height:0;min-width:0;display:flex;flex-direction:column;justify-content:safe center;gap:.18em;background:linear-gradient(#f8f0d6,#fff 54%);border:1px solid #deca91;border-radius:.6em;padding:.48em .62em;box-sizing:border-box;color:#172c4d;text-align:left;font-size:clamp(13px,calc(var(--mmH,850px) * .022),28px)}
#mmView .td-mm-morning h2{color:#1b3050;text-transform:none;text-align:left;text-shadow:none;letter-spacing:normal;margin:0;font-size:1.12em}
#mmView .td-mm-morning .kv-special{color:#182d4d;font-size:1.52em;line-height:1.08;margin:0;text-align:center}
#mmView .td-mm-morning .kv-morn{font-size:1em;line-height:1.23;margin:.08em 0 0}
#mmView .td-mm-morning .kv-morn ol{margin:.09em 0 0}
#mmView .td-mm-morning .kv-morn li{padding:0;font-size:1em}
#mmView .td-mm-morning .kv-morn > li{margin:0 0 .3em}
#mmView .td-mm-morning .kv-morn ol li+li{margin-top:.14em}
#mmView .td-mm-morning .kv-mshow{font-size:.94em;margin:0;line-height:1.16;vertical-align:baseline}

#mmView .td-mm-meeting .td-mm-lunch {border:1px solid #edbe9e;border-radius:.88em;background:linear-gradient(#f8eee5,#fafbfc 49%,#fff);box-shadow:none;gap:.28em;padding:.55em .65em;color:#192d4f;min-height:0;min-width:0}
#mmView .td-mm-lunch h2{margin:0;color:#182f53;font-size:1.04em;font-weight:850;line-height:1.16;letter-spacing:normal;text-transform:none;white-space:normal}
#mmView .td-mm-lunch .mm-tb{min-height:0;display:flex;flex-direction:column;justify-content:flex-start;gap:.14em}
#mmView .td-mm-lunch .lunch-holiday{color:#a85400;border:1px solid #f59e0b;background:#fff5d2;border-radius:2em;padding:.12em .55em;white-space:normal;line-height:1.15}
#mmView .td-mm-lunch .kv-lunch{flex:1;min-height:0;margin:0;color:#7c2d12;font-size:1.08em;gap:0 .55em;grid-auto-rows:minmax(min-content,1fr)}

/* Our Day uses the lunch menu's ruled, evenly spaced rows. */
#kidView .kv-sched :has(> .kv-time):has(> .kv-what){display:grid;grid-template-columns:minmax(3.9ch,max-content) minmax(0,1fr);column-gap:.54em;align-items:center;padding:.35em .08em;min-height:2.15em;border-bottom:1px solid #b9cee482;box-sizing:border-box}
#kidView .kv-sched :has(> .kv-time):has(> .kv-what):last-child{border-bottom:0}
#kidView .kv-sched .kv-time{align-self:start;padding-top:.04em;white-space:nowrap;font-variant-numeric:tabular-nums}
#kidView .kv-sched .kv-what{min-width:0;line-height:1.23;word-break:normal;overflow-wrap:break-word}
#kidView .kv-sched .td-schedule-food{display:grid;margin:.19em 0 .1em;grid-auto-rows:minmax(min-content,1fr);font-size:.92em;color:#3c5571}
#kidView .kv-sched .td-schedule-food>[role=listitem]{display:block;padding:.22em .05em;border-top:1px solid #c7d8e8a1;line-height:1.13}
#mmView .td-mm-feed-lunch .kv-lunch{display:grid;list-style:none;padding:0;align-content:start;font-size:clamp(.72rem,.92em,1.2rem);font-weight:700}
#mmView .td-mm-feed-lunch .kv-lunch>li:last-child{border-bottom:0}
#mmView .td-mm-lunch-empty{margin:.22em 0;color:#604631;font-size:.9em}
#mmView .td-mm-lunch .kv-lunch li{display:flex;align-items:center;padding:.15em 0;border:0;border-bottom:1px solid #d6dfed;line-height:1.1;overflow-wrap:break-word}
#mmView .td-mm-jar .mm-tb{display:flex;flex:1;min-height:0}
#mmView .td-mm-jar-open{font:inherit;border:0;background:transparent;color:#352567;cursor:pointer;padding:0;width:100%;height:100%;min-height:0;display:grid;grid-template-rows:minmax(0,1fr) auto;justify-items:center;align-items:center}
#mmView .td-mm-jar-open svg.kv-jarsvg{height:100%;width:100%;min-height:0;max-width:8em;max-height:10em;margin:0;pointer-events:none}
#mmView .td-mm-jar-open b{line-height:1}
html.mm-tall #mmView .td-mm-meeting .mm-grid{grid-template-rows:minmax(0,2.15fr) auto repeat(4,minmax(0,1fr))}
html.mm-tall #mmView .td-mm-meeting:has(.td-mm-before) .mm-grid{grid-template-rows:minmax(0,2.85fr) auto repeat(4,minmax(0,1fr))}

#kidView .td-school-clock{display:inline-block;background:#18243d;color:#fff;text-shadow:none;border:1px solid #9fafca;border-radius:.45em;padding:.12em .4em;margin-inline-start:.45em;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
#mmView .mm-date{white-space:normal}
#kidView .ex-tl .ex-lamp,#kidView .ex-tl .ex-lw,#kidView .ex-tl .ex-arr,#kidView .ex-tl .ex-words{animation:none!important}
#kidView .ex-tl .ex-lamp{background:#30374b;box-shadow:inset 0 0 0 .14em #000,0 0 0 .14em #77839b}
#kidView .ex-tl .ex-lw{color:#eef3ff}
#kidView .ex-tl .ex-arr{fill:#819d8d}
#kidView .ex-tl .td-lamp-on .ex-lamp{box-shadow:inset 0 0 0 .1em #000,0 0 0 .16em #fff,0 0 .7em .2em #fff}
#kidView .ex-tl .td-lamp-on:nth-child(1) .ex-lamp{background:#b82032}
#kidView .ex-tl .td-lamp-on:nth-child(2) .ex-lamp{background:#ffcb43}
#kidView .ex-tl .td-lamp-on:nth-child(3) .ex-lamp{background:#41ee81}
#kidView .ex-tl .td-lamp-on .ex-lamp.ex-arrow{background:#123a25}
#kidView .ex-tl .td-lamp-on .ex-arr{fill:#65ffa0}
#kidView .ex-tl .td-lamp-on:nth-child(2) .ex-lw,#kidView .ex-tl .td-lamp-on:nth-child(3) .ex-lw{color:#141b2b}
#kidView .ex-tl .td-lamp-on .ex-words{color:#fff}
#kidView .ex-tl .td-lamp-on .ex-words b{text-decoration:underline}
#kidView .ex-tl .td-lamp-on .ex-lamp.ex-arrow{animation:tdArrowBlink 1s steps(1,end) infinite!important}
#kidView .ex-tl .td-lamp-on .ex-lamp.ex-arrow .ex-arr{animation:tdArrowGlyph 1s steps(1,end) infinite!important}
@keyframes tdArrowBlink{0%{background:#123a25;box-shadow:inset 0 0 0 .1em #000,0 0 0 .16em #fff,0 0 .9em .3em #65ffa0}50%{background:#30374b;box-shadow:inset 0 0 0 .14em #000,0 0 0 .14em #77839b}}
@keyframes tdArrowGlyph{0%{fill:#65ffa0}50%{fill:#41524a}}
html.tab-hidden #kidView .ex-tl .ex-lamp.ex-arrow,html.tab-hidden #kidView .ex-tl .ex-arr{animation-play-state:paused!important}

#kidView .td-ex-vocab{width:100%;min-width:0;margin:.3em 0 0}
#kidView .td-ex-vocab-toggle{display:flex;justify-content:space-between;align-items:center;gap:.45em;cursor:pointer;color:#2c3061;background:#eeedfc;border:1px solid #c7bceb;padding:.28em .52em;border-radius:.46em;list-style:none;font-weight:830}
#kidView .td-ex-vocab-toggle::-webkit-details-marker,#kidView .td-ex-time-button::-webkit-details-marker{display:none}
#kidView .td-ex-vocab-toggle small{font-size:.76em;color:#594c81;white-space:nowrap}
#kidView .td-ex-vocab[open]>.td-ex-vocab-toggle{background:#e3dbf7;border-color:#a58bd1}
#kidView .td-ex-vocab-words{padding:.38em .22em .15em;min-width:0;max-height:min(26vh,15rem);overflow:auto;overscroll-behavior:contain}
#kidView .td-ex-vocab-words .kv-vlist{grid-template-columns:repeat(auto-fit,minmax(min(100%,7.1em),1fr));gap:.3em}
#kidView .td-ex-vocab-words .kv-vlist>li{padding:.27em .36em}
#kidView .td-ex-vocab-words p{margin:.35em .15em}

#kidView .td-ex-vocab[data-subject=reading]{--td-word-accent:#3c79bc;--td-word-bg:#edf5ff}
#kidView .td-ex-vocab[data-subject=writing]{--td-word-accent:#ad5f8d;--td-word-bg:#fbeaf5}
#kidView .td-ex-vocab[data-subject=va]{--td-word-accent:#ad7343;--td-word-bg:#fff2e2}
#kidView .td-ex-vocab[data-subject=math]{--td-word-accent:#388568;--td-word-bg:#ebf8ef}
#kidView .td-ex-vocab-words{max-height:none;overflow:visible;padding:.3em .08em .12em}
#kidView .td-ex-vocab .kv-vlist{margin:0;padding:0;list-style:none}
#kidView .td-ex-vocab .td-ex-vocab-hero{display:block}
#kidView .td-ex-vocab .td-ex-vocab-feature{display:flex;flex-direction:column;justify-content:center;min-height:4.8em;padding:.35em .6em;border:1px solid #aac3e0;border-left:.29em solid var(--td-word-accent);background:var(--td-word-bg);border-radius:.58em;color:#223754;font-size:clamp(.85rem,1.45vw,1.26rem)}
#kidView .td-ex-vocab-feature[data-word-kind=bench]{--td-word-accent:#8e63b7;--td-word-bg:#f4e8fb;border-color:#c7aada;border-left-color:#8e63b7}
#kidView .td-ex-vocab-feature>b{order:0;margin:0;line-height:1.05}
#kidView .td-ex-vocab-kicker{order:-1;margin:0 0 .08em;color:#514b77;font-size:.71em;font-weight:790}
#kidView .td-ex-vocab-definition{line-height:1.16;margin-top:.1em}
#kidView .td-ex-vocab .td-ex-vocab-index{display:flex;flex-wrap:wrap;gap:.2em}
#kidView .td-ex-vocab .td-ex-vocab-index>li{padding:.12em .32em;min-height:0;border:1px solid #bfd0e2;border-left:.19em solid var(--td-word-accent);background:#fbfdff;border-radius:.35em;font-size:clamp(.69rem,1.05vw,.92rem);line-height:1.15;cursor:pointer}
#kidView .td-ex-vocab .td-ex-vocab-index>li[data-word-kind=bench]{border-color:#d5bde8;border-left-color:#9261b5;background:#f7effc;color:#4c306b}
#kidView .td-ex-vocab .td-ex-vocab-index>li[data-current]{outline:1px solid var(--td-word-accent);outline-offset:-1px;background:var(--td-word-bg)}
#kidView .td-ex-vocab .td-ex-vocab-index>li[data-current][data-word-kind=bench]{outline-color:#9261b5;background:#f1e3fa}
#kidView .td-ex-vocab-index>li>b{margin:0;line-height:1.13;font-size:inherit}
#kidView .td-ex-vocab-section-label{margin:.36em 0 .15em;font-size:.72em;line-height:1.04;color:#475877}
#kidView .td-ex-vocab-pick{display:inline-block;min-height:1.25em;color:inherit;font:inherit;text-align:left;background:none;border:0;padding:.1em 0;cursor:pointer}
#kidView .td-ex-vocab-pick:focus-visible{outline:2px solid #604391;outline-offset:1px}
#kidView .td-ex-vocab-words:has(>.td-ex-vocab-rail){display:grid;grid-template-columns:minmax(0,1.52fr) minmax(0,1fr);align-items:start;gap:.46em}
#kidView .td-ex-vocab .td-ex-vocab-feature{display:grid;grid-template-rows:auto auto auto 1fr;justify-content:stretch;align-items:start;gap:.21em;padding:.4em .46em}
#kidView .td-ex-vocab-feature>b{font-size:clamp(.86rem,1.5em,1.65rem);overflow-wrap:anywhere}
#kidView .td-ex-vocab-kicker{order:0}
#kidView .td-ex-vocab-definition{font-size:.9em;min-height:2.3em;overflow-wrap:anywhere}
#kidView .td-ex-vocab-picture{overflow:hidden;position:relative;display:grid;place-items:end center;aspect-ratio:16/8;min-height:2.75em;border-radius:.36em;border:1px solid #a5b7d0;background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20112%2078%22%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M55%2062C43%2052%2028%2050%2015%2053V24C29%2022%2044%2023%2055%2032c12-9%2025-10%2042-8v29c-15-3-29-1-42%209Z%22%20fill%3D%22%23fff%22%20stroke%3D%22%235f7797%22%20stroke-width%3D%223%22%2F%3E%3Cpath%20d%3D%22M55%2032v29M24%2034c7%200%2014%201%2022%205m-22%204c7%200%2014%201%2022%205m19-9c8-4%2015-5%2023-5m-23%2014c8-4%2015-5%2023-5%22%20stroke%3D%22%239daece%22%20stroke-width%3D%222%22%2F%3E%3Cpath%20d%3D%22M27%209v8m-4-4h8m50-4v9m-4.5-4.5h9%22%20stroke%3D%22%23ac86c6%22%20stroke-width%3D%222.5%22%2F%3E%3Cpath%20d%3D%22m56%209%202%205%205%202-5%202-2%205-2-5-5-2%205-2Z%22%20fill%3D%22%23e9bb66%22%20stroke%3D%22%23b28b53%22%2F%3E%3C%2Fsvg%3E") center 39%/auto 76% no-repeat,linear-gradient(140deg,#fafcff,#e7eefb);color:#4b5270}
#kidView .td-ex-vocab-feature[data-word-kind=bench] .td-ex-vocab-picture{border-color:#c6a2dc;background-color:#efe1f9}
#kidView .td-ex-vocab-picture .td-ex-vocab-inline-photo{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;visibility:hidden;background:#f7f4ff}
#kidView .td-ex-vocab-picture[data-picture-ready] .td-ex-vocab-inline-photo{visibility:visible}
#kidView .td-ex-vocab-picture[data-picture-ready] .td-ex-vocab-no-picture{display:none}
#kidView button.td-ex-vocab-picture{width:100%;padding:0;font:inherit;opacity:1;box-shadow:none;transform:none}
#kidView button.td-ex-vocab-picture[data-picture-ready]{cursor:zoom-in}
#kidView button.td-ex-vocab-picture:focus-visible{outline:3px solid #5b459d;outline-offset:2px}
#kidView .td-ex-vocab-enlarge{display:none;position:absolute;right:.24em;bottom:.24em;z-index:1;background:#faf8ff;color:#3c2b71;border:1px solid #b5a3dc;border-radius:.4em;padding:.12em .36em;font-size:.62em;font-weight:800}
#kidView [data-picture-ready]>.td-ex-vocab-enlarge{display:inline-block}
#td-ex-vocab-photo{margin:auto;width:min(38rem,calc(100% - 1.3rem));max-height:calc(100vh - 1.3rem);max-height:calc(100dvh - 1.3rem);box-sizing:border-box;border:1px solid #a8a0cf;border-radius:.95rem;background:#f8f6ff;color:#223354;box-shadow:0 1rem 3.2rem #17254665;padding:0;overflow:auto}
#td-ex-vocab-photo::backdrop{background:#1b264e7a}
#td-ex-vocab-photo .td-ex-photo-card{display:grid;gap:.64rem;padding:.7rem .8rem .8rem}
#td-ex-vocab-photo.td-ex-photo-whole-word .td-ex-photo-head h2{font-size:clamp(1.65rem,4vw,2.8rem);overflow-wrap:anywhere}
#td-ex-vocab-photo.td-ex-photo-whole-word .td-ex-photo-card>p{font-size:clamp(1.25rem,2.8vw,1.9rem);line-height:1.35}
#td-ex-vocab-photo .td-ex-photo-image[hidden]{display:none!important}
#td-ex-vocab-photo .td-ex-photo-head{display:flex;align-items:center;justify-content:space-between;gap:.6rem}
#td-ex-vocab-photo h2,#td-ex-vocab-photo p{margin:0;overflow-wrap:anywhere}
#td-ex-vocab-photo h2{font-size:clamp(1.15rem,3vw,1.7rem);line-height:1.16}
#td-ex-vocab-photo button{border:1px solid #a496cb;border-radius:.55rem;padding:.36rem .65rem;background:#ece7fa;color:#342e60;font:inherit;font-weight:800;cursor:pointer}
#td-ex-vocab-photo button:focus-visible{outline:2px solid #654c9f;outline-offset:2px}
#td-ex-vocab-photo .td-ex-photo-image{display:block;width:100%;height:min(57vh,32rem);max-width:none;object-fit:contain;background:#fff;border-radius:.55rem;border:1px solid #d9d1e9;box-sizing:border-box}
#kidView .td-ex-vocab-no-picture{margin:.16em .12em;font-size:.62em;text-align:center}
#kidView .td-ex-vocab .td-ex-vocab-rail{min-width:0}
#kidView .td-ex-vocab .td-ex-vocab-rail .td-ex-vocab-index{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,6.4em),1fr));gap:.21em}
#kidView .td-ex-vocab .td-ex-vocab-rail .td-ex-vocab-index>li{min-width:0;padding:0}
#kidView .td-ex-vocab .td-ex-vocab-rail .td-ex-vocab-pick{display:block;width:100%;box-sizing:border-box;min-height:1.85em;padding:.24em .34em;overflow-wrap:anywhere}
#kidView .td-ex-vocab .td-ex-vocab-rail .td-ex-vocab-index>li:hover{outline:1px solid var(--td-word-accent);outline-offset:-1px;background:var(--td-word-bg)}
#kidView .td-ex-vocab .td-ex-vocab-rail .td-ex-vocab-section-label:first-child{margin-top:.05em}
@media(max-width:400px){#kidView .td-ex-vocab-words:has(>.td-ex-vocab-rail){grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}}
@media(max-height:620px){#kidView .td-ex-vocab .td-ex-vocab-feature{min-height:3.7em;padding:.22em .46em}#kidView .td-ex-vocab .td-ex-vocab-index>li{padding:.07em .25em}}
#kidView .td-ex-time-control{position:relative;flex:0 0 auto;z-index:25;color:#263650}
#kidView .td-ex-time-button{display:block;list-style:none;cursor:pointer;background:#f0f5ff;border:1px solid #bdc9e0;border-radius:.43em;padding:.26em .46em;white-space:nowrap;font-weight:800;font-size:.78em}
#kidView .td-ex-time-control[data-preview="true"] .td-ex-time-button{background:#ffe7aa;border-color:#d0a84d;color:#402e04}
#kidView .td-ex-time-form{position:absolute;right:0;top:100%;margin:.28em 0 0;min-width:min(11.5rem,70vw);max-width:70vw;border:1px solid #abbade;border-radius:.5em;padding:.58em;background:#fbfdff;box-shadow:0 .22em .7em #28365440;font-size:.86em}
#kidView .td-ex-time-form label,#kidView .td-ex-time-form small{display:block;line-height:1.2}
#kidView .td-ex-time-form label{font-weight:800}
#kidView .td-ex-time-form input{box-sizing:border-box;display:block;width:100%;margin:.35em 0;color:#203556;background:white;border:1px solid #acbad2;border-radius:.3em;font:inherit}
#kidView .td-ex-time-actions{display:flex;flex-wrap:wrap;gap:.38em;margin:.35em 0}
#kidView .td-ex-time-actions button{padding:.22em .45em;font:inherit;font-weight:750;border:1px solid #a1b9dd;border-radius:.4em;color:#243b62;background:#e8f1fe;cursor:pointer}
#kidView .ex-subs.td-focus{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)!important;grid-template-rows:repeat(3,minmax(0,1fr))!important}
#kidView .ex-subs.td-focus>.td-focus-big{grid-column:1;grid-row:1/span 3;order:-1;box-shadow:0 0 0 .2em #fff,0 0 0 .38em #f5c518,0 .4em 1.2em #0005}
#kidView .ex-subs.td-focus>.td-focus-big>*{font-size:1.3em}
#kidView .ex-subs.td-focus>:not(.td-focus-big){grid-column:2;overflow:hidden}
#kidView .ex-subs.td-focus>:not(.td-focus-big)>*{font-size:.8em}
#kidView .ex-subs>.ex-subj.td-ex-compact{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;overflow-anchor:none}
#kidView .ex-subj.td-ex-compact>:is(.mm-th,.ex-lt,.ex-tkt,.td-ex-more){flex:0 0 auto;min-width:0}
#kidView .td-ex-more>summary{cursor:pointer;box-sizing:border-box;display:list-item;padding:.28em .52em;background:#e9eefb;border:1px solid #b7c5e3;color:#293c69;border-radius:.44em;font-weight:800}
#kidView .td-ex-more[open]>summary{background:#eee9fb;border-color:#aa9bd1}
#kidView .td-ex-more>summary:focus-visible{outline:2px solid #634f99;outline-offset:2px}
#kidView .td-ex-more:not([open])>.td-ex-more-content{display:none}
#kidView .td-ex-more-content{display:grid;gap:.23em;padding:.24em .1em 0;min-width:0}
#kidView .td-ex-more-content>.td-ex-vocab{font-size:inherit;margin:0}
#kidView .ex-subs.td-focus>.td-focus-big .mm-th>b::after{content:'NOW';display:inline-block;margin-inline-start:.5em;padding:.1em .5em;border-radius:99px;background:#e11d48;color:#fff;font-size:.62em;letter-spacing:.06em;vertical-align:middle}
@media (max-width:700px) and (orientation:portrait){#kidView .ex-subs.td-focus>.ex-subj>*{font-size:1em}}
`;
}

function tdAnchorWindows(){
  let box,body,bar,title,back,busy=0,trigger,drag,lastPos,frame=0,tickerObserved,charts=[],listTitle,previewUrl='';
  const clearPreview=()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}};
  async function safePreviewType(blob) {
    const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const starts = (head, offset = 0) => offset + head.length <= bytes.length && head.every((v, i) => bytes[offset + i] === v);
    if (starts([37,80,68,70,45])) return 'application/pdf';
    if (starts([137,80,78,71,13,10,26,10])) return 'image/png';
    if (starts([255,216,255])) return 'image/jpeg';
    if (starts([71,73,70,56,55,97]) || starts([71,73,70,56,57,97])) return 'image/gif';
    if (starts([82,73,70,70]) && starts([87,69,66,80], 8)) return 'image/webp';
    return '';
  }
  async function chartBlob(url){
    const u=new URL(url,location.href);
    if(u.protocol!=='blob:'||u.origin!==location.origin)return null;
    const file=await fetch(u.href,{credentials:'omit'}).then(r=>r.ok?r.blob():null);
    if(!file||!file.size||file.size>60*1024*1024)return null;
    const type=await safePreviewType(file);
    return type?file.slice(0,file.size,type):null;
  }
  const qb=()=>document.querySelector('#mmView:not([hidden]) .mm-ex');
  const bounds=(x,y,w,h)=>tdDisplay.bounds(x,y,w,h);
  function apply(p){
    if(!box||box.hidden)return;
    for(const key of ['left','top','width','height']){
      const v=Math.round(p[{left:'x',top:'y',width:'w',height:'h'}[key]])+'px';
      if(box.style[key]!==v) box.style[key]=v;
    }
  }
  function fit(){
    const m=tdDisplay.measure(),w=Math.min(720,Math.round(m.width*.63)),h=Math.min(740,Math.round((m.height-m.edge)*.82));
    apply(bounds(m.width-w-m.gap,m.edge+16,w,h));
  }
  function nudge(x,y){
    const r=box.getBoundingClientRect();apply(bounds(r.left+x,r.top+y,r.width,r.height));
  }
  function stay(){
    if(!box||box.hidden)return;
    if(!qb()||document.getElementById('kidView').hidden){close(false);return;}
    const ticker=document.getElementById('kvTicker');
    if(ro&&ticker!==tickerObserved){if(tickerObserved)ro.unobserve(tickerObserved);tickerObserved=ticker;if(ticker)ro.observe(ticker);}
    nudge(0,0);
  }
  function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;stay();});}
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(queue):null;
  const mo=new MutationObserver(queue);
  function close(focus=true){
    if(!box||box.hidden)return;
    const r=box.getBoundingClientRect();lastPos={x:r.left,y:r.top,w:r.width,h:r.height};
    box.hidden=true;body.replaceChildren();clearPreview();drag=null;++busy;
    if(focus&&trigger?.isConnected)trigger.focus({preventScroll:true});
  }
  function mount(){
    const root=document.getElementById('kidView');
    if(!root)return false;
    if(box?.isConnected)return true;
    box=document.createElement('section');box.id='td-anchor-window';box.hidden=true;
    box.setAttribute('role','dialog');box.setAttribute('aria-labelledby','td-anchor-title');
    box.innerHTML='<header class="td-ac-bar"><div class="td-ac-grab" tabindex="0" aria-label="Move chart with arrow keys" title="Drag to move"><span class="td-ac-move" aria-hidden="true">↕ Drag to move</span><strong id="td-anchor-title"></strong></div><div class="td-ac-tools"><button type="button" data-td-ac-back hidden>Charts</button><button type="button" data-td-ac-fit>Fit pane</button><button type="button" data-td-ac-close aria-label="Close anchor chart">×</button></div></header><div class="td-ac-body"></div>';
    root.append(box);bar=box.querySelector('.td-ac-grab');body=box.querySelector('.td-ac-body');title=box.querySelector('#td-anchor-title');
    back=box.querySelector('[data-td-ac-back]');back.addEventListener('click',showList);
    box.querySelector('[data-td-ac-fit]').addEventListener('click',fit);
    box.querySelector('[data-td-ac-close]').addEventListener('click',()=>close());
    bar.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.isPrimary===false)return;
      const r=box.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
      bar.focus({preventScroll:true});
      if(bar.setPointerCapture)try{bar.setPointerCapture(e.pointerId);}catch(_){}
      e.preventDefault();
    });
    bar.addEventListener('keydown',e=>{
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;
      e.preventDefault();e.stopPropagation();nudge(dir[0]*(e.shiftKey?56:16),dir[1]*(e.shiftKey?56:16));
    });
    mo.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});if(ro)ro.observe(box);
    return true;
  }
  const name=x=>x.title||String(x.name||'Anchor chart').replace(/\.[^.]+$/,'');
  function showList(){
    ++busy;title.textContent=listTitle;back.hidden=true;body.replaceChildren();clearPreview();
    if(!charts.length){body.textContent='No anchor charts saved for this unit yet.';bar.focus({preventScroll:true});return;}
    const list=document.createElement('div');list.className='td-ac-list';
    for(const chart of charts){
      const b=document.createElement('button');b.type='button';b.textContent=name(chart);
      b.addEventListener('click',()=>open(chart));list.append(b);
    }
    body.append(list);list.firstElementChild.focus({preventScroll:true});
  }
  function pick(button){
    if(!qb()||!mount())return;
    let ids;try{ids=JSON.parse(button.dataset.tdAcList);}catch(_){return;}
    if(!Array.isArray(ids))return;
    trigger=button;
    const subj=button.closest('.ex-subj')?.querySelector('.mm-th b')?.textContent;
    listTitle=subj?subj+' Anchor Charts':'Anchor Charts';
    const catalog=new Map(acList().map(x=>[x.id,x]));charts=ids.map(id=>catalog.get(id)).filter(Boolean);
    if(box.hidden){box.hidden=false;if(lastPos)apply(bounds(lastPos.x,lastPos.y,lastPos.w,lastPos.h));else fit();}
    showList();
  }
  async function open(x){
    const token=++busy;title.textContent=name(x);back.hidden=false;
    body.textContent='Loading chart…';bar.focus({preventScroll:true});
    clearPreview();
    let file;try{const url=await acUrl(x.id);if(url)file=await chartBlob(url);}catch(_){}
    if(token!==busy||box.hidden)return;
    if(!file){body.textContent='Only PDF, PNG, JPEG, GIF, and WebP charts can be previewed here. This file may be unavailable or use another format.';return;}
    const url=previewUrl=URL.createObjectURL(file);
    if(file.type!=='application/pdf'){
      const img=document.createElement('img');img.src=url;img.alt=title.textContent;
      img.addEventListener('error',()=>{if(token===busy)body.textContent='This picture could not be displayed.';},{once:true});
      body.replaceChildren(img);
    }else{
      const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open PDF separately';
      if(navigator.pdfViewerEnabled===false)body.replaceChildren(document.createTextNode('This browser cannot show PDFs inside the window. '),a);
      else{const f=document.createElement('iframe');f.src=url;f.title=title.textContent;f.referrerPolicy='no-referrer';body.replaceChildren(a,f);}
    }
  }
  document.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId||!box||box.hidden)return;
    const r=box.getBoundingClientRect();apply(bounds(e.clientX-drag.x,e.clientY-drag.y,r.width,r.height));
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null;});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&box&&!box.hidden){e.preventDefault();e.stopImmediatePropagation();close();}
  },true);
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('#mmView [data-td-ac-list]');if(b)pick(b);
  });
  window.addEventListener('resize',queue,{passive:true});
  window.visualViewport?.addEventListener('resize',queue,{passive:true});
  document.addEventListener('fullscreenchange',queue);
  return {pick};
}
function tdAnchorCss(){
  return `
#mmView .td-ac-launch{cursor:pointer;font:inherit;font-weight:750;white-space:nowrap;color:#3c2a78;background:#f2edff;border:1px solid #7c6cbb;border-radius:.45em;padding:.22em .55em}
#td-anchor-window .td-ac-list{display:flex;flex-direction:column;gap:6px}
#td-anchor-window .td-ac-list button{font:600 14px system-ui;cursor:pointer;text-align:left;color:#321e60;background:#f2edff;border:1px solid #c4b5fd;border-radius:7px;padding:9px 10px;min-height:34px}
#td-anchor-window .td-ac-tools button[hidden]{display:none!important}
#td-anchor-window{box-sizing:border-box;position:fixed;z-index:2160;display:flex;flex-direction:column;min-width:0;min-height:0;resize:both;overflow:hidden;background:#f8f7ff;color:#21183a;border:2px solid #654bb6;border-radius:13px;box-shadow:0 12px 38px #100c38b3;touch-action:auto}
#td-anchor-window[hidden]{display:none!important}
#td-anchor-window .td-ac-bar{flex:none;display:flex;align-items:center;gap:6px;margin:0;padding:5px 7px;background:#34266b;color:white;position:static;min-width:0;width:auto;line-height:1.1}
#td-anchor-window .td-ac-grab{flex:1;min-width:0;padding:4px;cursor:grab;touch-action:none;user-select:none;overflow:hidden}
#td-anchor-window .td-ac-grab:active{cursor:grabbing}
#td-anchor-window .td-ac-move{display:block;font-size:11px;color:#e6dcff;margin-bottom:3px}
#td-anchor-window #td-anchor-title{display:block;font-size:clamp(12px,2vw,17px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#td-anchor-window .td-ac-tools{display:flex;flex:none;gap:5px}
#td-anchor-window .td-ac-tools button{min-height:34px;padding:3px 8px;background:#fff;color:#34266b;font:600 13px system-ui;border:1px solid #aa98e9;border-radius:6px;cursor:pointer}
#td-anchor-window .td-ac-tools [data-td-ac-close]{background:#fbe8ec;color:#7a1930;font-size:19px;min-width:34px}
#td-anchor-window .td-ac-body{flex:1;min-height:0;min-width:0;overflow:auto;padding:6px;display:flex;flex-direction:column;gap:4px;font:14px system-ui}
#td-anchor-window img{display:block;width:100%;height:100%;min-height:0;object-fit:contain}
#td-anchor-window iframe{flex:1;width:100%;min-height:0;border:0;background:#fff}
@media print{#td-anchor-window{display:none!important}}
`;
}

function tdExitSceneTools(){
  let frame=0, stage, ticker, screen, loop, tickerFrame=0, last=0, offset=0, speed=55, observed=[], lastMask='';
  const split=()=>document.querySelector('#mmView:not([hidden]) .mm-ex');
  const kv=()=>document.getElementById('kidView');
  function motion(p,delta,width,rate){return width>0?p+Math.min(80,Math.max(0,delta))*rate/1000:0;}
  function animate(ms){
    tickerFrame=0;
    if(!ticker?.isConnected||kv()?.hidden||document.hidden){last=0;return;}
    const run=ticker.querySelector('.vt-run'), set=run?.firstElementChild;
    if(!run||!set){last=0;return;}
    const lap=ticker._tdLap||set.offsetWidth;
    if(lap){
      offset=motion(offset,last?ms-last:0,lap,speed);
      if(offset>=lap){offset%=lap;loop?.(ticker);refreshWidth();}
      run.style.transform='translate3d('+(-offset).toFixed(2)+'px,0,0)';
    }
    last=ms;tickerFrame=requestAnimationFrame(animate);
  }
  function refreshWidth(){
    if(!ticker)return;
    const view=ticker.querySelector('.vt-win'),set=ticker.querySelector('.vt-set');
    if(view&&set){ticker.style.setProperty('--td-vt-window',view.clientWidth+'px');ticker._tdLap=set.offsetWidth;}
  }
  function start(){
    if(tdLiteBoard||tickerFrame||document.hidden||kv()?.hidden||!ticker?.isConnected)return;
    last=0;tickerFrame=requestAnimationFrame(animate);
  }
  function attachTicker(t, onLoop){
    if(ticker!==t){ticker=t;offset=0;last=0;}
    loop=onLoop;
    t.classList.add('td-vt-driven');
    speed=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?28:55;
    refreshWidth();start();
  }
  // A screen-space mask lets pointer events and pet positions stay where they were.
  function petMask(w,h,rects){
    const points=['0px 0px',w+'px 0px',w+'px '+h+'px','0px '+h+'px','0px 0px'];
    for(const a of rects){
      const l=Math.max(0,Math.min(w,Math.round(a.left))), r=Math.max(0,Math.min(w,Math.round(a.right)));
      const t=Math.max(0,Math.min(h,Math.round(a.top))), b=Math.max(0,Math.min(h,Math.round(a.bottom)));
      if(r<=l||b<=t)continue;
      points.push(l+'px '+t+'px',l+'px '+b+'px',r+'px '+b+'px',r+'px '+t+'px',l+'px '+t+'px','0px 0px');
    }
    return 'polygon(evenodd,'+points.join(',')+')';
  }
  const watch=!tdLiteBoard&&typeof ResizeObserver==='function'?new ResizeObserver(queue):null;
  function arrange(){
    const root=kv(), board=root&&!root.hidden?split():null;
    screen=board;
    if(!board){
      if(stage){for(const pet of [...stage.children])document.body.append(pet);stage.remove();stage=null;lastMask='';}
      if(observed.length){watch?.disconnect();observed=[];}
      return;
    }
    if(!window.CSS?.supports('clip-path','polygon(evenodd,0 0,100% 0,0 100%)'))return;
    if(!stage){stage=document.createElement('div');stage.id='td-ex-pet-depth';root.append(stage);}
    const cards=[...board.querySelectorAll('.mm-banner,.ex-subj,.ex-side')];
    const wordStreet=document.getElementById('kvTicker'); if(wordStreet)cards.push(wordStreet);
    const nodes=[board,...cards];
    if(watch&&(nodes.length!==observed.length||nodes.some((e,i)=>e!==observed[i]))){
      watch.disconnect();nodes.forEach(e=>watch.observe(e));observed=nodes;
    }
    const mask=petMask(innerWidth,innerHeight,cards.map(e=>e.getBoundingClientRect()));
    if(lastMask!==mask){stage.style.clipPath=mask;lastMask=mask;}
    for(const [i,p] of (window.roamPets?.pets||[]).entries()){
      // Keep every other pet in front, and don't interrupt an active drag.
      const behind=i%2===0&&p.surf!=='perch';
      if(p.held)continue;
      if(behind&&p.el.parentNode!==stage)stage.append(p.el);
      else if(!behind&&p.el.parentNode!==document.body)document.body.append(p.el);
    }
  }
  function queue(){if(!tdLiteBoard&&!frame)frame=requestAnimationFrame(()=>{frame=0;arrange();});}
  document.addEventListener('DOMContentLoaded',()=>{
    const root=kv();
    if(root&&!tdLiteBoard)new MutationObserver(queue).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    queue();
  },{once:true});
  window.addEventListener('resize',()=>{refreshWidth();queue();start();},{passive:true});
  document.addEventListener('scroll',()=>{if(screen)queue();},{capture:true,passive:true});
  document.addEventListener('fullscreenchange',queue);
  document.addEventListener('visibilitychange',()=>{last=0;if(!document.hidden){refreshWidth();queue();start();}});
  if(tdLiteBoard)setInterval(()=>{
    if(!document.hidden&&!kv()?.hidden&&ticker?.isConnected){loop?.(ticker);refreshWidth();}
  },15000);
  else setInterval(()=>{if(screen)queue();},1200);
  return {attachTicker,petMask,motion};
}
function tdExitThemeCss(){return `
/* Use the Teacher Desk palette on the projection board too. Layout stays unchanged. */
html[data-theme] #kidView .mm.mm-ex{
 --ex-board:#f6f8fd;--ex-hero-a:#e1ebff;--ex-hero-b:#bbd2f7;--ex-nav:#172449;
 --ex-card:#fff;--ex-ink:#142244;--ex-muted:#586581;--ex-line:#dce3ee;
 --ex-accent:#3e4b86;--ex-chip:#e4defe;--ex-cloud:#fff;--ex-shadow:#273b631c;
 color:var(--ex-ink);font-family:"Segoe UI",system-ui,sans-serif;
 isolation:isolate;background:linear-gradient(155deg,var(--ex-hero-a),var(--ex-board) 49%);
}
html[data-theme=fall] #kidView .mm.mm-ex{--ex-board:#fbf1e1;--ex-hero-a:#fff5de;--ex-hero-b:#ffc477;--ex-nav:#59331f;--ex-card:#fffaf2;--ex-ink:#3b2314;--ex-muted:#78523b;--ex-line:#ecd3b4;--ex-accent:#9b4013;--ex-chip:#f7ddbd}
html[data-theme=ocean] #kidView .mm.mm-ex{--ex-board:#d2eef9;--ex-hero-a:#c9fbff;--ex-hero-b:#8cd2ee;--ex-nav:#10264d;--ex-card:#f4fbff;--ex-ink:#102644;--ex-muted:#3b5577;--ex-line:#adcde7;--ex-accent:#1d5682;--ex-chip:#d5edfb}
html[data-theme=night] #kidView .mm.mm-ex{--ex-board:#1d2027;--ex-hero-a:#273355;--ex-hero-b:#435175;--ex-nav:#172449;--ex-card:#252c3c;--ex-ink:#edf3ff;--ex-muted:#b9c7e2;--ex-line:#45536d;--ex-accent:#b4c5ff;--ex-chip:#354268;--ex-cloud:#889dc6;--ex-shadow:#0005}
html[data-theme] #kidView .mm-ex :is(.mm-banner,.mm-trim,.mm-ruler,.ex-grid){position:relative;z-index:1}
html[data-theme] #kidView .mm-ex>.mm-banner{z-index:2}
html[data-theme] #kidView .mm-ex .mm-banner{background:var(--ex-nav);color:#f9fbff;border-color:var(--ex-line);box-shadow:0 .14em .4em var(--ex-shadow)}
html[data-theme] #kidView .mm-ex .mm-hello{text-shadow:none}
html[data-theme] #kidView .mm-ex .mm-date{color:#f1f5ff}
html[data-theme] #kidView .mm-ex .mm-trim{height:.24em;background:linear-gradient(90deg,var(--ex-hero-a),var(--ex-hero-b),var(--ex-chip))}
html[data-theme] #kidView .mm-ex .mm-ruler{height:.27em;border:0;background:var(--ex-hero-b)}
html[data-theme] #kidView .mm-ex .ex-grid{background-image:none}
#kidView .mm-ex .ex-subj.mm-blue{--ex-tone:#7799d4}
#kidView .mm-ex .ex-subj.mm-pink{--ex-tone:#be83b2}
#kidView .mm-ex .ex-subj.mm-brown{--ex-tone:#c59570}
#kidView .mm-ex .ex-subj.mm-green{--ex-tone:#67a58b}
#kidView .mm-ex .ex-remind{--ex-tone:#bd9a5d}
#kidView .mm-ex .ex-done{--ex-tone:#7995cc}
html[data-theme] #kidView .mm-ex :is(.ex-subj,.ex-side){
 --td-edge:color-mix(in srgb,var(--ex-tone) 62%,var(--ex-line));
 border:1px solid var(--td-edge);border-top:.22em solid var(--td-edge);border-radius:.9em;
 background:linear-gradient(165deg,color-mix(in srgb,var(--ex-tone) 13%,var(--ex-card)),var(--ex-card) 62%);
 box-shadow:0 .19em .54em var(--ex-shadow);color:var(--ex-ink);
}
#kidView .mm-ex .ex-grid .mm-th,#kidView .mm-ex .ex-side h2{color:var(--ex-ink)}
#kidView .mm-ex :is(.mm-soft,.mm-goal,.td-stage-controls,.td-stage-cue){color:var(--ex-muted)}
#kidView .mm-ex :is(.td-ac-launch,.mm-open){background:var(--ex-chip);color:var(--ex-ink);border-color:var(--ex-line);box-shadow:none}
#kidView .mm-ex .ex-tkt textarea{color:var(--ex-ink);background:var(--ex-card);border-color:var(--td-edge);box-shadow:none}
#kidView .mm-ex .ex-tkt textarea::placeholder{color:var(--ex-muted)}
#kidView .mm-ex .td-stage-controls button{color:var(--ex-accent)}
#kidView .mm-ex .td-pet-stage{background:linear-gradient(155deg,color-mix(in srgb,var(--ex-hero-a) 75%,var(--ex-card)),var(--ex-card));color:var(--ex-ink);border-color:var(--ex-line);box-shadow:inset 0 .1em .24em var(--ex-shadow)}
#kidView .mm-ex .td-stage-foot{background:repeating-linear-gradient(0deg,color-mix(in srgb,var(--ex-hero-a) 50%,var(--ex-card)) 0 .65em,color-mix(in srgb,var(--ex-hero-b) 68%,var(--ex-card)) .65em .72em);border-color:var(--ex-line);box-shadow:inset 0 .12em .3em var(--ex-shadow)}
/* Honey-oak desktops read clearly against the winter floor. Scale sprites from their seated feet. */
#kidView .mm-ex .td-library-top{background:repeating-linear-gradient(105deg,#fff0 0 7px,#60300d12 8px 9px,#fff0 10px 14px),linear-gradient(135deg,#f7cd89,#cd884b 62%,#ae6434);border:2px solid #77401f;color:#321b12;box-shadow:inset 0 1px #ffe9b9,inset 0 -.15em #85451742,0 .17em .23em #56391f5c}
#kidView .mm-ex .td-library-table-number{color:#3c2116}
#kidView .mm-ex .td-library-table::before,#kidView .mm-ex .td-library-table::after{background:#9d5c34;border-color:#60371f}
#kidView .mm-ex .td-library-seat-chair{background:linear-gradient(145deg,#b48453,#795238);border-color:#54341e}
#kidView .mm-ex .td-library-seat-chair::after{background:#775039;border-color:#523520}
#kidView .mm-ex .td-library-table .td-stage-pet{transform:scale(calc(var(--td-face,1) * 1.55),1.55);transform-origin:50% 90%;filter:drop-shadow(0 2px 1px #34203465) drop-shadow(0 0 1px #fff8)}
@media(max-width:850px){#kidView .mm-ex .td-library-table .td-stage-pet{transform:scale(calc(var(--td-face,1) * 1.4),1.4)}}
#kidView .mm-ex .td-stage-bubble{background:#f7f8ff;color:#172449;border-color:#8396bf}
#kidView .mm-ex .td-stage-bubble::after{border-top-color:#8396bf}
#kidView .mm-ex .td-stage-bubble.td-tip-up::after{border-top-color:transparent;border-bottom-color:#8396bf}

#kidView #mmView .td-board-sky{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0}
#kidView #mmView .td-board-sky[hidden],html[data-fxoff="1"] #kidView #mmView .td-board-sky{display:none!important}
#kidView #mmView .td-board-sky-back{background:linear-gradient(158deg,color-mix(in srgb,var(--ex-hero-b,#b6d9f5) 82%,#a4cafa),var(--ex-board,#e7f3ff) 74%)}
#kidView #mmView .td-board-sky-front{z-index:2}
#kidView #mmView .td-sky-particles{position:absolute;inset:0;opacity:.65;pointer-events:none}
#kidView #mmView .td-board-sky-front .td-sky-particles{opacity:.28}
#kidView #mmView .td-cloud-shape{position:absolute;overflow:visible;pointer-events:none;width:clamp(145px,21%,310px);height:auto;filter:drop-shadow(0 3px 4px #5874a65c);animation:tdCloudBank 30s ease-in-out infinite alternate}
#kidView #mmView .td-cloud-shape path:first-child{fill:#eaf4ff;stroke:#6079ae;stroke-width:4px;stroke-linejoin:round}
#kidView #mmView .td-cloud-shape path+path{fill:none;stroke:#fff;stroke-width:5px;stroke-linecap:round;opacity:.87}
#kidView #mmView .td-board-sky-back .td-cloud-shape{width:clamp(210px,28%,440px);opacity:.97}
#kidView #mmView .td-board-sky-back .td-cloud-one{left:-5%;top:4%}
#kidView #mmView .td-board-sky-back .td-cloud-two{right:-6%;bottom:-5%;animation-direction:alternate-reverse}
#kidView #mmView .td-board-sky-front .td-cloud-shape{width:clamp(126px,15%,250px);opacity:.78}
#kidView #mmView .td-board-sky-front .td-cloud-shape path:first-child{fill:#eef6ffb0;stroke:#7288bbb8}
#kidView #mmView .td-board-sky-front .td-cloud-one{right:-7%;top:23%;opacity:.44}
#kidView #mmView .td-board-sky-front .td-cloud-two{left:-3%;bottom:-4%;opacity:.48;animation-direction:alternate-reverse}
#kidView #mmView .td-board-sky-front .td-cloud-two path:first-child{fill:#e1ecffc4;stroke:#6d84bfb8}
#kidView #mmView .td-board-sky-back:is([data-wx=rain],[data-wx=storm],[data-wx=fog]){background:linear-gradient(158deg,#9fb6d7,var(--ex-board,#e7f3ff) 86%)}
html[data-theme]:not([data-fxoff="1"]) #kidView .mm-ex :is(.ex-subj,.ex-side){
 background:linear-gradient(165deg,color-mix(in srgb,color-mix(in srgb,var(--ex-tone) 13%,var(--ex-card)) 91%,transparent),color-mix(in srgb,var(--ex-card) 89%,transparent) 64%)
}
#kidView #mmView .td-board-sky-back[data-wx=sun]{background:radial-gradient(ellipse at 82% 12%,#f9eac2,transparent 48%),linear-gradient(158deg,var(--ex-hero-b,#bbd2f7),var(--ex-board,#e7f3ff) 84%)}
html[data-theme=night] #kidView #mmView .td-board-sky-back{background:linear-gradient(158deg,#465e8c,#202b42 85%)}
html[data-theme=night] #kidView #mmView .td-cloud-shape path:first-child{fill:#a7bce6;stroke:#677eaf}
html[data-theme=night] #kidView #mmView .td-board-sky-front .td-cloud-shape{opacity:.5}
@keyframes tdCloudBank{from{transform:translateX(-8%) translateY(1%)}to{transform:translateX(32%) translateY(-5%)}}
@keyframes tdCloudQuiet{from{transform:translateX(-4%)}to{transform:translateX(8%)}}

#kidView > .td-global-sky{position:fixed;inset:0;pointer-events:none;overflow:hidden}
#kidView > .td-global-sky[hidden],html[data-fxoff="1"] #kidView > .td-global-sky{display:none!important}
#kidView.td-sky-global-active{isolation:isolate}
#kidView > .td-global-sky-back{z-index:0}
#kidView > .td-global-sky-front{z-index:18}
#kidView > .td-global-sky .td-cloud-shape{position:absolute;display:block;pointer-events:none;width:clamp(118px,17vw,233px);height:auto;animation:tdCloudGlide var(--td-cloud-period) ease-in-out var(--td-cloud-phase) infinite alternate}
#kidView > .td-global-sky .td-cloud-shape path:first-child{fill:#e8f5ff;stroke:#748eb8;stroke-width:3.5;stroke-linejoin:round}
#kidView > .td-global-sky .td-cloud-shape path+path{fill:none;stroke:#fff;stroke-width:4;stroke-linecap:round}
#kidView > .td-global-sky-back .td-cloud-shape{top:14%;left:-2%;opacity:.68}
#kidView > .td-global-sky-front .td-cloud-shape{right:-3.5%;bottom:4%;width:clamp(105px,13vw,190px);opacity:.32;animation-direction:alternate-reverse}
#kidView.td-sky-global-active .kv-card{position:relative;z-index:1}
#kidView.td-sky-global-active #mmView{background-color:transparent}
#kidView.td-sky-global-active #mmView>.mm{background:linear-gradient(151deg,#dfedffde,#eff6ffe0 62%,#fff9) }
html[data-theme=night] #kidView.td-sky-global-active #mmView>.mm{background:linear-gradient(151deg,#26334be6,#222d43eb)}
html.tab-hidden #kidView .td-global-sky .td-cloud-shape{animation-play-state:paused!important}
@keyframes tdCloudGlide{from{transform:translateX(-10%)}to{transform:translateX(19%)}}
@media(prefers-reduced-motion:reduce){#kidView > .td-global-sky .td-cloud-shape{animation-name:tdCloudQuiet}}
html.tab-hidden #kidView #mmView :is(.td-cloud-shape,.td-sky-particles i){animation-play-state:paused!important}
@media(prefers-reduced-motion:reduce){#kidView #mmView .td-cloud-shape{animation-name:tdCloudQuiet!important;animation-duration:28s!important}#kidView #mmView .td-sky-particles i{display:none!important}}
#kidView #mmView .mm:not(.mm-ex)>:is(.mm-trim,.mm-banner,.mm-grid,.td-mm-overnight-grid,.mm-free,.mm-ruler){position:relative;z-index:1}
html.tab-hidden #kidView #mmView .td-board-sky i{animation-play-state:paused!important}
@media(prefers-reduced-motion:reduce){#kidView #mmView .td-board-sky i{display:none!important}}
body > .hk-cam .hk-cam-say.hk-cam-star{font-size:clamp(25px,min(3.4vw,7dvh),54px);max-width:min(900px,90vw);padding:.45em .74em}
body > .hk-cam .hk-cam-star .hk-cam-goal{display:block;font-size:.76em;font-weight:800;color:#293959;margin-top:.28em}
body > .hk-cam .hk-cam-star .hk-cam-ask{display:block;font-size:.60em;color:#384a68;margin-top:.25em}
@media(max-height:550px){body > .hk-cam .hk-cam-say.hk-cam-star{font-size:clamp(20px,min(3.4vw,7dvh),38px)}}
`;}
function tdExitSceneCss(){
  return `
html.mm-on #kidView #kvTicker.td-vt-driven{z-index:2200}
#kidView #kvTicker.td-vt-driven .vt-run{animation:none!important;will-change:transform;flex:none}
#kidView #kvTicker.td-vt-driven .vt-set{flex:none;min-width:var(--td-vt-window,0px)}
#kidView #kvTicker.td-vt-driven .vt-win{min-width:0}
html[data-theme] #kidView .mm.mm-ex{background:radial-gradient(ellipse at 26% 4%,#526493 0%,transparent 58%),linear-gradient(153deg,#263950 0%,#382c55 62%,#152233 100%);color:#152245}
#kidView .mm-ex .ex-grid{background-image:repeating-linear-gradient(113deg,transparent 0 28px,#c7d7ff13 29px,transparent 30px 55px);gap:1em}
html[data-theme] #kidView .mm-ex .mm-banner{background:linear-gradient(124deg,#26385f,#18253f 68%);border-bottom:1px solid #98aad0;color:#f7f7ff;box-shadow:inset 0 1px 0 #ffffff45,0 .32em 0 #101a32,0 .6em .85em #0a112e66}
html[data-theme] #kidView .mm-ex .mm-hello{color:#fff;letter-spacing:-.025em;font-weight:900;text-shadow:0 .09em 0 #111b31}
html[data-theme] #kidView .mm-ex .mm-trim{background:linear-gradient(90deg,#a4bbff,#cdb6ff 36%,#ffe294 70%,#a1e6e2);height:.34em}
#kidView .mm-ex .ex-subj{--td-face:#e4eafd;--td-edge:#516fa4;--td-depth:#2e416d}
#kidView .mm-ex .ex-subj.mm-blue{--td-face:#dceaff;--td-edge:#5d85cb;--td-depth:#39568d}
#kidView .mm-ex .ex-subj.mm-pink{--td-face:#f9e0f0;--td-edge:#b65c91;--td-depth:#773954}
#kidView .mm-ex .ex-subj.mm-brown{--td-face:#ffead3;--td-edge:#b7814c;--td-depth:#775235}
#kidView .mm-ex .ex-subj.mm-green{--td-face:#d8f4e9;--td-edge:#4c9b78;--td-depth:#2b674d}
#kidView .mm-ex .ex-side.ex-remind{--td-face:#fff0c5;--td-edge:#be8a31;--td-depth:#755225}
#kidView .mm-ex .ex-side.ex-done{--td-face:#dbf6ec;--td-edge:#4b9980;--td-depth:#2c6354}
html[data-theme] #kidView .mm-ex .ex-subj,html[data-theme] #kidView .mm-ex .ex-side{background:linear-gradient(155deg,var(--td-face),#fff 72%);border:1px solid var(--td-edge);border-top:.27em solid var(--td-edge);border-radius:1em;box-shadow:inset 0 .13em 0 #ffffffc9,.18em .29em 0 var(--td-depth),.3em .52em .8em #0b142f87}
#kidView .mm-ex .ex-grid .mm-th,#kidView .mm-ex .ex-side h2{font-weight:800}
#kidView .mm-ex .ex-tkt textarea{background:#fff;border:1px solid var(--td-edge);box-shadow:inset 0 .13em .35em #17244919}

/* Center the lenses and their directions in one winter signal housing. All four native steps still cycle. */
#kidView .mm-ex .ex-tl{--td-signal-size:clamp(2.2em,min(6.7vh,5.2vw),3.85em);display:flex!important;flex-direction:column;align-items:stretch;justify-content:space-evenly;gap:.46em;padding:.62em .48em;box-sizing:border-box;position:relative;isolation:isolate;border:2px solid #8e9ed3;border-radius:1.28em;background:radial-gradient(ellipse at 25% 2%,#535579,transparent 52%),linear-gradient(160deg,#282e50,#171d37 80%);color:#f8fbff}
#kidView .mm-ex .ex-tl::before{content:"";position:absolute;inset:.27em;border:1px solid #d5ddf647;border-radius:1.03em;z-index:-1;pointer-events:none;background:radial-gradient(circle at 14% 16%,#b6c9ed68 0 .085em,transparent .13em),radial-gradient(circle at 86% 31%,#e5e4ff69 0 .12em,transparent .17em),radial-gradient(circle at 13% 62%,#d2dcf36c 0 .09em,transparent .15em),radial-gradient(circle at 87% 82%,#dcecff71 0 .10em,transparent .14em)}
#kidView .mm-ex .ex-tl::after{content:none}
#kidView .mm-ex .ex-tl > *{display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto auto;justify-items:center;align-content:center;gap:.24em;min-width:0;min-height:0;box-sizing:border-box;text-align:center;padding:0 .12em .12em;background:none;border:0}
#kidView .mm-ex .ex-tl > :nth-child(1){--td-lens-base:#54354c;--td-lens-glint:#b96387}
#kidView .mm-ex .ex-tl > :nth-child(2){--td-lens-base:#564936;--td-lens-glint:#b9974d}
#kidView .mm-ex .ex-tl > :nth-child(3){--td-lens-base:#26493f;--td-lens-glint:#5aa58a}
#kidView .mm-ex .ex-tl > :nth-child(4){--td-lens-base:#253f43;--td-lens-glint:#53948a}
#kidView .mm-ex .ex-tl > * .ex-lamp{box-sizing:border-box;width:var(--td-signal-size)!important;height:var(--td-signal-size)!important;margin:0!important;grid-area:auto!important;align-self:center;justify-self:center;border-radius:50%;position:relative;left:auto;right:auto;top:auto;bottom:auto;display:grid;place-items:center;border:2px solid #a9b6dc88}
#kidView .mm-ex .ex-tl > :not(.td-lamp-on) .ex-lamp{background:radial-gradient(ellipse at 36% 28%,var(--td-lens-glint),transparent 48%),var(--td-lens-base);box-shadow:inset 0 -.27em .35em #111731a0}
#kidView .mm-ex .ex-tl .ex-words{grid-area:auto!important;position:static;text-align:center;min-width:0;margin:0;max-width:100%;color:#e6eaff;line-height:1.13}
#kidView .mm-ex .ex-tl .ex-words b{display:block;font-weight:850;color:#f3f6ff}
#kidView .mm-ex .ex-tl .ex-words small{font-size:.76em;color:#d0daf5;line-height:1.14}
#kidView .mm-ex .ex-tl .ex-words a{color:#c2dcff}
#kidView .mm-ex .ex-tl .td-lamp-on .ex-words b{color:#fff9d4}
@media(max-height:600px){#kidView .mm-ex .ex-tl{--td-signal-size:clamp(1.75em,5.4vh,2.7em);gap:.24em;padding:.45em .36em}#kidView .mm-ex .ex-tl > *{gap:.1em}}

#kidView .mm-ex .ex-tl{border-color:#a4b5dc;background:radial-gradient(ellipse at 33% -8%,#6476a2,transparent 53%),linear-gradient(160deg,#293454,#141d37 90%);border-radius:1.35em}
#kidView .mm-ex .ex-tl > *{position:relative;isolation:isolate}
#kidView .mm-ex .ex-tl > *::before{content:"";position:absolute;left:50%;top:.18em;bottom:auto;right:auto;height:calc(var(--td-signal-size) * .63);width:calc(var(--td-signal-size) * 1.55);transform:translateX(-50%);background:linear-gradient(#7d90b4,#3f5074 52%,#293956);border:0;border-radius:.34em .34em .9em .9em;clip-path:polygon(0 0,100% 0,82% 100%,18% 100%);z-index:-1;box-shadow:none}
#kidView .mm-ex .ex-tl > *::after{content:none}
#kidView .mm-ex .ex-tl > :last-child::before{content:none}
#kidView .mm-ex .ex-tl > * .ex-lamp{border:2px solid #b3bfdf;background-image:radial-gradient(circle at 31% 25%,#fff9 0 7%,transparent 10%),radial-gradient(circle at 41% 17%,#fff6 0 4%,transparent 7%),linear-gradient(147deg,#fff5,transparent 58%,#1b2443a0);background-blend-mode:screen,screen,normal}
#kidView .mm-ex .ex-tl .td-lamp-on:nth-child(1) .ex-lamp{background-color:#ea5668}
#kidView .mm-ex .ex-tl .td-lamp-on:nth-child(2) .ex-lamp{background-color:#ffdd7c}
#kidView .mm-ex .ex-tl .td-lamp-on:nth-child(3) .ex-lamp{background-color:#69e0a4}
#kidView .mm-ex .ex-tl .td-lamp-on:nth-child(2) .ex-lamp::after{content:"";position:absolute;inset:auto 13% 9%;height:34%;background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2034%2016%22%3E%3Cellipse%20cx%3D%226%22%20cy%3D%2211%22%20rx%3D%223%22%20ry%3D%221.5%22%20fill%3D%22%23fb8a91%22%2F%3E%3Cellipse%20cx%3D%2228%22%20cy%3D%2211%22%20rx%3D%223%22%20ry%3D%221.5%22%20fill%3D%22%23fb8a91%22%2F%3E%3Cellipse%20cx%3D%2210%22%20cy%3D%227%22%20rx%3D%222.6%22%20ry%3D%224.1%22%20fill%3D%22%23443153%22%2F%3E%3Cellipse%20cx%3D%2224%22%20cy%3D%227%22%20rx%3D%222.6%22%20ry%3D%224.1%22%20fill%3D%22%23443153%22%2F%3E%3Ccircle%20cx%3D%229%22%20cy%3D%225.7%22%20r%3D%221%22%20fill%3D%22%23fff%22%2F%3E%3Ccircle%20cx%3D%2223%22%20cy%3D%225.7%22%20r%3D%221%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M14%2011q3%204%206%200%22%20fill%3D%22none%22%20stroke%3D%22%23443153%22%20stroke-width%3D%221.4%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E") center/contain no-repeat;pointer-events:none}
#kidView .mm-ex .ex-tl .td-lamp-on:nth-child(2) .ex-lw{transform:translateY(-.24em)}
#kidView .mm-ex .ex-tl > * .ex-words{padding-inline:.2em}

#kidView .mm.mm-ex>.mm-banner{
 --td-banner-ink:#203455;--td-banner-base:linear-gradient(112deg,#e5f2ff 0%,#ece7fb 57%,#fff2cf 100%);
 --td-banner-art:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22136%22%20height%3D%2260%22%20viewBox%3D%220%200%20136%2060%22%3E%3Cg%20fill%3D%22none%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22M21%206v16m-7-12%2014%208m0-8-14%208M108%2036v14m-6-10%2012%206m0-6-12%206%22%20stroke%3D%22%237ea6cf%22%20stroke-opacity%3D%22.33%22%20stroke-width%3D%221.3%22%2F%3E%3Cpath%20d%3D%22M58%2033l2.5%204.5L65%2040l-4.5%202.5L58%2047l-2.5-4.5L51%2040l4.5-2.5zM130%207l1.6%203.2%203.4%201.6-3.4%201.6-1.6%203.2-1.6-3.2L125%2012l3.4-1.8z%22%20fill%3D%22%23a493d3%22%20fill-opacity%3D%22.25%22%2F%3E%3Ccircle%20cx%3D%2238%22%20cy%3D%2252%22%20r%3D%222%22%20fill%3D%22%23b4abd6%22%20fill-opacity%3D%22.4%22%2F%3E%3Ccircle%20cx%3D%2287%22%20cy%3D%2214%22%20r%3D%222%22%20fill%3D%22%23d6b469%22%20fill-opacity%3D%22.4%22%2F%3E%3Ccircle%20cx%3D%228%22%20cy%3D%2240%22%20r%3D%221.6%22%20fill%3D%22%237ea6cf%22%20fill-opacity%3D%22.34%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E");
 background:var(--td-banner-art) repeat,var(--td-banner-base) !important;background-size:136px 60px,100% 100%!important;
 color:var(--td-banner-ink)!important;border-bottom:1px solid #b4c8e0;box-shadow:inset 0 1px 0 #fff,0 .16em .3em #5877a02c;
}
html[data-theme=night] #kidView .mm.mm-ex>.mm-banner{--td-banner-ink:#f0f5ff;--td-banner-base:linear-gradient(112deg,#28365a,#38334d 60%,#3b3e51);border-color:#526182;box-shadow:inset 0 1px 0 #ffffff24,0 .16em .3em #0005}
#kidView .mm.mm-ex>.mm-banner :is(.mm-hello,.mm-date,.mm-back){color:var(--td-banner-ink)!important;text-shadow:none}
#kidView .mm.mm-ex>.mm-banner .td-school-clock{background:#ffffffd9;color:#223a58;border-color:#afc1db}
#kidView .mm.mm-ex>.mm-banner .mm-back:focus-visible{outline:2px solid var(--td-banner-ink);outline-offset:2px}
#kidView .mm-ex .ex-tl{box-shadow:inset 0 .2em .6em #090f26aa,0 .17em 0 #ffffffa1}
#kidView .mm-ex .ex-dlist li{box-shadow:0 .13em 0 #448d7344,inset 0 .06em 0 #fff}
#mmView .mm-ex .td-ac-launch{box-shadow:0 .13em 0 #694eb094}
#td-ex-pet-depth{position:fixed;inset:0;pointer-events:none;z-index:2105}
#td-ex-pet-depth .hp-pet{pointer-events:auto}
@media print{#td-ex-pet-depth{display:none!important}}
`;
}

function tdLexiaCss(){
  return `
#kidView .kv-timer[data-kv-timer="lexia"]{--lex-ink:#173358;box-sizing:border-box;min-width:0;position:relative;border:1px solid #88b5d4;border-top:4px solid #91d7ed;border-radius:16px;color:var(--lex-ink);background:radial-gradient(circle at 17% 18%,#fff 0 1.5px,transparent 2px) 0 0/31px 24px,linear-gradient(151deg,#edfbff,#d5eafa 58%,#f8fcff);box-shadow:inset 0 1px 0 #fff,0 3px 0 #7298b4,0 5px 12px #243c6138}
#kidView [data-kv-timer="lexia"] .kv-timer-l{color:var(--lex-ink);font-weight:850}
#kidView [data-kv-timer="lexia"] .td-lex-schedule{display:block;color:#345776;font:650 .78em/1.25 system-ui;margin-top:.14em}
#kidView [data-kv-timer="lexia"] .kv-timer-n{color:#15446a;letter-spacing:.02em;font-weight:850;font-variant-numeric:tabular-nums;text-shadow:0 1px 0 #fff}
#kidView [data-kv-timer="lexia"] .kv-wave{height:1em;background:#c4deed;border:1px solid #b0d2e6;box-shadow:inset 0 2px 4px #23587827;border-radius:999px}
#kidView [data-kv-timer="lexia"] .kv-wave>div{min-width:0;background:linear-gradient(90deg,#194f77,#287da2,#4e9ebe);animation:none!important;border-radius:999px}
#kidView [data-kv-timer="lexia"] .kv-wave>div::after{content:"❄";display:block;color:#fff;font-size:.82em;line-height:1;animation:none!important}
#kidView [data-kv-timer="lexia"] .kv-timer-b button{background:#1b547b;color:#fff;font-weight:750;border:1px solid #2e648c}
#kidView [data-kv-timer="lexia"] .kv-timer-b [data-kv-t="reset"]{background:#f7fcff;color:#234765;border-color:#8bb2ca}
#kidView [data-kv-timer="lexia"].done{border-color:#468376;animation:none!important}
#kidView .ex-subj [data-kv-timer="lexia"]{margin:.4em 0 .18em;padding:.32em .48em;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.2em .5em;align-items:center;text-align:left;flex:none;border-top-width:.19em;border-radius:.7em}
#kidView .ex-subj [data-kv-timer="lexia"] .kv-timer-l{font-size:.9em;line-height:1.08;white-space:normal}
#kidView .ex-subj [data-kv-timer="lexia"] .td-lex-schedule{font-size:.73em}
#kidView .ex-subj [data-kv-timer="lexia"] .kv-timer-n{font-size:1.45em;justify-self:end;white-space:nowrap}
#kidView .ex-subj [data-kv-timer="lexia"].done .kv-timer-n{font-size:1em}
#kidView .ex-subj [data-kv-timer="lexia"] .kv-timer-bar{margin:0;height:.5em}
#kidView .ex-subj [data-kv-timer="lexia"] .kv-timer-b{white-space:nowrap;justify-self:end}
#kidView .ex-subj [data-kv-timer="lexia"] .kv-timer-b button{font-size:.72em;line-height:1.15;margin:0 0 0 .18em;padding:.27em .5em;border-radius:.42em}
@media (max-width:560px){#kidView .ex-subj [data-kv-timer="lexia"] .kv-timer-b button{min-height:25px}}
#kidView [data-kv-timer="lexia"] .td-lex-score{grid-column:1/-1;order:5;width:100%;box-sizing:border-box;margin:.3em 0 .05em;padding:.3em .5em .38em;border-radius:.6em;background:linear-gradient(180deg,#f5fcff,#dfedf9);border:1px solid #a6c6df;box-shadow:inset 0 1px 0 #fff,0 1px 3px #4a759321;color:#183b5b;font-family:system-ui;text-align:center}
#kidView [data-kv-timer="lexia"] .td-lex-sh{display:flex;justify-content:space-between;align-items:center;gap:.4em;font:800 .62em/1.1 system-ui;letter-spacing:.14em;text-transform:uppercase;color:#315b80;margin-bottom:.18em}
#kidView [data-kv-timer="lexia"] .td-lex-live::before{content:"";display:inline-block;width:.6em;height:.6em;margin-right:.4em;border-radius:50%;background:#5489bb;box-shadow:none;vertical-align:-.05em}
#kidView [data-kv-timer="lexia"] .td-lex-day{padding:.1em .45em;border-radius:.3em;background:#cde4f5;color:#234e74}
#kidView [data-kv-timer="lexia"] .td-lex-teams{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:.4em}
#kidView [data-kv-timer="lexia"] .td-lex-vs{font-size:.85em;opacity:.85}
#kidView [data-kv-timer="lexia"] .td-lex-team{display:grid;justify-items:center;gap:.08em;padding:.18em .2em;border-radius:.45em;background:#ffffffc9;border:1px solid #b5cde2;box-shadow:inset 0 0 0 1px #fff}
#kidView [data-kv-timer="lexia"] .td-lex-tname{font:800 .58em/1.1 system-ui;letter-spacing:.1em;text-transform:uppercase;color:#315b80}
#kidView [data-kv-timer="lexia"] .td-lex-digits{font-variant-numeric:tabular-nums;line-height:1;white-space:nowrap}
#kidView [data-kv-timer="lexia"] .td-lex-digits b{font:900 1.75em/1 ui-monospace,"Cascadia Mono",Consolas,monospace;color:#174d79;text-shadow:none}
#kidView [data-kv-timer="lexia"] .td-lex-digits small{font:800 .85em/1 ui-monospace,Consolas,monospace;color:#46688a;margin-left:.1em}
#kidView [data-kv-timer="lexia"] .td-lex-pips{display:flex;gap:.22em}
#kidView [data-kv-timer="lexia"] .td-lex-pips i{width:.85em;height:.3em;border-radius:.15em;background:#c3d5e6}
#kidView [data-kv-timer="lexia"] .td-lex-pips i.on{background:#37a77e;box-shadow:none}
#kidView [data-kv-timer="lexia"] .td-lex-pips i.now{background:#efb643;box-shadow:none}
#kidView .ex-subj[data-td-lesson-wm]{position:relative;isolation:isolate}
#kidView .ex-subj[data-td-lesson-wm]::after{content:"";position:absolute;right:.35em;bottom:.22em;width:min(64%,330px);aspect-ratio:10/7;background:var(--td-lesson-wm) right bottom/contain no-repeat;opacity:.38;pointer-events:none;z-index:-1}
@media print{#kidView .ex-subj[data-td-lesson-wm]::after{display:none}}
/* Exit Tickets: the countdown and both scoreboards share one horizontal band. */
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score){grid-template-columns:minmax(0,.82fr) minmax(0,1.18fr);grid-template-rows:repeat(4,auto);column-gap:.6em}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) > .kv-timer-l{grid-area:1/1;min-width:0}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) > .kv-timer-n{grid-area:2/1;justify-self:start}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) > .kv-timer-bar{grid-area:3/1}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) > .kv-timer-b{grid-area:4/1;justify-self:start;white-space:normal}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) > .td-lex-score{grid-area:1/2/5/3;align-self:stretch;min-width:0;margin:0;display:flex;flex-direction:column;justify-content:center}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) .td-lex-sh{flex-wrap:wrap}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) .td-lex-teams{gap:.2em}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) .td-lex-tname{overflow-wrap:anywhere;text-align:center}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) .td-lex-pips{gap:.12em}
#kidView .ex-subj [data-kv-timer="lexia"]:has(> .td-lex-score) .td-lex-pips i{width:.62em}
`;
}

function tdPetStageTools(){
  let panel=null,stage=null,options=[],cards=[],list,cast=[],offset=0,index=0,timer=0,revealTimer=0,frame=0,all=false,speechTimers=[];
  const props=['📖','🎧','⭐','⌨️','✏️','🗺️','💻','🔑'];
  const actions=['reading a book','practicing on Lexia','solving an IXL problem','practicing typing','writing a page','reviewing Virginia Studies','working in Canvas','exploring new words'];
  const reasons=[
    'Build reading stamina and notice clues about what happens next.',
    'Practice reading skills at your level and work toward your weekly goal.',
    'Use instant feedback to figure out mistakes while the problem is still fresh.',
    'Learn to type without looking so you can focus on your ideas.',
    'Get better at explaining your ideas clearly or making your handwriting easier to read.',
    'Review key people and events so you can explain why they mattered.',
    'Finish or double-check your classwork while you still have time to ask for help.',
    'Learn words you can use in your next reading response or conversation.'
  ];
  const dialogue=[
    ['I’ll read one more page, then jot down a clue.','Wait, that character just changed their mind!','I’m picturing the scene while I read.','This book has me wondering what happens next.'],
    ['One Lexia unit at a time. I’ve got this!','I’m listening to the sounds before I choose.','That one was tricky. I’m trying it again.','I’m checking how close I am to my weekly goal.'],
    ['I’m sketching a model before I answer.','Oops! The feedback showed me what I missed.','I’m checking my work with a second strategy.','One careful problem beats three rushed ones.'],
    ['Home row first. My paws know the way!','I’m looking at the screen, not the keys.','I’m going for fewer mistakes, not more speed.','I’ll slow down and give that line another try.'],
    ['I’m adding a detail so my reader can picture it.','I’m rereading my sentence. Does it make sense?','I’m practicing neat loops and even spaces.','I found a stronger word for my sentence!'],
    ['I’m matching a person to what they did.','I’m putting these events in order.','I’m finding the place on a Virginia map.','Now I see why that event mattered.'],
    ['I’m reading the directions one more time.','I’m checking what’s still missing in Canvas.','I’m making sure my work actually says Submitted.','I’ll add one more detail before I turn it in.'],
    ['I’ll use my new word in a sentence.','I’m looking for a clue in the rest of the sentence.','I found two words with almost the same meaning.','This word reminds me of one I already know.']
  ];
  const lineCursor=dialogue.map(set=>Math.floor(Math.random()*set.length));
  function nextLine(n){
    const i=n%dialogue.length,set=dialogue[i],c=lineCursor[i];
    lineCursor[i]=(c+1)%set.length;
    return set[c];
  }
  const short=['Reading','Lexia','IXL','Typing','Writing','VA Studies','Canvas','Vocabulary'];
  const palette=[['#f9e8ca','#966247'],['#dcf2ee','#397b73'],['#eee5fb','#72529b'],['#e2edfc','#436699'],['#fbe4e8','#a4516c'],['#fff1cc','#99723b'],['#e7effc','#4d6195'],['#e7f4d9','#527d49']];
  // 12-17 her "they're just showing up, no walk": the classroom board has Windows' reduce-motion on, which skipped every
  // walk. The walking pets ARE the point of this stage (her choice), so it ignores that setting, like the traffic light.
  const reduced=()=>false;
  const cycle=(n,count)=>((n%count)+count)%count;
  // 12-17 her ask: bigger choice emoji above the seated pet + a small label naming the early-finisher choice.
  function workShow(work,n,who){
    work.replaceChildren();
    const em=document.createElement('span');em.className='td-lib-em';em.textContent=props[n%8];
    const tag=document.createElement('small');tag.className='td-lib-tag';tag.textContent=short[n%8];
    work.append(em,tag);work.classList.add('td-lib-picked');
    // 12-17 her ask "make these nameplates nametags on the desk": the pet's name sits on the desk's front edge.
    work.parentNode?.querySelector('.td-lib-nametag')?.remove();work.parentNode?.classList.remove('td-lib-2line');
    // 12-17 her ask "names need to wrap (Captain Wiggles)": long names wrap; a 2-line tag lifts the emoji (td-lib-2line).
    if(who){const nt=document.createElement('span');nt.className='td-lib-nametag td-lib-picked';nt.textContent=who;work.parentNode?.append(nt);let fs=parseFloat(getComputedStyle(nt).fontSize);if(nt.clientWidth>0&&Number.isFinite(fs)){for(let n=0;n<18&&fs>5&&nt.scrollWidth>nt.clientWidth+1;n++){fs-=.5;nt.style.fontSize=fs+'px';}}const lh=parseFloat(getComputedStyle(nt).lineHeight)||0;work.parentNode?.classList.toggle('td-lib-2line',lh>0&&nt.scrollHeight>lh*1.6);}
  }
  // 12-17 her "one emoji isn't showing up": the ▤ placeholder on empty tables looked like a broken emoji -> blank table.
  function workClear(work){work.classList.remove('td-lib-picked');work.parentNode?.classList.remove('td-lib-2line');work.textContent='';work.parentNode?.querySelector('.td-lib-nametag')?.remove();}
  // 12-17 her "move just like they move on the main screen": face the way they walk (roampets --face: right = -1).
  function faceTo(sprite,dx){if(Math.abs(dx)>12)sprite.style.setProperty('--td-face',dx>0?-1:1);}
  function stop(){clearTimeout(timer);clearTimeout(revealTimer);speechTimers.forEach(clearTimeout);speechTimers=[];timer=revealTimer=0;}
  function release(){for(const p of cast)p.el?.classList.remove('td-on-pet-stage');cast=[];}
  function kodaSprite(el){
    const src=el?.querySelector('.hk-body svg');if(!src)return null;
    const svg=src.cloneNode(true);
    const ids=new Map([...svg.querySelectorAll('[id]')].map(node=>[node.id,'td-stage-'+node.id]));
    for(const node of svg.querySelectorAll('*')){
      if(ids.has(node.id))node.id=ids.get(node.id);
      for(const a of [...node.attributes]){
        const v=a.value.replace(/url\(#([^)]*)\)/g,(whole,id)=>ids.has(id)?'url(#'+ids.get(id)+')':whole);
        if(v!==a.value)node.setAttribute(a.name,v);
      }
    }
    svg.classList.add('td-stage-koda');return svg;
  }
  function oldPetSprite(p){
    const original=p.el?.querySelector('.hp-rot i');
    if(original)return original.cloneNode(true);
    const model=typeof PET_KINDS!=='undefined'?PET_KINDS[p.kind]:null;
    const i=document.createElement('i');
    if(model?.stages?.length)i.innerHTML=model.stages[p.stageIndex??model.stages.length-1];
    else i.textContent='🐾';
    return i;
  }
  function roster(){
    if(document.documentElement.classList.contains('td-pets-home'))return [];
    const live=(window.roamPets?.pets||[]).filter(p=>p.el?.isConnected&&!p.el.hidden&&!p.held);
    const grown=typeof zoo==='function'?zoo():[];
    const map=new Map(), add=p=>{if(p.id&&!map.has(p.id))map.set(p.id,p);};
    grown.forEach((p,i)=>{const id=p.id||p.kind+i,m=live.find(x=>x.id===id);add({id,name:p.name||m?.name||(typeof PET_KINDS!=='undefined'&&PET_KINDS[p.kind]?.name)||'Class pet',kind:p.kind,el:m?.el});});
    for(const p of live)if(!map.has(p.id)){
      const match=typeof PET_KINDS!=='undefined'?Object.keys(PET_KINDS).find(k=>PET_KINDS[k].stages.includes(p.emoji)):null;
      add({id:p.id,name:p.name||'Class pet',kind:match||'kitty',el:p.el});
    }
    if(typeof pet==='function'){const p=pet();if(p?.kind&&p.name){const level=p.grown?4:Math.min(3,Math.max(0,Math.floor((typeof petSec==='function'?petSec(p):0)/Math.max(1,(p.goal||60)*60)*4)));add({id:'class-pet',kind:p.kind,name:p.name,stageIndex:level});}}
    const dog=document.getElementById('husky');if(dog&&!dog.classList.contains('hk-off'))add({id:'koda',name:'Koda',kind:'koda',el:dog});
    return [...map.values()];
  }
  function scene(enter){
    release();speechTimers.forEach(clearTimeout);speechTimers=[];
    const pool=roster();
    for(let i=0;i<Math.min(3,pool.length);i++)cast.push(pool[cycle(offset+i,pool.length)]);
    if(pool.length)offset=cycle(offset+1,pool.length);
    const foot=stage.querySelector('.td-stage-foot');
    foot.replaceChildren();
    const door=document.createElement('div');door.className='td-library-entry';door.textContent='▱ Library entrance';
    const floor=document.createElement('div');floor.className='td-library-floor';
    const tables=Array.from({length:4},(_,i)=>{
      const t=document.createElement('div');t.className='td-library-table';t.dataset.table=String(i+1);
      const name=document.createElement('span');name.className='td-library-table-number';name.textContent=String(i+1);
      const table=document.createElement('div');table.className='td-library-top';
      const work=document.createElement('span');work.className='td-library-activity';
      const chair=document.createElement('div');chair.className='td-library-seat-chair';chair.setAttribute('aria-hidden','true');
      table.append(name,work);t.append(chair,table);floor.append(t);
      return {t,work};
    });
    foot.append(floor,door);
    if(!cast.length){const cue=document.createElement('span');cue.className='td-stage-cue';cue.textContent='The reading nook is open';foot.append(cue);return;}
    const picked=[], walkIn=enter&&!reduced();
    cast.forEach((p,i)=>{
      const n=cycle(index+i*2,options.length), table=tables[cycle(index*3+i,4)];
      const seat=document.createElement('div');seat.className='td-stage-seat';seat.setAttribute('aria-label',p.name+' is '+actions[n%8]+' at table '+table.t.dataset.table);
      seat.style.setProperty('--td-entrance',i*.16+'s');
      const sprite=document.createElement('span');sprite.className='td-stage-pet';
      const koda=p.kind==='koda'?kodaSprite(p.el):null;
      if(koda)sprite.append(koda);else sprite.append(oldPetSprite(p));
      if(p.el&&!p.el.classList.contains('held')&&!p.el.classList.contains('carried'))p.el.classList.add('td-on-pet-stage');
      const name=document.createElement('strong');name.textContent=p.name;
      const play=document.createElement('small');play.className='td-stage-do';play.textContent=enter&&!reduced()?'💭 Choosing…':props[n%8]+' '+short[n%8];play.title=p.name+' is '+actions[n%8];
      const traveler=document.createElement('div');traveler.className='td-stage-traveler';
      const pose=document.createElement('span');pose.className='td-stage-pose';pose.append(sprite);traveler.append(pose);
      const bubble=document.createElement('span');bubble.className='td-stage-bubble';bubble.hidden=true;bubble.setAttribute('aria-live','off');bubble.textContent=nextLine(n);
      const sign=Number(table.t.dataset.table)%2===0?-1:1;
      seat.style.setProperty('--td-library-walk-x',sign*68+'%');
      seat.style.setProperty('--td-library-walk-y',Number(table.t.dataset.table)<=2?'590%':'390%');
      // 12-17 her ask "see them walk into and out of their chair": they come up beside the chair (aisle side), slide in, sit.
      seat.style.setProperty('--td-library-side',sign*62+'%');
      if(walkIn){speechTimers.push(setTimeout(()=>{seat.classList.remove('td-library-arriving');seat.classList.add('td-library-seated');workShow(table.work,n,p.name);},3150+i*160));}
      else {seat.classList.add('td-library-seated');workShow(table.work,n,p.name);}
      picked.push({n,play});
      seat.append(traveler,name,play);table.t.append(seat);foot.append(bubble);
      const sideX=sign*.62*(seat.offsetWidth||60);let walkDx=null;
      if(walkIn){
        const here=seat.getBoundingClientRect(), from=door.getBoundingClientRect(), edge=stage.getBoundingClientRect();
        const scale=here.width/(seat.offsetWidth||here.width);
        if(scale>0&&from.width&&edge.height){
          const dx=((from.left+from.width/2)+(i-1)*Math.min(8,from.width/12)-(here.left+here.width/2))/scale;
          const aisleY=(Math.min(from.top,edge.bottom)-(here.top+here.height*.45))/scale;
          const offY=(edge.bottom+Math.max(6,here.height*.2)-here.top)/scale;
          seat.style.setProperty('--td-library-walk-x',dx+'px');
          seat.style.setProperty('--td-library-door-y',aisleY+'px');
          seat.style.setProperty('--td-library-walk-y',offY+'px');
          walkDx=dx;
        }
        seat.classList.add('td-library-arriving');
        faceTo(sprite,sideX-(walkDx??sideX));
        speechTimers.push(setTimeout(()=>faceTo(sprite,-sideX),i*160+.62*3100));
      }
      bubble.dataset.table=table.t.dataset.table;
      if(!reduced())speechTimers.push(setTimeout(()=>{
        bubble.hidden=true;seat.classList.remove('td-library-seated');seat.classList.add('td-library-leaving');
        workClear(table.work);faceTo(sprite,sideX);
        speechTimers.push(setTimeout(()=>{if(walkDx!==null)faceTo(sprite,walkDx-sideX);},.32*3200));
      },13250+i*220));
      speechTimers.push(setTimeout(()=>{
        if(!seat.isConnected||stage.hidden||document.hidden)return;
        for(const other of foot.querySelectorAll('.td-stage-bubble'))other.hidden=other!==bubble;
        // Keep speech in its own top/bottom lane. The tail points toward the speaker's column.
        bubble.classList.toggle('td-tip-up',Number(table.t.dataset.table)>2);
        if(!reduced()){pose.classList.add('td-stage-hop');speechTimers.push(setTimeout(()=>pose.classList.remove('td-stage-hop'),500));}
      },3350+i*3400));
      speechTimers.push(setTimeout(()=>{bubble.hidden=true;},6450+i*3400));
    });
    clearTimeout(revealTimer);
    if(enter&&!reduced())revealTimer=setTimeout(()=>{
      picked.forEach(({n,play})=>{play.textContent=props[n%8]+' '+short[n%8];play.classList.add('td-stage-picked');});
    },3300);
  }
  function show(i,enter){
    if(!stage||!options.length||all||document.hidden)return;
    index=cycle(i,options.length);
    panel.querySelector('.td-stage-count').textContent=(index+1)+' / '+options.length;
    const prev=cycle(index-1,options.length),next=cycle(index+1,options.length),[paper,ink]=palette[index%8];
    stage.style.setProperty('--td-paper',paper);stage.style.setProperty('--td-ink',ink);
    cards.forEach((c,n)=>{
      c.dataset.spot=n===index?'center':n===prev?'prev':n===next?'next':'back';
      c.setAttribute('aria-hidden',n===index?'false':'true');
    });
    scene(enter);
    clearTimeout(timer);timer=setTimeout(()=>show(index+1,true),17200);
  }
  function mount(){
    const kid=document.getElementById('kidView');
    const next=kid&&!kid.hidden?kid.querySelector('#mmView:not([hidden]) .mm-ex .ex-done'):null;
    if(next===panel&&(!next||stage?.isConnected))return;
    stop();release();
    if(panel){
      for(const el of panel.querySelectorAll(':scope > .td-stage-controls, :scope > .td-pet-stage'))el.remove();
      const oldList=panel.querySelector('.ex-dlist');if(oldList)oldList.hidden=false;
      panel.removeAttribute('data-td-all-choices');
    }
    panel=next;stage=null;cards=[];options=[];
    if(!next)return;
    for(const el of next.querySelectorAll(':scope > .td-stage-controls, :scope > .td-pet-stage'))el.remove();
    list=next.querySelector('.ex-dlist');if(!list||!list.children.length)return;
    options=[...list.children].map(li=>({icon:li.querySelector('.ex-ico')?.textContent||'✦',title:li.querySelector('b')?.textContent||'',note:li.querySelector('small')?.textContent||''}));
    const controls=document.createElement('div');controls.className='td-stage-controls';
    controls.innerHTML='<span class="td-stage-count"></span><button type="button" data-td-stage-all aria-expanded="false">All choices</button>';
    next.querySelector('h2')?.after(controls);
    stage=document.createElement('div');stage.className='td-pet-stage';stage.setAttribute('role','region');stage.setAttribute('aria-label','Early-finisher bookmark stage');
    stage.innerHTML='<div class="td-stage-deck"></div><div class="td-stage-foot"></div>';
    controls.after(stage);
    const deck=stage.querySelector('.td-stage-deck');
    options.forEach((o,i)=>{
      const c=document.createElement('div');c.className='td-stage-card';const [face,edge]=palette[i%8];
      c.style.setProperty('--td-card',face);c.style.setProperty('--td-card-ink',edge);
      const body=document.createElement('div');body.className='td-stage-bookmark-paper';
      const icon=document.createElement('span');icon.className='td-stage-icon';icon.textContent=o.icon;icon.setAttribute('aria-hidden','true');
      const title=document.createElement('b');title.textContent=o.title;
      const note=document.createElement('small');note.textContent=o.note;
      const why=document.createElement('span');why.className='td-stage-why';why.textContent=reasons[i%8];
      body.append(icon,title,note,why);c.append(body);deck.append(c);cards.push(c);
      const details=list.children[i]?.querySelector('div');
      if(details&&!details.querySelector('.td-stage-why')){const line=document.createElement('small');line.className='td-stage-why';line.textContent=reasons[i%8];details.append(line);}
    });
    const toggle=controls.querySelector('[data-td-stage-all]');
    function view(){
      toggle.setAttribute('aria-expanded',String(all));toggle.textContent=all?'Back to stage':'All choices';
      controls.querySelector('.td-stage-count').hidden=all;stage.hidden=all;list.hidden=!all;list.classList.toggle('td-stage-list-open',all);
      panel.toggleAttribute('data-td-all-choices',all);
      if(all){list.tabIndex=0;list.setAttribute('aria-label','All early-finisher choices');list.scrollTop=0;}
      else list.removeAttribute('tabindex');
      if(all){stop();release();}else show(index,true);
    }
    toggle.addEventListener('click',()=>{all=!all;view();});
    view();
  }
  function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;mount();});}
  document.addEventListener('DOMContentLoaded',()=>{
    const kid=document.getElementById('kidView');
    if(kid)new MutationObserver(queue).observe(kid,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});queue();
  },{once:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();release();}else if(stage&&!all)show(index,true);});
  return {mount,cycle,nextLine};
}
function tdPetStageCss(){
  return `
.hp-pet.td-on-pet-stage,#husky.td-on-pet-stage{visibility:hidden!important}
#kidView .mm-ex .ex-done [hidden]{display:none!important}
#kidView .mm-ex .ex-done[data-td-all-choices]{display:flex;flex-direction:column;min-height:0;overflow:hidden}
#kidView .mm-ex .ex-done[data-td-all-choices]>:is(h2,.td-stage-controls){flex:0 0 auto}
#kidView .mm-ex .ex-done .ex-dlist.td-stage-list-open{
  display:flex!important;flex-direction:column;align-items:stretch;justify-content:flex-start;flex:1 1 0;
  box-sizing:border-box;min-height:0!important;height:auto!important;max-height:none!important;gap:.39em;
  overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;
  margin:0;padding:.1em .23em .37em .06em;list-style:none;text-align:left;
}
#kidView .mm-ex .ex-done .ex-dlist.td-stage-list-open>li{
  flex:0 0 auto!important;display:grid!important;grid-template-columns:1.25em minmax(0,1fr);
  align-items:start;height:auto!important;min-height:max-content!important;max-height:none!important;overflow:visible!important;
  box-sizing:border-box;gap:.44em;padding:.42em .48em!important;line-height:1.18;
}
#kidView .mm-ex .ex-done .td-stage-list-open>li>.ex-ico{align-self:start;line-height:1.1;margin-top:.06em}
#kidView .mm-ex .ex-done .td-stage-list-open>li>div{display:grid;align-content:start;min-width:0;gap:.11em;max-height:none!important;overflow:visible!important}
#kidView .mm-ex .ex-done .td-stage-list-open :is(b,small,.td-stage-why){display:block;position:static;white-space:normal;line-height:1.18;max-height:none;overflow:visible;overflow-wrap:break-word;text-overflow:clip;-webkit-line-clamp:unset;visibility:visible}
#kidView .mm-ex .ex-done .td-stage-list-open .td-stage-why{margin:0;color:#4e5770;font-size:.77em}
#kidView .td-stage-controls{display:flex;justify-content:space-between;gap:.3em;align-items:center;color:#344e65;font:700 .75em/1.12 system-ui}
#kidView .td-stage-controls button{font:inherit;color:#264d5f;background:transparent;border:0;padding:.15em .28em;text-decoration:underline;cursor:pointer}
#kidView .td-stage-controls button:focus-visible{outline:2px solid #527f97}
#kidView .td-pet-stage{isolation:isolate;display:flex;flex-direction:column;flex:1 1 auto;min-height:18.45em;padding:.3em .34em .33em;position:relative;overflow:hidden;gap:.22em;border:1px solid var(--td-ink,#75624b);border-radius:.7em;background:linear-gradient(155deg,var(--td-paper,#f3ead6),#ead7b7 100%);color:#22354d;box-shadow:inset 0 .18em .45em #684b323d,0 .2em .37em #24345c38}
#kidView .td-stage-deck{position:relative;flex:1 1 auto;min-height:7.4em;perspective:21em;display:grid;align-items:center}
#kidView .td-stage-card{position:absolute;left:50%;width:84%;min-width:0;transform:translateX(-50%) scale(.68);filter:drop-shadow(.12em .24em .12em #5e412c67);visibility:hidden;opacity:0;transition:transform .72s cubic-bezier(.24,.74,.29,1),opacity .5s ease}
#kidView .td-stage-bookmark-paper{position:relative;box-sizing:border-box;text-align:center;display:flex;flex-direction:column;justify-content:center;gap:.14em;min-height:6.6em;padding:.84em .42em .83em;clip-path:polygon(0 0,100% 0,100% 100%,50% 92%,0 100%);border:1px solid var(--td-card-ink);border-top:3px solid var(--td-card-ink);background:linear-gradient(135deg,#ffffffa6,transparent 75%),var(--td-card);border-radius:.35em .35em 0 0;color:#20354b;font:700 .99em/1.17 system-ui}
#kidView .td-stage-bookmark-paper::before{content:"";position:absolute;top:.17em;left:50%;width:.25em;height:.25em;background:var(--td-card-ink);border-radius:50%;transform:translateX(-50%);box-shadow:0 -.1em 0 .07em #fff7}
#kidView .td-stage-card[data-spot="center"]{visibility:visible;z-index:3;opacity:1;transform:translateX(-50%) scale(1)}
#kidView .td-stage-card[data-spot="prev"]{visibility:visible;z-index:2;opacity:.83;transform:translateX(-70%) rotateY(18deg) rotate(-8deg) scale(.71)}
#kidView .td-stage-card[data-spot="next"]{visibility:visible;z-index:2;opacity:.83;transform:translateX(-30%) rotateY(-18deg) rotate(8deg) scale(.71)}
#kidView .mm-ex .ex-done{min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
#kidView .mm-ex .ex-done>.td-pet-stage{flex:1 0 auto;min-width:0;min-height:0}
#kidView .mm-ex .ex-done:has(>.td-pet-stage:not([hidden])){display:flex;flex-direction:column}
#kidView .mm-ex .td-pet-stage .td-stage-deck{flex:0 0 auto;margin-bottom:.35em}
#kidView .mm-ex .td-pet-stage .td-stage-foot{--td-talk-lane:3.4em;flex:1 0 auto;min-height:19.4em;box-sizing:border-box;padding:var(--td-talk-lane) .28em var(--td-talk-lane);justify-content:center}
#kidView .mm-ex .td-pet-stage .td-library-floor{min-height:12.25em;gap:.45em .55em}
#kidView .mm-ex .td-pet-stage .td-library-entry{position:absolute;left:39%;bottom:.1em}
#kidView .mm-ex .td-pet-stage .td-library-top{top:27%;height:32%}
#kidView .mm-ex .td-pet-stage .td-library-seat-chair{top:56%;height:35%}
#kidView .mm-ex .td-pet-stage .td-library-table .td-stage-seat{top:calc(69% - .24em)}
#kidView .mm-ex .td-pet-stage .td-library-top .td-library-activity{margin:0;min-width:0;max-width:78%;gap:0}
#kidView .mm-ex .td-pet-stage .td-lib-em{font-size:.95em}
#kidView .mm-ex .td-pet-stage .td-lib-tag{font-size:.58em}
#kidView .mm-ex .td-pet-stage .td-lib-nametag{top:auto;bottom:calc(100% + .22em);max-width:100%;font-size:.64em;padding:.12em .24em;z-index:3}
#kidView .mm-ex .td-pet-stage .td-stage-bubble{top:.19em;bottom:auto;left:3%;right:3%;margin:0;width:auto;min-height:2.1em;padding:.28em .42em;font-size:.8em;line-height:1.14;overflow-wrap:anywhere;text-align:center}
#kidView .mm-ex .td-pet-stage .td-stage-bubble.td-tip-up{top:auto;bottom:.22em}
#kidView .mm-ex .td-pet-stage .td-stage-bubble::after{left:23%}
#kidView .mm-ex .td-pet-stage .td-stage-bubble:is([data-table="2"],[data-table="4"])::after{left:74%}
#kidView .td-stage-deck{flex:1 0 auto;align-items:center;justify-items:center;min-height:0;padding:.21em 0 .24em}
#kidView .td-stage-deck .td-stage-card{position:relative;left:auto;grid-area:1/1;width:94%;transform:scale(.71)}
#kidView .td-stage-deck .td-stage-card[data-spot="center"]{transform:scale(1)}
#kidView .td-stage-deck .td-stage-card[data-spot="prev"]{transform:translateX(-19%) rotateY(18deg) rotate(-8deg) scale(.71)}
#kidView .td-stage-deck .td-stage-card[data-spot="next"]{transform:translateX(19%) rotateY(-18deg) rotate(8deg) scale(.71)}
#kidView .td-stage-deck .td-stage-bookmark-paper{padding:.58em .42em 1.04em;clip-path:polygon(0 0,100% 0,100% 100%,50% calc(100% - .39em),0 100%);min-height:0}
#kidView .td-stage-icon,#kidView .td-stage-card b{display:block}
#kidView .td-stage-card b{font-weight:850;overflow-wrap:anywhere;font-size:1.05em}
#kidView .td-stage-card small{display:block;visibility:hidden;color:#314e5b;font-size:.85em}
#kidView .td-stage-card[data-spot="center"] small{visibility:visible}
#kidView .td-stage-card .td-stage-why{display:block;visibility:hidden;font-size:.82em;line-height:1.21;margin:.26em .1em 0;padding-top:.24em;border-top:1px solid var(--td-card-ink);color:#203c52;font-weight:650}
#kidView .td-stage-card[data-spot="center"] .td-stage-why{visibility:visible}
#kidView .td-stage-foot{position:relative;z-index:3;display:flex;flex-direction:column;flex:1.38 0 10.8em;min-height:10.8em;padding:1.68em .26em .16em;background:repeating-linear-gradient(0deg,#e2bd90 0,#e7c79d .51em,#c9a479 .56em,#ead0aa .59em,#ead0aa 1.07em,#d4af87 1.11em);border:1px solid #aa7447;border-radius:.5em;box-shadow:inset 0 .15em .34em #744f3659}
#kidView .td-library-floor{flex:1;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:.07em .55em}
#kidView .td-library-table{position:relative;isolation:isolate;min-width:0;min-height:0}
#kidView .td-library-table::before,#kidView .td-library-table::after{content:"";position:absolute;width:22%;height:14%;top:30%;background:#44717a;border:1px solid #315763;border-radius:.2em;box-shadow:0 .08em .08em #493c4377;z-index:0}
#kidView .td-library-table::before{left:1%}
#kidView .td-library-table::after{right:1%}
#kidView .td-library-seat-chair{position:absolute;z-index:0;left:28%;right:28%;top:49%;height:38%;box-sizing:border-box;border:1px solid #183f50;border-radius:35% 35% 30% 30%;background:linear-gradient(135deg,#86b0b2,#537e87 70%);box-shadow:inset 0 .11em .08em #d2ede760,0 .15em 0 #51423977}
#kidView .td-library-seat-chair::after{content:"";position:absolute;left:-7%;right:-7%;bottom:-8%;height:36%;border:1px solid #223c42;border-radius:30% 30% 48% 48%;background:#416b75;box-shadow:inset 0 .09em 0 #8bb5b8}
#kidView .td-library-seat-chair::before{content:"";position:absolute;inset:13% 15% 26%;border:1px solid #b8d6cd;border-radius:40%;opacity:.7}
#kidView .td-library-top{position:absolute;z-index:1;top:8%;left:10%;right:10%;height:49%;display:grid;place-items:center;color:#583823;background:linear-gradient(125deg,#f7dcae,#c98b58);border:1px solid #875532;border-radius:.36em;box-shadow:inset 0 1px 0 #fff5da,0 .15em .11em #8758378a}
#kidView .td-library-table-number{position:absolute;left:.18em;top:.1em;font:850 .52em system-ui;color:#613c29}
#kidView .td-library-activity{font-size:.93em;line-height:1}
#kidView .td-library-entry{visibility:hidden;align-self:center;margin:.08em 0 0;text-align:center;font:780 .55em/1.1 system-ui;padding:.16em .3em;border:1px solid #7a7471;border-top:0;border-radius:0 0 .18em .18em;background:#daebec;color:#364c58;white-space:nowrap}
#kidView .td-stage-seat{position:absolute;z-index:2;top:36%;left:10%;right:10%;display:flex;flex-direction:column;align-items:center;min-width:0;text-align:center;gap:0;font:700 .6em/1.02 system-ui;color:#243644}
#kidView .td-stage-seat.td-library-arriving{animation:tdLibraryEnter 3.1s linear both;animation-delay:var(--td-entrance,0s);z-index:5}
#kidView .td-stage-seat.td-library-leaving{animation:tdLibraryLeave 3.2s linear both;z-index:5}
#kidView .td-library-table .td-stage-seat{top:calc(66% - 1.22em);bottom:auto}
#kidView .td-library-table .td-stage-pet{transform:scaleX(var(--td-face,1));transform-origin:50% 90%}
#kidView .td-library-table .td-stage-pose{animation:tdPetBreathe 3.2s ease-in-out infinite}
#kidView .td-library-arriving .td-stage-pose,#kidView .td-library-leaving .td-stage-pose{animation:tdPetBob .34s ease-in-out infinite!important;animation-delay:0s}
#kidView .td-library-table .td-stage-seat strong{display:none}
#kidView .td-library-top .td-library-activity{margin-bottom:1.05em}
#kidView .td-library-top.td-lib-2line .td-library-activity{margin-bottom:1.75em}
#kidView .td-lib-nametag{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;bottom:.22em;max-width:96%;box-sizing:border-box;white-space:normal;text-align:center;overflow-wrap:normal;word-break:normal;hyphens:none;font:850 .56em/1.08 system-ui;color:#1f3550;background:#fff;border:1px solid #6b7f99;border-top:.32em solid #d9534f;border-radius:.3em;padding:.05em .5em .1em;box-shadow:0 .1em .12em #5a3a2255}
#kidView .td-library-table .td-stage-seat strong.td-unused{position:relative;z-index:1;margin-top:.45em;background:#fffaf0e6;border-radius:.6em;padding:0 .35em;box-shadow:0 .05em .1em #5a3a2240}
#kidView .td-library-activity{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.06em}
#kidView .td-lib-em{font-size:1.6em;line-height:1;filter:drop-shadow(0 .06em .04em #5a3a2280)}
#kidView .td-lib-tag{font:850 .47em/1.05 system-ui;color:#4a2f1d;background:#fffaf0;border:1px solid #9a6a45;border-radius:.6em;padding:.06em .38em;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#kidView .td-lib-picked{animation:tdLibPick .5s ease-out both}
#kidView .td-library-seated .td-stage-traveler{animation:tdLibrarySit .55s ease-out both}
#kidView .td-library-leaving .td-stage-traveler{animation:tdLibraryStand .45s ease-out both}
#kidView .td-stage-seat strong{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:100%;font-weight:850}
#kidView .td-stage-do{display:none}
#kidView .td-stage-pet{position:relative;display:inline-flex;align-items:flex-end;justify-content:center;width:100%;height:2.44em;max-height:63px;line-height:1;filter:drop-shadow(0 2px 1px #392a3e50)}
#kidView .td-stage-traveler{width:90%;display:flex;justify-content:center}
#kidView .td-stage-seat:nth-child(2) .td-stage-traveler{--td-stroll:-23%;animation-delay:-3s}
#kidView .td-stage-seat:nth-child(3) .td-stage-traveler{--td-stroll:34%;animation-delay:-6s}
#kidView .td-stage-pose{display:flex;justify-content:center;width:100%;transform-origin:50% 94%;animation:tdStageIdle 3.4s ease-in-out infinite}
#kidView .td-stage-seat:nth-child(2) .td-stage-pose{animation-delay:-1.1s}
#kidView .td-stage-seat:nth-child(3) .td-stage-pose{animation-delay:-2.2s}
#kidView .td-stage-seat .td-stage-pose.td-stage-hop{animation:tdStageHop .46s ease-out both;animation-delay:0s}
#kidView .td-stage-pet i{font-style:normal;font-size:2.4em;line-height:1;display:block}
#kidView .td-stage-pet i img{display:block;width:1.2em;max-width:52px;height:auto;object-fit:contain}
#kidView .td-stage-bubble{position:absolute;z-index:6;top:.17em;left:7%;right:7%;box-sizing:border-box;min-height:1.7em;display:grid;align-items:center;padding:.16em .34em;background:#fffdfa;color:#263953;border:1px solid #798ea3;border-radius:.65em;box-shadow:0 .15em .24em #58556a35;font:750 .78em/1.13 system-ui;text-align:center}
#kidView .td-stage-bubble::after{content:"";position:absolute;top:100%;left:16%;width:0;height:0;border:5px solid transparent;border-top-color:#798ea3}
#kidView .td-stage-bubble[data-table="2"]::after,#kidView .td-stage-bubble[data-table="4"]::after{left:76%}
#kidView .td-stage-bubble[style*="--td-tip"]::after{left:var(--td-tip)}
#kidView .td-stage-bubble.td-tip-up::after{top:auto;bottom:100%;border-top-color:transparent;border-bottom-color:#798ea3}
#kidView .td-stage-pet svg{display:block;width:100%;height:100%;max-width:84px;overflow:visible}
#kidView .td-stage-pet.enter{animation:tdBookmarkEntrance .95s ease-out both;animation-delay:var(--td-entrance,0s)}
#kidView .td-stage-do.td-stage-picked{animation:tdBookmarkPick 2.8s ease-in-out infinite}
#kidView .td-stage-koda .hk-stand,#kidView .td-stage-koda .hk-eye-shut,#kidView .td-stage-koda .hk-tongue,#kidView .td-stage-koda .hk-howl-mouth,#kidView .td-stage-koda .hk-acc{display:none}
#kidView .td-stage-koda .hk-winter{display:inline}
#kidView .td-stage-koda .hk-paw{fill:#38bdf8}
#kidView .td-stage-list-open{min-height:0;overflow:auto}
#kidView .td-stage-list-open li small{display:block!important}
#kidView .td-stage-cue{color:#38516a;font-size:.76em;padding:.3em}
#kidView .td-library-seated .td-stage-traveler{transform:translateY(.08em) scaleY(.93);transform-origin:50% 90%}
#kidView .td-library-arriving .td-stage-pose,#kidView .td-library-leaving .td-stage-pose{animation:tdLibrarySteps .34s ease-in-out infinite;animation-delay:0s}
@keyframes tdLibraryEnter{
 0%{transform:translate(var(--td-library-walk-x),var(--td-library-walk-y));opacity:1}
 30%{transform:translate(var(--td-library-walk-x),var(--td-library-door-y,65%))}
 62%{transform:translate(var(--td-library-side,60%),0)}
 74%{transform:translate(var(--td-library-side,60%),0)}
 94%{transform:translate(0,0)}
 100%{transform:none;opacity:1}
}
@keyframes tdLibraryLeave{
 0%,14%{transform:none;opacity:1}
 32%{transform:translate(var(--td-library-side,60%),0)}
 62%{transform:translate(var(--td-library-walk-x),var(--td-library-door-y,65%))}
 100%{transform:translate(var(--td-library-walk-x),var(--td-library-walk-y));opacity:1}
}
@keyframes tdLibrarySit{0%{transform:translateY(-.14em)}55%{transform:translateY(.2em) scale(1.07,.84)}100%{transform:translateY(.08em) scaleY(.93)}}
@keyframes tdLibraryStand{0%{transform:translateY(.08em) scaleY(.93)}45%{transform:translateY(-.28em) scale(.96,1.06)}100%{transform:none}}
@keyframes tdPetBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-12%)}}
@keyframes tdPetBreathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.03,.96)}}
@keyframes tdLibPick{0%{transform:scale(.4);opacity:0}70%{transform:scale(1.15);opacity:1}100%{transform:none}}
@keyframes tdLibrarySteps{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-.15em) rotate(2deg)}}
@keyframes tdStageIdle{0%,100%{transform:scale(1) rotate(0)}48%{transform:translateY(-1px) scale(1.024,.982) rotate(-2deg)}72%{transform:scale(.993,1.013) rotate(1deg)}}
@keyframes tdStageHop{0%,100%{transform:none}17%{transform:scale(1.08,.89)}51%{transform:translateY(-.5em) rotate(-5deg) scale(.96,1.05)}78%{transform:translateY(-.16em) rotate(3deg)}}
@keyframes tdStageStroll{0%,100%{transform:translateX(calc(-.45 * var(--td-stroll)))}25%{transform:translateX(var(--td-stroll))}48%,63%{transform:translateX(calc(.22 * var(--td-stroll)))}82%{transform:translateX(calc(-.7 * var(--td-stroll)))}}
@keyframes tdBookmarkEntrance{0%{transform:translateX(-1.3em) translateY(.25em);opacity:0}58%{opacity:1;transform:translateX(-.23em) translateY(-.22em)}100%{opacity:1;transform:none}}
@keyframes tdBookmarkPick{0%,100%{transform:none}50%{transform:translateY(-.09em)}}
@media(min-height:700px){#kidView .td-stage-bookmark-paper{min-height:5em}}
/* 12-17: Class View's reduce-motion rule (#kidView * {animation:none!important}) froze the pets on the board; these
   !important copies (more specific) keep the stage moving, same as the traffic light. */
#kidView .td-pet-stage .td-stage-seat.td-library-arriving{animation:tdLibraryEnter 3.1s linear both!important;animation-delay:var(--td-entrance,0s)!important}
#kidView .td-pet-stage .td-stage-seat.td-library-leaving{animation:tdLibraryLeave 3.2s linear both!important}
#kidView .td-pet-stage .td-library-seated .td-stage-traveler{animation:tdLibrarySit .55s ease-out both!important}
#kidView .td-pet-stage .td-library-leaving .td-stage-traveler{animation:tdLibraryStand .45s ease-out both!important}
#kidView .td-pet-stage .td-library-table .td-stage-pose{animation:tdPetBreathe 3.2s ease-in-out infinite!important}
#kidView .td-pet-stage .td-library-table .td-stage-pose.td-stage-hop{animation:tdStageHop .46s ease-out both!important}
#kidView .td-pet-stage .td-library-arriving .td-stage-pose,#kidView .td-pet-stage .td-library-leaving .td-stage-pose{animation:tdPetBob .34s ease-in-out infinite!important}
#kidView .td-pet-stage .td-lib-picked{animation:tdLibPick .5s ease-out both!important}
html.tab-hidden #kidView .td-pet-stage *{animation-play-state:paused!important}
`;
}
function tdLiteBoardCss(){return `
/* Deliberately static on the built-in display; leave schedule, timer and traffic cues intact. */
html.td-lite-board #wxFx,html.td-lite-board .td-board-sky,html.td-lite-board #td-ex-pet-depth{display:none!important}
html.td-lite-board #kidView #kvTicker .vt-run{animation:none!important;transform:none!important;will-change:auto!important}
html.td-lite-board #kidView :is(.mm,.mm-banner,.mm-tile,.mm-board,.ex-subj,.ex-side,.kv-card,.kv-dock-box){box-shadow:none!important;backdrop-filter:none!important}
html.td-lite-board #kidView :is(.td-mm-jar,.td-mm-jar *,.kv-dock-box svg [data-si],.kv-dock-box svg [data-si] *){animation:none!important}
html.td-lite-board #kidView .ex-dlist{max-height:100%;overflow:auto;overscroll-behavior:contain}
html.td-lite-board .td-lite-badge{flex:0 0 auto;align-self:center;font:750 .65em/1.25 system-ui;padding:.25em .5em;border-radius:.4em;background:#e7f2ff;color:#173458;white-space:nowrap}

/* Fit common 1080p split-screen panes; scroll only where expanded content needs room. */
@media screen and (max-width:1120px), screen and (max-height:720px){
  #kidView{--td-panel-gap:6px}
  #kidView :is(.kv-today,.kv-wkcard,.mm-ex,.ex-grid,.ex-subs,.ex-subj,.ex-side){min-inline-size:0}
  #kidView .ex-subs.td-focus>.td-focus-big>*{font-size:1.06em}
  #kidView .ex-subs>.ex-subj{min-height:0;overflow-y:auto;overscroll-behavior:contain}
  #kidView .ex-subs>.ex-subj :is(.ex-lt,.ex-tkt,.td-ex-more){flex-shrink:0;overflow-wrap:anywhere}
  #kidView .td-ex-more[open]>.td-ex-more-content{padding-block-start:.2em}
  html.td-lite-board #kidView .mm-ex :is(.ex-subj,.ex-side,.mm-banner){margin-inline:0}
}
@media screen and (max-width:650px) and (orientation:portrait){
  #kidView .kv-today:not(:has(> .kv-c-lemon.kv-span2)){
    grid-template-columns:repeat(2,minmax(0,1fr));
    grid-template-areas:"day day" "wx spec" "lunch lunch" "word word" "quote quote"
  }
  #kidView .td-ex-more>summary{min-block-size:36px}
  #kidView #td-drill-bar button{min-inline-size:36px;min-block-size:36px}
}
/* Compositor effects are decorative; hidden tabs and split-screen lite can keep timers running. */
html.tab-hidden #kidView :is(.td-cloud-shape,.td-sky-particles,.td-sky-particles *, .td-stage-pet,.td-stage-pet *){animation-play-state:paused!important}
html.td-lite-board #kidView .mm-ex :is(.mm-banner,.ex-subj,.ex-side){-webkit-backdrop-filter:none!important}
/* Foldable and phone Exit Tickets: no fixed board shrink on portrait or short handset landscape. */
@media screen and (max-width:1280px) and (orientation:portrait), screen and (max-width:860px) and (min-height:600px) and (max-aspect-ratio:5/4), screen and (max-width:1280px) and (min-height:600px) and (max-aspect-ratio:5/4) and (pointer:coarse), screen and (max-width:900px) and (max-height:500px){
  html #kidView #mmView>.mm.mm-ex{display:block!important;inset:0!important;width:100%!important;height:100%!important;max-width:100%;transform:none!important;overflow-x:hidden;overflow-y:auto!important;overscroll-behavior:contain;font-size:clamp(14px,2.2vw,18px)!important}
  #kidView #mmView .mm-ex .mm-banner{flex-wrap:wrap;gap:.35em .45em;padding:.4em .65em;min-width:0}
  #kidView #mmView .mm-ex .mm-hello{flex-basis:100%;font-size:1.45em;white-space:normal}
  #kidView #mmView .mm-ex .ex-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto!important;grid-auto-rows:auto;gap:.65em;padding:.55em .65em 1em;min-height:0;height:auto}
  #kidView #mmView .mm-ex .ex-side{overflow:visible;min-height:0;padding:.55em .65em}
  #kidView #mmView .mm-ex .ex-remind{height:auto;flex:none;align-self:start}
  #kidView #mmView .mm-ex .ex-remind h2{font-size:1em;margin:0}
  #kidView #mmView .mm-ex .ex-tl{--td-signal-size:clamp(1.8em,9vw,2.65em);display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;grid-auto-rows:auto;flex:none;min-height:0;height:auto;align-items:start;gap:.28em;padding:.4em .3em}
  #kidView #mmView .mm-ex .ex-tl>*{min-width:0;align-content:start;gap:.14em;padding:.05em}
  #kidView #mmView .mm-ex .ex-tl .ex-words{font-size:.78em!important;line-height:1.06;overflow-wrap:anywhere}
  #kidView #mmView .mm-ex .ex-tl .ex-words small{display:none}
  #kidView #mmView .mm-ex .ex-subs,#kidView #mmView .mm-ex .ex-subs.td-focus{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:none!important;grid-auto-rows:auto;gap:.55em;height:auto;overflow:visible}
  #kidView #mmView .mm-ex .ex-subs.td-focus>.td-focus-big{grid-column:1/-1!important;grid-row:auto!important;order:-1}
  #kidView #mmView .mm-ex .ex-subs.td-focus>:not(.td-focus-big){grid-column:auto!important;grid-row:auto!important}
  #kidView #mmView .mm-ex .ex-subs>.ex-subj{overflow:visible!important;min-height:0;height:auto;font-size:1em!important;padding:.48em .55em}
  #kidView #mmView .mm-ex .ex-subs>.ex-subj>*{font-size:1em}
  #kidView #mmView .mm-ex .ex-subj .mm-th{display:flex;flex-wrap:wrap;gap:.2em}
  #kidView #mmView .mm-ex .ex-subj .ex-lt{display:block;-webkit-line-clamp:unset;overflow-wrap:anywhere}
  #kidView #mmView .mm-ex .ex-tkt textarea{min-height:2.8em;max-height:none;height:auto;flex:none;line-height:1.25}
  #kidView #mmView .mm-ex .ex-done[data-td-all-choices]{height:auto;overflow:visible;flex:none;min-height:0}
  #kidView #mmView .mm-ex .ex-done>.td-pet-stage{min-height:31em;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(23em,1fr);gap:.55em;padding:.48em}
  #kidView #mmView .mm-ex .td-pet-stage .td-stage-deck{min-height:7.3em;margin-bottom:0}
  #kidView #mmView .mm-ex .td-pet-stage .td-stage-foot{--td-talk-lane:3.5em;min-height:23em;flex:none}
  #kidView #mmView .mm-ex .td-pet-stage .td-library-floor{min-height:16em}
  #kidView #mmView .mm-ex .td-stage-controls button{min-height:36px;padding:.35em .55em}
  #kidView #mmView .mm-ex .ex-done .ex-dlist.td-stage-list-open{flex:none;max-height:none!important;overflow:visible}
}
@media screen and (max-width:500px) and (orientation:portrait){
  #kidView #mmView .mm-ex .ex-subs,#kidView #mmView .mm-ex .ex-subs.td-focus{grid-template-columns:minmax(0,1fr)!important}
}
@media screen and (min-width:600px) and (max-width:1280px) and (orientation:portrait), screen and (min-width:650px) and (max-width:860px) and (min-height:600px) and (max-aspect-ratio:5/4), screen and (min-width:650px) and (max-width:1280px) and (min-height:600px) and (max-aspect-ratio:5/4) and (pointer:coarse), screen and (min-width:650px) and (max-width:900px) and (max-height:500px){
  #kidView #mmView .mm-ex .ex-tl .ex-words small{display:block;font-size:.74em}
  #kidView #mmView .mm-ex .ex-grid{grid-template-columns:minmax(0,1.08fr) minmax(0,1fr)!important;align-items:start}
  #kidView #mmView .mm-ex .ex-remind{grid-column:1/-1}
  #kidView #mmView .mm-ex .ex-subs,#kidView #mmView .mm-ex .ex-subs.td-focus{grid-column:1;grid-template-columns:minmax(0,1fr)!important}
  #kidView #mmView .mm-ex .ex-done{grid-column:2;align-self:start}
  #kidView #mmView .mm-ex .ex-done>.td-pet-stage{min-height:31em}
  #kidView #mmView .mm-ex .td-stage-deck .td-stage-card{width:94%}
}
@media screen and (min-width:600px) and (max-width:1280px) and (orientation:portrait) and (min-height:800px){
  #kidView #mmView .mm-ex .ex-done{position:sticky;top:.5em}
}
@media screen and (min-width:650px) and (max-width:900px) and (max-height:500px){
  #kidView #mmView .mm-ex .mm-hello{flex-basis:auto;white-space:nowrap;font-size:1.25em}
  #kidView #mmView .mm-ex .mm-date{flex:0 1 auto;white-space:normal;font-size:.85em}
  #kidView #mmView .mm-ex .mm-banner{gap:.25em .4em;padding:.35em .5em}
  #kidView #mmView .mm-ex .ex-tl{--td-signal-size:1.9em;padding:.32em .26em}
  #kidView #mmView .mm-ex .ex-tl .ex-words small{display:none}
}

`;}
function tdLunchMenus(){
  const menus={};
  function meetingTile(k,choices){
    const grid=document.querySelector('#kidView #mmView .td-mm-meeting .mm-grid');
    const husky=grid?.querySelector('.mm-husky'),col=husky?.parentElement;if(!col)return;
    let box=col.querySelector('.td-mm-feed-lunch');
    const provided=Array.from(col.children).some(e=>e!==box&&(e.matches('.td-mm-lunch,.kv-c-lunch')||e.matches('.mm-orange')&&/lunch/i.test(e.textContent)));
    if(provided){box?.remove();return;}
    const key=k+'|'+choices.join('|');
    if(box?.dataset.menu===key)return;
    if(!box){box=document.createElement('section');box.className='mm-tile mm-orange td-mm-lunch td-mm-feed-lunch';husky.after(box);}
    box.dataset.menu=key;
    const heading=document.createElement('h2');heading.textContent='🍔 Lunch';
    const body=document.createElement('div');body.className='mm-tb';
    if(choices.length){
      const ol=document.createElement('ul');ol.className='kv-lunch';ol.setAttribute('aria-label','Lunch choices');
      for(const choice of choices){const li=document.createElement('li');li.textContent=choice;ol.append(li);}
      body.append(ol);
    }else{
      const p=document.createElement('p');p.className='td-mm-lunch-empty';p.textContent='Menu not posted yet';body.append(p);
    }
    box.replaceChildren(heading,body);
  }
  function fill(){
    const k=tdClassroom.read().k, choices=menus[k]||[];
    meetingTile(k,choices);
    const rows=choices.length?[...document.querySelectorAll('#schedule li > .grow')]:[];
    for(const row of rows){
      if(!/^🍔\s*Lunch$/.test(row.textContent.trim()))continue;
      const s=document.createElement('small');s.style.display='block';
      s.textContent=choices.join(' · ');row.append(s);
    }
    for(const time of document.querySelectorAll('#kidView .kv-sched .kv-time')){
      if(time.textContent.trim()!=='12:35')continue;
      const row=time.parentElement.querySelector('.kv-what');
      if(!row||row.querySelector('.td-schedule-food'))continue;
      const label=row.textContent.trim();
      const existing=label.match(/^(.*?)\bLunch\s*·\s*(.+)$/i);
      const parts=existing?existing[2].split(/\s+·\s+/).map(x=>x.trim()).filter(Boolean):null;
      if(!parts&&(!choices.length||!/^🍔\s*Lunch$/.test(label)))continue;
      if(parts&&parts.length){
        if(row.querySelector('a,button,input,[role="button"]'))continue;
        // Keep any menu already supplied by the class schedule; the district feed is a fallback.
        row.replaceChildren(document.createTextNode(existing[1]+'Lunch'));
      }
      const food=document.createElement('span');food.className='td-schedule-food';food.setAttribute('role','list');food.setAttribute('aria-label','Lunch choices');
      for(const choice of parts?.length?parts:choices){
        const line=document.createElement('span');line.textContent=choice;line.setAttribute('role','listitem');food.append(line);
      }
      row.append(food);
    }
  }
  const href=new URL('lunch-menu.json',location.href);
  href.searchParams.set('day',new Date().toISOString().slice(0,10));
  const ready=fetch(href,{cache:'no-cache'}).then(r=>r.ok?r.json():{}).then(data=>{
    for(const [k,v] of Object.entries(data.days||{})){
      if(/^\d{4}-\d{2}-\d{2}$/.test(k)&&Array.isArray(v)&&v.length&&v.length<=8&&v.every(x=>typeof x==='string'&&x.trim()&&x.length<=150))menus[k]=v;
    }
    if(Object.keys(menus).length){
      const observe=()=>{
        let pending=false;
        const watch=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;fill();});};
        for(const id of ['schedule','kidView']){
          const el=document.getElementById(id);
          if(el)new MutationObserver(watch).observe(el,{childList:true,subtree:true});
        }
        document.getElementById('kidToggle')?.addEventListener('click',watch);
        fill();
      };
      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',observe,{once:true});
      else observe();
    }
  }).catch(()=>{});
  return {ready,get:k=>menus[k]||[]};
}
// Derive teacher-only video shortcuts from existing unit resources, without rewriting the uploads.
// All extracted charts and videos share the same readable card layout.
function tdSourceResourceCard(tag,title,source,kind){
  const card=document.createElement(tag);card.className='td-source-resource';card.dataset.kind=kind;
  if(tag==='button')card.type='button';
  const icon=document.createElement('span');icon.className='td-source-icon';icon.setAttribute('aria-hidden','true');
  icon.textContent=kind==='video'?'▶':kind==='reference'?'↗':'▤';
  const text=document.createElement('span');text.className='td-source-copy';
  const name=document.createElement('strong');name.className='td-source-title';name.textContent=title;
  const detail=document.createElement('span');detail.className='td-source-detail';detail.textContent=source;
  text.append(name,detail);card.append(icon,text);return card;
}
function tdSourceResourceCSS(){
  const sheet=document.createElement('style');
  sheet.textContent=`
.td-unit-video-auto,.td-slide-chart-auto{max-width:100%;min-width:0;box-sizing:border-box;overflow-wrap:break-word}
.td-book-panel .td-unit-video-auto .ac-unit,.td-book-panel .td-slide-chart-auto .ac-unit{display:block;min-width:0}
.td-book-panel .td-source-items{display:grid;grid-column:1/-1;width:100%;box-sizing:border-box;gap:.45rem;list-style:none;padding:0;margin:.45rem 0 .65rem}
.td-book-panel .td-source-items>li{min-width:0;margin:0;padding:0;list-style:none}
.td-book-panel .td-source-resource{box-sizing:border-box;width:100%;min-width:0;max-width:100%;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:.58rem;text-align:left;white-space:normal;margin:0;padding:.62rem .7rem;border:1px solid #d5bfdc;border-radius:.55rem;background:#fffcf8;color:#382857;line-height:1.35;font:inherit;text-decoration:none;cursor:pointer;min-height:2.55rem}
.td-book-panel .td-source-resource[data-kind=video]{border-color:#c7b1de;background:#fcf8ff}
.td-book-panel .td-source-resource:hover{border-color:#7851a3;background:#f5ecf8}
.td-book-panel .td-source-resource:focus-visible{outline:2px solid #68429c;outline-offset:2px}
.td-book-panel .td-source-resource:disabled{opacity:.62;cursor:wait}
.td-book-panel .td-source-icon{display:grid;place-items:center;border-radius:.3rem;width:1.4rem;height:1.4rem;background:#eee0f7;color:#522d85;font-size:.72rem;line-height:1}
.td-book-panel .td-source-copy{display:block;min-width:0;overflow-wrap:anywhere}
.td-book-panel .td-source-title{display:block;font-size:.88rem;font-weight:750;line-height:1.28;color:#3a2467}
.td-book-panel .td-source-detail{display:block;font-size:.76rem;line-height:1.35;color:#534764;margin:.18rem 0 0;white-space:normal}
.td-book-panel .td-chart-references>div{margin:.4rem 0}
.td-book-panel .td-video-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,10rem),1fr));align-items:stretch;gap:.55rem}
.td-book-panel .td-video-grid>li{display:block;min-width:0}
.td-book-panel .td-video-grid .td-video-tile{display:flex;flex-direction:column;align-items:stretch;height:100%;gap:0;padding:0;overflow:hidden;border-radius:.65rem;box-shadow:0 2px 3px #58477d18}
.td-video-tile .td-video-art{display:grid;place-items:center;aspect-ratio:16/9;min-width:0;overflow:hidden;position:relative;background:linear-gradient(145deg,#e6d4f6,#f6e8d7);color:#583582}
.td-video-art img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain;background:#201b2c}
.td-video-play-mark{position:relative;z-index:1;background:#34244d;box-shadow:0 1px 3px #17112169;border-radius:50%;width:2.2rem;height:2.2rem;display:grid;place-items:center;color:#fff;font-size:1rem}
.td-video-art-label{position:absolute;bottom:.35rem;right:.38rem;background:#fffcf7;border-radius:.25rem;padding:.16rem .32rem;font-size:.68rem;line-height:1.2;font-weight:750}
.td-book-panel .td-video-tile .td-source-copy{padding:.55rem .58rem .64rem}
.td-book-panel .td-video-tile .td-source-title{font-size:.86rem;line-height:1.28}
.td-book-panel .td-video-tile .td-source-detail{font-size:.72rem;line-height:1.25}
.td-anchor-idea{position:relative;isolation:isolate;min-width:0;overflow:hidden;margin:.6rem 0 .95rem;padding:.85rem .72rem 1rem;border:1px solid #ccbbe2;border-radius:1.18rem;background:linear-gradient(135deg,#f6ecff,#fff4e7 60%,#e5f8ef);color:#38244d}
.td-idea-shapes{position:absolute;inset:0;z-index:-1;pointer-events:none}
.td-idea-shapes span{position:absolute;line-height:1;font-size:1.85rem;font-weight:800;color:#ae8bc9}
.td-idea-shapes span:nth-child(1){right:.5rem;top:.3rem;color:#b387d3}.td-idea-shapes span:nth-child(2){right:3.1rem;top:.55rem;color:#cd8b77}.td-idea-shapes span:nth-child(3){left:.3rem;bottom:.35rem;color:#c98d9d}.td-idea-shapes span:nth-child(4){right:.52rem;bottom:.45rem;color:#77ae9c}
.td-anchor-idea .td-idea-kicker{display:inline-block;margin-right:2.55rem;padding:.22rem .58rem;border-radius:999px;background:#e8d7fb;color:#48286b;font-size:.83rem;font-weight:800}
.td-anchor-idea .td-idea-choice{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem;margin:.45rem 0;font-size:.77rem;font-weight:700;color:#442c58}
.td-anchor-idea .td-idea-choice select{max-width:100%;min-width:0;flex:1 1 11rem;background:#fff8fe;color:#38244d;border:1px solid #b6a1c9;border-radius:.35rem;padding:.28rem}
.td-anchor-idea .td-idea-code{color:#503565;font-weight:750}
.td-anchor-idea h4{margin:.2rem 0 .62rem;font-size:1.06rem;line-height:1.2;color:#342044}
.td-idea-bubbles{display:grid;gap:.85rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,9.8rem),1fr));padding:0 .2rem .35rem;align-items:start}
.td-idea-bubble{position:relative;min-width:0;padding:.6rem .63rem;border:1px solid #c8b1e2;border-radius:1.2rem 1rem 1.22rem .85rem;background:#ecdefb;color:#3b2850;overflow-wrap:anywhere;line-height:1.33;font-size:.8rem}
.td-idea-bubble:nth-child(2){background:#ffe3d6;border-color:#e5b09c;border-radius:.95rem 1.25rem .8rem 1.2rem}
.td-idea-bubble:nth-child(3){background:#dff3e8;border-color:#a0cdb7;border-radius:1.25rem .9rem 1.2rem 1rem}
.td-idea-bubble b,.td-idea-bubble span{display:block}
.td-idea-bubble b{margin-bottom:.2rem;font-size:.85rem}
.td-idea-bubble:after,.td-idea-bubble:before{content:"";position:absolute;width:.34rem;height:.34rem;border-radius:50%;left:1.05rem;bottom:-.4rem;background:inherit;border:inherit}
.td-idea-bubble:before{width:.19rem;height:.19rem;left:.7rem;bottom:-.61rem}
.td-scene-reading-copy{margin:0 auto .7rem;max-width:45rem;border:1px solid #d7c6e5;background:#fffaf7;color:#37274c;border-radius:.8rem;padding:.85rem;line-height:1.45}
.td-scene-reading-copy>small{display:block;margin:0 0 .55rem;font-weight:750;color:#5a3975}
.td-scene-reading-copy section{padding:.52rem .7rem;margin:.38rem 0;border-radius:.65rem;background:#f2e6fb}
.td-scene-reading-copy section:nth-of-type(2){background:#fff0df}.td-scene-reading-copy section:nth-of-type(3){background:#e5f5ea}.td-scene-reading-copy section:nth-of-type(4){background:#f9e5ee}
.td-scene-reading-copy h4{margin:0 0 .24rem;color:#3e275a;font-size:1.02rem}
.td-scene-reading-copy p,.td-scene-reading-copy li{font-size:1rem;margin:.1rem 0}
.td-scene-reading-copy ol{margin:.25rem 0;padding-left:1.6rem}
.td-scene-original{max-width:45rem;margin:.6rem auto 0}
.td-scene-original summary{font-size:.85rem;font-weight:700;cursor:pointer}
`;
  document.head.append(sheet);
}

function tdUnitVideoTools() {
  const videoExt=/\.(mp4|m4v|webm|mov|ogv)(?:[?#]|$)/i;
  const linkRx=/https?:\/\/[^\s<>"']+/gi;
  function videoLink(value,known=false) {
    let u;try{u=new URL(String(value||'').replace(/[),.;\]}]+$/,''));}catch(_){return null;}
    if(!/^https?:$/.test(u.protocol)||u.username||u.password)return null;
    const h=u.hostname.toLowerCase(), p=u.pathname, parts=p.split('/').filter(Boolean);
    const yt=/^(?:www\.|m\.)?youtube\.com$|^(?:www\.)?youtube-nocookie\.com$/.test(h)
      ? (p==='/watch'?u.searchParams.get('v'):/^(embed|shorts|live)$/.test(parts[0])?parts[1]:null)
      : h==='youtu.be'?parts[0]:null;
    if(yt&&/^[\w-]{11}$/.test(yt))return {key:'yt:'+yt,url:'https://www.youtube.com/watch?v='+yt+(u.searchParams.has('t')?'&t='+encodeURIComponent(u.searchParams.get('t')):''),label:'YouTube video'};
    const vm=/^(?:www\.|player\.)?vimeo\.com$/.test(h)&&parts.find(a=>/^\d+$/.test(a));
    if(vm)return {key:'vimeo:'+vm,url:u.href,label:'Vimeo video'};
    const dr=h==='drive.google.com'&&(p.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1]||u.searchParams.get('id'));
    if(dr&&known)return {key:'drive:'+dr,url:u.href,label:'Drive video'};
    if(/^(?:www\.)?loom\.com$/.test(h)&&/^\/(share|embed)\/[a-f0-9]+/i.test(p))return {key:'loom:'+parts[1],url:u.href,label:'Loom video'};
    if(known||videoExt.test(p))return {key:u.href,url:u.href,label:'Video'};
    return null;
  }
  // Benchmark's Clever links do not distinguish videos from books in the URL.
  // Only classify one when the accompanying PowerPoint speaker note explicitly identifies it.
  function benchmarkOpener(value){
    try{
      const u=new URL(value);
      if(u.protocol!=='https:'||u.username||u.password||u.port||!/^(?:[a-z0-9-]+\.)?benchmarkuniverse\.com$/i.test(u.hostname)||
         !/^\/clever\/[a-z0-9_-]+\/X\d+\/?$/i.test(u.pathname))return null;
      return {key:u.href,url:u.href,label:'Unit Opener Video · Benchmark'};
    }catch(_){return null;}
  }
  const fromText=t=>String(t||'').match(linkRx)||[];
  const vars=(f,o,n)=>f.slice(o,o+n).arrayBuffer();
  async function zip(file) {
    const tail=Math.min(file.size,65557), b=new DataView(await vars(file,file.size-tail,tail));
    let e=tail-22;
    while(e>=0&&(b.getUint32(e,true)!==0x06054b50||e+22+b.getUint16(e+20,true)!==tail))e--;
    if(e<0)throw Error('Invalid Office file');
    const size=b.getUint32(e+12,true), off=b.getUint32(e+16,true), entries=b.getUint16(e+10,true);
    if(size>8e6||off+size>file.size||entries>12000)throw Error('Office file exceeds scan limits');
    const c=new DataView(await vars(file,off,size)), dec=new TextDecoder(), files=new Map();
    for(let i=0,j=0;j<entries;j++){
      if(i+46>size||c.getUint32(i,true)!==0x02014b50)throw Error('Invalid Office file directory');
      const n=c.getUint16(i+28,true), x=c.getUint16(i+30,true), m=c.getUint16(i+32,true);
      if(i+46+n+x+m>size)throw Error('Invalid Office file directory');
      const name=dec.decode(new Uint8Array(c.buffer,i+46,n));
      files.set(name,{method:c.getUint16(i+10,true),length:c.getUint32(i+24,true),compressed:c.getUint32(i+20,true),pos:c.getUint32(i+42,true)});
      i+=46+n+x+m;
    }
    async function read(name,max=1e6) {
      const x=files.get(name);
      if(!x||x.length>max||x.pos+30>file.size)return null;
      const h=new DataView(await vars(file,x.pos,30));
      if(h.getUint32(0,true)!==0x04034b50)throw Error('Invalid Office file member');
      const a=x.pos+30+h.getUint16(26,true)+h.getUint16(28,true);
      if(a+x.compressed>file.size)throw Error('Truncated Office file');
      const blob=file.slice(a,a+x.compressed);
      if(x.method===0){if(blob.size>max)throw Error('Office file member too large');return blob;}
      if(x.method!==8||typeof DecompressionStream!=='function')throw Error('Office compression unavailable in this browser');
      const reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), chunks=[];
      let total=0;
      for(;;){
        const r=await reader.read();if(r.done)break;
        total+=r.value.length;if(total>max){await reader.cancel();throw Error('Office file member too large');}
        chunks.push(r.value);
      }
      return new Blob(chunks);
    }
    return {files,read};
  }
  const pause=()=>new Promise(ok=>setTimeout(ok,0));
  function timed(work,ms,cancel){
    let timer;
    const alarm=new Promise((_,fail)=>{timer=setTimeout(()=>{fail(Error('Scan timed out'));cancel?.();},ms);});
    return Promise.race([work,alarm]).finally(()=>clearTimeout(timer));
  }
  function xml(t){return new DOMParser().parseFromString(t,'application/xml');}
  async function office(file) {
    const z=await zip(file), out=[], found=new Set();
    const rels=[...z.files.keys()].filter(n=>/^ppt\/(slides|notesSlides)\/_rels\/(slide|notesSlide)\d+\.xml\.rels$|^word\/_rels\/document\.xml\.rels$/i.test(n));
    function add(v){if(v&&!found.has(v.key)){found.add(v.key);out.push(v);}}
    for(const name of rels.slice(0,600)){
      const f=await z.read(name);if(!f)continue;
      const doc=xml(await f.text()), isPpt=name.startsWith('ppt/');
      const slide=Number(name.match(/(\d+)\.xml\.rels$/)?.[1])||null;
      const relationships=[...doc.getElementsByTagNameNS('*','Relationship')];
      if(isPpt&&name.startsWith('ppt/notesSlides/')&&slide){
        const candidates=relationships.filter(r=>r.getAttribute('TargetMode')==='External')
          .map(r=>({rel:r.getAttribute('Id'),video:benchmarkOpener(r.getAttribute('Target'))}))
          .filter(x=>x.video);
        if(candidates.length===1){
          const note=await z.read('ppt/notesSlides/notesSlide'+slide+'.xml');
          if(note){
            const nd=xml(await note.text());
            const noteText=[...nd.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join(' ');
            const onNote=[...nd.getElementsByTagNameNS('*','hlinkClick')].some(a=>
              [...a.attributes].some(x=>x.localName==='id'&&x.value===candidates[0].rel));
            if(onNote&&/\bunit\s+opener\s+video\b/i.test(noteText)&&/\b(?:play|video|multimedia)\b/i.test(noteText))
              add({...candidates[0].video,page:slide});
          }
        }
      }
      for(const r of relationships){
        const target=r.getAttribute('Target')||'', kind=r.getAttribute('Type')||'';
        const known=/\/(video|media)$/i.test(kind);
        if(r.getAttribute('TargetMode')==='External'||/^https?:\/\//i.test(target)){
          const v=videoLink(target,known);if(v)add({...v,page:slide});
        } else if(known&&isPpt&&/^\.\.\/media\/[\w. -]+$/.test(target)&&videoExt.test(target)){
          const path='ppt/'+target.slice(3);
          if(z.files.has(path))add({key:'media:'+path,media:path,label:'Embedded video',page:slide});
        }
      }
    }
    // Also recognize a URL typed as text rather than inserted as a hyperlink.
    const pages=[...z.files.keys()].filter(n=>/^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$|^word\/document\.xml$/i.test(n)).slice(0,600);
    for(let i=0;i<pages.length;i++){
      const n=pages[i], f=await z.read(n);if(!f)continue;
      const doc=xml(await f.text()), page=Number(n.match(/(\d+)\.xml$/)?.[1])||null;
      const paras=doc.getElementsByTagNameNS('*','p');
      for(const p of paras){
        const runs=[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent);
        for(const raw of fromText(runs.join(''))) {const v=videoLink(raw);if(v)add({...v,page});}
      }
      if(i%12===0)await pause();
    }
    return out;
  }
  async function pdf(file,getPdf) {
    const lib=await timed(getPdf(),6500), task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
    const out=[], seen=new Set();
    try{
      await timed((async()=>{
      const d=await task.promise;
      for(let page=1;page<=Math.min(d.numPages,500);page++){
        const p=await d.getPage(page);
        const ann=await p.getAnnotations();
        const txt=await p.getTextContent();
        // Join runs within a line so PDFs that split a URL into several pieces still work.
        const lines=[];let line='';
        for(const it of txt.items){line+=it.str||'';if(it.hasEOL){lines.push(line);line='';}}
        if(line)lines.push(line);
        const links=[...ann.map(a=>a.url).filter(Boolean),...lines.flatMap(fromText)];
        for(const raw of links){
          const v=videoLink(raw);if(v&&!seen.has(v.key)){seen.add(v.key);out.push({...v,page});}
        }
        p.cleanup();
        if(page%8===0)await pause();
      }
      })(),9000);
    } finally {task.destroy().catch(()=>{});}
    return out;
  }
  const specs={reading:['reading'],writing:['writing'],math:['math'],va:['va']};
  const cache=new Map(), sessions=new WeakMap();
  let working=false, again=false, timer;
  function sourceList(subj) {
    if(!specs[subj]||typeof data==='undefined')return [];
    const sources=[];
    const add=(x,pre)=>{
      if(!x?.id||!/^U\d+$/.test(x.unit||''))return;
      const id=pre+x.id, name=String(x.name||x.title||'').slice(0,220);
      const ext=(name.match(/\.(pptx|ppsx|potx|docx|pdf|txt)(?:$|[?#])/i)||[])[1]?.toLowerCase()
        || (/pdf/i.test(x.type||'')?'pdf':'');
      const upload=!!x.file;
      const key=JSON.stringify([id,x.unit,name,x.at||0,x.up||0,x.url||'']);
      if(upload||x.url)sources.push({id,unit:x.unit,name,title:x.title||name.replace(/\.[^.]+$/,'')||'Unit resource',ext,upload,url:x.url||'',key});
    };
    (data.slideshows||[]).filter(x=>x.subj===subj).forEach(x=>add(x,'ss-'));
    ((data.manuals||{})[subj]||[]).forEach(x=>add(x,'tm-'));
    return sources;
  }
  function noteRows(subj) {
    const out=[];
    if(typeof acUnitNow!=='function')return out;
    for(const [day,note] of Object.entries(data[subj]||{})){
      if(typeof note!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))continue;
      const unit=acUnitNow(subj,day);if(!unit)continue;
      for(const raw of fromText(note)){const v=videoLink(raw);if(v)out.push({...v,unit,title:'Lesson notes · '+day});}
    }
    return out;
  }
  async function blobFor(s) {
    let b=await timed(inboxGet(s.id),5000).catch(()=>null);
    if(!b&&window.cloudFile){
      b=await timed(window.cloudFile.get(s.id),8500).catch(()=>null);
      if(b)await timed(inboxPut(s.id,b),3500).catch(()=>{});
    }
    return b;
  }
  async function scan(s) {
    if(!s.upload){
      const direct=videoLink(s.url);
      return {videos:direct?[direct]:[],unsupported:!direct};
    }
    if(!/^(pptx|ppsx|potx|docx|pdf|txt)$/.test(s.ext||''))return {videos:[],unsupported:true};
    const storeId=(/^(pptx|ppsx|potx)$/.test(s.ext)?'td-video-index-v2:':'td-video-index-v1:')+s.id;
    try{
      const old=await timed(inboxGet(storeId),3000);
      if(old){const j=JSON.parse(await old.text());if(j.key===s.key&&Array.isArray(j.videos))return {videos:j.videos};}
    }catch(_){}
    const b=await blobFor(s);
    if(!b)return {videos:[],failed:true};
    let videos=[];
    if(s.ext==='pdf'){
      if(typeof pvPdfjs!=='function'||b.size>45e6)return {videos,unsupported:true};
      videos=await pdf(b,pvPdfjs);
    } else if(s.ext==='txt'){
      if(b.size>2e6)return {videos,unsupported:true};
      videos=fromText(await b.text()).map(x=>videoLink(x)).filter(Boolean);
    } else videos=await office(b);
    await timed(inboxPut(storeId,new Blob([JSON.stringify({key:s.key,videos})],{type:'application/json'})),2500).catch(()=>{});
    return {videos};
  }
  function el(tag,text,cls){
    const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;
  }
  const ytMeta=new Map(),ytTasks=[];
  let ytActive=0, ytObserver;
  function isYoutubeTimer(title){
    const t=String(title||'').toLowerCase().replace(/[–—-]/g,' ');
    if(!t||/\b(?:how (?:to|does|do|a|the)|tutorial|explained|lesson|build(?:ing)?|making|make your own|code a|code with)\b/.test(t))return false;
    if(/\b(?:classroom|study|visual|workout|break|pomodoro|focus)\s+(?:countdown\s+)?(?:timer|stopwatch)\b/.test(t))return true;
    const duration=/\b(?:\d+(?:[.:]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|sixty)\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)\b|\b\d{1,2}:\d{2}(?::\d{2})?\b/.test(t);
    if(duration&&/\b(?:timer|countdown|stopwatch)\b/.test(t))return true;
    return /^(?:[^\p{L}\p{N}]*)(?:timer\b|countdown(?:\s+timer)?\b|stopwatch\b)/u.test(t)
      && /\b(?:alarm|music|silent|no sound|timer|stopwatch)\b/.test(t);
  }
  function cachedYoutubeTitle(id){
    if(ytMeta.get(id)?.title)return ytMeta.get(id).title;
    try{
      const saved=JSON.parse(localStorage.getItem('td-yt-title:'+id)||'null');
      return typeof saved?.[1]==='string'&&Date.now()-saved[0]<2592000000?saved[1]:'';
    }catch(_){return '';}
  }
  function isPulledTimer(v){
    const id=/^yt:([\w-]{11})$/.exec(v.key||'')?.[1];
    return id&&isYoutubeTimer(cachedYoutubeTitle(id));
  }
  function titlesInView(){
    while(ytActive<3&&ytTasks.length){
      const item=ytTasks.shift();
      if(!item.nodes.some(n=>n.isConnected)){ytMeta.delete(item.id);continue;}
      ytActive++;
      const url=new URL('https://www.youtube.com/oembed');
      url.searchParams.set('url','https://www.youtube.com/watch?v='+item.id);
      url.searchParams.set('format','json');
      const controller=new AbortController();
      timed(fetch(url.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal})
        .then(r=>{if(!r.ok)throw Error('Title unavailable');return r.json();}),5500,()=>controller.abort())
        .then(m=>{
          const title=typeof m.title==='string'?m.title.trim().slice(0,260):'';
          if(!title||!/^youtube$/i.test(m.provider_name||''))throw Error('Title unavailable');
          item.title=title;
          const timer=isYoutubeTimer(title);
          for(const n of item.nodes)if(n.isConnected){if(timer)n.closest('.td-video-grid > li')?.remove();else n.textContent=title;}
          if(timer)queue();
          try{localStorage.setItem('td-yt-title:'+item.id,JSON.stringify([Date.now(),title]));}catch(_){}
        }).catch(()=>{}).finally(()=>{item.nodes=[];ytActive--;titlesInView();});
    }
  }
  function requestTitle(card,id){
    const n=card.querySelector('.td-source-title'), title=cachedYoutubeTitle(id);
    if(title){if(isYoutubeTimer(title)){n.closest('.td-video-grid > li')?.remove();queue();}else n.textContent=title;return;}
    let item=ytMeta.get(id);
    if(!item){item={id,nodes:[n]};ytMeta.set(id,item);ytTasks.push(item);titlesInView();}
    else if(item.title)n.textContent=item.title;
    else item.nodes.push(n);
  }
  function videoCard(tag,v,s,source){
    const id=/^yt:([\w-]{11})$/.exec(v.key||'')?.[1];
    const a=tdSourceResourceCard(tag,v.label,source,'video');a.classList.add('td-video-tile');
    const art=el('span',null,'td-video-art');art.setAttribute('aria-hidden','true');
    const mark=el('span','▶','td-video-play-mark');art.append(mark);
    if(id){
      const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
      img.addEventListener('error',()=>img.remove(),{once:true});
      img.src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';art.prepend(img);
      a.dataset.tdYouTube=id;
      if(typeof IntersectionObserver==='function'){
        if(!ytObserver)ytObserver=new IntersectionObserver(entries=>{
          for(const e of entries)if(e.isIntersecting){ytObserver.unobserve(e.target);requestTitle(e.target,e.target.dataset.tdYouTube);}
        },{rootMargin:'260px'});
        ytObserver.observe(a);
      }else queueMicrotask(()=>requestTitle(a,id));
    }else{
      art.append(el('span',v.media?'Embedded video':v.label.includes('Benchmark')?'Benchmark':'Video link','td-video-art-label'));
    }
    a.querySelector('.td-source-icon').replaceWith(art);return a;
  }
  function playable(v,s) {
    const source=s.title+(v.page?' · '+(s.ext==='pdf'?'page ':'slide ')+v.page:'');
    if(v.url){
      const a=videoCard('a',v,s,source);
      a.href=v.url;a.target='_blank';a.rel='noopener noreferrer';
      return a;
    }
    const a=videoCard('button',v,s,source);
    a.type='button';
    a.onclick=async()=>{
      a.disabled=true;
      let objectUrl, dialog;
      try {
        const b=await blobFor(s);if(!b)throw Error('missing file');
        const f=await (await zip(b)).read(v.media,100e6);if(!f)throw Error('unsupported file');
        const e=v.media.split('.').pop().toLowerCase();
        const type={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',ogv:'video/ogg'}[e];
        if(!type)throw Error('unsupported file');
        objectUrl=URL.createObjectURL(f.slice(0,f.size,type));
        dialog=el('dialog',null,'td-unit-video-player');
        const close=el('button','Close');close.type='button';close.onclick=()=>dialog.close();
        const video=el('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.src=objectUrl;
        video.addEventListener('error',()=>{if(dialog.open&&!dialog.querySelector('[role=status]')){const err=el('p','This browser can’t play that video format. Open the original slideshow to play it.');err.setAttribute('role','status');dialog.append(err);}});
        dialog.append(close,el('h3',s.title),video);
        dialog.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load();dialog.remove();URL.revokeObjectURL(objectUrl);},{once:true});
        document.body.append(dialog);dialog.showModal();
      }catch(_){dialog?.remove();if(objectUrl)URL.revokeObjectURL(objectUrl);alert('Could not load this embedded video. Open the original slideshow to play it.');}
      finally{a.disabled=false;}
    };
    return a;
  }
  function draw(sec,subj,sources) {
    const remaining=sources.filter(s=>!cache.has(s.key)).length;
    const checking=remaining>0;
    const kept=new Map(), wanted=new Map();
    const selectedUnit=sec.querySelector('[name=unit]')?.value;
    for(const x of data.unitVideos||[]){
      if(x.subj!==subj||!x.url)continue;
      const v=videoLink(x.url,true);if(v)kept.set(x.unit+'|'+v.key,true);
    }
    function add(v,s){
      if((selectedUnit&&v.unit!==selectedUnit)||isPulledTimer(v))return;
      const key=v.unit+'|'+(v.media?s.id+':':'')+v.key;
      if(!kept.has(key)&&!wanted.has(key)&&(!v.url||videoLink(v.url,true)))wanted.set(key,[v,s]);
    }
    for(const s of sources)for(const v of cache.get(s.key)?.videos||[])add({...v,unit:s.unit},s);
    for(const v of noteRows(subj))add(v,{title:v.title});
    const not= sources.some(s=>cache.get(s.key)?.unsupported);
    const fail=sources.some(s=>cache.get(s.key)?.failed);
    const sig=JSON.stringify([[...wanted].map(([key,[v,s]])=>[key,v.url,v.page,s.title]),remaining,not,fail]);
    const manualCount=sec.querySelectorAll('[data-uv-play]').length;
    const counter=sec.querySelector('summary .muted');
    if(counter&&counter.textContent!=='('+(manualCount+wanted.size)+')')counter.textContent='('+(manualCount+wanted.size)+')';
    let host=sec.querySelector('.td-unit-video-auto');
    if(host&&sessions.get(host)===sig)return;
    if(!host){host=el('section',null,'td-unit-video-auto');sec.append(host);}
    sessions.set(host,sig);
    const h=el('p',wanted.size?'From slideshows & unit plans ('+wanted.size+')':'From slideshows & unit plans','td-unit-video-head');
    const status=el('p',checking?'Checking unit resources ('+(sources.length-remaining)+' of '+sources.length+')…': wanted.size?'Updates when you add or remove a source.':'No additional videos found in the sources I could read.','muted');
    status.setAttribute('role','status');host.replaceChildren(h,status);
    const units=new Map();
    for(const [v,s] of wanted.values()){
      let list=units.get(v.unit);
      if(!list){
        const group=el('div',null,'ac-unit');
        group.dataset.tdResourceUnit=v.unit;group.hidden=!!sec.querySelector('[name=unit]')?.value&&sec.querySelector('[name=unit]').value!==v.unit;
        group.append(el('b',typeof acUnitName==='function'?acUnitName(subj,v.unit):v.unit));
        list=el('ul',null,'td-source-items td-video-grid');group.append(list);host.append(group);units.set(v.unit,list);
      }
      const li=el('li');li.append(playable(v,s));
      list.append(li);
    }
    if(not)host.append(el('p','Some linked or older files can’t be scanned here. Upload a PowerPoint or PDF copy, or add its video link above.','muted'));
    if(fail){
      const p=el('p','Some files couldn’t be read on this device. ','muted'), b=el('button','Check again','linkish');
      b.type='button';b.onclick=()=>{for(const s of sources)if(cache.get(s.key)?.failed)cache.delete(s.key);queue();};
      p.append(b);host.append(p);
    }
  }
  function visible(){
    if(document.hidden)return [];
    return [...document.querySelectorAll('details.uv-sec[open]')].filter(d=>d.getClientRects().length&&!d.closest('#kidView'));
  }
  async function run() {
    clearTimeout(timer);timer=null;
    if(working){again=true;return;}
    if(typeof data==='undefined'||typeof inboxGet!=='function')return;
    working=true;
    try{
      const views=visible().map(sec=>({sec,subj:sec.querySelector('[data-uv-subj]')?.dataset.uvSubj})).filter(x=>specs[x.subj]);
      for(const {sec,subj} of views){
        const sources=sourceList(subj);
        const cur=sec.querySelector('[name=unit]')?.value;
        sources.sort((a,b)=>Number(b.unit===cur)-Number(a.unit===cur));
        draw(sec,subj,sources);
        for(const s of sources){
          if(!sec.isConnected||!sec.open||!sec.getClientRects().length||document.hidden)break;
          if(!cache.has(s.key)){
            await scanOne(s);
            if(sec.isConnected)draw(sec,subj,sources);
          }
        }
      }
    } finally {working=false;if(again){again=false;queue();}}
  }
  function queue(){if(!timer)timer=setTimeout(()=>run().catch(()=>{}),220);}
  function install(){
    const style=el('style');
    style.textContent='.td-unit-video-auto{margin:.75rem 0 .2rem;padding:.65rem .85rem;border:1px solid currentColor;border-radius:.65rem}.td-unit-video-auto p{margin:.3rem 0;font-size:.85rem}.td-unit-video-head{font-weight:750}.td-unit-video-auto ul{margin:.35rem 0 .6rem;padding-left:1.15rem}.td-unit-video-auto li{margin:.3rem 0}.td-unit-video-auto li small{margin-inline-start:.45rem}.td-unit-video-player{max-width:min(90vw,1000px)}.td-unit-video-player video{display:block;width:min(82vw,900px);max-height:70vh}';
    document.head.append(style);
    document.addEventListener('toggle',e=>{if(e.target.matches?.('details')&&e.target.open&&visible().length)queue();},true);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue();});
    document.addEventListener('td:manual-unit',queue);
    document.addEventListener('td:resource-view',queue);
    for(const type of ['change','submit'])document.addEventListener(type,e=>{
      if(e.target.closest?.('.ss-form,.tm-form,[data-rday],[data-mday],[data-vday]')&&visible().length)queue();
    });
    const observer=new MutationObserver(records=>{
      if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.('.uv-sec,.ss-sec,.tm-more')||n.querySelector?.('.uv-sec,.ss-sec,.tm-more')))))queue();
    });
    observer.observe(document.body,{childList:true,subtree:true});
    queue();
  }
  const inFlight=new Map();
  function scanOne(source){
    if(cache.has(source.key))return Promise.resolve(cache.get(source.key));
    if(!inFlight.has(source.key)){
      inFlight.set(source.key,scan(source).catch(()=>({videos:[],failed:true})).then(result=>{
        cache.set(source.key,result);inFlight.delete(source.key);return result;
      }));
    }
    return inFlight.get(source.key);
  }
  function checkSource(source){
    if(cache.get(source.key)?.failed&&!inFlight.has(source.key))cache.delete(source.key);
    return scanOne(source);
  }
  return {install,batchSources:sourceList,checkSource,queue,videoLink,zip,office,pdf,timed,blobFor};
}

function tdInstallEnhancementGuides() {
  const isGuide=x=>!!x?.tdEnhancementGuide||/enhancement[\s_-]+guide|\bCEG\b/i.test((x?.title||'')+' '+(x?.name||''));
  function weekOf(x){
    return Number(((x.title||'')+' '+(x.name||'')).match(/\b(?:week|w)[\s_.-]*([1-9])\b/i)?.[1])||0;
  }
  function e(t,text,cls){
    const n=document.createElement(t);if(text)n.textContent=text;if(cls)n.className=cls;return n;
  }
  function mount(){
    const grid=document.querySelector('#readingCard .res-grid');
    if(!grid||typeof tmList!=='function'||typeof ANCHOR_SUBJ==='undefined')return;
    const k=ymd(new Date()), unit=typeof tdManualNav==='undefined'?acUnitNow('reading',k):tdManualNav.get('reading'), today=typeof CAL==='undefined'?null:CAL[k];
    const nowWeek=today?.unit===unit?Number(today.week)||0:0;
    let section=grid.querySelector('#td-enhancement-guides');
    if(!section){
      const wrap=e('div',null,'td-enhancement-box');
      section=e('details',null,'ac-sec');section.id='td-enhancement-guides';
      section.append(e('summary','📗 Reading & Writing Enhancement Guides'),e('div',null,'td-guide-body'));
      wrap.append(section);grid.append(wrap);
    }
    // This older desk callout only knew about the bundled PDFs and falsely reported missing guides.
    const old=grid.querySelector('.tm-ceg');if(old)old.hidden=true;
    const records=new Map();
    for(const x of tmList('reading').filter(isGuide)){
      if(!/^U\d+$/.test(x.unit||'')||!x.id)continue;
      const w=weekOf(x), group=x.unit+'|'+w, id=x.unit+'|'+x.id;
      records.set(id,{...x,w,group,label:tmName(x)});
    }
    const uploadedWeeks=new Set([...records.values()].filter(x=>x.w).map(x=>x.group));
    for(const f of typeof CEG_FILES==='undefined'?[]:CEG_FILES){
      const m=/^ceg-(U\d+)-W(\d+)\.pdf$/.exec(f);if(!m)continue;
      const [,u,w]=m;
      if(!uploadedWeeks.has(u+'|'+w))records.set(f,{unit:u,w:Number(w),builtIn:f,label:'Week '+w+' Enhancement Guide'});
    }
    const rows=[...records.values()].filter(x=>x.unit===unit).sort((a,b)=>a.w-b.w);
    const sig=JSON.stringify([unit,nowWeek,rows.map(x=>[x.id,x.builtIn,x.unit,x.label])]);
    const summary=section.querySelector('summary');
    if(section.dataset.tdGuideSignature===sig)return;
    section.dataset.tdGuideSignature=sig;
    summary.replaceChildren(document.createTextNode('📗 Reading & Writing Enhancement Guides '),e('span','('+rows.length+')','muted'));
    const b=section.querySelector('.td-guide-body');
    let main=b.querySelector('.td-guide-list');
    if(!main){main=e('div',null,'td-guide-list');b.append(main);}
    main.replaceChildren();
    const now=rows;
    function list(out,rs){
      let prev='';
      for(const x of rs){
        if(x.unit!==prev){out.append(e('p',acUnitName('reading',x.unit),'td-guide-unit'));prev=x.unit;}
        const row=e('div',null,'td-guide-row');
        const btn=e('button',x.label,'linkish ac-chip');btn.type='button';
        if(x.builtIn)btn.dataset.pdf=x.builtIn;else btn.dataset.tmOpen='reading:'+x.id;
        if(x.unit===unit&&nowWeek&&x.w===nowWeek)row.append(e('small','This week','td-guide-current'));
        row.append(btn);out.append(row);
      }
    }
    if(now.length)list(main,now);
    else main.append(e('p','No guides saved for '+(unit?acUnitName('reading',unit):'the current unit')+'.','muted'));
    let form=b.querySelector('form');
    if(!form){
      form=e('form',null,'tm-form td-guide-form');form.dataset.tmSubj='reading';form.dataset.tdGuide='';
      const sel=e('input');sel.name='unit';sel.type='hidden';sel.value=unit||'';
      const title=e('input');title.name='title';title.placeholder='Week and title (optional)';title.setAttribute('aria-label','Guide title');
      const url=e('input');url.name='url';url.type='url';url.placeholder='Or paste a guide link';url.setAttribute('aria-label','Guide link');
      const submit=e('button','➕ Add guide link');submit.type='submit';
      const upload=e('label','⬆️ Upload guides','ac-file'), file=e('input');file.type='file';file.name='file';file.hidden=true;file.multiple=true;file.accept='.pdf,.doc,.docx,.ppt,.pptx';upload.append(file);
      form.append(sel,title,url,submit,upload);b.prepend(form);
    }
    form.elements.namedItem('unit').value=unit||'';
    for(const control of form.querySelectorAll('button,input[type=file]'))control.disabled=!unit;
  }
  let pending;
  function schedule(){if(!pending)pending=setTimeout(()=>{pending=null;mount();},60);}
  const style=e('style');
  style.textContent='#readingCard .tm-ceg[hidden]{display:none!important}#td-enhancement-guides .td-guide-body{padding:.2em 0 .5em}#td-enhancement-guides .td-guide-form{display:flex;flex-wrap:wrap;gap:.4em;margin:.45em 0 .85em}#td-enhancement-guides .td-guide-form input:not([hidden]),#td-enhancement-guides .td-guide-form select{max-width:100%;min-width:0}#td-enhancement-guides .td-guide-unit{font-weight:750;margin:.65em 0 .25em}#td-enhancement-guides .td-guide-row{display:flex;align-items:center;gap:.4em;margin:.28em 0;flex-wrap:wrap}#td-enhancement-guides .td-guide-current{padding:.12em .43em;border-radius:.5em;background:#d8f0de;color:#17442c;font-weight:750}#td-enhancement-guides .td-guide-other{margin-top:.7em}#td-enhancement-guides .td-guide-other>summary{font-size:.86em}';
  document.head.append(style);
  const watch=new MutationObserver(rs=>{
    if(rs.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.('.tm-body,.tm-box,#readingCard,.res-grid')||n.querySelector?.('.tm-body,.tm-box,#readingCard,.res-grid')))))schedule();
  });
  watch.observe(document.body,{childList:true,subtree:true});
  document.addEventListener('change',a=>{if(a.target.matches?.('input[type=date]'))schedule();});
  document.addEventListener('td:manual-unit',a=>{if(a.detail?.subj==='reading')mount();});
  mount();
}

function tdTeacherManualNav() {
  const picks=Object.create(null), drafts=new Map(), names={reading:'Reading & Writing',math:'Math',va:'VA Studies'};
  const area='#readingCard .res-grid,#mathCard .res-grid,#vaCard .res-grid';
  const guide=x=>!!x?.tdEnhancementGuide||/enhancement[\s_-]+guide|\bCEG\b/i.test((x?.title||'')+' '+(x?.name||''));
  let pending;
  function units(s){return Object.keys(ANCHOR_SUBJ[s]?.units()||{});}
  function current(s){return acUnitNow(s,ymd(new Date()));}
  function get(s){if(s==='writing')s='reading';return units(s).includes(picks[s])?picks[s]:current(s);}
  function set(s,u){
    if(!units(s).includes(u))return false;
    if(u===current(s))delete picks[s];else picks[s]=u;
    return true;
  }
  function head(s,label){
    const all=units(s), c=get(s), i=all.indexOf(c), text=names[s]||label;
    const options=all.map(u=>'<option value="'+esc(u)+'"'+(u===c?' selected':'')+'>'+esc(acUnitName(s,u))+'</option>').join('');
    const button=(dir,icon,desc,disabled)=>'<button type="button" data-td-manual-step="'+dir+'" aria-label="'+esc(text+' · '+desc)+'" title="'+esc(desc)+'"'+(disabled?' disabled':'')+'>'+icon+'</button>';
    let benchmark='';
    if(s==='reading'&&typeof TM_BU_URL==='string'){
      // Preserve the original, branded Benchmark link, not a separate imitation.
      try {
        const native=document.createElement('template');
        native.innerHTML=tdNativeManualHTML(s,label||text);
        const expected=new URL(TM_BU_URL,document.baseURI);
        const links=[...native.content.querySelectorAll('a[href]')];
        const exact=links.filter(a=>a.href===expected.href);
        const branded=exact.find(a=>a.querySelector('img,svg,picture'))||exact[0];
        if(branded)benchmark=branded.outerHTML;
      } catch (_) {}
      if(!benchmark)benchmark='<a class="td-manual-benchmark" href="'+esc(TM_BU_URL)+'" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">📘</span> Benchmark Universe <span aria-hidden="true">↗</span></a>';
    }
    return '<div class="tm-head td-manual-head"><div class="td-manual-top"><div><strong>📘 Teacher Manual</strong> <small>'+esc(text)+'</small></div>'+benchmark+'</div>'+
      '<div class="td-manual-nav" data-td-manual-subj="'+esc(s)+'" role="group" aria-label="'+esc(text+' unit navigation')+'">'+
      button(-1,'‹','Previous unit',i<=0)+'<select aria-label="'+esc(text+' teacher manual unit')+'" data-td-manual-unit title="'+esc(c?acUnitName(s,c):'Choose a unit')+'">'+options+'</select>'+
      button(1,'›','Next unit',i<0||i>=all.length-1)+
      '<button type="button" data-td-manual-current title="Return to the scheduled unit"'+(c===current(s)?' disabled':'')+'>Current unit</button></div></div>';
  }
  function syncResources(){
    for(const zone of document.querySelectorAll(area)){
      for(const form of zone.querySelectorAll('form[data-ac-subj],form[data-uv-subj],form[data-ss-subj],form[data-sm-subj],form[data-vb-subj]')){
        const d=form.dataset, subj=d.acSubj||d.uvSubj||d.ssSubj||d.smSubj||d.vbSubj;
        const cur=get(subj);if(!cur)continue;
        const input=form.elements.namedItem('unit');
        if(d.vbSubj&&input&&input.value!==cur&&typeof vbTeacherHTML==='function'){
          const words=form.elements.namedItem('words'), old=input.value;
          if(words&&old){
            const last=subj+'|'+old, key=subj+'|'+cur;
            if(words.value!==words.defaultValue)drafts.set(last,words.value);else drafts.delete(last);
            vbPick[subj]=cur;
            const temp=document.createElement('template');temp.innerHTML=vbTeacherHTML(subj,names[subj]||'Writing');
            const standard=temp.content.querySelector('textarea[name=words]')?.value||'';
            words.defaultValue=standard;words.value=drafts.get(key)??standard;words.scrollTop=0;
            const ok=form.querySelector('.vb-ok');if(ok)ok.textContent='';
          }
        }
        if(input?.tagName==='SELECT'){
          const hidden=document.createElement('input');hidden.type='hidden';hidden.name='unit';hidden.value=cur;input.replaceWith(hidden);
        }else if(input&&input.value!==cur)input.value=cur;
        const sec=form.closest('details');
        if(sec)for(const row of sec.querySelectorAll('[data-td-resource-unit]'))row.hidden=row.dataset.tdResourceUnit!==cur;
      }
    }
  }
  function redraw(s,trigger) {
    const fresh=document.createElement('template');fresh.innerHTML=tmHTML(s,names[s]);
    const newNav=fresh.content.querySelector('.td-manual-nav');
    const content=fresh.content.querySelector('.td-manual-learning');
    for(const box of document.querySelectorAll('.td-manual-nav')){
      if(box.dataset.tdManualSubj!==s||!newNav)continue;
      const selected=box.querySelector('[data-td-manual-unit]'), nextSelected=newNav.querySelector('[data-td-manual-unit]');
      selected.value=nextSelected.value;selected.title=nextSelected.title;
      for(const selector of ['[data-td-manual-step="-1"]','[data-td-manual-step="1"]','[data-td-manual-current]'])box.querySelector(selector).disabled=newNav.querySelector(selector).disabled;
      const list=box.closest('.tm-box')?.querySelector('.td-manual-learning');
      if(list&&content){list.replaceChildren(...[...content.childNodes].map(n=>n.cloneNode(true)));list.scrollTop=0;}
      if(trigger?.disabled&&box.contains(trigger))selected.focus({preventScroll:true});
    }
    syncResources();
    document.dispatchEvent(new CustomEvent('td:manual-unit',{detail:{subj:s}}));
  }
  document.addEventListener('change',e=>{
    const el=e.target.closest?.('[data-td-manual-unit]'), s=el?.closest('[data-td-manual-subj]')?.dataset.tdManualSubj;
    if(s&&set(s,el.value))redraw(s,el);
  });
  document.addEventListener('click',e=>{
    const el=e.target.closest?.('[data-td-manual-step],[data-td-manual-current]');
    const s=el?.closest('[data-td-manual-subj]')?.dataset.tdManualSubj;
    if(!s)return;
    const step=el.dataset.tdManualStep, target=step?units(s)[units(s).indexOf(get(s))+Number(step)]:current(s);
    if(set(s,target))redraw(s,el);
  });
  function install(){
    function queue(){if(!pending)pending=setTimeout(()=>{pending=null;syncResources();},45);}
    const control='.res-grid,.ac-wrap,.uv-box,.ss-box,.sm-box,.vb-box,[data-td-resource-unit],form[data-ac-subj],form[data-uv-subj],form[data-ss-subj],form[data-sm-subj],form[data-vb-subj]';
    const watch=new MutationObserver(rs=>{
      if(rs.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.(control)||n.querySelector?.(control)))))queue();
    });
    watch.observe(document.body,{childList:true,subtree:true});
    document.addEventListener('change',e=>{if(e.target.matches?.('input[type=date]'))queue();});
    syncResources();
  }
  return {head,get,guide,install};
}

function tdTeacherManualCompact(subj,label) {
  const unit=tdManualNav.get(subj);
  const rows=tmList(subj).filter(x=>x.unit===unit&&!tdManualNav.guide(x));
  const named=rows.map(x=>'<li><button type="button" class="tm-link" data-tm-open="'+esc(subj+':'+x.id)+'" title="'+esc(x.url||x.name||'')+'"><span>'+esc(tmName(x))+'</span><small aria-hidden="true">↗</small></button></li>').join('');
  const references=((typeof TM_ALWAYS!=='undefined'&&TM_ALWAYS[subj])||[])
    .filter(x=>x?.title&&/^https?:\/\//i.test(x.url||''));
  const refs=references.length?'<details class="td-manual-refs"><summary>Reference links</summary><ul>'+references.map(x=>'<li><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.title)+' ↗</a></li>').join('')+'</ul></details>':'';
  return tdManualNav.head(subj,label)+'<div class="tm-body td-manual-content"><div class="td-manual-learning" aria-label="Selected unit manuals" tabindex="0">'+
    (named?'<ul class="td-manual-list">'+named+'</ul>':'<p class="muted td-manual-none">No manual filed for this unit yet.</p>')+'</div>'+
    refs+'</div>';
}

function tdTeacherManualCss(){return `
.tm-box .td-manual-top{display:flex;align-items:center;justify-content:space-between;gap:.4rem;flex-wrap:wrap;width:100%}
.tm-box .td-manual-benchmark{display:inline-flex;align-items:center;gap:.28rem;border:1px solid #6677b3;border-radius:.45rem;background:#172c66;color:#fff!important;padding:.26rem .55rem;font-weight:760;line-height:1.2;font-size:.82rem;text-decoration:none}
.tm-box .td-manual-top .tm-bu{width:auto;max-width:100%;min-width:0;margin:0;gap:.45rem}.tm-box .td-manual-top .tm-bu img{width:clamp(7rem,20vw,11rem);max-width:100%;height:auto;min-width:0}.tm-box .td-manual-top .tm-bu .tm-go{flex:none;white-space:nowrap}
.tm-box .td-manual-benchmark:focus-visible,.tm-box .td-manual-nav :focus-visible{outline:2px solid #527dff;outline-offset:2px}
.tm-box .td-manual-head .td-manual-nav{display:grid;grid-template-columns:2rem minmax(0,1fr) 2rem max-content;width:100%;max-width:min(100%,47rem);min-height:2rem}
.tm-box .td-manual-nav select{width:100%;min-width:0;max-width:100%;height:2rem;color:inherit;background:var(--card,#fff);padding-inline:.32rem;font-size:.88rem;box-sizing:border-box;border-radius:.38rem;text-overflow:ellipsis}
.tm-box .td-manual-learning{height:4.4rem;min-height:4.4rem;max-height:4.4rem;overflow:auto;overscroll-behavior:contain;min-width:0;scrollbar-gutter:stable}
.res-grid [data-td-resource-unit][hidden]{display:none!important}
#td-enhancement-guides .td-guide-list{height:auto;overflow:visible;min-width:0}
@media(max-width:360px){.tm-box .td-manual-head .td-manual-nav{grid-template-columns:1.8rem minmax(0,1fr) 1.8rem max-content;gap:.2rem}.tm-box .td-manual-nav button{min-width:1.8rem}.tm-box .td-manual-nav [data-td-manual-current]{font-size:.72rem;padding-inline:.2rem}}

/* Keep the panels inside their column even when the browser only has half the board. */
.tm-box,.tm-box .tm-body,.tm-box .tm-head,.tm-box .tm-row,.tm-box .tm-now,.tm-box .tm-btns,.tm-box .tm-more {min-width:0;max-width:100%;box-sizing:border-box}
.tm-box .tm-row,.tm-box .tm-now,.tm-box .tm-btns,.tm-box .tm-weeks{flex-wrap:wrap;justify-content:flex-start}
.tm-box .tm-link,.tm-box a.tm-link,.tm-box .tm-bu,.tm-box .ac-chip{min-width:0;max-width:100%;box-sizing:border-box;white-space:normal;overflow-wrap:anywhere}
.tm-box .tm-bu img{max-width:100%;height:auto;object-fit:contain}
.tm-box .tm-row .tm-link{justify-content:flex-start;text-align:left}
.tm-box .tm-head.td-manual-head{display:flex;flex-direction:column;align-items:flex-start;gap:.4rem;grid-column:1/-1}
.tm-box .td-manual-head small{display:inline;margin-inline-start:.35em}
.tm-box .td-manual-nav{align-items:center;gap:.32rem;min-width:0;max-width:100%}
.tm-box .td-manual-selected{font-weight:750;font-size:.9rem;line-height:1.25;min-width:0;max-width:100%;overflow-wrap:anywhere}
.tm-box.tm-reading,.tm-box{min-height:0!important;gap:.3rem;padding:.65rem .75rem!important;grid-template-columns:minmax(0,1fr);align-content:start}
.tm-box .td-manual-content{display:grid!important;grid-template-columns:minmax(0,1fr);gap:.3rem;min-height:0!important;padding:0!important;margin:0}
.tm-box .td-manual-list,.tm-box .td-manual-refs ul{list-style:none;padding:0;margin:0}
.tm-box .td-manual-list{display:flex;flex-wrap:wrap;gap:.3rem;align-items:flex-start}
.tm-box .td-manual-list li{display:flex;flex:0 1 auto;min-width:0;max-width:100%;margin:0;padding:0}
.tm-box .td-manual-list .tm-link{display:inline-flex;justify-content:flex-start;align-items:center;gap:.4rem;box-sizing:border-box;min-height:2rem!important;height:auto!important;width:auto!important;min-width:0!important;max-width:100%;padding:.26rem .55rem!important;white-space:normal!important;text-align:left;font-size:.86rem!important;line-height:1.26!important;overflow-wrap:anywhere}
.tm-box .td-manual-list .tm-link span{min-width:0;overflow-wrap:anywhere}
.tm-box .td-manual-refs,.tm-box .td-manual-none{margin:.1rem 0;font-size:.82rem;line-height:1.25}
.tm-box .td-manual-refs summary{cursor:pointer;width:fit-content;font-size:inherit}
.tm-box .td-manual-refs li{margin:.2em 0}
.tm-box .td-manual-refs a{overflow-wrap:anywhere}

.tm-box .td-manual-nav button{min-height:2rem;min-width:2rem;padding:.15rem .45rem;border-radius:.4rem;color:inherit}
.tm-box .td-manual-nav button:disabled{opacity:.42;cursor:default}
.tm-box .td-manual-nav [data-td-manual-step]{font-size:1.15rem;line-height:1}
.tm-box .tm-body,.tm-box .tm-more{grid-column:1/-1}
#td-enhancement-guides .td-guide-row .ac-chip{max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:left}
@media(max-width:1100px) {
  .tm-box.tm-reading,.tm-box{grid-template-columns:minmax(0,1fr)}
  .tm-box .tm-row{gap:.35rem;align-items:stretch}
  .tm-box .tm-row .tm-link{padding:.46rem .62rem;font-size:.9rem}
  .tm-box .tm-now{align-items:flex-start}
  .tm-box .tm-more .ac-unit {white-space:normal;overflow-wrap:anywhere}
}
`;}

function tdAnchorIdeas(){
  const layouts=[
    ['4.RL.1.C',/inference|character|action/i,'What can I infer about this character?',[['Notice','Find something the character says, does, or thinks.'],['Infer','Ask what that clue suggests about the character.'],['Prove it','I infer ___ because the text shows ___.']]],
    ['4.RL.2.D',/point of view|first.person|third.person/i,'Who is telling the story?',[['First person','A character tells the story: “I opened the door.”'],['Third person','A narrator tells about the characters: “Mia opened the door.”'],['Prove it','Find a clue in the narration, not just inside dialogue.']]],
    ['4.RL.2.C',/narrator|speaker of a poem/i,'Narrator or speaker?',[['In a story','The narrator tells what happens.'],['In a poem','The speaker is the voice we hear. It isn’t always the poet.'],['Prove it','Who is speaking? Point to words that helped you decide.']]],
    ['4.RL.2.B',/genre|fantasy|drama|poetry/i,'Spot the genre clues',[['Story','Look for a setting, characters, and events.'],['Drama or poem','A drama may use stage directions. A poem may use lines and stanzas.'],['Prove it','Name the genre and show two features from the text.']]],
    ['4.W.1.B',/fictional scene|narrative|story ending/i,'Build a fictional scene',[['Start','Who is there, where are they, and what problem is unfolding?'],['Develop','Use action, dialogue, and details that fit the characters.'],['End','Give the scene an ending that follows from what happened.']]],
    ['4.CE.2',/division|divide/i,'Divide: Share and check',[['Represent','84 ÷ 4 means 84 split into 4 equal groups.'],['Solve','Split 84 into 80 and 4. Each group gets 20 + 1 = 21.'],['Check','21 × 4 = 84. Explain a remainder when there is one.']]],
    ['4.CE.2',/multiplication|multiply/i,'Multiply: Show your thinking',[['Represent','Split a factor into place-value parts. Sketch an area model.'],['Solve','23 × 4 = (20 × 4) + (3 × 4) = 80 + 12 = 92.'],['Check','Use an estimate or another strategy to check that 92 makes sense.']]],
    ['VS.7c',/underground railroad|harriet tubman/i,'The Underground Railroad',[['What it was','A network that helped enslaved people escape. It was not a railroad.'],['Who helped','How did Harriet Tubman help freedom seekers?'],['Why it matters','Use a detail from the lesson to explain its significance.']]],
    ['VS.7',/civil war/i,'The Civil War in Virginia',[['Organize','Make three headings: causes, events, and effects.'],['Connect','Use an arrow to explain how two events were connected.'],['Use evidence','Support one connection with a date, place, person, or detail from your notes.']]]
  ];
  const panels={reading:['rwDays','rwUnits'],writing:['rwDays','rwUnits'],math:['mwDays','mwUnits'],va:['vwDays','vwUnits']};
  const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
  const up=s=>String(s||'').toUpperCase();
  const unitOf=s=>norm(s).match(/\bUnit\s*(\d+|SOL)\b/i)?.[1]?.toUpperCase();
  const rx=/^(?:4\.[A-Z]{1,5}(?:\.\d+)?(?:\.[A-Z])?|VS\.\d+[a-z]?)$/i;
  function lessonFor(subj,unit,guide=[]){
    const pair=panels[subj];if(!pair||!unit)return null;
    const info=document.getElementById(pair[1])?.querySelector('.unit');
    const day=document.getElementById(pair[0])?.querySelector('.day.today');
    if(!info&&!guide.length)return null;
    const unitTitle=norm(info?.firstElementChild?.textContent)||norm(info?.textContent).slice(0,90);
    const listed=unitOf(unitTitle);
    const correctUnit=!listed||(listed==='SOL'?unit==='SOL'||unit==='USOL':unit==='U'+listed);
    const dayLabel=norm(day?.querySelector('.what')?.textContent), dayUnit=unitOf(dayLabel);
    const useDay=Boolean(dayLabel&&(!dayUnit||unit==='U'+dayUnit));
    const skill=useDay?[...day.querySelectorAll('.what,.lessons,.ixl-day')].filter(e=>{
      const t=e.textContent;return !/IXL\s*:/i.test(t)||new RegExp(subj+'\\s+IXL','i').test(t);
    }).map(e=>norm(e.textContent)).join(' '):'';
    const plan=useDay?(day.querySelector('textarea')?.value||'').slice(0,5000):'';
    const options=new Map();
    for(const chip of (correctUnit&&info?info.querySelectorAll('.std'):[])){
      const side=norm(chip.parentElement?.firstChild?.textContent);
      if((subj==='reading'&&/^writing/i.test(side))||(subj==='writing'&&/^reading/i.test(side)))continue;
      for(const b of chip.querySelectorAll('.pop b')){
        const code=norm(b.textContent);
        if(!rx.test(code))continue;
        const desc=norm(b.parentElement.textContent).slice(code.length).trim().replace(/^[\s:–-]+/,'');
        if(desc&&!options.has(up(code)))options.set(up(code),{code,desc:desc.slice(0,550)});
      }
    }
    if(guide.length){
      const nativeOptions=options.size?options:new Map();
      const subjectRows=guide.filter(row=>subj==='writing'?/^4\.(W|FFW|LU|C)\b/i.test(row.code):!/^4\.(W|FFW|LU|C)\b/i.test(row.code));
      const guides=subjectRows.length?subjectRows:[];
      const dayNumber=dayLabel.match(/\bDay\s+(\d+)/i)?.[1], weekNumber=dayLabel.match(/\bWeek\s+(\d+)/i)?.[1];
      const entries=guides.map((x,i)=>({
        ...x, value:'guide-'+i, desc:nativeOptions.get(up(x.code))?.desc||x.desc||'Use this standard from the enhancement guide. Open the guide for the complete wording.'
      }));
      if(entries.length){
        const candidates=useDay&&correctUnit&&dayNumber&&weekNumber
          ?entries.filter(x=>Number(x.week)===Number(weekNumber)&&Number(x.day)===Number(dayNumber)):[];
        const use=candidates.length?candidates:entries;
        const pick=candidates.find(x=>layouts.some(([c,m])=>up(c)===up(x.code)&&m.test(skill+' '+plan)))||
          use.find(x=>layouts.some(([c,m])=>up(c)===up(x.code)&&m.test(x.desc||'')))||use[0];
        const matched=layouts.find(([c,m])=>up(c)===up(pick.code)&&m.test(skill+' '+plan+' '+(pick.desc||'')));
        return {options:entries,pick,matched:matched?.[2]||'',level:'Enhancement guide',day:candidates.length?dayLabel:'',fromGuide:true};
      }
      if(!correctUnit)return null;
    }
    if(!options.size||!correctUnit)return null;
    const noteCodes=new Set((plan.match(/\b4\.[A-Z]{1,5}(?:\.\d+)?(?:\.[A-Z])?\b|\bVS\.\d+[a-z]?\b/gi)||[]).map(up));
    const exact=[...options.values()].filter(o=>noteCodes.has(up(o.code)));
    const eligible=c=>options.has(up(c))&&(!exact.length||noteCodes.has(up(c)));
    const matched=layouts.find(([c,re])=>eligible(c)&&re.test(skill+' '+plan));
    const broad=!matched&&!exact.length?layouts.find(([c,re])=>eligible(c)&&re.test(unitTitle)):null;
    const rule=matched||broad;
    const pick=(rule&&options.get(up(rule[0])))||exact[0]||(options.size===1?[...options.values()][0]:null);
    return {options:[...options.values()],pick,matched:rule?.[2]||'',level:exact.length?'Listed in the lesson plan':matched?'Lesson skill matched to a listed unit standard':'Listed unit standard',day:useDay?dayLabel:''};
  }
  function show(host,idea){
    if(!idea)return;
    const e=(tag,text,cl)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cl)n.className=cl;return n;};
    const panel=e('section',null,'td-anchor-idea');panel.setAttribute('aria-label','Suggested anchor chart');
    const shapes=e('div',null,'td-idea-shapes');shapes.setAttribute('aria-hidden','true');
    for(const x of ['✦','◇','✧','○'])shapes.append(e('span',x));
    panel.append(shapes,e('strong','Suggested anchor chart','td-idea-kicker'));
    if(idea.day)panel.append(e('p',idea.day,'td-idea-lesson'));
    const pick=e('select');pick.setAttribute('aria-label','Choose a listed standard for the anchor chart');
    const blank=e('option','Choose a listed standard…');blank.value='';pick.append(blank);
    const oid=o=>o.value||o.code;
    for(const o of idea.options){
      const loc=[o.week?'Week '+o.week:'',o.day?'Day '+o.day:'',o.lesson?'Lesson '+o.lesson:''].filter(Boolean).join(' · ');
      const opt=e('option',loc?loc+' · '+o.code:o.code+' · '+o.desc.slice(0,85));opt.value=oid(o);pick.append(opt);
    }
    pick.value=idea.pick?oid(idea.pick):'';
    if(idea.options.length>1){const label=e('label','Base the idea on:','td-idea-choice');label.append(pick);panel.append(label);}
    const target=e('div');panel.append(target);
    function draw(){
      const std=idea.options.find(o=>oid(o)===pick.value);
      if(!std){target.replaceChildren(e('p','Choose a listed standard. The lesson does not identify one specific match.'));return;}
      const current=idea.pick&&oid(std)===oid(idea.pick);
      const r=layouts.find(x=>up(x[0])===up(std.code)&&(!current||!idea.matched||x[2]===idea.matched));
      const title=e('h4',r?r[2]:'Show the thinking: '+std.code);
      const provenance=idea.fromGuide?['Enhancement guide',std.week?'Week '+std.week:'',std.day?'Day '+std.day:'',std.lesson?'Lesson '+std.lesson:'',std.page?'p. '+std.page:''].filter(Boolean).join(' · '):current?idea.level:'Listed unit standard';
      const code=e('small',std.code+' · '+provenance,'td-idea-code');
      const bubbles=e('div',null,'td-idea-bubbles');
      const focus=std.desc.split(/[.!?](?:\s|$)/)[0];
      const entries=r?r[3]:[
        ['Our focus',focus.length>250?focus.slice(0,247).replace(/\s+\S*$/,'')+'…':focus],
        ['Watch me',/compar|differen/i.test(focus)?'Make two columns and model a similarity or difference.':/sequenc|order|event/i.test(focus)?'Use arrows to connect two steps or events and explain the connection.':'Work through an example from the lesson and label the clues or steps.'],
        ['Try it','Use a new example from the lesson. Explain your thinking with a detail or a model.']
      ];
      for(const [label,body] of entries){const b=e('div',null,'td-idea-bubble');b.append(e('b',label),e('span',body));bubbles.append(b);}
      target.replaceChildren(code,title,bubbles);
    }
    pick.onchange=draw;draw();host.append(panel);
  }
  function classChart(subj,clock){
    const k=clock?.k;
    if(subj==='reading'&&k==='2027-01-05'){
      const chart=layouts.find(r=>r[0]==='4.RL.2.D');
      return {title:chart[2],steps:chart[3],source:'Unit 4 · Week 1 · Lesson 2 · 4.RL.2.D'};
    }
    if(subj==='reading'&&k==='2026-12-18'){
      return {title:'Fenway and Hattie: Two points of view',source:'Class read-aloud reflection',steps:[
        ['Name the event','Choose a moment Fenway and Hattie both experience.'],
        ['Compare their views','What does each character notice, think, or feel?'],
        ['Show your evidence','Find one detail for each character that supports your comparison.']
      ]};
    }
    const names=panels[subj];if(!names||!k)return null;
    const area=document.getElementById(names[0]);if(!area)return null;
    const date=new Date(k+'T12:00:00Z');if(!Number.isFinite(date.getTime()))return null;
    const month=date.toLocaleString('en-US',{month:'long',timeZone:'UTC'});
    const num=date.getUTCDate(), monthNum=date.getUTCMonth()+1;
    const shown=new RegExp('\\b(?:'+month+'|'+month.slice(0,3)+'\\.?)\\s+'+num+'\\b|\\b0?'+monthNum+'\\/0?'+num+'\\b','i');
    const days=[...area.querySelectorAll('.day')];
    const day=days.find(d=>{
      const label=d.querySelector('time,.date,.day-date,.when,[data-date]');
      return [d.dataset.date,d.dataset.day,d.dataset.k,label?.getAttribute('datetime'),label?.getAttribute('data-date')].includes(k)||
        shown.test((label?.textContent||d.firstElementChild?.textContent||'').trim().slice(0,90));
    })||(clock.live?days.find(d=>d.classList.contains('today')):null);
    if(!day)return null;
    const info=document.getElementById(names[1])?.querySelector('.unit');
    const heading=norm(day.querySelector('.what')?.textContent);
    const lessonText=[heading,...[...day.querySelectorAll('.lessons')].map(n=>norm(n.textContent))].join(' ');
    if(!lessonText.trim()||/\b(?:no school|teacher workday|assessment only)\b/i.test(lessonText))return null;
    const plan=day.querySelector('textarea')?.value||'';
    const subjectPart=subj==='reading'||subj==='writing'?new RegExp('(?:^|\\n)\\s*'+subj+'\\s*[:–—-]\\s*([^\\n]+)','i'):null;
    const particular=subjectPart?.exec(plan)?.[1]||'';
    const exact=(lessonText+' '+(subjectPart?particular:plan)).match(/\b4\.[A-Z]{1,5}(?:\.\d+)?(?:\.[A-Z])?\b|\bVS\.\d+[a-z]?\b/gi)||[];
    const unitName=norm(info?.firstElementChild?.textContent);
    const dayUnit=unitOf(heading),listedUnit=unitOf(unitName);
    const codes=dayUnit&&listedUnit&&dayUnit!==listedUnit?[]:[...info?.querySelectorAll('.std .pop b')||[]].map(n=>norm(n.textContent)).filter(c=>rx.test(c));
    const prefix={reading:/^4\.RL\b/i,writing:/^4\.W\b/i,math:/^4\.CE\b/i,va:/^VS\./i};
    const input=lessonText+' '+(subjectPart?particular:plan);
    const has=(list,c)=>list.some(x=>up(x)===up(c));
    const match=layouts.find(([c,re])=>prefix[subj].test(c)&&re.test(input)&&has(exact,c))||
      layouts.find(([c,re])=>prefix[subj].test(c)&&re.test(lessonText)&&has(codes,c));
    return match?{title:match[2],steps:match[3],source:'Selected lesson · '+match[0]}:null;
  }
  return {lessonFor,show,classChart};
}

// Use the existing private file store. Nothing is sent to another viewer or published to Class View automatically.
function tdClassChartDock(){
  const root=document.getElementById('kidView');if(!root)return;
  const ideas=tdAnchorIdeas();
  const make=(tag,t,c)=>{const n=document.createElement(tag);if(t)n.textContent=t;if(c)n.className=c;return n;};
  const names={'reading':'reading','writing':'writing','math':'math','va studies':'va'};
  const subject=n=>names[n?.textContent.trim().toLowerCase().replace(/^[^\p{L}]+/u,'')]||'';
  let selected='reading', job=0;
  function sync(){
    const dock=root.querySelector('#kvDockPop[data-mode="ac"]:not([hidden])');if(!dock||root.hidden)return;
    const h=[...dock.querySelectorAll('h2')].find(n=>/anchor charts/i.test(n.textContent));if(!h)return;
    const section=h.closest('.kv-card')||h.parentElement;
    const buttons=[...section.querySelectorAll('button,[role=tab]')].filter(b=>subject(b));
    const active=buttons.find(b=>b.classList.contains('on')||b.getAttribute('aria-pressed')==='true'||b.getAttribute('aria-selected')==='true');
    if(active)selected=subject(active);
    const clock=typeof tdClassroom!=='undefined'?tdClassroom.read():null;if(!clock)return;
    const chart=ideas.classChart(selected,clock);
    const sig=[selected,clock.k,chart?.title,chart?.source].join('|');
    let panel=section.querySelector('.td-class-anchor-chart');
    if(panel?.dataset.key===sig)return;
    if(!panel){
      panel=make('section',null,'td-class-anchor-chart');
      const tabs=buttons[0]?.parentElement;
      if(tabs&&buttons.length>1&&buttons.every(b=>b.parentElement===tabs)&&section!==tabs)tabs.after(panel);
      else h.after(panel);
    }
    panel.dataset.key=sig;
    const d=new Date(clock.k+'T12:00:00Z');
    const day=d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
    panel.replaceChildren(make('p','Selected day · '+day,'td-class-anchor-date'));
    if(chart){
      panel.append(make('h3',chart.title),make('p',chart.source,'td-class-anchor-source'));
      const steps=make('div',null,'td-class-anchor-steps');
      for(const [title,words] of chart.steps){const bubble=make('div');bubble.append(make('strong',title),make('span',words));steps.append(bubble);}
      panel.append(steps);
    }else panel.append(make('p','No lesson-specific anchor chart is linked for this subject on the selected day.'));
    panel.append(make('p','Unit reference pages and saved charts are below.','td-class-anchor-reference'));
  }
  function queue(){if(!job)job=setTimeout(()=>{job=0;sync();},60);}
  root.addEventListener('click',e=>{
    const b=e.target.closest?.('button,[role=tab]');
    if(b?.closest('#kvDockPop[data-mode="ac"]')&&subject(b))selected=subject(b);
    queue();
  },true);
  root.addEventListener('change',queue,true);
  new MutationObserver(rs=>{if(rs.some(r=>!r.target.closest?.('.td-class-anchor-chart')&&(r.type==='attributes'||[...r.addedNodes].some(n=>n.nodeType===1))))queue();}).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-mode','aria-selected','aria-pressed']});
  queue();
}

function tdSlideshowCharts(files) {
  const map=new Map(), loaded=new Map(), timeout=files.timed, ideas=tdAnchorIdeas();
  let pending,running=false,again=false,preview;
  const groups=['reading','writing','math','va'];
  const labelRx=/\banchor[\s_-]*chart(?:s)?\b/i;
  const revisitRx=/\b(?:anchor[\s_-]*chart(?:s)?\s+(?:revisit|review|reference)|(?:revisit|review|refer to)\s+(?:(?:the|our|this)\s+)?anchor[\s_-]*chart(?:s)?)\b/i;
  const writingRx=/\b(writing|writer.s|paragraph|essay|thesis|opinion writing|peer edit|conventions|revision)\b/i;
  const imageType={'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','gif':'image/gif','webp':'image/webp'};
  const normalize=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
  const plain=s=>String(s||'').replace(/\s+/g,' ').trim();
  const pause=()=>new Promise(ok=>setTimeout(ok,0));
  function heading(lines){
    const arr=lines.map(plain).filter(Boolean);
    const i=arr.slice(0,6).findIndex(s=>s.length<=145&&labelRx.test(s)&&
      !/\b(use|refer to|review|show|see|read|introduce|revisit|display|explain|discuss|check|model with|create|complete|make|add to)\s+(?:our |the |this |your |an? )?anchor[\s_-]*charts?\b/i.test(s)&&
      !/^(?:mini[- ]?lesson|materials|directions|teacher notes)\b/i.test(s));
    if(i<0)return '';
    if(/^(?:reading |writing )?anchor[\s_-]*charts?\s*[:–-]?$/i.test(arr[i])){
      const next=arr[i+1];
      return next&&next.length<=85?arr[i]+': '+next:arr[i];
    }
    return arr[i];
  }
  function sub(source,title){
    return source==='reading'&&writingRx.test(title)?'writing':source;
  }
  function xm(t){return new DOMParser().parseFromString(t,'application/xml');}
  function tags(node,name){return [...node.getElementsByTagNameNS('*',name)];}
  async function readXml(z,path){const f=await z.read(path,1800000);return f?xm(await f.text()):null;}
  const rid=n=>[...n.attributes].find(a=>a.localName==='id'&&a.prefix)?.value;
  function wordLines(n){
    return tags(n,'p').map(p=>tags(p,'t').map(t=>t.textContent).join('')).map(plain).filter(Boolean);
  }
  function chartPictures(doc){
    return tags(doc,'pic').map(p=>{
      const info=tags(p,'cNvPr')[0], blip=tags(p,'blip')[0];
      const alt=plain([info?.getAttribute('title'),info?.getAttribute('descr'),info?.getAttribute('name')].filter(Boolean).join(' '));
      const e=tags(p,'ext').find(n=>n.hasAttribute('cx')&&n.hasAttribute('cy'));
      const area=e?Number(e.getAttribute('cx'))*Number(e.getAttribute('cy')):0;
      const embed=blip?[...blip.attributes].find(a=>a.localName==='embed')?.value:'';
      return {alt,area,embed};
    }).filter(x=>x.embed);
  }
  async function ppt(file,source){
    const z=await files.zip(file), pres=await readXml(z,'ppt/presentation.xml'), rel=await readXml(z,'ppt/_rels/presentation.xml.rels');
    const map=new Map(rel?tags(rel,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]):[]);
    const ordered=pres?tags(pres,'sldId').map(r=>map.get(rid(r))).filter(t=>/^(?:\/?ppt\/)?slides\/slide\d+\.xml$/.test(t||'')).map(t=>t.startsWith('/')?t.slice(1):t.startsWith('ppt/')?t:'ppt/'+t):[];
    if(!ordered.length)ordered.push(...[...z.files.keys()].filter(t=>/^ppt\/slides\/slide\d+\.xml$/.test(t)).sort((a,b)=>Number(a.match(/(\d+)\.xml/)[1])-Number(b.match(/(\d+)\.xml/)[1])));
    const slideSize=pres&&tags(pres,'sldSz')[0];
    const area=slideSize?Number(slideSize.getAttribute('cx'))*Number(slideSize.getAttribute('cy')):0;
    const rows=[];
    for(let index=0;index<Math.min(ordered.length,500);index++){
      const path=ordered[index], doc=await readXml(z,path);if(!doc)continue;
      if(doc.documentElement?.getAttribute('show')==='0')continue;
      const text=wordLines(doc), pictures=chartPictures(doc);
      const named=pictures.find(x=>labelRx.test(x.alt));
      const title=heading(text)||((named&&named.alt)||'');
      if(title){
        let media='';
        // Use the original chart graphic only when it is labeled as such, or overwhelmingly fills a labeled slide.
        const big=[...pictures].sort((a,b)=>b.area-a.area)[0];
        const chosen=named||(area&&big?.area/area>=.52&&pictures.filter(p=>p.area/area>=.12).length===1?big:null);
        if(chosen){
          const sh=path.split('/').pop();
          const rels=await readXml(z,'ppt/slides/_rels/'+sh+'.rels');
          const found=rels&&tags(rels,'Relationship').find(r=>r.getAttribute('Id')===chosen.embed&&r.getAttribute('TargetMode')!=='External');
          const t=found?.getAttribute('Target')||'';
          if(/^\.\.\/media\/[\w .-]+\.(?:png|jpe?g|gif|webp)$/i.test(t)&&z.files.has('ppt/'+t.slice(3)))media='ppt/'+t.slice(3);
        }
        rows.push({title:title.slice(0,150),page:index+1,kind:media?'image':'slide',media,subj:sub(source,title+' '+text.slice(0,2).join(' ')),reference:revisitRx.test(title)});
      }
      if(index%12===0)await pause();
    }
    return {rows,partial:ordered.length>500};
  }
  async function withPdf(file,fn,ms=12000,getPdf=pvPdfjs) {
    const lib=await timeout(getPdf(),6500);
    const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
    try{return await timeout(task.promise.then(fn),ms);}
    finally{task.destroy().catch(()=>{});}
  }
  function pageLines(text){
    const out=[];let line='';
    for(const t of text.items){
      line+=(t.str||'');
      if(t.hasEOL){out.push(plain(line));line='';}
    }
    if(line)out.push(plain(line));
    return out;
  }
  async function pdf(file,source,getPdf=pvPdfjs) {
    const rows=[];let limit=false;
    return withPdf(file,async doc=>{
      limit=doc.numPages>350;
      for(let i=1;i<=Math.min(350,doc.numPages);i++){
        const p=await doc.getPage(i);
        const lines=pageLines(await p.getTextContent()), title=heading(lines);
        if(title)rows.push({title,page:i,kind:'pdf',subj:sub(source,title+' '+lines.slice(0,2).join(' ')),...(revisitRx.test(title)?{reference:true}:{})});
        p.cleanup();if(i%8===0)await pause();
      }
      return {rows,partial:limit};
    },15000,getPdf).catch(e=>{if(rows.length)return {rows,partial:true};throw e;});
  }
  function list(subj){
    const pick=x=>subj==='reading'||subj==='writing'?['reading','writing'].includes(x.subj):x.subj===subj;
    return (data.slideshows||[]).filter(x=>x.id&&x.unit&&pick(x)).map(x=>{
      const n=x.name||x.title||'Slideshow', ext=String(n).split('.').pop().toLowerCase();
      return {id:'ss-'+x.id,rawId:x.id,title:x.title||String(n).replace(/\.[^.]+$/,''),ext:x.file&&(/pdf/i.test(x.type||'')||ext==='pdf')?'pdf':ext,unit:x.unit,subj:x.subj,linked:!x.file,key:JSON.stringify([x.id,x.unit,x.subj,x.name,x.at,x.up,x.url])};
    });
  }
  async function getFile(s){
    if(!loaded.has(s.key)){
      // Reuse only one file at a time; large uploaded decks need not remain in memory.
      loaded.clear();
      const p=files.blobFor(s);loaded.set(s.key,p);
      p.then(b=>{if(!b)loaded.delete(s.key);},()=>loaded.delete(s.key));
    }
    return loaded.get(s.key);
  }
  async function scan(s) {
    if(s.linked||!/^(pptx|ppsx|potx|pdf)$/.test(s.ext))return {rows:[],unsupported:true};
    const id='td-slide-chart-index-v2:'+s.id;
    try{
      const b=await timeout(inboxGet(id),2800), j=b&&JSON.parse(await b.text());
      if(j?.key===s.key&&Array.isArray(j.rows))return j;
    }catch(_){}
    const file=await getFile(s);if(!file)return {rows:[],failed:true};
    if(s.ext==='pdf'&&file.size>38e6)return {rows:[],unsupported:true};
    let result=s.ext==='pdf'?await pdf(file,s.subj):await ppt(file,s.subj);
    if(!result.partial)await timeout(inboxPut(id,new Blob([JSON.stringify({...result,key:s.key})],{type:'application/json'})),2800).catch(()=>{});
    return result;
  }
  function el(t,text,cl){
    const e=document.createElement(t);if(text)e.textContent=text;if(cl)e.className=cl;return e;
  }
  function idFor(s,r){return s.id+'|'+r.page+'|'+r.subj+(r.variant?'|'+r.variant:'');}
  function curatedWriting(source){
    if(source.rawId!=='mxtpaa0k90cn'||source.ext!=='pdf'||source.unit!=='U4'||source.linked)return [];
    const base={page:29,kind:'pdf',subj:'writing'};
    return [
      {...base,variant:'scene-prompt',title:'New fictional scene · Writing prompt',crop:[.025,.028,.454,.944]},
      {...base,variant:'scene-checklist',title:'New fictional scene · Writing checklist',crop:[.508,.028,.470,.944]}
    ];
  }
  function already(s,r){
    const n=normalize(r.title).replace(/anchorchart(s)?/g,'');
    return acList().some(x=>x.subj===r.subj&&x.unit===s.unit&&
      (x.tdSlideChart===idFor(s,r)||(n.length>=5&&normalize(x.title||String(x.name||'').replace(/\.[^.]+$/,'')).replace(/anchorchart(s)?/g,'')===n)));
  }
  async function picture(s,r) {
    const b=await getFile(s);if(!b)throw Error('The slideshow file is not available on this device.');
    if(r.kind==='image'){
      const entry=await (await files.zip(b)).read(r.media,15000000);
      const kind=imageType[r.media.split('.').pop().toLowerCase()];
      if(!entry||!kind)throw Error('The slideshow picture could not be loaded.');
      return entry.slice(0,entry.size,kind);
    }
    if(r.kind!=='pdf')throw Error('Export the PowerPoint as a PDF to preview the original chart slide.');
    return withPdf(b,async doc=>{
      const page=await doc.getPage(r.page), natural=page.getViewport({scale:1});
      const vp=page.getViewport({scale:Math.min(2.2,1750/Math.max(natural.height,natural.width))});
      const cv=el('canvas');cv.width=Math.ceil(vp.width);cv.height=Math.ceil(vp.height);
      await page.render({canvasContext:cv.getContext('2d',{alpha:false}),viewport:vp}).promise;
      let output=cv;
      if(r.crop){
        const [left,top,width,height]=r.crop;
        const x=Math.floor(left*cv.width),y=Math.floor(top*cv.height);
        const w=Math.min(cv.width-x,Math.ceil(width*cv.width)),h=Math.min(cv.height-y,Math.ceil(height*cv.height));
        output=el('canvas');output.width=w;output.height=h;
        output.getContext('2d',{alpha:false}).drawImage(cv,x,y,w,h,0,0,w,h);
      }
      return await new Promise((ok,no)=>output.toBlob(b=>b?ok(b):no(Error('Could not render the slide')),'image/png'));
    });
  }
  function openSource(s){
    const btn=[...document.querySelectorAll('[data-ss-open]')].find(b=>b.dataset.ssOpen===s.rawId);
    if(btn)btn.click();
    else if(typeof ssFileUrl==='function')ssFileUrl(s.rawId).then(url=>{if(url)window.open(url,'_blank','noopener');});
  }
  async function earlier(s,r) {
    const file=await getFile(s);
    if(!file||s.ext!=='pdf')return [];
    return withPdf(file,async doc=>{
      const result=[];
      for(let page=1;page<r.page;page++){
        const p=await doc.getPage(page), lines=pageLines(await p.getTextContent());
        const claimed=heading(lines);
        const title=claimed||lines.find(x=>x.length>4&&x.length<130)||'Earlier slide';
        const labels=lines.filter(l=>labelRx.test(l));
        const practice=lines.slice(0,7).some(x=>/independent practice options|workstation options|directions/i.test(x));
        result.push({page,title,kind:'pdf',subj:r.subj,contextOnly:true,chart:!!claimed&&!revisitRx.test(claimed)&&!practice,
          matches:labels.slice(0,4),head:lines.slice(0,4)});
        p.cleanup();if(page%8===0)await pause();
      }
      return result;
    },16500);
  }
  function referencePanel(d,s,r) {
    const section=el('section',null,'td-chart-reference');
    if(s.rawId==='mxtpaa0k90cn'&&r.page===31){
      const intro=el('p','Closest earlier resource: the new fictional scene checklist is on slide 29.');
      const link=el('button','Open slide 29 · New fictional scene checklist');link.type='button';
      link.onclick=()=>show(s,{page:29,title:'New fictional scene checklist',kind:'pdf',subj:'writing',contextOnly:true});
      section.append(intro,link);
    }
    section.append(el('strong','This slide refers to a chart; it isn’t the chart itself.'));
    const summary=el('p','Checking earlier slides from this deck…');summary.setAttribute('role','status');section.append(summary);
    if(s.ext!=='pdf'){summary.textContent='Open the original PowerPoint to check earlier slides.';return section;}
    earlier(s,r).then(rows=>{
      if(!d.open)return;
      const named=rows.filter(x=>x.chart), mentions=rows.filter(x=>!x.chart&&x.matches.length);
      summary.textContent=named.length?'Earlier slides labeled as anchor charts (this reminder does not say which one):':'No earlier slide is labeled as the actual chart in this deck.';
      const showRow=(holder,item)=>{
        const btn=el('button','Slide '+item.page+' · '+item.title);btn.type='button';btn.onclick=()=>show(s,item);
        const div=el('div');div.append(btn);
        for(const line of item.matches)if(line!==item.title)div.append(el('small',line));holder.append(div);
      };
      for(const item of named.reverse())showRow(section,item);
      if(mentions.length){
        const notes=el('details');notes.append(el('summary','Earlier mentions ('+mentions.length+')'));
        for(const item of mentions.reverse())showRow(notes,item);
        section.append(notes);
      }
      const last=rows.slice(-6).reverse();
      if(last.length){
        const near=el('details');near.append(el('summary','Browse the six preceding slides'));
        for(const item of last)showRow(near,item);
        section.append(near);
      }
    }).catch(()=>{if(d.open)summary.textContent='Couldn’t check the earlier slides on this device.';});
    return section;
  }
  function sceneReadingCopy(r){
    if(r.variant==='scene-prompt')return [
      ['Continue the story',['In “Something Uneasy in the Air,” Cracker snarls at a stranger wearing a uniform. Imagine what happens next when the soldier leaves with Cracker. Write that new scene.']],
      ['Stay true to the excerpt',['Use what the story has already shown about the setting, characters, and plot.']]
    ];
    if(r.variant==='scene-checklist')return [
      ['Build the scene',['Pick up where the story stopped.','Keep the original setting, narrator, and characters.','Use details and dialogue.','Make the new events follow naturally.','Give the scene an ending.']],
      ['Use evidence about the characters',['Infer character traits from what characters do and say in the excerpt.']],
      ['Keep the characters’ voices',['Show thoughts, feelings, and choices that fit their traits.']],
      ['Check your conventions',['Use past progressive tense correctly (for example, “was walking”).','Check the spelling of words that are easy to mix up.']]
    ];
    return null;
  }
  function sceneTypeset(pane,sections,r){
    const article=el('article',null,'td-scene-reading-copy');
    article.append(el('small','Readable edition · Based on the original slide'));
    const list=r.variant==='scene-checklist';
    let num=0;
    for(const [heading,entries] of sections){
      const section=el('section');section.append(el('h4',heading));
      if(list){
        const ul=el('ol');ul.start=num+1;
        for(const t of entries){ul.append(el('li',t));num++;}
        section.append(ul);
      }else for(const t of entries)section.append(el('p',t));
      article.append(section);
    }
    pane.prepend(article);return article;
  }
  async function scenePrintImage(title,sections,r){
    const canvas=el('canvas');canvas.width=1500;canvas.height=r.variant==='scene-checklist'?1830:920;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fffaf4';ctx.fillRect(0,0,1500,canvas.height);
    ctx.fillStyle='#5b3679';ctx.fillRect(0,0,1500,155);
    ctx.fillStyle='#fff';ctx.font='bold 62px sans-serif';ctx.fillText(title,70,99,1360);
    let y=216, i=0, n=0;
    const isList=r.variant==='scene-checklist';
    const split=(text,width)=>{
      const lines=[];let line='';
      for(const word of text.split(' ')){
        if(line&&ctx.measureText(line+' '+word).width>width){lines.push(line);line=word;}
        else line+=line?' '+word:word;
      }
      if(line)lines.push(line);return lines;
    };
    const colors=['#f2e6fb','#fff0df','#e5f5ea','#f9e5ee'];
    for(const [heading,entries] of sections){
      ctx.font='40px sans-serif';
      const pieces=entries.map(t=>split(t,1230));
      const h=97+pieces.reduce((sum,rows)=>sum+50*rows.length+15,0);
      ctx.fillStyle=colors[i++%colors.length];ctx.fillRect(62,y-20,1376,h);
      ctx.fillStyle='#38264b';ctx.font='bold 46px sans-serif';ctx.fillText(heading,90,y+40);
      y+=110;
      for(const lines of pieces){
        ctx.font='40px sans-serif';
        if(isList){ctx.strokeStyle='#785598';ctx.lineWidth=3;ctx.strokeRect(93,y-34,34,34);ctx.fillText(String(++n)+'.',144,y);}
        const left=isList?214:90;
        for(const line of lines){ctx.fillText(line,left,y);y+=50;}
        y+=15;
      }
      y+=40;
    }
    ctx.font='25px sans-serif';ctx.fillStyle='#533f62';ctx.fillText('Readable edition · English GR4 Unit 4 Week 2 · slide 29',70,canvas.height-48);
    return new Promise((ok,no)=>canvas.toBlob(blob=>blob?ok(blob):no(Error('Could not render the clearer chart')),'image/png'));
  }
  async function show(s,r) {
    preview?.close();
    const d=el('dialog',null,'td-slide-chart-dialog');preview=d;
    const close=el('button','Close','td-chart-close');close.type='button';close.onclick=()=>d.close();
    const title=el('h3',r.reference?'Anchor chart reference':r.title), label=el('p',s.title+' · Slide '+r.page,'td-chart-source');
    title.id='td-chart-preview-title';d.setAttribute('aria-labelledby',title.id);
    const header=el('header',null,'td-chart-header');const headings=el('div');headings.append(title,label);header.append(headings,close);
    const pane=el('div',null,'td-chart-preview-pane'), footer=el('footer',null,'td-chart-actions');
    const status=el('p',r.kind==='slide'?'This chart is built from PowerPoint text and shapes. Open the original deck at the slide shown above. A PDF copy lets Teacher Desk preview the whole slide.':'Loading the original chart…');
    status.setAttribute('role','status');
    const open=el('button','Open slideshow');open.type='button';open.onclick=()=>openSource(s);
    footer.append(open);pane.append(status);
    d.append(header,pane,footer);document.body.append(d);d.showModal();
    if(r.reference)pane.prepend(referencePanel(d,s,r));
    let url='';
    d.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url);d.remove();},{once:true});
    if(r.kind==='slide')return;
    try{
      const clearer=sceneReadingCopy(r);
      let b;
      if(clearer){
        sceneTypeset(pane,clearer,r);
        status.textContent='The original slide contains a low-resolution image. This readable edition preserves the task and checklist in clear type.';
        const source=el('details',null,'td-scene-original');
        source.append(el('summary','See the original slide crop'));
        source.addEventListener('toggle',async()=>{
          if(!source.open||source.dataset.loaded)return;
          source.dataset.loaded='yes';
          const note=el('p','Loading original crop…');source.append(note);
          try{
            const orig=await picture(s,r);if(!d.open)return;
            url=URL.createObjectURL(orig);
            const img=el('img');img.alt='Original slide crop: '+r.title;img.src=url;note.replaceWith(img);
          }catch(_){note.textContent='The original image could not be loaded.';delete source.dataset.loaded;}
        });
        pane.append(source);
      }else{
        b=await picture(s,r);if(!d.open)return;
        url=URL.createObjectURL(b);
        const img=el('img');img.alt=r.title;img.src=url;pane.insertBefore(img,status);
        status.textContent=r.crop?'Original excerpt from slide '+r.page:r.kind==='pdf'?'Original slide':'Original chart image from the slide';
      }
      if(r.reference||(r.contextOnly&&!r.chart))return;
      const button=el('button',already(s,r)?'Already saved':'Add to Class View');button.type='button';button.disabled=already(s,r);
      button.onclick=async()=>{
        if(already(s,r))return;
        button.disabled=true;
        try{
          if(clearer&&!b)b=await scenePrintImage(r.title,clearer,r);
          const ext=b.type==='image/jpeg'?'jpg':b.type.split('/')[1]||'png';
          const f=new File([b],r.title.replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,86)+'.'+ext,{type:b.type});
          // Use the same upload store and sync flow as a chart the teacher attached by hand.
          const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
          await inboxPut('ac-'+id,f);
          const item={id,subj:r.subj,unit:s.unit,title:r.title,name:f.name,type:f.type,at:Date.now(),tdSlideChart:idFor(s,r)};
          acList().push(item);save();renderAnchorsTeacher();
          status.textContent='Saved to Anchor Charts on this device. Syncing…';
          const uploaded=await timeout(acCloudUp(item,f),10000).catch(()=>false);
          if(uploaded){save();renderAnchorsTeacher();}
          if(typeof kvUvRefresh==='function')kvUvRefresh();
          button.textContent='Saved';
          status.textContent=uploaded?'Saved. It’s ready for Class View on your other devices.':'Saved on this device. Use “not online yet” on the chart to retry sync.';
        }catch(_){button.disabled=false;status.textContent='Could not save the chart. Please try again.';}
      };
      footer.append(button);
    }catch(e){if(d.open)status.textContent=e.message||'Could not load the chart.';}
  }
  const guideIndices=new Map();
  const guideHosts=new WeakMap();
  function guideSources(unit){
    if(typeof tmList!=='function')return [];
    return tmList('reading').filter(x=>x.unit===unit&&x.id&&x.file&&(x.tdEnhancementGuide||/enhancement[\s_-]+guide|\bCEG\b/i.test((x.title||'')+' '+(x.name||'')))&&(/\.pdf$/i.test(x.name||'')||/pdf/i.test(x.type||'')))
      .map(x=>({id:'tm-'+x.id,key:JSON.stringify([x.id,unit,x.at,x.name]),week:Number(((x.title||'')+' '+(x.name||'')).match(/\b(?:week|w)[\s_.-]*(\d+)\b/i)?.[1])||0}));
  }
  function codesIn(line){
    return [...line.matchAll(/\b4\.[A-Z]{1,5}(?:\.\d+)?(?:\.[A-Z])?\b|\bVS\.\d+[a-z]?\b/gi)]
      .map(m=>({code:m[0],desc:line.slice((m.index||0)+m[0].length).trim().replace(/^[\s:;–-]+/,'')}));
  }
  async function guideRows(source){
    const file=await files.blobFor(source);if(!file)return [];
    return withPdf(file,async doc=>{
      const rows=[],wide=[];
      let day=0,lesson=0,prev;
      for(let n=1;n<=Math.min(doc.numPages,32);n++){
        const p=await doc.getPage(n), data=await p.getTextContent();
        const width=p.getViewport({scale:1}).width;
        const lines=new Map();
        for(const item of data.items){
          if(!item.str||!item.transform)continue;
          const x=item.transform[4], y=Math.round(item.transform[5]/3)*3;
          if(x<=width*.26){if(!lines.has(y))lines.set(y,[]);lines.get(y).push([x,item.str]);}
        }
        for(const [,line] of [...lines].sort((a,b)=>b[0]-a[0])){
          const t=line.sort((a,b)=>a[0]-b[0]).map(x=>x[1]).join(' ').replace(/\s+/g,' ').trim();
          const d=t.match(/\bDay\s*(\d+)\b/i), l=t.match(/\bLesson\s*(\d+)\b/i);
          if(d){day=Number(d[1]);lesson=0;prev=null;}
          if(l){lesson=Number(l[1]);prev=null;}
          const found=codesIn(t);
          for(const a of found){
            const row={...a,week:source.week,day,lesson,page:n};
            rows.push(row);prev=row;
          }
          if(!found.length&&prev&&!d&&!l&&t&&prev.desc.length<170)prev.desc=(prev.desc+' '+t).trim().slice(0,200);
        }
        for(const t of data.items)for(const a of codesIn(t.str||''))wide.push({...a,week:source.week,page:n});
        p.cleanup();
      }
      const seen=new Set();
      return (rows.length?rows:wide).filter(x=>{
        const k=[x.code.toUpperCase(),x.week,x.day||0,x.lesson||0].join('|');
        if(seen.has(k))return false;seen.add(k);return true;
      });
    },12000).catch(()=>[]);
  }
  function getGuideIndex(unit){
    const sources=guideSources(unit);
    // Unit 2 includes older viewer-only PDFs. This entry is from its verified Week 1 first page,
    // not an inferred daily assignment or a copy of the PDF.
    const verified=unit==='U2'&&typeof CEG_FILES!=='undefined'&&CEG_FILES.includes('ceg-U2-W1.pdf')&&!sources.some(s=>s.week===1)
      ?[{code:'4.RL.1.C',desc:'Infer what a character is like by using their words, actions, and thoughts.',week:1,day:1,lesson:2,page:1}]:[];
    const key=unit+'|'+JSON.stringify(sources.map(s=>s.key));
    if(!guideIndices.has(key)){
      const result={pending:!!sources.length,rows:verified};
      guideIndices.set(key,result);
      if(result.pending)(async()=>{
        const rows=[...verified];
        for(const source of sources)try{rows.push(...await guideRows(source));}catch(_){}
        result.rows=rows.sort((a,b)=>(a.week||0)-(b.week||0)||(a.page||0)-(b.page||0)||(a.day||0)-(b.day||0));
        result.pending=false;queue();
      })();
    }
    return guideIndices.get(key);
  }
  function draw(sec,subj,sources){
    const found=[];
    const references=[];
    const seen=new Set(), selectedUnit=sec.querySelector('[name=unit]')?.value;
    for(const s of sources.filter(s=>!selectedUnit||s.unit===selectedUnit))for(const r of [...(subj==='writing'?curatedWriting(s):[]),...(map.get(s.key)?.rows||[])]){
      if(r.subj!==subj&&!(r.reference&&subj===s.subj))continue;
      if(r.reference){references.push([s,r]);continue;}
      if(already(s,r))continue;
      const key=idFor(s,r);
      if(seen.has(key))continue;seen.add(key);found.push([s,r]);
    }
    const scanned=sources.filter(s=>map.has(s.key)).length;
    const partial=sources.some(s=>map.get(s.key)?.partial||map.get(s.key)?.failed);
    const unavailable=sources.some(s=>map.get(s.key)?.unsupported);
    const hasSaved=acList().some(x=>x.subj===subj&&x.unit===selectedUnit);
    const checkedThisUnit=sources.filter(x=>x.unit===selectedUnit).every(x=>map.has(x.key));
    const needsIdea=!hasSaved&&!found.length&&checkedThisUnit;
    const guide=needsIdea&&(subj==='reading'||subj==='writing')&&selectedUnit?getGuideIndex(selectedUnit):null;
    const suggestion=needsIdea?ideas.lessonFor(subj,selectedUnit,guide?.rows||[]):null;
    const guidePending=!!guide?.pending;
    const sig=JSON.stringify([scanned,sources.length,partial,unavailable,suggestion,hasSaved,guidePending,found.map(([s,r])=>[s.key,r.page,r.title]),references.map(([s,r])=>[s.key,r.page,r.title])]);
    let box=sec.querySelector('.td-slide-chart-auto');
    if(box?.dataset.signature===sig)return;
    if(!box){box=el('section',null,'td-slide-chart-auto');sec.append(box);}
    box.dataset.signature=sig;
    for(const empty of sec.querySelectorAll('p.muted')){
      if(!box.contains(empty)&&/^No charts yet\./.test(empty.textContent.trim()))empty.hidden=!!found.length;
    }
    const h=el('strong',found.length?'From slideshows ('+found.length+')':'From slideshows');
    const status=el('p',scanned<sources.length?'Checking slideshows ('+scanned+' of '+sources.length+')…':
      !sources.length?'Upload a slideshow to look for anchor charts.':
      found.length?'Open a chart to see the original, or add it to Class View.':'No additional labeled anchor charts found.','muted');
    status.setAttribute('role','status');box.replaceChildren(h,status);
    if(guidePending)box.append(el('p','Checking standards in this unit’s enhancement guides…','muted'));
    if(suggestion)ideas.show(box,suggestion);
    else if(needsIdea&&!guidePending)box.append(el('p','No suggestion yet. This subject has no readable, matching standard for the selected unit. Check the guide or the lesson plan.','muted'));
    const units=new Map();
    for(const [s,r] of found){
      let rows=units.get(s.unit);
      if(!rows){
        const g=el('div',null,'ac-unit');g.dataset.tdResourceUnit=s.unit;g.hidden=!!sec.querySelector('[name=unit]')?.value&&sec.querySelector('[name=unit]').value!==s.unit;g.append(el('b',acUnitName(subj,s.unit)));rows=el('ul',null,'td-source-items');g.append(rows);box.append(g);units.set(s.unit,rows);
      }
      const row=el('li');
      const btn=tdSourceResourceCard('button',r.title,s.title+' · Slide '+r.page+(r.kind==='slide'?' · Opens in PowerPoint':''),'chart');
      btn.onclick=()=>show(s,r);row.append(btn);rows.append(row);
    }
    if(references.length){
      const row=el('details',null,'td-chart-references');
      row.append(el('summary','Chart references, not charts ('+references.length+')'));
      for(const [s,r] of references){
        const line=el('div'), b=tdSourceResourceCard('button',r.title,s.title+' · Slide '+r.page,'reference');
        b.onclick=()=>show(s,r);line.append(b);row.append(line);
      }
      box.append(row);
    }
    if(unavailable)box.append(el('p','Linked or older decks aren’t scanned here. Upload a PowerPoint or PDF copy.','muted'));
    if(partial){
      const p=el('p','Some slides couldn’t be checked. ','muted'), b=el('button','Check again','linkish');b.type='button';
      b.onclick=()=>{for(const s of sources){const e=map.get(s.key);if(e?.failed||e?.partial)map.delete(s.key);}queue();};
      p.append(b);box.append(p);
    }
  }
  function views(){
    if(document.hidden||document.querySelector('#kidView:not([hidden])')?.getClientRects().length)return [];
    return [...document.querySelectorAll('.ac-wrap > details.ac-sec[open]')].filter(x=>x.getClientRects().length&&!x.closest('#kidView')).map(x=>({sec:x,subj:x.querySelector('[data-ac-subj]')?.dataset.acSubj})).filter(x=>groups.includes(x.subj));
  }
  async function run(){
    pending=null;
    if(running){again=true;return;}running=true;
    try{
      for(const {sec,subj} of views()){
        const ss=list(subj), cur=sec.querySelector('[name=unit]')?.value;
        ss.sort((a,b)=>Number(b.unit===cur)-Number(a.unit===cur));
        draw(sec,subj,ss);
        for(const s of ss){
          if(!sec.isConnected||!sec.open||!sec.getClientRects().length||document.hidden)break;
          if(!map.has(s.key)){
            await scanOne(s);
            if(sec.isConnected)draw(sec,subj,ss);
          }
        }
      }
    }finally{running=false;if(again){again=false;queue();}}
  }
  function queue(){if(!pending)pending=setTimeout(()=>run().catch(()=>{}),240);}
  function install(){
    if(typeof acList!=='function'||typeof data==='undefined')return;
    const style=el('style');style.textContent='.td-slide-chart-auto{margin:.7rem 0 .2rem;border:1px solid currentColor;border-radius:.6rem;padding:.55rem .7rem}.td-slide-chart-auto p,.td-slide-chart-auto small{margin:.25em .35em;font-size:.82em}.td-slide-chart-auto ul{margin:.3em 0;padding-inline-start:1em}.td-slide-chart-auto li{margin:.22em 0}.td-slide-chart-auto .ac-chip{white-space:normal;overflow-wrap:anywhere;text-align:left;max-width:100%}.td-slide-chart-dialog{width:min(94vw,1030px);max-width:94vw;max-height:90vh;box-sizing:border-box;overflow:auto;border:1px solid #65529e;border-radius:16px;padding:0;background:#f7f2fd;color:#271f45;box-shadow:0 24px 75px #16152b6b}.td-slide-chart-dialog::backdrop{background:#16152b85}.td-chart-header{display:flex;justify-content:space-between;align-items:flex-start;gap:.65rem;padding:.8rem 1rem;background:#37276b;color:#fff;position:sticky;top:0;z-index:1}.td-chart-header h3,.td-chart-source{margin:0}.td-chart-header h3{font-size:1.22rem}.td-chart-source{font-size:.82rem;margin-top:.25rem;color:#e9ddff}.td-chart-preview-pane{padding:.9rem 1rem}.td-chart-preview-pane img{display:block;width:auto;max-width:100%;max-height:65vh;object-fit:contain;margin:.35rem auto;border-radius:.45rem;box-shadow:0 1px 6px #50476540}.td-chart-preview-pane>p{font-size:.84rem;margin:.6rem 0 .15rem}.td-chart-actions{display:flex;flex-wrap:wrap;gap:.45rem;padding:.7rem 1rem;border-top:1px solid #dfd4ef;background:#eee6fb}.td-slide-chart-dialog button{font:inherit;font-size:.85rem;border:1px solid #8a73c5;border-radius:.45rem;background:#fff;color:#332466;padding:.34rem .58rem;cursor:pointer}.td-slide-chart-dialog button:disabled{opacity:.6;cursor:default}.td-chart-reference{background:#fff1d7;color:#4b331d;border:1px solid #d6ab70;border-radius:.55rem;padding:.6rem .7rem;margin-bottom:.7rem}.td-chart-reference p{margin:.35em 0;font-size:.88rem}.td-chart-reference details,.td-chart-references{margin:.35em 0}.td-chart-reference small{display:block;font-size:.79rem;margin:.22em 0}.td-chart-reference details div{padding:.16rem 0}.td-chart-references>div{margin:.3rem 0}';document.head.append(style);
    document.addEventListener('toggle',e=>{if(e.target.matches?.('details')&&e.target.open&&views().length)queue();},true);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue();});
    document.addEventListener('td:manual-unit',queue);
    document.addEventListener('td:resource-view',queue);
    const watch=new MutationObserver(records=>{
      if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.('.ac-wrap,.ss-sec,.ac-sec:not(.uv-sec)')||n.querySelector?.('.ac-wrap,.ss-sec,.ac-sec:not(.uv-sec)')))))queue();
    });
    watch.observe(document.body,{childList:true,subtree:true});
    const lessonPanel='#rwDays,#mwDays,#vwDays,#rwUnits,#mwUnits,#vwUnits';
    const lessonWatch=new MutationObserver(records=>{if(records.some(r=>r.target.nodeType===1&&r.target.closest?.(lessonPanel)))queue();});
    lessonWatch.observe(document.body,{childList:true,subtree:true});
    document.addEventListener('change',e=>{if(e.target.matches?.('textarea[data-rday],textarea[data-mday],textarea[data-vday],input[type=date]'))queue();});
    queue();
  }
  const inFlight=new Map();
  function scanOne(source){
    if(map.has(source.key))return Promise.resolve(map.get(source.key));
    if(!inFlight.has(source.key)){
      inFlight.set(source.key,scan(source).catch(()=>({rows:[],failed:true})).then(result=>{
        map.set(source.key,result);inFlight.delete(source.key);return result;
      }));
    }
    return inFlight.get(source.key);
  }
  function checkSource(source){
    if(map.get(source.key)?.failed&&!inFlight.has(source.key))map.delete(source.key);
    return scanOne(source);
  }
  return {install,batchSources:list,checkSource,queue,ppt,pdf,heading,sub};
}

function tdAllSubjectMedia(video,chart){
  let busy=false;
  const report=(busy,text)=>document.dispatchEvent(new CustomEvent('td:media-scan-status',{detail:{busy,text}}));
  document.addEventListener('td:scan-all-media',async()=>{
    if(busy||document.querySelector('#kidView:not([hidden])')?.getClientRects().length)return;
    busy=true;
    let checked=0,total=0,skipped=0,partial=0;
    const names={reading:'Reading',writing:'Writing',math:'Math',va:'VA Studies'};
    try{
      const jobs=[],seen=new Set();
      for(const subj of Object.keys(names))for(const [tool,kind] of [[chart,'anchor charts'],[video,'videos']]){
        for(const source of tool.batchSources(subj)){
          const dedupe=kind+source.key;
          if(seen.has(dedupe))continue;seen.add(dedupe);
          jobs.push({tool,kind,subj:source.subj||subj,source});
        }
      }
      total=jobs.length;
      for(const {tool,kind,subj,source} of jobs){
        report(true,'Checking '+names[subj]+' for '+kind+' ('+checked+' of '+total+' checks)…');
        const result=await tool.checkSource(source);
        if(result.failed||result.unsupported)skipped++;
        else if(result.partial)partial++;
        checked++;
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      report(false,total?'Finished '+checked+' checks across all subjects.'+
        (skipped?' '+skipped+' skipped (linked, unsupported, or unreadable).':'')+
        (partial?' '+partial+' only partly readable.':'')+
        ' Open Anchor Charts or Videos for the selected unit.':'No uploaded slides or unit plans were found to scan.');
    }catch(_){report(false,'Scan stopped after '+checked+' of '+total+' checks. Try again.');}
    finally{busy=false;video.queue();chart.queue();}
  });
}

// A book view over the original resource panels: no duplicate forms and no changes to Class View.
function tdBenchmarkBook(){
  const bank={
    U4:{
      url:'https://bubba-production.benchmarkuniverse.com/clever/nnva/X79757',
      // Title/lesson pairs shown in the Benchmark bank or on the matching Teacher Desk Print List.
      materials:[
        ['reading',1,1,'Build Knowledge Words Chart'],
        ['reading',1,2,'Short Read 1 Vocabulary Words Chart'],
        ['writing',1,3,'Mentor Writing Prompt'],
        ['writing',1,3,'Mentor Text'],
        ['reading',1,4,'Short Read 1 Activity'],
        ['writing',1,9,'Two Column Chart: Character Traits'],
        ['writing',1,11,'Three Column Chart: Details and Voice'],
        ['reading',3,7,'Close Reading Questions Response Frame']
      ],
      vocabulary:[
        [1,'Here, Boy',['concerned','skidded']],
        [1,'Something Uneasy in the Air',['contraption','involuntarily']],
        [2,'Ready to Race',['dangled','dank','rein','taken down a peg']],
        [3,'Training',['accustomed','breaking in','weariness','coaxing']]
      ]
    }
  };
  const sources='https://www.hcps.org/departments/docs/Curriculum/RELA/4th%20Grade%20Units%20Scope%20and%20Sequence--Benchmark.pdf#page=4';
  function make(tag,text,cls){
    const n=document.createElement(tag);
    if(text)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function link(text,href,cls){
    const a=make('a',text,cls);
    a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function materialBox(box,record,subject,unit){
    const rows=record.materials.filter(r=>r[0]===subject);
    box.append(make('h4','Benchmark Additional Materials · Unit '+unit.slice(1)),
      make('p','These links open the unit’s bank. Expand the week and select the listed lesson. School sign-in may be required.'));
    box.append(link('Open the Unit '+unit.slice(1)+' materials bank ↗',record.url,'td-material-print-open'));
    for(const week of [...new Set(rows.map(r=>r[1]))].sort((a,b)=>a-b)){
      const group=make('details',null,'td-bench-week');
      group.open=week===1;
      group.append(make('summary','Week '+week));
      const list=make('ul');
      for(const [_,w,lesson,title] of rows.filter(r=>r[1]===week)){
        const item=make('li');
        item.append(make('span','Lesson '+lesson+' · '+title));
        list.append(item);
      }
      group.append(list);box.append(group);
    }
    box.append(make('p','Only confirmed lesson entries are listed here. Open the bank for the full list.'));
  }
  const wordNotes={"concerned":["Worried about someone or something.","Teacher manual p. 136 · Week 1 slide 19"],"skidded":["Slid or slipped.","Teacher manual p. 136 · Week 1 slide 18"],"contraption":["An unusual machine or tool.","Teacher manual p. 152 · Week 1 slide 85"],"involuntarily":["Without doing it on purpose.","Teacher manual p. 152 · Week 1 slide 86 (word family: involuntary)"],"dangled":["Hung loosely.","Student text p. 12 · Week 2 slide 10"],"dank":["Wet and often cold.","Week 2 slide 7"],"rein":["A strap or rope used to control an animal.","Student text p. 12 · Week 2 slide 9"],"taken down a peg":["Made to feel less important.","Week 2 slide 8"]};
  let noteSerial=0;
  function vocabTerm(word){
    const row=make('li',null,'td-bench-term');
    const data=wordNotes[word];if(!data){row.textContent=word;return row;}
    const button=make('button',word,'td-bench-definition-toggle');
    button.type='button';
    const note=make('span',null,'td-bench-postit');
    note.id='td-bench-word-note-'+(++noteSerial);
    note.setAttribute('role','tooltip');
    const label=make('strong',word);
    note.append(label,make('span',data[0]),make('small',data[1]));
    button.setAttribute('aria-describedby',note.id);
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-controls',note.id);
    let shown=false;
    const toggle=on=>{
      shown=on;
      if(on){
        for(const other of document.querySelectorAll('.td-bench-note-open'))if(other!==row){other.classList.remove('td-bench-note-open');other.querySelector('button')?.setAttribute('aria-expanded','false');}
        const r=button.getBoundingClientRect();
        const viewport=document.documentElement.clientWidth;
        const width=Math.min(244,viewport-24);
        note.style.width=width+'px';
        note.style.left=Math.max(12,Math.min(r.left,viewport-width-12))+'px';
        const above=r.bottom+139>window.innerHeight&&r.top>147;
        note.style.top=above?'auto':(r.bottom+4)+'px';
        note.style.bottom=above?(innerHeight-r.top+4)+'px':'auto';
      }
      row.classList.toggle('td-bench-note-open',on);
      button.setAttribute('aria-expanded',String(on));
    };
    row.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')toggle(true);});
    row.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&document.activeElement!==button)toggle(false);});
    button.addEventListener('focus',()=>toggle(true));
    button.addEventListener('blur',()=>toggle(false));
    button.addEventListener('click',()=>toggle(!shown||!matchMedia('(hover:hover)').matches));
    button.addEventListener('keydown',e=>{if(e.key==='Escape'&&shown){e.stopPropagation();toggle(false);}});
    row.append(button,note);
    return row;
  }
  function vocabularyBox(box,record,unit){
    box.append(make('h4','Benchmark Story Vocabulary · Unit '+unit.slice(1)),
      make('p','Target words by story. Hover, focus, or tap a word for its note where the source is verified.'));
    for(const [week,title,words] of record.vocabulary){
      const card=make('div',null,'td-bench-story');
      card.append(make('strong','Week '+week+' · '+title));
      const group=make('ul',null,'td-bench-terms');
      for(const word of words)group.append(vocabTerm(word));
      card.append(group);box.append(card);
    }
    box.append(link('Benchmark Grade 4 scope and sequence ↗',sources,'td-bench-source'));
  }
  function update(){
    for(const f of document.querySelectorAll('#readingCard .td-book-panel[data-td-book-panel="materials"]:not([hidden]) form[data-sm-subj],#readingCard .td-book-panel[data-td-book-panel="words"]:not([hidden]) form[data-vb-subj="reading"]')){
      const vocabulary=f.matches('form[data-vb-subj]');
      const subject=vocabulary?'reading':f.dataset.smSubj;
      if(subject!=='reading'&&subject!=='writing')continue;
      const pane=f.closest('details');
      if(!pane||!pane.getClientRects().length)continue;
      const selected=document.querySelector('#readingCard select[data-td-manual-unit]')?.value;
      const unit=f.querySelector('[name=unit]')?.value||selected||'';
      const record=bank[unit];
      let box=pane.querySelector('.td-bench-additional');
      if(!record){box?.remove();continue;}
      if(box?.dataset.key===unit)continue;
      if(!box){
        box=make('section',null,'td-bench-additional td-material-print');
        box.setAttribute('aria-label',vocabulary?'Benchmark story vocabulary':'Benchmark additional materials');
        if(vocabulary)pane.append(box);else f.after(box);
      }
      box.dataset.key=unit;box.replaceChildren();
      if(vocabulary)vocabularyBox(box,record,unit);else materialBox(box,record,subject,unit);
    }
  }
  const css=make('style');
  css.textContent='.td-bench-additional{border-color:#9ebacc;background:#f5fbff}'+
    '.td-bench-additional>a{display:inline-block;margin:.2rem 0 .45rem}'+
    '.td-bench-week{margin:.42rem 0;padding:.4rem .55rem;border:1px solid #bfd3e2;border-radius:.45rem;background:#fffeff}'+
    '.td-bench-week summary{cursor:pointer;font-weight:750;color:#294c6d}'+
    '.td-bench-story{background:#fff;border:1px solid #ccdaed;border-radius:.45rem;padding:.44rem .58rem;margin:.45rem 0;overflow-wrap:anywhere}'+
    '.td-bench-additional .td-bench-terms{display:flex;flex-wrap:wrap;gap:.3rem}'+
    '.td-bench-additional .td-bench-terms li{display:inline-block;background:#e8f1ff;padding:.17rem .46rem;font-size:.82rem}'+
    '.td-bench-definition-toggle{border:0;padding:0;background:none;color:#203c67;font:inherit;font-weight:680;cursor:help;text-decoration:underline dotted;text-underline-offset:.16em}'+
    '.td-bench-definition-toggle:focus-visible{outline:2px solid #3d60a4;outline-offset:2px;border-radius:2px}'+
    '.td-bench-postit{display:none;position:fixed;z-index:2000;padding:.58rem .68rem;border:1px solid #d6ad4d;border-radius:.36rem .36rem .9rem .36rem;background:#fff1a8;color:#38291b;box-sizing:border-box;box-shadow:0 5px 12px #5f482a3d;font-size:.86rem;line-height:1.35;white-space:normal}'+
    '.td-bench-note-open .td-bench-postit{display:grid;gap:.2rem}.td-bench-postit small{font-size:.73rem;color:#594828}'+
    '.td-bench-source{font-size:.77rem;color:#204f79}';
  document.head.append(css);
  let pending;
  function queue(){
    if(!pending)pending=setTimeout(()=>{pending=0;update();},85);
  }
  document.addEventListener('td:resource-view',queue);
  document.addEventListener('td:manual-unit',queue);
  queue();
}


function tdPrivatePrintSuggestionControls(){
  const label='Private suggestions to review (not on Team Plans)',badgeClass='td-print-suggestion-count';
  const root=document.getElementById('prBox');
  if(!root){
    const wait=new MutationObserver(()=>{
      if(!document.getElementById('prBox'))return;
      wait.disconnect();tdPrivatePrintSuggestionControls();
    });
    wait.observe(document.body,{childList:true,subtree:true});return;
  }
  let queued=false, snapshot=null;
  const txt=n=>(n?.textContent||'').replace(/\s+/g,' ').trim();
  const summaryOf=d=>d?.querySelector(':scope > summary');
  const listOf=d=>d?.querySelector(':scope > .pr-asks');
  const privateDetails=d=>{
    const h=summaryOf(d);
    return Boolean(h&&(listOf(d)||d.dataset.tdPrintReviewEmpty==='1')&&
      [...h.childNodes].filter(n=>!n.classList?.contains(badgeClass)).map(txt).join(' ').trim()===label);
  };
  const dayKey=d=>[...(d?.querySelector(':scope > h4')?.childNodes||[])].filter(n=>n.nodeType===3).map(txt).filter(Boolean).join(' ');
  const collect=()=>[...root.querySelectorAll('.pr-win > .pr-day')].map(day=>({day,key:dayKey(day),details:[...day.children].find(x=>x.tagName==='DETAILS'&&privateDetails(x))})).filter(x=>x.key);
  const pendingButtons=d=>[...(listOf(d)?.querySelectorAll('button[data-pr-judge][data-v="yes"]:not([disabled])')||[])];
  function paint(d){
    const h=summaryOf(d),n=pendingButtons(d).length;let b=h.querySelector('.'+badgeClass);
    if(!b){b=document.createElement('span');b.className=badgeClass;b.setAttribute('aria-live','polite');h.append(b);}
    if(b.textContent!==String(n)){
      b.textContent=String(n);
      const title=n+' '+(n===1?'suggestion':'suggestions')+' to review';
      b.setAttribute('aria-label',title);b.title=title;b.dataset.empty=String(!n);
    }
  }
  function emptyDetails(day){
    const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p');
    d.dataset.tdPrintReviewEmpty='1';s.textContent=label;p.className='td-print-suggestions-done';p.textContent='No suggestions left to review.';
    d.append(s,p);day.append(d);return d;
  }
  function scrollAnchor(n,y){
    const shift=n.getBoundingClientRect().top-y;
    if(!Number.isFinite(shift)||Math.abs(shift)<1)return;
    for(let box=n.parentElement;box;box=box.parentElement){
      if(box.scrollHeight>box.clientHeight+1&&/auto|scroll|overlay/.test(getComputedStyle(box).overflowY)){
        box.scrollTop+=shift;return;
      }
    }
    if(document.scrollingElement)document.scrollingElement.scrollTop+=shift;
  }
  function restore(groups,before){
    for(const item of groups){
      if(!before.open.has(item.key))continue;
      item.details=item.details||emptyDetails(item.day);
      item.details.open=true;
    }
    const item=groups.find(x=>x.key===before.key);
    const h=summaryOf(item?.details);if(!h)return;
    const candidates=[...item.details.querySelectorAll('button[data-pr-judge]:not([disabled])')];
    if(before.hadFocus&&!before.button.isConnected&&!document.activeElement?.closest?.('button,summary,input,select,textarea,a[href]')){
      const focus=candidates.find(b=>b.dataset.prJudge===before.judge)||
        pendingButtons(item.details)[Math.min(before.pendingPosition,pendingButtons(item.details).length-1)]||h;
      focus.focus({preventScroll:true});
    }
    scrollAnchor(h,before.y);
  }
  function refresh(){
    queued=false;
    const groups=collect(),before=snapshot;snapshot=null;
    if(before&&groups.some(x=>x.key===before.key))restore(groups,before);
    for(const x of groups)if(x.details)paint(x.details);
  }
  function queue(){if(!queued){queued=true;queueMicrotask(refresh);}}
  root.addEventListener('click',e=>{
    const b=e.target.closest?.('button[data-pr-judge]'),d=b?.closest('details'),day=d?.closest('.pr-day');
    if(!b||!d||!day||!privateDetails(d)||!d.open||!['yes','no',''].includes(b.dataset.v))return;
    const key=dayKey(day);if(!key)return;
    snapshot={key,judge:b.dataset.prJudge,button:b,hadFocus:document.activeElement===b||e.detail===0,
      open:new Set(collect().filter(x=>x.details?.open).map(x=>x.key)),y:summaryOf(d).getBoundingClientRect().top,
      pendingPosition:Math.max(0,pendingButtons(d).findIndex(x=>x.dataset.prJudge===b.dataset.prJudge))};
    queue();
  },true);
  new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('.'+badgeClass)))queue();}).observe(root,{subtree:true,childList:true});
  queue();
}

function tdDeskAuditFollowup(){
  function paint(){
    const b=document.getElementById('kidToggle');
    if(b&&!tdLiteBoard&&!document.getElementById('td-viewsonic-link')){
      const a=document.createElement('a');a.id='td-viewsonic-link';a.textContent='Open on ViewSonic';
      const u=new URL(location.pathname,location.origin);
      u.searchParams.set('board','lite');
      a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';
      a.title='Open the lighter classroom dashboard for ViewSonic';
      b.after(a);
    }
    for(const dd of document.querySelectorAll('#mathCard dd')){
      if(/^Not added yet\.\s*Send Peeko the Unit 6 plan for daily lessons, targets and standards\.?$/i.test(dd.textContent.trim())){
        dd.textContent='Unit 6 materials are available: open Teacher Manual or Materials for the slides, homework PDFs, and print list. A day-by-day outline of lessons, targets, and standards is not shown in this overview yet.';
      }
    }
  }
  let queued=false;
  const queue=()=>{if(queued)return;queued=true;setTimeout(()=>{queued=false;paint();},0);};
  function start(){
    const s=document.createElement('style');
    s.textContent='#td-viewsonic-link{display:inline-flex;align-items:center;min-height:2.2em;padding:.22em .55em;margin-inline:.18em;border:1px solid currentColor;border-radius:.52em;color:inherit;font-size:.85em;font-weight:700;text-decoration:none;white-space:nowrap}#td-viewsonic-link:is(:hover,:focus-visible){text-decoration:underline}';
    document.head.append(s);
    paint();
    const card=document.getElementById('mathCard');
    if(card)new MutationObserver(queue).observe(card,{subtree:true,childList:true,characterData:true});
    for(const name of ['td:manual-unit','td:resource-view'])document.addEventListener(name,queue);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}

function tdMaterialsPrintTools(mathMaterials){
  const subjects=['reading','writing','math','va'], memo=new WeakMap(), date=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
  let timer,checked=0,loading=false;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const dateLabel=k=>date.format(new Date(k+'T12:00:00Z'));
  function href(f){try{const u=new URL(f?.url||'');if(/^https?:$/.test(u.protocol)&&!u.username&&!u.password)return u.href;}catch(_){}return '';}
  function rowsFor(subj,unit,dates,published,team,cache){
    const items=new Map(), group=subj==='writing'?'reading':subj;
    for(const d of dates){
      const shared=published?.[d];
      const fallback=shared?.subs?.find(s=>s.key===subj||s.key===group)?.what?.match(/\bUnit\s*(\d+)\b/i)?.[1];
      const tagged=prKey(group,d).split('|')[1]||(fallback?'U'+fallback:'');
      if(tagged!==unit||shared?.closed)continue;
      const live=team&&Array.isArray(shared?.print);
      if(!cache.has(d))cache.set(d,live?prViewRows(d):prRowsDay(d));
      for(const r of cache.get(d)||[]){
        if(r.s!==subj||!r.title)continue;
        const title=String(r.title).trim(),f=r.file||null,url=href(f),pages=String(r.pages||f?.page||'');
        if(!title)continue;
        const type=r.kind==='ticket'?'Exit ticket':'Student copy';
        const key=JSON.stringify([title.toLowerCase().replace(/\s+/g,' '),type,pages,url||f?.f||f?.id||f?.name||'']);
        const old=items.get(key);
        if(old){if(!old.dates.has(d))old.dates.set(d,live);}
        else items.set(key,{title,f,url,pages,type,dates:new Map([[d,live]])});
      }
    }
    return [...items.values()];
  }
  function drawMath(pane,unit){
    const group=mathMaterials[unit];
    let box=pane.querySelector('.td-math-unit-downloads');
    if(!group){box?.remove();return;}
    if(box?.dataset.unit===unit)return;
    if(!box){
      box=el('section',null,'td-math-unit-downloads td-material-print');
      const print=pane.querySelector('.td-material-print:not(.td-bench-additional)');
      if(print)print.before(box);else pane.append(box);
    }
    box.dataset.unit=unit;
    const list=el('ul');
    for(const [label,id] of group.items){
      const item=el('li'), a=el('a',label+' ↗','td-math-unit-file');
      a.href='https://chatgpt.com/library?file_id='+encodeURIComponent(id)+'&account_id=personal';
      a.target='_blank';a.rel='noopener noreferrer';item.append(a);list.append(item);
    }
    const progress=el('details',null,'td-math-unit-progress');
    const label=el('label','Last page or day completed ');
    const input=el('input');input.type='text';input.maxLength=100;input.placeholder='e.g. Day 3, page 6';
    const key='td-math-progress-'+unit.slice(1);
    try{input.value=localStorage.getItem(key)||'';}catch(_){}
    input.addEventListener('input',()=>{try{localStorage.setItem(key,input.value);}catch(_){}});
    label.append(input);
    progress.append(el('summary','Daily practice progress'),label,el('small',' Saved in this browser.'));
    box.replaceChildren(el('h4','Unit '+unit.slice(1)+' PDFs · '+group.title),
      el('p','Opens in your ChatGPT account. Answer keys are labeled separately.'),list,progress);
  }
  const normalize=v=>String(v||'').toLowerCase().normalize('NFKD').replace(/\b(?:week|w)\s*\d+\s*(?:lesson|l)\s*\d+\b/g,' ').replace(/\.(pdf|docx?|pptx?)$/,'').replace(/[^a-z0-9]+/g,' ').trim();
  const lessonTag=v=>String(v||'').match(/\b(?:week|w)\s*(\d+)\s*(?:lesson|l)\s*(\d+)\b/i)?.slice(1).map(Number)||null;
  function existingUnitMaterial(pane,x,week,lessons){
    const candidates=[...pane.querySelectorAll('a[href]')].filter(a=>!a.closest('.td-material-print,form')&&a.getClientRects().length);
    const matches=new Set();
    for(const a of candidates){
      const title=(a.getAttribute('title')||a.textContent||'').trim();
      const label=title.replace(/[↗🔗📄]/gu,'').trim();
      const explicit=lessonTag(label);
      if(normalize(label)!==normalize(x.title)||!explicit||explicit[0]!==week||!lessons.includes(explicit[1]))continue;
      const url=href({url:a.href});if(url)matches.add(url);
    }
    return matches.size===1?[...matches][0]:'';
  }
  function draw(pane,subj,unit,items,checking,team){
    const relevant=[...pane.querySelectorAll('a[href]')].filter(a=>!a.closest('.td-material-print,form')&&lessonTag(a.getAttribute('title')||a.textContent)).map(a=>[a.textContent,a.href]);
    const sig=JSON.stringify([unit,checking,team,relevant,items.map(({f,dates,...x})=>[x,[...dates],!!f])]);
    let box=pane.querySelector('.td-material-print:not(.td-bench-additional):not(.td-math-unit-downloads)');
    if(box&&memo.get(box)===sig)return;
    if(!box){box=el('section',null,'td-material-print');pane.append(box);}
    memo.set(box,sig);
    const h=el('h4','From the Print List'+(items.length?' ('+items.length+')':''));
    const info=el('p',checking?'Checking the shared Print List…':items.length?'Student copies and exit tickets grouped by scheduled lesson day, including anything already printed.':'No print items are listed for this subject and unit yet.');
    info.setAttribute('role','status');box.replaceChildren(h,info);
    if(!items.length)return;
    const days=new Map();
    for(const x of items)for(const [d,shared] of x.dates){
      if(!days.has(d))days.set(d,[]);
      days.get(d).push({x,shared});
    }
    let color=0;
    for(const [d,rows] of [...days].sort(([a],[b])=>a.localeCompare(b))){
      const day=el('section',null,'td-material-print-day'),list=el('ul');
      day.dataset.pastel=String(color++%7);
      day.append(el('h5',dateLabel(d)),list);
      for(const {x,shared} of rows){
        const item=el('li'),text=el('div',null,'td-material-print-text');
      const pages=x.pages?'Print '+(/[-–,]/.test(x.pages)?'pages ':'page ')+x.pages+' only':'';
      const bench=subj==='reading'||subj==='writing', tag=lessonTag(x.title);
      const cal=bench&&typeof CAL!=='undefined'?CAL[d]:null;
      const week=cal?.unit===unit?Number(cal.week)||null:null;
      const contextCheck=subj==='reading'&&unit==='U3'&&d==='2026-12-01'&&/^context clues quick check a or b$/i.test(x.title);
      const lesson=tag?'Week '+tag[0]+' · Lesson '+tag[1]:contextCheck?'Week 2 · Day 2 · Lessons 4–6':null;
      const verified=bench&&!x.url&&!x.f?(contextCheck?existingUnitMaterial(pane,x,2,[4,5,6]):tag&&week===tag[0]?existingUnitMaterial(pane,x,week,[tag[1]]):''):'';
      const meta=[x.type,pages,lesson,team&&!shared?'Teacher Desk only':''].filter(Boolean).join(' · ');
      text.append(el('strong',x.title),el('small',meta));item.append(text);
      let b;
      if(verified){b=el('a','Open Benchmark material','td-material-print-open');b.href=verified;b.target='_blank';b.rel='noopener noreferrer';}
      else if(x.url){b=el('a','Open to print','td-material-print-open');b.href=x.url;b.target='_blank';b.rel='noopener noreferrer';}
      else if(x.f&&!x.f.url&&typeof lpOpenItem==='function'){b=el('button','Open to print','td-material-print-open');b.type='button';b.onclick=()=>lpOpenItem(x.f);}
      else if(contextCheck){
        const u=href({url:typeof TM_BU_URL==='string'?TM_BU_URL:'https://www.benchmarkuniverse.com/'});
        b=el('a','Find in Benchmark ↗','td-material-print-open');b.href=u;b.target='_blank';b.rel='noopener noreferrer';
        b.setAttribute('aria-label','Find '+x.title+' in Benchmark Universe; direct file not linked');
        text.append(el('small','Benchmark Additional Resources: Unit 3 → Week 2. Direct file link not verified.'));
      }
      else b=el('span','No file linked','td-material-print-missing');
      if(b.matches('a,button')&&!b.hasAttribute('aria-label'))b.setAttribute('aria-label','Open '+x.title+' to print');
        const actions=el('div',null,'td-cq-row-actions');
        const quiz=el('button','Make Canvas Quiz','cq-make');
        quiz.type='button';quiz.dataset.cqMake=x.title;quiz.dataset.cqSubject={reading:'Reading',writing:'Writing',math:'Math',va:'Virginia Studies'}[subj];
        if(x.url||verified)quiz.dataset.cqUrl=x.url||verified;
        if(x.f?.f){quiz.dataset.cqKey=String(x.f.f);quiz.dataset.cqK=String(x.f.f);}
        quiz.title='Set up a Canvas quiz from '+x.title;
        actions.append(b,quiz);item.append(actions);list.append(item);
      }
      box.append(day);
    }
  }
  function panels(){
    if(document.hidden)return [];
    return [...document.querySelectorAll('.sm-box.td-book-panel:not([hidden]) > details[open]')]
      .map(pane=>{const f=pane.querySelector('form[data-sm-subj]');return {pane,subj:f?.dataset.smSubj,unit:f?.querySelector('[name=unit]')?.value};})
      .filter(x=>subjects.includes(x.subj)&&x.unit&&x.pane.getClientRects().length&&!x.pane.closest('#kidView'));
  }
  function queue(){if(!timer)timer=setTimeout(()=>{timer=null;run();},140);}
  function run(){
    const views=panels();
    for(const {pane,subj,unit} of views)if(subj==='math')drawMath(pane,unit);
    if(!views.length||typeof prKey!=='function'||typeof prViewRows!=='function'||typeof prRowsDay!=='function'||typeof CAL==='undefined')return;
    const team=typeof prHasTeam==='function'&&prHasTeam();
    const published=team&&typeof prPublished!=='undefined'&&prPublishedKey===data.teamKey?prPublished?.days:null;
    if(team&&!loading&&Date.now()-checked>60000&&typeof prRefreshPublished==='function'){
      loading=true;checked=Date.now();Promise.resolve(prRefreshPublished()).catch(()=>{}).finally(()=>{loading=false;queue();});
    }
    const dates=[...new Set([...Object.keys(CAL),...Object.keys(published||{})])].filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    const cache=new Map();
    for(const {pane,subj,unit} of views){
      try{draw(pane,subj,unit,rowsFor(subj,unit,dates,published,team,cache),loading&&!published,team);}
      catch(_){
        if(!pane.querySelector('.td-material-print:not(.td-bench-additional):not(.td-math-unit-downloads)')){
          const box=el('section',null,'td-material-print');box.append(el('h4','From the Print List'),el('p','Could not check the Print List right now.'));pane.append(box);
        }
      }
    }
  }
  const css=el('style');
  css.textContent='.td-material-print{margin:.85rem 0 .15rem;padding:.68rem .75rem;border:1px solid #b9abd5;border-radius:.68rem;background:#fcf7ff;color:#37274d;min-width:0}'+
    '.td-material-print h4{margin:0 0 .28rem;font-size:.98rem}.td-material-print p{margin:.18rem 0 .42rem;font-size:.8rem}'+
    '.td-material-print ul{display:grid;gap:.38rem;list-style:none;padding:0;margin:.38rem 0 0}.td-material-print li{display:flex;align-items:center;justify-content:space-between;gap:.38rem .65rem;flex-wrap:wrap;min-width:0;padding:.47rem .55rem;border:1px solid #e0d3ed;border-radius:.48rem;background:#fffdfb}'+
    '.td-material-print-text{flex:1 1 10rem;min-width:0;overflow-wrap:anywhere}.td-material-print-text strong,.td-material-print-text small{display:block;font-size:.85rem;line-height:1.28}.td-material-print-text small{color:#594b6c;font-size:.74rem;margin-top:.16rem}'+
    '.td-material-print-open{border:1px solid #ac92cf;border-radius:.4rem;padding:.28rem .55rem;background:#eee3f9;color:#432867;font:inherit;font-size:.76rem;font-weight:750;white-space:nowrap;cursor:pointer}.td-material-print-missing{color:#6a5876;font-size:.74rem}';
  css.textContent+='.td-material-print-day{margin:.65rem 0 0;padding:.4rem .45rem .48rem;border-radius:.52rem;border:1px solid #dbc9eb;background:#f4edf9}'+
    '.td-material-print-day[data-pastel="0"]{background:#eaf5ff;border-color:#b0d0ed}.td-material-print-day[data-pastel="1"]{background:#e8f7ee;border-color:#b1dbbf}.td-material-print-day[data-pastel="2"]{background:#fff0e2;border-color:#e9c8a4}.td-material-print-day[data-pastel="3"]{background:#f3eafa;border-color:#d7bce6}.td-material-print-day[data-pastel="4"]{background:#ffeaf1;border-color:#ecc0cf}.td-material-print-day[data-pastel="5"]{background:#fff7d8;border-color:#e3d095}.td-material-print-day[data-pastel="6"]{background:#e6f7f5;border-color:#a8d7cf}'+
    '.td-material-print-day h5{margin:0;color:#3b2c4a;font-size:.82rem;line-height:1.3}'+
    '.td-math-unit-downloads{border-color:#deb788;background:#fff8eb;color:#4c321e}'+
    '.td-math-unit-downloads ul{grid-template-columns:repeat(auto-fit,minmax(min(12rem,100%),1fr))}'+
    '.td-math-unit-downloads li{border-color:#ead5b7;padding:0}'+
    '.td-math-unit-file{display:block;width:100%;padding:.48rem .55rem;overflow-wrap:anywhere;color:#633a19;font-size:.84rem;font-weight:750}'+
    '.td-math-unit-progress{margin-top:.48rem;font-size:.8rem;color:#633a19}.td-math-unit-progress summary{cursor:pointer;font-weight:750}.td-math-unit-progress label{display:block;margin:.4rem 0 .18rem}.td-math-unit-progress input{max-width:100%;box-sizing:border-box;font:inherit}';
  document.head.append(css);
  document.addEventListener('td:resource-view',queue);
  document.addEventListener('td:manual-unit',queue);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue();});
  document.addEventListener('change',ev=>{if(ev.target.matches?.('input[type=date]'))queue();});
  setInterval(()=>{if(!document.hidden&&panels().length)queue();},30000);
  queue();
}

function tdDashboardSubjectLayout(){
  const subjects=[
    {id:'readingCard',name:'Reading & Writing',icon:'📖',tone:'#38bdf8'},
    {id:'mathCard',name:'Math',icon:'🧮',tone:'#fb923c'},
    {id:'vaCard',name:'VA Studies',icon:'🏛️',tone:'#a78bfa'}
  ];
  const ids=subjects.map(x=>x.id);
  const button=(label,cl)=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cl;
    return b;
  };
  let active=ids[0], observer;
  const card=id=>document.getElementById(id);
  const original=id=>document.querySelector('#tiles [data-tile="'+id+'"]');
  const opened=()=>ids.find(id=>card(id)?.classList.contains('topen'));
  function update(){
    const current=opened();if(current)active=current;
    const launcher=document.getElementById('td-subject-launch');
    if(!launcher)return;
    launcher.setAttribute('aria-expanded',String(Boolean(current)));
    launcher.setAttribute('aria-controls',current||active);
  }
  function show(id){
    if(!ids.includes(id)||opened()===id)return;
    original(id)?.click();
    active=id;update();requestAnimationFrame(update);
  }

  function weekly(){
    const w=card('weekCard'), tile=card('tileCard'), content=card('tWeek');
    const heading=w?.querySelector(':scope > h2');
    if(!heading||!tile||!content||w.parentElement!==tile.parentElement)return;
    if(w.nextElementSibling!==tile)tile.before(w);
    for(const el of w.querySelectorAll(':scope > button,:scope > span,:scope > div > button')){
      if(!content.contains(el)&&/^[▾▸▼▶⌄⌃⌵]$/.test(el.textContent.trim()))el.hidden=true;
    }
    if(w.querySelector('#td-week-toggle'))return;
    const title=heading.textContent.trim().replace(/[▾▸▼▶]+$/,'').trim();
    const toggle=button(title||'🗓️ Weekly Schedule','td-week-toggle');
    toggle.id='td-week-toggle';toggle.setAttribute('aria-controls','tWeek');
    const caret=document.createElement('span');caret.setAttribute('aria-hidden','true');caret.textContent='▸';toggle.append(caret);
    const set=open=>{
      toggle.setAttribute('aria-expanded',String(open));content.hidden=!open;
      caret.textContent=open?'▾':'▸';
    };
    // Use a real disclosure button; the desktop/mobile fold handlers still serve other cards.
    w.classList.remove('m-fold','folded','m-collapsed');
    heading.replaceChildren(toggle);set(false);
    toggle.addEventListener('click',e=>{e.stopPropagation();set(content.hidden);});
  }

  function mount(){
    weekly();
    const natives=ids.map(original);
    if(!natives.every(Boolean))return;
    const group=natives[0].parentElement;
    if(!group||!natives.every(b=>b.parentElement===group))return;
    if(!document.getElementById('td-subject-launch')){
      const launcher=button('','tile td-subject-launch');launcher.id='td-subject-launch';
      launcher.style.setProperty('--tc','#38bdf8');
      const icon=document.createElement('span');icon.className='ti';icon.textContent='📚';icon.setAttribute('aria-hidden','true');
      launcher.append(icon,document.createTextNode('Subject Plans'));
      natives[0].before(launcher);
      launcher.addEventListener('click',()=>{const current=opened();if(current)original(current)?.click();else show(active);requestAnimationFrame(update);});
    }
    for(const n of natives)n.classList.add('td-native-subject-tile');
    for(const subject of subjects){
      const pane=card(subject.id);if(!pane||pane.querySelector(':scope > .td-subject-switch'))continue;
      const nav=document.createElement('div');nav.className='td-subject-switch';nav.setAttribute('role','group');nav.setAttribute('aria-label','Switch subject');
      for(const target of subjects){
        const tab=button(target.icon+' '+target.name,'td-subject-choice');tab.dataset.subject=target.id;
        tab.style.setProperty('--subject-tone',target.tone);
        tab.setAttribute('aria-controls',target.id);tab.setAttribute('aria-pressed',String(subject.id===target.id));
        tab.addEventListener('click',e=>{
          show(target.id);
          if(!e.detail)requestAnimationFrame(()=>card(target.id)?.querySelector('.td-subject-choice[aria-pressed=true]')?.focus({preventScroll:true}));
        });
        nav.append(tab);
      }
      const top=pane.querySelector(':scope > .rw-top');if(top)top.before(nav);else pane.prepend(nav);
    }
    if(!observer){
      observer=new MutationObserver(update);
      for(const id of ids){const pane=card(id);if(pane)observer.observe(pane,{attributes:true,attributeFilter:['class']});}
    }
    update();
  }
  const style=document.createElement('style');
  style.textContent=`
#tiles .td-native-subject-tile{display:none!important}
#td-subject-launch[aria-expanded=true]{outline:2px solid color-mix(in srgb,#38bdf8 70%,var(--ink));outline-offset:-2px}
.td-subject-switch{display:flex;flex-wrap:wrap;gap:.4rem;margin:.08rem 2.7rem .8rem 0;align-items:center;position:sticky;top:var(--td-subject-top,8px);z-index:8;padding:.38rem .45rem;background:var(--card,#fff);border:1px solid var(--line,#dad1e5);border-radius:.65rem;box-shadow:0 2px 5px #3f31551a}
.td-subject-choice{border:1px solid color-mix(in srgb,var(--subject-tone) 45%,var(--line));border-radius:.65rem;color:var(--ink);background:color-mix(in srgb,var(--subject-tone) 10%,var(--card));font:inherit;font-size:.89rem;font-weight:750;padding:.52rem .75rem;min-height:2.3rem;cursor:pointer}
.td-subject-choice[aria-pressed=true]{border-color:color-mix(in srgb,var(--subject-tone) 81%,var(--ink));background:color-mix(in srgb,var(--subject-tone) 27%,var(--card));box-shadow:inset 0 -3px 0 color-mix(in srgb,var(--subject-tone) 78%,var(--ink))}
.td-subject-choice:focus-visible,#td-week-toggle:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
#weekCard h2:has(> #td-week-toggle){margin:0;padding:0}
#weekCard h2:has(> #td-week-toggle)::after{content:none!important}
#weekCard:has(#td-week-toggle[aria-expanded=false]){padding-block:.47rem!important;min-height:0!important;align-self:start}
#weekCard > [hidden],#weekCard > div > button[hidden]{display:none!important}
#td-week-toggle{display:flex;align-items:center;justify-content:space-between;gap:.65rem;width:100%;text-align:left;background:transparent;border:0;color:var(--ink);font:inherit;font-weight:750;padding:0;cursor:pointer;min-height:1.85rem}
#td-week-toggle[aria-expanded=true]{margin-bottom:.55rem}
#td-week-toggle span{color:inherit;font-size:1.1em}
#weekCard #tWeek[hidden]{display:none!important}
@media screen{
 html:not(.calm) body > main > #weekCard{grid-area:3 / 1 / auto / -1!important;order:0!important}
 html:not(.calm) body > main > #tileCard{grid-area:4 / 1 / auto / -1!important;order:0!important}
 body:not(.dplanning) > main > #tileCard{display:none!important}
}
@media screen and (min-width:1051px){
 html:not(.calm) body:not(.dplanning) > main > #schedCard{grid-area:2 / 1 / auto / 3}
 html:not(.calm) body.dplanning > main > #weekCard{grid-area:2 / 1 / auto / 3!important}
 html:not(.calm) body.dplanning > main > #tileCard{grid-area:3 / 1 / auto / 3!important}
 html:not(.calm) body.dplanning > main > #todoCard{grid-area:2 / 3 / span 2 / 4!important}
}
@media screen and (min-width:761px) and (max-width:1050px){
 html:not(.calm) body.dplanning > main > #weekCard{grid-area:2 / 1 / auto / 2!important}
 html:not(.calm) body.dplanning > main > #tileCard{grid-area:3 / 1 / auto / 2!important}
 html:not(.calm) body.dplanning > main > #todoCard{grid-area:2 / 2 / span 2 / 3!important}
}
@media print{.td-subject-switch{display:none!important}}
`;
  document.head.append(style);
  mount();
  if(!document.getElementById('td-subject-launch')){
    const ready=new MutationObserver(()=>{mount();if(document.getElementById('td-subject-launch'))ready.disconnect();});
    ready.observe(document.body,{childList:true,subtree:true});
  }
}

function tdResourceBook(){
  const selectors={charts:'.ac-wrap',videos:'.uv-box',materials:'.sm-box',slides:'.ss-box',words:'.vb-box',guides:'.td-enhancement-box',stories:'#rwClub'};
  const tabs={charts:'Anchor Charts',videos:'Videos',materials:'Materials',slides:'Slides',words:'Vocabulary',guides:'Guides',stories:'Story Club'};
  const ids=['readingCard','mathCard','vaCard'], picked=new Map();
  const scanState={busy:false,text:''};
  let timer;
  function make(tag,txt,cl){
    const x=document.createElement(tag);if(txt)x.textContent=txt;if(cl)x.className=cl;return x;
  }
  function decoratePage(box,key,paired){
    for(const pane of box.children){
      if(pane.tagName!=='DETAILS')continue;
      if(!pane.open)pane.open=true;
      const f=pane.querySelector('form');
      const d=f?.dataset||{};
      const s=d.acSubj||d.uvSubj||d.ssSubj||d.smSubj||d.vbSubj;
      if(!pane.matches('#td-enhancement-guides')){
        if(paired&&['reading','writing'].includes(s)){
          pane.dataset.tdBookPage=s==='reading'?'Reading':'Writing';
          pane.setAttribute('aria-label',pane.dataset.tdBookPage+' '+tabs[key]);
        }else{
          delete pane.dataset.tdBookPage;pane.setAttribute('aria-label',tabs[key]);
        }
      }
    }
  }
  function mount(){
    for(const id of ids){
      const grid=document.querySelector('#'+id+' .res-grid');if(!grid)continue;
      if(id==='readingCard'){
        const club=document.getElementById('rwClub');
        if(club?.parentElement?.id===id)grid.append(club);
      }
      const native=[...grid.children];
      const list=Object.entries(selectors).map(([k,q])=>[k,native.find(n=>n.matches(q))]).filter(x=>x[1]);
      if(!list.length)continue;
      const available=list.map(([k])=>k), active=available.includes(picked.get(id))?picked.get(id):available[0];
      const sig=available.join(',');
      grid.classList.add('td-resource-book');
      let tabBar=grid.querySelector(':scope > .td-book-tabs');
      if(!tabBar){
        tabBar=make('div',null,'td-book-tabs');tabBar.setAttribute('role','tablist');
        tabBar.setAttribute('aria-label',({readingCard:'Reading & Writing',mathCard:'Math',vaCard:'VA Studies'})[id]+' resource book');
        // Keep the native Manual / Anchor Charts siblings adjacent. Place the tabs above the book using CSS order.
        grid.append(tabBar);
      }
      if(tabBar.dataset.tabs!==sig){
        tabBar.dataset.tabs=sig;
        tabBar.replaceChildren(...list.map(([k])=>{
          const b=make('button',tabs[k],'td-book-tab');b.type='button';b.id=id+'-book-tab-'+k;b.dataset.tdBookTab=k;
          b.setAttribute('role','tab');b.setAttribute('aria-controls',id+'-book-page-'+k);return b;
        }));
      }
      let control=grid.querySelector(':scope > .td-book-scan');
      if(!control){
        control=make('div',null,'td-book-scan');
        const b=make('button','Scan all subjects');b.type='button';b.dataset.tdScanAll='';
        const status=make('span');status.setAttribute('role','status');control.append(b,status);grid.append(control);
      }
      control.querySelector('button').disabled=scanState.busy;
      control.querySelector('[role=status]').textContent=scanState.text;
      for(const [key,box] of list){
        // Existing anchor wrapper IDs are part of Teacher Desk's renderer.
        const b=tabBar.querySelector('[data-td-book-tab="'+key+'"]');
        if(!box.id)box.id=id+'-book-page-'+key;
        b.setAttribute('aria-controls',box.id);
        b.setAttribute('aria-selected',String(key===active));b.tabIndex=key===active?0:-1;
        box.classList.add('td-book-panel');box.dataset.tdBookPanel=key;
        const paired=[...box.children].filter(x=>x.tagName==='DETAILS').length===2;
        box.classList.toggle('td-book-pair',paired);
        box.hidden=key!==active;
        box.setAttribute('role','tabpanel');box.setAttribute('aria-labelledby',b.id);
        if(key===active)decoratePage(box,key,paired);
      }
    }
    document.dispatchEvent(new Event('td:resource-view'));
  }
  function schedule(){if(!timer)timer=setTimeout(()=>{timer=null;mount();},40);}
  function move(btn,focus=false){
    const card=btn.closest('#readingCard,#mathCard,#vaCard');if(!card)return;
    picked.set(card.id,btn.dataset.tdBookTab);mount();
    if(focus)document.getElementById(btn.id)?.focus({preventScroll:true});
  }
  document.addEventListener('click',e=>{const b=e.target.closest?.('[data-td-book-tab]');if(b)move(b);});
  document.addEventListener('keydown',e=>{
    const b=e.target.closest?.('[data-td-book-tab]');if(!b||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const all=[...b.parentElement.querySelectorAll('[data-td-book-tab]')], i=all.indexOf(b);
    const n=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowRight'?1:all.length-1))%all.length;
    e.preventDefault();move(all[n],true);
  });
  document.addEventListener('click',e=>{
    if(e.target.closest?.('[data-td-scan-all]')&&!scanState.busy)
      document.dispatchEvent(new Event('td:scan-all-media'));
  });
  document.addEventListener('td:media-scan-status',e=>{
    Object.assign(scanState,e.detail);
    for(const box of document.querySelectorAll('.td-book-scan')){
      box.querySelector('button').disabled=scanState.busy;
      box.querySelector('[role=status]').textContent=scanState.text;
    }
  });
  const paint=make('style');
  paint.textContent=`
.res-grid.td-resource-book{row-gap:.25rem}
.td-book-scan{grid-column:1/-1;order:0;display:flex;flex-wrap:wrap;align-items:center;gap:.45rem;font-size:.82rem;margin:.25rem .35rem}
.td-book-scan button{border:1px solid #8a73c5;background:#eee5fa;color:#342161;border-radius:.45rem;font:inherit;font-weight:750;padding:.32rem .54rem}
.td-book-scan button:disabled{opacity:.65}
.td-resource-book .td-book-tabs,.td-resource-book .td-book-panel{grid-column:1/-1;min-width:0;max-width:100%;box-sizing:border-box}
.td-resource-book .td-book-tabs{order:1;display:flex;flex-wrap:wrap;gap:.28rem;align-items:flex-end;margin:.4rem .32rem -.29rem;padding:0 .42rem;z-index:1;position:relative}
.td-resource-book .td-book-tab{background:#edcead;color:#422c2b;border:1px solid #986044;border-bottom:0;border-radius:.52rem .52rem 0 0;box-shadow:inset 0 2px #fff1ce;min-height:2.05rem;padding:.32rem .62rem;font-size:.84rem;font-weight:790}
.td-resource-book .td-book-tab:nth-child(2){background:#e4d8f7}.td-resource-book .td-book-tab:nth-child(3){background:#e4e9bf}.td-resource-book .td-book-tab:nth-child(4){background:#f2d4da}.td-resource-book .td-book-tab:nth-child(5){background:#d4e7ef}.td-resource-book .td-book-tab:nth-child(6){background:#f5e3ba}.td-resource-book .td-book-tab:nth-child(7){background:#eadcf7}#rwClub.td-book-panel .sc-tile{margin:0;box-shadow:none}
.td-resource-book .td-book-tab[aria-selected=true]{background:#fff1d7;color:#321f23;border-color:#8e5b46;box-shadow:inset 0 2px #fff8e9;transform:translateY(1px)}
.td-resource-book .td-book-tab:focus-visible{outline:2px solid #5c37a6;outline-offset:1px}
.td-resource-book .td-book-panel{order:2;display:block!important;margin:0 0 .5rem!important;padding:.68rem .8rem .84rem!important;overflow:visible;min-height:clamp(15rem,43vh,30rem);height:auto;border:1px solid #986044;border-radius:.38rem 1rem .62rem .62rem;background:#fff1d7;color:#332333;box-shadow:inset 0 -4px #ead1ae,inset 0 -7px #fff1d7,0 3px #895745,0 5px #67423d}
.td-resource-book .td-book-panel[hidden]{display:none!important}
.td-resource-book .td-book-panel.td-book-pair{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:.85rem;background:linear-gradient(90deg,#fff4dd 0%,#fcebd2 48.8%,#d6ad89 49.8%,#e3bd94 50.2%,#fff1d7 51.25%,#fff5de 100%)}
.td-resource-book .td-book-panel.td-book-pair[hidden]{display:none!important}
.td-resource-book .td-book-panel>details{display:block;border:0!important;box-shadow:none!important;background:none!important;color:inherit;min-width:0;padding:.25rem .26rem!important;margin:0!important}
.td-resource-book .td-book-panel>details>summary{display:none!important}
.td-resource-book .td-book-panel>details[data-td-book-page]::before{content:attr(data-td-book-page);display:block;color:#4b307f;font-size:1rem;font-weight:850;margin:0 0 .35rem;padding-bottom:.16rem;border-bottom:1px solid #c9a481}
.td-resource-book .td-book-panel>details[data-td-book-page=Writing]::before{color:#a62259}
.td-resource-book .td-book-panel .muted{color:#5e483e}
.td-resource-book .td-book-panel .ac-form,.td-resource-book .td-book-panel .ss-form,.td-resource-book .td-book-panel .sm-form{max-width:100%;min-width:0;flex-wrap:wrap}
.td-resource-book .td-book-panel input:not([type=hidden]):not([hidden]),.td-resource-book .td-book-panel textarea{min-width:0;max-width:100%}
@media(max-width:640px){.td-resource-book .td-book-panel.td-book-pair{grid-template-columns:minmax(0,1fr);background:#fff1d7}.td-resource-book .td-book-tabs{padding:0 .1rem;gap:.18rem;margin-inline:.18rem}.td-resource-book .td-book-tab{font-size:.77rem;padding:.3rem .42rem}.td-resource-book .td-book-panel{padding-inline:.55rem!important}}
`;
  document.head.append(paint);
  const lookup=Object.values(selectors).join(',')+',.res-grid,details.ac-sec,#td-enhancement-guides';
  const mo=new MutationObserver(rs=>{
    if(rs.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.(lookup)||n.querySelector?.(lookup)))))schedule();
  });
  mo.observe(document.body,{childList:true,subtree:true});
  // Reopening a subject toggles its class without reopening the selected details pane.
  const subjectVisibility=new MutationObserver(rs=>{
    if(rs.some(r=>ids.includes(r.target.id)))schedule();
  });
  subjectVisibility.observe(document.body,{attributes:true,attributeFilter:['class','hidden'],subtree:true});
  mount();
}

// Local PowerPoint fallback for decks that do not ship an embedded cover image.
// The bundled renderer runs in a short-lived worker with network disabled.
function tdFirstSlidePreview(){
  let source;
  async function workerUrl(){
    if(!source){
      source=(async()=>{
        if(!globalThis.DecompressionStream||!globalThis.Worker)throw Error('First-slide renderer unavailable in this browser');
        const r=await fetch(new URL('first-slide-worker.js.gz?v=1',location.href));
        if(!r.ok)throw Error('First-slide renderer failed to load');
        const b=await r.arrayBuffer(), bytes=new Uint8Array(b);
        const code=bytes[0]===31&&bytes[1]===139?
          await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).blob():new Blob([b]);
        return URL.createObjectURL(code.slice(0,code.size,'application/javascript'));
      })().catch(e=>{source=null;throw e;});
    }
    return source;
  }
  async function render(file){
    if(!file||file.size>60*1024*1024)return null;
    const url=await workerUrl(), bytes=await file.arrayBuffer();
    const svg=await new Promise((ok,no)=>{
      const w=new Worker(url);
      const timer=setTimeout(()=>finish(no,Error('First-slide rendering timed out')),12000);
      function finish(fn,value){clearTimeout(timer);w.terminate();fn(value);}
      w.onmessage=e=>e.data?.svg?finish(ok,e.data.svg):finish(no,Error(e.data?.error||'First-slide preview failed'));
      w.onerror=()=>finish(no,Error('First-slide worker failed'));
      w.postMessage(bytes,[bytes]);
    });
    const svgUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    try{
      const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=svgUrl;});
      const cv=document.createElement('canvas'), ratio=Math.min(1,680/Math.max(img.naturalWidth,img.naturalHeight));
      cv.width=Math.max(1,Math.round(img.naturalWidth*ratio));cv.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      const ctx=cv.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,0,0,cv.width,cv.height);
      return await new Promise(ok=>cv.toBlob(ok,'image/png'));
    }finally{URL.revokeObjectURL(svgUrl);}
  }
  return {render};
}

async function tdCoverPdf(file){
  const lib=await tdMediaFiles.timed(pvPdfjs(),6500);
  const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
  try{
    return await tdMediaFiles.timed(task.promise.then(async doc=>{
      const page=await doc.getPage(1), natural=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(1.4,680/Math.max(natural.width,natural.height))});
      const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport}).promise;
      return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    }),12000);
  }finally{task.destroy().catch(()=>{});}
}

function tdStartCoverQueue(){
  if(typeof pvDecorate!=='function')return;
  let pending,busy=false,again=false;
  const checked=new Set();
  const queue=()=>{if(!pending)pending=setTimeout(()=>{pending=null;run().catch(()=>{});},65);};
  async function run(){
    if(busy){again=true;return;}
    if(document.hidden)return;
    busy=true;
    try{
      pvDecorate();
      for(const chip of document.querySelectorAll('.ss-box:not([hidden]) .pv-card')){
        if(!chip.getClientRects().length||chip.closest('[hidden]'))continue;
        const btn=chip.querySelector('[data-ss-open]'), it=btn&&pvItem(btn);
        if(!it)continue;
        const hint=chip.querySelector('.pv-ico');
        if(pvUrls[it.k]){pvShow(chip,pvUrls[it.k]);continue;}
        if(checked.has(it.k)){if(hint)hint.textContent='Open slideshow';continue;}
        checked.add(it.k);
        if(hint)hint.textContent='Loading slide one…';
        let url='';
        try{
          const {x,k}=it, n=x.name||'';
          chip.dataset.tdCover='checking';
          if(x.url){
            url=await tdMediaFiles.timed(pvMake(it),12000);
          }else{
            let image=await tdMediaFiles.timed(inboxGet('td-first-v2-'+k),3000).catch(()=>null)
              ||await tdMediaFiles.timed(inboxGet('pv-'+k),3000).catch(()=>null);
            if(!image){
              const file=await tdMediaFiles.blobFor({id:k});
              chip.dataset.tdCover=file?'reading-file':'file-unavailable';
              if(file&&(/pdf/i.test(x.type||'')||/\.pdf$/i.test(n)))image=await tdCoverPdf(file);
              else if(file&&/\.(pptx|ppsx|potx)$/i.test(n)){
                image=await pvZipPic(file).catch(()=>null);
                if(!image&&!tdLiteBoard)image=await tdFirstSlide.render(file);
              }else if(file)image=await pvZipPic(file).catch(()=>null);
              if(image)tdMediaFiles.timed(inboxPut('td-first-v2-'+k,image),3000).catch(()=>{});
            }
            if(image)url=URL.createObjectURL(image);
          }
        }catch(e){chip.dataset.tdCover='preview-error';chip.querySelector('.pv-thumb').title=btn.title+' · '+String(e?.message||'Preview unavailable').slice(0,90);}
        if(url){
          chip.dataset.tdCover='ready';
          pvUrls[it.k]=url;
          for(const tile of document.querySelectorAll('.ss-box .pv-card'))if(tile.dataset.pvKey===it.k)pvShow(tile,url);
        }else if(hint)hint.textContent='Open slideshow';
      }
    } finally {busy=false;if(again){again=false;queue();}}
  }
  document.addEventListener('td:manual-unit',queue);
  document.addEventListener('visibilitychange',queue);
  document.addEventListener('click',e=>{if(e.target.closest?.('[data-td-book-tab],#readingCard,#mathCard,#vaCard'))queue();});
  const observer=new MutationObserver(rs=>{if(rs.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('.ss-box,.ss-sec')||n.querySelector?.('.ss-sec')))))queue();});
  observer.observe(document.body,{childList:true,subtree:true});
  queue();
}

function tdVAUnitSections(){
  const types=[
    [/^daily lessons$/i,'daily'],
    [/^IXL skills\s*\(Grade 4\)$/i,'ixl4'],
    [/^IXL skills\s*\(Grade 5\)$/i,'ixl5'],
    [/^fluency passages$/i,'fluency']
  ];
  function items(dd){
    const nodes=[...dd.childNodes];
    if(!nodes.some(n=>n.nodeType===3&&/\s·\s/.test(n.textContent)))return;
    const list=document.createElement('ul');
    list.className='td-va-practice-list';
    let item=document.createElement('li');
    const flush=()=>{
      if(item.textContent.trim()||item.children.length)list.append(item);
      item=document.createElement('li');
    };
    for(const n of nodes){
      if(n.nodeType===1&&n.matches('span.muted')&&/^\s*·/.test(n.textContent)){
        flush();n.classList.add('td-va-source');dd.append(n);continue;
      }
      if(n.nodeType!==3){item.append(n);continue;}
      const parts=n.textContent.split(/\s+·\s+/);
      for(let i=0;i<parts.length;i++){
        if(i)flush();
        if(parts[i])item.append(parts[i]);
      }
      n.remove();
    }
    flush();
    dd.prepend(list);
  }
  function render(){
    const root=document.getElementById('vwUnits');if(!root)return;
    for(const dl of root.querySelectorAll('.unit > dl:not(.td-va-sections)')){
      const pairs=[...dl.children].filter(e=>e.tagName==='DT').map(dt=>[dt,dt.nextElementSibling]).filter(([dt,dd])=>dd?.tagName==='DD');
      if(!pairs.some(([dt])=>types[0][0].test(dt.textContent.trim())))continue;
      if(pairs.length*2!==dl.children.length)continue;
      dl.classList.add('td-va-sections');
      for(const [dt,dd] of pairs){
        const type=types.find(([rx])=>rx.test(dt.textContent.trim()))?.[1]||'other';
        const card=document.createElement('div');
        card.className='td-va-section td-va-'+type;
        dl.insertBefore(card,dt);card.append(dt,dd);
        if(type==='ixl4'||type==='ixl5'||type==='fluency')items(dd);
      }
    }
  }
  const css=document.createElement('style');
  css.textContent='#vwUnits .td-va-sections{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.64rem;margin:.65rem 0 .85rem}'+
    '#vwUnits .td-va-section{grid-column:1/-1;min-width:0;padding:.68rem .82rem;border:1px solid var(--va-border,#c7c8e9);border-left:4px solid var(--va-accent,#7250a7);border-radius:.65rem;background:var(--va-bg,#f8f5ff);color:#25334f}'+
    '#vwUnits :is(.td-va-ixl4,.td-va-ixl5){grid-column:auto;--va-border:#bed9ca;--va-accent:#238155;--va-bg:#f2fbf5}'+
    '#vwUnits .td-va-ixl5{--va-border:#bdd5ef;--va-accent:#3171a2;--va-bg:#f1f7ff}'+
    '#vwUnits .td-va-fluency{--va-border:#e8cfab;--va-accent:#b36e20;--va-bg:#fff8ec}'+
    '#vwUnits .td-va-section>dt{font-size:.88rem;font-weight:800;color:#26334f;margin:0 0 .38rem}'+
    '#vwUnits .td-va-section>dd{margin:0;font-size:.86rem;min-width:0}'+
    '#vwUnits .td-va-section .va-lessons{margin:.15rem 0 0;padding-left:1.22rem;list-style:decimal}'+
    '#vwUnits .td-va-section .va-lessons li{padding:.29rem .16rem;line-height:1.45}'+
    '#vwUnits .td-va-practice-list{list-style:none;display:grid;gap:.33rem;padding:0;margin:0}'+
    '#vwUnits .td-va-practice-list>li{margin:0;padding:.28rem .46rem;border-radius:.4rem;border:1px solid var(--va-border);background:#fff;overflow-wrap:anywhere}'+
    '#vwUnits .td-va-fluency .td-va-practice-list{grid-template-columns:repeat(auto-fit,minmax(min(13rem,100%),1fr))}'+
    '#vwUnits .td-va-source{display:block;margin-top:.35rem}'+
    '@media(max-width:720px){#vwUnits .td-va-sections{grid-template-columns:minmax(0,1fr)}}';
  document.head.append(css);
  let queued=false;
  const queue=()=>{if(!queued){queued=true;setTimeout(()=>{queued=false;render();},65);}};
  new MutationObserver(records=>{
    if(records.some(r=>r.target.nodeType===1&&(r.target.closest('#vwUnits')||[...r.addedNodes].some(n=>n.nodeType===1&&(n.id==='vwUnits'||n.querySelector('#vwUnits'))))))queue();
  }).observe(document.body,{childList:true,subtree:true});
  queue();
}

function tdHabitatGlass(){
  const root=document.getElementById('kidView');if(!root)return;
  const doc=document.documentElement, key='td-habitat-guestbook-v1';
  doc.classList.remove('td-pets-home');
  const make=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n;};
  const button=(txt,cls)=>{const n=make('button',txt,cls);n.type='button';return n;};
  const norm=x=>String(x??'').trim().toLowerCase();
  const isKoda=p=>[p?.id,p?.name,p?.kind].some(x=>norm(x)==='koda'||norm(x).startsWith('koda-'))||norm(p?.id)==='husky';
  const native=()=>{try{const z=typeof zoo==='function'?zoo():null;return Array.isArray(z)?z:null;}catch(_){return null;}};
  const model=p=>typeof PET_KINDS!=='undefined'?PET_KINDS[p.kind]:null;
  const pid=(p,i)=>String(p.id??p.uid??p.hatchedAt??p.bornAt??[p.kind,p.name,i].join(':'));
  function collectionSlot(rows){
    if(!rows?.length||typeof data!=='object'||!data||typeof save!=='function')return null;
    let matches=[]; const seen=new Set();
    const same=(v)=>v===rows||(v.length===rows.length&&v.every((p,i)=>p===rows[i]||
      (p?.id!=null&&p.id===rows[i]?.id&&p.kind===rows[i]?.kind&&p.name===rows[i]?.name)));
    const walk=(o,depth)=>{
      if(!o||seen.has(o)||Object.getPrototypeOf(o)!==Object.prototype)return;
      seen.add(o);
      for(const k of Object.keys(o)){
        const v=o[k];
        if(Array.isArray(v)&&same(v))matches.push({o,k,v,exact:v===rows});
        else if(depth&&v&&typeof v==='object'&&!Array.isArray(v))walk(v,depth-1);
      }
    };
    walk(data,2);
    const exact=matches.filter(m=>m.exact);if(exact.length===1)return exact[0];
    return matches.length===1?matches[0]:null;
  }
  const EMPTY='No habitat recorded';
  function rooms(hab){
    const out=new Map();
    for(const room of hab?.querySelectorAll('[data-hab]')||[]){
      const label=room.querySelector('.kv-hab-name')?.textContent.trim().replace(/\s*·\s*\d+\s*$/,'').replace(/^[^\p{L}\p{N}]+\s*/u,'');
      if(label)out.set(String(room.dataset.hab),label);
    }
    return out;
  }
  function residents(hab,rows){
    const r=rooms(hab), animals=[...(hab?.querySelectorAll('.kv-critter')||[])];
    return (rows||[]).map((p,i)=>{
      const id=pid(p,i), name=String(p.name||model(p)?.name||'Class pet').trim().slice(0,80);
      const marks=animals.filter(n=>[n.dataset.id,n.dataset.pet,n.dataset.critter,n.dataset.petId,n.dataset.pid,n.dataset.zid].map(String).includes(id));
      const mark=marks.length===1?marks[0]:null;
      const roomsFor=[mark?.dataset.tdHabHome,p.home,p.habitat,p.hab,model(p)?.habitat,model(p)?.hab,model(p)?.home,p.room,mark?.dataset.room];
      const label=roomsFor.map(v=>r.get(String(v))||[...r.values()].find(n=>norm(n)===norm(v))).find(Boolean);
      return {p,id,name,habitat:label||EMPTY,mark,keep:isKoda(p)};
    }).filter(p=>!p.keep);
  }
  function ledger(){
    try{
      const o=JSON.parse(localStorage.getItem(key)||'null');
      if(o&&Array.isArray(o.entries)&&o.counts&&typeof o.counts==='object')return o;
    }catch(_){}
    return {entries:[],counts:{},high:null,total:0};
  }
  function storeBook(o){
    try{const value=JSON.stringify(o);localStorage.setItem(key,value);return localStorage.getItem(key)===value;}catch(_){return false;}
  }
  function jar(){
    try{const n=typeof pet==='function'?pet()?.stars:null;if(Number.isInteger(n)&&n>=0&&n<=10)return [n,10];}catch(_){}
    for(const n of document.querySelectorAll('[data-td-jar-count],#kvDockJar,[data-kv-dock="jar"]')){
      const m=n.textContent.match(/(\d{1,2})\s*\/\s*(\d{1,2})/),raw=n.getAttribute('data-td-jar-count');
      if(m&&Number(m[1])<=Number(m[2])&&Number(m[2])<=60)return [Number(m[1]),Number(m[2])];
      if(raw!==null&&/^\d{1,2}$/.test(raw)&&Number(raw)<=60)return [Number(raw),10];
    }
    return null;
  }
  function recordHatches(o,list){
    const p=typeof pet==='function'?pet():null;
    if(p&&typeof tdNativeStarArchive==='function'&&tdNativeStarArchive(p)&&typeof save==='function')save();
    const archive=Array.isArray(p?.tdStarAwards)?p.tdStarAwards:[];
    const cutoff=Number(p?.tdStarCoverageAt)||Infinity;
    const countAfter=stamp=>archive.reduce((n,e)=>n+(e&&Number.isFinite(e.at)&&e.at>stamp&&!e.removed?1:0),0);
    for(const item of list){
      const h=Number(item.p?.hatchedAt), moved=Number(item.p?.at);
      if(h>=cutoff&&Number.isFinite(h)){item.stars=countAfter(h);item.starBasis='hatch';}
      else if(Number.isFinite(h)&&h>0){item.stars=countAfter(h);item.starBasis='since-hatch-lower';}
      else if(Number.isFinite(moved)&&moved>0){item.stars=countAfter(moved);item.starBasis='move-in';}
      else{item.stars=null;item.starBasis='missing';}
    }
  }
  function track(hab,finishing=false,write=true){
    const o=ledger(), previous=JSON.stringify(o), list=residents(hab,native()), now=new Date().toISOString();
    const count=jar();
    if(count){
      const [n,cap]=count;
      if(o.high==null)o.high=n;
      else if(n===0&&o.high>=cap)o.high=0;
      else if(n>o.high){o.total+=n-o.high;o.high=n;}
    }
    recordHatches(o,list);
    for(const item of list){
      const stars=item.stars, existing=o.entries.find(e=>e.id===item.id&&e.habitat===item.habitat);
      if(existing){if(existing.name!==item.name)existing.name=item.name;if(finishing)existing.departed=now;}
      else if(item.habitat!==EMPTY||finishing)o.entries.push({id:item.id,name:item.name,habitat:item.habitat,signed:now,...(finishing?{departed:now}:{})});
      if(finishing)for(const e of o.entries){if(e.id===item.id){e.departed=now;e.stars=stars;e.starBasis=item.starBasis;}}
    }
    const saved=!write||JSON.stringify(o)===previous||storeBook(o);
    return {o,list,saved};
  }
  function openDialog(titleText){
    if(document.getElementById('td-pet-release-warning'))return null;
    const panel=make('dialog',null,'td-pet-release-warning');if(typeof panel.showModal!=='function')return null;
    panel.id='td-pet-release-warning';
    const title=make('h2',titleText);title.id='td-pet-release-title';
    panel.setAttribute('aria-labelledby',title.id);
    const prior=document.activeElement;
    const close=()=>{panel.remove();if(prior?.isConnected)prior.focus();};
    panel.addEventListener('close',close,{once:true});
    document.body.append(panel);panel.append(title);return {panel,title};
  }
  function guestbook(hab){
    const dlg=openDialog('Habitat Guestbook');if(!dlg)return;
    const {panel}=dlg, book=track(hab).o, groups=new Map([...rooms(hab).values()].map(n=>[n,[]]));
    for(const e of book.entries){if(!groups.has(e.habitat))groups.set(e.habitat,[]);groups.get(e.habitat).push(e);}
    const intro=make('p','A sign-in book for the pets who called each habitat home. Signatures stay after pets leave.');
    const tabs=make('div',null,'td-book-pages');
    for(const [name,entries] of groups){
      const d=make('details'),line=make('summary',name+' · '+entries.length),list=make('ul');
      for(const e of entries)list.append(make('li',e.name+(e.departed?' · departed':'')+(Number.isFinite(e.stars)?' · '+(e.starBasis==='hatch'?'':'at least ')+e.stars+' stars':'')));
      d.append(line,entries.length?list:make('p','No signatures yet.'));tabs.append(d);
      if(entries.length&&!tabs.querySelector('details[open]'))d.open=true;
    }
    if(!groups.size)tabs.append(make('p','No signatures yet.'));
    const close=button('Close guestbook');close.onclick=()=>panel.close();
    panel.append(intro,tabs,close);panel.showModal();close.focus();
  }
  function sprite(item){
    const b=make('span',null,'td-farewell-pet');
    const live=item.mark?.querySelector('.ico')||window.roamPets?.pets?.find(p=>String(p.id)===item.id)?.el?.querySelector('.hp-rot i');
    if(live){const copy=live.cloneNode(true);copy.removeAttribute('id');b.append(copy);}
    else if(model(item.p)?.stages?.length){const poses=model(item.p).stages;b.innerHTML=poses[poses.length-1];}
    else b.textContent='🐾';
    b.setAttribute('aria-hidden','true');return b;
  }
  function kodaSprite(){
    const n=make('span',null,'td-farewell-koda');
    const el=document.getElementById('husky'), art=el?.querySelector('img,svg');
    if(art){
      const copy=art.cloneNode(true), originals=[art,...art.querySelectorAll('*')], nodes=[copy,...copy.querySelectorAll('*')];
      const ids=new Map();let counter=0;
      for(const el of nodes){if(el.id){const value='td-farewell-koda-'+(++counter);ids.set(el.id,value);el.id=value;}}
      for(const [i,el] of nodes.entries()){
        const css=getComputedStyle(originals[i]);
        for(const prop of ['display','visibility','opacity'])if(css[prop])el.style.setProperty(prop,css[prop]);
        for(const attr of [...el.attributes])if(attr.value.includes('#')){
          const v=attr.value.replace(/#([\w:-]+)/g,(m,id)=>ids.has(id)?'#'+ids.get(id):m);
          if(v!==attr.value)el.setAttribute(attr.name,v);
        }
      }
      n.append(copy);
    }
    n.append(make('span','Koda','td-goodbye-name'));
    return n;
  }
  function farewell(hab,status,preview,dlg=null){
    const rows=native(), raw=residents(hab,rows);
    const list=(raw.length?raw:preview?[{id:'demo-1',name:'Captain Wiggles',p:{},stars:null},{id:'demo-2',name:'Cloud Puff',p:{},stars:null}]:[]);
    if(!list.length)return;
    const snapshot=track(hab,false,false);
    for(const item of list){const trace=snapshot.list.find(p=>p.id===item.id);item.stars=trace?.stars??null;item.starBasis=trace?.starBasis||'missing';}
    const sequence=dlg||openDialog(preview?'Farewell preview':'Pet farewells');if(!sequence)return;
    const {panel,title}=sequence;
    panel.classList.add('td-farewell-full');
    title.textContent='Class Pet Farewell Parade';
    const info=make('p',preview?(raw.length?'Playing all goodbyes automatically. No pets will be removed.':'Demo pets. Playing all goodbyes automatically without changing your collection.'):'Playing all goodbyes automatically. The pets leave after the last goodbye. Koda stays.');
    const pos=make('small',null,'td-farewell-pos'),stage=make('div',null,'td-farewell-stage'), name=make('strong',null,'td-goodbye-name');
    const progress=make('progress',null,'td-farewell-progress');progress.max=list.length;progress.value=0;progress.setAttribute('aria-label','Farewell progress');
    const stars=make('div',null,'td-goodbye-stars'), tier=make('strong',null,'td-goodbye-tier'), quote=make('p',null,'td-goodbye-quote');quote.setAttribute('aria-live','polite');
    const jarBadge=make('p',null,'td-farewell-jar');
    const row=make('div',null,'td-release-actions'),cancel=button(preview?'Close preview':'Cancel release');
    const head=make('div',null,'td-farewell-header'), score=make('div',null,'td-farewell-score');
    const mast=make('div',null,'td-farewell-masthead');
    mast.append(make('span',preview?'✦ Practice show · no pets will leave ✦':'✦ A Star Jar celebration ✦','td-farewell-ribbon'),title,make('p','A standing ovation for our classroom friends.','td-farewell-subhead'));
    head.append(mast,jarBadge);score.append(tier,stars);row.append(pos,progress,cancel);
    panel.replaceChildren(head,info,quote,stage,score,row);
    function starShow(n){
      const sparkles=make('div',null,'td-farewell-sparkles');sparkles.setAttribute('aria-hidden','true');
      const total=n>=10?32:n>=6?21:n>=3?13:n>0?7:0;
      for(let k=0;k<total;k++){
        const star=make('span','★');
        star.style.setProperty('--sx',(4+((k*27)%91))+'%');star.style.setProperty('--sy',(8+((k*17)%83))+'%');
        star.style.setProperty('--sd',((k*137)%1360)+'ms');star.style.setProperty('--ss',(.55+(k%6)*.38)+'em');sparkles.append(star);
      }
      return sparkles;
    }
    let i=0, timeout=0, handWave=0, done=false;
    const say=['Thanks for making room for me. I’ll miss our class!','Keep filling that Star Jar. I’ll be cheering for you!','Thanks for all the little adventures. See you out there!'];
    const signatures=x=>JSON.stringify(x.map(v=>[v.id,v.name]).sort());
    function finish(){
      if(done)return;done=true;clearTimeout(timeout);clearTimeout(handWave);
      if(preview){info.textContent='Test run complete. No pets were released.';cancel.textContent='Close preview';cancel.focus();return;}
      const current=native(), confirmList=residents(hab,current), slot=collectionSlot(current);
      if(!slot||signatures(confirmList)!==signatures(raw)){
        info.textContent='The collection changed or could not be verified. No pets were released.';cancel.textContent='Close';cancel.focus();return;
      }
      const beforeRelease=ledger();
      const history=track(hab,true);
      if(!history.saved){info.textContent='The guestbook could not be saved. No pets were released.';cancel.textContent='Close';cancel.focus();return;}
      const kept=slot.v.filter(isKoda);
      try{
        slot.o[slot.k]=kept;
        const after=native();
        if(!after||after.some(p=>!isKoda(p))||after.length!==kept.length)throw new Error('Collection did not clear');
        save();
      }catch(_){
        slot.o[slot.k]=slot.v;try{save();}catch(_2){}storeBook(beforeRelease);
        info.textContent='The collection could not be saved. No pets were released.';cancel.textContent='Close';cancel.focus();return;
      }
      const ids=new Set(raw.map(p=>p.id));
      for(const p of window.roamPets?.pets||[])if(ids.has(String(p.id))&&!isKoda(p))p.el?.remove();
      for(const item of raw)item.mark?.remove();
      panel.addEventListener('close',()=>{if(typeof renderKidView==='function')renderKidView();},{once:true});
      status.textContent=raw.length+' '+(raw.length===1?'pet':'pets')+' released. Guestbook saved; Koda stays.';
      info.textContent=status.textContent;cancel.textContent='Done';cancel.focus();
    }
    function show(){
      clearTimeout(timeout);clearTimeout(handWave);const pet=list[i],last=i===list.length-1;
      const n=pet.stars, live=jar();
      const duration=last?9200:n>=6?5500:4900;
      stage.style.setProperty('--td-goodbye-time',duration+'ms');
      name.textContent=pet.name;
      const actor=sprite(pet);actor.removeAttribute('aria-hidden');actor.append(name);
      stage.replaceChildren(starShow(n),actor);
      stage.classList.toggle('td-farewell-hug',last);
      if(last){
        const hug=make('span','♥','td-farewell-heart');hug.setAttribute('aria-hidden','true');
        stage.append(kodaSprite(),hug);
      }
      jarBadge.textContent=live?'★ Live Star Jar: '+live[0]+' of '+live[1]:'Star Jar count unavailable';
      pos.textContent='Goodbye '+(i+1)+' of '+list.length;
      panel.dataset.starTier=n>=10?'grand':n>=6?'bright':n>=3?'sparkly':n>0?'first':'welcome';
      tier.textContent=n>=10?'Star Jar Superstar!':n>=6?'Give a big star cheer!':n>=3?'A sparkling send-off!':n>0?'A little star cheer!':'A big goodbye, friend!';
      if(n===null)stars.textContent='No dated pet record is available.';
      else if(n===0&&pet.starBasis!=='hatch')stars.textContent='No dated star awards could be verified for this pet.';
      else{
        const exact=pet.starBasis==='hatch',num=make('b',(exact?'':'At least ')+String(n),'td-goodbye-number');
        const period=pet.starBasis==='move-in'?' since moving into the habitat':' since hatching';
        const words=(n===1?' star gained':' stars gained')+period+(exact?'':' · dated records only');
        stars.replaceChildren(num,document.createTextNode(words));
      }
      quote.textContent=last?'One last hug for Koda!':say[i%say.length];
      if(last)handWave=setTimeout(()=>{quote.textContent='Koda: Bye, '+pet.name+'! I’ll be right here cheering for you.';},Math.round(duration*.66));
      progress.value=i+1;
      timeout=setTimeout(advance,duration);
    }
    function advance(){if(i+1<list.length){i++;show();}else finish();}
    cancel.onclick=()=>panel.close();
    panel.addEventListener('close',()=>{clearTimeout(timeout);clearTimeout(handWave);},{once:true});
    show();if(!panel.open)panel.showModal();cancel.focus();
  }
  function bindRelease(hab){
    const h=hab.querySelector('h2');if(!h)return;
    if(hab.querySelector('.td-hab-controls'))return;
    const controls=make('div',null,'td-hab-controls'), btn=button('Release','td-hab-release');
    const book=button(null,'td-hab-release td-book-icon');book.title='Habitat Guestbook';book.setAttribute('aria-label',book.title);
    book.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13M6 9h3m6 0h3"/></svg>';
    const status=make('span');status.setAttribute('role','status');
    book.onclick=()=>guestbook(hab);
    btn.onclick=()=>{
      const dlg=openDialog('Release the pet collection?');if(!dlg){status.textContent='This browser could not open the Release warning. Nothing changed.';return;}
      const {panel,title}=dlg, rows=native(), n=residents(hab,rows).length;
      const copy=make('p',n?'This removes '+n+' '+(n===1?'pet':'pets')+' from the current collection after their goodbyes. Their signatures stay in the Habitat Guestbook. Koda will not be released.':'There are no pets to release. Koda stays. You can still try a preview.');
      const cancel=button('Cancel'), preview=button('Test run'), confirm=button('Start release','td-release-confirm');
      confirm.disabled=!n||!collectionSlot(rows);
      const row=make('div',null,'td-release-actions');row.append(cancel,preview,confirm);panel.append(copy,row);
      if(n&&confirm.disabled)panel.append(make('p','This browser could not verify the collection’s save method. You can preview without changing anything.'));
      cancel.onclick=()=>panel.close();preview.onclick=()=>farewell(hab,status,true,dlg);confirm.onclick=()=>farewell(hab,status,false,dlg);
      panel.showModal();cancel.focus();
    };
    controls.append(book,btn,status);h.after(controls);
  }
  function shortcuts(){
    const banner=root.querySelector('#mmView .mm-ex .mm-banner');if(!banner||banner.querySelector('.td-ex-extra-tools'))return;
    const tray=make('div',null,'td-ex-extra-tools');tray.setAttribute('role','group');tray.setAttribute('aria-label','Classroom tools');
    for(const [id,name,icon] of [['pet','Pet','🐾'],['ac','Charts','📌']]){
      const b=make('button',icon+' '+name,'td-ex-tool mm-stars');b.type='button';b.title=name;
      b.onclick=()=>root.querySelector('.kv-dock [data-kv-dock="'+id+'"]')?.click();tray.append(b);
    }
    const near=banner.querySelector('[data-mm-timer]');
    if(near)near.after(tray);else banner.append(tray);
  }
  let todo=0, observedGrid=null;
  const oldGeometry=new WeakMap();
  const resizeGrid=typeof ResizeObserver==='function'?new ResizeObserver(()=>queue()):null;
  function mosaicSlots(count,width){
    const cols=width<278?1:width<435?2:3, out=[];
    const put=(col,colSpan,row,rowSpan)=>out.push({col,colSpan,row,rowSpan});
    let row=1;
    for(let i=0;i<count;){
      const left=count-i;
      if(cols===1){const span=i%3===0?13:10;put(1,1,row,span);row+=span;i++;continue;}
      if(left===1){put(1,cols,row,12);break;}
      if(left===2){const big=cols-1;put(1,big,row,12);put(big+1,1,row,12);break;}
      const big=cols-1;
      if(Math.floor(i/3)%2===0){put(1,big,row,18);put(big+1,1,row,9);put(big+1,1,row+9,9);}
      else{put(1,1,row,9);put(2,big,row,18);put(1,1,row+9,9);}
      row+=18;i+=3;
    }
    return {cols,out};
  }
  function arrangeHabitats(hab){
    const tiles=[...hab.querySelectorAll('[data-hab]')];
    const grid=tiles[0]?.parentElement;
    if(!grid||tiles.length<2||!tiles.every(n=>n.parentElement===grid))return;
    if(observedGrid!==grid){resizeGrid?.disconnect();resizeGrid?.observe(grid);observedGrid=grid;}
    if(!grid.clientWidth)return;
    const width=grid.clientWidth, previous=oldGeometry.get(grid), {cols,out}=mosaicSlots(tiles.length,width);
    const changed=!previous||previous.width!==width||previous.tiles.length!==tiles.length;
    if(!changed&&grid.classList.contains('td-hab-mosaic'))return;
    grid.classList.add('td-hab-room-grid','td-hab-mosaic');
    if(grid.dataset.tdMosaicCols!==String(cols)){
      grid.dataset.tdMosaicCols=String(cols);grid.style.setProperty('--td-mosaic-cols',String(cols));
    }
    tiles.forEach((tile,i)=>{
      const p=out[i], place=[p.col,p.colSpan,p.row,p.rowSpan].join(':');
      if(tile.dataset.tdMosaicSlot===place)return;
      tile.dataset.tdMosaicSlot=place;tile.classList.add('td-hab-mosaic-tile');
      tile.style.setProperty('--td-mosaic-col',p.col+' / span '+p.colSpan);
      tile.style.setProperty('--td-mosaic-row',p.row+' / span '+p.rowSpan);
    });
    const current=tiles.map(tile=>({x:tile.offsetLeft,y:tile.offsetTop,w:tile.offsetWidth,h:tile.offsetHeight}));
    oldGeometry.set(grid,{width,tiles:current});
    for(const pet of grid.querySelectorAll('.kv-critter')){
      if(pet.classList.contains('dragging')||pet.classList.contains('flee'))continue;
      const r=+pet.dataset.room, bounds=current[r], prev=previous?.tiles[r];
      if(!bounds?.w||!bounds.h)continue;
      if(!prev&&typeof habPlace==='function'){habPlace(pet,r,true);continue;}
      const x=parseFloat(pet.style.left), y=parseFloat(pet.style.top);
      const rel=(value,start,len,fallback,min,max)=>Number.isFinite(value)&&len>0?Math.max(min,Math.min(max,(value-start)/len)):fallback;
      const u=rel(x,prev?.x,prev?.w,.5,.17,.83),v=rel(y,prev?.y,prev?.h,.8,.71,.88);
      const transition=pet.style.transition;
      pet.style.transition='none';pet.style.left=(bounds.x+u*bounds.w)+'px';pet.style.top=(bounds.y+v*bounds.h)+'px';
      pet.getBoundingClientRect();pet.style.transition=transition;
    }
  }
  const habitatVisits=new WeakMap();
  let habitatCrossAt=0;
  const quietHabitats=window.matchMedia('(prefers-reduced-motion: reduce)');
  window.tdPickHabitatVisit=function(pet,grid,current,home){
    if(Number.isInteger(home)&&home>=0&&pet.dataset.tdHabHome!==String(home))pet.dataset.tdHabHome=String(home);
    if(tdLiteBoard||quietHabitats.matches||document.hidden||document.querySelector('#td-pet-release-warning[open]'))return current;
    if(!Number.isFinite(current)||current<0)return current;
    const now=Date.now(), rooms=oldGeometry.get(grid)?.tiles;
    if(!rooms?.[current]?.w)return current;
    let tour=habitatVisits.get(pet);
    if(!tour){
      tour={room:current,at:now+2600+Math.random()*8500,hops:0};habitatVisits.set(pet,tour);
    }else if(tour.room!==current){
      // A manual move is allowed to settle before a pet chooses another room.
      tour.room=current;tour.at=now+8800+Math.random()*4000;tour.hops=0;
    }
    if(now<tour.at||now<habitatCrossAt)return current;
    const here=rooms[current], near=rooms.map((room,i)=>{
      if(i===current||!room?.w||!room?.h)return null;
      const gx=Math.max(0,here.x-room.x-room.w,room.x-here.x-here.w);
      const gy=Math.max(0,here.y-room.y-room.h,room.y-here.y-here.h);
      const cx=here.x+here.w/2-room.x-room.w/2,cy=here.y+here.h/2-room.y-room.h/2;
      return {i,score:Math.hypot(gx,gy)*3+Math.hypot(cx,cy)};
    }).filter(Boolean).sort((a,b)=>a.score-b.score).slice(0,3);
    if(!near.length)return current;
    const nearHome=near.find(n=>n.i===home);
    const next=(nearHome&&(tour.hops>=2||Math.random()<.52)?nearHome:near[Math.floor(Math.random()*near.length)]).i;
    tour.room=next;tour.at=now+10700+Math.random()*9800;tour.hops=next===home?0:tour.hops+1;
    habitatCrossAt=now+3300;
    pet.classList.add('td-hab-visiting');
    setTimeout(()=>pet.classList.remove('td-hab-visiting'),1900);
    return next;
  };
  const seenSocial=new Map(), pairSocial=new Map();
  let social=null,socialTimer=0,nextSocial=0;
  const motionOK=()=>!tdLiteBoard&&!quietHabitats.matches;
  function socialReady(el){return el?.isConnected&&!el.dataset.hurt&&!el.matches('.dragging,.flee');}
  function socialId(el,index){return String(el.dataset.id||el.dataset.pet||el.dataset.critter||el.dataset.petId||el.dataset.pid||el.dataset.zid||index);}
  function clearSocial(){
    if(!social)return;
    for(const pet of social.pets)pet.classList.remove('td-hab-social','td-hab-play','td-hab-social-still');
    social.note.remove();social=null;
  }
  // Choose a round with the pets that have gone longest without a turn.
  // Prefer a roommate if otherwise tied; a visitor can join without changing homes.
  function nextPair(animals,visible){
    let best=null,bestScore=Infinity;
    for(let i=0;i<animals.length;i++)for(let j=i+1;j<animals.length;j++){
      const a=animals[i],b=animals[j];if(!visible[a.room]&&!visible[b.room])continue;
      const key=[a.id,b.id].sort().join('|');
      const ta=seenSocial.get(a.id)||0,tb=seenSocial.get(b.id)||0,last=pairSocial.get(key)||0;
      const score=(ta+tb)*.5+last*.18+(a.room===b.room?0:550);
      if(score<bestScore){bestScore=score;best={a,b,key};}
    }
    return best;
  }
  function showSocial(hab,now){
    const grid=hab.querySelector('.td-hab-mosaic'), map=oldGeometry.get(grid)?.tiles;
    if(!map?.length)return;
    const tiles=[...grid.querySelectorAll('[data-hab]')], width=window.innerWidth, height=window.innerHeight, clip=hab.getBoundingClientRect();
    const visible=tiles.map(tile=>{const r=tile.getBoundingClientRect();return Math.min(r.bottom,clip.bottom,height)-Math.max(r.top,clip.top,0)>Math.min(50,r.height*.5)&&Math.min(r.right,clip.right,width)-Math.max(r.left,clip.left,0)>32;});
    const all=[...grid.querySelectorAll('.kv-critter')].map((el,i)=>({el,id:socialId(el,i),room:Number(el.dataset.room),i})).filter(v=>socialReady(v.el)&&Number.isInteger(v.room)&&map[v.room]?.w&&tiles[v.room]);
    const visiblePets=all.filter(v=>visible[v.room]);
    if(!visiblePets.length||all.length<2)return;
    const pair=nextPair(all.filter(v=>visible[v.room]||!v.el.classList.contains('td-hab-visiting')),visible);
    if(!pair)return;
    const {a,b,key}=pair;
    // Meet in a participating pet’s on-screen room; never send both pets offscreen.
    const loc=visible[b.room]?b.room:a.room;
    const tile=tiles[loc],r=map[loc];
    const choices=[
      ['✦','Say hello!','hello'],['♪','Dance break!','dance'],['♡','Play together!','play'],['☆','Follow the leader!','follow']
    ];
    const [icon,line,scene]=choices[(seenSocial.size+pairSocial.size)%choices.length];
    const note=make('div',null,'td-hab-social-note');
    note.append(make('b',icon),make('span',line));
    note.setAttribute('aria-hidden','true');tile.append(note);
    for(const [n,v] of [a,b].entries()){
      const el=v.el;el.classList.remove('td-hab-visiting');el.classList.add('td-hab-social');el.classList.toggle('td-hab-social-still',!motionOK());
      el.dataset.tdHabScene=scene;el.dataset.tdHabPartner=String(n);
      if(el.dataset.tdHabHome===undefined)el.dataset.tdHabHome=String(v.room);
      el.dataset.room=String(loc);
      // Native placement anchors sprites at their bottom centre. Do not alter art or home data.
      const spread=Math.min(r.w*.19,Math.max(14,el.offsetWidth*.57));
      const bias=n===0?-1:1;
      el.style.left=(r.x+r.w*.5+bias*spread)+'px';el.style.top=(r.y+r.h*.83)+'px';
      const tour=habitatVisits.get(el);if(tour){tour.room=loc;tour.at=now+8200;}
      seenSocial.set(v.id,now);
    }
    pairSocial.set(key,now);if(pairSocial.size>240)pairSocial.delete(pairSocial.keys().next().value);
    social={pets:[a.el,b.el],note,tile,until:now+4800,playAt:now+850,played:false};
    habitatCrossAt=now+5300;
  }
  function updateSocial(){
    socialTimer=0;
    const hab=document.getElementById('kvHab');
    if(!hab||root.hidden||document.hidden||!hab.getClientRects().length||
       document.querySelector('#td-pet-release-warning[open]')){
      clearSocial();nextSocial=0;return;
    }
    const now=Date.now();
    if(social){
      if(now>=social.until||!social.tile.isConnected||social.pets.some(el=>!socialReady(el))){
        clearSocial();nextSocial=now+2600;
      }else if(!social.played&&now>=social.playAt){
        social.played=true;social.note.classList.add('td-hab-social-show');
        if(motionOK())for(const el of social.pets)el.classList.add('td-hab-play');
      }
    }else if(!nextSocial){nextSocial=now+1600;}
    else if(now>=nextSocial){showSocial(hab,now);nextSocial=now+3000;}
    scheduleSocial();
  }
  function scheduleSocial(){if(!socialTimer)socialTimer=setTimeout(updateSocial,social?420:Math.max(850,Math.min(2300,nextSocial-Date.now()||900)));}
  window.tdArrangeHabitats=arrangeHabitats;
  function mount(){
    shortcuts();
    const hab=document.getElementById('kvHab');
    if(hab&&hab.getClientRects().length&&!root.hidden){
      arrangeHabitats(hab);
      bindRelease(hab);track(hab);scheduleSocial();
    }
    else if(!document.hidden&&jar())track(null);
  }
  function queue(){if(!todo)todo=setTimeout(()=>{todo=0;mount();},95);}
  new MutationObserver(rs=>{if(rs.some(r=>r.type==='attributes'||[...r.addedNodes].some(n=>n.nodeType===1)))queue();})
    .observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-mode','data-room','data-td-jar-count']});
  document.addEventListener('click',e=>{if(e.target.closest?.('[data-kv-dock="jar"],#kvDockJar, #kvJar'))queue();},true);
  window.addEventListener('resize',queue,{passive:true});
  document.addEventListener('visibilitychange',queue);
  document.addEventListener('close',e=>{if(e.target.id==='td-pet-release-warning')queue();},true);
  // The classroom jar also changes when the Pet Habitats drawer is closed.
  setInterval(()=>{if(!document.hidden)track(document.getElementById('kvHab'));},4200);
  queue();
}

function tdDockTimerTools(){
  const root=document.getElementById('kidView');if(!root)return;
  const videos={
    '2':{id:'fLnjyBq04Ro',label:'Pink flip-clock countdown',seconds:120},
    '3':{id:'76h0m81x-bM',label:'Roller coaster countdown',seconds:180}
  };
  const endlessVideos={
    jellyfish:{id:'40cp5QDXqvY',label:'Jellyfish aquarium',seconds:0},
    liquid:{id:'dVEHsupeh3U',label:'Rainbow liquid art',seconds:0}
  };
  let endlessChoice='jellyfish';
  const element=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,cls)=>{const n=element('button',text,cls);n.type='button';return n;};
  let side=true,petMin=false,timerMin=false,lastDock=null, observer=null,tickTimer=0, refreshTimer=0, stoppedTimer=false,endless=false,endlessStart=0, suppressReset=false, requested='';
  const aria=(b,expanded,controls)=>{b.setAttribute('aria-expanded',String(expanded));b.setAttribute('aria-controls',controls);};
  function active(d){return !!d&&!d.hidden&&!root.hidden&&['pet','timer'].includes(d.dataset.mode);}
  function updateClock(card){
    let out=card?.querySelector('.td-endless-clock');
    if(out&&endlessStart){const ms=Math.max(0,Math.floor((Date.now()-endlessStart)/1000));const h=Math.floor(ms/3600),m=Math.floor(ms%3600/60),s=String(ms%60).padStart(2,'0');
      const val='∞ · '+(h?h+':'+String(m).padStart(2,'0'):m)+':'+s;
      if(out.textContent!==val)out.textContent=val;
    }
  }
  function queue(){if(!refreshTimer)refreshTimer=setTimeout(()=>{refreshTimer=0;mount();},35);}
  function renderReadout(d,card){
    const native=card?.querySelector('[data-kv-timer="class"] .kv-timer-n');
    const digits=native?.textContent.trim();
    const clock=endless?(endlessStart?'∞ · '+(card.querySelector('.td-endless-clock')?.textContent.split(' · ')[1]||'0:00'):'∞'):/^\d+:\d{2}$/.test(digits||'')?digits:'';
    const tools=d.querySelector('.kv-dock-tools');if(!tools)return;
    let readout=tools.querySelector('.td-dock-live-countdown');
    if(!readout){
      readout=element('span',null,'td-dock-live-countdown');readout.setAttribute('aria-label','Class timer');
      tools.insertBefore(readout,tools.querySelector('.kv-dock-x'));
    }
    readout.hidden=!clock||timerMin||d.dataset.mode!=='pet'||side;
    if(readout.textContent!==clock)readout.textContent=clock;
    const restore=tools.querySelector('.td-timer-minimize');
    if(restore){
      const label='⏱ Restore timer'+(clock?' · '+clock:'');
      if(restore.textContent!==label)restore.textContent=label;
    }
    const badge=card?.querySelector('.td-video-live-countdown');
    if(badge){
      const frame=card.querySelector('.td-timer-player');
      const poster=card.querySelector('.td-timer-poster');
      const show=!!clock&&(!!frame||clock!==badge.dataset.initial);
      badge.hidden=!show;
      poster?.classList.toggle('td-timer-has-live',show&&!frame);
      if(badge.textContent!==clock)badge.textContent=clock;
    }
  }
  function makeToolbar(d,tools){
    const ensure=(cls,txt,fn,parent=tools)=>{
      let b=parent.querySelector('.'+cls);
      if(!b){b=button(txt,cls);b.addEventListener('click',fn);const x=parent===tools&&tools.querySelector('.kv-dock-x');parent.insertBefore(b,x||null);}
      return b;
    };
    const hidden=(n,val)=>{if(n&&n.hidden!==val)n.hidden=val;};
    const pair=ensure('td-timer-side-toggle','⏱ Timers',()=>{side=!side;if(side)timerMin=false;mount();});
    const pet=ensure('td-pet-minimize','Restore pet',()=>{petMin=false;mount();});
    if(!pet.querySelector('.td-restore-pet-icon')){
      const icon=element('span','🥚','td-restore-pet-icon');icon.setAttribute('aria-hidden','true');pet.prepend(icon);
    }
    const timer=ensure('td-timer-minimize','⏱ Restore timer',()=>{timerMin=false;if(d.dataset.mode==='pet')side=true;mount();});
    const petMode=d.dataset.mode==='pet',timerMode=d.dataset.mode==='timer';
    hidden(pair,!petMode);hidden(pet,!petMode||!petMin);hidden(timer,!(timerMode||(petMode&&side))||!timerMin);
    const set=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
    set(pair,side?'⏱ Timers ▾':'⏱ Timers ▸');aria(pair,side,'kvTimerBox');
    aria(timer,!timerMin,'kvTimerBox');
    for(const [key,show,act] of [['kvPet',petMode&&!petMin,()=>{petMin=true;mount();}],['kvTimerBox',(timerMode||(petMode&&side))&&!timerMin,()=>{timerMin=true;mount();}]]){
      const panel=d.querySelector('#'+key), title=panel?.querySelector('h2');
      if(!title)continue;
      const noun=key==='kvPet'?'pet':'timer',b=ensure('td-dock-panel-min','−',act,title);
      b.title='Minimize '+noun;b.setAttribute('aria-label',b.title);hidden(b,!show);
    }
  }
  function addEndless(card){
    const first=card.querySelector('[data-ct-min]');
    if(first&&!card.querySelector('.td-endless-preset')){
      const last=Array.from(first.parentElement.querySelectorAll('[data-ct-min]')).pop();
      const preset=button('∞ Endless','td-endless-preset');preset.setAttribute('aria-pressed','false');last.after(preset);
      preset.addEventListener('click',()=>{
        if(!endless){
          requested='';
          // Changing to Endless ends any previously selected numbered countdown, just like choosing another preset.
          suppressReset=true;card.querySelector('[data-kv-t="reset"]')?.click();suppressReset=false;
          endless=true;endlessStart=0;
        }
        mount();
      });
    }
    let choices=card.querySelector('.td-endless-choice');
    if(first&&!choices){
      choices=element('label',null,'td-endless-choice');
      const select=element('select');
      for(const [value,video] of Object.entries(endlessVideos)){
        const option=element('option',video.label);option.value=value;select.append(option);
      }
      select.value=endlessChoice;
      select.addEventListener('change',()=>{
        if(!Object.prototype.hasOwnProperty.call(endlessVideos,select.value)||select.value===endlessChoice)return;
        endlessChoice=select.value;endlessStart=0;requested='';mount();
      });
      choices.append(element('span','Endless video'),select);
      first.parentElement.after(choices);
    }
    if(choices&&choices.hidden===endless)choices.hidden=!endless;
    let bar=card.querySelector('.td-endless-controls');
    if(!bar){
      bar=element('section',null,'td-endless-controls');
      const digits=element('strong','∞','td-endless-clock'), hint=element('small','Keeps running until you stop it.');
      const start=button('▶ Start Endless','td-endless-start'), stop=button('■ Stop','td-endless-stop');
      start.addEventListener('click',()=>{if(!endlessStart)endlessStart=Date.now();mount();});
      stop.addEventListener('click',()=>{endlessStart=0;mount();});
      bar.append(digits,hint,start,stop);card.append(bar);
    }
    const preset=card.querySelector('.td-endless-preset');preset?.classList.toggle('on',endless);preset?.setAttribute('aria-pressed',String(endless));
    if(bar.hidden===endless)bar.hidden=!endless;
    const running=!!endlessStart;
    bar.querySelector('.td-endless-start').disabled=running;
    bar.querySelector('.td-endless-stop').disabled=!running;
    if(!running)bar.querySelector('.td-endless-clock').textContent='∞';
    updateClock(card);
  }
  function media(card,dock){
    const minutes=endless?'endless':card.querySelector('[data-ct-min].on')?.getAttribute('data-ct-min');
    const entry=endless?endlessVideos[endlessChoice]:videos[minutes], timed=card.querySelector('[data-kv-timer="class"]');
    const go=timed?.querySelector('[data-kv-t="go"]'),reset=timed?.querySelector('[data-kv-t="reset"]');
    const running=endless?!!endlessStart:!!entry&&!stoppedTimer&&/pause/i.test(go?.textContent||'');
    card.classList.toggle('td-timer-visual-preset',!!entry);
    let wrap=card.querySelector('.td-timer-media');
    if(!entry){card.classList.remove('td-timer-audio-only');wrap?.remove();return;}
    if(!wrap||wrap.dataset.entry!==entry.id){
      wrap?.remove();
      wrap=element('div',null,'td-timer-media');wrap.dataset.entry=entry.id;
      const poster=button(null,'td-timer-poster');
      const still=element('img');still.alt='';still.loading='lazy';still.decoding='async';still.referrerPolicy='strict-origin-when-cross-origin';
      still.src='https://i.ytimg.com/vi/'+entry.id+'/hqdefault.jpg';
      const mark=element('span','▶','td-timer-play-icon');mark.setAttribute('aria-hidden','true');
      const name=element('strong',entry.label,'td-timer-poster-name');
      poster.setAttribute('aria-label','Play '+entry.label+' in the timer panel');
      poster.append(still,mark,name);
      poster.addEventListener('click',()=>{
        requested=entry.id;stoppedTimer=false;
        if(endless){if(!endlessStart)endlessStart=Date.now();}
        else if(go&&!/pause/i.test(go.textContent)){
          if(/^\s*0:00\s*$/.test(timed.querySelector('.kv-timer-n')?.textContent||''))reset?.click();
          stoppedTimer=false;go.click();
        }
        mount();
      });
      const stop=button(endless?'■ Stop':'■ Stop / reset','td-timer-video-stop');
      stop.addEventListener('click',()=>{requested='';if(endless)endlessStart=0;else reset?.click();mount();});
      const digits=element('span',null,'td-video-live-countdown');digits.hidden=true;digits.dataset.initial=endless?'∞':(entry.seconds/60)+':00';digits.setAttribute('aria-label','Class timer');
      stop.hidden=true;wrap.append(poster,digits,stop);card.append(wrap);
    }
    const poster=wrap.querySelector('.td-timer-poster'),stop=wrap.querySelector('.td-timer-video-stop');
    let iframe=wrap.querySelector('iframe');
    const open=active(dock), showing=open&&!timerMin&&(dock.dataset.mode==='timer'||side);
    const keepAudio=open&&!showing&&running&&requested===entry.id&&iframe?.dataset.id===entry.id;
    card.classList.toggle('td-timer-audio-only',!!keepAudio);
    if(keepAudio){
      // Keep the same loaded player. Replacing or reparenting it interrupts audio.
      iframe.tabIndex=-1;return;
    }
    if(!running||requested!==entry.id||!showing){
      iframe?.remove();if(poster.hidden)poster.hidden=false;if(!stop.hidden)stop.hidden=true;return;
    }
    if(!poster.hidden)poster.hidden=true;if(stop.hidden)stop.hidden=false;
    if(iframe?.dataset.id===entry.id){iframe.removeAttribute('tabindex');return;}
    iframe?.remove();iframe=element('iframe',null,'td-timer-player');iframe.dataset.id=entry.id;
    iframe.title=entry.label+(endless?' · looping video':' · '+minutes+'-minute classroom timer');
    iframe.allow='autoplay; encrypted-media; picture-in-picture';
    iframe.setAttribute('allowfullscreen','');iframe.referrerPolicy='strict-origin-when-cross-origin';
    const url=new URL('https://www.youtube-nocookie.com/embed/'+entry.id);
    url.searchParams.set('autoplay','1');url.searchParams.set('playsinline','1');url.searchParams.set('rel','0');
    if(endless){url.searchParams.set('loop','1');url.searchParams.set('playlist',entry.id);}
    else{
      const bits=(timed?.querySelector('.kv-timer-n')?.textContent||'').match(/^(\d+):(\d+)$/);
      const elapsed=bits?Math.max(0,entry.seconds-Number(bits[1])*60-Number(bits[2])):0;
      if(elapsed>0)url.searchParams.set('start',String(elapsed));
    }
    iframe.src=url.href;wrap.prepend(iframe);
  }
  function heartbeat(dock,card){
    if(!active(dock)||document.hidden){clearInterval(tickTimer);tickTimer=0;return;}
    if(!tickTimer)tickTimer=setInterval(()=>{
      if(!active(dock)||document.hidden){clearInterval(tickTimer);tickTimer=0;return;}
      const now=dock.querySelector('#kvTimerBox');
      media(now||card,dock);updateClock(now||card);renderReadout(dock,now||card);
    },1000);
  }
  let mountedTransition=null,transitionOpen=true;
  function mountTransition(card){
    const source=root.querySelector('template[data-td-transition]');
    let details=card.querySelector('.td-transition-in-timer');
    if(!source){details?.remove();mountedTransition=null;return;}
    if(details&&mountedTransition===source)return;
    const subject=source.dataset.tdTransition;
    if(!details){
      details=element('details',null,'td-transition-in-timer');
      details.addEventListener('toggle',()=>{if(details.isConnected)transitionOpen=details.open;});
      card.querySelector('h2')?.after(details);
    }
    mountedTransition=source;details.open=transitionOpen;
    const heading=element('summary','🚦 '+subject+' Transition · Check the Lights');
    const copy=source.content.cloneNode(true);copy.querySelector('h2')?.remove();
    const section=copy.querySelector('section');
    if(section)section.className='td-transition-copy';
    const art=copy.querySelector('.kv-trans3 > .kv-col:nth-child(2) > img');
    if(art){
      const bucket=copy.querySelector('.kv-donow > div');
      if(bucket){art.classList.add('td-transition-art');bucket.prepend(art);art.closest('.td-transition-copy')?.querySelector('.kv-trans3 > .kv-col:nth-child(2):not(.kv-donow)')?.remove();}
    }
    details.replaceChildren(heading,copy);
  }
  function mount(){
    const dock=document.getElementById('kvDockPop');
    if(lastDock!==dock){
      observer?.disconnect();clearInterval(tickTimer);tickTimer=0;lastDock=dock;
      if(dock){observer=new MutationObserver(list=>{if(list.some(r=>r.type==='attributes'||[...r.addedNodes].some(n=>n.nodeType===1)))queue();});observer.observe(dock,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-mode']});}
    }
    if(!dock)return;
    const card=dock.querySelector('#kvTimerBox'), tools=dock.querySelector('.kv-dock-tools');
    if(!active(dock)||!card||!tools){if(card){media(card,dock);updateClock(card);renderReadout(dock,card);}heartbeat(dock,card);return;}
    const pet=dock.dataset.mode==='pet', timer=dock.dataset.mode==='timer', showTimer=pet&&side&&!timerMin;
    dock.classList.toggle('td-dock-paired',showTimer);
    dock.classList.toggle('td-dock-pet-min',pet&&petMin);
    dock.classList.toggle('td-dock-minimized',(pet&&petMin&&!showTimer)||(timer&&timerMin));
    card.classList.toggle('td-timer-endless',endless);
    makeToolbar(dock,tools);mountTransition(card);addEndless(card);media(card,dock);renderReadout(dock,card);heartbeat(dock,card);
  }
  document.addEventListener('click',e=>{
    if(e.target.closest?.('#kidView [data-td-transition-open]')){
      const dock=document.getElementById('kvDockPop');transitionOpen=true;timerMin=false;
      const existing=dock?.querySelector('.td-transition-in-timer');if(existing)existing.open=true;
      if(dock?.hidden||dock?.dataset.mode!=='timer')document.getElementById('kvDockTimer')?.click();
      queue();return;
    }
    const target=e.target.closest?.('#kvTimerBox [data-ct-min],#kvTimerBox [data-kv-t],#kidView [data-kv-dock]');
    if(!target)return;
    if(target.hasAttribute('data-ct-min')){endless=false;endlessStart=0;stoppedTimer=false;requested='';}
    if(target.getAttribute('data-kv-t')==='reset'&&!suppressReset)stoppedTimer=true;
    if(target.getAttribute('data-kv-t')==='go')stoppedTimer=false;
    if(target.getAttribute('data-kv-dock')==='timer'){
      timerMin=false;
      document.getElementById('kvDockPop')?.removeAttribute('data-td-timer-dragged');
    }
    if(target.getAttribute('data-kv-dock')==='pet')petMin=false;
    queue();
  },true);
  new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.id==='kvDockPop'||n.querySelector('#kvDockPop')))))queue();}).observe(root,{childList:true,subtree:true});
  document.addEventListener('pointerdown',e=>{
    const grab=e.target.closest?.('#kvDockPop.win[data-mode="timer"]:not([data-td-timer-dragged]) .kv-dock-grab');
    if(!grab)return;
    const box=grab.closest('.kv-dock-box'),dock=box?.closest('#kvDockPop');if(!box||!dock)return;
    const r=box.getBoundingClientRect();
    box.style.left=Math.round(r.left)+'px';box.style.top=Math.round(r.top)+'px';
    dock.setAttribute('data-td-timer-dragged','');
  },true);
  document.addEventListener('submit',e=>{if(e.target.closest?.('#kvTimerBox')){endless=false;endlessStart=0;stoppedTimer=false;requested='';queue();}},true);
  document.addEventListener('visibilitychange',queue);
  queue();
}

function tdVocabularyVisualReview(){
  const options={"factor":[["https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Three_by_Four.svg/330px-Three_by_Four.svg.png","https://commons.wikimedia.org/wiki/File:Three_by_Four.svg","Jim.belk · Public domain","An array with three rows of four, making twelve."]],"factor pair":[["https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Three_by_Four.svg/330px-Three_by_Four.svg.png","https://commons.wikimedia.org/wiki/File:Three_by_Four.svg","Jim.belk · Public domain","An array with three rows of four, making twelve."]],"common factor":[["https://openstax.org/apps/image-cdn/v1/f=webp/apps/archive/20260604.144757/resources/6755950838c4154b8c7fd62c89ae97316d498bf4","https://openstax.org/books/prealgebra-2e/pages/4-2-multiply-and-divide-fractions","OpenStax, Prealgebra 2e · CC BY-NC-SA 4.0","The number five is highlighted as a factor shared by ten and fifteen."]],"greatest common factor (gcf)":[["https://upload.wikimedia.org/wikipedia/commons/e/ef/Lcm.png","https://commons.wikimedia.org/wiki/File:Lcm.png","Michael Hardy · Public domain","Venn diagram showing the prime factors two numbers share."]],"simplest form":[["https://openstax.org/apps/image-cdn/v1/f=webp/apps/archive/20260604.144757/resources/bd1be1bba1a0eb8e90d51ddbabe46ddd6635fe69","https://openstax.org/books/prealgebra-2e/pages/4-1-visualize-fractions","OpenStax, Prealgebra 2e · CC BY-NC-SA 4.0","One pizza shows four eighths; the other shows the same amount as one half."]],"simplify":[["https://openstax.org/apps/image-cdn/v1/f=webp/apps/archive/20260604.144757/resources/bd1be1bba1a0eb8e90d51ddbabe46ddd6635fe69","https://openstax.org/books/prealgebra-2e/pages/4-1-visualize-fractions","OpenStax, Prealgebra 2e · CC BY-NC-SA 4.0","One pizza shows four eighths; the other shows the same amount as one half."]],"like denominators":[["https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/PieChartFractionComparisonFourthsLess.svg/960px-PieChartFractionComparisonFourthsLess.svg.png","https://commons.wikimedia.org/wiki/File:PieChartFractionComparisonFourthsLess.svg","Ezra M. Katz · CC BY-SA 3.0","Two circles divided into fourths compare two fourths and three fourths."]],"mixed number":[["https://openstax.org/apps/image-cdn/v1/f=webp/apps/archive/20260604.144757/resources/04e01ea1cf1b08504f65e04d0c59657bdda52ae9","https://openstax.org/books/prealgebra-2e/pages/4-1-visualize-fractions","OpenStax, Prealgebra 2e · CC BY-NC-SA 4.0","Five thirds fills one whole circle and two thirds of another."]],"improper fraction":[["https://openstax.org/apps/image-cdn/v1/f=webp/apps/archive/20260604.144757/resources/04e01ea1cf1b08504f65e04d0c59657bdda52ae9","https://openstax.org/books/prealgebra-2e/pages/4-1-visualize-fractions","OpenStax, Prealgebra 2e · CC BY-NC-SA 4.0","Five thirds fills one whole circle and two thirds of another."]],"unit fraction":[["https://openstax.org/apps/image-cdn/v1/f=webp/apps/archive/20260604.144757/resources/fdde475824beaf788355a012c967c3de072e8727","https://openstax.org/books/prealgebra-2e/pages/4-1-visualize-fractions","OpenStax, Prealgebra 2e · CC BY-NC-SA 4.0","A circle with three equal parts, each labeled one third."],["https://upload.wikimedia.org/wikipedia/commons/1/17/Unit_fraction_representation.png","https://commons.wikimedia.org/wiki/File:Unit_fraction_representation.png","BloomyFractal · CC BY-SA 4.0","Fraction models with one equal part indicated."]],"contraption":[["https://upload.wikimedia.org/wikipedia/commons/3/31/Rube_goldberg_machine.jpg","https://commons.wikimedia.org/wiki/File:Rube_goldberg_machine.jpg","jclarson · CC BY 2.0","A Rube Goldberg contraption made of many connected parts."]],"rein":[["https://upload.wikimedia.org/wikipedia/commons/2/2e/Double_rein_one_hand.jpg","https://commons.wikimedia.org/wiki/File:Double_rein_one_hand.jpg","Y.S. Groen, adapted by Montanabw · CC BY-SA 3.0","A rider holds the straps attached to a horse’s bridle."]],"dangled":[["https://upload.wikimedia.org/wikipedia/commons/8/89/An_Improvised_Swing_-_geograph.org.uk_-_214703.jpg","https://commons.wikimedia.org/wiki/File:An_Improvised_Swing_-_geograph.org.uk_-_214703.jpg","Tony Atkin · CC BY-SA 2.0","A little swing dangles from a rope over the water."]],"dank":[["https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/The_Cave_with_dripping_limestone.jpg/330px-The_Cave_with_dripping_limestone.jpg","https://commons.wikimedia.org/wiki/File:The_Cave_with_dripping_limestone.jpg","Aman Srivastava · CC BY-SA 4.0","A dark, damp cave with water dripping from the limestone."]],"skidded":[["https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/Skidmarks.svg/500px-Skidmarks.svg.png","https://commons.wikimedia.org/wiki/File:Skidmarks.svg","Ekin · Public domain","Tire marks left behind when wheels slid instead of rolling."]],"anxious":[["https://upload.wikimedia.org/wikipedia/commons/5/5a/MOREmoji_nervous.svg","https://commons.wikimedia.org/wiki/File:MOREmoji_nervous.svg","alleZSoyez, based on Twemoji · CC BY 4.0","A worried face with a bead of sweat."]],"urgency":[["https://upload.wikimedia.org/wikipedia/commons/5/57/Emoji_u23f3.svg","https://commons.wikimedia.org/wiki/File:Emoji_u23f3.svg","Google Noto Emoji · Apache 2.0","Sand is running through an hourglass: there is only a little time left."]]};
  const nextWords={
    '3.1':[['','crisis','A serious situation that needs quick attention.'],['','adversity','Hardship or difficulty.'],['','relief funds','Money set aside to help people after a hardship.'],['','feeble','Weak or lacking strength.']],
    '3.2':[['','delegated','Gave a task or responsibility to someone else.'],['','indispensable','So important it cannot be done without.'],['','liberties','Freedoms people have.'],['','infrastructure','Basic systems a community uses, such as roads and water pipes.']],
    '3.3':[['','anxious','Worried or uneasy.'],['','comprehend','To understand.'],['','tyrannical','Ruling in a cruel, unjust way.'],['','urgency','A need for quick action.']],
    '4.1':[['Here, Boy','concerned','Worried about someone or something.'],['Here, Boy','skidded','Slid or slipped.'],['Something Uneasy in the Air','contraption','An unusual machine or tool.'],['Something Uneasy in the Air','involuntarily','Without doing it on purpose.']],
    '4.2':[['Ready to Race','dangled','Hung loosely.'],['Ready to Race','dank','Wet and often cold.'],['Ready to Race','rein','A strap or rope used to control an animal.'],['Ready to Race','taken down a peg','Made to feel less important.']],
    '4.3':[['Training','accustomed','Used to something.'],['Training','breaking in','Training to get used to a new job or activity.'],['Training','weariness','A feeling of being very tired.'],['Training','coaxing','Gently trying to persuade someone.']]
  };
  window.tdExitBenchmarkWords=(day)=>{
    const entry=typeof CAL==='object'?CAL[day]:null;
    const raw=entry?.unit||(typeof acUnitNow==='function'?acUnitNow('reading',day):'');
    let u=String(raw||'').match(/\d+/)?.[0],w=Number(entry?.week)||0;
    if(!w&&day>='2027-01-05'&&day<='2027-01-12'){u='4';w=1;}
    if(!w&&day>='2027-01-13'&&day<='2027-01-21'){u='4';w=2;}
    const rows=nextWords[u+'.'+w];
    return Array.isArray(rows)?{week:w,words:rows}:null;
  };
  const defs=e=>e?.nodeType===1?e.textContent.trim():'';
  const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
  const batchHosts={image:new Set(['upload.wikimedia.org','thumb.wikimedia.org','openstax.org','cdn.openstax.org']),source:new Set(['commons.wikimedia.org','openstax.org','www.openstax.org','loc.gov','www.loc.gov','www.archives.gov','www.nps.gov','si.edu','www.si.edu'])};
  function batchText(value,max){return typeof value==='string'&&value.trim()&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim():'';}
  const isOriginalGraphic=value=>typeof value==='string'&&value===value.trim()&&/^https:\/\/twistedfocus13\.github\.io\/teacher-desk\/vocab-art\/[a-z0-9]+(?:-[a-z0-9]+)*\.svg$/.test(value);
  function batchURL(value,kind){
    try{
      if(typeof value!=='string'||value.length>1500)return '';
      if(isOriginalGraphic(value))return value;
      const u=new URL(value);
      return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname!=='/'&&batchHosts[kind].has(u.hostname)?u.href:'';
    }catch(_){return '';}
  }
  function batchChoice(o){
    if(!o||typeof o!=='object')return null;
    const image=batchURL(o.image,'image'),source=batchURL(o.source,'source'),credit=batchText(o.credit,200),alt=batchText(o.alt,320);
    return image&&source&&credit&&alt?{image,source,credit,alt}:null;
  }
  function parseBatch(body){
    const marker='TEACHER_VOCAB_REVIEW_V1\n';
    if(typeof body!=='string'||body.length>40000||!body.startsWith(marker))return null;
    try{
      const o=JSON.parse(body.slice(marker.length));
      const label=batchText(o?.label,140),unit=o?.unit,subject=o?.subject;
      if(!label||typeof unit!=='string'||!/^U[1-9]\d{0,2}$/.test(unit)||!['benchmark','math','va','reading','writing'].includes(subject)||!Array.isArray(o.words)||!o.words.length||o.words.length>120)return null;
      const seen=new Set(),words=[];
      for(const row of o.words){
        const word=batchText(row?.word,100),key=norm(word);
        const definition=row?.definition===''?'':batchText(row?.definition,500);
        if(!word||['__proto__','prototype','constructor'].includes(key)||seen.has(key)||!Array.isArray(row.choices)||row.choices.length>3)return null;
        const choices=row.choices.map(batchChoice);
        if(choices.some(x=>!x)||new Set(choices.map(x=>x.image)).size!==choices.length)return null;
        words.push({word,key,definition,choices});seen.add(key);
      }
      return {subject,unit,label,words};
    }catch(_){return null;}
  }
  const decisionKey='tdVocabVisuals', uploadKey='tdVocabLocalPictures-v1';
  function readPersonalUploads(){
    const pictures=new Map();let unreadable=0,error=false;
    try{
      const stored=JSON.parse(localStorage.getItem(uploadKey)||'[]');
      if(!Array.isArray(stored))throw Error('Invalid saved picture list');
      for(const row of stored){
        if(!Array.isArray(row)||typeof row[0]!=='string'||!row[1]||!/^data:image\/(?:png|webp|jpeg);base64,/.test(row[1].src||'')||!/^local-picture:[\w-]+$/.test(row[1].id||'')){unreadable++;continue;}
        pictures.set(row[0],row[1]);
      }
    }catch(_){error=true;}
    return {pictures,unreadable,error};
  }
  const localPictures=readPersonalUploads().pictures;
  function saveLocalPicture(word,val){
    const next=new Map(localPictures);if(val)next.set(word,val);else next.delete(word);
    try{localStorage.setItem(uploadKey,JSON.stringify([...next]));}
    catch(_){return false;}
    if(val)localPictures.set(word,val);else localPictures.delete(word);
    queue();return true;
  }
  async function readLocalUpload(file){
    if(!/^image\/(?:png|jpe?g|webp|gif)$/i.test(file.type)||!file.size||file.size>12*1024*1024)throw Error('Choose a PNG, JPEG, WebP, or GIF under 12 MB.');
    const url=URL.createObjectURL(file),im=new Image();
    try{
      await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('This file could not be opened as a picture.'));im.src=url;});
      if(!im.naturalWidth||!im.naturalHeight||im.naturalWidth*im.naturalHeight>40e6)throw Error('That picture is too large. Choose a smaller copy.');
      const canvas=document.createElement('canvas');
      for(const limit of [1440,1100,850]){
        const scale=Math.min(1,limit/Math.max(im.naturalWidth,im.naturalHeight));
        canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));
        const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)break;
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
        let src=canvas.toDataURL('image/webp',.89);
        if(!src.startsWith('data:image/webp;'))src=canvas.toDataURL('image/jpeg',.89);
        if(src.length<480000&&src.length>40)return src;
      }
      throw Error('This picture is too large to save here. Try a smaller copy.');
    }finally{URL.revokeObjectURL(url);}
  }
  const el=(tag,txt,cl)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cl)n.className=cl;return n;};
  const link=(txt,href)=>{const n=el('a',txt);n.href=href;n.target='_blank';n.rel='noopener noreferrer';return n;};
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const state=()=>typeof data!=='undefined'&&data?.[decisionKey]&&typeof data[decisionKey]==='object'?data[decisionKey]:{};
  const slideFound=new Map(),slideJobs=new Map(),slideUrls=new Map(),zips=new Map();
  const mediaRoot=/^ppt\/media\/[\w .-]+\.(?:png|jpe?g|gif|webp)$/i;
  const safeSlide=m=>m&&typeof m.id==='string'&&/^ss-[\w-]+$/.test(m.id)&&mediaRoot.test(m.media||'')&&Number.isInteger(m.page)&&m.page>0&&typeof m.title==='string';
  const slideKey=m=>'uploaded-slide:'+m.id+':'+m.page+':'+m.media+':'+(m.version||'');
  const record=(term,m)=>[slideKey(m),null,'Uploaded slideshow · '+m.title+' · slide '+m.page,'Original slideshow picture for '+term+'.',m];
  let inboxBatch=null;
  const fromInbox=o=>[o.image,isOriginalGraphic(o.source)?null:o.source,isOriginalGraphic(o.image)?'Original teaching graphic':o.credit,o.alt];
  const getOptions=k=>{
    const m=state()[k]?.tdSlideSource, known=safeSlide(m)?record(k,m):null, candidate=slideFound.get(k);
    const picked=localPictures.get(k);
    const upload=picked?[picked.id,null,'Your upload · this browser','Uploaded example for '+k+'.',null,picked.src]:null;
    const stored=batchChoice(state()[k]?.tdInboxApprovedPicture);
    const pending=inboxBatch?.words.find(row=>row.key===k)?.choices||[];
    const entries=[...(upload?[upload]:[]),...(candidate?[candidate]:[]),...(known&&known[0]!==candidate?.[0]?[known]:[]),...pending.map(fromInbox),...(stored?[fromInbox(stored)]:[]),...(has(options,k)?options[k]:[])];
    const seen=new Set();return entries.filter(entry=>{if(seen.has(entry[0]))return false;seen.add(entry[0]);return true;});
  };
  let dialog, active, pinnedCard=null, closeTimer=0, refreshTimer=0;
  const tags=(doc,name)=>doc?[...doc.getElementsByTagNameNS('*',name)]:[];
  async function readSlideXml(z,path){
    const b=await z.read(path,1600000);
    return b?new DOMParser().parseFromString(await b.text(),'application/xml'):null;
  }
  const titleWord=v=>norm(v).replace(/^(?:vocabulary|word|picture of|illustration of|image of)\s*[:–-]?\s+/,'').replace(/[.:!?]+$/,'').trim();
  async function vocabSlideZip(id){
    if(zips.has(id))return zips.get(id);
    const job=(async()=>{const file=await tdMediaFiles.blobFor({id});return file&&file.size<=45e6?tdMediaFiles.zip(file):null;})();
    zips.set(id,job);
    if(zips.size>3)zips.delete(zips.keys().next().value);
    return job;
  }
  async function scanVocabSlides(group,terms,unit){
    if(typeof tdMediaFiles==='undefined')return;
    const subjects=group==='story'?['reading','writing']:group==='va'?['va']:['math'];
    const wanted=unit?[unit]:group==='math' ? ['U5'] : group==='math6' ? ['U6'] : group==='va'?['U7','U6']:['U4','U3'];
    const files=[...new Map(subjects.flatMap(tdMediaFiles.batchSources).filter(x=>x.upload&&x.id.startsWith('ss-')&&/^(pptx|ppsx|potx)$/.test(x.ext)&&wanted.includes(x.unit)).map(x=>[x.id,x])).values()];
    files.sort((a,b)=>wanted.indexOf(a.unit)-wanted.indexOf(b.unit));
    const set=new Set(terms);
    for(const source of files.slice(0,4)){
      try{
        if(!dialog?.open)return;
        const z=await vocabSlideZip(source.id);if(!z)continue;
        const doc=await readSlideXml(z,'ppt/presentation.xml'), links=await readSlideXml(z,'ppt/_rels/presentation.xml.rels');
        const map=new Map(tags(links,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
        const path=t=>t.startsWith('/')?t.slice(1):t.startsWith('ppt/')?t:'ppt/'+t;
        const ordered=tags(doc,'sldId').map(r=>map.get([...r.attributes].find(a=>a.localName==='id'&&a.prefix)?.value)).filter(x=>/^(?:\/?ppt\/)?slides\/slide\d+\.xml$/.test(x||'')).map(path);
        if(!ordered.length)continue;
        const size=tags(doc,'sldSz')[0], area=Number(size?.getAttribute('cx'))*Number(size?.getAttribute('cy'));
        for(let j=0;j<Math.min(240,ordered.length);j++){
          if(!dialog?.open)return;
          if(j%12===0)await new Promise(resolve=>setTimeout(resolve,0));
          const slide=await readSlideXml(z,ordered[j]);
          if(!slide||slide.documentElement?.getAttribute('show')==='0')continue;
          const lines=tags(slide,'p').map(p=>tags(p,'t').map(t=>t.textContent).join('')).filter(v=>v.trim());
          const head=new Set(lines.slice(0,6).map(titleWord).filter(word=>set.has(word)&&!slideFound.has(word)));
          const pictures=tags(slide,'pic').map(p=>{
            const prop=tags(p,'cNvPr')[0],b=tags(p,'blip')[0],e=tags(p,'ext').find(n=>n.hasAttribute('cx')&&n.hasAttribute('cy'));
            const tagsFor=[prop?.getAttribute('descr'),prop?.getAttribute('title')].filter(Boolean).map(titleWord);
            return {tagsFor,area:Number(e?.getAttribute('cx'))*Number(e?.getAttribute('cy')),embed:b&&[...b.attributes].find(a=>a.localName==='embed')?.value};
          }).filter(p=>p.embed);
          if(!pictures.length)continue;
          for(const p of pictures)for(const word of p.tagsFor)if(set.has(word)&&!slideFound.has(word))head.add(word);
          if(!head.size)continue;
          const link=await readSlideXml(z,'ppt/slides/_rels/'+ordered[j].split('/').pop()+'.rels');
          const biggest=[...pictures].sort((a,b)=>b.area-a.area)[0];
          const onlyMain=head.size===1&&area>0&&biggest.area>=area*.10&&pictures.filter(x=>x.area>biggest.area*.52).length===1;
          for(const word of head){
            const named=pictures.filter(p=>p.tagsFor.includes(word));
            const picked=named.length===1?named[0]:named.length===0&&onlyMain?biggest:null;
            const rel=tags(link,'Relationship').find(r=>r.getAttribute('Id')===picked?.embed&&r.getAttribute('TargetMode')!=='External');
            const dst=rel?.getAttribute('Target')||'', media=dst.startsWith('../media/')?'ppt/'+dst.slice(3):'';
            if(!mediaRoot.test(media)||!z.files.has(media))continue;
            slideFound.set(word,record(word,{id:source.id,page:j+1,media,title:String(source.title||'Lesson slides').slice(0,140),version:String(source.key||'').slice(0,250)}));
          }
        }
      }catch(_){}
    }
  }
  async function slideUrl(entry){
    if(slideUrls.has(entry[0]))return slideUrls.get(entry[0]);
    const m=entry[4];if(!safeSlide(m)||typeof tdMediaFiles==='undefined')return '';
    const visible=['reading','writing','math','va'].flatMap(tdMediaFiles.batchSources).find(x=>x.id===m.id);
    if(!visible||String(visible.key||'').slice(0,250)!==m.version)return '';
    const z=await vocabSlideZip(m.id), raw=z&&await z.read(m.media,9500000);if(!raw)return '';
    const ext=m.media.split('.').pop().toLowerCase(),type='/'+(ext==='jpg'?'jpeg':ext);
    const url=URL.createObjectURL(raw.slice(0,raw.size,'image'+type));slideUrls.set(entry[0],url);return url;
  }
  function updateDecision(word,entry,status){
    const hasChoice=getOptions(word).find(x=>x[0]===entry?.[0]);
    if(!hasChoice||!['approved','rejected','pending'].includes(status))return false;
    const uploaded=localPictures.get(word);
    if(hasChoice[5])return !!uploaded&&saveLocalPicture(word,{...uploaded,decision:status});
    if(typeof data==='undefined'||typeof save!=='function')return false;
    if(status==='approved'&&uploaded?.decision==='approved'&&!saveLocalPicture(word,{...uploaded,decision:'pending'}))return false;
    const url=hasChoice[0], prev=state()[word]||{}, next={...prev,[url]:status};
    if(status==='approved')for(const n of Object.keys(next))if(n!==url&&next[n]==='approved')next[n]='pending';
    if(safeSlide(hasChoice[4]))next.tdSlideSource=hasChoice[4];
    const supplied=inboxBatch?.words.find(row=>row.key===word)?.choices.find(o=>o.image===url);
    if(status==='approved'&&supplied)next.tdInboxApprovedPicture=supplied;
    else if(next.tdInboxApprovedPicture&&(status==='approved'||next.tdInboxApprovedPicture.image===url))delete next.tdInboxApprovedPicture;
    data[decisionKey]={...state(),[word]:next};
    save();queue();return true;
  }
  function status(word,entry){
    const upload=localPictures.get(word);
    if(entry?.[5])return upload?.decision||'pending';
    if(upload?.decision==='approved'&&state()[word]?.[entry?.[0]]==='approved')return 'pending';
    return state()[word]?.[entry?.[0]]||'pending';
  }
  function approved(word){
    const choices=getOptions(word), i=choices.findIndex(entry=>status(word,entry)==='approved');
    return i>=0?choices[i]:null;
  }
  function image(entry,cls){
    const i=el('img',null,cls);i.alt=entry[3];i.loading='lazy';i.decoding='async';i.referrerPolicy='no-referrer';
    if(entry[4])slideUrl(entry).then(url=>{if(url)i.src=url;else i.dispatchEvent(new Event('error'));},()=>i.dispatchEvent(new Event('error')));
    else i.src=entry[5]||entry[0];
    return i;
  }
  window.tdExitSpotlightImage=function(word,host){
    const entry=approved(norm(word||''));
    const key=entry?.[0]||'none';if(host.dataset.pictureKey===key)return;
    host.dataset.pictureKey=key;host.removeAttribute('data-picture-ready');host.disabled=true;
    host.querySelector('img')?.remove();if(!entry)return;
    const img=image(entry,'td-ex-vocab-inline-photo');img.loading='eager';
    const show=()=>{if(host.dataset.pictureKey===key&&img.parentElement===host&&img.naturalWidth>0){host.setAttribute('data-picture-ready','');host.disabled=false;}};
    img.addEventListener('load',show);host.prepend(img);if(img.complete)show();
  };
  function button(text,cl){const n=el('button',text,cl);n.type='button';return n;}
  function openReview(batch=null){
    if(document.querySelector('#kidView:not([hidden])'))return false;
    inboxBatch=batch?.words?batch:null;
    if(!dialog){
      dialog=el('dialog',null,'td-vv-review');document.body.append(dialog);
      dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
      dialog.addEventListener('close',()=>{if(!dialog.open)inboxBatch=null;});
    }
    const header=el('div',null,'td-vv-review-header');
    const close=button('Close','td-vv-neutral');close.onclick=()=>dialog.close();
    const title=el('h2',inboxBatch?inboxBatch.label+' · Vocabulary Pictures':'Vocabulary Pictures');title.id='td-vv-review-title';
    dialog.setAttribute('aria-labelledby',title.id);header.append(title,close);
    const main=el('div',null,'td-vv-review-body');
    const reviewIntro=el('p','Review pictures before Class View can show them. Only the picture you approve for a word appears. Approval can be undone.');
    const recoveryTools=el('div',null,'td-vv-recovery-tools');
    const myUploads=button('My uploads','td-vv-neutral td-vv-my-uploads');
    myUploads.setAttribute('aria-pressed','false');
    const recoveryHelp=el('small','Find every personal picture saved in this browser, including older units.');
    recoveryTools.append(myUploads,recoveryHelp);
    main.append(reviewIntro);
    if(!inboxBatch)main.append(recoveryTools);
    const tabs=el('div',null,'td-vv-subject-tabs');
    tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Vocabulary subjects');
    const units=el('div',null,'td-vv-math-units');units.setAttribute('role','group');units.setAttribute('aria-label','Math units');
    const subjectDefs=[['reading','Reading'],['writing','Writing'],['math','Math'],['va','VA Studies']];
    const mathDefs=[['math','Fraction Action'],['math6','Multiply, Divide, Conquer!']];
    let activeSubject=inboxBatch?(inboxBatch.subject==='benchmark'?'reading':inboxBatch.subject):'math',mathUnit=inboxBatch?.unit==='U6'?'math6':'math';
    if(inboxBatch)tabs.style.display='none';
    const selectedGroup=()=>activeSubject==='math'?mathUnit:activeSubject==='va'?'va':'story';
    const subjectButtons=subjectDefs.map(([id,name])=>{
      const b=button(name,'td-vv-subject-tab');b.id='td-vv-tab-'+id;b.setAttribute('role','tab');b.setAttribute('aria-controls','td-vv-subject-panel');tabs.append(b);
      b.onclick=()=>switchSubject(id,true);return b;
    });
    const mathButtons=mathDefs.map(([id,name])=>{
      const b=button(name,'td-vv-neutral');b.onclick=()=>{if(mathUnit!==id){mathUnit=id;resetGroup();}};units.append(b);return b;
    });
    tabs.addEventListener('keydown',e=>{
      const n=subjectButtons.indexOf(e.target);if(n<0)return;
      const keys={ArrowLeft:(n+subjectButtons.length-1)%subjectButtons.length,ArrowRight:(n+1)%subjectButtons.length,Home:0,End:subjectButtons.length-1};
      if(!(e.key in keys))return;
      e.preventDefault();e.stopPropagation();switchSubject(subjectDefs[keys[e.key]][0],true);
    });

    const deck=el('section',null,'td-vv-review-deck');deck.setAttribute('aria-label','Vocabulary review cards');
    const toolbar=el('div',null,'td-vv-card-tools'), progress=el('p',null,'td-vv-progress');progress.setAttribute('aria-live','polite');
    const previous=button('← Previous','td-vv-neutral'),next=button('Next →','td-vv-neutral');
    previous.setAttribute('aria-label','Previous word');next.setAttribute('aria-label','Next word');
    const reviewStatus=el('small',null,'td-vv-choice-saved');reviewStatus.setAttribute('role','status');
    toolbar.append(tabs,progress,reviewStatus);
    const footer=el('div',null,'td-vv-pager');
    footer.append(previous,el('small','Swipe or use the arrow keys','td-vv-swipe-hint'),next);
    const request=el('details',null,'td-vv-search-request');
    const requestToggle=el('summary','Request a different picture');
    const noteLabel=el('label','Comment for the next image search');
    const note=el('textarea');note.rows=3;note.maxLength=300;note.placeholder='Example: Use a number line with fractions labeled.';
    noteLabel.append(note);
    const actions=el('div',null,'td-vv-search-actions');
    const search=link('Search images with this note ↗','https://www.google.com/imghp');
    const saved=el('small','Notes stay on this browser. Searching opens Google Images.');saved.setAttribute('role','status');
    const upload=button('Upload picture','td-vv-neutral'),file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif';file.hidden=true;
    const uploadResult=el('small',null,'td-vv-upload-result');uploadResult.setAttribute('role','status');
    upload.onclick=()=>{if(requestWord)file.click();};
    actions.append(search,upload,file,saved);request.append(requestToggle,noteLabel,actions,uploadResult);
    const subjectPanel=el('div',null,'td-vv-subject-panel');subjectPanel.id='td-vv-subject-panel';subjectPanel.setAttribute('role','tabpanel');subjectPanel.append(units,deck,request,footer);
    main.append(toolbar,subjectPanel);
    const noteKey='td-vocabulary-next-search-v1';
    let notes={};
    try{const raw=JSON.parse(localStorage.getItem(noteKey)||'{}');if(raw&&typeof raw==='object'&&!Array.isArray(raw))notes=raw;}catch(_){}
    let requestWord='';
    function searchLink(){
      const phrase=note.value.trim(), term=requestWord;
      const subject=activeSubject==='math'?'4th grade math educational illustration':activeSubject==='va'?'Virginia Studies Civil War educational illustration':'4th grade vocabulary illustration';
      search.href='https://www.google.com/search?'+new URLSearchParams({tbm:'isch',safe:'active',q:term+' '+subject+(phrase?' '+phrase:'')});
    }
    note.addEventListener('input',()=>{
      if(!requestWord)return;
      const value=note.value.trim();if(value)Object.defineProperty(notes,requestWord,{value,writable:true,enumerable:true,configurable:true});else delete notes[requestWord];
      try{localStorage.setItem(noteKey,JSON.stringify(notes));saved.textContent=value?'Note saved on this browser.':'Note cleared.';}
      catch(_){saved.textContent='This browser could not save the note. You can still use it for this search.';}
      searchLink();
    });
    search.addEventListener('click',searchLink);
    file.addEventListener('change',async()=>{
      const chosen=file.files?.[0],word=requestWord;file.value='';if(!chosen||!word)return;
      upload.disabled=true;uploadResult.textContent='Preparing your picture…';
      try{
        const src=await readLocalUpload(chosen),id='local-picture:'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
        if(!saveLocalPicture(word,{id,src,decision:'pending'}))throw Error('This browser has no room to save that picture.');
        recovery=readPersonalUploads();updateUploadCount();
        if(requestWord===word&&dialog.open&&upload.isConnected&&!inUploads){alt=0;direction=0;draw();uploadResult.textContent='Picture added for review. It won’t appear in Class View until you approve it.';}
      }catch(e){if(requestWord===word)uploadResult.textContent=e?.message||'Could not add this picture.';}
      finally{upload.disabled=false;}
    });
    function noteFor(term){
      if(requestWord===term){searchLink();return;}
      requestWord=term;uploadResult.textContent='';
      const prior=Object.prototype.hasOwnProperty.call(notes,term)&&typeof notes[term]==='string'?notes[term]:'';
      const keepOpen=request.open&&document.activeElement===note;
      note.value=prior;request.open=Boolean(prior)||keepOpen;
      requestToggle.textContent=prior?'Request a different picture · note saved':'Request a different picture';
      saved.textContent='Notes stay on this browser. Searching opens Google Images.';searchLink();
    }
    const words=Object.keys(options),first=words.indexOf('contraption');
    const looking=el('small',null,'td-vv-slide-status');looking.setAttribute('role','status');toolbar.append(looking);
    let cursor=0, alt=0, direction=0, inUploads=false;
    let recovery=readPersonalUploads(), normalCursor=0, normalAlt=0;
    const uploadList=()=>[...recovery.pictures.keys()].sort((a,b)=>a.localeCompare(b));
    const updateUploadCount=()=>{myUploads.textContent=inUploads?'← Back to vocabulary':'My uploads ('+(recovery.error?'?':recovery.pictures.size)+')';};
    function showUploads(){
      if(!inUploads){normalCursor=cursor;normalAlt=alt;recovery=readPersonalUploads();inUploads=true;cursor=0;alt=0;}
      else{inUploads=false;cursor=normalCursor;alt=normalAlt;}
      direction=0;reviewStatus.textContent='';myUploads.setAttribute('aria-pressed',String(inUploads));
      recoveryHelp.textContent=inUploads?'Read-only. Nothing is changed, deleted or synced.':'Find every personal picture saved in this browser, including older units.';
      updateUploadCount();dialog.classList.toggle('td-vv-recovery-mode',inUploads);tabs.hidden=inUploads;request.hidden=inUploads;looking.hidden=inUploads;
      reviewIntro.textContent=inUploads?'Your saved pictures from every unit in this browser.':'Review pictures before Class View can show them. Only the picture you approve for a word appears. Approval can be undone.';
      tabState();subjectPanel.setAttribute('role',inUploads?'region':'tabpanel');
      if(inUploads){subjectPanel.removeAttribute('aria-labelledby');subjectPanel.setAttribute('aria-label','Personal uploads');}else subjectPanel.removeAttribute('aria-label');
      draw();
      if(!inUploads)findSlides();
    }
    myUploads.onclick=showUploads;updateUploadCount();
    const math6=['product','factor','quotient','dividend','divisor','remainder','equation','not equal to (≠)','estimate','partial products','standard algorithm'];
    const vaSeed=['union','west virginia','secession','slavery','underground railroad','civil war','confederacy','battle','raid','abolitionist','harpers ferry'];
    const vaListed=Array.from(document.querySelectorAll('#kvTicker .vt-set:first-of-type .vt-item')).filter(x=>x.querySelector('.vt-ico')?.textContent.replace(/\uFE0F/g,'').trim()==='🏛').map(x=>norm(x.querySelector('b')?.textContent||'')).filter(Boolean);
    const vaWords=[...new Set(vaListed.length?vaListed:vaSeed)];
    const list=()=>{if(inUploads)return uploadList();if(inboxBatch)return inboxBatch.words.map(row=>row.key);const group=selectedGroup();return group==='math'?words.slice(0,first):group==='math6'?math6:group==='va'?vaWords:words.slice(first);};
    function tabState(){
      subjectButtons.forEach((b,i)=>{const on=subjectDefs[i][0]===activeSubject;b.tabIndex=on?0:-1;b.setAttribute('aria-selected',String(on));if(on)subjectPanel.setAttribute('aria-labelledby',b.id);});
      units.hidden=inUploads||Boolean(inboxBatch)||activeSubject!=='math';
      mathButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(mathDefs[i][0]===mathUnit)));
    }
    function resetGroup(){cursor=0;alt=0;direction=0;reviewStatus.textContent='';tabState();draw();findSlides();}
    function switchSubject(id,focus){if(activeSubject!==id){activeSubject=id;resetGroup();}if(focus)subjectButtons[subjectDefs.findIndex(d=>d[0]===id)]?.focus();}
    function move(n){
      const target=Math.max(0,Math.min(list().length-1,cursor+n));if(target===cursor)return;
      direction=n>0?1:-1;cursor=target;alt=0;draw();
    }
    function advanceReview(term,candidates,show,flag){
      if(flag==='rejected'){
        const queue=candidates.map((entry,i)=>i).filter(i=>i!==show&&status(term,candidates[i])==='pending');
        const nextPicture=queue.find(i=>i>show)??queue[0];
        if(Number.isInteger(nextPicture)){alt=nextPicture;direction=1;draw();deck.querySelector('h3')?.focus();return;}
      }
      if(cursor<list().length-1){move(1);deck.querySelector('h3')?.focus();}
      else reviewStatus.textContent+=' End of this word list.';
    }
    function drawUploads(){
      const terms=uploadList(),word=terms[cursor],record=recovery.pictures.get(word);
      progress.textContent=terms.length?'Upload '+(cursor+1)+' of '+terms.length:'0 uploads found';
      previous.disabled=!terms.length||cursor===0;next.disabled=!terms.length||cursor>=terms.length-1;
      const card=el('article',null,'td-vv-candidate td-vv-word-card td-vv-recovery-card');
      card.append(el('h3','My uploaded pictures','td-vv-word-title'));
      if(recovery.error)card.append(el('p','This browser’s saved picture list could not be read. Do not clear browsing data; try the original browser and profile.'));
      if(recovery.unreadable)card.append(el('p',recovery.unreadable+' saved record(s) could not be displayed. No stored records were changed.'));
      if(!word||!record){
        if(!recovery.error)card.append(el('p','No readable personal vocabulary uploads were found in this browser. They may still be on the device or browser profile where you originally uploaded them.'));
        card.append(el('p','Open Teacher Desk in that original browser, then Teaching Tools → Vocabulary Pictures → My uploads. Keep browsing data intact.'));
        deck.replaceChildren(card);return;
      }
      const label=el('label','Choose an uploaded word','td-vv-recovery-picker'),select=el('select');
      for(const t of terms){const option=el('option',t);option.value=t;option.selected=t===word;select.append(option);}
      label.append(select);card.append(label);
      select.onchange=()=>{cursor=terms.indexOf(select.value);drawUploads();deck.querySelector('select')?.focus();};
      const name=el('h4',word,'td-vv-word-title');
      const status=record.decision==='approved'?'Approved in this browser':record.decision==='rejected'?'Not approved':'Awaiting review';
      const badge=el('small',status,'td-vv-badge');badge.dataset.status=record.decision==='approved'?'approved':'pending';
      card.append(name,badge);
      const preview=el('img',null,'td-vv-example');preview.alt='Your uploaded example for '+word;preview.src=record.src;preview.decoding='async';preview.draggable=false;
      const download=el('a','Save a copy of this picture','td-vv-recovery-download');
      download.href=record.src;download.download=(word.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,75)||'vocabulary-picture')+'.'+(record.src.startsWith('data:image/jpeg')?'jpg':record.src.startsWith('data:image/png')?'png':'webp');
      const result=el('p','Saved in this browser only.');result.setAttribute('role','status');
      preview.onerror=()=>{result.textContent='The saved image could not be displayed. You can still save its original stored copy.';};
      card.append(preview,download,result);deck.replaceChildren(card);
    }
    function draw(){
      if(inUploads){drawUploads();return;}
      const terms=list();const term=terms[cursor];if(!term)return;noteFor(term);
      const candidates=getOptions(term);
      if(alt>=candidates.length)alt=0;
      const show=alt,entry=candidates[show];
      progress.textContent='Word '+(cursor+1)+' of '+terms.length;
      previous.disabled=cursor===0;next.disabled=cursor===terms.length-1;
      const row=el('article',null,'td-vv-candidate td-vv-word-card');
      if(entry)row.dataset.optionKey=entry[0];
      if(direction)row.classList.add(direction>0?'td-vv-from-right':'td-vv-from-left');
      direction=0;
      const heading=el('div',null,'td-vv-word-card-heading'),chip=el('small',null,'td-vv-badge'),word=el('h3',inboxBatch?.words[cursor]?.word||term,'td-vv-word-title');
      function label(){
        const flags=candidates.map(entry=>status(term,entry)),review=flags.includes('approved')?'approved':flags.length&&flags.every(x=>x==='rejected')?'rejected':'pending';
        chip.textContent=!flags.length?'No picture yet':review==='approved'?'Approved':review==='rejected'?'Not approved':'Ready to review';
        chip.dataset.status=review;
      }
      word.tabIndex=-1;heading.append(word,chip);row.append(heading);label();
      const definition=inboxBatch?.words[cursor]?.definition;
      if(definition)row.append(el('p',definition,'td-vv-definition'));
      if(!entry){
        row.append(el('p','There’s no verified picture for this word yet. Unapproved images won’t appear in Class View.'));
        deck.replaceChildren(row);return;
      }
      if(candidates.length>1){
        const picks=el('div',null,'td-vv-alternates');picks.setAttribute('aria-label','Pictures for this word');
        candidates.forEach((_,j)=>{
          const b=button((candidates[j][5]?'Your upload':(candidates[j][4]?'Slide picture':isOriginalGraphic(candidates[j][0])?'Original teaching graphic':'Web picture')+' '+(j+1)),'td-vv-neutral');b.setAttribute('aria-pressed',String(j===show));
          b.onclick=()=>{if(alt===j)return;alt=j;direction=2;draw();deck.querySelectorAll('.td-vv-alternates button')[j]?.focus();};
          picks.append(b);
        });
        row.append(picks);
      }
      const pane=el('div',null,'td-vv-option'),controls=el('div',null,'td-vv-decisions');
      const yes=button('Approve for Class View','td-vv-yes'),no=button('Disapprove','td-vv-no'),undo=button('Remove approval','td-vv-neutral');
      const result=el('small');result.setAttribute('role','status');
      const pic=image(entry,'td-vv-example');pic.draggable=false;
      let loaded=false,failed=false;
      function update(){
        const flag=status(term,entry);yes.disabled=!loaded||flag==='approved';no.disabled=flag==='rejected';undo.hidden=flag!=='approved';
        result.textContent=failed?'Image did not load. This picture cannot be approved here.':flag==='approved'?'Available on hover in Class View.':flag==='rejected'?'Disapproved. Not available in Class View.':'Teacher preview only.';
      }
      pic.addEventListener('load',()=>{loaded=true;failed=false;update();});
      pic.addEventListener('error',()=>{failed=true;update();});
      function action(flag){
        if(!updateDecision(term,entry,flag)){result.textContent='Could not save the decision.';return;}
        label();update();
        if(flag==='approved'||flag==='rejected'){
          reviewStatus.textContent=(flag==='approved'?'Approved':'Disapproved')+' picture for '+term+'.';
          advanceReview(term,candidates,show,flag);
        }else reviewStatus.textContent='Approval removed for '+term+'.';
      }
      yes.onclick=()=>action('approved');no.onclick=()=>action('rejected');undo.onclick=()=>action('pending');
      controls.append(yes,no,undo);
      if(entry[5]){
        const removeUpload=button('Remove upload','td-vv-neutral');
        removeUpload.onclick=()=>{if(saveLocalPicture(term,null)){recovery=readPersonalUploads();updateUploadCount();alt=0;draw();reviewStatus.textContent='Upload removed from this browser.';}else result.textContent='Could not remove the upload.';};
        controls.append(removeUpload);
      }
      pane.append(pic,el('p',entry[3]),entry[1]?link(entry[2]+' ↗',entry[1]):el('small',entry[2]),controls,result);
      row.append(pane);deck.replaceChildren(row);if(pic.complete&&pic.naturalWidth)loaded=true;update();
    }
    let swipe=null;
    deck.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||e.target.closest?.('button,a,select,input'))return;
      swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
    },{passive:true});
    deck.addEventListener('pointercancel',()=>{swipe=null;},{passive:true});
    deck.addEventListener('pointerup',e=>{
      if(!swipe||swipe.id!==e.pointerId)return;
      const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;
      if(Math.abs(dx)>=46&&Math.abs(dx)>Math.abs(dy)*1.45)move(dx<0?1:-1);
    },{passive:true});
    dialog.onkeydown=e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('select,input,textarea,[contenteditable]'))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}
    };
    previous.onclick=()=>move(-1);next.onclick=()=>move(1);
    function findSlides(){
      if(inUploads)return;
      const group=selectedGroup(), subject=activeSubject, words=list();looking.textContent='Checking uploaded slides…';
      const unit=inboxBatch?.unit,jobKey=group+':'+(unit||'default');
      let job=slideJobs.get(jobKey);
      if(!job){
        job=scanVocabSlides(group,words,unit).finally(()=>slideJobs.delete(jobKey));slideJobs.set(jobKey,job);
      }
      job.then(()=>{
        if(inUploads||!dialog.open||!looking.isConnected||selectedGroup()!==group||activeSubject!==subject)return;
        const num=words.filter(w=>slideFound.has(w)).length;
        looking.textContent=num?num+' matching '+(num===1?'slide picture':'slide pictures')+' found.':'No unambiguous slide pictures found. Recommended pictures are still here.';
        const currentKey=deck.querySelector('article')?.dataset.optionKey;
        const currentIndex=currentKey?getOptions(list()[cursor]).findIndex(item=>item[0]===currentKey):-1;
        alt=Math.max(0,currentIndex);draw();
      }).catch(()=>{if(looking.isConnected)looking.textContent='Slides could not be checked. Recommended pictures are still available.';});
    }
    dialog.classList.remove('td-vv-recovery-mode');dialog.replaceChildren(header,main);tabState();draw();
    if(!dialog.open)dialog.showModal();
    findSlides();
    return true;
  }
  window.tdVocabularyInboxReview=Object.freeze({
    describe(body){const b=parseBatch(body);return b?{label:b.label,words:b.words.length,covered:b.words.filter(w=>w.choices.length>0).length,choices:b.words.reduce((n,w)=>n+w.choices.length,0)}:null;},
    open(body){const b=parseBatch(body);return Boolean(b&&openReview(b));}
  });
  function reviewMount(){
    const anchor=document.getElementById('td-subject-launch');
    if(anchor&&!document.getElementById('td-vocab-pictures')){
      const b=button('','tile td-vv-launch');b.id='td-vocab-pictures';b.style.setProperty('--tc','#a78bfa');
      const icon=el('span','🖼️','ti');icon.setAttribute('aria-hidden','true');b.append(icon,document.createTextNode('Vocabulary Pictures'));
      b.addEventListener('click',()=>openReview());anchor.after(b);
    }
  }
  const getTip=()=>{
    let tip=document.getElementById('td-vv-tooltip');
    if(!tip){tip=el('figure',null,'td-vv-tooltip');tip.id='td-vv-tooltip';tip.hidden=true;tip.setAttribute('role','region');tip.setAttribute('aria-label','Vocabulary photo example');document.body.append(tip);tip.addEventListener('pointerenter',()=>clearTimeout(closeTimer));tip.addEventListener('pointerleave',scheduleClose);}
    return tip;
  };
  function closeTip(){
    clearTimeout(closeTimer);
    const tip=document.getElementById('td-vv-tooltip');if(tip){tip.hidden=true;tip.replaceChildren();}
    if(active)active.setAttribute('aria-expanded','false');active=null;
  }
  function clearPin(){pinnedCard?.classList.remove('td-vv-pinned');pinnedCard=null;}
  function scheduleClose(){clearTimeout(closeTimer);closeTimer=setTimeout(()=>{if(!pinnedCard&&document.activeElement!==active&&!document.getElementById('td-vv-tooltip')?.contains(document.activeElement))closeTip();},180);}
  function openTip(b){
    clearTimeout(closeTimer);
    const entry=approved(b.dataset.tdVvWord);if(!entry)return;
    if(active===b&&!getTip().hidden)return;
    closeTip();const tip=getTip();active=b;active.setAttribute('aria-expanded','true');
    tip.replaceChildren(image(entry,'td-vv-class-image'));
    const caption=el('figcaption',entry[3]+' ');
    if(entry[1])caption.append(link(entry[2],entry[1]));else caption.append(el('small',entry[2]));
    const close=button('Close picture','td-vv-tip-close');close.onclick=()=>{clearPin();closeTip();};caption.append(close);tip.append(caption);
    const r=b.getBoundingClientRect(), width=Math.min(305,innerWidth-24), maxHeight=Math.min(255,innerHeight-24);
    tip.style.width=width+'px';tip.style.left=Math.max(12,Math.min(r.left,innerWidth-width-12))+'px';
    if(r.bottom+maxHeight>innerHeight&&r.top>maxHeight){tip.style.bottom=(innerHeight-r.top+8)+'px';tip.style.top='auto';}
    else{tip.style.top=Math.max(8,Math.min(r.bottom+8,innerHeight-maxHeight-8))+'px';tip.style.bottom='auto';}
    tip.hidden=false;
  }
  function currentStory(box,tab){
    if(!['reading','writing'].includes(tab))return null;
    const unit=defs(box.querySelector('.kv-goal')).match(/\bUnit\s+(\d+)/i)?.[1];
    if(!unit)return null;
    const wd=defs(document.querySelector('#rwUnits .unit > h3')).match(/\bUnit\s+(\d+)\s*·\s*Week\s+(\d+)/i);
    let week=wd?.[1]===unit?Number(wd[2]):0;
    if(!week&&unit==='4'){
      const day=typeof tdClassroom!=='undefined'?tdClassroom.read().k:'';
      if(day>='2027-01-05'&&day<='2027-01-12')week=1;
      else if(day>='2027-01-13'&&day<='2027-01-21')week=2;
    }
    const words=nextWords[unit+'.'+week];
    return Array.isArray(words)?{unit,week,words}:null;
  }
  const unitSpotlights=new WeakMap();
  function mountUnitSpotlight(box,storySection){
    const paint=window.tdPaintWordSpotlight;
    if(typeof paint!=='function')return false;
    const originals=[...box.querySelectorAll(':scope > .kv-vlist:not(.td-ex-vocab-hero):not(.td-ex-vocab-index)')];
    if(!originals.length)return false;
    function read(list,kind){
      return [...(list?.children||[])].map(li=>({
        word:defs(li.querySelector('b')),def:defs([...li.children].find(n=>n.tagName==='SPAN')||(kind==='unit'?[...li.children].find(n=>n.tagName==='SMALL'):null)),kind,
        title:kind==='bench'?defs(li.querySelector('small')):''
      })).filter(row=>row.word&&row.def);
    }
    const base=originals.flatMap(list=>read(list,'unit')), stories=read(storySection?.querySelector('.kv-vlist'),'bench');
    if(!base.length)return false;
    const words=base.concat(stories);
    const version=JSON.stringify(words);
    let state=unitSpotlights.get(box);
    if(!state||state.version!==version||!state.deck.isConnected){
      const previous=state?.words[state.pick];
      clearTimeout(state?.timer);
      state?.deck.remove();
      const deck=el('div',null,'td-unit-spotlight td-ex-vocab');
      const area=el('div',null,'td-ex-vocab-words td-unit-spotlight-grid');
      const hero=el('ul',null,'kv-vlist td-ex-vocab-hero');
      const rail=el('div',null,'td-ex-vocab-rail');
      rail.setAttribute('role','group');rail.setAttribute('aria-label','Choose a vocabulary word');area.append(hero,rail);deck.append(area);
      for(const [kind,label] of [['unit','Unit Words'],['bench','Benchmark Story Words']]){
        const section=el('ul',null,'kv-vlist td-ex-vocab-index');
        section.dataset.kind=kind;
        words.forEach((w,index)=>{
          if(w.kind!==kind)return;
          const row=el('li');row.dataset.vocabPos=String(index);row.dataset.wordKind=kind;
          const key=button('','td-ex-vocab-pick');key.setAttribute('aria-haspopup','dialog');
          key.append(el('b',w.word,'td-unit-word-name'),el('span',w.def,'td-unit-word-definition'));
          row.append(key);section.append(row);
        });
        if(section.childElementCount)rail.append(el('h4',label,'td-ex-vocab-section-label'),section);
      }
      const pick=Math.max(0,words.findIndex(w=>previous&&norm(w.word)===norm(previous.word)&&w.kind===previous.kind));
      state={version,words,deck,pick,last:-1,nextAt:Date.now()+7200,timer:0};
      unitSpotlights.set(box,state);
      const visible=()=>!document.hidden&&deck.isConnected&&deck.getClientRects().length>0;
      function arm(){
        if(state.timer||!visible()||words.length<2)return;
        state.timer=setTimeout(()=>{
          state.timer=0;
          if(!visible())return;
          const now=Date.now();
          if(now>=state.nextAt){
            if(document.querySelector('#td-ex-vocab-photo[open]'))state.nextAt=now+900;
            else{state.pick=(state.pick+1)%words.length;state.nextAt=now+7200;paint(deck,state);}
          }
          arm();
        },Math.max(90,state.nextAt-Date.now()));
      }
      state.arm=arm;
      function choose(e){
        const row=e.target.closest?.('.td-ex-vocab-index > li');
        if(!row||!rail.contains(row))return;
        const position=Number(row.dataset.vocabPos);
        if(!Number.isInteger(position)||!state.words[position])return;
        state.nextAt=Date.now()+7200;
        state.pick=position;paint(deck,state);arm();
        if(typeof window.tdOpenWordSpotlight==='function'){
          const word=state.words[position],entry=approved(norm(word.word));
          const detail=window.tdOpenWordSpotlight(row.querySelector('button'),entry?image(entry,'td-ex-photo-image'):null,word);
          detail?.addEventListener('close',()=>{state.nextAt=Date.now()+7200;arm();},{once:true});
        }
      }
      rail.addEventListener('click',choose);
      originals[0].before(deck);paint(deck,state);
    }
    box.classList.add('td-unit-spotlight-ready');
    for(const source of [...originals,...(storySection?[storySection]:[])])if(!source.hasAttribute('data-td-unit-spotlight-source'))source.setAttribute('data-td-unit-spotlight-source','');
    const picture=state.deck.querySelector('.td-ex-vocab-picture');
    if(picture)window.tdExitSpotlightImage?.(state.words[state.pick]?.word,picture);
    state.arm();
    return true;
  }
  function classUpdate(){
    const root=document.querySelector('#kidView:not([hidden])');
    if(!root){if(active)closeTip();clearPin();return;}
    const tab=typeof kvTab==='string'?kvTab:root.querySelector('.kv-nav button.on[data-kv-tab],.kv-nav button.active[data-kv-tab]')?.dataset.kvTab;
    for(const box of root.querySelectorAll('.kv-vocab:not(.td-ex-vocab-words)')){
      const commit=currentStory(box,tab), was=box.querySelector('.td-bench-class-group');
      const signature=commit?commit.unit+'.'+commit.week:'';
      box.classList.add('td-vv-compact');box.classList.toggle('td-vv-with-stories',!!commit);
      if(was&&was.dataset.story!==signature)was.remove();
      if(commit&&!box.querySelector('.td-bench-class-group')){
        const section=el('section',null,'td-bench-class-group');section.dataset.story=signature;
        section.append(el('h3','Benchmark Story Words'),el('p','Unit '+commit.unit+' · Week '+commit.week));
        const list=el('ul',null,'kv-vlist');
        for(const [story,word,definition] of commit.words){
          const item=el('li');if(story)item.append(el('small',story));item.append(el('b',word),el('span',definition));list.append(item);
        }
        section.append(list);box.append(section);
      }
      if(mountUnitSpotlight(box,box.querySelector('.td-bench-class-group')))continue;
      for(const heading of box.querySelectorAll('.kv-vlist li > b')){
        const existing=heading.querySelector('[data-td-vv-word]');
        const word=existing?.dataset.tdVvWord||norm(heading.textContent);
        if(approved(word)&&!existing){
          const b=button(heading.textContent.trim(),'td-vv-word');
          b.dataset.tdVvWord=word;b.title='Show an approved vocabulary picture';
          b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','td-vv-tooltip');
          heading.replaceChildren(b);
        }else if(!approved(word)&&existing){
          if(active===existing)closeTip();
          heading.textContent=existing.textContent;
        }
      }
    }
    if(active&&!active.isConnected)closeTip();
    if(pinnedCard&&!pinnedCard.isConnected)clearPin();
  }
  function queue(){if(!refreshTimer)refreshTimer=setTimeout(()=>{refreshTimer=0;reviewMount();classUpdate();},110);}
  document.addEventListener('pointerover',e=>{const b=e.target.closest?.('[data-td-vv-word]');if(e.pointerType==='mouse'&&b&&!pinnedCard)openTip(b);});
  document.addEventListener('pointerout',e=>{const b=e.target.closest?.('[data-td-vv-word]');if(b&&!b.contains(e.relatedTarget)&&!document.getElementById('td-vv-tooltip')?.contains(e.relatedTarget))scheduleClose();});
  document.addEventListener('focusin',e=>{const b=e.target.closest?.('[data-td-vv-word]');if(b&&!pinnedCard)openTip(b);});
  document.addEventListener('focusout',e=>{if(e.target.closest?.('[data-td-vv-word],#td-vv-tooltip'))scheduleClose();});
  document.addEventListener('click',e=>{
    const card=e.target.closest?.('#kidView .kv-vocab:not(.td-ex-vocab-words) .kv-vlist li');
    if(card&&!card.closest('.td-unit-spotlight')){
      if(pinnedCard!==card){clearPin();pinnedCard=card;card.classList.add('td-vv-pinned');}
      const b=card.querySelector('[data-td-vv-word]');if(b)openTip(b);else closeTip();return;
    }
    if(!e.target.closest?.('#td-vv-tooltip')){clearPin();if(active)closeTip();}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(active||pinnedCard)){e.stopPropagation();clearPin();closeTip();}});
  window.addEventListener('resize',closeTip,{passive:true});
  document.addEventListener('scroll',e=>{if(active&&!e.target?.closest?.('#td-vv-tooltip'))closeTip();},{passive:true,capture:true});
  const root=document.getElementById('kidView');
  if(root)new MutationObserver(queue).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  const tiles=document.getElementById('tiles');if(tiles)new MutationObserver(queue).observe(tiles,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue();else closeTip();});
  window.addEventListener('storage',queue);
  queue();
}

function tdCanvasSubjectTabs(){
  const card=document.getElementById('readingCard');if(!card)return;
  const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
  const names=['Reading','Writing'], compact=matchMedia('(max-width:480px)');
  const remembered=new WeakMap();let pending=0, selected=0, shell=null, activeSources=[];
  function label(s){
    const cleaned=s.replace(/\s*\(tap to open or fold\)\s*$/i,'').trim();
    const upcoming=cleaned.match(/Get ready on Canvas:\s*(.*)$/i);
    if(upcoming)return 'Coming up · '+upcoming[1].replace(/^week\b/i,'Week');
    const current=cleaned.match(/IXL for Canvas\s*[·:]\s*(.*)$/i);
    return current?'Selected week · '+current[1]:cleaned;
  }
  function collect(host){
    const out=[];
    for(const source of host.querySelectorAll('details.ixl-sets:not(.td-canvas-combined)')){
      const grid=source.querySelector(':scope > .ixl-cols'), prior=remembered.get(source);
      if(!grid)continue;
      if(prior?.grid===grid){out.push(prior);continue;}
      const panels=[...grid.children].filter(n=>n.querySelector('.ixl-list')&&n.querySelector('button.copy'));
      if(panels.length!==2)continue;
      const head=source.querySelector('summary')?.textContent.trim()||'Canvas assignments';
      const set={source,grid,panels,label:label(head),next:/get ready/i.test(head),plan:source.querySelector(':scope > p a[href]')};
      remembered.set(source,set);out.push(set);
    }
    return out.sort((a,b)=>Number(a.next)-Number(b.next));
  }
  function mount(){
    const host=card.querySelector('#rwIxl');if(!host)return;
    const sources=collect(host);
    if(!sources.length){shell?.remove();shell=null;activeSources=[];return;}
    if(shell?.isConnected&&sources.length===activeSources.length&&sources.every((s,i)=>s===activeSources[i]))return;
    const wasOpen=shell?.open??sources.some(x=>x.source.open);
    shell?.remove();activeSources=sources;
    shell=make('details',null,'ixl-sets td-canvas-combined');shell.open=wasOpen;
    shell.append(make('summary','🎓 IXL for Canvas'));
    const plans=new Map();
    for(const s of sources)if(s.plan)plans.set(s.plan.href,s.plan);
    if(plans.size){
      const links=make('p',null,'td-canvas-plan-links');
      for(const plan of plans.values())links.append(plan.cloneNode(true));
      shell.append(links);
    }
    const grid=make('div',null,'ixl-cols td-canvas-tabs');
    const rail=make('nav',null,'td-canvas-rail');rail.setAttribute('role','tablist');
    rail.setAttribute('aria-label','Canvas assignments by subject');
    rail.setAttribute('aria-orientation',compact.matches?'horizontal':'vertical');
    const panels=[],buttons=[];
    for(const [i,name] of names.entries()){
      const button=make('button',name,'td-canvas-tab');button.type='button';button.id='td-canvas-merged-tab-'+i;
      const pane=make('section',null,'td-canvas-pane');pane.id='td-canvas-merged-pane-'+i;pane.tabIndex=0;
      button.setAttribute('role','tab');button.setAttribute('aria-controls',pane.id);
      pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);
      for(const s of sources){
        const group=make('section',null,'td-canvas-week'+(s.next?' td-canvas-upcoming':''));
        const original=s.panels[i];original.classList.add('td-canvas-native');
        group.append(make('h4',s.label),original);pane.append(group);
      }
      rail.append(button);grid.append(pane);buttons.push(button);panels.push(pane);
    }
    function show(i,focus){
      selected=i;
      for(const [j,b] of buttons.entries()){
        b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;panels[j].hidden=i!==j;
      }
      if(focus)buttons[i].focus();
    }
    buttons.forEach((b,i)=>{
      b.addEventListener('click',()=>show(i,false));
      b.addEventListener('keydown',e=>{
        if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();show(e.key==='Home'?0:e.key==='End'?1:1-i,true);
      });
    });
    for(const s of sources)s.source.hidden=true;
    grid.prepend(rail);shell.append(grid);host.prepend(shell);show(selected,false);
  }
  const css=make('style');
  css.textContent='#readingCard #rwIxl .ixl-sets[hidden],#readingCard .td-canvas-pane[hidden]{display:none!important}'+
    '#readingCard .ixl-cols.td-canvas-tabs{display:grid;grid-template-columns:minmax(5.4rem,8.3rem) minmax(0,1fr);gap:.55rem;align-items:start}'+
    '#readingCard .td-canvas-plan-links{display:flex;flex-wrap:wrap;gap:.65rem}'+
    '#readingCard .td-canvas-rail{grid-column:1;grid-row:1;display:grid;gap:.35rem;align-self:start;padding:.34rem;border:1px solid #bfd1e5;border-radius:.56rem;background:#eaf1fa;min-width:0}'+
    '#readingCard .td-canvas-tab{font:inherit;font-size:.85rem;font-weight:780;text-align:left;color:#304964;background:#f8fbff;border:1px solid #bacde3;border-radius:.4rem;padding:.48rem .55rem;min-height:2.4rem;width:100%;cursor:pointer}'+
    '#readingCard .td-canvas-tab[aria-selected=true]{background:#cce0fc;color:#163656;border-color:#7aa1cd;box-shadow:inset 3px 0 #477eae}'+
    '#readingCard .td-canvas-tab:nth-child(2)[aria-selected=true]{background:#efd9e9;color:#642f59;border-color:#bd85ab;box-shadow:inset 3px 0 #9d5a88}'+
    '#readingCard .td-canvas-tab:focus-visible,#readingCard .td-canvas-pane:focus-visible{outline:2px solid #386da3;outline-offset:2px}'+
    '#readingCard .td-canvas-pane{grid-column:2;grid-row:1;min-width:0;display:grid;gap:.55rem}'+
    '#readingCard .td-canvas-week{border:1px solid #b9cdeb;border-radius:.62rem;overflow:hidden;background:#fbfdff;color:#243550}'+
    '#readingCard #td-canvas-merged-pane-1 .td-canvas-week{border-color:#d9bdd5;background:#fffafe}'+
    '#readingCard .td-canvas-week>h4{margin:0;padding:.48rem .65rem;background:#e4edfa;color:#263d5e;font-size:.88rem;font-weight:800}'+
    '#readingCard .td-canvas-week.td-canvas-upcoming>h4{background:#e9e2f5;color:#45365e}'+
    '#readingCard .td-canvas-native{padding:.52rem .65rem;--ix-line:#cadbf2;min-width:0}'+
    '#readingCard #td-canvas-merged-pane-1 .td-canvas-native{--ix-line:#dcc5d9}'+
    '#readingCard .td-canvas-native>b{display:inline-block;margin-right:.42rem;font-size:.84rem}'+
    '@media(max-width:480px){#readingCard .ixl-cols.td-canvas-tabs{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto}#readingCard .td-canvas-rail{grid-column:1;grid-row:1;grid-template-columns:repeat(2,minmax(0,1fr))}#readingCard .td-canvas-pane{grid-column:1;grid-row:2}}';
  document.head.append(css);
  compact.addEventListener?.('change',()=>shell?.querySelector('.td-canvas-rail')?.setAttribute('aria-orientation',compact.matches?'horizontal':'vertical'));
  const queue=()=>{if(!pending)pending=setTimeout(()=>{pending=0;mount();},55);};
  new MutationObserver(queue).observe(card,{childList:true,subtree:true});
  mount();
}

function tdLinkIxlSkills(){
  const direct={"AML":"https://www.ixl.com/social-studies/grade-4/the-constitution","LRA":"https://www.ixl.com/social-studies/grade-4/the-bill-of-rights","XZT":"https://www.ixl.com/social-studies/grade-4/the-lewis-and-clark-expedition","EQR":"https://www.ixl.com/social-studies/grade-4/the-war-of-1812-causes","LYJ":"https://www.ixl.com/social-studies/grade-4/the-war-of-1812-events-and-effects","NUW":"https://www.ixl.com/social-studies/grade-5/the-constitution","GQX":"https://www.ixl.com/social-studies/grade-5/the-bill-of-rights","AGU":"https://www.ixl.com/social-studies/grade-5/federal-government","DES":"https://www.ixl.com/social-studies/grade-5/checks-and-balances","Y8B":"https://www.ixl.com/social-studies/grade-5/the-louisiana-purchase","G7Z":"https://www.ixl.com/social-studies/grade-5/the-lewis-and-clark-expedition","S2W":"https://www.ixl.com/social-studies/grade-5/the-war-of-1812-causes","YNP":"https://www.ixl.com/social-studies/grade-5/the-war-of-1812-events-and-effects","EBK":"https://www.ixl.com/ela/grade-4/identify-the-narrative-point-of-view","J9E":"https://www.ixl.com/ela/grade-4/to-be-use-the-correct-form","8J3":"https://www.ixl.com/math/grade-4/multiply-unit-fractions-by-whole-numbers-using-models","8ZV":"https://www.ixl.com/math/grade-4/understand-factors-and-factor-pairs","2S9":"https://www.ixl.com/math/grade-4/identify-factors","URL":"https://www.ixl.com/math/grade-4/find-all-the-factor-pairs-of-a-number"};
  const codePattern=/^[A-Z0-9]{3}$/;
  const areas='.ixl-list,.ixl-sug,.ixl-day,.va-ixl,.td-va-ixl4,.td-va-ixl5,.ixl-sets,.ex-ixl';
  const candidates=areas.split(',').flatMap(x=>[x+' code',x+' .ixl-code',x+' .skill-code']).join(',')
    +',#vwUnits dd code,#vwUnits dd .ixl-code,#kidView .ex-ixl .kv-code';
  const style=document.createElement('style');
  style.textContent='a.td-ixl-skill,a.td-ixl-skill:visited{display:inline-block;vertical-align:baseline;cursor:pointer;border-radius:999px;background:#15803d!important;color:#fff!important;padding:.015rem .26rem;font:750 .70rem/1.17 system-ui,sans-serif;letter-spacing:.025em;text-decoration:none!important;white-space:nowrap}a.td-ixl-skill:focus-visible{outline:2px solid #14532d;outline-offset:2px}a.td-ixl-skill:hover{background:#166534!important}'+
    'a.td-ixl-skill>code,a.td-ixl-skill>.ixl-code,a.td-ixl-skill>.skill-code{background:transparent!important;color:inherit!important;padding:0!important;font:inherit!important;text-decoration:none!important}';
  document.head.append(style);
  function denoted(badge){
    if(badge.closest(areas))return true;
    const def=badge.closest('#vwUnits dd');
    return !!def&&/^IXL skills\b/i.test(def.previousElementSibling?.textContent.trim()||'');
  }
  function link(badge){
    const code=badge.textContent.trim();
    if(!badge.isConnected||!codePattern.test(code)||!/^[A-Z0-9]*[A-Z]/.test(code)||!denoted(badge)||
      badge.closest('a,button,[contenteditable=true]')||badge.querySelector('a,button'))return;
    const a=document.createElement('a');
    a.className='td-ixl-skill';
    if(badge.matches('.kv-code'))a.classList.add('td-board-ixl-code');
    // IXL's public code search resolves unique results directly; otherwise it displays the exact ID match.
    a.href=direct[code]||('https://www.ixl.com/search?q='+encodeURIComponent(code));
    a.target='_blank';a.rel='noopener noreferrer';
    const first=badge.previousSibling;
    const topic=(badge.closest('.ex-ixlc')?.getAttribute('title')||first?.textContent?.trim().replace(/^·\s*/,'')||'').slice(0,100);
    const label='Open '+(topic&&topic.length>3?topic+' · ':'')+'IXL skill '+code;
    a.title=label;
    a.setAttribute('aria-label',label+' (opens in a new tab)');
    badge.replaceWith(a);a.append(badge);
  }
  function scan(node){
    if(!node||node.nodeType!==1||!node.isConnected||node.closest('script,style,textarea,a'))return;
    if(node.matches(candidates))link(node);
    for(const badge of node.querySelectorAll(candidates))link(badge);
  }
  if(!document.body)return;
  scan(document.body);
  new MutationObserver(records=>{
    const roots=new Set();
    for(const mutation of records)for(const node of mutation.addedNodes){
      if(node.nodeType===1&&!node.matches('a,script,style'))roots.add(node);
    }
    for(const node of roots)scan(node);
  }).observe(document.body,{childList:true,subtree:true});
}

/* Teacher Desk My Tasks: retained, reversible 48-hour archive. */
function tdCreateTaskArchive(now=()=>Date.now()){
  const WAIT=48*60*60*1000,FIELD='tdCompletedAt';
  const valid=t=>typeof t==='number'&&Number.isFinite(t)&&t>=0;
  const rows=x=>Array.isArray(x)?x.filter(t=>t&&typeof t==='object'): [];
  function reconcile(tasks){
    let changed=false;
    for(const t of rows(tasks)){
      if(t.done&&!valid(t[FIELD])){t[FIELD]=now();changed=true;}
      if(!t.done&&Object.prototype.hasOwnProperty.call(t,FIELD)){delete t[FIELD];changed=true;}
    }
    return changed;
  }
  function setChecked(t,checked){
    if(!t||typeof t!=='object')return false;
    const before=Boolean(t.done),next=Boolean(checked),stamp=t[FIELD];
    t.done=next;
    if(next&&(!before||!valid(stamp)))t[FIELD]=now();
    else if(!next)delete t[FIELD];
    return before!==next||t[FIELD]!==stamp;
  }
  const isArchived=(t,at=now())=>Boolean(t?.done)&&valid(t[FIELD])&&at-t[FIELD]>=WAIT;
  const active=tasks=>{const at=now();return rows(tasks).filter(t=>!isArchived(t,at));};
  const archived=tasks=>{const at=now();return rows(tasks).filter(t=>isArchived(t,at)).sort((a,b)=>b[FIELD]-a[FIELD]);};
  function nextDelay(tasks){
    const at=now(),times=rows(tasks).filter(t=>t.done&&valid(t[FIELD])&&!isArchived(t,at)).map(t=>t[FIELD]+WAIT-at);
    return times.length?Math.max(1,Math.min(...times)):null;
  }
  // The native three-way merge prefers a locally edited row. A migration-only
  // timestamp must not override an actual remote edit or remote uncheck.
  function chooseMerged(base,local,remote){
    const strip=t=>JSON.stringify(Object.fromEntries(Object.entries(t||{}).filter(([key])=>key!==FIELD)));
    const lc=strip(local)!==strip(base),rc=strip(remote)!==strip(base);
    if(lc)return local;
    if(!local.done||!remote.done)return remote;
    if(rc)return valid(remote[FIELD])||!valid(local[FIELD])?remote:{...remote,[FIELD]:local[FIELD]};
    if(valid(remote[FIELD])&&valid(local[FIELD]))return {...local,[FIELD]:Math.max(remote[FIELD],local[FIELD])};
    return valid(remote[FIELD])?remote:local;
  }
  return {FIELD,WAIT,reconcile,setChecked,isArchived,active,archived,nextDelay,chooseMerged};
}
function tdCreateTaskArchiveUI(engine,getRows,save,paint){
  let details=null,summary=null,body=null,summaryKey='',deadline=0;
  const archiveSignature=()=>JSON.stringify(engine.archived(getRows()).map(t=>[String(t.id),String(t.text??''),t[engine.FIELD]]));
  function schedule(){
    clearTimeout(deadline);
    const ms=engine.nextDelay(getRows());
    if(ms!==null)deadline=setTimeout(tick,Math.min(ms+15,2147483647));
  }
  function tick(){
    if(document.hidden)return;
    if(!document.getElementById('todoCard'))return;
    if(archiveSignature()!==summaryKey)paint();
    else schedule();
  }
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
  function mount(){
    const taskList=document.getElementById('todo'),card=document.getElementById('todoCard');
    if(!taskList||!card||!card.contains(taskList))return false;
    if(details?.isConnected)return true;
    summaryKey='';
    details=el('details');details.id='td-tasks-archive';
    summary=el('summary','Task archive (0)');
    const hint=el('p','Checked-off tasks stay in My Tasks for 48 hours, then move here. Reopen a task to put it back on your list.');
    hint.className='td-tasks-archive-hint';body=el('div');body.className='td-tasks-archive-list';
    details.append(summary,hint,body);
    const form=card.querySelector('form[data-list="todo"]');
    if(form?.parentElement===card)form.after(details);else taskList.after(details);
    return true;
  }
  function update(){
    if(!mount())return;
    const list=engine.archived(getRows()),sig=archiveSignature();
    summary.textContent='Task archive ('+list.length+')';
    if(sig!==summaryKey){
      body.replaceChildren();
      if(!list.length)body.append(el('p','No archived tasks yet.'));
      for(const t of list){
        const row=el('div');row.className='td-tasks-archive-item';
        const copy=el('div'),label=el('div',String(t.text??'')),meta=el('small','Completed '+new Date(t[engine.FIELD]).toLocaleString());
        label.dataset.tdArchivedTaskLabel='';copy.append(label,meta);
        const reopen=el('button','Reopen');reopen.type='button';reopen.setAttribute('aria-label','Reopen '+String(t.text??'task'));
        reopen.onclick=()=>{
          const current=getRows().find(x=>String(x.id)===String(t.id));
          if(!current||!engine.isArchived(current)){paint();return;}
          engine.setChecked(current,false);save();paint();
          const input=[...document.querySelectorAll('#todo input[data-check]')].find(x=>x.dataset.check===String(t.id));
          input?.focus();
        };
        row.append(copy,reopen);body.append(row);
      }
      summaryKey=sig;
    }
    schedule();
  }
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('focus',tick);
  window.addEventListener('td-synced',()=>{if(document.getElementById('todoCard'))setTimeout(tick,0);});
  return {update};
}
function tdPatchNativeTaskArchive(html){
  const known=[
    'function render() {',
    "document.getElementById('todo').innerHTML = data.todo.map(t =>",
    "|| '<li class=\"muted\">Nothing yet. Nice!</li>';",
    'if (e.target.dataset.check) { const t = data.todo.find(x => x.id == e.target.dataset.check); t.done = e.target.checked; save(); render(); }',
    'const tasks=data.todo||[],done=tasks.filter(x=>x.done).length',
    'id="todoCard"'
  ];
  // An incompatible native build remains untouched; do not install half a feature.
  if(known.some(s=>html.split(s).length!==2))return html;
  const helper=tdCreateTaskArchive.toString()+'\n'+tdCreateTaskArchiveUI.toString()+'\n'+
    "const tdTaskArchive=tdCreateTaskArchive();\nconst tdTaskArchiveUI=tdCreateTaskArchiveUI(tdTaskArchive,()=>data.todo||[],()=>save(),()=>render());\n";
  html=html.replace(known[0],()=>helper+known[0]+'\n  if(tdTaskArchive.reconcile(data.todo))save();');
  html=html.replace(known[1],"document.getElementById('todo').innerHTML = tdTaskArchive.active(data.todo).map(t =>");
  html=html.replace(known[2],()=>known[2]+'\n  tdTaskArchiveUI.update();');
  html=html.replace(known[3],"if (e.target.dataset.check) { const t = data.todo.find(x => x.id == e.target.dataset.check); if(t){tdTaskArchive.setChecked(t,e.target.checked);save();render();} }");
  html=html.replace(known[4],"const tasks=tdTaskArchive.active(data.todo),done=tasks.filter(x=>x.done).length");
  const mergeMark='if (l && b && JSON.stringify(l) !== JSON.stringify(b)) out.push(l);';
  if(html.includes(mergeMark))html=html.replace(mergeMark,'if (l && b && JSON.stringify(l) !== JSON.stringify(b)) out.push(tdTaskArchive.chooseMerged(b,l,r));');
  const css='\n<style id="td-tasks-archive-css">\n'+
    '#todoCard #td-tasks-archive{margin:.65rem 0 0;padding:.45rem .55rem;border-top:1px solid var(--line,#94a3b8);font-size:.9em;min-width:0}'+
    '#todoCard #td-tasks-archive>summary{font-weight:750;cursor:pointer;padding:.35rem 0;min-height:30px;overflow-wrap:anywhere}'+
    '#todoCard .td-tasks-archive-hint{font-size:.86em;line-height:1.45;margin:.3rem 0 .55rem;opacity:.85}'+
    '#todoCard .td-tasks-archive-list{display:grid;gap:.45rem;max-block-size:min(45vh,24rem);overflow-y:auto;min-width:0;overscroll-behavior:contain;padding-right:.1rem}'+
    '#todoCard .td-tasks-archive-item{display:flex;align-items:center;justify-content:space-between;gap:.55rem;padding:.45rem .2rem;border-bottom:1px solid var(--line,#cbd5e1);min-width:0}'+
    '#todoCard .td-tasks-archive-item>div{min-width:0;overflow-wrap:anywhere;line-height:1.35}'+
    '#todoCard .td-tasks-archive-item small{display:block;opacity:.75;margin-top:.2rem;font-size:.76em}'+
    '#todoCard .td-tasks-archive-item button{flex:0 0 auto;min-height:38px;white-space:nowrap}'+
    '@media(max-width:400px){#todoCard .td-tasks-archive-item{align-items:flex-start;flex-wrap:wrap}#todoCard .td-tasks-archive-item>div{flex:1 1 100%}}'+
    '</style>\n';
  if(/<\/head>/i.test(html))html=html.replace(/<\/head>/i,()=>css+'</head>');
  return html;
}

function patchPage(html){
  const lite=typeof location!=='undefined'&&new URLSearchParams(location.search).get('board')==='lite';
  if(!lite)html=tdPatchNativeTaskArchive(html);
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
    // Vocabulary approvals use the existing encrypted teacher-device sync.
    s=s.replace(/(\bfunction\s+)?\bshared\(k\)/g,(match,decl)=>decl?match:"(k === 'tdVocabVisuals' || shared(k))");
    s=replace(s,"SYNC.lastErr = (e && (e.name + ': ' + e.message))", "if (e && e.message === 'sync 412') { setTimeout(sync, 750); }\n      SYNC.lastErr = (e && (e.name + ': ' + e.message))");
    return s;
  });
  html=patchScript(html,'manuals.js',s=>{
    s='const tdManualRecovery = ('+pageHelper.toString()+')();\n'+installManualLedger.toString()+'\n'+s;
    s=replace(s,"if (!x || !confirm('Remove this Teacher Manual?')) return;", "if (!x || !confirm('Archive this plan? You can restore it from Unit Plans → Version recovery.')) return;");
    s=replace(s,"data.manuals[subj] = tmList(subj).filter(m => m.id !== id);\n    if (x.file) { inboxDel('tm-' + id); if (window.cloudFile) window.cloudFile.del('tm-' + id).catch(() => {}); }", "tdManualRecovery.change(data, subj + ':' + id, true); // Retain the local and encrypted cloud file for recovery.");
    s=s.replace("title: f.title.value.trim(), url, at: Date.now()", "title: f.title.value.trim(), url, at: Date.now(), ...(f.hasAttribute('data-td-guide') ? {tdEnhancementGuide:true} : {})");
    s=s.replace("file: 1, at: Date.now() };", "file: 1, at: Date.now(), ...(f.hasAttribute('data-td-guide') ? {tdEnhancementGuide:true} : {}) };");
    s=s.replace("x.unit === unit && !TM_NOT_PLAN.test", "x.unit === unit && !x.tdEnhancementGuide && !TM_NOT_PLAN.test");
    const start=s.indexOf('function tmHTML(subj, label) {'), close=s.indexOf('\n}',start);
    if(start>=0&&close>start)s=s.slice(0,start)+s.slice(start,close+2).replace('function tmHTML(subj, label)','function tdNativeManualHTML(subj, label)')+'\n'+tdTeacherManualCompact.toString().replace('function tdTeacherManualCompact(subj,label)','function tmHTML(subj, label)')+s.slice(close+2);
    s='const tdManualNav=('+tdTeacherManualNav.toString()+')();\n'+s;

    return s;
  });
  html=patchScript(html,'unitplans.js',s=>{
    s=replace(s,"const today = ymd(new Date()), subj = upPick.subj;", "tdManualRecovery.draft(data);\n  const today = ymd(new Date()), subj = upPick.subj;");
    s=replace(s,'<div class="up-cols">${cols}</div>`;', '<div class="up-cols">${cols}</div>${tdManualRecovery.recoveryHTML()}`;');
    s=replace(s,'title="Remove this"','title="Archive (recoverable)"');
    return s;
  });
  // Keep these presentation edits optional so a future Teacher Desk build can change its internals.
  const optional=(name,fn)=>{
    const sig='<script>/* '+name+' */\n';
    if(html.includes(sig))try{html=patchScript(html,name,fn);}catch(_){}
  };
  optional('teamshare.js',s=>{
    const old="const tvKeepUntil = c => Math.max(c.at + 7 * TV_DAY_MS, new Date(c.day + 'T23:59:59').getTime());";
    if(!s.includes(old))return s;
    const rule=`const tvNoticeClock = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
function tvNoticeDay(at=new Date()) {
  const f=Object.fromEntries(tvNoticeClock.formatToParts(at).map(p=>[p.type,p.value]));return f.year+'-'+f.month+'-'+f.day;
}
const tvNoticeCurrent = (c,today) => typeof c?.day==='string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(c.day) && c.day>=today;
function tvExpireChangeRows() {
  if(document.visibilityState!=='visible')return;
  const list=document.querySelector('#tvBox:not([hidden]) .tv-ch');if(!list)return;
  const today=tvNoticeDay();
  for(const row of list.querySelectorAll('[data-td-change-day]'))if(row.dataset.tdChangeDay<today)row.remove();
  if(!list.children.length){
    const empty=document.createElement('p');empty.className='muted tv-small';empty.textContent='No changes for today or the days ahead.';list.replaceWith(empty);
  }
}
document.addEventListener('visibilitychange',tvExpireChangeRows);
setInterval(tvExpireChangeRows,45000);
`;
    return s.replace(old,rule)
      .replace("function tvLive() { return ((data.teamLog || {}).changes || []).filter(c => Date.now() < tvKeepUntil(c) && !tvOldSpecials(c)); }",
               "function tvLive() { const today=tvNoticeDay();return ((data.teamLog || {}).changes || []).filter(c => tvNoticeCurrent(c,today) && !tvOldSpecials(c)); }")
      .replace("const today = ymd(new Date()), sig = {}, now = Date.now();","const today = tvNoticeDay(), sig = {}, now = Date.now();")
      .replace("let changes = log.changes.filter(c => now < tvKeepUntil(c)),","let changes = log.changes.filter(c => tvNoticeCurrent(c,today)),")
      .replace("(they see this at the top; each stays a week, or until its day is over)","(past notices clear automatically; your calendar stays unchanged)")
      .replace('live.slice().reverse().map(c => `<li><b>${esc(fmtDay(c.day))}', 'live.slice().reverse().map(c => `<li data-td-change-day="${esc(c.day)}"><b>${esc(fmtDay(c.day))}');
  });
  // Each resource form inherits the single browser-only unit picker in its Teacher Manual.
  for(const name of ['anchors.js','unitvideos.js','supmats.js','slides.js','vocab.js'])optional(name,s=>
    s.replaceAll('<div class="ac-unit"><b>${esc(acUnitName(subj, u))}</b>','<div class="ac-unit" data-td-resource-unit="${esc(u)}"><b>${esc(acUnitName(subj, u))}</b>').replaceAll('Pick the unit, then','Use the Teacher Manual unit picker, then'));
  optional('previews.js',s=>{
    s=s.replace("    const ico = (btn.textContent.trim().match(/^\\S+/) || ['📄'])[0];","    const ico = it.pre==='ss-' ? 'Open slideshow' : (btn.textContent.trim().match(/^\\S+/) || ['📄'])[0];");
    s=s.replace("    const k = chip.dataset.pvKey;\n    if (pvUrls", "    if(chip.closest('[hidden]'))return;\n    const k = chip.dataset.pvKey;\n    if (pvUrls");
    s=s.replace('const chip = pvQ.shift(); if (!chip.isConnected) continue;', "const chip = pvQ.shift(); if (!chip.isConnected||chip.closest('[hidden]')) continue;");
    s=s.replace("function pvQueueIn(det) {", "function pvQueueIn(det) {\n  if(det.matches('.ss-sec'))return;");
    s=s.replace("  if (!f && !isVid && x.up !== undefined && window.cloudFile)", "  if (!f && pre==='ss-' && typeof tdMediaFiles!=='undefined') f=await tdMediaFiles.blobFor({id:k});\n  if (!f && pre!=='ss-' && !isVid && x.up !== undefined && window.cloudFile)");

    s=s.replace("  const pic = isImg ? await pvShrink", "  let pic = isImg ? await pvShrink");
    s=s.replace("await pvZipPic(f) :", "await pvZipPic(f).catch(()=>null) :");
    s=s.replace("  if (!pic) return null;\n  await inboxPut('pv-' + k, pic)", "  if (!pic && pre==='ss-' && /\\.(pptx|ppsx|potx)$/i.test(n) && typeof tdFirstSlide!=='undefined' && !tdLiteBoard) pic=await tdFirstSlide.render(f).catch(()=>null);\n  if (!pic) return null;\n  await inboxPut('pv-' + k, pic)");
    return s;
  });
  optional('kidview.js',s=>{
    const start="function petNewEgg(p) {";
    const stage="  let sec = petSec(p);\n  if (sec >= goal && !p.grown)";
    const oldStop="function petStop(p) { p.sec = petSec(p); p.runFrom = 0; }";
    const award="function starWhySet(p, i, r) { p.why = p.why || []; p.why[i] = { r, at: Date.now() }; }";
    const fit="function starWhyFit(p) { p.why = (p.why || []).slice(0, p.stars); }";
    if(![start,stage,oldStop,award,fit].every(x=>s.includes(x)))return s;
    function tdNativeHatchTime(p,goal){
      const at=Number(p.runFrom),previous=Number(p.sec)||0,hatchAtSec=goal/4;
      if(p.tdHatchedAt||!Number.isFinite(at)||at<=0||hatchAtSec<=0||previous>=hatchAtSec||petSec(p)<hatchAtSec)return false;
      const crossed=at+Math.round((hatchAtSec-previous)*1000);
      if(crossed>Date.now()||crossed<at)return false;
      p.tdHatchedAt=crossed;return true;
    }
    function tdNativeStarArchive(p){
      if(!p)return false;
      let changed=false;
      if(!Array.isArray(p.tdStarAwards)){p.tdStarAwards=[];changed=true;}
      if(!Number.isFinite(p.tdStarCoverageAt)){p.tdStarCoverageAt=Date.now();changed=true;}
      const know=new Set(p.tdStarAwards.filter(e=>e&&Number.isFinite(e.at)).map(e=>e.at));
      const add=(at,i)=>{
        if(!Number.isFinite(at)||at<=0||at>Date.now()+1000||!Number.isInteger(i)||i<0||i>9||know.has(at))return;
        know.add(at);p.tdStarAwards.push({at,slot:i});changed=true;
      };
      if(Array.isArray(p.why))p.why.slice(0,Number(p.stars)||0).forEach((x,i)=>add(x?.at,i));
      if(typeof data==='object'&&Array.isArray(data.todo))for(const x of data.todo)add(x?.starAt,x?.star);
      return changed;
    }
    function tdNativeStarEarn(p,slot,at){
      if(!Array.isArray(p.tdStarAwards))p.tdStarAwards=[];
      if(!Number.isFinite(p.tdStarCoverageAt))p.tdStarCoverageAt=at;
      if(!p.tdStarAwards.some(e=>e.at===at&&e.slot===slot))p.tdStarAwards.push({at,slot});
    }
    function tdNativeStarUndo(p,entry,slot){
      if(!Number.isFinite(entry?.at))return;
      if(!Array.isArray(p.tdStarAwards))p.tdStarAwards=[];
      const rows=p.tdStarAwards.filter(e=>e.at===entry.at);
      const event=rows.find(e=>e.slot===slot)||rows[0];
      if(event)event.removed=true;else p.tdStarAwards.push({at:entry.at,slot,removed:true});
    }
    const functions=[tdNativeHatchTime,tdNativeStarArchive,tdNativeStarEarn,tdNativeStarUndo].map(x=>x.toString()).join('\n');
    return functions+'\n'+s.replace(start,start+'\n  tdNativeStarArchive(p);\n  delete p.tdHatchedAt;')
      .replace(stage,"  let sec = petSec(p);\n  if (tdNativeHatchTime(p,goal)) save();\n  if (sec >= goal && !p.grown)")
      .replace(oldStop,"function petStop(p) { tdNativeHatchTime(p,p.goal*60); p.sec = petSec(p); p.runFrom = 0; }")
      .replace(award,"function starWhySet(p, i, r) { p.why = p.why || []; const at=Date.now(); p.why[i] = { r, at }; tdNativeStarEarn(p,i,at); }")
      .replace(fit,"function starWhyFit(p) { const why=p.why||[];for(let i=p.stars;i<why.length;i++)tdNativeStarUndo(p,why[i],i);p.why=why.slice(0,p.stars); }")
      .replace("p.why.splice(i, 1); starTodoDrop(i);","tdNativeStarUndo(p,p.why[i],i); p.why.splice(i, 1); starTodoDrop(i);");
  });
  optional('habitats.js',s=>s.replace("name: p.name || '', at: Date.now() });","name: p.name || '', at: Date.now(), ...(Number.isFinite(p.tdHatchedAt) ? {hatchedAt:p.tdHatchedAt} : {}) });"));
  optional('habitats.js',s=>s
    .replace("  const layer = box.querySelector('.kv-hab-layer');","  window.tdArrangeHabitats?.(box);\n  const layer = box.querySelector('.kv-hab-layer');")
    .replace("  const x = room.offsetLeft + room.offsetWidth * (0.15 + Math.random() * 0.7), y = room.offsetTop + room.offsetHeight * (0.74 + Math.random() * 0.14);",
             "  const w=room.offsetWidth,h=room.offsetHeight;if(!w||!h){e.dataset.room=r;return;}\n  const pad=Math.min(w*.36,Math.max(w*.16,e.offsetWidth*.55+3));\n  const x=room.offsetLeft+pad+Math.random()*(w-2*pad), y=room.offsetTop+h*(.73+Math.random()*.14);")
    .replace("    if (e.dataset.hurt || e.classList.contains('dragging')) return;",
             "    if (e.dataset.hurt || e.classList.contains('dragging') || e.classList.contains('td-hab-social') || !e.getClientRects().length) return;")
    .replace("    if (r !== home) { habPlace(e, home); return; }",
             "    const mosaic=e.closest('.td-hab-mosaic');\n    if(mosaic){if(Number.isFinite(r)&&r>=0)habPlace(e,window.tdPickHabitatVisit?.(e,mosaic,r,home)??r);return;}\n    if (r !== home) { habPlace(e, home); return; }")
    .replace("  d.c.style.left = (e.clientX - b.left) + 'px'; d.c.style.top = (e.clientY - b.top) + 'px';",
             "  const sx=b.width&&d.wrap.offsetWidth?d.wrap.offsetWidth/b.width:1,sy=b.height&&d.wrap.offsetHeight?d.wrap.offsetHeight/b.height:1;\n  d.c.style.left = ((e.clientX - b.left)*sx) + 'px'; d.c.style.top = ((e.clientY - b.top)*sy) + 'px';"));
  if(lite){
    for(const script of ['husky.js','roampets.js','buddy.js'])optional(script,()=>';');
    optional('ambience.js',s=>s
      .replace('function ambDraw() {','function ambDraw() { document.documentElement.dataset.fxoff="1"; return;')
      .replace('function kvYtHTML(id) {', 'function kvYtHTML(id) { return "";')
      .replace('function kvYtSync(id, what, atSec) {','function kvYtSync(id, what, atSec) { return;'));
  }
  optional('autoupdate.js',s=>s
    .replace(/  const tryReload = \(\) => \{[\s\S]*?\n  \};/, '  const tryReload = () => { if (waiting) tdDisplay.updateAvailable(); };')
    .replace('    if (v !== first && !waiting) { waiting = true; tryReload(); }','    if (v !== first) { waiting = true; tryReload(); }')
    .replace("const r = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });\n      return r.headers.get('etag') || r.headers.get('last-modified') || null;", "const req = p => fetch(p, { method: 'HEAD', cache: 'no-store' }).then(r => r.ok ? (r.headers.get('etag') || r.headers.get('last-modified')) : null).catch(() => null);\n      const [page,patch]=await Promise.all([req(location.pathname),req(new URL('td-recovery-patch.js',location.href))]);\n      return page&&patch?page+'|'+patch:null;")
    .replace('  check();\n  setInterval(check,', '  setTimeout(check, 0);\n  setInterval(check,'));
  optional('sync.js',s=>s.replace('} catch (e) { location.reload(); }','} catch (e) { console.warn("Teacher Desk could not redraw after sync; the current tab was kept open."); }'));
  optional('kidview.js',s=>s
    .replace("const box = document.querySelector('.kv-dock-pop.win .kv-dock-box'); if (!box) return;",
             "const box = document.querySelector('.kv-dock-pop.win .kv-dock-box'); if (!box || box.closest('#kvDockPop[data-mode=timer]')) return;")
    .replace("function renderKidView() {","function renderKidView() {\n  tdDisplay.stampClass();")
    .replace("const now = new Date(), k = ymd(now), info = CAL[k], school = info && info.kind !== 'closed';",
      "const now = tdClassroom.read(), k = now.k, info = CAL[k], school = info && info.kind !== 'closed';")
    .replace("const hr = now.getHours(), hello", "const hr = now.hr, hello")
    .replace("const date = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });","const date = now.date;")
    .replace("const nowMin = hr * 60 + now.getMinutes();","const nowMin = now.live ? now.min : -1;")
    .replace("const sb = SKILL_BUILDER[now.getDay()];","const sb = SKILL_BUILDER[now.dow];")
    .replace("const t = ymd(now), pd =","const t = k, pd =")
    .replace('<p class="kv-date">${date}', '<p class="kv-date">${date}<time class="td-school-clock" data-td-class-clock title="Newport News local time"></time>')
    .replace("const x = Math.max(0, Math.min(window.innerWidth - 120, e.clientX - drag.dx)), y = Math.max(0, Math.min(window.innerHeight - 60, e.clientY - drag.dy));",
      "const r = drag.box.getBoundingClientRect(); const {x,y}=tdDisplay.bounds(e.clientX-drag.dx,e.clientY-drag.dy,r.width,r.height);")
    .replace("if (r && !r.hidden && !kvDock && !(typeof kvSpinning", "if (r && !r.hidden && !document.documentElement.classList.contains('mm-on') && !kvDock && !(typeof kvSpinning")
    .replace(")) renderKidView(); }, 60000);", ")) tdDisplay.heartbeat(renderKidView); }, 15000);"));
  // 12-17 her ask: "include the expected Lexia Units completed by the end of the day like a modern scoreboard style".
  // Same goals as lexia.js lexiaGoalHTML: 8-unit group 2/day, 16-unit group 4/day, Mon-Thu; Friday = catch-up day.
  const lexBoard=(function tdLexBoard(){
    const c=typeof tdClassroom!=='undefined'&&tdClassroom.read?tdClassroom.read():null, d=new Date();
    const k=c?c.k:ymd(d), wd=c?c.dow:d.getDay(), info=typeof CAL!=='undefined'?CAL[k]:null;
    if(wd<1||wd>5||(info&&info.kind==='closed'))return '';
    const day=['Mon','Tue','Wed','Thu','Fri'][wd-1], fri=wd===5;
    const team=(total,per)=>{const by=fri?total:Math.min(total,wd*per);
      const pips=[1,2,3,4].map(i=>`<i class="${i<=Math.min(wd,4)?'on':''}${i===wd?' now':''}"></i>`).join('');
      return `<div class="td-lex-team"><span class="td-lex-tname">${total}-Unit Goal</span><span class="td-lex-digits"><b>${by}</b><small>/${total}</small></span><span class="td-lex-pips" aria-hidden="true">${pips}</span></div>`;};
    return `<div class="td-lex-score" role="status" aria-label="Lexia units expected by the end of today"><div class="td-lex-sh"><span class="td-lex-live">${fri?'CATCH-UP DAY':'BY END OF TODAY'}</span><span class="td-lex-day">${day}</span></div><div class="td-lex-teams">${team(8,2)}<span class="td-lex-vs">🎧</span>${team(16,4)}</div></div>`;
  }).toString();
  optional('lexia.js',s=>{
    const marker="let lexDone = '';";
    const a=s.indexOf(marker);return a<0?s:s.slice(0,a)+lexBoard+'\n'+marker+'\n'+"function lexTick(){\n  if(typeof kvTimers==='undefined'||typeof CAL==='undefined')return;\n  const now=tdClassroom.read(), info=CAL[now.k], within=now.min>=LEX_START&&now.min<LEX_START+LEX_MIN;\n  let t=kvTimers.lexia;\n  if(now.live&&info&&info.kind!=='closed'&&now.dow>=1&&now.dow<=5&&within&&lexDone!==now.k){\n    lexDone=now.k;\n    const second=new Date(now.iso);\n    const left=Math.max(0,(LEX_START+LEX_MIN-now.min)*60-second.getUTCSeconds()-second.getUTCMilliseconds()/1000);\n    t=kvTimers.lexia={total:LEX_MIN*60,left,end:Date.now()+left*1000};\n  }\n  if(t&&t.end&&Date.now()>=t.end){\n    t.end=0;t.left=0;if(typeof kvBeep==='function')kvBeep();\n  }\n  if(t)lexRedraw();\n}\nfunction lexRedraw(){\n  const t=kvTimers.lexia;if(!t)return;\n  const remaining=kvLeft(t),n=kvFmt(t),label=kvGoLabel(t),progress=(100*(1-remaining/t.total)).toFixed(1)+'%';\n  for(const box of document.querySelectorAll('[data-kv-timer=\"lexia\"]')){\n    const number=box.querySelector('.kv-timer-n'), go=box.querySelector('[data-kv-t=\"go\"]'), wave=box.querySelector('.kv-wave'), fill=wave?.firstElementChild;\n    if(number&&number.textContent!==n)number.textContent=n;\n    if(go&&go.textContent!==label)go.textContent=label;\n    if(fill&&fill.style.width!==progress)fill.style.width=progress;\n    wave?.classList.toggle('run',!!t.end);\n    box.classList.toggle('done',!t.end&&!t.left);\n  }\n}\nsetInterval(lexTick,500);\ndocument.addEventListener('visibilitychange',()=>{if(!document.hidden)lexTick();});\nif(document.readyState==='complete')setTimeout(lexTick,0);else addEventListener('load',lexTick,{once:true});\n";
  });
  optional('kidpages.js',s=>s.replace(
    /(<section class="kv-card kv-c-orange kv-wide"><h2>🚦 (Reading|Math|Content) Transition: Check the Lights<\/h2>[\s\S]*?<\/section>)/g,
    (card,_whole,name)=>{
      const subject=name==='Content'?'VA Studies':name;
      const content=card.replace(/\$\{kvTimerHTML\('(donow|mdonow|vdonow)', 3, '⏳ Countdown'\)\}/,'');
      // Preserve the former card if an upstream template changes; do not hide an unmatched countdown.
      if(content===card)return card;
      return '<template data-td-transition="'+subject+'">'+content+'</template>'+
        '<button type="button" class="td-transition-launch" aria-haspopup="dialog" aria-controls="kvDockPop" data-td-transition-open>🚦 '+subject+' Transition &amp; Timer ↗</button>';
    }));
  optional('kidpages.js',s=>s
    .replace('<div class="kv-timer-l">${label}</div>','<div class="kv-timer-l">${id==="lexia" ? "❄ Lexia Timer<span class=td-lex-schedule>School days · 11:00 a.m. ET</span>" : label}</div>${id==="lexia" && typeof tdLexBoard==="function" ? tdLexBoard() : ""}')
    .replace("document.querySelectorAll('[data-kv-timer]').forEach(box => {","document.querySelectorAll('[data-kv-timer]').forEach(box => { if(box.dataset.kvTimer==='lexia'&&typeof lexRedraw==='function')return;")
    .replace("  // only timers that HAVE the flip-clock video", "  if(box.dataset.kvTimer==='lexia'&&typeof lexRedraw==='function')lexRedraw();\n  // only timers that HAVE the flip-clock video"));
  optional('workcheck.js',s=>{
    const a=s.indexOf('function wcCharts(subj) {'), b=s.indexOf('function wcSubjects(',a);
    if(a<0||b<a)return s;
    const button=(function wcCharts(subj){
      if(typeof acList!=='function'||!ANCHOR_SUBJ[subj])return '';
      const unit=acUnitNow(subj,ymd(new Date())), ids=acList().filter(x=>x.subj===subj&&x.unit===unit).map(x=>x.id);
      return `<div class="ex-charts"><button type="button" class="td-ac-launch" data-td-ac-list="${esc(JSON.stringify(ids))}" aria-haspopup="dialog">Anchor Charts</button></div>`;
    }).toString();
    return (s.slice(0,a)+button+'\n'+s.slice(b)).replace('${wcCharts(s.tab)}</section>', '${s.tab==="reading" && typeof kvTimerHTML==="function" ? kvTimerHTML("lexia",20,"Lexia Timer","",true) : ""}${wcCharts(s.tab)}</section>');
  });
  optional('meeting.js',s=>((html,s) => {
    const match=html.match(/<section class="kv-card kv-c-lemon kv-span2"><h2>[^<]*Morning Work<\/h2>[\s\S]*?<\/section>/);
    const routine=match?match[0].replace('kv-card kv-c-lemon kv-span2','td-mm-morning').replace('<div class="kv-special">Day ${dayNo}</div>','<div class="kv-special" data-td-morning-day hidden></div>'):'';
    function tdMeetingJar(count){
      const n=Math.floor(Math.max(0,Math.min(10,Number(count)||0)));
      const svg=typeof jarSVG==='function'?jarSVG(n,-1)
        .replace(/kvGlass|kvStarG/g,x=>'tdMeeting'+x)
        .replace(/ data-si="(\d+)"/g,' data-td-jar-star="$1"'):'';
      return '<button class="td-mm-jar-open" type="button" data-kv-dock="jar" data-td-jar-count="'+n+'" aria-label="Open Star Jar: '+n+' out of 10 stars">'+svg+'<b>'+n+'/10</b></button>';
    }
    if(routine){
      s=s.replace('<section class="mm-board"><h2>','<section class="mm-board${tdClassroom.beforeMorningWork(tdClassroom.read()) ? \' td-mm-before\' : \'\'}"><h2>')
         .replace('<div class="mm-chalk"><i></i><i></i><i></i></div></section>','<div class="mm-chalk"><i></i><i></i><i></i></div>'+routine+'</section>')
         .replace("const q = box.querySelector('.mm-quote');","const mw=box.querySelector('.td-mm-before .td-mm-morning'); if(mw)tdFitMorning(mw);\n  const q = box.querySelector('.mm-quote');");
    }
    s=s.replace(/const html = `<div class="mm">(?=[^\n]*class="mm-grid")/,'const html = `<div class="mm td-mm-meeting">')
       .replace(/\$\{mmTile\('mm-lemon',[^\n]*'Morning Work',[^\n]*\)\}/,()=>"${mmTile('mm-lemon td-mm-jar', '⭐', 'Star Jar', tdMeetingJar(stars))}")
       .replace("$"+"{lunch ? mmTile('mm-orange',", "$"+"{lunch ? tdMeetingLunch(k) || mmTile('mm-orange',")
       .replace("    box.innerHTML = html; box._html = html;\n    if (typeof kidWeather", "    box.classList.add('td-mm-fit'); box.innerHTML = html; box._html = html;\n    if (typeof kidWeather")
       .replace("  if (!school) {\n    mmScale();","  if (!school) {\n    box.classList.remove('td-mm-fit'); mmScale();")
       .replace('const top = ', 'let top = ')
       .replace('  if (!school) {',()=> '  if(kvTab==="meeting") top=top.replace(/<button\\b[^>]*\\bdata-kv-dock="(?:jar|timer)"[^>]*>[\\s\\S]*?<\\/button>/g,"");\n  if (!school) {')
       .replace("  if (kvTab === 'work') {", "  if (kvTab === 'work') {\n    box.classList.remove('td-mm-fit');")
       .replace('if (W / H < 0.8) {','if (W / H < 0.8 && !(box.classList.contains("td-mm-fit") && W >= 520)) {');
    function tdMeetingLunch(k){
      const card=typeof kidLunchCard==='function'?kidLunchCard(k):'';
      if(!card.includes('<section class="kv-card kv-c-lunch">'))return '';
      return card.replace('<section class="kv-card kv-c-lunch">','<section class="mm-tile mm-orange td-mm-lunch kv-card kv-c-lunch">').replace('</h2>','</h2><div class="mm-tb">').replace('</section>','</div></section>');
    }
    function tdFitMorning(el){
      el.style.fontSize='';
      const base=parseFloat(getComputedStyle(el).fontSize);
      if(!Number.isFinite(base))return;
      for(let size=base;size>base*.42&&(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1);size-=.5)el.style.fontSize=(size-.5)+'px';
    }
    return (routine?'function tdMorningRoutine(){return `'+routine+'`;}\n':'')+tdMeetingJar.toString()+'\n'+tdMeetingLunch.toString()+'\n'+tdFitMorning.toString()+'\n'+s;
  })(html,s));
  optional('meeting.js',s=>s
    .replace('<div class="mm-date">${esc(date)}','<div class="mm-date">${esc(date)}<time class="td-school-clock" data-td-class-clock title="Newport News local time"></time>')
    .replace('"><span class="mm-t">','" data-td-start="${mins(s.start)}" data-td-end="${end}"><span class="mm-t">')
    .replace("const W = innerWidth, H = Math.max(1, innerHeight - top);","const W = Math.max(1,box.clientWidth||innerWidth), H = Math.max(1,box.clientHeight||innerHeight-top);")
    .replace("const tall = W / H < 1.25; r.classList.toggle('mm-tall', tall);","const tall=tdDisplay.stacked(W,H); r.classList.toggle('mm-tall',tall);"));
  optional('meeting.js',(s)=>{
 const extra="  const tdMeetingTarget = kvTab==='meeting' ? tdClassroom.morningWorkDate(tdClassroom.read()) : '';\n"
  +"  if(!school && tdMeetingTarget && typeof tdMorningRoutine==='function'){\n"
  +"    const overnight = `<div class=\"mm td-mm-meeting td-mm-closed td-mm-overnight\" data-td-mm-day=\"${k}\"><div class=\"mm-trim\"></div>${top}<div class=\"td-mm-overnight-grid\"><section class=\"mm-board td-mm-before\">${tdMorningRoutine()}</section><aside>${mmTile('mm-sky','🌤️','Weather','<div class=\"mm-wx\" data-td-weather></div>')}${mmTile('mm-lemon td-mm-jar','⭐','Star Jar',tdMeetingJar(stars))}</aside></div><div class=\"mm-ruler\"></div></div>`;\n"
  +"    if(box._html!==overnight){box.classList.add('td-mm-fit');box.innerHTML=overnight;box._html=overnight;}\n"
  +"    box.hidden=false;mmScale();mmFitSoon();if(typeof kidWeather==='function')kidWeather();return;\n"
  +"  }\n";
 return s.replace("  if (!school) {",()=>extra+"  if (!school) {")
  .replace('const html = `<div class="mm td-mm-meeting"><div class="mm-trim">','const html = `<div class="mm td-mm-meeting" data-td-mm-day="${k}"><div class="mm-trim">')
  .replace('box.innerHTML = `<div class="mm"><div class="mm-trim"></div>${top}<div class="mm-free">','box.innerHTML = `<div class="mm${kvTab==="meeting" ? " td-mm-closed" : ""}"${kvTab==="meeting" ? ` data-td-mm-day="${k}"` : ""}><div class="mm-trim"></div>${top}<div class="mm-free">')
  .replace('id="kvWx"','data-td-weather');
});
  optional('kidview.js',(s)=>{
  const a=s.indexOf("async function kidWeather()"),b=s.indexOf("document.addEventListener('click', e => { if (e.target.closest('[data-kv-wx-retry]'))",a);
  if(a<0||b<0)return s;
  const body=s.slice(a,b).replace("const box = () => document.getElementById('kvWx'); if (!box()) return;",
    "const boxes=()=>[...document.querySelectorAll('#kidView #kvWx,#kidView [data-td-weather]')];\n  const put=html=>{for(const node of boxes())if(node.innerHTML!==html)node.innerHTML=html;};\n  let stale=false;if(!boxes().length)return;")
    .replace("if (box()) box().innerHTML = '<div class=\"kv-wx-main\">⏳ Checking the sky…</div>';","if(!kidWx)put('<div class=\"kv-wx-main\">⏳ Checking the sky…</div>');")
    .replace(/if \(box\(\)\) box\(\)\.innerHTML = ('<div class="kv-wx-main">🌈 Weather is taking a break[^;]*);/,(_x,html)=>"if(!kidWx)put("+html+");")
    .replace(/      return;\r?\n    }\r?\n  }\r?\n  if \(!box\(\)\) return;/,"      if(!kidWx)return;stale=true;\n    }\n  }\n  if (!boxes().length) return;")
    .replace('box().innerHTML = `<div class="kv-wx-main"><span','put(`<div class="kv-wx-main"><span')
    .replace('<div class="kv-tip">${wxTip(t, hi, rain, code)}</div>`;','<div class="kv-tip">${wxTip(t, hi, rain, code)}</div>${stale ? \'<div class="td-wx-stale">Last available update · <button type="button" class="kv-wx-retry" data-kv-wx-retry>Try again</button></div>\' : ""}`);');
  if(/\bbox\(\)/.test(body))return s;
  return s.slice(0,a)+body+s.slice(b);
});
  optional('vocabticker.js',s=>s
    .replace('vtSize(t); vtFitMeeting();','vtSize(t); vtFitMeeting(); tdExitScene.attachTicker(t,vtLoop);')
    .replace("const now = new Date(), info = CAL[ymd(now)];","const now = tdClassroom.read(), info = CAL[now.k];")
    .replace("n = now.getHours() * 60 + now.getMinutes();","n = now.min;")
    .replace("const k = ymd(new Date()), seen = new Set(), out = [];","const k = tdClassroom.read().k, seen = new Set(), out = [];")
    .replace("if (on) { t.style.zoom = (innerWidth / (innerWidth / innerHeight < 1.25 ? 1000 : 1920)).toFixed(3); t._mmz = true; } else if (t._mmz) { t.style.zoom = ''; t._mmz = false; }","if (t._mmz) { t.style.zoom = ''; t._mmz = false; }"));
  // Copy the Morning Work card into Morning Meeting first; do not render a duplicate in Today.
  if(html.includes('<section class="td-mm-morning">'))optional('kidview.js',(s)=>{
  const article=s.match(/<section class="kv-card kv-c-lemon kv-span2"><h2>[^<]*Morning Work<\/h2>[\s\S]*?<\/section>/);
  return article?s.replace("${dayNo ? `"+article[0]+"` : ''}",""):s;
});
  optional('board.js',s=>s.replace(", .kv-drill'",", #kvDrill:not([hidden])'"));
  optional('drills.js',(s)=>{
 const helper=`let tdDrillInvoker=null;
function tdRestoreDrillFocus(){
  if(tdDrillInvoker?.isConnected)tdDrillInvoker.focus();
  tdDrillInvoker=null;
}
document.addEventListener('keydown',e=>{
  const box=document.querySelector('#kvDrill:not([hidden])');
  if(!box)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();box.querySelector('[data-drill-close]')?.click();return;}
  if(e.key!=='Tab')return;
  const controls=[...box.querySelectorAll('button,textarea,summary')].filter(x=>!x.disabled&&x.getClientRects().length);
  if(!controls.length)return;
  const first=controls[0],last=controls[controls.length-1];
  if(!box.contains(document.activeElement)||(e.shiftKey?document.activeElement===first:document.activeElement===last)){
    e.preventDefault();(e.shiftKey?last:first).focus();
  }
},true);\n`;
 return helper+s
  .replace("  drillOpen = id; const d = DRILLS[id], k = ymd(new Date());","  if(!DRILLS[id])return;\n  drillOpen = id; const d = DRILLS[id], k = tdClassroom.read(undefined,null).k;")
  .replace('<div class="kv-drill" style="--dc:${d.color}">','<div class="kv-drill" role="dialog" aria-modal="true" aria-labelledby="td-drill-heading" style="--dc:${d.color}">')
  .replace('class="kv-drill-x" data-drill-close','class="kv-drill-x" type="button" aria-label="Close drill reflection" data-drill-close'.replace(' type="button"',''))
  .replace(/<h2>\$\{d\.icon\} \$\{esc\(d\.name\)\}<\/h2><p class="kv-drill-say">[\s\S]*?<\/ol>\s*<form/, '<h2 id="td-drill-heading">${d.icon} ${esc(d.name)} reflection</h2>\n    <form')
  .replace('</button></form></div>`;', '</button></form>\n    <details class="td-drill-guide"><summary>Review the drill steps</summary><p class="kv-drill-say">${esc(d.say)}</p><ol class="kv-drill-steps">${d.steps.map(s => `<li>${esc(s)}</li>`).join(\'\')}</ol></details></div>`;')
  .replace('  box.hidden = false;', '  box.hidden = false; box.dataset.tdDrillDate=k;\n  box.querySelector("[data-drill-close]")?.focus();')
  .replace("if (b) { drillShow(b.dataset.drill); return; }","if (b) { const open=document.querySelector('#kvDrill:not([hidden])');if(open){open.querySelector('[data-drill-close]')?.focus();return;}tdDrillInvoker=b;drillShow(b.dataset.drill);return; }")
  .replace("if (box) box.hidden = true; drillOpen = null;","if (box) box.hidden = true; drillOpen = null; tdRestoreDrillFocus();")
  .replace("const f = e.target, k = ymd(new Date());","const f = e.target, k = document.getElementById('kvDrill').dataset.tdDrillDate || tdClassroom.read(undefined,null).k;")
  .replace("drillOpen = null; renderKidView();","drillOpen = null; tdRestoreDrillFocus(); renderKidView();");
});
  optional('kidview.js',s=>s.replace("${typeof drillsCard === 'function' ? drillsCard(k) : ''}",""));
  optional('vocabticker.js',s=>s.replace("if (mm) mm.style.top = t ? Math.round(t.getBoundingClientRect().height) + 'px' : '';","const bar=t||document.querySelector('#kidView:not([hidden]) > #td-drill-bar');\n  if(mm)mm.style.top=bar?Math.round(bar.getBoundingClientRect().height)+'px':'';"));
  optional('husky.js',s=>s
 .replace('    const steps = [\n      [2600,','    const steps = [\n      [2600,')
 .replace(/    const steps = \[\s*(?=\[2600,)/,
`    const now=typeof tdClassroom!=='undefined'?tdClassroom.read():null;
    const schoolNo=now?.live&&typeof schoolDayNo==='function'?schoolDayNo(now.k):0;
    const goal=schoolNo>0&&typeof HUSKY_ON!=='undefined'&&HUSKY_ON.length?HUSKY_ON[(schoolNo-1)%HUSKY_ON.length]:'';
    const steps = [
      `)
 .replace('      [13200, close]];',
`      ...(goal ? [[13200, () => {
        const title=document.createElement('span'), focus=document.createElement('small'), ask=document.createElement('small');
        title.textContent='⭐ How we can earn a star today';
        focus.className='hk-cam-goal';focus.textContent=goal;
        ask.className='hk-cam-ask';ask.textContent='Ask your teacher about it when she’s done teaching.';
        bubble.classList.add('hk-cam-star');bubble.replaceChildren(title,focus,ask);
      }], [22300, close]] : [[13200, close]])];`)
 .replace(", .kv-drill'",", #kvDrill:not([hidden])'"));
  const tdMotionRewrites={"husky.js": [["  function mode(m) { dog.classList.remove", "  let motionSerial=0;\n  function mode(m) { motionSerial++;dog.classList.remove"], ["    const secs = Math.max(.5, Math.hypot(nx - x, ny - y) / speed);\n    mode(m2 || 'walking'); place(nx, ny, secs);\n    setTimeout(() => { if (state === (m2 || 'walking')) mode(''); }, secs * 1000);", "    const distance=Math.hypot(nx-x,ny-y),secs=Math.max(.5,distance/speed);\n    mode(m2 || 'walking');const ticket=motionSerial;\n    // Match the stepping pulse to distance and the existing walk/run speeds.\n    dog.style.setProperty('--td-gait',Math.max(.20,Math.min(.62,46/(distance/secs||speed)))+'s');\n    dog.style.transitionTimingFunction='cubic-bezier(.30,.08,.70,.94)';place(nx,ny,secs);\n    setTimeout(()=>{if(ticket===motionSerial&&state===(m2||'walking')){dog.style.transitionTimingFunction='';mode('');}},secs*1000);"], ["    if (hidden() || dragging || Date.now() < busyUntil", "    if (document.hidden || hidden() || dragging || Date.now() < busyUntil"]], "roampets.js": [["    p.el.classList.remove('walk', 'climb', 'sit', 'sleep', 'happy', 'jump', 'land', 'held', 'fall', 'stretch');", "    if(['walk','climb','sit','sleep','held','fall'].includes(cls)&&p.el.classList.contains(cls))return;\n    p.el.classList.remove('walk', 'climb', 'sit', 'sleep', 'happy', 'jump', 'land', 'held', 'fall', 'stretch');"], ["    const secs = Math.max(.25, Math.hypot(nx - p.x, ny - p.y) / speed);\n    place(p, nx, ny, secs); return secs;", "    const distance=Math.hypot(nx-p.x,ny-p.y),secs=Math.max(.25,distance/speed);\n    p.el.style.setProperty('--td-gait',Math.max(.27,Math.min(.65,34/(distance/secs||speed)))+'s');\n    p.el.style.transitionTimingFunction='cubic-bezier(.24,.06,.72,.95)';place(p,nx,ny,secs);return secs;"], ["      const now = performance.now(), dt = Math.max(0, Math.min(.04, (now - last) / 1000)); last = now;", "      if(document.hidden||napNow()){p.raf=0;surf(p,'floor');place(p,clamp(p.x,0,maxX()),floorY(),0);look(p,'sit');return;}\n      const now=performance.now(),dt=Math.max(0,Math.min(.04,(now-last)/1000));last=now;"]], "habitats.js": [["  if (now) e.style.transition = 'none';\n  e.style.left = x + 'px'; e.style.top = y + 'px'; e.dataset.room = r;\n  e.classList.toggle('flip', Math.random() < 0.5);\n  if (now) { e.offsetWidth; e.style.transition = ''; }", "  const previousX=parseFloat(e.style.left),previousY=parseFloat(e.style.top);\n  clearTimeout(e._tdMotionTrip);e.classList.remove('td-motion-walking');\n  if(now)e.style.transition='none';\n  if(!now&&Number.isFinite(previousX)&&Number.isFinite(previousY)){\n    const dx=x-previousX,distance=Math.hypot(dx,y-previousY);\n    // Keep the original arrival deadline; vary cadence with distance, face the path.\n    if(Math.abs(dx)>3)e.classList.toggle('flip',dx>0);\n    if(distance>3){const secs=Math.max(.65,Math.min(2.4,distance/55));e.style.setProperty('--td-trip',secs+'s');\n      e.classList.add('td-motion-walking');e._tdMotionTrip=setTimeout(()=>e.classList.remove('td-motion-walking'),Math.round(secs*1000)+40);}\n  }else{e.style.setProperty('--td-pet-phase',(-Math.random()*4).toFixed(2)+'s');e.classList.toggle('flip',Math.random()<.5);}\n  e.style.left=x+'px';e.style.top=y+'px';e.dataset.room=r;\n  if(now){e.offsetWidth;e.style.transition='';}"]]};
  for(const [name,pairs] of Object.entries(tdMotionRewrites))optional(name,script=>{for(const [before,after] of pairs)script=script.replace(before,after);return script;});
    const displayInit='<style>html{background:#e1e9f4}</style><script>const tdLiteBoard='+JSON.stringify(lite)+';if(tdLiteBoard)document.documentElement.classList.add("td-lite-board");const tdJarMotionTools='+tdJarMotionTools.toString()+';const tdExitPosterTools='+tdExitPosterTools.toString()+';const tdClassroom=('+tdClassroomTools.toString()+')();const tdLunchData=('+tdLunchMenus.toString()+')();const tdDisplay=('+tdDisplayTools.toString()+')();const tdAnchor=('+tdAnchorWindows.toString()+')();const tdExitScene=('+tdExitSceneTools.toString()+')();const tdPetStage=tdLiteBoard?null:('+tdPetStageTools.toString()+')();</'+'script>';
  if (/<\/head>/i.test(html)) html=html.replace(/<\/head>/i,()=>'<style>'+tdTeacherManualCss()+tdDisplayCss()+tdClassroomCss()+tdAnchorCss()+tdExitSceneCss()+tdLexiaCss()+tdPetStageCss()+tdExitThemeCss()+tdLiteBoardCss()+'</style></head>');
  if(/<head[^>]*>/i.test(html)) html=html.replace(/<head[^>]*>/i,a=>a+displayInit);
  // Keep the completed One City Reads book accessible without changing the active book or progress.
  html=html.replace(/<div\s+id=["']raOneCity["'][^>]*>\s*<\/div>/i,marker=>marker+
    '<details id="td-readaloud-bookshelf" class="plan" style="margin:.65rem 0"><summary><strong>📚 Bookshelf</strong></summary>'+
    '<p><cite>Fenway and Hattie</cite> by Victoria J. Coe · Finished · One City Reads</p></details>');
  if (html.includes('</body>')) html=html.replace('</body>',()=>'<script>('+installClassNewsletter.toString()+')(() => typeof data === "undefined" ? null : data);</'+'script></body>');
  // Grade 11: presentation-only panel controls. Never load into the display-only board.
  if(!lite&&html.includes('</body>')) html=html.replace('</body>',()=>'<script defer src="td-expand-panels.js?v=20270101-1"></'+'script></body>');
  // The lock screen writes a fresh document; append the inbox after its teacher shell is in place.
  if(!lite&&html.includes('</body>')) html=html.replace('</body>',()=>"<style id=\"td-print-suggestions-css\">#prBox .td-print-suggestion-count{display:inline-flex;min-width:1.3em;min-height:1.3em;align-items:center;justify-content:center;box-sizing:border-box;margin:0 .35em 0 .55em;padding:.02em .24em;border-radius:999px;background:#533484;color:#fff;line-height:1.15;font-size:.78em;font-weight:820;vertical-align:baseline;font-variant-numeric:tabular-nums}#prBox .td-print-suggestion-count[data-empty=true]{background:#6b7280}#prBox .td-print-suggestions-done{margin:.44em .05em .12em;color:inherit;font-size:.84em}</style>"+'<script>('+tdPrivatePrintSuggestionControls.toString()+')();</'+'script></body>');
  if(!lite&&html.includes('</body>')) html=html.replace('</body>',()=>'<script>(()=>{const load=()=>{if(!document.querySelector("#deskUI > nav"))return;const s=document.createElement("script");s.src="td-canvas-new-quiz.js?v=7";document.body.append(s);};if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load,{once:true});else load();})();</'+'script></body>');
  if(!lite&&html.includes('</body>')) html=html.replace('</body>',()=>'<script>(()=>{const load=()=>{if(!document.querySelector("#deskUI > nav"))return;const s=document.createElement("script");s.src="td-teacher-inbox.js?v=20261219-9";document.body.append(s);};if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load,{once:true});else load();})();</'+'script></body>');
  if (html.includes('</body>')) html=html.replace('</body>',()=>'<script>'+tdSourceResourceCard.toString()+'\n'+tdAnchorIdeas.toString()+'\n('+tdSourceResourceCSS.toString()+')();\nconst tdMediaFiles=('+tdUnitVideoTools.toString()+')();tdMediaFiles.install();const tdChartFinder=('+tdSlideshowCharts.toString()+')(tdMediaFiles);tdChartFinder.install();('+tdAllSubjectMedia.toString()+')(tdMediaFiles,tdChartFinder);('+tdClassChartDock.toString()+')();</'+'script><style id="td-class-anchor-current">#kidView .td-class-anchor-chart{padding:.65em;margin:.55em 0 .65em;border:1px solid #b9a9de;border-radius:.75em;background:#f8f3ff;color:#302149} #kidView .td-class-anchor-chart h3{margin:.17em 0;font-size:1.2em;color:#302149} #kidView .td-class-anchor-chart p{margin:.23em 0} #kidView .td-class-anchor-date,#kidView .td-class-anchor-source,#kidView .td-class-anchor-reference{font-size:.82em} #kidView .td-class-anchor-date{font-weight:850} #kidView .td-class-anchor-reference{margin-top:.55em!important;color:#4d3e69} #kidView .td-class-anchor-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(9rem,100%),1fr));gap:.36em;margin:.42em 0} #kidView .td-class-anchor-steps div{border:1px solid #d9c8eb;border-radius:.56em;background:#fff1e4;padding:.38em .44em;line-height:1.23} #kidView .td-class-anchor-steps div:nth-child(2){background:#e7f4ff} #kidView .td-class-anchor-steps div:nth-child(3){background:#e7f6ec} #kidView .td-class-anchor-steps strong,#kidView .td-class-anchor-steps span{display:block}</style></body>');
  if (html.includes('</body>')) html=html.replace('</body>',()=>'<script>('+tdInstallEnhancementGuides.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<script>tdManualNav.install();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<script>('+tdResourceBook.toString()+')();('+tdDashboardSubjectLayout.toString()+')();('+tdMaterialsPrintTools.toString()+')('+JSON.stringify(tdMathMaterials())+');('+tdBenchmarkBook.toString()+')();('+tdDeskAuditFollowup.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<script>const tdFirstSlide=('+tdFirstSlidePreview.toString()+')();'+tdCoverPdf.toString()+';('+tdStartCoverQueue.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<script>('+tdLinkIxlSkills.toString()+')();('+tdVAUnitSections.toString()+')();('+tdCanvasSubjectTabs.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-rw-planning-sections">'+"\n#readingCard .ixl-sets{margin:.74rem 0;padding:.68rem .74rem .75rem;border:1px solid #bed0e4;border-radius:.82rem;background:#f7faff;color:#263650}\n#readingCard .ixl-sets>summary{cursor:pointer;padding:.5rem .65rem;border-radius:.48rem;background:#e5edf8;color:#1c385b;font-weight:800;line-height:1.35}\n#readingCard .ixl-sets>summary:focus-visible{outline:2px solid #3f6793;outline-offset:2px}\n#readingCard .ixl-sets>p{margin:.52rem .24rem;color:#263650}\n#readingCard .ixl-sets>p>a{color:#294f82}\n#readingCard .ixl-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem;align-items:start}\n#readingCard .ixl-cols>div{--ix-head:#dbeaff;--ix-line:#b9cdeb;min-width:0;padding:.62rem .7rem;border:1px solid var(--ix-line);border-radius:.65rem;background:#fbfdff;color:#243550}\n#readingCard .ixl-cols>div:nth-child(2){--ix-head:#f2dff0;--ix-line:#d9bdd5;background:#fffafe}\n#readingCard .ixl-cols>div>b{display:inline-block;background:var(--ix-head);padding:.25rem .48rem;border-radius:.37rem;margin:0 .25rem .32rem 0;font-weight:800;line-height:1.3}\n#readingCard .ixl-cols button.copy{display:inline-block;border:1px solid var(--ix-line);border-radius:.4rem;background:#fff;color:#2d4361;cursor:pointer;margin:0 0 .2rem;padding:.22rem .46rem;font-size:.73rem;font-weight:750;vertical-align:baseline}\n#readingCard .ixl-cols .ixl-list{list-style:none;display:grid;gap:.34rem;padding:0;margin:.28rem 0 0}\n#readingCard .ixl-cols .ixl-list>li{padding:.34rem .45rem;border:1px solid var(--ix-line);border-radius:.4rem;background:#fff;line-height:1.35;overflow-wrap:anywhere}\n#readingCard .ixl-cols .ixl-list>li .muted{display:inline-block;margin-left:.1rem;padding:.04rem .32rem;border-radius:.28rem;background:#edf2f8;color:#405778;font-size:.73rem}\n#rwUnits .unit{margin:.92rem 0;padding:.75rem .78rem;border:1px solid #bccfe4;border-radius:.78rem;background:#f9fcff;color:#253650}\n#rwUnits .unit>h3{margin:0 0 .55rem;padding:.48rem .62rem;border-radius:.46rem;background:#e4eefc;color:#19375c;font-weight:800}\n#rwUnits .unit>div:first-of-type{padding:.45rem .6rem;border:1px solid #c8d9ec;border-left:4px solid #638cc2;border-radius:.45rem;background:#eff6ff;line-height:1.65}\n#rwUnits .unit>dl{display:grid;grid-template-columns:minmax(5.7rem,max-content) minmax(0,1fr);gap:.36rem 0;margin:.56rem 0}\n#rwUnits .unit>dl>dt,#rwUnits .unit>dl>dd{min-width:0;margin:0;padding:.36rem .52rem;border-block:1px solid #d4e1ee;background:#fff;color:#253650;overflow-wrap:anywhere}\n#rwUnits .unit>dl>dt{border-left:1px solid #d4e1ee;border-radius:.42rem 0 0 .42rem;background:#edf4fc;font-weight:790}\n#rwUnits .unit>dl>dd{border-right:1px solid #d4e1ee;border-radius:0 .42rem .42rem 0}\n#rwUnits .unit>details{margin:.48rem 0;padding:.43rem .64rem;border:1px solid #ccdaeb;border-radius:.50rem;background:#fff;color:#243650}\n#rwUnits .unit>details>summary{cursor:pointer;font-weight:780;line-height:1.42;color:#2c4b77}\n#rwUnits .unit>details:has(.eq){border-color:#d7c0dd;background:#fbf5fd}\n#rwUnits .unit .eq{display:grid;gap:.34rem;margin:.4rem 0 .1rem;padding:0;list-style:none}\n#rwUnits .unit .eq>li{margin:0;padding:.34rem .52rem;border:1px solid #e3d4ea;border-left:3px solid #a574b3;border-radius:.38rem;background:#fff;line-height:1.42}\n@media(max-width:760px){#readingCard .ixl-cols{grid-template-columns:minmax(0,1fr);gap:.58rem}}\n@media(max-width:470px){#rwUnits .unit>dl{grid-template-columns:minmax(0,1fr);gap:0}#rwUnits .unit>dl>dt{border:1px solid #d4e1ee;border-radius:.42rem .42rem 0 0}#rwUnits .unit>dl>dd{margin-bottom:.34rem;border:1px solid #d4e1ee;border-top:0;border-radius:0 0 .42rem .42rem}}\n"+'</style></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-board-content-fit">'+"\n#kidView .ex-ixlrow{display:block;margin:.3em 0}\n#kidView .ex-ixl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10.2em),1fr));gap:.3em .42em;align-items:stretch}\n#kidView .ex-ixl>b{grid-column:1/-1;color:var(--ex-ink,#173354);font-size:.78em;line-height:1.15;margin:0}\n#kidView .ex-ixl .ex-ixlc{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:.35em;min-width:0;max-width:none;padding:.23em .33em;border:1px solid var(--ex-line,#c9d7e6);border-radius:.43em;background:var(--ex-card,#fff);color:var(--ex-ink,#21364f);box-sizing:border-box}\n#kidView .ex-ixl .ex-ixlc>i{font-style:normal;font-size:.72em;line-height:1.22;overflow-wrap:anywhere;white-space:normal;min-width:0}\n#kidView .ex-ixl a.td-board-ixl-code{display:grid;place-items:center;min-width:2.65em;min-height:1.78em;padding:.13em .36em;border-radius:.42em;font-weight:850;font-size:.74em;box-sizing:border-box}\n#kidView .ex-ixl a.td-board-ixl-code>.kv-code{min-width:0;width:auto;margin:0;padding:0;font:inherit;background:transparent!important;color:inherit!important;border:0}\n#kidView .kv-vocab{min-width:0;max-width:100%;box-sizing:border-box}\n#kidView .kv-vlist{grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));align-items:stretch;gap:.5em;min-width:0;max-width:100%;box-sizing:border-box}\n#kidView .kv-vlist>li{min-width:0;max-width:100%;box-sizing:border-box;line-height:1.34;white-space:normal;overflow-wrap:anywhere;word-break:normal}\n#kidView .kv-vlist>li>b{display:block;min-width:0;max-width:100%;margin-bottom:.2em;line-height:1.18;font-size:1.15em;white-space:normal;overflow-wrap:anywhere;hyphens:auto}\n\n/* ViewSonic: make the existing lesson content larger, without restoring animated effects. */\n@media(min-width:850px) and (min-height:675px){\n html.td-lite-board #kidView .mm-ex .ex-subs:not(.td-focus) .ex-subj{\n   font-size:clamp(1em,2.4vh,1.21em);gap:.34em;padding:.64em .73em;\n }\n html.td-lite-board #kidView .mm-ex .ex-subs:not(.td-focus) .ex-lt{\n   font-size:1em;line-height:1.24;overflow-wrap:anywhere;min-width:0;\n }\n html.td-lite-board #kidView .mm-ex .ex-subs:not(.td-focus) .ex-turn{font-size:.86em;line-height:1.23}\n html.td-lite-board #kidView .mm-ex .ex-subs:not(.td-focus) .ex-tkt textarea{min-height:2.15em;line-height:1.2}\n html.td-lite-board #kidView .mm-ex .ex-side h2{font-size:1.14em;line-height:1.15}\n html.td-lite-board #kidView .mm-ex .ex-side .ex-dlist li{padding:.34em .43em;line-height:1.24;overflow-wrap:anywhere}\n}\n@media(min-width:1050px) and (min-height:820px){\n html.td-lite-board #kidView .mm-ex .ex-subs:not(.td-focus) .ex-subj{font-size:clamp(1.08em,2.66vh,1.35em);gap:.43em}\n html.td-lite-board #kidView .mm-ex .ex-subs:not(.td-focus) .ex-tkt textarea:not(:placeholder-shown){min-height:2.75em}\n}\n"+'</style></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-vocab-visuals">'+"\n.td-vv-recovery-tools{display:flex;align-items:center;flex-wrap:wrap;gap:.45rem .7rem;margin:.5rem 0;padding:.5rem .65rem;background:#edf4ff;border:1px solid #b2c5e9;border-radius:.6rem}.td-vv-recovery-tools small{color:#405375;flex:1 1 14rem}.td-vv-my-uploads{min-height:2.4rem}.td-vv-my-uploads[aria-pressed=true]{background:#dbe9ff;color:#244476;border-color:#8eaed7}.td-vv-review [hidden]{display:none!important}.td-vv-recovery-picker{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:.4rem;margin:.55rem 0;font-weight:650}.td-vv-recovery-picker select{max-width:100%;min-width:0;margin:0}.td-vv-recovery-card h4{font-size:1.04rem;margin:.45rem 0;overflow-wrap:anywhere}.td-vv-recovery-card .td-vv-example{margin:.55rem 0}.td-vv-recovery-download{display:inline-flex;align-items:center;min-height:2.3rem;margin-top:.3rem;color:#294c91;font-weight:750}.td-vv-recovery-card p{font-size:.85rem;color:#405375;overflow-wrap:anywhere} .td-vv-recovery-mode{max-height:93vh;max-height:93dvh}.td-vv-recovery-mode .td-vv-review-body>p{margin:.45rem 0}.td-vv-recovery-mode .td-vv-review-header{padding:.65rem .85rem}.td-vv-recovery-mode .td-vv-recovery-tools{margin:.32rem 0;padding:.36rem .5rem}.td-vv-recovery-mode .td-vv-recovery-card p{margin:.3rem 0}.td-vv-recovery-mode .td-vv-example{height:clamp(76px,22vh,11rem)}.td-vv-recovery-mode .td-vv-recovery-card h3{font-size:1.1rem}.td-vv-recovery-mode .td-vv-pager{margin:.4rem 0}.td-vv-recovery-mode .td-vv-recovery-download{margin:0;min-height:2rem}@media(max-width:440px){.td-vv-recovery-picker{grid-template-columns:1fr}.td-vv-recovery-tools small{flex-basis:100%}.td-vv-recovery-mode .td-vv-review-body{padding:.12rem .65rem .55rem}.td-vv-recovery-mode .td-vv-swipe-hint{display:none}.td-vv-recovery-mode .td-vv-recovery-card{padding:.5rem}}\n.td-vv-upload-result:not(:empty){display:block;margin:.38em 0 0;color:#453763;font-weight:720}\n"+"\n.td-vv-subject-tabs,.td-vv-math-units{display:flex;flex-wrap:wrap;gap:.32em;align-items:center}\n.td-vv-subject-tab{font:inherit;font-weight:770;padding:.38em .68em;min-height:2em;border:1px solid #abbbdd;border-radius:.55em;color:#303d66;background:#fafbff;cursor:pointer}\n.td-vv-subject-tab[aria-selected=true],.td-vv-math-units button[aria-pressed=true]{background:#ece4fc;border-color:#9f85d3;color:#3b2767;box-shadow:inset 0 -.12em #aa90d8}\n.td-vv-subject-tab:focus-visible{outline:2px solid #6451a8;outline-offset:2px}\n.td-vv-math-units{margin:0 0 .5em}.td-vv-math-units[hidden]{display:none!important}\n"+"\n.td-vv-search-request{margin:.6em 0;padding:.5em .75em;border:1px solid #c0b5df;border-radius:.62em;background:#f5f1fc;color:#312953}\n.td-vv-search-request summary{cursor:pointer;font-weight:780;color:#40336f}\n.td-vv-search-request label{display:grid;gap:.24em;margin:.58em 0 .35em;font-weight:670}\n.td-vv-search-request textarea{display:block;width:100%;box-sizing:border-box;resize:vertical;min-height:3.6em;padding:.42em .53em;color:#222b48;background:#fff;border:1px solid #ad9bce;border-radius:.42em;font:inherit;font-weight:400}\n.td-vv-search-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.3em .75em}\n.td-vv-search-actions a{font-weight:750;color:#3f3475}\n.td-vv-search-actions small{color:#554971}\n"+"\n#td-vocab-pictures{--tc:#a78bfa}\n.td-vv-review{width:min(60rem,calc(100% - 1.5rem));max-height:85vh;padding:0;color:#25334f;background:#f3f6fd;border:1px solid #96abd9;border-radius:.85rem;box-shadow:0 16px 70px #17263f63}\n.td-vv-review::backdrop{background:#14233bb0}\n.td-vv-review-header{position:sticky;top:0;display:flex;gap:1rem;justify-content:space-between;align-items:center;padding:.8rem 1rem;background:#dfebff;border-bottom:1px solid #a8bbdf;z-index:1}\n.td-vv-review-header h2{margin:0;font-size:1.16rem}\n.td-vv-review-body{padding:.15rem 1rem .9rem}\n.td-vv-review-body select{background:#fff;color:#233b5c;padding:.33em;border:1px solid #adbfdb;border-radius:.35em;margin-bottom:.4rem}\n.td-vv-card-tools,.td-vv-pager{display:flex;align-items:center;justify-content:space-between;gap:.55rem;flex-wrap:wrap;margin:.35rem 0}\n.td-vv-card-tools select{margin:0;min-width:0;max-width:100%}\n.td-vv-pager{margin:.65rem 0 .15rem}\n.td-vv-progress{margin:0;color:#4b5080;font-size:.86rem;font-weight:800;white-space:nowrap}\n.td-vv-review-deck{overflow:hidden;touch-action:pan-y}\n.td-vv-word-card{padding:.65rem .8rem;background:linear-gradient(#fff,#f6f3ff);border:1px solid #b8c8e6;border-radius:.72rem}\n.td-vv-word-card-heading{background:none;color:#203255;box-shadow:none;position:static;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.3rem;padding:0;margin:0 0 .42rem}\n.td-vv-word-title{margin:0;text-transform:capitalize;font-size:clamp(1.13rem,4vw,1.6rem);font-weight:850}\n.td-vv-alternates{display:flex;flex-wrap:wrap;gap:.3rem;margin-bottom:.42rem}\n.td-vv-alternates button[aria-pressed=true]{background:#e9defb;border-color:#ae94db;color:#3c245f}\n.td-vv-pager button:disabled{opacity:.47;cursor:default}\n.td-vv-swipe-hint{color:#4a5369;text-align:center}\n.td-vv-review-deck .td-vv-example{user-select:none;-webkit-user-drag:none}\n@media(prefers-reduced-motion:no-preference){.td-vv-from-right{animation:td-vv-in-r .18s ease both}.td-vv-from-left{animation:td-vv-in-l .18s ease both}}\n@keyframes td-vv-in-r{from{transform:translateX(12%);opacity:.42}to{transform:none;opacity:1}}\n@keyframes td-vv-in-l{from{transform:translateX(-12%);opacity:.42}to{transform:none;opacity:1}}\n.td-vv-review-rows{display:grid;gap:.35rem}\n.td-vv-candidate{min-width:0;background:white;color:#173350;border:1px solid #bdcde7;border-radius:.52rem;padding:.38rem .58rem}\n.td-vv-candidate-title{cursor:pointer}\n.td-vv-candidate-title strong{text-transform:capitalize}\n.td-vv-badge{margin-left:.65rem;color:#59444d;border-radius:.3rem;background:#f3e9ed;padding:.12rem .36rem}\n.td-vv-badge[data-status=approved]{background:#daf3de;color:#15552d}\n.td-vv-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.55rem;margin-top:.42rem}\n.td-vv-option{min-width:0;padding:.48rem;border:1px solid #d6e0f0;border-radius:.44rem;background:#f8faff}\n.td-vv-option p{margin:.24rem 0}.td-vv-option a{font-size:.8rem;color:#315688}\n.td-vv-example{display:block;height:min(13rem,32vh);width:100%;object-fit:contain;border-radius:.4rem;background:#fff;border:1px solid #e0e6ef;box-sizing:border-box}\n.td-vv-option button,.td-vv-neutral{font:inherit;font-size:.82rem;font-weight:750;border:1px solid #b0bed8;border-radius:.4rem;padding:.38rem .5rem;cursor:pointer;background:#fff;color:#243c64}\n.td-vv-option button:disabled{opacity:.57;cursor:default}.td-vv-option .td-vv-yes{background:#d9f0df;color:#1e5836}.td-vv-option .td-vv-no{background:#fff1ef;color:#853c3a}\n.td-vv-decisions{display:flex;flex-wrap:wrap;gap:.35rem;margin:.48rem 0 .22rem}\n#kidView .td-bench-class-group{margin-top:.7em;padding:.48em .58em;border:1px solid #c4a9df;border-left:4px solid #8961b9;border-radius:.66em;background:#f7effc;color:#402c59}\n#kidView .td-bench-class-group h3,#kidView .td-bench-class-group p{margin:.1em 0 .38em;font-size:1em}\n#kidView .td-bench-class-group p{font-size:.83em}\n#kidView .td-bench-class-group .kv-vlist li{border-left-color:#9263bf;background:#fffafd;color:#3c2858}\n#kidView .td-bench-class-group .kv-vlist li small{display:block;color:#614982;font-size:.72em}\n#kidView .td-bench-class-group .kv-vlist li b{color:#482c68}\n#kidView .td-vv-word{color:inherit;border:0;border-bottom:2px dotted #9263bf;border-radius:0;box-shadow:none;background:none;text-align:left;padding:0;font:inherit;line-height:inherit;cursor:help;white-space:normal;overflow-wrap:anywhere;max-width:100%}\n#kidView .td-vv-word:focus-visible{outline:2px solid #8561b2;outline-offset:2px}\n#kidView .kv-vocab .kv-vlist li:hover,#kidView .kv-vocab .kv-vlist li:focus-within{background:#eaf7ff;border-color:#57a5d0;box-shadow:inset 0 0 0 1px #7ccbf0,0 0 .5em #64bae67a}\n#kidView .kv-vocab .kv-vlist li.td-vv-pinned{background:#fff3d1!important;border-color:#bb7a14!important;outline:2px solid #bf7c18;outline-offset:-2px;box-shadow:0 0 .6em #f5af4270}\n.td-vv-slide-status{font-size:.76rem;color:#455774}\n#td-vv-tooltip .td-vv-tip-close{display:block;margin-top:.43em;padding:.25em .45em;background:#eee7fa;border:1px solid #a98ebe;border-radius:.35em;color:#3c265a;font:inherit}\n#td-vv-tooltip{position:fixed;z-index:5000;margin:0;box-sizing:border-box;max-height:245px;overflow:auto;background:#fffdf4;color:#352946;border:1px solid #c8b6e0;border-radius:.62rem;box-shadow:0 8px 27px #21345257;padding:.45rem;font:600 .84rem/1.32 system-ui;pointer-events:auto}\n#td-vv-tooltip[hidden]{display:none!important}\n#td-vv-tooltip .td-vv-class-image{display:block;max-height:138px;width:100%;object-fit:contain;background:#fff;border-radius:.33rem}\n#td-vv-tooltip figcaption{padding:.35rem .2rem .16rem;overflow-wrap:anywhere}#td-vv-tooltip a{font-size:.72rem;color:#43356b}\n"+'</style><script>('+tdVocabularyVisualReview.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-dock-timer-css">'+"#kidView .td-transition-launch{display:inline-flex;align-items:center;justify-content:center;width:max-content;max-width:100%;min-height:38px;padding:.38em .68em;border-radius:.65em;border:1px solid #c98d56;background:#ffedc6;color:#643a1a;font:inherit;font-weight:800;font-size:.9em;line-height:1.2;cursor:pointer}\n#kidView .td-transition-launch:focus-visible,#kvTimerBox .td-transition-in-timer>summary:focus-visible{outline:2px solid #8062d3;outline-offset:2px}\n#kvTimerBox .td-transition-in-timer{min-width:0;margin:.42em 0 .55em;border:1px solid #d9a166;border-radius:.62em;background:#fff6e4;color:#35263d}\n#kvTimerBox .td-transition-in-timer>summary{padding:.42em .52em;cursor:pointer;font-weight:820;font-size:.88em}\n#kvTimerBox .td-transition-copy{padding:0 .5em .51em;font-size:.76em;max-height:min(30vh,13em);overflow:auto;overscroll-behavior:contain}\n#kvTimerBox .td-transition-copy :is(.kv-trans3,.kv-va-trans){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.24fr);gap:.42em;margin:0;align-items:start}\n#kvTimerBox .td-transition-copy :is(.kv-col,.kv-va-left,.kv-va-right,.kv-vadonow){min-width:0;margin:0;padding:0;display:block;background:none;box-shadow:none;border:0;max-height:none}\n#kvTimerBox .td-transition-copy :is(.kv-col,.kv-va-left,.kv-va-right){overflow-wrap:anywhere}\n#kvTimerBox .td-transition-copy :is(.kv-donow,.kv-va-right){padding:.22em .38em;background:#ffebc5;border-radius:.45em}\n#kvTimerBox .td-transition-copy h3{font:inherit;font-weight:850!important;font-size:1.06em;margin:.13em 0 .24em}\n#kvTimerBox .td-transition-copy :is(ol,ul){margin:.16em 0;padding-left:1.28em;line-height:1.22}\n#kvTimerBox .td-transition-copy li{font-size:inherit;margin:.16em 0;padding:0}\n#kvTimerBox .td-transition-copy .kv-donow>img,#kvTimerBox .td-transition-copy .kv-vadonow .kv-col:not(.kv-grow)>img{display:none}\n#kvTimerBox .td-transition-copy :is(.td-transition-art,.kv-va-left>img){float:right;width:auto;max-width:min(40%,58px);height:auto;max-height:40px;margin:.18em}\n#kvTimerBox .td-transition-copy img.kv-app.inl{width:1em;height:1em;object-fit:contain}\n@media(max-width:460px){#kvTimerBox .td-transition-copy :is(.kv-trans3,.kv-va-trans){gap:.25em}#kvTimerBox .td-transition-copy{font-size:.72em}}\n"+"\n#kvDockPop .kv-dock-tools :is(.td-timer-side-toggle,.td-pet-minimize,.td-timer-minimize){color:#2a3d64;background:#eff5ff;border:1px solid #aabdd9;min-height:28px}\n#kvDockPop .kv-dock-tools button[hidden],#kvTimerBox .td-endless-controls[hidden]{display:none!important}\n#kvDockPop[data-mode=pet].td-dock-paired .kv-dock-box{display:grid;grid-template-columns:minmax(0,1fr) clamp(13rem,21vw,17rem);grid-template-rows:auto auto auto;gap:.55em;align-content:start}\n#kvDockPop.win[data-mode=pet]:not(.td-dock-minimized) .kv-dock-box{width:min(1240px,calc(100vw - 2 * var(--td-panel-gap,12px)))!important}\n#kvDockPop.win[data-mode=pet].td-dock-paired:not(.td-dock-pet-min) .kv-dock-box{width:min(1460px,calc(100vw - 2 * var(--td-panel-gap,12px)))!important}\n#kvDockPop[data-mode=pet].td-dock-paired .kv-dock-tools{grid-column:1/-1;grid-row:1}\n#kvDockPop[data-mode=pet].td-dock-paired #kvPet{grid-column:1;grid-row:2}\n#kvDockPop[data-mode=pet].td-dock-paired #kvHab{grid-column:1;grid-row:3}\n#kvDockPop[data-mode=pet].td-dock-paired #kvTimerBox{display:block!important;grid-column:2;grid-row:2/4;min-width:0;align-self:start}\n#kvDockPop[data-mode=pet].td-dock-pet-min :is(#kvPet,#kvHab){display:none!important}\n#kvDockPop[data-mode=pet].td-dock-pet-min.td-dock-paired #kvTimerBox{grid-column:1/-1}\n#kvDockPop.td-dock-minimized{pointer-events:none}\n#kvDockPop.td-dock-minimized .kv-dock-bg,#kvDockPop.td-dock-minimized .kv-dock-box>.kv-card,#kvDockPop.td-dock-minimized :is(.kv-dock-grab,[data-kv-look],.td-fit-window){display:none!important}\n#kidView #kvDockPop:not([hidden]) #kvTimerBox.td-timer-audio-only{display:block!important;position:fixed!important;top:0!important;left:-12000px!important;right:auto!important;bottom:auto!important;width:220px!important;opacity:0!important;pointer-events:none!important;clip-path:inset(100%)!important}\n#kidView #kvTimerBox.td-timer-audio-only :is(button,select,input){visibility:hidden!important}\n#kvDockPop.td-dock-minimized .kv-dock-box{position:fixed!important;inset:auto var(--td-panel-gap,12px) var(--td-panel-gap,12px) auto!important;width:max-content!important;max-width:calc(100vw - 24px)!important;height:auto!important;min-height:0!important;min-width:0!important;padding:.32em!important;border:1px solid #a0b6d9;resize:none!important;overflow:visible!important;pointer-events:auto}\n#kvDockPop.td-dock-minimized .kv-dock-tools{position:static;padding:0}\n#kvTimerBox.td-timer-endless [data-kv-timer=\"class\"]{display:none!important}\n#kvTimerBox.td-timer-endless [data-ct-min].on{background:#fff;color:#214173;box-shadow:none}\n#kvTimerBox .td-endless-controls{display:grid;gap:.42em;justify-items:center;padding:.6em;border:1px solid #96accd;border-radius:.62em;background:#e7f1ff;color:#213a63;text-align:center}\n#kvTimerBox .td-endless-clock{font-size:clamp(1.45rem,4.8vw,2.9rem);font-variant-numeric:tabular-nums;font-weight:900}\n#kvTimerBox .td-endless-controls button{font:inherit;font-weight:750;border:1px solid #91aed2;border-radius:.38em;padding:.36em .56em;background:#fff;color:#163357}\n#kvTimerBox .td-endless-controls button:disabled{opacity:.65}\n#kvTimerBox .td-endless-choice{display:flex;align-items:center;flex-wrap:wrap;gap:.36em;margin-top:.42em;font-size:.86em;color:#362759;font-weight:750}\n#kvTimerBox .td-endless-choice[hidden]{display:none!important}\n#kvTimerBox .td-endless-choice select{font:inherit;color:inherit;max-width:100%;border:1px solid #af9ed4;border-radius:.5em;background:#fff;padding:.33em .45em}\n#kvTimerBox .td-timer-media{position:relative;display:grid;gap:.26em;margin-top:.48em}\n#kvTimerBox .td-timer-player{display:block;width:100%;max-height:min(38vh,280px);aspect-ratio:16/9;border:0;border-radius:.52em;background:#15233d}\n#kvTimerBox .td-timer-youtube{justify-self:center;font-size:.79em}\n@media(max-width:690px){\n #kvDockPop[data-mode=pet].td-dock-paired .kv-dock-box{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto auto}\n #kvDockPop[data-mode=pet].td-dock-paired #kvTimerBox{grid-column:1;grid-row:3}\n #kvDockPop[data-mode=pet].td-dock-paired #kvHab{grid-row:4}\n}\n"+'</style><script>('+tdDockTimerTools.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-unit-spotlight-css">#kidView .kv-vocab.td-vv-compact.td-unit-spotlight-ready{display:block}#kidView .kv-vocab>[data-td-unit-spotlight-source]{display:none!important}#kidView .td-unit-spotlight{--td-word-accent:#149abc;--td-word-bg:#eaf7ff;margin:.3em 0 0}#kidView .td-unit-spotlight .td-unit-spotlight-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);max-height:none;gap:.7rem;background:none;padding:0}#kidView .td-unit-spotlight .td-ex-vocab-feature{padding:.58em .64em;min-height:8.2em}#kidView .td-unit-spotlight .td-ex-vocab-picture{width:100%;max-height:clamp(5.2rem,24vh,15rem);aspect-ratio:2/1}#kidView .td-unit-spotlight .td-ex-vocab-rail .td-ex-vocab-index{grid-template-columns:repeat(auto-fit,minmax(min(100%,8.8rem),1fr));padding:0;margin:0}#kidView .td-unit-spotlight .td-ex-vocab-rail .td-ex-vocab-pick{min-height:2.1rem;font-size:clamp(.77rem,1.25vw,1rem);padding:.28em .42em}#kidView .td-unit-spotlight .td-ex-vocab-index{align-items:stretch}#kidView .td-unit-spotlight .td-ex-vocab-pick{height:100%;display:flex;flex-direction:column;justify-content:flex-start;gap:.2em;line-height:1.23}#kidView .td-unit-spotlight .td-unit-word-name{font-weight:800}#kidView .td-unit-spotlight .td-unit-word-definition{display:block;font-size:.92em;font-weight:400;line-height:1.26;white-space:normal;overflow-wrap:anywhere}#kidView .td-unit-spotlight .td-ex-vocab-section-label{padding:.1em .18em;font-size:.8rem}#kidView .td-unit-spotlight .td-ex-vocab-definition{min-height:0}#kidView .td-unit-spotlight .td-ex-vocab-feature[data-word-kind=bench]{--td-word-accent:#8e63b7;--td-word-bg:#f4e8fb}@media(max-width:460px){#kidView .td-unit-spotlight .td-unit-spotlight-grid{grid-template-columns:minmax(0,1.22fr) minmax(0,1fr);gap:.34rem}#kidView .td-unit-spotlight .td-ex-vocab-rail .td-ex-vocab-index{grid-template-columns:minmax(0,1fr)}#kidView .td-unit-spotlight .td-ex-vocab-picture{max-height:7rem}}</style><style id="td-compact-vocab">'+"\n#kidView .kv-vocab.td-vv-compact {padding:.55em .62em}\n#kidView .kv-vocab.td-vv-compact>h2{margin:0 0 .12em;line-height:1.1;font-size:1.27em}\n#kidView .kv-vocab.td-vv-compact>.kv-goal{margin:.12em 0 .38em;font-size:.86em;line-height:1.2}\n#kidView .kv-vocab.td-vv-compact .kv-vlist{grid-template-columns:repeat(auto-fit,minmax(min(100%,9.8rem),1fr));gap:.34em;margin:.1em 0 0}\n#kidView .kv-vocab.td-vv-compact .kv-vlist>li{padding:.38em .52em;line-height:1.25;font-size:.88em}\n#kidView .kv-vocab.td-vv-compact .kv-vlist>li>b{font-size:1.08em;line-height:1.2;margin-bottom:.14em}\n#kidView .td-vv-compact .td-bench-class-group{margin-top:.5em;padding:.4em .45em;min-width:0;box-sizing:border-box}\n#kidView .td-vv-compact .td-bench-class-group h3{font-size:.97em;margin:0 0 .12em}\n#kidView .td-vv-compact .td-bench-class-group p{font-size:.76em;margin:0 0 .22em}\n#kidView .td-vv-compact .td-bench-class-group .kv-vlist{grid-template-columns:repeat(auto-fit,minmax(min(100%,7.5rem),1fr))}\n@media(min-width:1120px){\n #kidView .kv-vocab.td-vv-with-stories{display:grid;grid-template-columns:minmax(0,2.45fr) minmax(0,1fr);grid-template-rows:auto auto 1fr;gap:.12em .55em;align-items:start}\n #kidView .td-vv-with-stories>h2{grid-column:1;grid-row:1}\n #kidView .td-vv-with-stories>.kv-goal{grid-column:1;grid-row:2}\n #kidView .td-vv-with-stories>.kv-vlist{grid-column:1;grid-row:3}\n #kidView .td-vv-with-stories>.td-bench-class-group{grid-column:2;grid-row:1/4;margin:0}\n}\n@media(max-width:580px){\n #kidView .kv-vocab.td-vv-compact .kv-vlist{grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5rem),1fr))}\n}\n"+'</style></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-timer-thumbnail">'+"\n#kvTimerBox.td-timer-visual-preset [data-kv-timer=\"class\"],#kvTimerBox.td-timer-visual-preset .td-endless-controls,#kvTimerBox .td-timer-media [hidden]{display:none!important}\n#kvTimerBox .td-timer-poster{display:grid;position:relative;isolation:isolate;place-items:center;aspect-ratio:16/9;width:100%;min-height:6rem;max-height:min(40vh,310px);padding:0;overflow:hidden;border:1px solid #879dc2;border-radius:.66em;color:#fff;background:#203451;cursor:pointer}\n#kvTimerBox .td-timer-poster img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;pointer-events:none}\n#kvTimerBox .td-timer-play-icon{border:1px solid #fff;background:#141f43e8;color:#fff;border-radius:999px;font-size:1.55em;line-height:1;display:grid;place-items:center;padding:.42em .48em .42em .58em}\n#kvTimerBox .td-timer-poster-name{position:absolute;left:.42em;right:.42em;bottom:.4em;padding:.26em .42em;text-align:left;background:#182b4ae6;border-radius:.3em;color:#fff;font-size:.75em;line-height:1.16}\n#kvTimerBox .td-timer-poster:focus-visible{outline:3px solid #7088bd;outline-offset:2px}\n#kvTimerBox .td-timer-video-stop{justify-self:center;min-height:28px;font:700 .77em system-ui;color:#21395e;background:#f8fbff;border:1px solid #a9bcdf;border-radius:.38em;padding:.27em .54em}\n"+'</style></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-dock-simple-toolbar">'+"\n#kvDockPop:is([data-mode=pet],[data-mode=timer]) .kv-dock-tools [data-kv-look],\n#kvDockPop:is([data-mode=pet],[data-mode=timer]) .kv-dock-tools .td-fit-window{display:none!important}\n#kvDockPop:is([data-mode=pet],[data-mode=timer]) .kv-dock-tools{justify-content:flex-end;align-items:center;flex-wrap:nowrap;gap:.34em}\n#kvDockPop:is([data-mode=pet],[data-mode=timer]) .kv-dock-grab{position:relative;font-size:0;flex:1 1 22px;min-width:22px}\n#kvDockPop:is([data-mode=pet],[data-mode=timer]) .kv-dock-grab::before{content:\"⠿\";font-size:17px;color:#4f6181;font-weight:800}\n#kvDockPop:is([data-mode=pet],[data-mode=timer]) .kv-dock-x{margin-left:0;align-self:center}\n#kvDockPop :is(#kvPet,#kvTimerBox)>h2{display:flex;align-items:center;gap:.27em;flex-wrap:wrap}\n#kvDockPop .td-dock-panel-min{display:grid;place-items:center;margin-inline-start:auto;width:1.7em;height:1.52em;border-radius:.42em;border:1px solid #aabdd9;color:#284261;background:#eef5ff;font:800 .85em/1 system-ui;cursor:pointer}\n#kvDockPop .td-dock-panel-min[hidden]{display:none!important}\n#kvDockPop.td-dock-minimized .kv-dock-grab{display:none!important}\n"+'</style></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-habitat-glass">'+"#kvHab .td-hab-mosaic .kv-critter.td-hab-social:not(.dragging):not(.flee){transition:left .86s ease,top .86s ease}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-play:not(.dragging):not(.flee){animation:tdHabPlayHop .64s ease-out 3}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-play[data-td-hab-partner=\"1\"]{animation-delay:.18s}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-play[data-td-hab-scene=\"hello\"]{animation-iteration-count:1}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-play[data-td-hab-scene=\"follow\"][data-td-hab-partner=\"1\"]{animation-delay:.36s}\n@keyframes tdHabPlayHop{0%,100%{translate:0 0}44%{translate:0 -7px}}\n#kvHab .td-hab-mosaic .td-hab-social-note{position:absolute;z-index:15;left:.24rem;right:.24rem;top:32%;width:max-content;max-width:calc(100% - .48rem);margin:0 auto;display:flex;gap:.25em;align-items:center;justify-content:center;box-sizing:border-box;padding:.17em .44em;border:1px solid #c5b7e7;border-radius:.63em;background:#fffdf9;color:#43296c;font:800 clamp(10px,1.1vw,15px)/1.15 system-ui;text-align:center;pointer-events:none;opacity:0;transition:opacity .17s}\n#kvHab .td-hab-mosaic .td-hab-social-note.td-hab-social-show{opacity:1}\n#kvHab .td-hab-mosaic .td-hab-social-note>b{color:#9857ba}\n@media(prefers-reduced-motion:reduce){#kvHab .td-hab-mosaic .kv-critter.td-hab-social,#kvHab .td-hab-mosaic .td-hab-social-note{transition:none!important;animation:none!important}}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-social-still{transition:none!important;animation:none!important}\n"+"\n#kvHab .td-hab-mosaic .kv-critter.td-hab-visiting:not(.dragging):not(.flee){animation:tdNeighborHabitatHop 1.85s ease-in-out}\n@keyframes tdNeighborHabitatHop{0%,100%{translate:0 0}45%{translate:0 -9px}63%{translate:0 -7px}}\n@media(prefers-reduced-motion:reduce){#kvHab .td-hab-mosaic .kv-critter.td-hab-visiting{animation:none}}\n"+"\n/* Habitat art and icons are part of the drag surface, not selectable copy. */\n#kvHab .td-hab-room-grid, #kvHab .td-hab-room-grid *{\n  -webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none;\n}\n#kvHab .td-hab-room-grid :is(img,svg){-webkit-user-drag:none}\n"+"\nhtml.td-pets-home .hp-pet,html.td-pets-home #kidView .td-stage-seat,html.td-pets-home #kidView .td-stage-bubble{display:none!important}\n#kvHab .td-hab-controls{display:flex;align-items:center;gap:.55em;flex-wrap:wrap;margin:.33em 0 .52em;color:#365278;font-size:.84em}\n#kvHab .td-hab-release{font:inherit;font-weight:800;border:1px solid #a2b7d6;border-radius:.45em;color:#284466;background:#e9f3ff;padding:.38em .62em;cursor:pointer}\n#td-pet-release-warning{box-sizing:border-box;width:min(26rem,calc(100vw - 2rem));border:2px solid #b7a6e5;border-radius:1rem;padding:1.15rem;background:#faf7ff;color:#252144;box-shadow:0 14px 45px #24204d75;font:inherit}\n#td-pet-release-warning::backdrop{background:#211d4380}\n#td-pet-release-warning h2{margin:0;font-size:1.32rem}\n#td-pet-release-warning .td-release-actions{display:flex;justify-content:flex-end;gap:.55rem;flex-wrap:wrap}\n#td-pet-release-warning button{font:inherit;font-weight:700;padding:.5em .75em;border:1px solid #a899d0;background:#fff;color:#312450;border-radius:.55em;cursor:pointer}\n#td-pet-release-warning .td-release-confirm{background:#6b3dc2;color:white;border-color:#6b3dc2}\n#kvDockPop .td-dock-live-countdown,#kvTimerBox .td-video-live-countdown{width:max-content;max-width:100%;padding:.18em .48em;border-radius:.55em;background:#eee4ff;color:#321b63;font-weight:850;font-variant-numeric:tabular-nums;white-space:nowrap}\n#kvTimerBox .td-timer-poster.td-timer-has-live img{visibility:hidden}\n#kvTimerBox .td-timer-poster.td-timer-has-live{background:linear-gradient(135deg,#eadbff,#f9e7ee)}\n#kvTimerBox .td-timer-poster.td-timer-has-live .td-timer-play-icon{margin-top:1.45em}\n#kvTimerBox .td-timer-poster.td-timer-has-live+.td-video-live-countdown{position:absolute;left:50%;top:21%;transform:translateX(-50%);font-size:clamp(1.15rem,4vw,2.15rem);pointer-events:none}\n#kvDockPop .td-dock-live-countdown[hidden],#kvTimerBox .td-video-live-countdown[hidden]{display:none!important}\n#kvDockPop .td-restore-pet-icon{display:inline-block;margin-right:.25em}\n@media(prefers-reduced-motion:no-preference){html:not(.td-lite-board) #kvDockPop[data-mode=pet] .td-restore-pet-icon{animation:td-pet-small-hop 2.9s ease-in-out infinite}}\n@keyframes td-pet-small-hop{0%,62%,100%{translate:0 0}77%{translate:0 -4px}89%{translate:0 0}}\n#td-pet-release-warning{max-height:calc(100vh - 2rem);overflow:auto}\n#kvHab .kv-habs:not(.td-hab-mosaic)>.kv-hab-layer{visibility:hidden}\n#kvHab .td-hab-mosaic .kv-critter:not(.dragging):not(.flee){transition:left 1.85s ease-in-out,top 1.85s ease-in-out}\n#kvHab .td-hab-room-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(8.1rem,100%),1fr))!important;column-gap:.62em;min-width:0}\n#kvHab .td-hab-room-grid.td-hab-mosaic{grid-template-columns:repeat(var(--td-mosaic-cols,2),minmax(0,1fr))!important;grid-auto-rows:10px;row-gap:4px;align-items:stretch}\n#kvHab .td-hab-mosaic-tile{grid-column:var(--td-mosaic-col)!important;grid-row:var(--td-mosaic-row)!important;box-sizing:border-box;align-self:end;justify-self:stretch;min-width:0!important;max-width:none!important;width:100%!important;height:calc(100% - .75em)!important;min-height:0!important;max-height:none!important;aspect-ratio:auto!important;margin:0!important}\n#kvHab .kv-hab-name{box-sizing:border-box;left:.27em!important;right:.27em!important;max-width:calc(100% - .54em)!important;min-width:0;width:auto!important;margin-inline:0!important;transform:none!important;translate:none!important;padding:.23em .27em;white-space:normal!important;word-break:normal!important;overflow-wrap:normal!important;hyphens:none;text-overflow:clip!important;text-align:center;line-height:1.14}\n#kvHab .td-book-icon{display:inline-grid;place-items:center;line-height:1;min-width:2.25em;min-height:2.15em}\n#td-pet-release-warning .td-book-pages{background:repeating-linear-gradient(#fff9e8 0 1.65em,#ecdcb4 1.65em calc(1.65em + 1px));padding:.6em .9em;margin:.65em 0 1em;border:1px solid #dbcba9;border-left:5px double #bb9561;border-radius:.55em;max-height:42vh;overflow:auto}\n#td-pet-release-warning .td-book-pages details{padding:.2em 0;color:#443458}\n#td-pet-release-warning .td-book-pages summary{cursor:pointer;font-weight:800}\n#td-pet-release-warning .td-book-pages ul{margin:.2em 0 .45em;padding-left:1.35em;font-style:italic}\n#td-pet-release-warning .td-farewell-progress{width:100%;height:.5em;display:block;margin:.3em 0 .45em;accent-color:#7648c3}\n#td-pet-release-warning .td-farewell-stage{height:5.6rem;position:relative;overflow:hidden;border-radius:.65em;margin:.38em 0;background:linear-gradient(#f8eeff 68%,#e6d9f7 69%);display:grid;place-items:center}\n#td-pet-release-warning .td-farewell-pet,#td-pet-release-warning .td-farewell-koda{position:absolute;bottom:.45rem;font-size:3rem;line-height:1.12}\n#td-pet-release-warning .td-farewell-pet :is(img,svg),#td-pet-release-warning .td-farewell-koda :is(img,svg){width:3.4rem;height:3.4rem;object-fit:contain}\n#td-pet-release-warning .td-farewell-koda{left:55%}\n#td-pet-release-warning .td-farewell-hug .td-farewell-pet{right:49%}\n#td-pet-release-warning .td-goodbye-name{display:inline-block;background:#ffe7a9;color:#49304b;border:1px solid #d9bb7d;border-radius:.45em;padding:.24em .55em;font:bold 1.12rem system-ui}\n#td-pet-release-warning .td-goodbye-stars{margin-left:.6em;color:#68488e;font-weight:750}\n#td-pet-release-warning .td-goodbye-quote{min-height:2.25em}\n@media(prefers-reduced-motion:no-preference){html:not(.td-lite-board) #td-pet-release-warning .td-farewell-pet{animation:td-farewell-walk 3.45s ease both}html:not(.td-lite-board) #td-pet-release-warning .td-farewell-hug .td-farewell-pet{animation:td-farewell-hug 4.2s ease both}}\n@keyframes td-farewell-walk{0%{transform:translateX(-13rem)}22%,70%{transform:translateX(0)}100%{transform:translateX(14rem)}}\n@keyframes td-farewell-hug{0%{transform:translateX(-12rem)}30%{transform:translateX(0)}49%,71%{transform:translateX(.8rem) rotate(12deg)}84%{transform:translateX(0)}100%{transform:translateX(16rem)}}\n#td-pet-release-warning.td-farewell-full{position:fixed;inset:0;margin:0;width:100vw;max-width:none;height:100vh;height:100dvh;max-height:none;box-sizing:border-box;border:0;border-radius:0;overflow:auto;padding:clamp(.55rem,1.45vw,1.5rem) clamp(.8rem,5vw,5.25rem);display:grid;grid-template-rows:auto auto minmax(7rem,1fr) auto auto auto auto;gap:clamp(.22rem,.62vh,.65rem);justify-items:center;align-items:center;color:#302354;background:radial-gradient(ellipse at 12% 6%,#ffe1ec,transparent 40%),radial-gradient(ellipse at 92% 12%,#c6edff,transparent 45%),linear-gradient(170deg,#f7f0ff,#fff7e6);font-family:ui-rounded,Arial Rounded MT Bold,Trebuchet MS,system-ui,sans-serif;text-align:center}\n#td-pet-release-warning .td-farewell-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.4rem 1.4rem;width:100%}\n#td-pet-release-warning.td-farewell-full h2{font-size:clamp(1.3rem,4.1vw,3.85rem);letter-spacing:-.025em;line-height:1.02;font-weight:950;color:#55339d}\n#td-pet-release-warning.td-farewell-full p{margin:0}\n#td-pet-release-warning .td-farewell-jar{border:2px solid #e6bf62;border-radius:999px;padding:.32em .75em;color:#503282;background:#fff4bc;font-weight:900;font-size:clamp(.85rem,1.7vw,1.35rem)}\n#td-pet-release-warning.td-farewell-full .td-farewell-stage{background:radial-gradient(ellipse at 50% 84%,#ffdb9d 0 30%,transparent 62%),linear-gradient(#c7dcff 0 55%,#c5a7ef 56%,#a08be1 100%);height:100%;min-height:7rem;width:100%;margin:0;border:3px solid #fff9;border-radius:clamp(.7rem,2.5vw,2rem);box-shadow:inset 0 0 0 2px #8c6ed16e,0 .35rem 1rem #62529735;isolation:isolate}\n#td-pet-release-warning.td-farewell-full[data-star-tier=grand] .td-farewell-stage{background:radial-gradient(ellipse at 50% 84%,#ffdb8d 0 38%,transparent 72%),linear-gradient(#7b5ac3,#f4a8c9)}\n#td-pet-release-warning.td-farewell-full .td-farewell-pet,#td-pet-release-warning.td-farewell-full .td-farewell-koda{bottom:6%;font-style:normal;font-size:clamp(3.6rem,12vw,12rem);font-size:clamp(3.3rem,min(12vw,21vh),12rem);filter:drop-shadow(0 .06em .04em #58428466);z-index:2}\n#td-pet-release-warning.td-farewell-full .td-farewell-pet :is(i,.ico){font-style:normal;font-size:inherit}\n#td-pet-release-warning.td-farewell-full :is(.td-farewell-pet,.td-farewell-koda) :is(img,svg){width:1em;height:1em;max-width:none;max-height:none;display:block;object-fit:contain}\n#td-pet-release-warning.td-farewell-full .td-farewell-hug .td-farewell-pet{right:51%}\n#td-pet-release-warning.td-farewell-full .td-farewell-koda{left:52%}\n#td-pet-release-warning .td-farewell-sparkles{position:absolute;inset:0;pointer-events:none;color:#fff8a6;text-shadow:0 0 .4em #faba3e,0 1px #be7c27;font-size:clamp(.85rem,2vw,2rem)}\n#td-pet-release-warning .td-farewell-sparkles span{position:absolute;left:var(--sx);top:var(--sy);font-size:var(--ss);line-height:1}\n#td-pet-release-warning .td-farewell-heart{position:absolute;left:50%;top:18%;transform:translateX(-50%);z-index:3;color:#ef5d97;font-size:clamp(2.5rem,8vw,7.5rem);text-shadow:.04em .04em #fff,-.025em -.025em #fff;pointer-events:none}\n#td-pet-release-warning.td-farewell-full .td-goodbye-quote{position:relative;width:min(95%,64rem);min-height:0;background:#fff;border:.09em solid #b293eb;border-radius:1em;box-shadow:0 .16em #af91d846;padding:.32em .72em;font-size:clamp(1.12rem,min(3.5vw,6.2vh),3.45rem);font-weight:900;line-height:1.13;color:#32215e}\n#td-pet-release-warning.td-farewell-full .td-goodbye-quote::before{content:'';position:absolute;left:50%;bottom:100%;border:.43em solid transparent;border-bottom-color:#b293eb;transform:translateX(-50%)}\n#td-pet-release-warning.td-farewell-full .td-goodbye-name{font-family:inherit;font-size:clamp(1.05rem,3.2vw,2.5rem);font-weight:950;border:2px solid #e5b75d}\n#td-pet-release-warning .td-farewell-score{display:flex;align-items:baseline;justify-content:center;flex-wrap:wrap;gap:.13em .7em;font-size:clamp(.85rem,1.9vw,1.65rem);line-height:1.08}\n#td-pet-release-warning .td-goodbye-tier{color:#5d379c}\n#td-pet-release-warning .td-goodbye-number{font-size:1.6em;color:#8b4f00;font-variant-numeric:tabular-nums}\n#td-pet-release-warning.td-farewell-full[data-star-tier=grand] .td-goodbye-number,#td-pet-release-warning.td-farewell-full[data-star-tier=bright] .td-goodbye-number{font-size:2em}\n#td-pet-release-warning.td-farewell-full .td-release-actions{width:100%;justify-content:center;align-items:center;gap:.48em 1em;font-size:clamp(.84rem,1.2vw,1.2rem)}\n#td-pet-release-warning.td-farewell-full .td-farewell-progress{width:min(32%,15rem);margin:0}\n@media(prefers-reduced-motion:no-preference){html:not(.td-lite-board) #td-pet-release-warning.td-farewell-full .td-farewell-pet{animation:td-goodbye-walk var(--td-goodbye-time,5s) ease both}html:not(.td-lite-board) #td-pet-release-warning.td-farewell-full .td-farewell-hug .td-farewell-pet{animation:td-goodbye-hug var(--td-goodbye-time,6.5s) ease both}html:not(.td-lite-board) #td-pet-release-warning.td-farewell-full .td-farewell-heart{animation:td-goodbye-heart var(--td-goodbye-time,6.5s) ease both}html:not(.td-lite-board) #td-pet-release-warning .td-farewell-sparkles span{animation:td-goodbye-sparkle 1.65s var(--sd) ease-in-out 2 both}}\n@media(prefers-reduced-motion:no-preference){html.td-lite-board #td-pet-release-warning.td-farewell-full .td-farewell-pet{animation:td-goodbye-walk var(--td-goodbye-time,5s) ease both}html.td-lite-board #td-pet-release-warning.td-farewell-full .td-farewell-hug .td-farewell-pet{animation:td-goodbye-hug var(--td-goodbye-time,6.5s) ease both}}\n@keyframes td-goodbye-walk{0%{transform:translateX(-55vw)}26%{transform:translateX(0)}39%{transform:translateY(-.13em) rotate(-7deg)}48%{transform:translateY(0) rotate(7deg)}56%,69%{transform:none}100%{transform:translateX(58vw)}}\n@keyframes td-goodbye-hug{0%{transform:translateX(-52vw)}26%{transform:none}46%,72%{transform:translateX(.38em) rotate(12deg)}79%{transform:none}100%{transform:translateX(66vw)}}\n@keyframes td-goodbye-heart{0%,37%,92%,100%{opacity:0;scale:.65}50%,78%{opacity:1;scale:1}}\n@keyframes td-goodbye-sparkle{0%,100%{opacity:.35;transform:scale(.72)}50%{opacity:1;transform:scale(1.19)}}\n#td-pet-release-warning.td-farewell-full{grid-template-rows:auto auto auto minmax(7rem,1fr) auto auto;background:radial-gradient(ellipse at 10% 4%,#fddce9 0,transparent 43%),radial-gradient(ellipse at 100% 8%,#cdeefd 0,transparent 48%),linear-gradient(162deg,#faf1ff,#fff9e9)}\n#td-pet-release-warning.td-farewell-full .td-farewell-header{width:100%;position:relative;justify-content:center;padding:.3em 0 .45em;border-bottom:2px dashed #d8bbe9}\n#td-pet-release-warning .td-farewell-masthead{width:100%;display:grid;justify-items:center;gap:.25rem}\n#td-pet-release-warning .td-farewell-ribbon{letter-spacing:.1em;text-transform:uppercase;color:#654489;background:#f6e4ff;border:1px solid #dbc1ed;border-radius:999px;padding:.32em .85em;font-weight:850;font-size:clamp(.68rem,1.25vw,1.02rem)}\n#td-pet-release-warning.td-farewell-full h2{color:#50308b;text-shadow:0 .06em #fff,0 .1em #ead9fa}\n#td-pet-release-warning .td-farewell-subhead{font-weight:750;color:#624b80;font-size:clamp(.86rem,1.55vw,1.25rem)}\n#td-pet-release-warning .td-farewell-jar{position:absolute;right:0;bottom:.62em;z-index:2}\n#td-pet-release-warning.td-farewell-full .td-farewell-stage{background:radial-gradient(ellipse at 50% 93%,#ffe0a0 0 31%,transparent 70%),radial-gradient(ellipse at 16% 3%,#fff9e8,transparent 40%),radial-gradient(ellipse at 86% 0%,#ffe1f4,transparent 39%),linear-gradient(153deg,#b9d9ff,#d1b8f4 59%,#a18bd9 60%);border:4px solid #fffb}\n#td-pet-release-warning.td-farewell-full .td-farewell-stage::before{content:'';position:absolute;inset:0;pointer-events:none;box-shadow:inset 1.2em 0 1em #8456ad52,inset -1.2em 0 1em #8456ad52,inset 0 .6em .45em #fffad8a0;background:radial-gradient(circle at 12% 14%,#fffaf0 0 .14em,transparent .18em),radial-gradient(circle at 27% 31%,#fffaf0 0 .11em,transparent .16em),radial-gradient(circle at 78% 24%,#fffaf0 0 .13em,transparent .18em),radial-gradient(circle at 89% 14%,#fffaf0 0 .16em,transparent .20em);z-index:0}\n#td-pet-release-warning.td-farewell-full .td-farewell-stage::after{content:'';position:absolute;left:4%;right:4%;bottom:2%;height:33%;border-radius:50%;border-bottom:.22em solid #efc97970;pointer-events:none;z-index:0}\n#td-pet-release-warning.td-farewell-full .td-farewell-pet{display:flex;flex-direction:column;align-items:center;gap:.02em;bottom:4%}\n#td-pet-release-warning.td-farewell-full .td-goodbye-name{white-space:normal;line-height:1.04;max-width:31vw;font-size:clamp(.95rem,2.7vw,2rem);box-shadow:0 .13em #b97d4f5e;text-align:center;filter:none}\n#td-pet-release-warning.td-farewell-full .td-goodbye-quote{z-index:2;margin-bottom:.42em;padding:.3em .68em}\n#td-pet-release-warning.td-farewell-full .td-goodbye-quote::before{top:100%;bottom:auto;border-top-color:#b293eb;border-bottom-color:transparent}\n@media(max-width:900px){#td-pet-release-warning .td-farewell-jar{position:static}#td-pet-release-warning.td-farewell-full .td-farewell-header{gap:.33em}}\n#td-pet-release-warning.td-farewell-full .td-farewell-header{background:linear-gradient(120deg,#e8e2ff,#f5e6ff 55%,#e4f5ff);border:1px solid #c9b4ee;border-bottom:2px solid #bfafe8;border-radius:clamp(.8rem,2vw,1.8rem);box-shadow:inset 0 .11em #fff8;padding:.35em .55em .48em}\n#td-pet-release-warning.td-farewell-full h2{color:#3d246d;text-shadow:none}\n#td-pet-release-warning.td-farewell-full .td-farewell-subhead{color:#574371}\n#td-pet-release-warning.td-farewell-full .td-farewell-jar{right:.55em}\n#td-pet-release-warning.td-farewell-full .td-farewell-koda{display:flex;flex-direction:column;align-items:center;gap:.02em;bottom:4%}\n#td-pet-release-warning.td-farewell-full .td-farewell-koda svg{overflow:visible}\n@media(prefers-reduced-motion:no-preference){\nhtml #td-pet-release-warning.td-farewell-full .td-farewell-hug .td-farewell-pet{animation:td-part-pet var(--td-goodbye-time,9.2s) ease both!important}\nhtml #td-pet-release-warning.td-farewell-full .td-farewell-koda{animation:td-part-koda var(--td-goodbye-time,9.2s) ease both!important}\nhtml #td-pet-release-warning.td-farewell-full .td-farewell-heart{animation:td-part-heart var(--td-goodbye-time,9.2s) ease both!important}\n}\n@keyframes td-part-pet{0%{transform:translateX(-52vw)}26%{transform:none}43%,59%{transform:translateX(.36em) rotate(11deg)}69%{transform:translateX(-.22em) translateY(-.10em)}76%{transform:translateX(-.4em)}100%{transform:translateX(-61vw)}}\n@keyframes td-part-koda{0%{transform:translateX(50vw)}26%{transform:none}43%,59%{transform:translateX(-.29em) rotate(-9deg)}69%{transform:translateX(.21em) rotate(5deg)}83%,100%{transform:translateX(.48em)}}\n@keyframes td-part-heart{0%,41%,76%,100%{opacity:0;transform:translateX(-50%) scale(.55)}48%,65%{opacity:1;transform:translateX(-50%) scale(1.12)}}\n#kidView .mm-ex .td-ex-extra-tools{display:inline-flex;align-items:center;gap:.25em;white-space:nowrap}\n#kidView .mm-ex .td-ex-tool{font-size:.71em;padding:.25em .46em}\n@media(max-width:680px){#kidView .mm-ex .td-ex-tool{font-size:.65em;padding:.24em .31em}}\n"+'</style><script>('+tdHabitatGlass.toString()+')();</'+'script></body>');
  if(html.includes('</body>'))html=html.replace('</body>',()=>'<style id="td-motion-polish">'+"/* Motion polish: prepared poses, planted contact and separate secondary motion.\n   This intentionally changes only decorative choreography; the schedule, countdown\n   and traffic-signal state keep their original clocks. */\n#kidView .td-global-sky-back .td-cloud-shape{animation-timing-function:cubic-bezier(.45,.05,.55,.95);animation-duration:calc(var(--td-cloud-period,30s) * 1.22)}\n#kidView>.td-global-sky-front .td-cloud-shape{animation-timing-function:cubic-bezier(.42,0,.58,1)}\n@keyframes tdCloudGlide{0%{transform:translate3d(-10%,1%,0)}40%{transform:translate3d(1%,-1%,0)}75%{transform:translate3d(14%,-2%,0)}100%{transform:translate3d(19%,-1%,0)}}\n@keyframes tdCloudBank{0%{transform:translate3d(-8%,1%,0)}55%{transform:translate3d(15%,-3%,0)}100%{transform:translate3d(32%,-5%,0)}}\n/* Slow breathing stays anchored at the feet; face and body proportions are stable. */\n#kidView .td-stage-pose,.hp-pet i,#kvHab .kv-critter .ico,.kv-pet-stage .kv-pet-ico{transform-origin:50% 94%}\n@keyframes tdPetBreathe{0%,100%{transform:scale(1)}45%{transform:scale(1.014,.99)}70%{transform:scale(1.005,1.002)}}\n@keyframes tdLibrarySteps{0%,50%,100%{transform:translateY(0) rotate(0)}24%{transform:translateY(-.13em) rotate(-2deg)}74%{transform:translateY(-.13em) rotate(2deg)}}\n#kidView .td-pet-stage .td-library-arriving .td-stage-pose,#kidView .td-pet-stage .td-library-leaving .td-stage-pose{animation:tdLibrarySteps .53s linear infinite!important}\n@keyframes tdLibraryEnter{0%{transform:translate(var(--td-library-walk-x),var(--td-library-walk-y));opacity:1;animation-timing-function:cubic-bezier(.2,.06,.55,1)}30%{transform:translate(var(--td-library-walk-x),var(--td-library-door-y,65%));animation-timing-function:cubic-bezier(.42,0,.45,1)}62%,74%{transform:translate(var(--td-library-side,60%),0)}94%,100%{transform:translate(0,0);opacity:1}}\n@keyframes tdLibraryLeave{0%,14%{transform:none;opacity:1;animation-timing-function:cubic-bezier(.45,0,.55,1)}32%{transform:translate(var(--td-library-side,60%),0);animation-timing-function:cubic-bezier(.4,0,.6,1)}62%{transform:translate(var(--td-library-walk-x),var(--td-library-door-y,65%));animation-timing-function:cubic-bezier(.3,.05,.65,1)}100%{transform:translate(var(--td-library-walk-x),var(--td-library-walk-y));opacity:1}}\n@keyframes tdLibrarySit{0%{transform:translateY(-.10em)}30%{transform:translateY(.02em) scale(1.02,.98)}68%{transform:translateY(.10em) scale(1.02,.92)}100%{transform:translateY(.08em) scaleY(.93)}}\n@keyframes tdLibraryStand{0%{transform:translateY(.08em) scaleY(.93)}26%{transform:translateY(.10em) scale(1.02,.92)}65%{transform:translateY(-.12em) scale(.99,1.02)}100%{transform:none}}\n@keyframes tdStageHop{0%,100%{transform:none}16%{transform:scale(1.03,.94)}48%{transform:translateY(-.38em) rotate(-2deg)}76%{transform:scale(1.02,.95)}91%{transform:scale(.99,1.01)}}\n#kidView .td-stage-bubble:not([hidden]){animation:tdMotionSpeech .22s cubic-bezier(.2,.75,.3,1) both}\n@keyframes tdMotionSpeech{0%{opacity:0;scale:.97}100%{opacity:1;scale:1}}\n#kidView .td-stage-card{transition:transform .30s cubic-bezier(.23,.76,.27,1),opacity .22s ease}\n#kidView .td-ex-vocab-feature,#kidView .td-ex-vocab-index>li{transition:background-color .16s ease,border-color .16s ease}\n#kidView .td-ex-vocab-feature>b,#kidView .td-ex-vocab-definition{overflow-wrap:anywhere}\n#kidView .td-ex-vocab-feature.td-motion-new> :is(b,.td-ex-vocab-definition,.td-ex-vocab-kicker){animation:tdMotionText .20s ease-out both}\n@keyframes tdMotionText{0%{opacity:.35;translate:0 2px}100%{opacity:1;translate:0 0}}\n#kidView .td-ex-poster-roll .td-ex-poster-paper{transform-origin:50% 0}\n#kidView .td-ex-poster[open] .td-ex-poster-roll .td-ex-poster-paper{animation:tdPosterSettle .29s ease-out both}\n@keyframes tdPosterSettle{0%{opacity:.7;scale:1 .985}70%{opacity:1;scale:1 1.006}100%{opacity:1;scale:1}}\n#kidView #kvDrill:not([hidden]) .kv-drill{animation:tdMotionDialog .20s cubic-bezier(.2,.7,.25,1) both}\n@keyframes tdMotionDialog{from{opacity:0;scale:.98;translate:0 5px}to{opacity:1;scale:1;translate:0 0}}\n/* Lamp states remain crisp and synchronized to the original four-second cue. */\n#kidView .ex-tl .ex-lamp,#kidView .ex-tl .ex-words{transition:color .14s ease,background-color .14s ease,opacity .14s ease}\n#kidView .kv-pet-stage.egg .kv-pet-ico{animation:tdEggAnticipate 5.8s ease-in-out infinite!important}\n@keyframes tdEggAnticipate{0%,68%,100%{transform:none}72%{transform:rotate(-4deg)}76%{transform:rotate(10deg)}80%{transform:rotate(-9deg)}84%{transform:rotate(6deg)}88%{transform:rotate(-3deg)}92%{transform:rotate(1deg)}96%{transform:none}}\n#kidView .kv-pet-stage.awake .kv-pet-ico{animation:tdPetQuietBreath 3.7s ease-in-out infinite}\n@keyframes tdPetQuietBreath{0%,100%{scale:1}48%{scale:1.018 .989}72%{scale:1.005 1}}\n#kvHab .kv-critter:not(.dragging):not(.flee):not(.hurt):not(.hi):not(.td-hab-play) .ico{animation:tdPetQuietBreath 4s ease-in-out infinite;animation-delay:var(--td-pet-phase,0s)}\n#kvHab .kv-critter.td-motion-walking:not(.dragging):not(.flee):not(.hurt):not(.hi):not(.td-hab-play) .ico{animation:tdHabWalk .55s linear infinite}\n@keyframes tdHabWalk{0%,50%,100%{translate:0 0;rotate:0deg}25%{translate:0 -3px;rotate:-2deg}75%{translate:0 -3px;rotate:2deg}}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-social:not(.dragging):not(.flee){transition-timing-function:cubic-bezier(.35,.12,.6,1)}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-play[data-td-hab-partner=\"1\"]{animation-delay:.16s}\n#kvHab .td-hab-mosaic .kv-critter.td-hab-play[data-td-hab-scene=\"follow\"][data-td-hab-partner=\"1\"]{animation-delay:.36s}\n@keyframes tdHabPlayHop{0%,100%{translate:0 0}15%{translate:0 1px}45%{translate:0 -7px}73%{translate:0 0}85%{translate:0 1px}}\n@keyframes tdNeighborHabitatHop{0%,100%{translate:0 0}12%{translate:0 1px}42%{translate:0 -8px}63%{translate:0 -5px}85%{translate:0 1px}}\n/* Keep props/appendages independent of the body and stop movement as the animal settles. */\n@keyframes hpBob{0%,50%,100%{translate:0 0;rotate:0deg}25%{translate:0 -3px;rotate:-2deg}75%{translate:0 -3px;rotate:2deg}}\n@keyframes hpBreathe{0%,100%{scale:1}45%{scale:1.018 .987}72%{scale:1.005 1}}\n@keyframes hpJump{0%,100%{translate:0 0;scale:1}14%{scale:1.06 .91}50%{translate:0 -21px;scale:.98 1.03}77%{translate:0 -2px;scale:1.02 .95}90%{translate:0 0;scale:.99 1.01}}\n@keyframes hpSquish{0%{scale:1.07 .9}54%{scale:.985 1.025}100%{scale:1}}\n@keyframes hpStretch{0%,100%{scale:1}40%{scale:1.10 .92}70%{scale:.98 1.02}}\n@keyframes hkTrot{0%,50%,100%{translate:0 0}25%,75%{translate:0 -2px}}\n@keyframes hkHop{0%,100%{translate:0 0}12%{translate:0 1px}42%{translate:0 -21px}74%{translate:0 0}85%{translate:0 1px}}\n@keyframes hkBreathe{0%,100%{scale:1}48%{scale:1.015 .989}76%{scale:1.004 1}}\n#husky.walking .hk-body,#husky.walking .hk-leg-a,#husky.walking .hk-leg-b,#husky.running .hk-body,#husky.running .hk-leg-a,#husky.running .hk-leg-b{animation-duration:var(--td-gait,.36s)}\n#husky.walking .hk-tail,#husky.running .hk-tail{animation-delay:-.12s}\n#husky:not(.walking):not(.running):not(.hopping):not(.happy):not(.sleeping):not(.howl) .hk-eye-open{animation:tdKodaBlink 7.3s ease-out infinite;transform-box:fill-box;transform-origin:center}\n@keyframes tdKodaBlink{0%,91%,95%,100%{scale:1}93%{scale:1 .17}}\nbody>.hk-cam .hk-cam-say{z-index:2}\nbody>.hk-cam.on .hk-dog{transition-timing-function:cubic-bezier(.21,.75,.27,1)}\n/* Hidden tabs and sleeping browser animations don't consume compositing cycles.\n   No countdown or actual timing state is changed. */\nhtml.tab-hidden :is(.hk-dog,.hp-pet,.hk-critter,.hk-cam,#kidView .kv-pet-stage,#kidView .td-pet-stage,#kvHab,#kidView .td-global-sky,#kidView .td-board-sky,#wxFx) *,\nhtml.tab-hidden :is(.hk-critter,.hk-heart,.hp-pet,#wxFx i){animation-play-state:paused!important}\nhtml.td-lite-board :is(.td-motion-new,.td-stage-bubble,.kv-drill,.td-ex-poster-paper){animation:none!important}\n@media (prefers-reduced-motion:reduce){\n #kidView .td-stage-bubble,#kidView .td-ex-vocab-feature.td-motion-new>*,#kidView #kvDrill .kv-drill,#kidView .td-ex-poster-roll .td-ex-poster-paper,#husky .hk-eye-open{animation:none!important}\n #kvHab .kv-critter:not(.td-hab-visiting):not(.td-hab-play) .ico{animation:none!important}\n}\n.hp-pet.walk i,.hp-pet.climb i{animation-duration:var(--td-gait,.46s)}\n#kvHab .kv-critter.td-motion-walking:not(.dragging):not(.flee):not(.hurt):not(.td-hab-social){transition-duration:var(--td-trip,2.4s)}\n/* Farewells are timed stories: arrive and pause, react, hold the hug/contact,\n   then shift weight before leaving. Preserve the original stage and star counts. */\n@keyframes td-goodbye-walk{0%{transform:translateX(-55vw);animation-timing-function:cubic-bezier(.2,.1,.5,1)}26%,32%{transform:none}39%{transform:translateY(-.10em) rotate(-3deg)}48%{transform:translateY(0) rotate(2deg)}56%,69%{transform:none}74%{transform:translateX(-.06em)}100%{transform:translateX(66vw)}}\n@keyframes td-part-pet{0%{transform:translateX(-52vw);animation-timing-function:cubic-bezier(.3,.05,.5,1)}26%,35%{transform:none}43%,59%{transform:translateX(.36em) rotate(9deg)}69%{transform:translateX(-.22em) translateY(-.07em)}76%{transform:translateX(-.4em)}100%{transform:translateX(66vw)}}\n@keyframes td-part-koda{0%{transform:translateX(50vw);animation-timing-function:cubic-bezier(.3,.05,.5,1)}26%,35%{transform:none}43%,59%{transform:translateX(-.29em) rotate(-8deg)}69%{transform:translateX(.21em) rotate(4deg)}83%,100%{transform:translateX(.48em)}}\nhtml.tab-hidden #td-pet-release-warning *{animation-play-state:paused!important}\n"+'</style></body>');
  return html;
}
function tdMathMaterials(){
  return {
  "U5": {
    "title": "Fraction computation",
    "items": [
      [
        "Teacher plan",
        "libfile_fb14427494e48191ad3ae60068b3a828"
      ],
      [
        "Classroom practice booklet",
        "libfile_5243d9bc03308191b9a13f42e669c684"
      ],
      [
        "Classroom practice answer key",
        "libfile_ec8f77b3d3ec8191999d6fcb22950641"
      ],
      [
        "Homework booklet",
        "libfile_5470edae42b08191ad4bbd354cd032ee"
      ],
      [
        "Homework answer key",
        "libfile_83738c757f3081918434b119aaca062a"
      ]
    ]
  },
  "U6": {
    "title": "Multiplication & division",
    "items": [
      [
        "Multiplication homework booklet",
        "libfile_7699da94ff5c8191ab34a9546956d14e"
      ],
      [
        "Multiplication homework answer key",
        "libfile_dce1353a32088191ac3b0d87d5d6bbd6"
      ],
      [
        "Division homework booklet",
        "libfile_0043308922f48191a562e8ee6e51da18"
      ],
      [
        "Division homework answer key",
        "libfile_ab6f91c329208191b7a2c39a0cf50176"
      ]
    ]
  },
  "U7": {
    "title": "Problem Solvers at Work",
    "items": [
      [
        "Homework booklet",
        "libfile_6ac6b4d6594481918d874e0a97f22974"
      ]
    ]
  }
};
}
// Runs only inside the unlocked Teacher Desk view. Does not send or publish drafts.
function installClassNewsletter(getAppState) {
  'use strict';
  const CAL='https://www.nnschools.org/calendars/cal-current.pdf';
  const MENU='https://www.nn.k12.va.us/cns/menus/';
  const KEY='td-class-newsletter-v1';
  const STARS_KEY='td-class-newsletter-star-queue-v1';
  const STAR_COUNT_KEY='td-class-newsletter-star-confirmed-count-v1';
  const FOOT='Prepared with help from ChatGPT.';
  const DOJO='Please check ClassDojo daily for class updates.';
  const isDojoReminder=s=>/class\s*dojo/i.test(s)&&/\b(?:daily|every day|each day)\b/i.test(s)&&/\b(?:check|look|open|read)\b/i.test(s);
  const SUB={reading:'Reading',writing:'Writing',va:'Virginia Studies',math:'Math'};
  const events=[
    ['2026-12-21','2027-01-01','Winter Break: no school',true],
    ['2027-01-04','2027-01-04','Teacher planning day: no school for students',true],
    ['2027-01-05','2027-01-05','Students return to school'],
    ['2027-01-18','2027-01-18','Martin Luther King Jr. Day: no school',true],
    ['2027-01-25','2027-01-26','Teacher workday and professional development: no school for students',true],
    ['2027-02-02','2027-02-02','Second-quarter report cards issued'],
    ['2027-02-15','2027-02-15','Presidents’ Day: no school',true],
    ['2027-03-05','2027-03-05','Half day for students; family conferences'],
    ['2027-04-02','2027-04-02','Half day for students'],
    ['2027-04-05','2027-04-09','Spring Break: no school',true],
    ['2027-04-12','2027-04-12','Teacher planning day: no school for students',true],
    ['2027-04-20','2027-04-20','Third-quarter report cards issued'],
    ['2027-05-28','2027-05-28','Half day for students'],
    ['2027-05-31','2027-05-31','Memorial Day: no school',true],
    ['2027-06-04','2027-06-04','Early dismissal'],
    ['2027-06-07','2027-06-07','Early dismissal'],
    ['2027-06-08','2027-06-08','Last student day; early dismissal'],
  ];
  const quarters=[
    [1,'2026-11-02','2026-11-11'],[2,'2027-01-22','2027-02-02'],
    [3,'2027-04-02','2027-04-20'],[4,'2027-06-08','2027-06-08'],
  ];
  function quarterLine(start){
    if(start<'2026-08-24'||start>'2027-06-08')return 'Check the NNPS school calendar for quarter-end and report card dates.';
    const q=quarters.find(([,end,report])=>start<=report);
    if(!q)return 'Check the NNPS school calendar for quarter-end and report card dates.';
    const [n,end,report]=q;
    return 'Quarter '+n+(start>end?' ended ':' ends ')+date(end)+'; report cards '+date(report)+'.';
  }
  const refs={
    math:'https://www.doe.virginia.gov/home/showpublisheddocument/54582/639136644090500000',
    reading:'https://www.doe.virginia.gov/home/showpublisheddocument/59575/638757302851330000',
    va:'https://www.doe.virginia.gov/teaching-learning-assessment/k-12-standards-instruction/history-and-social-science/standards-of-learning',
  };
  // Family-friendly adaptations of Teacher Desk’s uploaded materials and the linked VDOE guides.
  // Add a reviewed unit/standard here; never match a family activity to an unrelated lesson.
  const ideas=[
    {key:'math',match:/fraction|4\.CE\.3/i,source:'Grade 4 Unit 5 Math Moments At Home + VDOE 4.CE.3',say:'Cut a snack into equal fourths. Ask: “If we set out three pieces, what fraction is that?” Have your child draw or explain how they know.'},
    {key:'math',match:/multiplication|multiply|area model|4\.CE\.2/i,source:'Grade 4 Math Unit 6: Multiply, Divide, and Conquer! + VDOE 4.CE.2',say:'Draw a 6-by-14 rectangle on paper. Split 14 into 10 and 4, find the two smaller products, and explain why adding them gives the total.'},
    {key:'math',match:/divis|divid/i,source:'Grade 4 Math Unit 6: Multiply, Divide, and Conquer! + VDOE 4.CE.2',say:'Share 26 objects among four equal groups. Have your child explain what the leftover objects mean and check the result using multiplication.'},
    {key:'reading',match:/point.of.view|4\.RL\.2\.D/i,source:'Grade 4 Unit 4 Week 1 Benchmark Curriculum Enhancement Guide + VDOE 4.RL.2.D',say:'Read a short story together. Ask who is telling it and which words give that away. Retell a moment as one character using “I,” then as an outside narrator.'},
    {key:'reading',match:/genre|4\.RL\.2\.B/i,source:'Grade 4 Unit 4 Week 1 Benchmark Curriculum Enhancement Guide + VDOE 4.RL.2.B',say:'Compare a short poem and a story. Ask your child to point out one clue in each that tells you what kind of text it is.'},
    {key:'reading',match:/meaning|context clue|4\.RV\.1\.H/i,source:'VDOE Grade 4 English Instructional Guide: Vocabulary',say:'Pause at an unfamiliar word while reading. Ask your child what it might mean and which words nearby helped them figure it out.'},
    {key:'va',match:/civil war|VS\.7\b/i,source:'Uploaded Virginia Studies Unit 7 guide + VDOE Virginia Studies standards',say:'Ask your child to show you one event from their Civil War notes. Put it on a simple timeline and ask what happened before or after it and how they know.'},
  ];
  const clean=x=>String(x??'').replace(/<[^>]*>/g,' ').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
  const daysOf=a=>Array.isArray(a)?a:[];
  const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  function today() {const p=Object.fromEntries(fmt.formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
  const day=k=>new Date(k+'T12:00:00Z');
  function add(k,n){const d=day(k);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
  function monday(k){return add(k,-((day(k).getUTCDay()+6)%7));}
  function date(k,opts={month:'short',day:'numeric'}){return new Intl.DateTimeFormat('en-US',{timeZone:'UTC',...opts}).format(day(k));}
  const short=k=>date(k,{weekday:'short',month:'short',day:'numeric'});
  const long=k=>date(k,{month:'long',day:'numeric',year:'numeric'});
  const range=(a,b)=>a===b?long(a):long(a)+' – '+long(b);
  const closed=k=>events.some(e=>e[3]&&e[0]<=k&&e[1]>=k);
  const distinct=a=>[...new Set(a.filter(Boolean))];
  const assessment=/\b(?:assessments?|quizzes?|quiz|tests?|checkpoint)\b/i;
  const excluded=/\b(?:review|practice|prep|make.up|staff|MTSS|VTSS|pre[- ]?test|exit ticket)\b/i;
  const testText=t=>assessment.test(t)&&!excluded.test(t)&&!/\b(?:no (?:math |va studies |virginia studies )?(?:test|quiz|assessment)|cancell?ed|postponed)\b/i.test(t);
  const subjectOf=t=>/\b(?:va\.?\s*studies|virginia studies|social studies|vstudies|vs\.\d+)\b/i.test(t)?'va':/\bmath(?:ematics)?\b/i.test(t)?'math':/\breading\b/i.test(t)?'reading':/\bwriting\b/i.test(t)?'writing':'';
  const unitOf=t=>t.match(/\bunit\s+(\d+)\b/i)?.[1];
  const isTest=t=>/\b(?:tests?|assessments?)\b/i.test(t)&&!/\b(?:quiz|quizzes|checkpoint|formative|quick check)\b/i.test(t);
  function dayAssessments(d){
    const results=[];
    const add=(key,title)=>{title=clean(title);if(testText(title))results.push({key:SUB[key]?key:subjectOf(title),title});};
    for(const sub of daysOf(d.subs))add(sub.key,sub.what);
    for(const row of daysOf(d.rows)){
      const title=clean(row.name);
      const note=clean(row.note);
      if(testText(title))add(row.subj,title);
      else if(note.length<=125&&testText(note)&&!/\b(?:tomorrow|next week|study|prepare|upcoming)\b/i.test(note))add(row.subj,note);
    }
    for(const row of daysOf(d.wk)){
      const title=clean(row.t);
      if(row.ico==='💯'||subjectOf(title))add('',title);
    }
    // Prefer subject-tagged lesson/schedule data to an unlabeled duplicate in the weekly badges.
    const seen=[];
    for(const a of results){
      const sig=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
      const matches=seen.filter(b=>{
        if(a.key&&b.key&&a.key!==b.key)return false;
        if(isTest(a.title)!==isTest(b.title))return false;
        const x=sig(a.title),y=sig(b.title);
        return x===y||x.includes(y)||y.includes(x)||(unitOf(a.title)&&unitOf(a.title)===unitOf(b.title)&&isTest(a.title));
      });
      if(matches.length===1){if(!matches[0].key&&a.key)matches[0].key=a.key;continue;}
      if(matches.length>1&&!a.key)continue;
      seen.push(a);
    }
    return seen;
  }
  // Look back exactly one school week. A plan is a lead, never proof the event happened.
  function celebrationIdeas(start,plan){
    const found=new Map();
    for(let i=-7;i<=-3;i++){
      const k=add(start,i),d=plan?.days?.[k];
      if(!d||d.closed||closed(k)||k>today())continue;
      for(const c of [...daysOf(d.wk).map(r=>r.t),...daysOf(d.rows).map(r=>r.name)]){
        const v=clean(c);
        if(!v||v.length>100||!/\b(?:celebrat\w*|spirit (?:day|week)|assembl(?:y|ies)|field trip|fun friday|class party|holiday (?:program|party|concert)|reward (?:day|party)|pajama day|read[- ]a[- ]thon|schoolwide event)\b/i.test(v))continue;
        if(/\b(?:cancel\w*|postpon\w*|possible|tentative|practice|rehearsal|prep\w*|sign-up|permission slip)\b/i.test(v))continue;
        if(!found.has(v.toLowerCase()))found.set(v.toLowerCase(),{v,k});
      }
    }
    return [...found.values()].slice(0,8).map(({v,k})=>short(k)+': '+v);
  }
  function make(start,plan,star,celebrations=[]) {
    const dates=Array.from({length:5},(_,i)=>add(start,i)), end=dates[4];
    const tests=[], lunches=[], warning=[], groups={}, home=[], sources=[], assessments=[];
    let seen=0,school=0;
    for(const k of dates){
      const d=plan?.days?.[k];
      if(closed(k)||d?.closed) continue;
      school++;
      if(!d) continue;
      seen++;
      const listedLunch=daysOf(d.lunch);
      const lunch=distinct((listedLunch.length?listedLunch:typeof tdLunchData!=='undefined'?tdLunchData.get(k):[]).map(clean));
      if(lunch.length) lunches.push(short(k)+': '+lunch.join(', ')+'.');
      for(const a of dayAssessments(d))assessments.push({...a,day:k});
      for(const s of daysOf(d.subs)){
        const topic=clean(s.what);
        if(!SUB[s.key])continue;
        if(testText(topic))continue;
        const key=s.key, target=clean(s.target).replace(/^(?:I (?:will be able to|can)|Today (?:I|we) will)\s+/i,'');
        const standards=daysOf(s.std).map(x=>clean(x?.code));
        const bits=topic.split('·').map(clean).filter(x=>x&&!/^(?:Unit \d+|Week \d+|Day \d+)(?: \(.*\)| of \d+)?$/i.test(x));
        const detail=daysOf(s.std).filter(x=>!/^VS\./.test(x.code??'')).map(x=>clean(x.text).replace(/\.$/,''));
        const heading=bits.join(' · ');
        const signal=[topic,target,detail.join(' '),standards.join(' ')].join(' ');
        const o=(groups[key]??={label:SUB[key],titles:[],targets:[],signals:[]});
        if(heading&&!excluded.test(heading))o.titles.push(heading);
        if(target&&target.length<220)o.targets.push(target);
        else if(key==='reading'||key==='writing')o.targets.push(...detail.filter(x=>x.length<155));
        o.signals.push(signal);
      }
    }
    for(const [key,index,label] of [['math',3,'Math'],['va',4,'VA Studies']]){
      const k=dates[index],d=plan?.days?.[k];
      if(closed(k)||d?.closed||assessments.some(a=>a.key===key&&(isTest(a.title)||/quiz/i.test(a.title))))continue;
      // Don't publish a guess if a test is listed without an identifiable subject.
      const unknown=assessments.some(a=>!a.key&&isTest(a.title));
      if(unknown){
        if(school)warning.push('Confirm the '+label+' quiz: a listed test has no subject.');
        continue;
      }
      if(school&&(!d||seen<school))warning.push('Check the '+label+' quiz before posting: some lesson plans are missing.');
      assessments.push({key,day:k,title:label+' quiz'});
    }
    assessments.sort((a,b)=>a.day.localeCompare(b.day));
    for(const a of assessments){
      const label=a.key==='va'?'VA Studies':SUB[a.key];
      const title=a.title.replace(/\.$/,'');
      tests.push(short(a.day)+': '+(label&&subjectOf(title)!==a.key?label+' • ':'')+title+'.');
    }
    if(school&&!seen)warning.push('No shared daily plans for this week. Add missing details before posting.');
    else if(seen<school)warning.push('Some school days have no shared plans; confirm tests and skills.');
    if(school&&lunches.length<school)warning.push('Lunch was not listed for every school day. Use the district menu link to check.');
    if(!star)warning.push('Add a classwide Star Jar achievement if you have one to share.');
    for(const [key,g] of Object.entries(groups)){
      const picks=ideas.filter(i=>i.key===key&&g.signals.some(s=>i.match.test(s))).slice(0,1);
      for(const i of picks){home.push(g.label+': '+i.say);sources.push(i.source);}
      if(!picks.length)warning.push('No reviewed at-home activity matched '+g.label+'; add one from its guide if needed.');
    }
    const upcoming=events.filter(e=>e[1]>=start&&e[0]<=add(end,14)&&!e[2].includes('report cards issued')).map(e=>range(e[0],e[1])+': '+e[2]+'.');
    const skills=Object.values(groups).map(g=>{
      const h=distinct(g.titles).slice(0,2), t=distinct(g.targets).slice(0,2);
      return h.length||t.length?g.label+': '+[h.join('; '),t.join('; ')].filter(Boolean).join('. ').replace(/\.$/,'')+'.':'';
    }).filter(Boolean);
    const sections=[
      ['📚 Learning',school?[...skills,...(home.length?['Try it at home',...home]:[])]:[]],
      ['📝 Tests & quizzes',school?(tests.length?tests:['No tests or quizzes are listed in the plan yet.']):['No tests or quizzes this week.']],
      ['⭐ Classroom spotlight',[...(star?['Star Jar',star]:[]),...(celebrations.length?['Class celebrations',...celebrations]:[])]],
      ['🗓 School notes',['Quarter update',quarterLine(start),DOJO,...(upcoming.length?['Important dates',...upcoming]:[]),'School lunch',...(school?[...lunches,...(lunches.length<school?['See the NNPS school menu: '+MENU]:[])]:['No school lunch this week.'])]],
    ];
    const out=['Ms. Saunders’s Fourth Grade Newsletter','Week of '+range(start,end),'','Hi families!'];
    if(!school)out.push('','There is no school this week. The return date is listed below.');
    for(const [title,items] of sections)if(items.length)out.push('',title,...items);
    out.push('','Thank you,','Ms. Saunders','',FOOT);
    return {draft:out.join('\n'),warning,sources:distinct(sources),coverage:seen,school,celebrationIdeas:celebrationIdeas(start,plan)};
  }
  function b64(s){return Uint8Array.from(atob(s),x=>x.charCodeAt(0));}
  async function fetchPlan(pass) {
    let raw; const enc=new TextEncoder();
    if(pass){
      const base=await crypto.subtle.importKey('raw',enc.encode(pass.trim().toLowerCase()),'PBKDF2',false,['deriveBits']);
      raw=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('teacher-desk-team-v1'),iterations:250000},base,256));
    } else {
      const saved=localStorage.getItem('tv-team-key');
      if(!saved)throw new Error('Open and unlock Team Plans once on this browser, or use the Team Plans passcode here.');
      raw=b64(saved);
    }
    const hash=await crypto.subtle.digest('SHA-256',new Uint8Array([...raw,...enc.encode('/team')]));
    const id=[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
    const base=localStorage.getItem('td-sync-url')||'https://teacher-desk-720bc-default-rtdb.firebaseio.com';
    if(new URL(base).origin!=='https://teacher-desk-720bc-default-rtdb.firebaseio.com')throw new Error('The Team Plans source changed. No data was read.');
    const response=await fetch(base+'/td/'+id+'.json',{cache:'no-store'});
    if(!response.ok)throw new Error('Team Plans is temporarily unavailable.');
    const d=await response.json();
    if(!d?.c)throw new Error('Could not open Team Plans. Check the Team Plans passcode.');
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
    const a=b64(d.c), data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:a.slice(0,12)},key,a.slice(12))));
    if(!data.days||typeof data.days!=='object')throw new Error('Team Plans has no shared days yet.');
    if(pass)try{localStorage.setItem('tv-team-key',btoa(String.fromCharCode(...raw)));}catch(_){}
    return data;
  }

function classroomNewsletterPDF(draft, fallbackDate, payload={}) {
  const W=612,H=792,L=36,R=576, BODY=11.15, LH=14.2, G=12;
  const colors={paper:'#FFF8E9',white:'#FFFFFF',ink:'#102137',body:'#18273B',muted:'#405266',accent:'#245E89',border:'#CDBFA8',wash:'#E4F3FD',soft:'#F9E3ED',small:'#AED8F5'};
  const fonts=[[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
  const pages=[];
  let P,y;
  const rgb=c=>[1,3,5].map(i=>(parseInt(c.slice(i,i+2),16)/255).toFixed(4)).join(' ');
  const num=n=>Number(n.toFixed(3));
  const cp={8216:145,8217:146,8220:147,8221:148,8211:150,8212:151,8226:149,8230:133,8364:128,8482:153,338:140,339:156,352:138,353:154,376:159,381:142,382:158};
  const bytes=s=>Array.from(s.normalize('NFC').replace(/×/g,'\u00d7')).map(ch=>{const a=ch.codePointAt(0);return cp[a]??(a>=32&&a<=255?a:63);});
  const esc=s=>bytes(s).map(a=>(a<32||a>=127||a===40||a===41||a===92)?'\\'+a.toString(8).padStart(3,'0'):String.fromCharCode(a)).join('');
  function width(s,size,bold=false){return bytes(s).reduce((n,k)=>n+(fonts[bold?1:0][k-32]||600),0)*size/1000;}
  function text(s,x,baseline,size=BODY,bold=false,c=colors.body){P.ops.push('BT /'+(bold?'F2':'F1')+' '+num(size)+' Tf '+rgb(c)+' rg 1 0 0 1 '+num(x)+' '+num(H-baseline)+' Tm ('+esc(s)+') Tj ET');}
  function display(s,x,baseline,size,c=colors.ink){P.ops.push('BT /F3 '+num(size)+' Tf '+rgb(c)+' rg 1 0 0 1 '+num(x)+' '+num(H-baseline)+' Tm ('+esc(s)+') Tj ET');}
  function rounded(x,t,w,h,r,fill){
    r=Math.min(r,w/2,h/2);const k=r*.55228475,b=t+h,e=x+w;
    const pts=[[x+r,t,'m'],[e-r,t,'l'],[e-r+k,t,e,t+r-k,e,t+r,'c'],[e,b-r,'l'],[e,b-r+k,e-r+k,b,e-r,b,'c'],[x+r,b,'l'],[x+r-k,b,x,b-r+k,x,b-r,'c'],[x,t+r,'l'],[x,t+r-k,x+r-k,t,x+r,t,'c']];
    P.ops.push(rgb(fill)+' rg '+pts.map(([...a])=>{const op=a.pop();return a.map((v,i)=>num(i%2?H-v:v)).join(' ')+' '+op;}).join(' ')+' f');
  }
  function rect(x,top,w,h,fill,border){P.ops.push(rgb(fill)+' rg '+(border?rgb(border)+' RG 0.7 w ':'')+[x,H-top-h,w,h].map(num).join(' ')+' re '+(border?'B':'f'));}
  function line(x,t,x2,c){P.ops.push(rgb(c)+' RG 0.7 w '+x+' '+(H-t)+' m '+x2+' '+(H-t)+' l S');}
  function wrap(s,w,size=BODY,bold=false){
    const lines=[];let row='';
    for(const token of s.trim().split(/\s+/).filter(Boolean)){
      if(width((row?row+' ':'')+token,size,bold)<=w){row+=(row?' ':'')+token;continue;}
      if(row){lines.push(row);row='';}
      if(width(token,size,bold)<=w){row=token;continue;}
      for(const ch of Array.from(token)){if(row&&width(row+ch,size,bold)>w){lines.push(row);row='';}row+=ch;}
    }
    if(row)lines.push(row);return lines;
  }
  const visible=s=>s.replace(/^[^\p{L}\p{N}]+/u,'').trim();
  const normalized=s=>visible(s).toLowerCase().replace(/[.:]+$/,'');
  const sections=[
    {title:'Learning',label:'THE BIG STORY',rows:[],tone:'#E1F0FC',accent:'#265E8B',badge:'#A8D5F5'},
    {title:'Tests & quizzes',label:'SAVE THESE DATES',rows:[],tone:'#FFF0C1',accent:'#71400C',badge:'#F9D272'},
    {title:'Classroom spotlight',label:'CLASSROOM SPOTLIGHT',rows:[],tone:'#FFE0ED',accent:'#81334F',badge:'#F79BC0'},
    {title:'School notes',label:'THE FAMILY BULLETIN',rows:[],tone:'#DFEFDA',accent:'#275D44',badge:'#ACD8A4'},
  ];
  const aliases={
    'learning':[0],'what we’re learning':[0],'what we\'re learning':[0],'skills we’re learning':[0],'try it at home':[0,'Try it at home'],
    'tests & quizzes':[1],'tests and quizzes':[1],'classroom spotlight':[2],'star jar':[2],'class celebrations':[2,'Class celebrations'],
    'school notes':[3],'quarter update':[3,'Quarter update'],'important dates':[3,'Important dates'],'school lunch':[3,'School lunch']
  };
  let title="Ms. Saunders’s Fourth Grade Newsletter",date=fallbackDate||'',intro=[],sign=[];
  const source=String(draft).replace(/\r/g,'').split('\n');
  if(source[0]?.trim())title=visible(source.shift());
  if(/^week of\b/i.test(source[0]??''))date=source.shift().trim();
  let current=intro;
  for(const raw of source){
    const t=raw.trim();if(!t)continue;
    if(/^Prepared with help from ChatGPT\.?$/i.test(t))continue;
    if(/^thank you,?$/i.test(t)){current=sign;current.push(t);continue;}
    const key=normalized(t),hit=Object.hasOwn(aliases,key)?aliases[key]:null;
    if(hit){current=sections[hit[0]].rows;if(hit[1])current.push({sub:hit[1]});}
    else current.push(t);
  }
  if(payload.quarter&&!sections[3].rows.some(r=>typeof r==='string'&&(/^Quarter\s+[1-4]\s+end/i.test(r)||r===payload.quarter))){
    const i=sections[3].rows.findIndex(r=>r?.sub==='Quarter update');
    if(i>=0)sections[3].rows.splice(i+1,0,payload.quarter);
    else sections[3].rows.unshift({sub:'Quarter update'},payload.quarter);
  }
  // Keep a standing reminder even when printing a saved draft from before it was added.
  const noteRows=sections[3].rows;
  if(!noteRows.some(r=>typeof r==='string'&&isDojoReminder(r))){
    const i=noteRows.findIndex(r=>r?.sub==='Quarter update');
    const at=i<0?0:Math.min(noteRows.length,i+1+(typeof noteRows[i+1]==='string'?1:0));
    noteRows.splice(at,0,DOJO);
  }
  const jar=payload.jar?.hex&&/^[0-9A-F]+$/i.test(payload.jar.hex)?payload.jar:null;
  const isTally=s=>/^Our class Star Jar has \d+ of \d+ stars?\.?$/i.test(s)||/^Star Jar (?:total|tally)\s*:/i.test(s);
  const celebrationIndex=sections[2].rows.findIndex(r=>r?.sub==='Class celebrations');
  const celebrations=celebrationIndex<0?[]:sections[2].rows.splice(celebrationIndex+1).filter(r=>typeof r==='string');
  if(celebrationIndex>=0)sections[2].rows.splice(celebrationIndex);
  const recorded=featuredStarReasons(sections[2].rows);
  sections[2].rows=sections[2].rows.filter(r=>typeof r==='string'&&isTally(r));
  if(jar||payload.preview)sections[2].rows.unshift({spotImage:true});
  if(recorded.length)sections[2].rows.push({sub:'Star Jar: New shout-outs'},...recorded.map(r=>({bubble:starReasonLabel(r)})));
  else if(!celebrations.length&&!sections[2].rows.some(r=>typeof r==='string'))sections[2].rows.push('No Star Jar update this week.');
  if(celebrations.length)sections[2].rows.push({sub:'Class celebrations'},...celebrations.map(v=>({celebrate:v})));
  function poly(points,fill){
    const parts=points.map(([x,y],i)=>num(x)+' '+num(H-y)+(i?' l':' m')).join(' ');
    P.ops.push(rgb(fill)+' rg '+parts+' h f');
  }
  function circle(x,y,r,c) {
    const k=r*.55228475, a=H-y;
    P.ops.push(rgb(c)+' rg '+[
      [x+r,a,'m'],[x+r,a+k,x+k,a+r,x,a+r,'c'],
      [x-k,a+r,x-r,a+k,x-r,a,'c'],[x-r,a-k,x-k,a-r,x,a-r,'c'],
      [x+k,a-r,x+r,a-k,x+r,a,'c']
    ].map(row=>row.map(v=>typeof v==='number'?num(v):v).join(' ')).join(' ')+' f');
  }
  function segment(x,y,x2,y2,c,w=.75){
    P.ops.push(rgb(c)+' RG '+w+' w '+num(x)+' '+num(H-y)+' m '+num(x2)+' '+num(H-y2)+' l S');
  }
  function underline(v,x,y,size,c=colors.ink){
    segment(x,y+2.5,x+width(v,size,true),y+2.5,c,1.1);
  }
  function ruled(v,x,y,size,c=colors.ink){
    text(v,x,y,size,true,c);
    underline(v,x,y,size,c);
  }
  function flake(x,y,r,c) {
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,b=Math.cos(a),d=Math.sin(a);
      segment(x,y,x+r*b,y+r*d,c);
      for(const k of [-1,1])segment(x+r*.68*b,y+r*.68*d,x+r*.68*b-r*.32*Math.cos(a+k*.72),y+r*.68*d-r*.32*Math.sin(a+k*.72),c);
    }
  }
  function sparkle(x,y,r,c){
    poly([[x,y-r],[x+r*.27,y-r*.27],[x+r,y],[x+r*.27,y+r*.27],[x,y+r],[x-r*.27,y+r*.27],[x-r,y],[x-r*.27,y-r*.27]],c);
  }
  function snowFriend(x,y){
    circle(x,y+7,14,'#D6E9F7');circle(x,y+5,13,'#FFFFFF');
    circle(x,y-10,9,'#D6E9F7');circle(x,y-11,8,'#FFFFFF');
    rounded(x-9,y-20,18,3,1,colors.ink);rect(x-6,y-26,12,8,colors.ink);rect(x-6,y-21,12,2,'#EE7E9D');
    rounded(x-8,y-3,17,4,1,'#BC4690');rect(x+4,y,3,7,'#BC4690');
    circle(x-3,y-12,1,colors.ink);circle(x+2,y-12,1,colors.ink);
    poly([[x,y-10],[x+8,y-8],[x,y-7]],'#E67A42');
    circle(x,y+6,1.25,colors.ink);circle(x,y+11,1.25,colors.ink);
  }
  function paw(x,y,s,c,tilt=1){
    circle(x-6*s*tilt,y-2*s,2.05*s,c);
    circle(x-2.6*s*tilt,y-5.3*s,2.45*s,c);
    circle(x+2.1*s*tilt,y-5.7*s,2.35*s,c);
    circle(x+6*s*tilt,y-3.3*s,2.05*s,c);
    circle(x-2.2*s*tilt,y+2.8*s,3.25*s,c);
    circle(x+2.1*s*tilt,y+2.4*s,3.35*s,c);
    circle(x,y+4.3*s,3.25*s,c);
  }
  function supplies(x,y,kind,s,c){
    const xy=(a,b)=>[x+a*s,y+b*s],stroke=(a,b,d,e)=>segment(...xy(a,b),...xy(d,e),c,1*s);
    if(kind==='pencil'){
      poly([xy(-5,7),xy(-5,3),xy(3,-7),xy(6,-4),xy(-2,6)],c);
      stroke(-4,5,4,-5);
      circle(...xy(4.4,-6),1.7*s,c);
    }else if(kind==='book'){
      rounded(...xy(-6,-7),12*s,14*s,2*s,c);
      const q='#FFF8E9';
      segment(...xy(-3,-5),...xy(-3,4),q,.75*s);
      segment(...xy(-1,-3),...xy(4,-3),q,.8*s);
      segment(...xy(-1,0),...xy(3,0),q,.8*s);
    }else{
      poly([xy(-6,-5),xy(-3,-7),xy(6,5),xy(3,7)],c);
      for(const [a,b] of [[-3,-4],[-1,-1],[1,2],[3,5]])
        segment(...xy(a,b),...xy(a+1,b-1),'#FFF8E9',.65*s);
    }
  }
  function borderArt(){
    // All silhouettes are kept in the gutter, outside the reading columns.
    const lc='#EADDCF',rc='#DFE6E4',warm='#F0DECC',cool='#DCE5EA';
    segment(27,23,27,769,'#E9DECF',.8);segment(585,23,585,769,'#E9DECF',.8);
    for(const [x,ys,pal] of [[15,[69,152,242,332,426,520,612,706],lc],[597,[99,187,279,371,464,552,646,736],rc]]){
      for(const [i,y] of ys.entries()){
        if(i%2===0)paw(x-((i%4===0)?1:-1),y,.9,pal,x<100?1:-1);
        else supplies(x,y,['pencil','book','ruler'][Math.floor(i/2)%3],1,x<100?warm:cool);
      }
    }
    paw(17,29,.62,cool);paw(594,765,.62,warm,-1);
  }
  function begin(){
    P={ops:[],links:[]};pages.push(P);rect(0,0,W,H,colors.paper);borderArt();
    if(pages.length===1){
      text('HIDENWOOD ELEMENTARY',L,36,9,true,colors.ink);
      const kicker='MS. SAUNDERS  /  4TH GRADE';
      text(kicker,R-width(kicker,9,true),36,9,true,colors.ink);
      const base='Ms. Saunders’s Fourth Grade Newsletter';
      const heads=title===base?['The Fourth Grade','Winter Herald']:wrap(title,390,28,true);
      const hh=13+heads.length*32;
      rounded(L,47,R-L,hh,9,'#F7BD54');
      sparkle(L+28,47+hh/2,13,colors.ink);
      sparkle(R-27,47+hh/2,12,colors.ink);
      flake(L+62,66,7,'#FFF4CC');flake(R-60,65,7,'#FFF4CC');
      flake(L+59,47+hh-19,4,'#FFF4CC');flake(R-59,47+hh-20,5,'#FFF4CC');
      for(let i=0;i<heads.length;i++)display(heads[i],(W-heads[i].length*19.2)/2,78+i*32,32);
      const start=47+hh+9,bands=wrap(date,R-L-90,14.2,true),bh=Math.max(32,bands.length*17+12);
      rounded(L,start,R-L,bh,16,'#A9D5F5');
      bands.forEach((v,i)=>text(v,(W-width(v,14.2,true))/2,start+21+i*17,14.2,true,colors.ink));
      flake(L+19,start+bh/2,6,'#245E89');flake(R-19,start+bh/2,6,'#245E89');
      y=start+bh+11;
    }else{
      rounded(L,26,R-L,30,8,'#F7BD54');
      display('The Fourth Grade Winter Herald',L+12,46,15);
      for(const [i,v] of wrap(date,R-L,11,true).entries())text(v,L,75+i*14,11,true,colors.ink);
      line(L,84,R,colors.border);y=99;
    }
  }
  const bottom=741;
  function link(label,url,x,baseline){ruled(label,x,baseline,BODY,colors.accent);P.links.push({url,x,baseline,w:width(label,BODY,true)});}
  function para(s){
    const rows=wrap(s,R-L);
    for(const row of rows){if(y+LH>bottom)begin();text(row,L,y+LH-3);y+=LH;}
    y+=5;
  }
  const courseThemes=[
    ['Reading','#FFF3CD','#754415'],['Writing','#F9E3F1','#6F3B68'],
    ['Math','#DAF1FA','#245E89'],['Virginia Studies','#E3F3DB','#275D44'],['Science','#ECE3FF','#51447D']
  ];
  function learningRows(items,w){
    const courses=new Map(),misc=[],home=[];
    let atHome=false;
    for(const item of items){
      if(item?.sub==='Try it at home'){atHome=true;continue;}
      if(typeof item!=='string')continue;
      const m=item.match(/^([^:]{2,30}):s*(.+)$/);
      if(!m){(atHome?home:misc).push(item);continue;}
      const label=/^(?:va|virginia) studies$/i.test(m[1])?'Virginia Studies':m[1].trim();
      const key=label.toLowerCase(),course=courses.get(key)||{label,lesson:[],practice:[]};
      course[atHome?'practice':'lesson'].push(m[2]);courses.set(key,course);
    }
    const content=[];
    for(const c of courses.values()){
      const palette=courseThemes.find(([label])=>label.toLowerCase()===c.label.toLowerCase())||['','#F1EBFA','#51447D'];
      const rows=[...c.lesson.flatMap(t=>wrap(t,w-12,11.2).map(v=>({v}))),...c.practice.flatMap(t=>wrap('At home: '+t,w-12,11.2,true).map((v,i)=>({v,home:i===0})))];
      for(let k=0;k<rows.length;k+=8){
        const lines=rows.slice(k,k+8);
        content.push({subject:c.label+(k?' (cont.)':''),lines,h:19+lines.length*13.6,gap:2,palette});
      }
    }
    for(const t of misc)for(const v of wrap(t,w))content.push({v,gap:3});
    if(home.length){
      content.push({v:'Try it at home',bold:true,gap:4});
      for(const t of home)for(const v of wrap(t,w))content.push({v,gap:1});
    }
    return content.length?content:[{v:'No learning update this week.',gap:2}];
  }
  function rows(s,w){
    if(s===sections[0])return learningRows(s.rows,w);
    const base=(s.rows.length?s.rows:['No update this week.']).flatMap((item,i)=>{
    if(item?.spotImage)return [{spotImage:true,h:12,gap:0}];
    if(item?.bubble){
      const split=wrap(item.bubble,w-34,BODY,true);
      return split.reduce((out,v,i)=>{if(i%3===0)out.push({bubble:[],h:9,gap:4});const b=out.at(-1);b.bubble.push(v);b.h+=LH;return out;},[]);
    }
    if(item?.celebrate)return wrap(item.celebrate,w-16).map((v,j)=>({v,confetti:j===0,gap:j===0?3:0,indent:14}));
    if(typeof item==='object'&&item?.sub)return [{v:item.sub,bold:true,chip:s===sections[3],gap:i?5:0}];
    if(s===sections[3]&&typeof item==='string'&&isDojoReminder(item)){
      // A compact, readable callout rather than another card style or footer.
      return wrap(item,w-19,BODY,true).reduce((out,v,i)=>{if(i%4===0)out.push({dojo:[],h:7,gap:4});const r=out.at(-1);r.dojo.push(v);r.h+=LH;return out;},[]);
    }
    if(s===sections[1]&&typeof item==='string'){
      const m=item.match(/^([^:]{3,33}):\s*(.+)$/);
      if(m){
        const lines=wrap(m[2],w-34,12,true);
        return lines.reduce((out,v,j)=>{if(j%5===0)out.push({sticker:m[1]+(j?' (cont.)':''),lines:[],h:27,gap:6});const r=out.at(-1);r.lines.push(v);r.h+=14;return out;},[]);
      }
    }
    const str=String(item);
    const m=str.match(/^(?:see the nnps school menu:\s*)?(https:\/\/www\.nn\.k12\.va\.us\/cns\/menus\/?)[.]?$/i);
    if(m)return [{v:'View the NNPS lunch menu',url:m[1],gap:i?4:0}];
    const isQuarter=s===sections[3]&&/^Quarter [1-4] (?:ends|ended) /i.test(str);
    const isTally=s===sections[2]&&/^Our class Star Jar has /i.test(str);
    const dateLead=s===sections[3]?(str.match(/^(?:(?:Mon|Tue|Wed|Thu|Fri), )?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?) [0-9]{1,2}(?:, [0-9]{4})?: /i)?.[0]||''):'';
    return wrap(str,w,BODY,isQuarter||isTally||!!dateLead).map((x,j)=>({v:x,quarter:isQuarter||isTally,dateLead:j===0?dateLead:'',gap:i&&j===0?4:0}));

  });
    if(s!==sections[2]||w<220)return base;
    const packed=[];let pair=[];
    function flush(){
      if(!pair.length)return;
      packed.push({bubbles:pair,h:9+Math.max(...pair.map(lines=>lines.length))*12,gap:3});pair=[];
    }
    for(const r of base){
      if(!r.bubble){flush();packed.push(r);continue;}
      const lines=wrap(r.bubble.join(' '),(w-6)/2-22,10.3,true);
      pair.push(lines);if(pair.length===2)flush();
    }
    flush();return packed;
  }
  const cardH=rr=>53+rr.reduce((n,l)=>n+(l.h||LH)+l.gap,0);
  function drawCard(s,rr,x,top,ww,h,cont=false,inRail=false){
    if(!inRail)rounded(x,top,ww,h,9,s.tone);
    rounded(x+11,top+9,ww-22,16,8,s.badge);
    text(s.label,x+18,top+20,9,true,s.accent);
    if(s.title==='Learning')snowFriend(x+ww-31,top+38);
    else sparkle(x+ww-20,top+17,5,s.accent);
    const title=s===sections[2]?'Class highlights':s.title;
    const hd=title+(cont?' (cont.)':'');
    const size=Math.min(cont?17:22,19.5*(ww-26)/width(hd,19.5,true));
    text(hd,x+13,top+44,size,true,colors.ink);
    segment(x+13,top+47,x+37,top+47,s.accent,1.8);
    if(s===sections[3]){
      rounded(x+ww-38,top+30,16,14,5,'#F5B4CD');
      circle(x+ww-37,top+39,4,'#F5B4CD');
      rect(x+ww-38,top+43,16,3,'#FFFFFF');
      flake(x+ww-30,top+37,4,'#713D61');
    }
    let b=top+58;
    let j=0;
    for(const r of rr){
      b+=r.gap;
      if(r.subject){
        rounded(x+12,b-9,ww-24,r.h-2,6,r.palette[1]);
        const sub=r.subject.toUpperCase(), size=Math.min(12.5,(ww-53)*12.5/width(sub,12.5,true));
        rounded(x+17,b-7,Math.min(ww-36,width(sub,size,true)+13),16,6,'#FFFFFF');
        ruled(sub,x+22,b+4,size,r.palette[2]);
        r.lines.forEach(({v,home},k)=>{
          const at=b+17+13.6*k;
          if(home&&v.startsWith('At home: ')){
            const lead='At home: ';
            text(lead,x+18,at,11.2,true,r.palette[2]);
            text(v.slice(lead.length),x+18+width(lead,11.2,true),at,11.2,false,colors.body);
          }else text(v,x+18,at,11.2,false,colors.body);
        });
      }else if(r.dojo){
        rounded(x+12,b-10,ww-24,r.h-2,8,'#F7FCEE');
        paw(x+23,b-3,.65,'#548967');
        r.dojo.forEach((v,k)=>text(v,x+34,b+1+k*LH,BODY,true,s.accent));
      }else if(r.sticker){
        const odd=j++%2!==0,c=odd?'#FBDCED':'#FFF9DD';
        rounded(x+12,b-11,ww-24,r.h-3,odd?14:5,c);
        if(!odd){circle(x+12,b+7,4,s.tone);circle(x+ww-12,b+7,4,s.tone);}
        else{sparkle(x+ww-27,b,5,'#A34B7D');}
        circle(x+23,b+2,6,j%2?'#EAAF45':'#E79ABB');
        sparkle(x+23,b+2,4,colors.ink);
        const size=Math.min(12.3,(ww-66)*12.3/width(r.sticker,12.3,true));
        ruled(r.sticker,x+36,b+6,size,s.accent);
        r.lines.forEach((v,k)=>text(v,x+36,b+22+14*k,12,true,colors.ink));
      }else if(r.spotImage){
        const gx=x+ww-48, gt=top+28;
        rounded(gx-35,gt,70,42,11,'#FFF4F9');
        if(jar){
          const k=Math.min(55/jar.w,37/jar.h),rw=jar.w*k,rh=jar.h*k;
          P.ops.push('q '+num(rw)+' 0 0 '+num(rh)+' '+num(gx-rw/2)+' '+num(H-gt-3-rh)+' cm /Jar Do Q');
          P.hasJar=true;
        }else{
          text('Original jar',gx-width('Original jar',8,true)/2,gt+18,8,true,s.accent);
          text('goes here',gx-width('goes here',8,true)/2,gt+29,8,true,s.accent);
        }
      }else if(r.bubbles){
        const bw=(ww-32)/2;
        for(const [idx,lines] of r.bubbles.entries()){
          const bg=['#FFFFFF','#FFEEBA','#E3F2FF','#E4F3D9'][j++%4], bx=x+12+idx*(bw+8),bh=lines.length*12+5;
          rounded(bx,b-11,bw,bh,10,bg);
          const tail=bx+(idx?bw-18:13);
          poly([[tail,b+bh-12],[tail+8,b+bh-12],[tail+(idx?6:2),b+bh-5]],bg);
          sparkle(bx+10,b-3,4,s.accent);
          lines.forEach((v,i)=>text(v,bx+18,b+1+i*12,10.3,true,colors.ink));
        }
      }else if(r.bubble){
        const bg=['#FFFFFF','#FFEEBA','#E3F2FF','#E4F3D9'][j%4],fade=j++%2===1;
        const bx=x+(fade?20:12),bw=ww-34;
        rounded(bx,b-11,bw,r.h-4,11,bg);
        const tail=fade?bx+bw-17:bx+16;
        poly([[tail,b+r.h-16],[tail+8,b+r.h-16],[tail+(fade?8:0),b+r.h-10]],bg);
        sparkle(bx+10,b-3,4,s.accent);
        r.bubble.forEach((v,i)=>text(v,bx+20,b+1+i*LH,BODY,true,colors.ink));
      }else if(r.url)link(r.v,r.url,x+13,b);
      else if(r.chip){
        rounded(x+12,b-11,width(r.v,12.4,true)+26,16,8,'#F7FCEE');
        circle(x+20,b-3,3.2,'#70AE8C');
        ruled(r.v,x+26,b,12.4,s.accent);
      }else{
        if(r.confetti){sparkle(x+18,b-4,4,'#AE507B');circle(x+16,b+2,1.6,'#CA8F2E');}
        const tx=x+13+(r.indent||0);
        if(r.bold)text(r.v,tx,b,12,true,s.accent);
        else if(r.dateLead&&r.v.startsWith(r.dateLead)){
          const lead=r.dateLead;
          ruled(lead.trimEnd(),tx,b,BODY,s.accent);
          text(r.v.slice(lead.length),tx+width(lead,BODY,true),b,BODY,false,colors.body);
        }else text(r.v,tx,b,BODY,!!r.quarter,r.quarter?colors.ink:colors.body);
      }
      b+=r.h||LH;
    }
  }
  begin();intro.forEach(para);if(intro.length)y+=3;
  // Keep Learning as one continuous column. Dates and school notes share one full-height rail.
  const left=300,right=R-L-G-left, rx=L+left+G;
  const rem=sections.map((section,i)=>rows(section,([0,2].includes(i)?left:right)-26));
  const seen=new Set();
  function pick(list,max){
    let h=53,n=0;
    for(const r of list){const step=(r.h||LH)+r.gap;if(h+step>max)break;h+=step;n++;}
    if(n>0&&list[n-1]?.bold&&list[n])n--;
    return list.splice(0,n);
  }
  function planColumn(indexes,limit,gap){
    const placed=[];let used=0;
    for(const i of indexes){
      if(!rem[i].length)continue;
      const off=used+(placed.length?gap:0);
      if(i===2&&placed.length&&cardH(rem[i])>limit-off&&limit-off<145)break;
      const block=pick(rem[i],limit-off);
      if(!block.length)break;
      const h=cardH(block);
      placed.push({i,off,block,h,cont:seen.has(i)});seen.add(i);
      used=off+h;
      if(rem[i].length)break;
    }
    return {placed,used};
  }
  if(bottom-y<260)begin();
  while(rem.some(list=>list.length)){
    const cap=bottom-y-(sign.length?26:0);
    const main=planColumn([0,2],cap,7), rail=planColumn([1,3],cap,4);
    if(!main.placed.length&&!rail.placed.length)throw new Error('Newsletter has an oversized block.');
    const h=Math.max(main.used,rail.used);
    if(rail.placed.length){
      rounded(rx,y,right,h,10,'#EFF3E5');
      if(rail.placed.length===2){
        const ty=y+rail.placed[1].off;
        segment(rx+13,ty,rx+right-13,ty,'#B7C5AA',.9);
      }
    }
    for(const b of main.placed)drawCard(sections[b.i],b.block,L,y+b.off,left,b.h,b.cont);
    for(const b of rail.placed)drawCard(sections[b.i],b.block,rx,y+b.off,right,b.h,b.cont,true);
    y+=h+2;
    if(rem.some(list=>list.length))begin();
  }
  function signOff(parts){
    if(!parts.length)return;
    const name=parts.at(-1);
    if(!/^Ms\.?\s+Saunders$/i.test(name)){para(parts.join(' '));return;}
    if(y+23>bottom)begin();
    const lead=parts.slice(0,-1).join(' '), base=y+16;
    if(lead)text(lead,L,base,11.15,false,colors.body);
    const x=L+(lead?width(lead,11.15)+10:0), c='#314D75';
    // Dancing Script letter outlines, copyright 2016 The Dancing Script Project Authors.
    // The output uses only the outlines for this short sign-off, not a signature image.
    const lettering="-0.21 -2.18 m -0.12 -1.93 0.14 -1.35 0.55 -0.43 c 0.97 0.49 1.53 1.71 2.24 3.23 c 2.94 4.75 3.76 6.53 4.69 8.57 c 5.63 10.61 6.67 12.88 7.79 15.36 c 7.85 15.49 7.91 15.64 7.95 15.8 c 8.0 15.96 8.02 16.11 8.02 16.24 c 8.02 16.41 7.97 16.55 7.87 16.66 c 7.77 16.77 7.57 16.82 7.26 16.82 c 6.56 16.82 5.99 16.6 5.54 16.16 c 5.1 15.72 4.77 15.18 4.56 14.55 c 4.34 13.91 4.24 13.28 4.24 12.65 c 4.24 12.5 4.24 12.33 4.26 12.15 c 4.27 11.98 4.29 11.78 4.32 11.57 c 3.95 11.57 3.64 11.69 3.4 11.92 c 3.16 12.16 2.98 12.45 2.85 12.8 c 2.73 13.15 2.67 13.48 2.67 13.78 c 2.67 14.32 2.82 14.84 3.13 15.34 c 3.44 15.84 3.84 16.29 4.33 16.7 c 4.82 17.1 5.37 17.42 5.97 17.65 c 6.57 17.88 7.16 18.0 7.75 18.0 c 8.34 18.0 8.85 17.83 9.27 17.5 c 9.69 17.17 10.01 16.57 10.23 15.7 c 10.45 14.84 10.56 13.59 10.56 11.96 c 10.56 10.89 10.52 9.8 10.45 8.67 c 10.37 7.55 10.3 6.48 10.21 5.47 c 10.13 4.46 10.08 3.57 10.07 2.82 c 10.39 3.82 10.79 4.87 11.28 5.99 c 11.78 7.11 12.31 8.22 12.88 9.33 c 13.45 10.43 14.02 11.47 14.58 12.45 c 15.14 13.43 15.64 14.28 16.09 15.0 c 16.54 15.73 16.88 16.27 17.11 16.61 c 17.34 16.97 17.55 17.24 17.73 17.42 c 17.9 17.6 18.15 17.69 18.45 17.69 c 18.68 17.69 19.02 17.61 19.47 17.45 c 19.33 17.13 19.15 16.64 18.95 15.98 c 18.75 15.32 18.53 14.53 18.31 13.64 c 18.05 12.63 17.8 11.52 17.54 10.3 c 17.29 9.08 17.06 7.85 16.85 6.6 c 16.64 5.35 16.48 4.17 16.35 3.06 c 16.22 1.94 16.16 0.97 16.16 0.15 c 16.16 -0.27 16.18 -0.59 16.22 -0.83 c 16.26 -1.07 16.31 -1.28 16.38 -1.46 c 16.45 -1.64 16.53 -1.88 16.62 -2.18 c 15.95 -2.18 15.43 -2.07 15.08 -1.86 c 14.72 -1.66 14.49 -1.32 14.37 -0.87 c 14.25 -0.41 14.19 0.2 14.19 0.95 c 14.19 2.84 14.42 4.83 14.86 6.94 c 15.31 9.04 15.83 11.22 16.42 13.46 c 15.95 12.81 15.46 12.02 14.95 11.1 c 14.44 10.17 13.94 9.19 13.45 8.16 c 12.95 7.12 12.49 6.09 12.04 5.07 c 11.6 4.05 11.2 3.11 10.86 2.25 c 10.52 1.38 10.25 0.66 10.06 0.08 c 9.93 0.03 9.83 -0.0 9.78 -0.02 c 9.73 -0.03 9.66 -0.04 9.58 -0.04 c 9.03 -0.04 8.68 0.29 8.53 0.95 c 8.38 1.61 8.3 2.52 8.3 3.68 c 8.3 4.34 8.31 5.07 8.33 5.86 c 8.36 6.66 8.39 7.48 8.43 8.31 c 8.46 9.15 8.49 9.97 8.52 10.78 c 8.54 11.59 8.55 12.34 8.55 13.03 c 8.55 13.3 8.55 13.56 8.54 13.8 c 8.53 14.04 8.53 14.27 8.52 14.49 c 7.24 11.5 6.15 8.94 5.27 6.82 c 4.39 4.7 3.64 2.98 3.03 1.66 c 2.41 0.33 1.85 -0.64 1.35 -1.25 c 0.85 -1.87 0.33 -2.18 -0.21 -2.18 c h 22.69 -1.28 m 21.87 -1.28 21.22 -1.1 20.72 -0.76 c 20.23 -0.42 19.87 0.01 19.66 0.53 c 19.45 1.05 19.35 1.57 19.35 2.11 c 19.35 2.6 19.42 2.97 19.55 3.24 c 19.68 3.51 19.85 3.7 20.05 3.83 c 20.24 3.96 20.43 4.06 20.61 4.12 c 20.78 4.19 20.91 4.26 20.99 4.34 c 21.43 4.81 21.86 5.33 22.3 5.91 c 22.73 6.49 23.11 7.13 23.43 7.82 c 23.43 8.08 l 23.43 8.74 23.54 9.2 23.76 9.47 c 23.98 9.74 24.23 9.88 24.51 9.88 c 24.69 9.88 24.82 9.83 24.91 9.74 c 24.99 9.65 25.04 9.54 25.05 9.42 c 25.05 9.33 25.03 9.21 24.99 9.06 c 24.94 8.91 24.92 8.72 24.92 8.47 c 24.92 7.95 25.04 7.38 25.28 6.74 c 25.51 6.09 25.75 5.42 25.98 4.7 c 26.21 3.99 26.33 3.25 26.33 2.5 c 26.33 2.29 26.32 2.1 26.3 1.92 c 26.28 1.75 26.26 1.58 26.22 1.42 c 26.75 1.54 27.27 1.82 27.78 2.26 c 28.28 2.7 28.76 3.36 29.22 4.24 c 29.5 4.01 l 29.19 3.07 28.72 2.33 28.11 1.78 c 27.5 1.23 26.81 0.89 26.02 0.76 c 25.75 0.07 25.32 -0.44 24.72 -0.78 c 24.12 -1.11 23.45 -1.28 22.69 -1.28 c h 22.58 -0.24 m 22.88 -0.24 23.17 -0.16 23.47 0.0 c 23.77 0.16 24.0 0.43 24.17 0.81 c 23.48 0.95 22.87 1.22 22.32 1.61 c 21.77 2.01 21.35 2.4 21.06 2.81 c 20.79 2.77 20.66 2.52 20.66 2.08 c 20.66 1.52 20.82 0.99 21.15 0.5 c 21.48 0.01 21.95 -0.24 22.58 -0.24 c h 24.35 1.46 m 24.39 1.59 24.41 1.74 24.42 1.9 c 24.43 2.07 24.43 2.22 24.43 2.35 c 24.42 3.1 24.32 3.86 24.14 4.6 c 23.95 5.35 23.77 6.09 23.6 6.83 c 23.28 6.29 22.92 5.71 22.51 5.12 c 22.1 4.53 21.72 4.05 21.36 3.68 c 21.62 3.2 22.01 2.76 22.53 2.34 c 23.05 1.92 23.66 1.63 24.35 1.46 c h 30.16 -0.25 m 29.81 -0.25 29.55 -0.16 29.39 0.02 c 29.22 0.2 29.14 0.4 29.14 0.63 c 29.14 0.81 29.22 1.0 29.38 1.19 c 29.54 1.39 29.75 1.55 29.99 1.68 c 30.23 1.8 30.46 1.87 30.68 1.87 c 30.87 1.87 31.04 1.82 31.21 1.72 c 31.37 1.61 31.46 1.42 31.46 1.14 c 31.46 1.0 31.4 0.82 31.3 0.6 c 31.19 0.37 31.04 0.18 30.85 0.01 c 30.65 -0.16 30.42 -0.25 30.16 -0.25 c h 46.55 -2.18 m 45.6 -2.18 44.7 -2.01 43.84 -1.68 c 42.99 -1.35 42.29 -0.84 41.76 -0.17 c 41.22 0.51 40.96 1.36 40.96 2.37 c 40.96 3.27 41.15 3.97 41.53 4.46 c 41.92 4.96 42.4 5.31 42.97 5.51 c 43.54 5.71 44.1 5.81 44.63 5.81 c 44.12 5.27 43.73 4.7 43.47 4.1 c 43.21 3.51 43.07 2.93 43.07 2.38 c 43.07 1.8 43.22 1.25 43.5 0.75 c 43.79 0.24 44.22 -0.16 44.8 -0.48 c 45.38 -0.79 46.1 -0.95 46.97 -0.95 c 47.71 -0.95 48.45 -0.82 49.16 -0.56 c 49.87 -0.3 50.46 0.09 50.92 0.59 c 51.37 1.1 51.6 1.74 51.6 2.51 c 51.6 3.2 51.41 3.8 51.03 4.29 c 50.64 4.79 50.15 5.24 49.54 5.63 c 48.93 6.02 48.3 6.4 47.62 6.76 c 46.95 7.12 46.31 7.51 45.7 7.93 c 45.1 8.34 44.6 8.82 44.22 9.36 c 43.83 9.91 43.64 10.56 43.64 11.33 c 43.64 12.01 43.81 12.74 44.15 13.52 c 44.49 14.29 44.97 15.02 45.6 15.7 c 46.23 16.38 47.0 16.94 47.89 17.36 c 48.78 17.79 49.78 18.0 50.87 18.0 c 51.98 18.0 52.75 17.76 53.2 17.28 c 53.64 16.8 53.86 16.17 53.86 15.41 c 53.86 14.8 53.76 14.15 53.54 13.45 c 53.33 12.75 53.07 12.08 52.76 11.45 c 52.45 10.82 52.16 10.28 51.88 9.84 c 51.53 9.92 51.28 10.06 51.11 10.26 c 50.94 10.46 50.86 10.73 50.86 11.06 c 50.86 11.41 50.93 11.8 51.08 12.24 c 51.22 12.68 51.39 13.13 51.58 13.6 c 51.76 14.07 51.93 14.53 52.08 14.98 c 52.22 15.42 52.3 15.82 52.3 16.16 c 52.3 16.47 52.2 16.71 52.02 16.89 c 51.84 17.06 51.48 17.15 50.94 17.15 c 50.15 17.15 49.42 16.97 48.76 16.61 c 48.09 16.26 47.51 15.81 47.02 15.26 c 46.53 14.72 46.15 14.14 45.87 13.54 c 45.6 12.94 45.47 12.39 45.47 11.9 c 45.47 11.3 45.66 10.78 46.03 10.35 c 46.41 9.92 46.9 9.52 47.49 9.17 c 48.09 8.82 48.72 8.47 49.39 8.12 c 50.05 7.77 50.69 7.37 51.28 6.94 c 51.88 6.5 52.36 5.98 52.74 5.39 c 53.12 4.79 53.31 4.07 53.31 3.21 c 53.31 2.34 53.11 1.57 52.72 0.91 c 52.33 0.24 51.81 -0.32 51.15 -0.77 c 50.49 -1.23 49.76 -1.58 48.96 -1.82 c 48.17 -2.06 47.36 -2.18 46.55 -2.18 c h 56.25 -1.18 m 55.7 -1.18 55.24 -1.0 54.84 -0.64 c 54.45 -0.28 54.25 0.27 54.25 0.99 c 54.25 1.58 54.38 2.22 54.65 2.9 c 54.92 3.59 55.28 4.26 55.75 4.93 c 56.22 5.6 56.75 6.21 57.35 6.76 c 57.94 7.3 58.58 7.74 59.26 8.08 c 59.93 8.41 60.61 8.58 61.28 8.58 c 61.98 8.58 62.57 8.4 63.05 8.04 c 63.54 7.68 63.78 7.2 63.78 6.61 c 63.78 6.17 63.63 5.85 63.34 5.67 c 63.05 5.48 62.69 5.42 62.28 5.48 c 62.31 5.62 62.34 5.77 62.37 5.93 c 62.39 6.08 62.4 6.23 62.4 6.39 c 62.4 6.74 62.33 7.05 62.18 7.31 c 62.04 7.58 61.74 7.72 61.31 7.72 c 60.84 7.72 60.37 7.56 59.88 7.24 c 59.4 6.92 58.94 6.5 58.49 5.99 c 58.05 5.47 57.65 4.9 57.3 4.29 c 56.95 3.67 56.68 3.07 56.48 2.48 c 56.28 1.88 56.18 1.35 56.18 0.88 c 56.18 0.31 56.38 0.03 56.78 0.03 c 57.16 0.03 57.58 0.22 58.05 0.59 c 58.51 0.96 58.98 1.43 59.45 1.99 c 59.93 2.55 60.38 3.13 60.81 3.73 c 61.25 4.32 61.62 4.84 61.95 5.28 c 62.0 5.37 62.06 5.41 62.13 5.41 c 62.2 5.39 62.33 5.36 62.51 5.3 c 62.7 5.24 62.86 5.16 63.02 5.05 c 63.17 4.95 63.25 4.81 63.25 4.64 c 63.25 4.48 63.17 4.27 63.03 4.01 c 62.89 3.75 62.72 3.46 62.53 3.15 c 62.34 2.83 62.17 2.52 62.03 2.2 c 61.89 1.88 61.81 1.58 61.81 1.29 c 61.81 1.07 61.87 0.85 62.0 0.64 c 62.12 0.44 62.32 0.34 62.59 0.34 c 63.0 0.34 63.58 0.64 64.3 1.25 c 65.03 1.86 65.77 2.86 66.52 4.25 c 66.93 3.84 l 66.55 2.94 66.07 2.14 65.52 1.45 c 64.96 0.76 64.37 0.22 63.76 -0.17 c 63.14 -0.56 62.52 -0.75 61.89 -0.75 c 61.23 -0.75 60.73 -0.54 60.41 -0.13 c 60.09 0.29 59.92 0.74 59.89 1.22 c 59.89 1.27 59.89 1.32 59.9 1.36 c 59.9 1.41 59.91 1.46 59.91 1.51 c 59.23 0.66 58.61 0.0 58.04 -0.47 c 57.47 -0.94 56.87 -1.18 56.25 -1.18 c h 67.84 -0.75 m 67.28 -0.75 66.82 -0.49 66.46 0.03 c 66.11 0.55 65.93 1.15 65.93 1.83 c 65.93 2.3 66.01 2.85 66.16 3.49 c 66.31 4.12 66.51 4.74 66.75 5.34 c 66.99 5.95 67.23 6.45 67.49 6.85 c 67.75 7.25 67.98 7.45 68.19 7.45 c 68.29 7.45 68.46 7.39 68.69 7.28 c 68.92 7.16 69.12 7.02 69.29 6.84 c 69.11 6.57 68.89 6.15 68.63 5.6 c 68.37 5.04 68.14 4.44 67.94 3.79 c 67.74 3.15 67.64 2.56 67.64 2.03 c 67.64 1.95 67.65 1.78 67.68 1.52 c 67.7 1.26 67.77 1.03 67.88 0.81 c 67.99 0.59 68.17 0.49 68.43 0.49 c 68.72 0.49 69.03 0.64 69.36 0.96 c 69.68 1.27 70.02 1.67 70.36 2.17 c 70.7 2.67 71.03 3.21 71.36 3.78 c 71.68 4.36 71.97 4.92 72.24 5.45 c 72.5 5.99 72.72 6.44 72.89 6.81 c 73.02 6.79 73.21 6.76 73.43 6.69 c 73.66 6.63 73.86 6.55 74.04 6.45 c 74.22 6.35 74.3 6.2 74.3 6.02 c 74.3 5.96 74.22 5.75 74.06 5.39 c 73.9 5.03 73.72 4.59 73.5 4.08 c 73.29 3.57 73.1 3.05 72.94 2.51 c 72.78 1.98 72.7 1.51 72.7 1.11 c 72.7 0.86 72.75 0.64 72.85 0.47 c 72.95 0.29 73.14 0.2 73.42 0.2 c 73.77 0.2 74.19 0.36 74.68 0.68 c 75.16 0.99 75.67 1.45 76.18 2.05 c 76.7 2.66 77.16 3.38 77.56 4.21 c 77.92 3.93 l 77.56 3.03 77.09 2.23 76.51 1.52 c 75.93 0.81 75.31 0.25 74.65 -0.15 c 73.99 -0.55 73.35 -0.75 72.73 -0.75 c 72.26 -0.75 71.9 -0.65 71.66 -0.44 c 71.41 -0.23 71.24 0.05 71.15 0.38 c 71.06 0.72 71.01 1.07 71.0 1.43 c 71.0 1.54 71.0 1.66 71.01 1.79 c 71.02 1.91 71.03 2.02 71.05 2.13 c 70.76 1.65 70.44 1.2 70.11 0.76 c 69.77 0.32 69.41 -0.04 69.03 -0.33 c 68.66 -0.61 68.26 -0.75 67.84 -0.75 c h 85.28 -0.5 m 84.65 -0.5 84.17 -0.34 83.84 -0.02 c 83.51 0.3 83.35 0.7 83.35 1.19 c 83.35 1.53 83.41 1.89 83.53 2.26 c 83.65 2.64 83.76 3.02 83.88 3.41 c 84.0 3.8 84.05 4.18 84.05 4.54 c 84.05 4.93 83.96 5.2 83.79 5.36 c 83.61 5.51 83.39 5.58 83.15 5.58 c 82.64 5.58 82.13 5.38 81.6 4.96 c 81.07 4.55 80.56 4.03 80.07 3.4 c 79.57 2.77 79.11 2.12 78.68 1.45 c 78.24 0.77 77.86 0.16 77.54 -0.38 c 77.24 -0.38 76.95 -0.32 76.68 -0.22 c 76.41 -0.12 76.18 0.06 76.0 0.3 c 76.01 0.39 76.11 0.64 76.28 1.07 c 76.46 1.5 76.65 2.01 76.88 2.61 c 77.1 3.22 77.29 3.85 77.46 4.5 c 77.63 5.15 77.72 5.75 77.72 6.29 c 77.83 6.42 78.01 6.55 78.24 6.68 c 78.48 6.8 78.72 6.87 78.98 6.87 c 79.53 6.87 79.8 6.63 79.8 6.15 c 79.8 5.93 79.75 5.59 79.66 5.14 c 79.56 4.68 79.43 4.18 79.27 3.63 c 79.71 4.24 80.19 4.82 80.72 5.38 c 81.25 5.94 81.8 6.4 82.38 6.76 c 82.96 7.12 83.54 7.3 84.13 7.3 c 84.83 7.3 85.34 7.06 85.67 6.58 c 86.0 6.1 86.16 5.57 86.16 5.0 c 86.16 4.49 86.08 4.02 85.91 3.59 c 85.74 3.15 85.58 2.74 85.42 2.35 c 85.25 1.96 85.17 1.57 85.17 1.19 c 85.17 0.9 85.24 0.7 85.37 0.58 c 85.49 0.46 85.64 0.4 85.81 0.4 c 86.22 0.4 86.63 0.6 87.06 0.98 c 87.49 1.37 87.9 1.86 88.29 2.45 c 88.68 3.05 89.03 3.65 89.33 4.25 c 89.71 3.91 l 89.36 3.09 88.97 2.35 88.53 1.69 c 88.09 1.02 87.6 0.49 87.07 0.1 c 86.53 -0.3 85.94 -0.5 85.28 -0.5 c h 90.38 -0.75 m 90.07 -0.75 89.76 -0.67 89.45 -0.52 c 89.13 -0.37 88.86 -0.12 88.65 0.2 c 88.43 0.53 88.33 0.95 88.33 1.46 c 88.33 2.01 88.46 2.63 88.73 3.31 c 88.99 3.99 89.35 4.67 89.81 5.36 c 90.27 6.04 90.79 6.66 91.4 7.23 c 92.0 7.8 92.63 8.26 93.3 8.61 c 93.97 8.95 94.65 9.13 95.32 9.13 c 95.7 9.13 95.99 9.06 96.2 8.94 c 96.41 8.81 96.51 8.61 96.51 8.33 c 96.51 8.26 96.5 8.17 96.47 8.08 c 96.45 7.98 96.38 7.9 96.28 7.82 c 96.21 7.93 96.09 8.01 95.93 8.05 c 95.76 8.1 95.58 8.12 95.39 8.12 c 94.84 8.12 94.32 7.97 93.81 7.65 c 93.31 7.34 92.85 6.94 92.43 6.44 c 92.01 5.95 91.65 5.41 91.34 4.84 c 91.03 4.26 90.79 3.71 90.62 3.17 c 90.45 2.64 90.37 2.18 90.37 1.8 c 90.37 1.47 90.44 1.2 90.58 1.0 c 90.72 0.8 90.93 0.7 91.19 0.7 c 91.64 0.7 92.18 0.97 92.81 1.51 c 93.44 2.05 94.09 2.82 94.75 3.82 c 95.41 4.82 96.01 6.01 96.54 7.4 c 96.91 8.35 97.29 9.33 97.69 10.32 c 98.08 11.31 98.48 12.27 98.88 13.19 c 99.28 14.11 99.68 14.93 100.06 15.65 c 100.45 16.37 100.82 16.94 101.17 17.36 c 101.53 17.79 101.85 18.0 102.14 18.0 c 102.31 18.0 102.46 17.93 102.59 17.8 c 102.72 17.67 102.79 17.5 102.79 17.3 c 102.79 17.02 102.65 16.56 102.37 15.94 c 102.1 15.31 101.75 14.55 101.32 13.68 c 100.89 12.81 100.43 11.86 99.94 10.84 c 99.45 9.82 98.99 8.78 98.56 7.71 c 98.13 6.65 97.78 5.61 97.5 4.59 c 97.23 3.56 97.09 2.61 97.09 1.73 c 97.09 1.31 97.13 1.02 97.19 0.85 c 97.26 0.69 97.4 0.6 97.61 0.6 c 97.97 0.6 98.38 0.75 98.84 1.04 c 99.29 1.32 99.75 1.75 100.22 2.3 c 100.69 2.86 101.11 3.53 101.48 4.3 c 101.91 3.95 l 101.55 3.05 101.1 2.26 100.53 1.56 c 99.97 0.87 99.37 0.33 98.73 -0.06 c 98.08 -0.45 97.45 -0.65 96.84 -0.65 c 96.17 -0.65 95.71 -0.44 95.45 -0.01 c 95.19 0.42 95.06 0.9 95.06 1.44 c 95.06 1.71 95.09 2.01 95.14 2.34 c 95.19 2.67 95.26 3.01 95.34 3.35 c 94.82 2.57 94.26 1.86 93.68 1.24 c 93.1 0.62 92.53 0.13 91.97 -0.22 c 91.42 -0.57 90.89 -0.75 90.38 -0.75 c h 103.72 -1.1 m 102.67 -1.1 101.86 -0.81 101.31 -0.24 c 100.75 0.33 100.47 1.04 100.47 1.89 c 100.47 2.63 100.66 3.41 101.03 4.24 c 101.41 5.07 101.91 5.84 102.54 6.57 c 103.17 7.3 103.87 7.89 104.63 8.34 c 105.39 8.79 106.15 9.02 106.91 9.02 c 107.33 9.02 107.73 8.91 108.1 8.69 c 108.47 8.47 108.66 8.04 108.66 7.38 c 108.66 6.75 108.48 6.16 108.11 5.61 c 107.74 5.05 107.25 4.56 106.63 4.13 c 106.02 3.69 105.34 3.34 104.61 3.06 c 103.87 2.79 103.13 2.61 102.39 2.53 c 102.37 2.44 102.35 2.35 102.34 2.25 c 102.33 2.15 102.33 2.03 102.33 1.87 c 102.33 1.74 102.34 1.57 102.38 1.35 c 102.41 1.13 102.49 0.91 102.62 0.68 c 102.74 0.45 102.94 0.26 103.2 0.11 c 103.47 -0.04 103.82 -0.12 104.26 -0.12 c 104.97 -0.12 105.67 0.08 106.38 0.47 c 107.09 0.87 107.75 1.4 108.37 2.05 c 108.98 2.7 109.5 3.43 109.92 4.23 c 110.36 3.88 l 109.91 2.88 109.34 2.01 108.63 1.26 c 107.93 0.52 107.16 -0.06 106.31 -0.48 c 105.47 -0.89 104.6 -1.1 103.72 -1.1 c h 102.62 3.34 m 103.06 3.41 103.55 3.58 104.09 3.84 c 104.64 4.11 105.16 4.43 105.66 4.82 c 106.16 5.21 106.57 5.63 106.89 6.1 c 107.22 6.56 107.38 7.04 107.38 7.52 c 107.38 7.71 107.35 7.84 107.28 7.91 c 107.21 7.99 107.1 8.02 106.93 8.02 c 106.54 8.02 106.13 7.88 105.71 7.6 c 105.28 7.31 104.87 6.94 104.46 6.49 c 104.06 6.03 103.69 5.52 103.37 4.97 c 103.05 4.42 102.8 3.88 102.62 3.34 c h 113.89 -0.65 m 113.29 -0.65 112.81 -0.49 112.44 -0.17 c 112.07 0.15 111.89 0.57 111.89 1.1 c 111.89 1.58 112.0 2.08 112.24 2.62 c 112.47 3.16 112.7 3.69 112.94 4.21 c 113.18 4.74 113.3 5.2 113.3 5.61 c 113.3 6.04 113.16 6.38 112.9 6.64 c 112.63 6.9 112.34 7.11 112.01 7.3 c 111.64 6.36 111.23 5.46 110.78 4.6 c 110.33 3.73 109.97 3.06 109.69 2.59 c 109.36 3.23 l 109.59 3.66 109.9 4.28 110.28 5.09 c 110.66 5.9 111.03 6.81 111.38 7.82 c 111.22 7.98 111.13 8.2 111.13 8.47 c 111.13 8.92 111.27 9.33 111.54 9.7 c 111.81 10.06 112.05 10.24 112.27 10.24 c 112.47 10.24 112.6 10.14 112.68 9.93 c 112.75 9.73 112.79 9.58 112.79 9.5 c 112.79 9.41 112.75 9.26 112.67 9.04 c 112.59 8.81 112.54 8.66 112.51 8.57 c 112.52 8.38 112.67 8.19 112.94 8.01 c 113.21 7.83 113.51 7.62 113.86 7.39 c 114.2 7.15 114.51 6.86 114.77 6.51 c 115.04 6.16 115.17 5.72 115.17 5.19 c 115.17 4.7 115.06 4.2 114.85 3.7 c 114.63 3.2 114.42 2.72 114.21 2.28 c 113.99 1.84 113.88 1.45 113.88 1.13 c 113.88 0.88 113.95 0.71 114.08 0.63 c 114.21 0.55 114.37 0.5 114.54 0.5 c 114.94 0.5 115.36 0.63 115.79 0.87 c 116.22 1.11 116.64 1.43 117.05 1.81 c 117.47 2.19 117.83 2.6 118.15 3.02 c 118.46 3.45 118.7 3.84 118.87 4.19 c 119.39 3.8 l 119.07 3.09 118.62 2.39 118.04 1.7 c 117.45 1.01 116.8 0.45 116.08 0.01 c 115.36 -0.43 114.63 -0.65 113.89 -0.65 c h 121.17 -1.28 m 120.35 -1.28 119.69 -1.1 119.2 -0.76 c 118.7 -0.42 118.35 0.01 118.14 0.53 c 117.93 1.05 117.83 1.57 117.83 2.11 c 117.83 2.6 117.89 2.97 118.03 3.24 c 118.16 3.51 118.32 3.7 118.52 3.83 c 118.72 3.96 118.91 4.06 119.08 4.12 c 119.26 4.19 119.38 4.26 119.46 4.34 c 119.9 4.81 120.34 5.33 120.77 5.91 c 121.21 6.49 121.58 7.13 121.9 7.82 c 121.9 8.08 l 121.9 8.74 122.01 9.2 122.23 9.47 c 122.45 9.74 122.7 9.88 122.98 9.88 c 123.17 9.88 123.3 9.83 123.38 9.74 c 123.47 9.65 123.52 9.54 123.53 9.42 c 123.53 9.33 123.51 9.21 123.46 9.06 c 123.42 8.91 123.4 8.72 123.4 8.47 c 123.4 7.95 123.52 7.38 123.75 6.74 c 123.99 6.09 124.22 5.42 124.45 4.7 c 124.69 3.99 124.81 3.25 124.81 2.5 c 124.81 2.29 124.8 2.1 124.78 1.92 c 124.76 1.75 124.73 1.58 124.69 1.42 c 125.23 1.54 125.75 1.82 126.25 2.26 c 126.76 2.7 127.24 3.36 127.7 4.24 c 127.98 4.01 l 127.66 3.07 127.2 2.33 126.59 1.78 c 125.98 1.23 125.28 0.89 124.5 0.76 c 124.23 0.07 123.8 -0.44 123.2 -0.78 c 122.6 -1.11 121.92 -1.28 121.17 -1.28 c h 121.05 -0.24 m 121.35 -0.24 121.65 -0.16 121.95 0.0 c 122.24 0.16 122.48 0.43 122.65 0.81 c 121.96 0.95 121.34 1.22 120.79 1.61 c 120.25 2.01 119.83 2.4 119.54 2.81 c 119.27 2.77 119.13 2.52 119.13 2.08 c 119.13 1.52 119.3 0.99 119.62 0.5 c 119.95 0.01 120.43 -0.24 121.05 -0.24 c h 122.83 1.46 m 122.86 1.59 122.88 1.74 122.89 1.9 c 122.9 2.07 122.91 2.22 122.91 2.35 c 122.9 3.1 122.8 3.86 122.61 4.6 c 122.43 5.35 122.25 6.09 122.08 6.83 c 121.76 6.29 121.39 5.71 120.99 5.12 c 120.58 4.53 120.2 4.05 119.84 3.68 c 120.1 3.2 120.49 2.76 121.01 2.34 c 121.53 1.92 122.13 1.63 122.83 1.46 c h";
    P.ops.push('/Span << /ActualText (Ms. Saunders) >> BDC q 1 0 0 1 '+num(x)+' '+num(H-base)+' cm '+rgb(c)+' rg '+lettering+' f Q EMC');
    P.ops.push(rgb(c)+' RG 1.15 w 1 J '+num(x+126)+' '+num(H-base+1.0)+' m '+
      [x+132,H-base+2,x+137,H-base+8,x+143,H-base+7,x+150,H-base+6,x+151,H-base-4,x+142,H-base-6,x+136,H-base-8,x+133,H-base-3,x+138,H-base-1].map(num).reduce((z,n,i)=>z+n+(i%6===5?' c ':' '),'')+'S');
    paw(x+143,base-1,.58,c,-1);
    P.ops.push('q BT /F1 10 Tf 3 Tr 1 0 0 1 '+num(x)+' '+num(H-base)+' Tm (Ms. Saunders) Tj ET Q');
    y+=23;
  }
  signOff(sign);
  const O=[''];
  function obj(s){O.push(s);return O.length-1;}
  const catalog=obj(''),tree=obj('');
  const f1=obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2=obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const f3=obj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
  const jarObject=jar?obj('<< /Type /XObject /Subtype /Image /Width '+jar.w+' /Height '+jar.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+(jar.hex.length+2)+' >>\nstream\n'+jar.hex+'>\nendstream'):null;
  const kids=[];
  for(let i=0;i<pages.length;i++){
    P=pages[i];line(L,745,R,colors.border);
    text('Prepared with help from ChatGPT.',L,763,9,false,colors.muted);
    const n=String(i+1)+' / '+pages.length;text(n,R-width(n,9,true),763,9,true,colors.muted);
    const stream=P.ops.join('\n')+'\n';
    const contents=obj('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
    const ann=P.links.map(a=>obj('<< /Type /Annot /Subtype /Link /Rect ['+a.x+' '+num(H-a.baseline-2)+' '+num(a.x+a.w)+' '+num(H-a.baseline+11)+'] /Border [0 0 0] /A << /S /URI /URI ('+esc(a.url)+') >> >>'));
    kids.push(obj('<< /Type /Page /Parent '+tree+' 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 '+f1+' 0 R /F2 '+f2+' 0 R /F3 '+f3+' 0 R >>'+(P.hasJar?' /XObject << /Jar '+jarObject+' 0 R >>':'')+' >> /Contents '+contents+' 0 R'+(ann.length?' /Annots ['+ann.map(v=>v+' 0 R').join(' ')+']':'')+' >>'));
  }
  O[tree]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(k=>k+' 0 R').join(' ')+'] >>';
  O[catalog]='<< /Type /Catalog /Pages '+tree+' 0 R /Lang (en-US) >>';
  const info=obj('<< /Title ('+esc(title)+') /Subject ('+esc(date)+') >>');
  let pdf='%PDF-1.4\n',offsets=[];
  for(let i=1;i<O.length;i++){offsets.push(pdf.length);pdf+=i+' 0 obj\n'+O[i]+'\nendobj\n';}
  const xref=pdf.length;
  pdf+='xref\n0 '+O.length+'\n0000000000 65535 f \n'+offsets.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+O.length+' /Root '+catalog+' 0 R /Info '+info+' 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new TextEncoder().encode(pdf);
}

  let jarImage=null, jarNode=null, pendingJar=null;
  const jarName=v=>/(?:^|[^a-z])star[\s_-]*jar(?:[^a-z]|$)|starjar/i.test(String(v??''));
  function locateJar(){
    const hot=Array.from(document.querySelectorAll('img,svg,canvas')).filter(e=>!e.closest('#td-newsletter'));
    const name=e=>[e.id,e.getAttribute('class'),e.getAttribute('alt'),e.getAttribute('aria-label'),e.getAttribute('title'),e.getAttribute('data-star-jar'),e.getAttribute('src')].map(v=>String(v??'').slice(0,180)).join(' ');
    const tagged=e=>e.hasAttribute('data-star-jar')||jarName(name(e))||jarName(e.querySelector('title')?.textContent);
    const good=e=>{const w=Number(e.getAttribute('width')||e.naturalWidth||0),h=Number(e.getAttribute('height')||e.naturalHeight||0);return !(w>0&&h>0&&Math.min(w,h)<38)&&!(e.closest('button')&&e.tagName.toLowerCase()==='svg'&&!tagged(e));};
    const exact=hot.find(e=>tagged(e)&&good(e));
    if(exact)return exact;
    const jarRoots=Array.from(document.querySelectorAll('[data-star-jar],[id*="jar" i],[class*="jar" i],[aria-label*="star jar" i]')).filter(e=>!e.closest('#td-newsletter')&&/(?:jar)/i.test(name(e)));
    const close=hot.filter(e=>good(e)&&jarRoots.some(a=>a.contains(e)));
    if(close.length===1)return close[0];
    const headings=Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,summary,[role=heading]')).filter(e=>/^star jar$/i.test(clean(e.textContent).replace(/^[^\p{L}]+/u,'')));
    for(const h of headings){
      let a=h.parentElement;
      for(let i=0;i<2&&a&&a!==document.body;i++,a=a.parentElement){
        const found=hot.filter(e=>a.contains(e)&&good(e));
        if(found.length===1)return found[0];
      }
    }
    return null;
  }
  function fromImageURL(url){
    return new Promise((resolve,reject)=>{
      const i=new Image();const timeout=setTimeout(()=>reject(new Error('Image not available')),3000);
      i.onload=()=>{clearTimeout(timeout);resolve(i);};i.onerror=()=>{clearTimeout(timeout);reject(new Error('Image not available'));};i.src=url;
    });
  }
  function imageData(source){
    const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
    if(!(w>0&&h>0))throw new Error('No image pixels');
    const ratio=Math.min(1,500/w,440/h),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const jpeg=atob(canvas.toDataURL('image/jpeg',.84).split(',')[1]);
    const hex=Array.from(jpeg,v=>v.charCodeAt(0).toString(16).padStart(2,'0')).join('').toUpperCase();
    return {hex,w:canvas.width,h:canvas.height};
  }
  async function captureJar(node) {
    const tag=node.tagName.toLowerCase();
    if(tag==='img'){if(node.complete&&node.naturalWidth)return imageData(node);return imageData(await fromImageURL(node.currentSrc||node.src));}
    if(tag==='canvas')return imageData(node);
    const clone=node.cloneNode(true);
    const rect=node.getBoundingClientRect(), box=node.viewBox?.baseVal;
    const w=rect.width||box?.width||parseFloat(node.getAttribute('width'))||180,h=rect.height||box?.height||parseFloat(node.getAttribute('height'))||180;
    clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.setAttribute('width',w);clone.setAttribute('height',h);
    const actual=[node,...node.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
    copies.forEach((item,i)=>{
      if(/^(script|style|foreignObject|image|animate|set)$/i.test(item.tagName)){item.remove();return;}
      if(item.tagName.toLowerCase()==='text'&&!/^(?:[\d\s/+.:%]+|star jar|stars?)$/i.test(clean(item.textContent))){item.remove();return;}
      for(const a of [...item.attributes])if(/^on/i.test(a.name)||(/href$/i.test(a.name)&&!a.value.startsWith('#')))item.removeAttribute(a.name);
      const st=getComputedStyle(actual[i]);
      for(const prop of ['fill','fill-opacity','stroke','stroke-width','stroke-opacity','opacity','font-size','font-family','font-weight','text-anchor']){
        const v=st.getPropertyValue(prop);
        if(v&&!/url\(/i.test(v))item.style.setProperty(prop,v);
      }
    });
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml;charset=utf-8'}));
    try{return imageData(await fromImageURL(url));}finally{URL.revokeObjectURL(url);}
  }
  function noticeJar(refresh=false){
    const node=locateJar();
    if(!node||(node===jarNode&&!refresh))return pendingJar;
    jarNode=node;
    pendingJar=captureJar(node).then(v=>{if(node===jarNode)jarImage=v;return v;}).catch(()=>null);
    return pendingJar;
  }
  function appJarCount(state){
    if(!state||typeof state!=='object')return null;
    const valid=v=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=60;
    // Only named whole-class Star Jar fields. Never inspect students, points, or other app records.
    const jars=[state.starJar,state.starjar,state.classStarJar,state.behavior?.starJar,state.behavior?.classStarJar];
    for(const jar of jars){
      if(valid(jar))return jar;
      if(!jar||typeof jar!=='object'||Array.isArray(jar))continue;
      for(const v of [jar.count,jar.current,jar.total,jar.earned,jar.stars]){
        if(valid(v))return v;
      }
      if(Array.isArray(jar.stars)&&valid(jar.stars.length))return jar.stars.length;
    }
    for(const v of [state.starJarCount,state.classStarJarCount,state.behavior?.starJarCount])if(valid(v))return v;
    return null;
  }
  // Export the artwork from the Teacher Desk jar itself. This vector fallback uses the
  // same jar and star paths with the locally read tally, even before Class View is opened.
  // No classroom counts, task text, or images are saved in the public source.
  async function jarArtwork(n){
    if(!Number.isInteger(n)||n<0||n>60)return null;
    const p='M-2.7 -17.3 Q0 -22 2.7 -17.3 L5.4 -12.5 Q7.1 -9.7 10.2 -9 L15.7 -7.9 Q20.9 -6.8 17.3 -2.8 L13.6 1.3 Q11.4 3.7 11.8 6.9 L12.4 12.4 Q12.9 17.8 8 15.6 L2.9 13.3 Q0 12 -2.9 13.3 L-8 15.6 Q-12.9 17.8 -12.4 12.4 L-11.8 6.9 Q-11.4 3.7 -13.6 1.3 L-17.3 -2.8 Q-20.9 -6.8 -15.7 -7.9 L-10.2 -9 Q-7.1 -9.7 -5.4 -12.5 Z';
    const pos=[[72,222,-15],[114,226,-8],[156,222,-1],[90,186,6],[136,186,13],[69,153,-12],[113,151,8],[156,151,-7],[91,117,15],[137,116,-9]];
    const stars=pos.slice(0,n).map(([x,y,r])=>'<g transform="translate('+x+' '+y+') rotate('+r+')"><path d="'+p+'" fill="url(#kvStarG)" stroke="#f59e0b" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="-8" cy="-9" rx="5" ry="2.6" fill="#fff" opacity=".75" transform="rotate(-35 -8 -9)"/><circle cx="-5" cy="-2" r="2.4" fill="#3b2a00"/><circle cx="5" cy="-2" r="2.4" fill="#3b2a00"/><circle cx="-8" cy="3" r="2.2" fill="#fb7185" opacity=".6"/><circle cx="8" cy="3" r="2.2" fill="#fb7185" opacity=".6"/><path d="M-4 3.5 Q0 8 4 3.5" fill="none" stroke="#3b2a00" stroke-width="1.8" stroke-linecap="round"/></g>').join('');
    const sparks=[[30,40,1],[205,70,.8],[214,190,1.1],[16,170,.7]].map(([x,y,k])=>'<path transform="translate('+x+' '+y+') scale('+k+')" d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2Z" fill="#fff8b5"/>').join('');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="228" height="268" viewBox="0 0 228 268"><defs><linearGradient id="kvGlass" x1="0" x2="1"><stop offset="0" stop-color="#dbeafe" stop-opacity=".75"/><stop offset=".5" stop-color="#eff6ff" stop-opacity=".35"/><stop offset="1" stop-color="#bfdbfe" stop-opacity=".8"/></linearGradient><radialGradient id="kvStarG" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff7ae"/><stop offset=".6" stop-color="#fde047"/><stop offset="1" stop-color="#fbbf24"/></radialGradient></defs><rect x="62" y="10" width="104" height="26" rx="9" fill="#c084fc" stroke="#7e22ce" stroke-width="3"/><rect x="70" y="34" width="88" height="14" rx="5" fill="#e0e7ff" stroke="#93c5fd" stroke-width="3"/><path d="M70 48 Q28 56 26 100 L26 226 Q26 258 62 258 L166 258 Q202 258 202 226 L202 100 Q200 56 158 48 Z" fill="url(#kvGlass)" stroke="#60a5fa" stroke-width="5"/>'+stars+'<path d="M48 96 Q44 150 48 220" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/><path d="M60 80 Q58 86 58 92" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>'+sparks+(n>10?'<text x="114" y="95" text-anchor="middle" font-size="17" font-family="sans-serif">'+n+' stars</text>':'')+'</svg>';
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    try{return imageData(await fromImageURL(url));}catch(_){return null;}finally{URL.revokeObjectURL(url);}
  }
  let observedCount=null;
  function readStarCount(){
    // This is the existing Class View dock, available in both Class and Teacher View.
    for(const e of document.querySelectorAll('#kvDockJar,[data-kv-dock="jar"]')){
      const m=clean(e.textContent).match(/([0-9]{1,2})\s*\/\s*([0-9]{1,2})/);
      if(m&&Number(m[1])<=Number(m[2])&&Number(m[2])<=60)return Number(m[1]);
    }
    const svgCount=document.querySelector('svg.kv-jarsvg[aria-label]');
    const labeled=svgCount?.getAttribute('aria-label')?.match(/^star jar with ([0-9]{1,2}) stars?$/i);
    if(labeled&&Number(labeled[1])<=60)return Number(labeled[1]);
    const roots=new Set();
    for(const e of document.querySelectorAll('[data-star-jar], [id*="starjar" i], [id*="star-jar" i], [aria-label*="star jar" i]')){
      if(e.closest('#td-newsletter'))continue;
      roots.add(e);
      if(e.parentElement)roots.add(e.parentElement);
    }
    for(const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6,summary,[role="heading"]')){
      if(heading(el.textContent)==='star jar'&&el.parentElement){
        roots.add(el.parentElement);
        if(el.parentElement.parentElement)roots.add(el.parentElement.parentElement);
      }
    }
    for(const el of roots){
      const value=clean([el.getAttribute('aria-label'),el.getAttribute('data-star-jar-count'),el.textContent].filter(Boolean).join(' '));
      if(value.length>1500)continue;
      const meter=el.matches('[role=progressbar],meter,progress')?el:el.querySelector('[role=progressbar],meter,progress');
      const m=value.match(/\b(\d{1,2})\s*(?:\/|out of)\s*(\d{1,2})\b/i);
      const n=value.match(/\b(\d{1,2})\s*(?:stars? (?:in the jar|earned)|earned stars?)\b/i);
      const aria=el.getAttribute('data-star-jar-count')??(meter&&(meter.getAttribute('aria-valuenow')??meter.getAttribute('value')));
      const total=m?Number(m[1]):n?Number(n[1]):aria!=null?Number(aria):null;
      if(total!==null&&Number.isInteger(total)&&total>=0&&total<=60&&(!m||total<=Number(m[2])))return total;
    }
    return null;
  }
  function taskStarReasons(values){
    const records=new Map();
    for(const row of values){
      const m=clean(row).match(/give the class dojo points\s*\(star\s+(\d{1,2})\s*:\s*(.+)\)\s*[×✕✖x]?\s*$/iu);
      if(!m||Number(m[1])<1||Number(m[1])>60)continue;
      // Keep only the class behavior before any follow-up detail after a second colon.
      // For example, the classroom reward name is not part of the reason to share.
      const why=clean(m[2].split(':')[0].replace(/^[^\p{L}\p{N}]+/u,''));
      if(!why||why.length>90)continue;
      records.set(Number(m[1]),why);
    }
    return records;
  }
  function currentStarReasons(){
    return taskStarReasons(Array.from(document.querySelectorAll('#todo > li, #todo > [role=listitem], #td-tasks-archive [data-td-archived-task-label]')).map(li=>li.textContent));
  }
  function observeStarCount(){
    let stateN=null;try{stateN=appJarCount(getAppState?.());}catch(_){}
    const n=readStarCount()??stateN;if(n!==null)observedCount=n;
    return observedCount;
  }
  function importedAwards(items,reasons,count,round=1){
    const present=new Map(items.map((v,i)=>[v.id,i]));
    const nums=new Set(reasons.keys());
    if(Number.isInteger(count)&&count>0&&count<=60){
      for(let i=1;i<=count;i++)nums.add(i);
    }
    const added=items.slice();let changes=0;
    for(const i of [...nums].sort((a,b)=>a-b)){
      const id='teacher-desk-star-'+round+'-'+i, why=reasons.get(i);
      const label=why?'Star '+i+': '+why:'Star '+i+' earned by the class';
      if(present.has(id)){
        const pos=present.get(id),prev=added[pos];
        if(why&&!prev.issue&&prev.text!==label){added[pos]={...prev,text:label};changes++;}
        continue;
      }
      added.push({id,text:label,issue:null});changes++;
    }
    return {items:added,changes};
  }
  function mount(){
    if(!document?.documentElement||document.querySelector('#td-newsletter-tile'))return;
    const sel='button,a,[role=button]';
    const label=(node,t)=>clean(node.innerText||node.textContent).includes(t);
    const inbox=Array.from(document.querySelectorAll(sel)).find(e=>label(e,'Updates Inbox'));
    if(!inbox)return;
    let grid=inbox.parentElement;
    for(let i=0;i<4&&grid&&grid!==document.body;i++,grid=grid.parentElement){
      const tiles=Array.from(grid.querySelectorAll(sel));
      if(tiles.some(e=>label(e,'Behavior'))&&tiles.some(e=>label(e,'Notes')))break;
    }
    if(!grid||grid===document.body||!Array.from(grid.querySelectorAll(sel)).some(e=>label(e,'About')))return;
    const tile=document.createElement('button');
    tile.type='button';tile.id='td-newsletter-tile';tile.className=inbox.className;
    tile.style.setProperty('--tc','#a78bfa');
    const icon=document.createElement('span');icon.className='ti';icon.textContent='📰';icon.setAttribute('aria-hidden','true');
    tile.append(icon,document.createTextNode('Class Newsletter'));tile.addEventListener('click',open);
    tile.addEventListener('td-newsletter-inline',e=>{
      if(!(e.detail?.host instanceof HTMLElement)||!e.detail.host.closest('#td-teacher-inbox[open]'))return;
      open(e.detail);e.preventDefault();
    });
    // Place the newsletter before its Classroom peers in both visual and keyboard order.
    let first=inbox;
    while(first.parentElement!==grid)first=first.parentElement;
    grid.insertBefore(tile,first);
  }
  const starLines=v=>String(v||'').split(/\r?\n/).map(clean).filter(Boolean);
  const starKey=t=>clean(t).replace(/^[•*\-]\s*/u,'').replace(/[.!]+$/u,'').toLowerCase();
  const heading=t=>clean(t).replace(/^[^\p{L}]+/u,'').toLowerCase().replace(/[.:]+$/u,'');
  const isJarTally=t=>/^our class star jar has \d+ of \d+ stars?\.?$|^star jar (?:total|tally)\s*:/i.test(t);
  const stops=/^(?:learning|tests & quizzes|tests and quizzes|school notes|quarter update|important dates|school lunch|thank you,?|prepared with help from chatgpt)$/i;
  function starReasonLabel(v){
    return clean(v).replace(/^(?:star(?: [0-9]{1,2}| shout-out)?\s*:\s*|[•*\-]\s+)/iu,'').trim();
  }
  function featuredStarReasons(values){
    const selected=[],seen=new Set();
    for(const raw of values.slice().reverse()){
      if(typeof raw!=='string'||isJarTally(raw)||/^star\s+\d+\s+earned by the class[.!]?$/i.test(clean(raw)))continue;
      const key=starKey(starReasonLabel(raw));
      if(!key||seen.has(key))continue;
      seen.add(key);selected.unshift(raw);
      if(selected.length===2)break;
    }
    return selected;
  }
  function spotlightParts(draft){
    const lines=String(draft||'').split(/\r?\n/);
    let at=lines.findIndex(v=>/^(?:classroom spotlight|star jar)$/.test(heading(v))),end=at<0?at:at+1;
    const notes=[],fun=[];
    if(at<0)return {lines,at,end,notes,fun};
    let current=notes;
    while(end<lines.length&&!stops.test(heading(lines[end]))){
      const q=clean(lines[end++]),k=heading(q);
      if(k==='class celebrations'){current=fun;continue;}
      if(q&&k!=='star jar'&&k!=='how we earned our stars')current.push(q);
    }
    return {lines,at,end,notes,fun};
  }
  function withSpotlight(draft,notes,fun){
    const {lines,at:idx,end}=spotlightParts(draft);
    let at=idx;
    if(at<0){at=lines.findIndex(s=>/^(?:school notes|quarter update|thank you,?)$/.test(heading(s)));if(at<0)at=lines.length;}
    const first=(notes.length||fun.length)&&at>0&&lines[at-1].trim()?['']:[];
    lines.splice(at,idx>=0?end-at:0,...first,...(notes.length||fun.length?['⭐ Classroom spotlight',...(notes.length?['Star Jar',...notes]:[]),...(fun.length?['Class celebrations',...fun]:[]),'']:[]));
    return lines.join('\n');
  }
  function candidateStars(items,issue){
    const latest=items.reduce((v,r)=>r.issue&&r.issue>v?r.issue:v,'');
    return items.filter(r=>r.issue===issue||(!r.issue&&issue>=latest));
  }
  function resolveStars(items,issue,notes){
    const candidates=candidateStars(items,issue),used=new Set(),out=[],free=[];
    // Tallies never go into the award ledger, and older issues never consume new queued entries.
    for(const note of notes){
      if(isJarTally(note)){out.push(note);continue;}
      const key=starKey(starReasonLabel(note));
      // Prefer past matches from this issue when re-downloading it.
      const sameReason=t=>starKey(starReasonLabel(t))===key;
      const found=candidates.find(r=>r.issue===issue&&!used.has(r.id)&&sameReason(r.text))||candidates.find(r=>!used.has(r.id)&&sameReason(r.text));
      if(found){used.add(found.id);out.push(note);continue;}
      if(items.some(r=>r.issue&&r.issue!==issue&&sameReason(r.text)))continue;
      if(free.some(sameReason))continue;
      free.push(note);out.push(note);
    }
    return {out,used,free};
  }
  function selectIssueStars(items,issue,notes){
    const available=resolveStars(items,issue,notes).out;
    const featured=featuredStarReasons(available);
    if(featured.length<2){
      const candidates=candidateStars(items,issue);
      const alreadyApproved=candidates.some(r=>r.issue===issue);
      const pool=candidates.filter(r=>r.issue===issue||
        (!alreadyApproved&&!r.issue&&/^teacher-desk-star-/.test(r.id)));
      const reasons=featuredStarReasons(pool.map(r=>r.text).filter(t=>
        !featured.some(v=>starKey(starReasonLabel(v))===starKey(starReasonLabel(t)))));
      featured.push(...reasons.slice(-(2-featured.length)));
    }
    // Resolve history against the exact reasons supplied to the renderer.
    return resolveStars(items,issue,featured);
  }
  let dialog, cache, preview, previewURL='', inlinePreview, inlineURL='';
  function clearInlinePreview(){
    if(inlineURL){URL.revokeObjectURL(inlineURL);inlineURL='';}
    if(inlinePreview){
      inlinePreview.querySelector('iframe').removeAttribute('src');
      inlinePreview.hidden=true;
    }
    dialog?.classList.remove('td-nl-previewing');
  }
  function open(options){
    const host=options?.host||document.body;
    const isInline=host!==document.body;
    if(dialog?.open&&dialog.parentElement!==host){dialog.close();clearInlinePreview();}
    if(!dialog?.open)noticeJar();
    if(!dialog){
      dialog=document.createElement('dialog');dialog.id='td-newsletter';
      dialog.setAttribute('aria-labelledby','td-nl-title');
      dialog.innerHTML=`
<style>
#td-newsletter,#td-newsletter-preview{box-sizing:border-box;width:min(800px,calc(100% - 24px));max-height:92dvh;overflow:auto;border:1px solid #dbd5e6;border-radius:18px;background:#fffaf3;color:#222139;padding:0;font:15px/1.4 system-ui}
#td-newsletter::backdrop,#td-newsletter-preview::backdrop{background:#261838ad}
#td-newsletter header,#td-newsletter-preview header{padding:14px 18px;background:#f6e7c7;border-bottom:1px solid #e4d6ba;margin:0}
#td-newsletter h2,#td-newsletter-preview h2{margin:0;font-size:22px}
#td-newsletter header p,#td-newsletter-preview header p{margin:3px 0 0}
#td-newsletter .nl-body{padding:12px 18px}
#td-newsletter label{display:block;font-weight:750;margin:6px 0 3px}
#td-newsletter textarea,#td-newsletter input{box-sizing:border-box;font:inherit;padding:7px 9px;border:1px solid #8a8196;border-radius:8px;background:white;color:#252034;max-width:100%}
#td-newsletter textarea{width:100%;resize:vertical;min-height:0}
#td-newsletter .nla{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:0}
#td-newsletter button,#td-newsletter-preview button{font:inherit;font-weight:750;cursor:pointer;color:#292033;background:#f1e9fb;border:1px solid #ac9ac3;border-radius:9px;padding:7px 11px;min-height:40px}
#td-newsletter .nl-close,#td-newsletter-preview .nl-close{float:right;margin-left:8px}
#td-newsletter button[data-act=go],#td-newsletter button[data-act=pdf]{background:#513979;color:#fff;border-color:#513979}
#td-newsletter button:disabled{opacity:.55;cursor:not-allowed}
#td-newsletter button:focus-visible,#td-newsletter input:focus-visible,#td-newsletter textarea:focus-visible,#td-newsletter summary:focus-visible{outline:2px solid #54418a;outline-offset:2px}
#td-newsletter a,#td-newsletter-preview a{color:#472b70}
#td-newsletter .nl-status{padding:7px 9px;background:#f0ebf8;border-radius:8px;margin:8px 0;white-space:pre-line}
#td-newsletter details{border:1px solid #e4d8eb;border-radius:9px;margin:7px 0;padding:6px 9px;background:#fff}
#td-newsletter details p{margin:4px 0}
#td-newsletter summary{cursor:pointer;font-weight:700}
#td-newsletter .nl-options{margin:9px 0 0}
#td-newsletter .nl-actions{position:sticky;bottom:0;padding:10px 18px;border-top:1px solid #ded3e8;background:#fffaf3;box-shadow:0 -2px 10px #33275110;z-index:1}
#td-newsletter #td-nl-draft{height:15em}
#td-newsletter-preview{width:min(960px,calc(100% - 18px))}
#td-newsletter-preview iframe{display:block;border:0;width:100%;height:75dvh;background:#edf0f5}
#td-newsletter .nl-meta{font-size:13px;color:#4c405f}
#td-newsletter.td-nl-inline{position:static;width:auto;max-width:none;max-height:none;overflow:visible;margin:12px 18px;border-radius:12px}
#td-newsletter .td-nl-inline-preview[hidden]{display:none}
#td-newsletter .td-nl-inline-preview{padding:12px}
#td-newsletter .td-nl-inline-preview h3{margin:0 0 8px}
#td-newsletter .td-nl-inline-preview iframe{width:100%;height:clamp(260px,62dvh,680px);display:block;border:0;margin:8px 0;background:#edeaf4}
#td-newsletter.td-nl-previewing>.nl-body,#td-newsletter.td-nl-previewing>.nl-actions{display:none}
@media(max-width:560px){#td-newsletter.td-nl-inline{margin:8px}}
@media(max-width:560px){#td-newsletter header,#td-newsletter .nl-body,#td-newsletter .nl-actions{padding:10px}#td-newsletter .nl-actions button{flex:1}#td-newsletter #td-nl-draft{height:13em}}
</style>
<header><button type="button" class="nl-close" data-act="close">Close</button><h2 id="td-nl-title">Class Newsletter</h2><p>Generate, edit, and preview the finished newsletter. Nothing is posted automatically.</p></header>
<div class="nl-body">
  <div class="nla"><div><label for="td-nl-date">Week starting Monday</label><input id="td-nl-date" type="date" required></div><button type="button" data-act="go">Generate draft</button></div>
  <p id="td-nl-status" class="nl-status" role="status">Choose the week to get started.</p>
  <label for="td-nl-draft">Editable draft</label><textarea id="td-nl-draft" rows="12" spellcheck="true" placeholder="Your draft will appear here. You can also paste in a draft."></textarea>
  <div class="nl-options">
    <details id="td-nl-spotlight"><summary>Classroom Spotlight <span id="td-nl-star-count" class="nl-meta"></span></summary>
      <div class="nla"><button type="button" data-act="jar-sync">Refresh from Star Jar</button><div><label for="td-nl-jar-count">Confirmed jar total (if not detected)</label><input id="td-nl-jar-count" type="number" min="0" max="60" step="1" inputmode="numeric" style="width:10em"></div></div>
      <p id="td-nl-jar-read" class="nl-meta">Looks for numbered classwide stars already in Teacher Desk.</p>
      <label for="td-nl-star">Optional extra Star Jar shout-outs</label><textarea id="td-nl-star" rows="2" placeholder="One classwide reason per line. Leave out names."></textarea>
      <div class="nla"><button type="button" data-act="add-stars">Add shout-outs</button><button type="button" data-act="stars">Insert pending shout-outs &amp; celebrations</button></div>
      <p class="nl-meta">The jar still shows every earned star. The newsletter lists up to two distinct reasons. Preview does not mark an issue as approved.</p>
      <div id="td-nl-star-queue"></div>
      <label for="td-nl-celebrations">Class celebrations &amp; fun events</label><textarea id="td-nl-celebrations" rows="2" placeholder="One classwide event that actually happened per line."></textarea><div id="td-nl-event-ideas"></div>
      <details id="td-nl-jar-options"><summary>Original Star Jar graphic</summary><p>Open Star Jar in Behavior first, or add a cropped image of it here.</p><label for="td-nl-jar-file">Choose a Star Jar image</label><input id="td-nl-jar-file" type="file" accept="image/png,image/jpeg,image/webp"></details>
    </details>
    <details id="td-nl-access"><summary>Connect Team Plans if needed</summary><p>No passcode is needed if Team Plans is remembered on this device.</p><label for="td-nl-pass">Team Plans passcode</label><input id="td-nl-pass" type="password" autocomplete="off"></details>
    <details><summary>Sources and review notes</summary><p id="td-nl-sources"></p><p><a target="_blank" rel="noopener" href="team.html">Team Plans</a> · <a target="_blank" rel="noopener" href="${CAL}">NNPS calendar</a> · <a target="_blank" rel="noopener" href="${MENU}">NNPS lunch menus</a> · <a target="_blank" rel="noopener" href="${refs.math}">Math guide</a> · <a target="_blank" rel="noopener" href="${refs.reading}">English guide</a> · <a target="_blank" rel="noopener" href="${refs.va}">Virginia Studies framework</a></p></details>
  </div>
</div>
<footer class="nl-actions"><div class="nla"><button type="button" data-act="preview">Preview</button><button type="button" data-act="pdf">Approve &amp; download PDF</button></div></footer>`;
      document.body.append(dialog);
      const $=s=>dialog.querySelector('#td-nl-'+s);
      const week=$('date'), star=$('star'), celebrations=$('celebrations'), draft=$('draft'), status=$('status'), pass=$('pass');
      let chosenJar=null,busy=false;
      function ledger(){
        try{const a=JSON.parse(localStorage.getItem(STARS_KEY)||'[]');return Array.isArray(a)?a:[];}catch(_){return [];}
      }
      function writeLedger(values){
        localStorage.setItem(STARS_KEY,JSON.stringify(values));
      }
      const entry=text=>({id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),text,issue:null});
      const jarCount=$('jar-count'),jarRead=$('jar-read');
      try{const n=localStorage.getItem(STAR_COUNT_KEY);if(n!==null)jarCount.value=n;}catch(_){}
      function syncJar(){
        const read=observeStarCount(),manual=jarCount.value===''?null:Number(jarCount.value),reasons=currentStarReasons();
        const count=read??manual;
        const result=importedAwards(ledger(),reasons,count);
        if(result.changes)writeLedger(result.items);
        jarRead.textContent=read!==null?'Teacher Desk shows '+read+' stars.':manual!==null?'Using your confirmed count: '+manual+' stars.':reasons.size?'Found '+reasons.size+' numbered stars in Teacher Desk. Enter the jar total if there are more.':'No numbered classwide stars are visible yet. Open Behavior → Star Jar or enter its confirmed count.';
        if(count!==null&&count>reasons.size)jarRead.textContent+=' Stars without a recorded reason are included without one.';
        return result.changes;
      }
      jarCount.addEventListener('change',()=>{
        try{
          if(jarCount.value==='')localStorage.removeItem(STAR_COUNT_KEY);
          else if(jarCount.reportValidity())localStorage.setItem(STAR_COUNT_KEY,jarCount.value);
          else return;
          syncJar();starQueue();
          if(draft.value.trim())updateStarSection();
        }catch(_){status.textContent='Could not save the Star Jar count on this device.';}
      });
      function starQueue(){
        const items=ledger(),pool=candidateStars(items,week.value),pending=pool.filter(r=>!r.issue).length, used=pool.length-pending;
        $('star-count').textContent=pending?'· '+pending+' ready':used?'· '+used+' in this issue':'· No new shout-outs';
        const wrap=$('star-queue');wrap.replaceChildren();
        if(!pool.length)return;
        const list=document.createElement('ul');
        for(const r of pool){
          const li=document.createElement('li');
          li.append(document.createTextNode(r.text+(r.issue?' (in this issue) ': ' ')));
          if(!r.issue){
            const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+r.text);
            remove.addEventListener('click',()=>{
              try{
                writeLedger(ledger().filter(v=>v.id!==r.id));
                const parts=spotlightParts(draft.value),at=parts.notes.findIndex(v=>starKey(v)===starKey(r.text));
                if(at>=0){parts.notes.splice(at,1);draft.value=withSpotlight(draft.value,parts.notes,parts.fun);save();}
                starQueue();status.textContent='Removed that pending shout-out.';
              }catch(_){status.textContent='Could not update saved shout-outs on this device.';}
            });
            li.append(remove);
          }
          list.append(li);
        }
        wrap.append(list);
      }
      function queueInput(){
        const lines=starLines(star.value).filter(v=>!isJarTally(v));
        if(lines.length){writeLedger([...ledger(),...lines.map(entry)]);star.value='';}
        starQueue();return lines.length;
      }
      function updateStarSection({includePending=true}={}){
        const items=ledger(), parts=spotlightParts(draft.value), current=resolveStars(items,week.value,parts.notes);
        const notes=[...current.out];
        if(includePending){
          for(const r of candidateStars(items,week.value))if(!current.used.has(r.id))notes.push(r.text);
        }
        // Leave typed or directly edited celebrations intact unless the field was changed.
        const fun=celebrations.value.trim()?starLines(celebrations.value):parts.fun;
        draft.value=withSpotlight(draft.value,featuredStarReasons(notes),fun);save();
      }
      function showPreview(url,fromInbox){
        if(fromInbox){
          if(!dialog.open||!dialog.classList.contains('td-nl-inline')||!dialog.closest('#td-teacher-inbox[open]')){URL.revokeObjectURL(url);return;}
          clearInlinePreview();
          if(!inlinePreview){
            inlinePreview=document.createElement('section');inlinePreview.className='td-nl-inline-preview';
            inlinePreview.setAttribute('aria-label','Newsletter PDF preview');
            inlinePreview.innerHTML='<h3>Newsletter preview</h3><button type="button">Back to draft</button><iframe title="Newsletter PDF preview"></iframe>';
            inlinePreview.querySelector('button').addEventListener('click',()=>{
              clearInlinePreview();dialog.querySelector('[data-act=preview]')?.focus();
            });
            dialog.append(inlinePreview);
          }
          inlineURL=url;
          inlinePreview.querySelector('iframe').src=url+'#view=FitH';
          inlinePreview.hidden=false;dialog.classList.add('td-nl-previewing');
          inlinePreview.querySelector('button').focus({preventScroll:true});
          return;
        }
        if(!preview){
          preview=document.createElement('dialog');preview.id='td-newsletter-preview';preview.setAttribute('aria-labelledby','td-nlp-title');
          preview.innerHTML='<header><button class="nl-close" type="button">Back to draft</button><h2 id="td-nlp-title">Newsletter preview</h2><p>Check the actual PDF layout. <a target="_blank" rel="noopener">Open PDF in a new tab</a></p></header><iframe title="Newsletter PDF preview"></iframe>';
          document.body.append(preview);
          preview.querySelector('button').addEventListener('click',()=>preview.close());
          preview.addEventListener('close',()=>{
            preview.querySelector('iframe').removeAttribute('src');preview.querySelector('a').removeAttribute('href');
            if(previewURL){URL.revokeObjectURL(previewURL);previewURL='';}
            dialog.querySelector('[data-act=preview]')?.focus();
          });
        }
        if(previewURL)URL.revokeObjectURL(previewURL);
        previewURL=url;preview.querySelector('iframe').src=url+'#view=FitH';preview.querySelector('a').href=url;
        preview.showModal();preview.querySelector('button').focus();
      }
      $('jar-file').addEventListener('change',async e=>{
        const file=e.target.files?.[0];if(!file)return;
        if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12*1024*1024){
          status.textContent='Choose a PNG, JPEG, or WebP under 12 MB.';return;
        }
        const url=URL.createObjectURL(file);
        try{chosenJar=imageData(await fromImageURL(url));status.textContent='Star Jar graphic ready for the PDF.';}
        catch(_){status.textContent='That image could not be read. The draft has not changed.';}
        finally{URL.revokeObjectURL(url);}
      });
      week.value=add(monday(today()),7);
      let migrated=false;
      try{const items=JSON.parse(localStorage.getItem(KEY)||'{}');draft.value=items[week.value]?.draft||'';star.value='';celebrations.value=items[week.value]?.celebrations||'';}catch(_){}
      function save(){try{
        const d=JSON.parse(localStorage.getItem(KEY)||'{}');d[week.value]={draft:draft.value,celebrations:celebrations.value};
        const keep=Object.keys(d).sort().slice(-12);localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(keep.map(k=>[k,d[k]]))));
      }catch(_){}}
      function migrateOld(){
        if(migrated)return;
        migrated=true;
        try{
          const d=JSON.parse(localStorage.getItem(KEY)||'{}');
          const names=new Set(ledger().map(r=>starKey(r.text)));
          const prior=Object.keys(d).sort().slice(-1).flatMap(k=>starLines(d[k].star)).filter(v=>!isJarTally(v)&&!names.has(starKey(v)));
          if(prior.length)writeLedger([...ledger(),...prior.map(entry)]);
        }catch(_){}
      }
      migrateOld();try{syncJar();}catch(_){}starQueue();
      celebrations.addEventListener('input',save);draft.addEventListener('input',save);
      week.addEventListener('change',()=>{if(!week.value)return;week.value=monday(week.value);let data={};try{data=JSON.parse(localStorage.getItem(KEY)||'{}')[week.value]||{};}catch(_){}draft.value=data.draft||'';star.value='';starQueue();celebrations.value=data.celebrations||'';showIdeas(celebrationIdeas(week.value,cache));$('sources').textContent='';status.textContent='Ready for '+range(week.value,add(week.value,4))+'.';});
      function showIdeas(values){
        const list=$('event-ideas');list.replaceChildren();if(!values.length)return;
        const p=document.createElement('p');p.textContent='From last week’s Team Plans. Add only events that happened:';list.append(p);
        for(const value of values){
          const btn=document.createElement('button');btn.type='button';btn.textContent='+ '+value;
          btn.style.margin='0 5px 5px 0';
          btn.addEventListener('click',()=>{const lines=starLines(celebrations.value);if(!lines.includes(value))celebrations.value=[...lines,value].join('\n');save();if(draft.value.trim())updateStarSection({includePending:false});btn.disabled=true;});
          list.append(btn);
        }
      }
      dialog.addEventListener('close',()=>{if(!dialog.open)clearInlinePreview();});
      dialog.addEventListener('click',async e=>{
        const b=e.target.closest('button[data-act]');if(!b)return;
        if(b.dataset.act==='close'){clearInlinePreview();dialog.close();return;}
        if(busy)return;
        if(b.dataset.act==='stars'||b.dataset.act==='add-stars'||b.dataset.act==='jar-sync'){
          try{
            const imported=b.dataset.act==='add-stars'?0:syncJar();
            const count=queueInput();
            if((b.dataset.act!=='add-stars'||count>0)&&draft.value.trim()){
              updateStarSection();status.textContent='Spotlight updated. Preview when you’re ready.';
            }else status.textContent=count?'Shout-outs saved for the next issue.':imported?'New Star Jar entries are ready for the draft.':'No additional stars to import.';
          }catch(_){status.textContent='Could not save shout-outs on this device. Your text is still here.';}
          return;
        }
        if(b.dataset.act==='pdf'||b.dataset.act==='preview'){
          if(!draft.value.trim()){status.textContent='Generate or paste a newsletter draft first.';return;}
          if(!week.value||!week.reportValidity())return;
          if(starLines(star.value).length){$('spotlight').open=true;status.textContent='Use Add shout-outs to save and insert the reasons you typed.';return;}
          const mode=b.dataset.act,issue=week.value,fromInbox=dialog.classList.contains('td-nl-inline');
          busy=true;b.disabled=true;
          try{
            const live=noticeJar(true),count=observeStarCount()??(jarCount.value===''?null:Number(jarCount.value));
            const graphic=chosenJar||(live&&await live)||(count!==null&&await jarArtwork(count))||jarImage;
            const parts=spotlightParts(draft.value);
            // Preview uses an in-memory import. It does not update the ledger.
            const {items,changes}=importedAwards(ledger(),currentStarReasons(),count);
            const resolved=selectIssueStars(items,issue,parts.notes);
            const safe=withSpotlight(draft.value,resolved.out,parts.fun);
            const file=classroomNewsletterPDF(safe,'Week of '+range(issue,add(issue,4)),{quarter:quarterLine(issue),jar:graphic});
            const url=URL.createObjectURL(new Blob([file],{type:'application/pdf'}));
            if(mode==='preview'){
              showPreview(url,fromInbox);
              return;
            }
            const a=document.createElement('a');a.href=url;a.download='Classroom_Newsletter_Week_of_'+issue+'.pdf';
            document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
            let saved=true;
            if(changes||resolved.used.size||resolved.free.length){
              // Only the reasons present in this approved export are recorded.
              try{
                writeLedger([...items.map(r=>resolved.used.has(r.id)?{...r,issue}:r),...resolved.free.map(v=>({...entry(v),issue}))]);
              }catch(_){saved=false;}
            }
            draft.value=safe;starQueue();save();
            status.textContent=saved?'PDF ready. Included shout-outs are recorded for this issue. Nothing has been posted.':'PDF ready, but this browser did not save which shout-outs were included.';
            if(!graphic)status.textContent+=' The original Star Jar graphic was unavailable.';
          }catch(err){status.textContent='Could not open the PDF. Your editable draft is still here.';}
          finally{busy=false;b.disabled=false;}
          return;
        }
        if(!week.value||!week.reportValidity())return;
        const start=monday(week.value);week.value=start;
        if(draft.value.trim()&&!confirm('Replace the current draft for this week with a fresh copy?'))return;
        b.disabled=true;
        let msg='';
        try{cache=await fetchPlan(pass.value);}
        catch(err){msg=err.message||'Could not read Team Plans.';if(!cache)$('access').open=true;}
        finally{pass.value='';b.disabled=false;}
        let queued=[];
        try{syncJar();queueInput();queued=candidateStars(ledger(),start).map(r=>r.text);}catch(_){status.textContent='Could not save Star Jar shout-outs on this device.';return;}
        if(typeof tdLunchData!=='undefined')await tdLunchData.ready;
        const res=make(start,cache,featuredStarReasons(queued).join('\n'),starLines(celebrations.value));
        showIdeas(res.celebrationIdeas);
        if(schoolDays(start)&&!cache){status.textContent=msg||'Connect Team Plans to fill this school week.';return;}
        draft.value=res.draft;
        $('sources').textContent=res.sources.length?'At-home sources: '+res.sources.join(' | '):'No at-home activity drawn from the guides for this week.';
        status.textContent=(msg&&schoolDays(start)?msg+'\n':'')+(res.warning.join('\n')||'Draft ready for your review.');
        save();
      });
    }
    if(dialog.parentElement!==host)host.append(dialog);
    dialog.classList.toggle('td-nl-inline',isInline);
    dialog.querySelector('[data-act=close]').textContent=isInline?'Back to inbox':'Close';
    if(!dialog.open){
      if(isInline)dialog.show();else dialog.showModal();
    }
    if(isInline){
      clearInlinePreview();
      if(options.preview)dialog.querySelector('[data-act=preview]').click();
      else dialog.querySelector('#td-nl-date').focus({preventScroll:true});
    }
  }
  function schoolDays(start){return Array.from({length:5},(_,i)=>add(start,i)).some(k=>!closed(k));}
  if(typeof module==='object'&&module.exports){module.exports={make,schoolDays,monday,add,classroomNewsletterPDF,celebrationIdeas,candidateStars,resolveStars,spotlightParts,withSpotlight,taskStarReasons,importedAwards,appJarCount,featuredStarReasons};return;}
  let jarScan;
  const watch=new MutationObserver(()=>{mount();clearTimeout(jarScan);jarScan=setTimeout(()=>{noticeJar();observeStarCount();},100);});
  watch.observe(document.documentElement,{childList:true,subtree:true});
  mount();
}
root.tdPatchTeacherDesk=patchPage;
if(typeof module==='object'&&module.exports)module.exports={patchPage,installManualLedger};
})(typeof window!=='undefined'?window:globalThis);


