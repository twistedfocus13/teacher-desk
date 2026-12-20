/* Canvas New Quizzes QTI 1.2 writer. Format reference: Instructure/qti’s
 * items_1.2/stimulus_with_child_item.xml, multiple_answer_canvas.xml and
 * single_fib.xml fixtures. Material orientation is the stimulus position. */
function tdCanvasNewQuizFormat(){
  'use strict';
  const HEAD='<?xml version="1.0" encoding="UTF-8"?>\n';
  const QNS='http://www.imsglobal.org/xsd/ims_qtiasiv1p2';
  const XSI='http://www.w3.org/2001/XMLSchema-instance';
  const clean=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'');
  const x=s=>clean(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const html=s=>clean(s).split(/\r?\n(?:[ \t]*\r?\n)+/).map(v=>'<p>'+x(v).replace(/\r?\n/g,'<br/>')+'</p>').join('');
  const field=(name,value)=>'<qtimetadatafield><fieldlabel>'+x(name)+'</fieldlabel><fieldentry>'+x(value)+'</fieldentry></qtimetadatafield>';
  const material=(body,orientation)=>'<material'+(orientation?' orientation="'+x(orientation)+'"':'')+'><mattext texttype="text/html">'+x(body)+'</mattext></material>';
  const condition=v=>'<respcondition continue="No"><conditionvar>'+v+'</conditionvar><setvar action="Set" varname="SCORE">100</setvar></respcondition>';
  const ident=(token,index)=>'i'+token+String(index+1).padStart(3,'0');
  const vEq=v=>'<varequal respident="response1">'+x(v)+'</varequal>';
  // An explicit passage in this editor is often headed "Passage A:"; ordinary
  // short directions are kept with the next item, not made a stimulus.
  function blockType(value){
    const t=clean(value).trim(), lines=t.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    if(lines.some(l=>/^passage(?:\s+[a-z0-9]{1,6})?\s*[:–—-]/i.test(l)))return 'stimulus';
    const body=lines.filter(l=>!/^directions?\s*[:–—-]/i.test(l));
    const words=(body.join(' ').match(/[\p{L}\p{N}]+/gu)||[]).length;
    const narrative=body.some(l=>/^\s*\d{1,2}\s+[A-Z“"‘']/.test(l));
    if(narrative&&words>=35||words>=75&&!/^directions?\s*[:–—-]/i.test(t))return 'stimulus';
    return 'directions';
  }
  function prepare(quiz){
    if(!quiz||!Array.isArray(quiz.questions)||quiz.questions.length>200)throw Error('No valid quiz was selected.');
    const token=String(quiz.id||Date.now().toString(36)+Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/gi,'').slice(0,64)||'quiz';
    const qid='q'+token, mid='m'+token, aid='a'+token, path=qid+'/'+qid+'.xml', metaPath=qid+'/assessment_meta.xml';
    const title=clean(quiz.title).trim();
    if(!title)throw Error('Add a quiz title before downloading.');
    const types={text:'text_only_question',essay:'essay_question',short:'short_answer_question',mc:'multiple_choice_question',multi:'multiple_answers_question'}, files=[];
    let points=0,count=0,stimuli=0,active='',hits=0,seq=0,mediaSize=0,directions='';
    function assertAttached(){
      if(active&&!hits)throw Error('The passage at the end of a section has no question. Move it before the related questions.');
    }
    const items=quiz.questions.map((q,j)=>{
      if(!q||!Object.hasOwn(types,q.type)||!clean(q.text).trim())throw Error('Check entry '+(j+1)+': it needs a supported type and text.');
      const id=ident(token,j),type=q.type,stimulus=type==='text',pt=stimulus?0:Number(q.points);
      if(!Number.isFinite(pt)||pt<0||pt>1000)throw Error('Check points for entry '+(j+1)+'.');
      const base=field('question_type',types[type])+field('points_possible',pt);
      const prompt=html(q.text);
      let extras='',interact='',result='',names=[];
      if(Array.isArray(q.images)){
        if(q.images.length>10)throw Error('Too many model images in entry '+(j+1)+'.');
        for(const image of q.images){
          const match=typeof image?.src==='string'&&image.src.match(/^data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+)$/);
          if(!match)throw Error('Model image for entry '+(j+1)+' cannot be bundled. Add the original model as a PNG or JPEG.');
          if(match[2].length>8000000)throw Error('A question model exceeds the import size limit.');
          const ext=match[1]==='jpeg'?'jpg':match[1],name='web_resources/model-'+(++seq)+'.'+ext, bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
          if(!bytes.length||bytes.length>6000000)throw Error('A question model exceeds the import size limit.');
          mediaSize+=bytes.length;if(mediaSize>24000000)throw Error('The quiz models are too large to bundle.');
          files.push([name,bytes]);
          extras+='<p><img src="$IMS_CC_FILE_BASE$/'+name+'" alt="'+x(image.alt||'Question model')+'"/></p>';
        }
      }
      const lead=directions;directions='';
      if(stimulus&&(q.block||blockType(q.text))==='directions'){
        assertAttached();active='';hits=0;
        directions=lead+'<section>'+prompt+extras+'</section>';
        return '';
      }
      if(stimulus){
        assertAttached();active=id;hits=0;stimuli++;
        const label=clean(q.title).trim()||clean(q.text).split(/\r?\n/)[0].trim().slice(0,100)||'Read first';
        return '<item ident="'+id+'" title="'+x(label)+'" instructions="'+x(q.instructions||'Read the passage or directions. Then answer the attached questions.')+'"><itemmetadata><qtimetadata>'+
          base+field('original_answer_ids','')+field('assessment_question_identifierref','r'+id)+
          '</qtimetadata></itemmetadata><presentation>'+material(lead+prompt+extras,'left')+'</presentation></item>';
      }
      count++;points+=pt;if(active)hits++;
      const kind=type==='mc'||type==='multi';
      if(kind){
        const choices=q.choices, correct=q.correct;
        if(!Array.isArray(choices)||choices.length<2||choices.length>25||choices.some(v=>!clean(v).trim())||!Array.isArray(correct)||!correct.length||correct.some(a=>!Number.isInteger(a)||a<0||a>=choices.length)||(type==='mc'&&correct.length!==1))
          throw Error('Check the choices and answer key for question '+count+'.');
        const set=new Set(correct);
        names=choices.map((_,i)=>id+'c'+(i+1));
        interact='<response_lid ident="response1" rcardinality="'+(type==='multi'?'Multiple':'Single')+'"><render_choice shuffle="No">'+
          choices.map((value,i)=>'<response_label ident="'+names[i]+'">'+material(html(value))+'</response_label>').join('')+'</render_choice></response_lid>';
        result=condition(type==='mc'?vEq(names[correct[0]]):'<and>'+names.map((v,k)=>set.has(k)?vEq(v):'<not>'+vEq(v)+'</not>').join('')+'</and>');
      }else{
        interact='<response_str ident="response1" rcardinality="Single"><render_fib><response_label ident="answer1" rshuffle="No"/></render_fib></response_str>';
        if(type==='short'){
          const answers=Array.isArray(q.answers)?[...new Set(q.answers.map(a=>clean(a).trim()).filter(Boolean))]:[];
          if(!answers.length||answers.length>100)throw Error('Enter an accepted text answer for question '+count+'.');
          result=condition(answers.map(a=>'<varequal respident="response1" case="No">'+x(a)+'</varequal>').join(''));
        }else result='<respcondition continue="No"><conditionvar><other/></conditionvar></respcondition>';
      }
      return '<item ident="'+id+'" title="'+x(q.title||'Question '+count)+'"><itemmetadata><qtimetadata>'+base+
        field('original_answer_ids',names.join(','))+field('assessment_question_identifierref','r'+id)+(active?field('parent_stimulus_item_ident',active):'')+
        '</qtimetadata></itemmetadata><presentation>'+material(lead+prompt+extras)+interact+'</presentation><resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes>'+result+'</resprocessing></item>';
    });
    if(!count)throw Error('There are no questions to download. Add at least one question first.');
    assertAttached();
    if(directions)throw Error('Put directions before the question or passage they go with.');
    const quizXml=HEAD+'<questestinterop xmlns="'+QNS+'" xmlns:xsi="'+XSI+'" xsi:schemaLocation="'+QNS+' https://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd"><assessment ident="'+qid+'" title="'+x(title)+'"><qtimetadata>'+field('cc_maxattempts',1)+'</qtimetadata><section ident="root_section">'+items.join('')+'</section></assessment></questestinterop>';
    const meta=HEAD+'<quiz xmlns="http://canvas.instructure.com/xsd/cccv1p0" identifier="'+qid+'"><title>'+x(title)+'</title><description>'+x(quiz.instructions?html(quiz.instructions):'')+'</description><shuffle_answers>false</shuffle_answers><quiz_type>assignment</quiz_type><points_possible>'+points+'</points_possible><allowed_attempts>1</allowed_attempts><one_question_at_a_time>false</one_question_at_a_time><available>false</available><assignment identifier="'+aid+'"><title>'+x(title)+'</title><workflow_state>unpublished</workflow_state><quiz_identifierref>'+qid+'</quiz_identifierref><points_possible>'+points+'</points_possible><grading_type>points</grading_type><submission_types>online_quiz</submission_types></assignment></quiz>';
    const assets=files.map(([name])=>'<file href="'+x(name)+'"/>').join('');
    const manifest=HEAD+'<manifest identifier="'+mid+'" xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1"><metadata><schema>IMS Content</schema><schemaversion>1.1.3</schemaversion></metadata><organizations/><resources><resource identifier="'+qid+'" type="imsqti_xmlv1p2" href="'+path+'"><file href="'+path+'"/>'+assets+'<dependency identifierref="'+mid+'_meta"/></resource><resource identifier="'+mid+'_meta" type="associatedcontent/imscc_xmlv1p1/learning-application-resource" href="'+metaPath+'"><file href="'+metaPath+'"/></resource></resources></manifest>';
    return {files:[['imsmanifest.xml',manifest],[path,quizXml],[metaPath,meta],...files],count,stimuli,points,title};
  }
  const table=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  function zip(files){
    const enc=new TextEncoder(),parts=[],central=[];
    const u16=n=>[n&255,(n>>>8)&255],u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
    const crc=bytes=>{let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;};
    let off=0;
    for(const [name,data] of files){
      const nb=enc.encode(name), db=data instanceof Uint8Array?data:enc.encode(data);
      const rec=[...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0x21),...u32(crc(db)),...u32(db.length),...u32(db.length),...u16(nb.length),...u16(0)];
      parts.push(new Uint8Array([0x50,0x4b,3,4,...rec]),nb,db);
      central.push(new Uint8Array([0x50,0x4b,1,2,...u16(20),...rec,...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nb);
      off+=30+nb.length+db.length;
    }
    const cs=central.reduce((n,v)=>n+v.length,0);
    return new Blob([...parts,...central,new Uint8Array([0x50,0x4b,5,6,0,0,0,0,...u16(files.length),...u16(files.length),...u32(cs),...u32(off),0,0])],{type:'application/zip'});
  }
  return {prepare,zip,blockType};
}

function tdInstallCanvasNewQuiz(){
  if(!document.getElementById('deskUI')||document.getElementById('td-canvas-new-style'))return;
  const format=tdCanvasNewQuizFormat(), placement=new Map();
  const style=document.createElement('style');style.id='td-canvas-new-style';
  style.textContent='#cqQuiz .td-cq-new{background:#21638f;color:white;border:1px solid #164c74;border-radius:.6em;padding:.42em .6em;font:inherit;font-weight:780;cursor:pointer}#cqQuiz .td-cq-new:focus-visible{outline:2px solid #184f87;outline-offset:3px}#cqQuiz .td-cq-new-note{color:inherit;font-size:.84rem;line-height:1.35;margin:.6em 0}#cqQuiz .td-cq-new-note[role=status]:empty{display:none}#cqQuiz .td-cq-place{display:flex;flex-wrap:wrap;align-items:center;gap:.4em;font-size:.84rem;margin:.4em 0}#cqQuiz .td-cq-place select{font:inherit;max-width:100%}';
  document.head.append(style);
  const titleOf=box=>box.querySelector(':scope > .cq-top > b')?.textContent.trim().replace(/^📝\s*/,'')||'';
  const rows=box=>[...box.querySelectorAll(':scope > .cq-qs > .cq-q')];
  const choiceID=(n,attribute)=>n.getAttribute(attribute)?.split('|').pop();
  function choiceKey(box,area){return titleOf(box)+'|'+area.dataset.cqText;}
  function fromForm(box){
    const questions=rows(box).map((row,index)=>{
      const textarea=row.querySelector(':scope > textarea[data-cq-text]');
      if(!textarea)throw Error('Could not read question entry '+(index+1)+'.');
      const text=textarea.value;
      const images=[...row.querySelectorAll('img')].filter(im=>/^data:image\//.test(im.getAttribute('src')||'')||im.closest('[data-cq-image],.cq-image,.cq-model')).map(im=>({src:im.getAttribute('src'),alt:im.alt}));
      if(row.classList.contains('cq-txt')){
        const block=row.querySelector('.td-cq-place select')?.value||format.blockType(text);
        const title=text.split(/\r?\n/)[0].trim().slice(0,100);
        return {type:'text',text,title,block,images};
      }
      const pointsField=row.querySelector('[data-cq-pts]'),points=pointsField?.value!==''?Number(pointsField?.value):NaN;
      const choices=[...row.querySelectorAll('input[data-cq-ch]')],answer=[...row.querySelectorAll('input[data-cq-cor]')];
      if(choices.length){
        const selected=new Set(answer.filter(n=>n.checked).map(n=>choiceID(n,'data-cq-cor')));
        const correct=choices.flatMap((n,j)=>selected.has(choiceID(n,'data-cq-ch'))?[j]:[]);
        return {type:answer.some(n=>n.type==='checkbox')?'multi':'mc',text,points,choices:choices.map(n=>n.value),correct,images};
      }
      const header=row.querySelector('.cq-qh')?.textContent||'',response=row.querySelector('textarea[data-cq-ans]');
      if(!response)throw Error('Could not read the answer controls for entry '+(index+1)+'.');
      if(/short answer/i.test(header))return {type:'short',text,points,answers:response.value.split(/\r?\n/),images};
      if(/essay/i.test(header))return {type:'essay',text,points,images};
      throw Error('Entry '+(index+1)+' uses a question type this export does not yet support. The other download buttons are still available.');
    });
    return {title:titleOf(box),questions};
  }
  function download(box,status){
    try{
      const out=format.prepare(fromForm(box)),url=URL.createObjectURL(format.zip(out.files));
      const a=document.createElement('a');
      a.href=url;a.download=(out.title.replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'_').slice(0,66)||'Canvas_Quiz')+'_Canvas_New_Quizzes_QTI12.zip';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
      status.textContent=out.count+' '+(out.count===1?'question':'questions')+' · '+out.points+' points'+(out.stimuli?' · '+out.stimuli+' attached '+(out.stimuli===1?'passage':'passages'):'')+'. Import inside Build, then check Preview before publishing.';
    }catch(e){status.textContent=e?.message||'Could not prepare a Canvas New Quizzes file.';}
  }
  function paint(){
    const box=document.getElementById('cqQuiz'), old=box?.querySelector(':scope > .cq-top [data-cq-dl="2"]');
    if(!old)return;
    if(!box.querySelector('.td-cq-new')){
      const b=document.createElement('button'),note=document.createElement('p'),status=document.createElement('p');
      b.type='button';b.className='td-cq-new';b.textContent='⬇️ Download for Canvas New Quizzes';
      note.className=status.className='td-cq-new-note';status.setAttribute('role','status');
      note.textContent='In Canvas, open a new, empty New Quiz. In Build, choose ⋮ → Import Content. Use this ZIP and check the question count in Preview before publishing. The course import conversion checkbox is not this workflow.';
      old.before(b);box.querySelector('.cq-top').after(note,status);
      b.addEventListener('click',()=>download(box,status));
      old.textContent='⬇️ Other export (QTI 2.1)';
    }
    for(const row of rows(box)){
      if(!row.classList.contains('cq-txt')||row.querySelector('.td-cq-place'))continue;
      const area=row.querySelector(':scope > textarea[data-cq-text]');if(!area)continue;
      const label=document.createElement('label'), select=document.createElement('select');
      label.className='td-cq-place';label.append('In New Quizzes: ');
      for(const [value,text] of [['stimulus','Passage left · attached questions right'],['directions','Directions above the next question or passage']]){
        const o=document.createElement('option');o.value=value;o.textContent=text;select.append(o);
      }
      const key=choiceKey(box,area);
      select.value=placement.get(key)||format.blockType(area.value);
      select.addEventListener('change',()=>{placement.set(key,select.value);});
      area.addEventListener('input',()=>{if(!placement.has(key))select.value=format.blockType(area.value);});
      label.append(select);area.after(label);
    }
  }
  let frame=0;
  function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint();});}
  new MutationObserver(records=>{if(records.some(r=>r.target.id==='cqQuiz'||r.target.closest?.('#cqQuiz')||[...r.addedNodes].some(e=>e.nodeType===1&&(e.id==='cqQuiz'||e.querySelector?.('#cqQuiz')))))queue();}).observe(document.body,{childList:true,subtree:true});
  queue();
}
if(typeof document==='object'){
  if(document.getElementById('deskUI'))tdInstallCanvasNewQuiz();
}else if(typeof module==='object'&&module.exports)module.exports=tdCanvasNewQuizFormat;
