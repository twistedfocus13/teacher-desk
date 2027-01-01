/* Shared responsive panel stage, Teacher Desk & read-only Team View.
   Presentation only: no data, credentials, storage, requests, or copied DOM.
   Native popover keeps original ancestors and delegated handlers intact. */
(()=>{
'use strict';
const team=document.querySelector('#app > #main');
const desk=document.querySelector('body > main');
const teacher=!team&&desk&&document.querySelector('#deskUI > nav')&&!new URLSearchParams(location.search).has('board');
if(!team&&!teacher)return;
const root=team||desk;
const teacherTitles={schedCard:'Today’s Schedule',todoCard:'To-Do',testCard:'Testing Coming Up',ibCard:'Updates Inbox',raCard:'Read-Aloud',weekCard:'Weekly Schedule',bhCard:'Behavior Flowchart',monthCard:'Monthly Calendar',readingCard:'Reading & Writing',mathCard:'Math',vaCard:'VA Studies',notesCard:'Notes',wpCard:'Weekly Plans',upCard:'Unit Plans',aboutCard:'About this page'};
const teamSelectors='.side-l > .changes,.side-r > .tday,.mid > .card:not(.empty)';
const enabled=()=>team?!document.getElementById('app').hidden:!document.body.classList.contains('kv-on')&&!!document.querySelector('#deskUI > nav')&&!document.querySelector('#kidView:not([hidden])');
const visible=e=>!!e?.isConnected&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
const titleFor=p=>teacher?teacherTitles[p.id]:p.matches('.changes')?'What changed':p.matches('.tday')?'Today’s schedule':p.matches('.must-print')?'Print for this day':p.matches('.pp')?'Other print resources':p.matches('.moc')?'Monthly calendar':p.matches('.sub-contingencies')?'Sub plan contingencies':'Shared plans';
const style=document.createElement('style');
style.id='td-expand-panels-style';
style.textContent=`
.td-expand-control{float:right;position:relative;z-index:2;box-sizing:border-box;max-width:100%;min-height:36px;margin:0 0 .25rem .5rem;padding:.31rem .68rem;border:1px solid color-mix(in srgb,var(--ink,#28334b) 26%,transparent);border-radius:.6rem;background:var(--card,#fff);color:var(--ink,#28334b);font:700 .78rem/1.25 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.td-expand-control:focus-visible{outline:3px solid #3b82f6;outline-offset:2px}
details:not([open]) > .td-expand-control{display:none!important}
body.kv-on .td-expand-control,body.kv-on [data-td-expanded]{display:none!important}
@media (pointer:coarse){.td-expand-control{min-height:44px}}
@media screen{
body:not(.kv-on) [data-td-expanded]{position:fixed!important;inset:clamp(6px,1.8vw,24px)!important;box-sizing:border-box!important;display:block!important;visibility:visible!important;width:min(1120px,calc(100vw - 2 * clamp(6px,1.8vw,24px)))!important;min-width:0!important;max-width:100%!important;height:max-content!important;min-height:0!important;max-height:calc(100dvh - 2 * clamp(6px,1.8vw,24px))!important;margin:auto!important;overflow:auto!important;overscroll-behavior:contain;transform:none!important;z-index:100000!important;padding:clamp(10px,2vw,24px)!important;box-shadow:0 14px 55px #14224450;border-radius:14px;scrollbar-gutter:stable}
body:not(.kv-on) [data-td-expanded]::backdrop{background:#16203b87}
[data-td-expanded] > .td-expand-control{position:sticky;top:0;float:none;display:block;margin:0 0 .5rem auto;min-height:44px;z-index:12;background:var(--card,#fff);box-shadow:0 2px 8px #14224424}
[data-td-expanded] :is(img,svg,video,iframe,pre,table){max-width:100%}
[data-td-expanded] :is(h1,h2,h3,p,li,a,label,summary){overflow-wrap:anywhere}
[data-td-expanded] :is(input:not([type=checkbox]):not([type=radio]),select,textarea){max-width:100%;min-width:0}
[data-td-expanded] .td-expand-control{touch-action:manipulation}
.td-expand-fallback-shade{position:fixed;inset:0;background:#16203b87;z-index:99999}
}
@media(prefers-reduced-motion:no-preference){[data-td-expanded]{animation:tdPanelReveal .16s ease-out}@keyframes tdPanelReveal{from{opacity:.72}to{opacity:1}}}
@media print{.td-expand-control,.td-expand-fallback-shade{display:none!important}}
`;
document.head.append(style);
let active=null,queued=false;
const controls=new WeakMap();
const candidates=()=>team?[...root.querySelectorAll(teamSelectors)]:[...root.children].filter(p=>Object.hasOwn(teacherTitles,p.id));
const normalLabel=(b,p)=>{b.textContent='Expand';b.setAttribute('aria-label','Expand '+titleFor(p));b.setAttribute('aria-expanded','false');};
const setAttr=(el,name,value)=>value===null?el.removeAttribute(name):el.setAttribute(name,value);
function finish(record,returnFocus=true){
  if(active!==record)return;
  active=null;
  const {panel,button,role,label,scroll,bodyOverflow,shade,originalPopover}=record;
  panel.removeAttribute('data-td-expanded');
  setAttr(panel,'popover',originalPopover);setAttr(panel,'role',role);setAttr(panel,'aria-label',label);
  shade?.remove();
  document.body.style.overflow=bodyOverflow;
  panel.scrollTop=scroll;
  normalLabel(button,panel);
  if(returnFocus&&enabled()&&visible(button))button.focus({preventScroll:true});
}
function close(returnFocus=true){
  const r=active;if(!r||r.closing)return;
  r.closing=true;
  if(r.native&&r.panel.matches(':popover-open')){try{r.panel.hidePopover()}catch{}}
  finish(r,returnFocus);
}
function open(panel,button){
  if(active||!enabled()||!visible(button)||!panel.isConnected)return;
  const native=typeof panel.showPopover==='function'&&!panel.hasAttribute('popover');
  const rec={panel,button,native,originalPopover:panel.getAttribute('popover'),role:panel.getAttribute('role'),label:panel.getAttribute('aria-label'),scroll:panel.scrollTop,bodyOverflow:document.body.style.overflow,shade:null};
  active=rec;panel.setAttribute('data-td-expanded','');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label',titleFor(panel));
  button.textContent='Return';button.setAttribute('aria-label','Return to dashboard');button.setAttribute('aria-expanded','true');
  try{
    if(native){panel.setAttribute('popover','auto');panel.showPopover();}
    else{const shade=document.createElement('div');shade.className='td-expand-fallback-shade';shade.setAttribute('aria-hidden','true');shade.addEventListener('click',()=>close());document.body.append(shade);rec.shade=shade;}
    document.body.style.overflow='hidden';
    panel.scrollTop=0;button.focus({preventScroll:true});
  }catch{finish(rec);}
}
function render(){
  queued=false;
  if(active&&(!enabled()||!active.panel.isConnected||!visible(active.panel)||(active.panel.tagName==='DETAILS'&&!active.panel.open)))close(false);
  // Do not cover the existing custom Team popup, or another native dialog opened by the teacher.
  if(active&&(team&&document.querySelector('#flow:not([hidden]),#plist:not([hidden]),#tray:not([hidden])')||[...document.querySelectorAll('dialog[open]')].some(d=>!active.panel.contains(d)&&visible(d))))close(false);
  if(!enabled())return;
  for(const p of candidates()){
    if(controls.has(p)&&p.contains(controls.get(p)))continue;
    const b=document.createElement('button');b.type='button';b.className='td-expand-control noprint';b.setAttribute('aria-haspopup','dialog');normalLabel(b,p);
    controls.set(p,b);
    if(p.tagName==='DETAILS'){const summary=p.querySelector(':scope > summary');if(!summary)continue;summary.after(b);}
    else p.prepend(b);
    b.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();if(active?.panel===p)close();else open(p,b)});
    p.addEventListener('toggle',e=>{if(active?.panel===p&&!active.closing&&active.native&&e.newState==='closed'&&!p.matches(':popover-open'))finish(active)});
  }
}
function queue(){if(!queued){queued=true;queueMicrotask(render)}}
document.addEventListener('keydown',e=>{
  if(!active)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}
  if(e.key!=='Tab')return;
  const nodes=[...active.panel.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),textarea:not([disabled]),select:not([disabled]),summary,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]')].filter(x=>visible(x)&&x.tabIndex>=0);
  if(!nodes.length){e.preventDefault();active.button.focus();return;}
  if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus();}
  else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus();}
},true);
document.addEventListener('focusin',e=>{if(active&&!active.closing&&!active.panel.contains(e.target)&&e.target!==document.body)close(false)});
window.addEventListener('beforeprint',()=>close(false));
const observer=new MutationObserver(queue);
observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','open']});
observer.observe(document.body,{attributes:true,attributeFilter:['class']});
for(const selector of ['#kidView','#app','#flow','#plist','#tray']){
  const el=document.querySelector(selector);if(el&&el!==root)observer.observe(el,{attributes:true,attributeFilter:['hidden','class','open']});
}
const other=new MutationObserver(queue);other.observe(document.body,{childList:true});
document.addEventListener('click',()=>{if(active)queue()});
render();
})();
