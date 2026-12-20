/* Teacher Desk Inbox. Loaded only by the unlocked teacher dashboard. */
(() => {
  'use strict';
  const utcStamp=date=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const icsText=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
  function foldIcs(line){
    const bytes=new TextEncoder();let chunks=[],part='',size=0;
    for(const char of line){
      const n=bytes.encode(char).length;
      if(size+n>75){chunks.push(part);part=' ';size=1;}
      part+=char;size+=n;
    }
    return [...chunks,part].join('\r\n');
  }
  function reminderIcs({title,when,now,uid}){
    const text=icsText(title), t=utcStamp(when), end=utcStamp(new Date(when.getTime()+10*60000));
    return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Teacher Desk//Inbox Reminders//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',
      'UID:'+uid,'DTSTAMP:'+utcStamp(now),'DTSTART:'+t,'DTEND:'+end,'SUMMARY:'+text,
      'DESCRIPTION:'+icsText('Review your teaching update in Teacher Desk → Inbox.'),'TRANSP:TRANSPARENT',
      'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:'+text,'END:VALARM','END:VEVENT','END:VCALENDAR','']
      .map(foldIcs).join('\r\n');
  }
  function mount(){
  const nav=document.querySelector('#deskUI > nav');
  const board=document.getElementById('kidView');
  if(!nav||!board||document.getElementById('td-inbox-open')||
     new URLSearchParams(location.search).get('board')==='lite')return;
  const KEY='td-teacher-inbox-local-v1';
  const TITLE='Fourth-Grade Friday Briefing';
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)
    &&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  const easternDay=()=>{
    const ymd=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    return ['year','month','day'].map(k=>ymd.find(p=>p.type===k).value).join('-');
  };
  const pretty=d=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d));
  const load=()=>{
    try{
      const v=JSON.parse(localStorage.getItem(KEY)||'[]');
      if(!Array.isArray(v))return [];
      return v.filter(m=>m&&validDate(m.date)&&typeof m.body==='string'&&m.body.trim()&&m.body.length<=40000)
        .slice(0,52).map(m=>({date:m.date,body:m.body,read:!!m.read,archived:!!m.archived}));
    }catch(_){return [];}
  };
  const AUTO='td-teacher-inbox-flags-v1';
  const KEYDB='td-teacher-inbox-private-v1';
  const FEED_LIMIT=1024*1024;
  const b64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const fromB64=(s,limit)=>{
    if(typeof s!=='string'||s.length>Math.ceil(limit*4/3)||!(/^[A-Za-z0-9_-]+$/).test(s)||s.length%4===1)throw Error('Invalid encrypted data');
    const a=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),ch=>ch.charCodeAt(0));
    if(a.length>limit||b64(a)!==s)throw Error('Invalid encrypted data');return a;
  };
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  let dbPromise,identityPromise,identity=null,inFlight=null,remote=[],fingerprint='',showCode=false,wantRefresh=false,connection='Checking this browser…',timer,visibilityGeneration=0;
  let entries=load(),selected='',filter='all',editing='',dialog,List,View,unread,button;
  const readFlags=()=>{
    try{return new Map(Object.entries(JSON.parse(localStorage.getItem(AUTO)||'{}')).filter(([id,v])=>id.length<=180&&v&&typeof v==='object').slice(0,300));}
    catch(_){return new Map();}
  };
  let flags=readFlags();
  const manualId=date=>'local:'+date;
  const records=()=>[...entries.map(e=>({...e,rowId:manualId(e.date),title:TITLE,project:'Saved copy'})),...remote.map(e=>({...e,rowId:'auto:'+e.id,auto:true,read:!!flags.get(e.id)?.read,archived:!!flags.get(e.id)?.archived}))];
  const openKeyStore=()=>dbPromise||(dbPromise=new Promise((resolve,reject)=>{
    if(!window.isSecureContext||!window.crypto?.subtle||!window.indexedDB){reject(Error('Private storage unavailable'));return;}
    const request=indexedDB.open(KEYDB,1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('keys'))request.result.createObjectStore('keys');};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=request.onblocked=()=>reject(Error('Private storage unavailable'));
  }).catch(error=>{dbPromise=null;throw error;}));
  async function getIdentity(){
    const db=await openKeyStore();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('keys','readonly'),r=tx.objectStore('keys').get('device');
      r.onsuccess=()=>resolve(r.result||null);
      r.onerror=()=>reject(Error('Private storage unavailable'));
    });
  }
  async function enroll(){
    const old=await getIdentity();
    if(old)return old;
    const pair=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['wrapKey','unwrapKey']);
    const {n,e,kty}=await crypto.subtle.exportKey('jwk',pair.publicKey);
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',fromB64(n,256)));
    const value={id:b64(digest.slice(0,16)),publicKey:{kty,n,e},privateKey:pair.privateKey};
    const db=await openKeyStore();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('keys','readwrite'),objects=tx.objectStore('keys'),r=objects.get('device');
      let winner;
      r.onsuccess=()=>{winner=r.result||value;if(!r.result)objects.add(value,'device');};
      tx.oncomplete=()=>resolve(winner);
      tx.onerror=tx.onabort=()=>reject(Error('Private storage unavailable'));
    });
  }
  function hydrateIdentity(){
    return identityPromise||(identityPromise=getIdentity().then(v=>{
      identity=v;return v;
    }).finally(()=>{identityPromise=null;}));
  }
  const publicCode=()=>identity?'TeacherInbox1.'+b64(enc.encode(JSON.stringify(identity.publicKey))):'';
  async function readLimited(response){
    const n=Number(response.headers.get('content-length'));
    if(n>FEED_LIMIT||!response.body?.getReader)throw Error('Invalid encrypted data');
    const r=response.body.getReader(),chunks=[];
    let total=0;
    while(true){
      const {done,value}=await r.read();if(done)break;
      total+=value.length;if(total>FEED_LIMIT){void r.cancel();throw Error('Invalid encrypted data');}
      chunks.push(value);
    }
    const bytes=new Uint8Array(total);let at=0;
    for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
    return JSON.parse(dec.decode(bytes));
  }
  async function decryptFeed(feed,device){
    if(feed?.v!==1||!feed.recipients||typeof feed.recipients!=='object'||Array.isArray(feed.recipients))throw Error('Invalid encrypted data');
    if(!Object.hasOwn(feed.recipients,device.id))return null;
    const box=feed.recipients[device.id],key=fromB64(box?.key,512),iv=fromB64(box?.iv,12),data=fromB64(box?.data,FEED_LIMIT);
    if(key.length!==256||iv.length!==12||data.length<17)throw Error('Invalid encrypted data');
    const aes=await crypto.subtle.unwrapKey('raw',key,device.privateKey,{name:'RSA-OAEP'},'AES-GCM',false,['decrypt']);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('TeacherDeskInbox-v1:'+device.id),tagLength:128},aes,data);
    const payload=JSON.parse(dec.decode(plain));
    if(payload?.v!==1||!Array.isArray(payload.entries)||payload.entries.length>260)throw Error('Invalid encrypted data');
    const seen=new Set();
    return payload.entries.map(row=>{
      if(!row||typeof row.id!=='string'||!/^[A-Za-z0-9_.:-]{1,180}$/.test(row.id)||seen.has(row.id)||!validDate(row.date)||
        typeof row.title!=='string'||!row.title.trim()||row.title.length>160||typeof row.project!=='string'||!row.project.trim()||row.project.length>100||
        typeof row.body!=='string'||!row.body.trim()||row.body.length>40000)throw Error('Invalid report');
      seen.add(row.id);
      const {id,date,title,project,body}=row;return {id,date,title,project,body};
    });
  }
  function paintConnection(){
    const label=dialog?.querySelector('.tdi-sync-status');
    if(label)label.textContent=connection;
  }
  function stopSync(){
    clearTimeout(timer);timer=undefined;visibilityGeneration++;
    if(wantRefresh)inFlight?.abort();
    if(!teacherVisible()){remote=[];fingerprint='';selected=selected.startsWith('auto:')?'':selected;paintCounter();}
  }
  function runSync(){
    if(!teacherVisible()||document.hidden||inFlight)return;
    const signal=new AbortController();inFlight=signal;
    const generation=visibilityGeneration;
    const still=()=>generation===visibilityGeneration&&teacherVisible()&&!document.hidden;
    let timeout;
    void (async()=>{
      try{
        const hadIdentity=!!identity,d=identity||await hydrateIdentity();
        if(!still())return;
        if(!hadIdentity&&d&&!editing)render();
        if(!d){connection='Connect this browser to get updates automatically.';return;}
        wantRefresh=true;timeout=setTimeout(()=>signal.abort(),15000);
        const url=new URL('./td-inbox-feed.json',location.href);
        if(url.origin!==location.origin)throw Error('Invalid update source');
        const response=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:signal.signal});
        if(!still())return;
        if(response.status===404){connection='Waiting for the first update. Share your connection code with your Dot.';return;}
        if(!response.ok)throw Error('Private updates unavailable');
        const next=await decryptFeed(await readLimited(response),d);
        if(!still())return;
        if(!next){connection='This browser has not been connected yet. Share its connection code with your Dot.';return;}
        connection='Automatic updates are connected.';
        const nextFingerprint=JSON.stringify(next);
        if(nextFingerprint!==fingerprint){
          remote=next;fingerprint=nextFingerprint;paintCounter();if(!editing)render();
        }
      }catch(_){
        if(still())connection=identity?'Updates could not refresh. Your saved copies are unchanged.':'Private storage is not available in this browser.';
      }finally{
        clearTimeout(timeout);inFlight=null;wantRefresh=false;paintConnection();
        if(teacherVisible()&&!document.hidden&&identity)timer=setTimeout(()=>{timer=undefined;runSync();},still()?120000:500);
      }
    })();
  }
  function syncTools(){
    const wrap=dialog.querySelector('.tdi-sync');
    if(!wrap)return;
    const statusLine=el('p',connection,'tdi-sync-status');statusLine.setAttribute('role','status');
    const note=el('p','Connect each browser once. The code is public; the key that reads your updates stays on this browser.');
    const box=el('div','','tdi-actions');
    const connect=act(identity?'Show connection code':'Connect this browser',async()=>{
      connect.disabled=true;connection='Preparing the connection code…';paintConnection();
      try{
        identity=identity||await enroll();
        showCode=true;connection='Copy the connection code and send it to your Dot.';
        if(dialog.open&&!editing)render();
        runSync();
      }catch(_){connection='Could not enable private storage in this browser.';paintConnection();}
      finally{connect.disabled=false;}
    });
    box.append(connect);
    if(identity)box.append(act('Refresh updates',()=>{clearTimeout(timer);runSync();}));
    wrap.replaceChildren(note,statusLine,box);
    if(showCode&&identity){
      const code=el('textarea');code.readOnly=true;code.rows=3;code.value=publicCode();code.setAttribute('aria-label','Connection code');
      code.style.margin='8px 0';code.style.fontFamily='monospace';
      const copy=act('Copy connection code',async()=>{
        try{await navigator.clipboard.writeText(code.value);connection='Connection code copied. Send it to your Dot.';}
        catch(_){code.focus();code.select();connection='Connection code selected. Copy it and send it to your Dot.';}
        paintConnection();
      },true);
      wrap.append(code,copy);
    }
  }
  const safeStorage=(next)=>{
    try{localStorage.setItem(KEY,JSON.stringify(next));entries=next;return true;}
    catch(_){status('Could not save to this browser. Your changes were not stored.');return false;}
  };
  const el=(tag,content,cls)=>{
    const v=document.createElement(tag);
    if(content)v.textContent=content;
    if(cls)v.className=cls;
    return v;
  };
  const act=(label,fn,primary=false)=>{
    const b=el('button',label,primary?'tdi-primary':'');b.type='button';
    b.addEventListener('click',fn);return b;
  };
  function paintCounter(){
    const n=records().filter(e=>!e.archived&&!e.read).length;
    unread.hidden=n===0;unread.textContent=String(n);
    button.setAttribute('aria-label','Teacher Inbox'+(n?', '+n+' unread':''));
  }
  function status(s){if(dialog)dialog.querySelector('.tdi-status').textContent=s;}
  function teacherVisible(){
    return board.hidden&&nav.isConnected&&nav.getClientRects().length>0;
  }
  function showNewsletter(openPreview=false){
    const t=document.getElementById('td-newsletter-tile');
    if(!t){status('The Class Newsletter editor is not ready. Wait for the page to finish loading and try again.');return;}
    const host=dialog.querySelector('.tdi-newsletter-host');
    const accepted=!t.dispatchEvent(new CustomEvent('td-newsletter-inline',{cancelable:true,detail:{host,preview:openPreview}}));
    if(!accepted){status('The inline newsletter view is not ready. Refresh Teacher Desk and try again.');return;}
    dialog.scrollTop=0;status('');
  }
  function init(){
    dialog=el('dialog');
    dialog.id='td-teacher-inbox';dialog.setAttribute('aria-labelledby','tdi-title');
    dialog.innerHTML='<style>'+
'#td-inbox-open{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.3em;min-height:34px;padding:.35em .56em;border:1px solid #879fbc;border-radius:.65em;color:#183652;background:#eaf4ff;font:inherit;font-size:.79rem;font-weight:800;white-space:nowrap;cursor:pointer}'+
'#td-inbox-open .tdi-count{display:inline-grid;min-width:1.3em;height:1.3em;padding:0 .22em;place-items:center;background:#1a5182;color:#fff;border-radius:1em;font-size:.85em}'+
'#td-inbox-open .tdi-count[hidden],#td-inbox-open[hidden]{display:none!important}'+
'#td-teacher-inbox{--tdi-light:#f7faff;--tdi-ink:#18334e;--tdi-line:#c8d9eb;box-sizing:border-box;width:min(930px,calc(100% - 22px));max-height:89vh;max-height:89dvh;overflow:auto;padding:0;border:1px solid #a1b9d0;border-radius:17px;background:var(--tdi-light);color:var(--tdi-ink);font:15px/1.45 system-ui,sans-serif;box-shadow:0 18px 70px #12273e66}'+
'#td-teacher-inbox::backdrop{background:#142540ab}'+
'#td-teacher-inbox .tdi-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:16px 18px;background:#e3efff;border-bottom:1px solid var(--tdi-line)}'+
'#td-teacher-inbox h2,#td-teacher-inbox h3{margin:0;line-height:1.2}'+
'#td-teacher-inbox .tdi-head p,#td-teacher-inbox p{margin:.4em 0}'+
'#td-teacher-inbox .tdi-quick{display:flex;flex-wrap:wrap;gap:9px;padding:13px 18px;border-bottom:1px solid var(--tdi-line);align-items:center}'+
'#td-teacher-inbox .tdi-quick p{flex:1 0 100%;order:1;margin:0;font-size:.83rem;color:#405774}'+
'#td-teacher-inbox .tdi-tabs,#td-teacher-inbox .tdi-actions{display:flex;flex-wrap:wrap;gap:7px;align-items:center}'+
'#td-teacher-inbox .tdi-tabs{padding:12px 18px 0}'+
'#td-teacher-inbox .tdi-actions{margin-top:12px}'+
'#td-teacher-inbox button,#td-teacher-inbox a{box-sizing:border-box;font:inherit;color:#143554;background:#edf4ff;border:1px solid #a9bed8;border-radius:9px;padding:7px 10px;min-height:37px;font-weight:730;cursor:pointer;text-decoration:none}'+
'#td-teacher-inbox .tdi-primary,#td-teacher-inbox button[aria-pressed="true"]{color:#fff;background:#1f537d;border-color:#1f537d}'+
'#td-teacher-inbox button:focus-visible,#td-teacher-inbox a:focus-visible,#td-teacher-inbox input:focus-visible,#td-teacher-inbox textarea:focus-visible,#td-inbox-open:focus-visible{outline:3px solid #bc781c;outline-offset:2px}'+
'#td-teacher-inbox .tdi-grid{display:grid;grid-template-columns:minmax(175px,32%) minmax(0,1fr);gap:12px;padding:13px 18px}'+
'#td-teacher-inbox .tdi-list,#td-teacher-inbox .tdi-view{min-width:0;padding:12px;border:1px solid var(--tdi-line);border-radius:12px;background:#fff}'+
'#td-teacher-inbox .tdi-list button{display:block;width:100%;text-align:left;margin:.35em 0;font-weight:650}'+
'#td-teacher-inbox .tdi-list button.tdi-unread{border-left:4px solid #1d5d8f}'+
'#td-teacher-inbox .tdi-list small{display:block;color:inherit}'+
'#td-teacher-inbox .tdi-body{white-space:pre-wrap;overflow-wrap:anywhere;margin:1em 0}'+
'#td-teacher-inbox label{display:block;margin:.6em 0 .2em;font-weight:750}'+
'#td-teacher-inbox input,#td-teacher-inbox textarea{box-sizing:border-box;border:1px solid #8198b4;border-radius:7px;color:inherit;background:#fff;padding:8px;font:inherit;max-width:100%}'+
'#td-teacher-inbox textarea{width:100%;min-height:140px;resize:vertical}'+
'#td-teacher-inbox .tdi-status{margin:0 18px 13px;font-size:.9rem;min-height:1.4em}'+
'@media(max-width:580px){#td-inbox-open .tdi-nav-label{display:none}#td-teacher-inbox .tdi-grid{grid-template-columns:1fr;gap:8px}#td-teacher-inbox .tdi-list{max-height:170px;overflow:auto}#td-teacher-inbox .tdi-quick,#td-teacher-inbox .tdi-head,#td-teacher-inbox .tdi-tabs,#td-teacher-inbox .tdi-grid{padding-left:11px;padding-right:11px}}'+
'#td-teacher-inbox .tdi-global{position:sticky;top:0;z-index:2;background:var(--tdi-light);box-shadow:0 2px 6px #18334e17}'+
'#td-teacher-inbox .tdi-quick{background:#f0eaff;border-bottom:1px solid #d0bcec}'+
'#td-teacher-inbox .tdi-quick .tdi-label{flex:1 0 100%;font-size:.76rem;letter-spacing:.07em;text-transform:uppercase;color:#56367a}'+
'#td-teacher-inbox .tdi-quick button{background:#fff;color:#45266e;border-color:#aa90ce}'+
'#td-teacher-inbox .tdi-quick .tdi-primary{background:#573685;color:#fff;border-color:#573685}'+
'#td-teacher-inbox .tdi-quick p{color:#56367a}'+
'#td-teacher-inbox .tdi-tabs{background:#e4f5f0;border-bottom:1px solid #b9e0d7;padding-bottom:11px}'+
'#td-teacher-inbox .tdi-tabs button{background:#f9fffd;color:#154c43;border-color:#93c4b9}'+
'#td-teacher-inbox .tdi-tabs button[aria-pressed="true"]{background:#175a4d;color:#fff;border-color:#175a4d}'+
'#td-teacher-inbox .tdi-tabs .tdi-save{background:#ffe6a6;color:#503200;border-color:#cb9b3d}'+
'#td-teacher-inbox .tdi-list{background:#f1faf7;border-color:#b9dcd3}'+
'#td-teacher-inbox .tdi-list h3{color:#184e43}'+
'#td-teacher-inbox .tdi-view h3{color:#18334e}'+
'@media(max-width:580px){#td-teacher-inbox .tdi-head,#td-teacher-inbox .tdi-quick{padding-top:8px;padding-bottom:8px}#td-teacher-inbox .tdi-quick{gap:6px}#td-teacher-inbox .tdi-quick button{font-size:.86rem;min-height:34px;padding:4px 7px}}'+
'#td-teacher-inbox .tdi-reminder-launch{background:#ffe9b1;color:#533900;border-color:#cb9b3d}'+
'#td-teacher-inbox .tdi-reminder{margin-top:12px;padding:11px;border:1px solid #dabe7a;border-radius:10px;background:#fff8e3}'+
'#td-teacher-inbox .tdi-reminder-fields{display:grid;grid-template-columns:minmax(0,2fr) minmax(100px,1fr) minmax(92px,1fr);gap:8px}'+
'#td-teacher-inbox .tdi-reminder-fields input{width:100%}#td-teacher-inbox .tdi-reminder-status:not(:empty){margin-top:10px;font-weight:750}'+
'@media(max-width:650px){#td-teacher-inbox .tdi-reminder-fields{grid-template-columns:repeat(2,minmax(0,1fr))}#td-teacher-inbox .tdi-reminder-fields>div:first-child{grid-column:1/-1}}'+
'</style><div class="tdi-global"><div class="tdi-head"><div><h2 id="tdi-title">📬 Teacher Inbox</h2><p>Friday briefings and your family newsletter review.</p></div></div>'+
'<div class="tdi-quick"></div></div><div class="tdi-newsletter-host"></div><div class="tdi-tabs" role="group" aria-label="Filter messages"></div>'+
'<div class="tdi-grid"><div class="tdi-list" aria-label="Project updates and saved briefings"></div><section class="tdi-view" aria-label="Message"></section></div>'+
'<details class="tdi-sync-details" style="margin:0 18px 10px"><summary>Automatic updates</summary><div class="tdi-sync"></div></details><p class="tdi-status" role="status"></p>';
    const close=act('Close',()=>dialog.close());close.autofocus=true;
    dialog.querySelector('.tdi-head').append(close);
    const quick=dialog.querySelector('.tdi-quick');
    quick.append(el('strong','Family newsletter','tdi-label'),act('Preview saved newsletter',()=>showNewsletter(true),true),act('Open newsletter editor',()=>showNewsletter()),
      el('p','Preview or edit before you approve. Nothing is sent automatically.'));
    List=dialog.querySelector('.tdi-list');View=dialog.querySelector('.tdi-view');
    dialog.addEventListener('close',()=>{dialog.querySelector('.tdi-newsletter-host dialog[open]')?.close();editing='';View.replaceChildren();List.replaceChildren();});
    document.body.append(dialog);
  }
  let reminderDraft=null;
  function reminderForm(item){
    const model=reminderDraft, panel=el('form','','tdi-reminder');panel.id='tdi-reminder-form';
    panel.setAttribute('aria-label','Set up reminder');
    const name=el('input'),date=el('input'),time=el('input');
    name.id='tdi-reminder-name';name.type='text';name.required=true;name.maxLength=140;name.value=model.title;
    date.id='tdi-reminder-date';date.type='date';date.required=true;date.value=model.date;
    time.id='tdi-reminder-time';time.type='time';time.required=true;time.value=model.time;
    name.addEventListener('input',()=>{model.title=name.value;});
    date.addEventListener('change',()=>{model.date=date.value;});
    time.addEventListener('change',()=>{model.time=time.value;});
    const field=(label,input)=>{const w=el('div');const l=el('label',label);l.htmlFor=input.id;w.append(l,input);return w;};
    const fields=el('div','','tdi-reminder-fields');fields.append(field('What to remember',name),field('Date',date),field('Time',time));
    const msg=el('p','','tdi-reminder-status');msg.setAttribute('role','status');
    const selectedTime=()=>{
      if(!panel.reportValidity())return null;
      const d=date.value,t=time.value,when=new Date(d+'T'+t+':00'),now=new Date();
      const correct=validDate(d)&&/^\d{2}:\d{2}$/.test(t)&&Number.isFinite(when.getTime())&&
        (when.getMonth()+1)===Number(d.slice(5,7))&&when.getDate()===Number(d.slice(8))&&when.getHours()===Number(t.slice(0,2))&&when.getMinutes()===Number(t.slice(3));
      if(!correct||!name.value.trim()||when<=now){msg.textContent='Choose a valid date and time in the future.';return null;}
      return {title:name.value.trim(),when,now};
    };
    const download=el('button','Download calendar reminder','tdi-primary');download.type='submit';
    const copy=act('Copy ChatGPT reminder request',async()=>{
      const val=selectedTime();if(!val)return;
      const dateLabel=new Intl.DateTimeFormat('en-US',{dateStyle:'full',timeStyle:'long'}).format(val.when);
      const request='Remind me on '+dateLabel+' to follow up on this Teacher Inbox item: '+val.title+'.';
      try{await navigator.clipboard.writeText(request);msg.textContent='Copied. Paste the request into your ChatGPT chat to schedule it.';}
      catch(_){const fallback=el('textarea');fallback.readOnly=true;fallback.value=request;fallback.setAttribute('aria-label','Reminder request to copy');panel.append(fallback);fallback.focus();fallback.select();msg.textContent='Copy the selected request and paste it into your ChatGPT chat.';}
    });
    const cancel=act('Cancel',()=>{reminderDraft=null;render();View.querySelector('[aria-controls=tdi-reminder-form]')?.focus();});
    const controls=el('div','','tdi-actions');controls.append(download,copy,cancel);
    panel.append(el('h3','Set up reminder'),el('p','Use your calendar, or copy a request to schedule it in ChatGPT. Times use this browser’s time zone.'),fields,controls,msg);
    panel.addEventListener('submit',e=>{
      e.preventDefault();const val=selectedTime();if(!val)return;
      const uid=(globalThis.crypto?.randomUUID?.()||('td-'+Date.now()+'-'+Math.random().toString(36).slice(2)))+'@teacher-desk';
      const url=URL.createObjectURL(new Blob([reminderIcs({...val,uid})],{type:'text/calendar;charset=utf-8'}));
      const a=el('a');a.href=url;a.download='teacher-inbox-reminder.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      msg.textContent='Downloaded. Add the file to your calendar to turn on the alert.';
    });
    return panel;
  }
  function render(){
    if(!dialog?.open)return;
    const bar=dialog.querySelector('.tdi-tabs');
    bar.replaceChildren();
    for(const [key,label] of [['all','Inbox'],['unread','Unread'],['archive','Archived']]){
      const t=act(label,()=>{filter=key;selected='';editing='';status('');render();});
      t.setAttribute('aria-pressed',String(key===filter));bar.append(t);
    }
    const saveButton=act('Save a briefing',()=>{editing='new';status('');render();View.querySelector('input')?.focus();});
    saveButton.classList.add('tdi-save');bar.append(saveButton);
    syncTools();
    const shown=records().filter(e=>filter==='archive'?e.archived:!e.archived&&(filter!=='unread'||!e.read))
      .sort((a,b)=>b.date.localeCompare(a.date));
    List.replaceChildren(el('h3',remote.length?'Project updates':'Saved briefings'));
    if(!shown.length)List.append(el('p',filter==='archive'?'Nothing archived.':filter==='unread'?'No unread briefings.':'None saved yet.'));
    for(const m of shown){
      const row=act(m.title,()=>{
        selected=m.rowId;editing='';status('');render();
        View.querySelector('h3')?.focus();
      });
      row.setAttribute('aria-pressed',String(selected===m.rowId));
      if(!m.read)row.classList.add('tdi-unread');
      row.append(el('small',[m.project,pretty(m.date),!m.read?'Unread':''].filter(Boolean).join(' · ')));
      List.append(row);
    }
    View.replaceChildren();
    if(editing){
      const old=editing==='new'?null:entries.find(m=>m.date===editing);
      const form=el('form'), d=el('input'), body=el('textarea'), dateLabel=el('label','Briefing date'), bodyLabel=el('label','Paste the briefing from ChatGPT');
      const actions=el('div','','tdi-actions');
      dateLabel.htmlFor=d.id='tdi-date';d.type='date';d.required=true;d.value=old?.date||easternDay();
      bodyLabel.htmlFor=body.id='tdi-text';body.required=true;body.maxLength=40000;body.value=old?.body||'';
      const save=el('button',old?'Save changes':'Save to Inbox','tdi-primary');save.type='submit';
      actions.append(save,act('Cancel',()=>{editing='';status('');render();}));
      form.append(el('h3',old?'Edit saved briefing':'Save a briefing'),dateLabel,d,bodyLabel,body,actions);
      form.addEventListener('submit',e=>{
        e.preventDefault();const value=body.value.trim();
        if(!validDate(d.value)||!value){status('Choose a valid date and paste the briefing first.');return;}
        if(entries.some(m=>m.date===d.value&&m.date!==old?.date)){status('There is already a saved briefing for that date. Open it and choose Edit instead.');return;}
        const keep=entries.filter(m=>m.date!==old?.date);
        if(keep.length>=52){status('This browser has reached 52 saved briefings. No new copy was saved.');return;}
        const next=[...keep,{date:d.value,body:value,read:old?.read||false,archived:old?.archived||false}];
        if(!safeStorage(next))return;
        filter=old?.archived?'archive':'all';selected=manualId(d.value);editing='';paintCounter();render();status('Saved on this browser.');
      });
      View.append(form);return;
    }
    const item=records().find(m=>m.rowId===selected);
    if(!item){
      View.append(el('h3','Fourth-Grade Friday Briefing'),
        el('p','Connect this browser under Automatic updates to receive briefings here.'),
        el('p','You can still save a copy manually. Saved copies and reading status stay in this browser.'));
      return;
    }
    const heading=el('h3',item.title);heading.tabIndex=-1;
    const actions=el('div','','tdi-actions');
    const update=(changes,message)=>{
      const next=entries.map(m=>m.date===item.date?{...m,...changes}:m);
      let saved;
      if(item.auto){
        const updated=new Map(flags);updated.set(item.id,{read:item.read,archived:item.archived,...changes});
        try{localStorage.setItem(AUTO,JSON.stringify(Object.fromEntries([...updated].slice(-300))));flags=updated;saved=true;}
        catch(_){status('Could not save to this browser. Your changes were not stored.');}
      }else saved=safeStorage(next);
      if(saved){
        if(changes.archived===true){
          const position=shown.findIndex(m=>m.rowId===item.rowId);
          const remaining=shown.filter(m=>m.rowId!==item.rowId);
          selected=remaining[Math.min(Math.max(0,position),remaining.length-1)]?.rowId||'';
          if(reminderDraft?.row===item.rowId)reminderDraft=null;
        }else if(changes.archived===false)filter='all';
        else if(filter==='unread'&&changes.read)filter='all';
        paintCounter();render();status(message);
        if(changes.archived===true)
          (List.querySelector('[aria-pressed="true"]')||dialog.querySelector('.tdi-tabs [aria-pressed="true"]'))?.focus();
      }
    };
    actions.append(
      act(item.read?'Mark unread':'Mark as read',()=>update({read:!item.read},item.read?'Marked unread.':'Marked as read.')),
      act(item.archived?'Move to inbox':'Archive',()=>update({archived:!item.archived},item.archived?'Moved to inbox.':'Archived.'))
    );
    const configuring=reminderDraft?.row===item.rowId;
    const reminder=act('Set up reminder',()=>{
      reminderDraft=configuring?null:{row:item.rowId,title:('Review '+item.title).slice(0,140),date:'',time:'13:05'};
      render();
      if(reminderDraft)View.querySelector('#tdi-reminder-date')?.focus();
    });
    reminder.classList.add('tdi-reminder-launch');reminder.setAttribute('aria-expanded',String(configuring));reminder.setAttribute('aria-controls','tdi-reminder-form');
    actions.append(reminder);
    if(!item.auto)actions.append(act('Edit',()=>{editing=item.date;status('');render();View.querySelector('textarea')?.focus();}));
    const isVocabulary=item.auto&&item.project==='Teacher Desk'&&item.rowId.startsWith('auto:vocab-')&&item.body.startsWith('TEACHER_VOCAB_REVIEW_V1\n');
    if(isVocabulary){
      const review=window.tdVocabularyInboxReview, batch=review?.describe(item.body);
      const info=batch?batch.covered+' of '+batch.words+' '+(batch.words===1?'word has':'words have')+' a recommendation · '+batch.choices+' '+(batch.choices===1?'recommended picture':'recommended pictures')+'. Uploaded slides will also be checked. Only approved pictures appear in Class View.':'These picture cards aren’t ready to open. Refresh Teacher Desk and try again.';
      const reviewPanel=el('section','','tdi-body');
      reviewPanel.append(el('p',info));
      if(batch)reviewPanel.append(act('Review vocabulary pictures',()=>{
        if(!teacherVisible()||!review.open(item.body))status('Could not open the picture cards. Refresh Teacher Desk and try again.');
      },true));
      View.append(heading,el('p',item.project+' · '+pretty(item.date)),reviewPanel,actions);
    }else View.append(heading,el('p',item.project+' · '+pretty(item.date)),el('div',item.body,'tdi-body'),actions);
    if(configuring)View.append(reminderForm(item));
  }
  button=act('📬',()=>{
    if(!teacherVisible())return;
    if(!dialog)init();
    entries=load();paintCounter();
    if(!dialog.open){dialog.showModal();status('');render();}
    clearTimeout(timer);runSync();
  });
  button.id='td-inbox-open';button.title='Teacher Inbox';button.setAttribute('aria-haspopup','dialog');
  button.append(el('span','Inbox','tdi-nav-label'));
  unread=el('span','','tdi-count');unread.setAttribute('aria-hidden','true');button.append(unread);
  // Keep the nav accessible on both Daily and Planning; never show on the student board.
  const settings=nav.querySelector('[aria-label="Settings and more links"]');
  if(settings?.parentElement===nav)nav.insertBefore(button,settings);
  else if(settings?.parentElement?.parentElement===nav)nav.insertBefore(button,settings.parentElement);
  else nav.append(button);
  const navStyle=el('style');navStyle.textContent='#td-inbox-open{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.3em;min-height:34px;padding:.35em .56em;border:1px solid #879fbc;border-radius:.65em;color:#183652;background:#eaf4ff;font:inherit;font-size:.79rem;font-weight:800;white-space:nowrap;cursor:pointer}#td-inbox-open .tdi-count{padding:0 .24em;background:#1a5182;color:white;border-radius:1em}#td-inbox-open[hidden],#td-inbox-open .tdi-count[hidden]{display:none!important}@media(max-width:580px){#td-inbox-open .tdi-nav-label{display:none}}';
  document.head.append(navStyle);
  function showIfTeacher(){
    button.hidden=!teacherVisible();
    if(button.hidden){stopSync();if(dialog?.open)dialog.close();}
    else if(!timer)runSync();
  }
  const watch=new MutationObserver(showIfTeacher);
  watch.observe(board,{attributes:true,attributeFilter:['hidden','class','style']});
  watch.observe(document.getElementById('deskUI'),{attributes:true,attributeFilter:['hidden','class','style']});
  window.addEventListener('storage',e=>{if(e.key===KEY||e.key===AUTO){entries=load();flags=readFlags();paintCounter();if(!editing)render();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSync();else runSync();});
  paintCounter();showIfTeacher();
  return true;
  }
  if(!mount()&&document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
})();