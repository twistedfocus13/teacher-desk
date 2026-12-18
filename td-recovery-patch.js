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
      const lunch=distinct(daysOf(d.lunch).map(clean));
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
      ['🗓 School notes',['Quarter update',quarterLine(start),...(upcoming.length?['Important dates',...upcoming]:[]),'School lunch',...(school?[...lunches,...(lunches.length<school?['See the NNPS school menu: '+MENU]:[])]:['No school lunch this week.'])]],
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
  const jar=payload.jar?.hex&&/^[0-9A-F]+$/i.test(payload.jar.hex)?payload.jar:null;
  const isTally=s=>/^Our class Star Jar has \d+ of \d+ stars?\.?$/i.test(s)||/^Star Jar (?:total|tally)\s*:/i.test(s);
  const celebrationIndex=sections[2].rows.findIndex(r=>r?.sub==='Class celebrations');
  const celebrations=celebrationIndex<0?[]:sections[2].rows.splice(celebrationIndex+1).filter(r=>typeof r==='string');
  if(celebrationIndex>=0)sections[2].rows.splice(celebrationIndex);
  const recorded=sections[2].rows.filter(r=>typeof r==='string'&&!isTally(r));
  sections[2].rows=sections[2].rows.filter(r=>typeof r==='string'&&isTally(r));
  if(jar||payload.preview)sections[2].rows.unshift({graphic:true});
  if(sections[2].rows.length||recorded.length)sections[2].rows.unshift({sub:'Star Jar'});
  if(recorded.length)sections[2].rows.push({sub:'How we earned our stars'},...recorded.map(r=>({bubble:r.replace(/^(?:star(?: shout-out)?\s*:\s*|[•*-]\s+)/i,'').trim()})));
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
  function begin(){
    P={ops:[],links:[]};pages.push(P);rect(0,0,W,H,colors.paper);
    if(pages.length===1){
      text('HIDENWOOD ELEMENTARY',L,36,9,true,colors.ink);
      const kicker='MS. SAUNDERS  /  4TH GRADE';
      text(kicker,R-width(kicker,9,true),36,9,true,colors.ink);
      const base='Ms. Saunders’s Fourth Grade Newsletter';
      const heads=title===base?['The Fourth Grade','Winter Herald']:wrap(title,390,28,true);
      const hh=21+heads.length*34;
      rect(L,47,R-L,hh,'#F7BD54');
      sparkle(L+28,47+hh/2,13,colors.ink);
      sparkle(R-27,47+hh/2,12,colors.ink);
      flake(L+62,66,7,'#FFF4CC');flake(R-60,65,7,'#FFF4CC');
      flake(L+59,47+hh-19,4,'#FFF4CC');flake(R-59,47+hh-20,5,'#FFF4CC');
      for(let i=0;i<heads.length;i++)display(heads[i],(W-heads[i].length*19.2)/2,83+i*34,32);
      const start=47+hh+10,bands=wrap(date,R-L-90,14.2,true),bh=Math.max(32,bands.length*17+12);
      rounded(L,start,R-L,bh,16,'#A9D5F5');
      bands.forEach((v,i)=>text(v,(W-width(v,14.2,true))/2,start+21+i*17,14.2,true,colors.ink));
      flake(L+19,start+bh/2,6,'#245E89');flake(R-19,start+bh/2,6,'#245E89');
      y=start+bh+14;
    }else{
      rect(L,26,R-L,30,'#F7BD54');
      display('The Fourth Grade Winter Herald',L+12,46,15);
      for(const [i,v] of wrap(date,R-L,11,true).entries())text(v,L,75+i*14,11,true,colors.ink);
      line(L,84,R,colors.border);y=99;
    }
  }
  const bottom=739;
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
        content.push({subject:c.label+(k?' (cont.)':''),lines,h:23+lines.length*13.6,gap:3,palette});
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
    return (s.rows.length?s.rows:['No update this week.']).flatMap((item,i)=>{
    if(item?.graphic)return [{graphic:true,h:68,gap:1}];
    if(item?.bubble){
      const split=wrap(item.bubble,w-34,BODY,true);
      return split.reduce((out,v,i)=>{if(i%3===0)out.push({bubble:[],h:9,gap:4});const b=out.at(-1);b.bubble.push(v);b.h+=LH;return out;},[]);
    }
    if(item?.celebrate)return wrap(item.celebrate,w-16).map((v,j)=>({v,confetti:j===0,gap:j===0?3:0,indent:14}));
    if(typeof item==='object'&&item?.sub)return [{v:item.sub,bold:true,chip:s===sections[3],gap:i?5:0}];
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

  });}
  const cardH=rr=>55+rr.reduce((n,l)=>n+(l.h||LH)+l.gap,0);
  function drawCard(s,rr,x,top,ww,h,cont=false){
    rounded(x,top,ww,h,6,s.tone);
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
    let b=top+59;
    let j=0;
    for(const r of rr){
      b+=r.gap;
      if(r.subject){
        rounded(x+12,b-9,ww-24,r.h-2,6,r.palette[1]);
        const sub=r.subject.toUpperCase(), size=Math.min(12.5,(ww-53)*12.5/width(sub,12.5,true));
        rounded(x+17,b-5,Math.min(ww-36,width(sub,size,true)+13),17,6,'#FFFFFF');
        ruled(sub,x+22,b+7,size,r.palette[2]);
        r.lines.forEach(({v,home},k)=>{
          const at=b+21+13.6*k;
          if(home&&v.startsWith('At home: ')){
            const lead='At home: ';
            text(lead,x+18,at,11.2,true,r.palette[2]);
            text(v.slice(lead.length),x+18+width(lead,11.2,true),at,11.2,false,colors.body);
          }else text(v,x+18,at,11.2,false,colors.body);
        });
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
      }else if(r.graphic){
        const gx=x+ww/2;
        rounded(x+14,b-9,ww-28,60,18,'#FFF2F6');
        if(jar){
          const k=Math.min((ww-72)/jar.w,54/jar.h),rw=jar.w*k,rh=jar.h*k;
          P.ops.push('q '+num(rw)+' 0 0 '+num(rh)+' '+num(gx-rw/2)+' '+num(H-(b-6)-rh)+' cm /Jar Do Q');
          P.hasJar=true;
        }else{
          const t='Original Star Jar goes here';
          text(t,gx-width(t,9,true)/2,b+27,9,true,s.accent);
        }
        sparkle(x+26,b+12,7,'#B44774');sparkle(x+ww-27,b+41,7,'#B44774');
        flake(x+ww-26,b+10,5,'#8B5B91');flake(x+25,b+46,5,'#8B5B91');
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
  // The narrow illustrated spotlight reads like a classroom newspaper sidebar.
  const left=211,right=R-L-G-left;
  const layout=[[2,0],[1,3]];
  if(bottom-y<275)begin();
  const rem=sections.map((section,i)=>rows(section,([2,1].includes(i)?left:right)-26));
  const gap=G, usable=bottom-y-gap-(sign.length?20:0);
  const ideal=layout.map(([a,b])=>Math.max(cardH(rem[a]),cardH(rem[b])));
  let caps=ideal;
  if(ideal[0]+ideal[1]>usable){
    const floor=jar||payload.preview?146:90;
    const first=Math.min(ideal[0],Math.max(floor,usable-Math.min(ideal[1],Math.round(usable*.39))));
    caps=[first,Math.max(90,usable-first)];
  }
  const take=(list,max)=>{
    let h=55,n=0;
    for(const r of list){const step=(r.h||LH)+r.gap;if(h+step>max)break;h+=step;n++;}
    // Avoid stranding a subheading without its text.
    if(n>1&&list[n-1]?.bold&&list[n])n--;
    return list.splice(0,n);
  };
  for(let row=0;row<2;row++){
    const [i,j]=layout[row],a=take(rem[i],caps[row]),b=take(rem[j],caps[row]),h=Math.max(cardH(a),cardH(b));
    drawCard(sections[i],a,L,y,left,h);
    drawCard(sections[j],b,L+left+gap,y,right,h);
    y+=h+gap;
  }
  for(const i of layout.flat()){
    const leftColumn=[2,1].includes(i),x=leftColumn?L:L+left+gap,w=leftColumn?left:right;
    while(rem[i].length){
      if(bottom-y<(rem[i][0].h||LH)+rem[i][0].gap+70)begin();
      const a=take(rem[i],bottom-y);
      if(!a.length)throw new Error('Newsletter has an oversized block.');
      drawCard(sections[i],a,x,y,w,cardH(a),true);
      y+=cardH(a)+gap;
    }
  }
  if(sign.length)para(sign.join(' '));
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
    noticeJar();
    if(!dialog){
      dialog=document.createElement('dialog');dialog.id='td-newsletter';
      dialog.setAttribute('aria-labelledby','td-nl-title');
      dialog.innerHTML='<style>#td-newsletter{box-sizing:border-box;width:min(720px,calc(100% - 24px));max-height:90dvh;overflow:auto;border:1px solid #dccfeb;border-radius:17px;background:#fcf8ff;color:#282036;padding:18px;font:15px/1.45 system-ui}#td-newsletter::backdrop{background:#26183899}#td-newsletter h2{margin:0 0 6px}#td-newsletter label{display:block;font-weight:700;margin:10px 0 3px}#td-newsletter textarea,#td-newsletter input{box-sizing:border-box;font:inherit;padding:8px 10px;border:1px solid #8d7f9f;border-radius:8px;background:white;color:#252034;max-width:100%}#td-newsletter textarea{width:100%;resize:vertical}#td-newsletter .nla{display:flex;flex-wrap:wrap;gap:8px;margin:9px 0}#td-newsletter button{font:inherit;font-weight:700;cursor:pointer;color:#292033;background:#eee5fa;border:1px solid #ba9ed9;border-radius:8px;padding:8px 12px;min-height:42px}#td-newsletter button[data-act=go]{background:#5c3e82;color:white}#td-newsletter a{color:#51337b}#td-newsletter .nl-status{padding:7px 9px;background:#eee6f7;border-radius:8px;margin:8px 0;white-space:pre-line}#td-newsletter summary{cursor:pointer}</style>'
       +'<button type="button" data-act="close" style="float:right">Close</button><h2 id="td-nl-title">Class Newsletter</h2><p>Build an editable family newsletter from Team Plans. Review the draft, then download the finished PDF. Nothing is posted automatically.</p>'
       +'<label for="td-nl-date">Week starting Monday</label><input id="td-nl-date" type="date" required>'
       +'<label for="td-nl-star">Star Jar shout-outs (whole class only)</label><textarea id="td-nl-star" rows="4" placeholder="One real reason per line. You can add a count, e.g. ‘Quiet hallway transitions (2 stars).’"></textarea><p style="margin:4px 0">Use the reasons the class earned its stars. Each line becomes a speech bubble. Leave out names and individual behavior.</p><label for="td-nl-celebrations">Class celebrations &amp; fun events</label><textarea id="td-nl-celebrations" rows="2" placeholder="Add one classwide event that actually happened per line."></textarea><div id="td-nl-event-ideas"></div><button type="button" data-act="stars">Update Spotlight in draft</button>'
       +'<details id="td-nl-jar-options"><summary>Star Jar graphic</summary><p>Teacher Desk uses the classwide Star Jar graphic when it’s available. If it’s missing, open Star Jar in Behavior once or choose a cropped image of the original graphic here.</p><label for="td-nl-jar-file">Use an image of the original Star Jar</label><input id="td-nl-jar-file" type="file" accept="image/png,image/jpeg,image/webp"></details>'
       +'<details id="td-nl-access"><summary>Connect Team Plans if needed</summary><p>If Team Plans is remembered on this device, no passcode is needed.</p><label for="td-nl-pass">Team Plans passcode</label><input id="td-nl-pass" type="password" autocomplete="off"></details>'
       +'<div class="nla"><button type="button" data-act="go">Generate draft</button><button type="button" data-act="pdf">Approve &amp; download PDF</button></div>'
       +'<p id="td-nl-status" class="nl-status" role="status">Only confirmed plan details go into the draft.</p>'
       +'<label for="td-nl-draft">Editable draft</label><textarea id="td-nl-draft" rows="16" spellcheck="true"></textarea>'
       +'<details><summary>Sources and review notes</summary><p id="td-nl-sources"></p><p><a target="_blank" rel="noopener" href="team.html">Team Plans</a> · <a target="_blank" rel="noopener" href="'+CAL+'">NNPS calendar</a> · <a target="_blank" rel="noopener" href="'+MENU+'">NNPS lunch menus</a> · <a target="_blank" rel="noopener" href="'+refs.math+'">Grade 4 math guide</a> · <a target="_blank" rel="noopener" href="'+refs.reading+'">Grade 4 English guide</a> · <a target="_blank" rel="noopener" href="'+refs.va+'">Virginia Studies framework</a></p><p>At-home activities are aligned to the planned skills and the reviewed guides listed here. If a new guide hasn’t been reviewed, add a verified suggestion manually.</p></details>';
      document.body.append(dialog);
      const $=s=>dialog.querySelector('#td-nl-'+s);
      const week=$('date'), star=$('star'), celebrations=$('celebrations'), draft=$('draft'), status=$('status'), pass=$('pass');
      let chosenJar=null;
      const starLines=v=>String(v||'').split(/\r?\n/).map(clean).filter(Boolean);
      function updateStarSection(){
        const lines=draft.value.split(/\r?\n/);
        const heading=s=>s.replace(/^[^\p{L}]+/u,'').trim().toLowerCase();
        let at=lines.findIndex(s=>/^(?:classroom spotlight|star jar)$/.test(heading(s))),end;
        if(at>=0){
          end=at+1;
          while(end<lines.length&&!/^(?:school notes|quarter update|important dates|school lunch|thank you,?)$/i.test(heading(lines[end])))end++;
        }else{
          at=lines.findIndex(s=>/^(?:school notes|quarter update|thank you,?)$/i.test(heading(s)));
          if(at<0)at=lines.length;
          end=at;
        }
        const notes=starLines(star.value), fun=starLines(celebrations.value);
        const first=(notes.length||fun.length)&&at>0&&lines[at-1].trim()?['']:[];
        lines.splice(at,end-at,...first,...(notes.length||fun.length?['⭐ Classroom spotlight',...(notes.length?['Star Jar',...notes]:[]),...(fun.length?['Class celebrations',...fun]:[]),'']:[]));
        draft.value=lines.join('\n');save();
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
      star.value=starTally();
      try{const items=JSON.parse(localStorage.getItem(KEY)||'{}');draft.value=items[week.value]?.draft||'';star.value=items[week.value]?.star||star.value;celebrations.value=items[week.value]?.celebrations||'';}catch(_){}
      function save(){try{
        const d=JSON.parse(localStorage.getItem(KEY)||'{}');d[week.value]={draft:draft.value,star:star.value,celebrations:celebrations.value};
        const keep=Object.keys(d).sort().slice(-12);localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(keep.map(k=>[k,d[k]]))));
      }catch(_){}}
      star.addEventListener('input',save);celebrations.addEventListener('input',save);draft.addEventListener('input',save);
      week.addEventListener('change',()=>{if(!week.value)return;week.value=monday(week.value);let data={};try{data=JSON.parse(localStorage.getItem(KEY)||'{}')[week.value]||{};}catch(_){}draft.value=data.draft||'';star.value=data.star||starTally();celebrations.value=data.celebrations||'';showIdeas(celebrationIdeas(week.value,cache));$('sources').textContent='';status.textContent='Ready for '+range(week.value,add(week.value,4))+'.';});
      function showIdeas(values){
        const list=$('event-ideas');list.replaceChildren();if(!values.length)return;
        const p=document.createElement('p');p.textContent='From last week’s Team Plans. Add only events that happened:';list.append(p);
        for(const value of values){
          const btn=document.createElement('button');btn.type='button';btn.textContent='+ '+value;
          btn.style.margin='0 5px 5px 0';
          btn.addEventListener('click',()=>{const lines=starLines(celebrations.value);if(!lines.includes(value))celebrations.value=[...lines,value].join('\n');save();if(draft.value.trim())updateStarSection();btn.disabled=true;});
          list.append(btn);
        }
      }
      dialog.addEventListener('click',async e=>{
        const b=e.target.closest('button[data-act]');if(!b)return;
        if(b.dataset.act==='close'){dialog.close();return;}
        if(b.dataset.act==='stars'){
          if(!draft.value.trim()){status.textContent='Generate a draft first. Your Spotlight notes are saved for this week.';return;}
          updateStarSection();status.textContent='Classroom Spotlight updated. Review the draft before downloading.';return;
        }
        if(b.dataset.act==='pdf'){
          if(!draft.value.trim()){status.textContent='Generate a newsletter first.';return;}
          if(!week.value||!week.reportValidity())return;
          try{
            const live=noticeJar(true);
            const graphic=chosenJar||(live&&await live)||jarImage;
            const file=classroomNewsletterPDF(draft.value,'Week of '+range(week.value,add(week.value,4)),{quarter:quarterLine(week.value),jar:graphic});
            const url=URL.createObjectURL(new Blob([file],{type:'application/pdf'}));
            const a=document.createElement('a');a.href=url;a.download='Classroom_Newsletter_Week_of_'+week.value+'.pdf';
            document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
            status.textContent=graphic?'PDF ready with the Star Jar graphic. Nothing has been posted.':'PDF ready. The Star Jar graphic wasn’t available; open Star Jar in Behavior or choose an image, then download again.';
            save();
          }catch(err){status.textContent='Could not download the PDF. Your editable draft is still here; try again.';}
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
        const res=make(start,cache,starLines(star.value).join('\n'),starLines(celebrations.value));
        showIdeas(res.celebrationIdeas);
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
  if(typeof module==='object'&&module.exports){module.exports={make,schoolDays,monday,add,classroomNewsletterPDF,celebrationIdeas};return;}
  let jarScan;
  const watch=new MutationObserver(()=>{mount();clearTimeout(jarScan);jarScan=setTimeout(noticeJar,100);});
  watch.observe(document.documentElement,{childList:true,subtree:true});
  mount();
}
root.tdPatchTeacherDesk=patchPage;
if(typeof module==='object'&&module.exports)module.exports={patchPage,installManualLedger};
})(typeof window!=='undefined'?window:globalThis);


