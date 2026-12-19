/* Teacher Desk Inbox. Loaded only by the unlocked teacher dashboard. */
(() => {
  'use strict';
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
  let entries=load(),selected='',filter='all',editing='',dialog,List,View,unread,button;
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
    const n=entries.filter(e=>!e.archived&&!e.read).length;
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
'</style><div class="tdi-global"><div class="tdi-head"><div><h2 id="tdi-title">📬 Teacher Inbox</h2><p>Friday briefings and your family newsletter review.</p></div></div>'+
'<div class="tdi-quick"></div></div><div class="tdi-newsletter-host"></div><div class="tdi-tabs" role="group" aria-label="Filter messages"></div>'+
'<div class="tdi-grid"><div class="tdi-list" aria-label="Saved briefings"></div><section class="tdi-view" aria-label="Message"></section></div>'+
'<p class="tdi-status" role="status"></p>';
    const close=act('Close',()=>dialog.close());close.autofocus=true;
    dialog.querySelector('.tdi-head').append(close);
    const quick=dialog.querySelector('.tdi-quick');
    quick.append(el('strong','Family newsletter','tdi-label'),act('Preview saved newsletter',()=>showNewsletter(true),true),act('Open newsletter editor',()=>showNewsletter()),
      el('p','Preview or edit before you approve. Nothing is sent automatically.'));
    List=dialog.querySelector('.tdi-list');View=dialog.querySelector('.tdi-view');
    dialog.addEventListener('close',()=>{dialog.querySelector('.tdi-newsletter-host dialog[open]')?.close();editing='';View.replaceChildren();List.replaceChildren();});
    document.body.append(dialog);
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
    const shown=entries.filter(e=>filter==='archive'?e.archived:!e.archived&&(filter!=='unread'||!e.read))
      .sort((a,b)=>b.date.localeCompare(a.date));
    List.replaceChildren(el('h3','Saved briefings'));
    if(!shown.length)List.append(el('p',filter==='archive'?'Nothing archived.':filter==='unread'?'No unread briefings.':'None saved yet.'));
    for(const m of shown){
      const row=act(TITLE,()=>{
        selected=m.date;editing='';status('');render();
        View.querySelector('h3')?.focus();
      });
      row.setAttribute('aria-pressed',String(selected===m.date));
      if(!m.read)row.classList.add('tdi-unread');
      row.append(el('small',pretty(m.date)+(m.read?'':' · Unread')));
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
        filter=old?.archived?'archive':'all';selected=d.value;editing='';paintCounter();render();status('Saved on this browser.');
      });
      View.append(form);return;
    }
    const item=entries.find(m=>m.date===selected);
    if(!item){
      View.append(el('h3','Fourth-Grade Friday Briefing'),
        el('p','Friday briefings arrive in ChatGPT.'),
        el('p','To keep a copy here, select Save a briefing and paste it. Saved copies stay in this browser.'));
      return;
    }
    const heading=el('h3',TITLE);heading.tabIndex=-1;
    const actions=el('div','','tdi-actions');
    const update=(changes,message)=>{
      const next=entries.map(m=>m.date===item.date?{...m,...changes}:m);
      if(safeStorage(next)){if(changes.archived!==undefined){filter=changes.archived?'archive':'all';}
        else if(filter==='unread'&&changes.read)filter='all';
        paintCounter();render();status(message);}
    };
    actions.append(
      act(item.read?'Mark unread':'Mark as read',()=>update({read:!item.read},item.read?'Marked unread.':'Marked as read.')),
      act(item.archived?'Move to inbox':'Archive',()=>update({archived:!item.archived},item.archived?'Moved to inbox.':'Archived.')),
      act('Edit',()=>{editing=item.date;status('');render();View.querySelector('textarea')?.focus();})
    );
    View.append(heading,el('p',pretty(item.date)),el('div',item.body,'tdi-body'),actions);
  }
  button=act('📬',()=>{
    if(!teacherVisible())return;
    if(!dialog)init();
    entries=load();paintCounter();
    if(!dialog.open){dialog.showModal();status('');render();}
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
    if(button.hidden&&dialog?.open)dialog.close();
  }
  const watch=new MutationObserver(showIfTeacher);
  watch.observe(board,{attributes:true,attributeFilter:['hidden','class','style']});
  watch.observe(document.getElementById('deskUI'),{attributes:true,attributeFilter:['hidden','class','style']});
  window.addEventListener('storage',e=>{if(e.key===KEY){entries=load();paintCounter();if(!editing)render();}});
  paintCounter();showIfTeacher();
  return true;
  }
  if(!mount()&&document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
})();