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
  if (html.includes('</body>')) html=html.replace('</body>',()=>'<script>('+installClassNewsletter.toString()+')();</'+'script></body>');
  return html;
}
// Runs only inside the unlocked Teacher Desk view. Does not send or publish drafts.
function installClassNewsletter() {
  'use strict';
  const CAL='https://www.nnschools.org/calendars/cal-current.pdf';
  const MENU='https://www.nn.k12.va.us/cns/menus/';
  const KEY='td-class-newsletter-v1';
  const FOOT='Prepared with help from ChatGPT.';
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
  const assessment=/\b(?:unit assessment|assessment|quiz|test|checkpoint)\b/i;
  const excluded=/\b(?:review|practice|prep|make.up|staff|MTSS|VTSS)\b/i;
  const testText=t=>assessment.test(t)&&!excluded.test(t);
  function make(start,plan,star) {
    const dates=Array.from({length:5},(_,i)=>add(start,i)), end=dates[4];
    const tests=[], lunches=[], warning=[], groups={}, home=[], sources=[];
    let seen=0,school=0;
    for(const k of dates){
      const d=plan?.days?.[k];
      if(closed(k)||d?.closed) continue;
      school++;
      if(!d) continue;
      seen++;
      const lunch=distinct(daysOf(d.lunch).map(clean));
      if(lunch.length) lunches.push(short(k)+': '+lunch.join(', ')+'.');
      const titles=[];
      for(const row of daysOf(d.wk)){const t=clean(row.t);if(row.ico==='💯'&&testText(t))titles.push(t);}
      for(const s of daysOf(d.subs)){
        const topic=clean(s.what);
        if(!SUB[s.key])continue;
        if(testText(topic)){
          if(!titles.some(t=>t.toLowerCase()===topic.toLowerCase()||t.toLowerCase().startsWith(topic.toLowerCase())||topic.toLowerCase().includes(t.toLowerCase())))titles.push(SUB[s.key]+': '+topic);
          continue;
        }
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
      if(titles.length)tests.push(short(k)+': '+distinct(titles).join('; ')+'.');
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
    const upcoming=events.filter(e=>e[1]>=start&&e[0]<=add(end,14)).map(e=>range(e[0],e[1])+': '+e[2]+'.');
    const skills=Object.values(groups).map(g=>{
      const h=distinct(g.titles).slice(0,2), t=distinct(g.targets).slice(0,2);
      return h.length||t.length?g.label+': '+[h.join('; '),t.join('; ')].filter(Boolean).join('. ').replace(/\.$/,'')+'.':'';
    }).filter(Boolean);
    const sections=[
      ['⭐ Star Jar',star?[star]:[]],
      ['🗓 Important dates',upcoming],
      ['📝 Tests & quizzes',school?(tests.length?tests:['No tests are listed in the plan yet.']):['No tests this week; students are on break.']],
      ['🍎 School lunch',school?[...lunches,...(lunches.length<school?['See the NNPS school menu: '+MENU]:[])]:['No school lunch this week.']],
      ['📚 What we’re learning',school?skills:[]],
      ['🏡 Try it at home',home],
    ];
    const out=['Ms. Saunders’s Fourth Grade Newsletter','Week of '+range(start,end),'','Hi families!'];
    if(!school)out.push('','There is no school this week. The return date is listed below.');
    for(const [title,items] of sections)if(items.length)out.push('',title,...items);
    out.push('','Thank you,','Ms. Saunders','',FOOT);
    return {draft:out.join('\n'),warning,sources:distinct(sources),coverage:seen,school};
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
  function starTally(){
    // Only suggest numeric aggregate when an explicitly labeled Star Jar widget exposes a tally.
    for(const e of document.querySelectorAll('[id*="star" i],[data-star-jar]')){
      if(e.closest('#td-newsletter'))continue;
      const t=clean(e.textContent);if(t.length>220||!/star jar/i.test(t))continue;
      const m=t.match(/\b(\d{1,3})\s*(?:\/|out of)\s*(\d{1,3})(?:\s+stars?)?\b/i);
      if(m&&+m[2]>0&&+m[1]<=+m[2])return 'Our class Star Jar has '+m[1]+' of '+m[2]+' stars.';
    }
    return '';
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
    tile.style.cssText='min-height:86px; min-width:0; color:#2f2442; background:#eee5fa; border:1px solid #d9c8ec; border-radius:14px; padding:12px; font:inherit; font-weight:750;';
    const icon=document.createElement('span');icon.textContent='📰';icon.style.cssText='display:block;font-size:29px;margin-bottom:5px';
    tile.append(icon,document.createTextNode('Class Newsletter'));tile.addEventListener('click',open);
    grid.append(tile);
  }
  let dialog, cache;
  function open(){
    if(dialog?.open)return;
    if(!dialog){
      dialog=document.createElement('dialog');dialog.id='td-newsletter';
      dialog.setAttribute('aria-labelledby','td-nl-title');
      dialog.innerHTML='<style>#td-newsletter{box-sizing:border-box;width:min(720px,calc(100% - 24px));max-height:90dvh;overflow:auto;border:1px solid #dccfeb;border-radius:17px;background:#fcf8ff;color:#282036;padding:18px;font:15px/1.45 system-ui}#td-newsletter::backdrop{background:#26183899}#td-newsletter h2{margin:0 0 6px}#td-newsletter label{display:block;font-weight:700;margin:10px 0 3px}#td-newsletter textarea,#td-newsletter input{box-sizing:border-box;font:inherit;padding:8px 10px;border:1px solid #8d7f9f;border-radius:8px;background:white;color:#252034;max-width:100%}#td-newsletter textarea{width:100%;resize:vertical}#td-newsletter .nla{display:flex;flex-wrap:wrap;gap:8px;margin:9px 0}#td-newsletter button{font:inherit;font-weight:700;cursor:pointer;color:#292033;background:#eee5fa;border:1px solid #ba9ed9;border-radius:8px;padding:8px 12px;min-height:42px}#td-newsletter button[data-act=go]{background:#5c3e82;color:white}#td-newsletter a{color:#51337b}#td-newsletter .nl-status{padding:7px 9px;background:#eee6f7;border-radius:8px;margin:8px 0;white-space:pre-line}#td-newsletter summary{cursor:pointer}</style>'
       +'<button type="button" data-act="close" style="float:right">Close</button><h2 id="td-nl-title">Class Newsletter</h2><p>Build an editable family newsletter from Team Plans. Copy it when you’re ready; nothing is posted automatically.</p>'
       +'<label for="td-nl-date">Week starting Monday</label><input id="td-nl-date" type="date" required>'
       +'<label for="td-nl-star">Star Jar achievement (classwide only)</label><textarea id="td-nl-star" rows="2" placeholder="What did the whole class earn or celebrate? No student names."></textarea>'
       +'<details id="td-nl-access"><summary>Connect Team Plans if needed</summary><p>If Team Plans is remembered on this device, no passcode is needed.</p><label for="td-nl-pass">Team Plans passcode</label><input id="td-nl-pass" type="password" autocomplete="off"></details>'
       +'<div class="nla"><button type="button" data-act="go">Generate draft</button><button type="button" data-act="copy">Copy newsletter</button></div>'
       +'<p id="td-nl-status" class="nl-status" role="status">Only confirmed plan details go into the draft.</p>'
       +'<label for="td-nl-draft">Editable draft</label><textarea id="td-nl-draft" rows="16" spellcheck="true"></textarea>'
       +'<details><summary>Sources and review notes</summary><p id="td-nl-sources"></p><p><a target="_blank" rel="noopener" href="team.html">Team Plans</a> · <a target="_blank" rel="noopener" href="'+CAL+'">NNPS calendar</a> · <a target="_blank" rel="noopener" href="'+MENU+'">NNPS lunch menus</a> · <a target="_blank" rel="noopener" href="'+refs.math+'">Grade 4 math guide</a> · <a target="_blank" rel="noopener" href="'+refs.reading+'">Grade 4 English guide</a> · <a target="_blank" rel="noopener" href="'+refs.va+'">Virginia Studies framework</a></p><p>At-home activities are aligned to the planned skills and the reviewed guides listed here. If a new guide hasn’t been reviewed, add a verified suggestion manually.</p></details>';
      document.body.append(dialog);
      const $=s=>dialog.querySelector('#td-nl-'+s);
      const week=$('date'), star=$('star'), draft=$('draft'), status=$('status'), pass=$('pass');
      week.value=add(monday(today()),7);
      star.value=starTally();
      try{const items=JSON.parse(localStorage.getItem(KEY)||'{}');draft.value=items[week.value]?.draft||'';star.value=items[week.value]?.star||star.value;}catch(_){}
      function save(){try{
        const d=JSON.parse(localStorage.getItem(KEY)||'{}');d[week.value]={draft:draft.value,star:star.value};
        const keep=Object.keys(d).sort().slice(-12);localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(keep.map(k=>[k,d[k]]))));
      }catch(_){}}
      star.addEventListener('input',save);draft.addEventListener('input',save);
      week.addEventListener('change',()=>{if(!week.value)return;week.value=monday(week.value);let data={};try{data=JSON.parse(localStorage.getItem(KEY)||'{}')[week.value]||{};}catch(_){}draft.value=data.draft||'';star.value=data.star||starTally();$('sources').textContent='';status.textContent='Ready for '+range(week.value,add(week.value,4))+'.';});
      dialog.addEventListener('click',async e=>{
        const b=e.target.closest('button[data-act]');if(!b)return;
        if(b.dataset.act==='close'){dialog.close();return;}
        if(b.dataset.act==='copy'){
          if(!draft.value.trim()){status.textContent='Generate a newsletter first.';return;}
          const out=draft.value.trim().split('\n').filter(l=>l.trim()!==FOOT).join('\n').trim()+'\n\n'+FOOT;
          try{await navigator.clipboard.writeText(out);status.textContent='Copied. Review the details in your family post before sending.';}
          catch(_){draft.value=out;draft.focus();draft.select();status.textContent='Selected the draft. Press Ctrl+C or use your phone’s Copy action.';}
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
        const res=make(start,cache,clean(star.value));
        if(schoolDays(start)&&!cache){status.textContent=msg||'Connect Team Plans to fill this school week.';return;}
        draft.value=res.draft;
        $('sources').textContent=res.sources.length?'At-home sources: '+res.sources.join(' | '):'No at-home activity drawn from the guides for this week.';
        status.textContent=(msg&&schoolDays(start)?msg+'\n':'')+(res.warning.join('\n')||'Draft ready for your review.');
        save();
      });
    }
    dialog.showModal();
  }
  function schoolDays(start){return Array.from({length:5},(_,i)=>add(start,i)).some(k=>!closed(k));}
  if(typeof module==='object'&&module.exports){module.exports={make,schoolDays,monday,add};return;}
  const watch=new MutationObserver(mount);
  watch.observe(document.documentElement,{childList:true,subtree:true});
  mount();
}
root.tdPatchTeacherDesk=patchPage;
if(typeof module==='object'&&module.exports)module.exports={patchPage,installManualLedger};
})(typeof window!=='undefined'?window:globalThis);


