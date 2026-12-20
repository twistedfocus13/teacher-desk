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
  const teacherFeedback=v=>typeof v==='string'?clean(v).trim().slice(0,1500):'';
  function feedbackXml(q,answerIds){
    if(!q.feedback||typeof q.feedback!=='object')return {before:'',after:'',items:''};
    const keys=q.feedback, output={before:'',after:'',items:''};
    const add=(id,body,clause,order)=>{
      const text=teacherFeedback(body);if(!text)return;
      output[order]+='<respcondition continue="Yes"><conditionvar>'+clause+'</conditionvar><displayfeedback feedbacktype="Response" linkrefid="'+id+'"/></respcondition>';
      output.items+='<itemfeedback ident="'+id+'"><flow_mat>'+material(html(text))+'</flow_mat></itemfeedback>';
    };
    add('general_fb',keys.general,'<other/>','before');
    if(q.type!=='essay')add('general_incorrect_fb',keys.incorrect,'<other/>','after');
    if(q.type==='mc'||q.type==='multi'){
      answerIds.forEach((id,index)=>{
        if(!q.correct.includes(index))add(id+'_fb',keys.distractors?.[index],vEq(id),'before');
      });
    }
    return output;
  }
  const codePattern=/^(?:K|[1-9]\d?|[A-Z]{1,6})\.(?:[A-Z]{1,7}\.)?\d+[A-Z]?(?:\.[A-Z0-9]{1,5}){0,4}$/i;
  function parseStandards(value){
    if(value==null||value==='')return [];
    const raw=Array.isArray(value)?value:String(value).split(/[,;]+/);
    if(raw.some(v=>typeof v!=='string'))throw Error('Verified SOL codes must be written as text.');
    const candidates=raw.map(v=>v.trim()).filter(Boolean);
    if(candidates.length>5||candidates.some(x=>x.length>36||!codePattern.test(x)))throw Error('Enter a verified SOL code such as 4.RL.2.C, 4.CE.1, or VS.7a. Separate multiple codes with commas.');
    return [...new Map(candidates.map(v=>[v.toUpperCase(),v])).values()];
  }
  function readTitle(title,explicit,scored){
    let rest=clean(title).trim(),found=[],keep=[];
    // Preserve non-standard tags (such as [Benchmark]); only explicit codes are used.
    while(rest.startsWith('[')){
      const m=rest.match(/^\[([^\[\]\r\n]{1,70})\]\s*/);if(!m)break;
      if(codePattern.test(m[1].trim()))found.push(m[1].trim());
      else keep.push('['+m[1]+']');
      rest=rest.slice(m[0].length);
    }
    const codes=scored?parseStandards(explicit??found):[];
    return {title:[...codes.map(code=>'['+code+']'),...keep,rest].filter(Boolean).join(' '),codes};
  }
  function prepare(quiz){
    if(!quiz||!Array.isArray(quiz.questions)||quiz.questions.length>200)throw Error('No valid quiz was selected.');
    const token=String(quiz.id||Date.now().toString(36)+Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/gi,'').slice(0,64)||'quiz';
    const qid='q'+token, mid='m'+token, aid='a'+token, path=qid+'/'+qid+'.xml', metaPath=qid+'/assessment_meta.xml';
    const title=clean(quiz.title).trim();
    if(!title)throw Error('Add a quiz title before downloading.');
    const types={text:'text_only_question',essay:'essay_question',short:'short_answer_question',mc:'multiple_choice_question',multi:'multiple_answers_question'}, files=[];
    let points=0,count=0,stimuli=0,active='',hits=0,seq=0,mediaSize=0,directions='',standardsTagged=0,standardsMissing=0;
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
        const label=readTitle(clean(q.title).trim()||clean(q.text).split(/\r?\n/)[0].trim().slice(0,100)||'Read first',null,false).title||'Read first';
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
      let named;
      try{named=readTitle(q.title||'Question '+count,q.standard??q.standards??q.sol,pt>0);}
      catch(e){throw Error('Question '+count+': '+e.message);}
      if(pt>0){if(named.codes.length)standardsTagged++;else standardsMissing++;}
      const feedback=feedbackXml(q,names);
      return '<item ident="'+id+'" title="'+x(named.title||'Question '+count)+'"><itemmetadata><qtimetadata>'+base+
        field('original_answer_ids',names.join(','))+field('assessment_question_identifierref','r'+id)+(active?field('parent_stimulus_item_ident',active):'')+
        '</qtimetadata></itemmetadata><presentation>'+material(lead+prompt+extras)+interact+'</presentation><resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes>'+feedback.before+result+feedback.after+'</resprocessing>'+feedback.items+'</item>';
    });
    if(!count)throw Error('There are no questions to download. Add at least one question first.');
    assertAttached();
    if(directions)throw Error('Put directions before the question or passage they go with.');
    const quizXml=HEAD+'<questestinterop xmlns="'+QNS+'" xmlns:xsi="'+XSI+'" xsi:schemaLocation="'+QNS+' https://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd"><assessment ident="'+qid+'" title="'+x(title)+'"><qtimetadata>'+field('cc_maxattempts',1)+'</qtimetadata><section ident="root_section">'+items.join('')+'</section></assessment></questestinterop>';
    const meta=HEAD+'<quiz xmlns="http://canvas.instructure.com/xsd/cccv1p0" identifier="'+qid+'"><title>'+x(title)+'</title><description>'+x(quiz.instructions?html(quiz.instructions):'')+'</description><shuffle_answers>false</shuffle_answers><quiz_type>assignment</quiz_type><points_possible>'+points+'</points_possible><allowed_attempts>1</allowed_attempts><one_question_at_a_time>false</one_question_at_a_time><available>false</available><assignment identifier="'+aid+'"><title>'+x(title)+'</title><workflow_state>unpublished</workflow_state><quiz_identifierref>'+qid+'</quiz_identifierref><points_possible>'+points+'</points_possible><grading_type>points</grading_type><submission_types>online_quiz</submission_types></assignment></quiz>';
    const assets=files.map(([name])=>'<file href="'+x(name)+'"/>').join('');
    const manifest=HEAD+'<manifest identifier="'+mid+'" xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1"><metadata><schema>IMS Content</schema><schemaversion>1.1.3</schemaversion></metadata><organizations/><resources><resource identifier="'+qid+'" type="imsqti_xmlv1p2" href="'+path+'"><file href="'+path+'"/>'+assets+'<dependency identifierref="'+mid+'_meta"/></resource><resource identifier="'+mid+'_meta" type="associatedcontent/imscc_xmlv1p1/learning-application-resource" href="'+metaPath+'"><file href="'+metaPath+'"/></resource></resources></manifest>';
    return {files:[['imsmanifest.xml',manifest],[path,quizXml],[metaPath,meta],...files],count,stimuli,points,title,standardsTagged,standardsMissing};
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
  return {prepare,zip,blockType,parseStandards};
}

function tdInstallCanvasNewQuiz(){
  if(!document.getElementById('deskUI')||document.getElementById('td-canvas-new-style'))return;
  const format=tdCanvasNewQuizFormat(), placement=new Map(), targets=new Map();
  const style=document.createElement('style');style.id='td-canvas-new-style';
  style.textContent='#cqQuiz .td-cq-new{background:#21638f;color:white;border:1px solid #164c74;border-radius:.6em;padding:.42em .6em;font:inherit;font-weight:780;cursor:pointer}#cqQuiz .td-cq-new:focus-visible{outline:2px solid #184f87;outline-offset:3px}#cqQuiz .td-cq-new-note{color:inherit;font-size:.84rem;line-height:1.35;margin:.6em 0}#cqQuiz .td-cq-new-note[role=status]:empty{display:none}#cqQuiz .td-cq-place{display:flex;flex-wrap:wrap;align-items:center;gap:.4em;font-size:.84rem;margin:.4em 0}#cqQuiz .td-cq-place select{font:inherit;max-width:100%}';
  style.textContent+='#cqQuiz .td-cq-feedback{margin:.5em 0;border:1px solid #b8cbea;padding:.4em .56em;border-radius:.5em}#cqQuiz .td-cq-feedback>summary{font-weight:740;cursor:pointer}#cqQuiz .td-cq-feedback label{display:grid;gap:.22em;margin:.42em 0}#cqQuiz .td-cq-feedback textarea{box-sizing:border-box;width:100%;min-height:2em;font:inherit;font-size:.88em}#cqQuiz .td-cq-feedback-tip{font-size:.83rem;color:inherit;margin:.4em 0;overflow-wrap:anywhere}';
  style.textContent+='#cqQuiz .td-cq-sol-label{display:flex;align-items:center;flex-wrap:wrap;gap:.34em;margin:.4em 0;font-size:.85rem}#cqQuiz .td-cq-sol-label input{font:inherit;width:min(100%,19em);padding:.2em .38em}#cqQuiz .td-cq-sol-label small{font-size:.88em}';
  document.head.append(style);
  const titleOf=box=>box.querySelector(':scope > .cq-top > b')?.textContent.trim().replace(/^📝\s*/,'')||'';
  const rows=box=>[...box.querySelectorAll(':scope > .cq-qs > .cq-q')];
  const choiceID=(n,attribute)=>n.getAttribute(attribute)?.split('|').pop();
  function choiceKey(box,area){return titleOf(box)+'|'+area.dataset.cqText;}
  function fields(row){
    const prompt=row.querySelector(':scope > textarea[data-cq-text]');
    const header=row.querySelector('.cq-qh')?.textContent||'';
    const choices=[...row.querySelectorAll('input[data-cq-ch]')], checks=[...row.querySelectorAll('input[data-cq-cor]')];
    const selected=new Set(checks.filter(n=>n.checked).map(n=>choiceID(n,'data-cq-cor')));
    const type=choices.length?(checks.some(n=>n.type==='checkbox')?'multi':'mc'):/short answer/i.test(header)?'short':/essay/i.test(header)?'essay':'';
    return {prompt,choices,checks,selected,type};
  }
  function feedbackKey(box,row,f){
    return JSON.stringify([titleOf(box),f.type,f.prompt.value,f.choices.map(n=>n.value),f.prompt.dataset.cqText]);
  }
  function feedbackFor(box,row){
    const f=fields(row);if(!f.prompt||!f.type)return null;
    const key=feedbackKey(box,row,f);
    if(!targets.has(key))targets.set(key,{incorrect:'',general:'',distractors:{},standard:row.dataset.standard||f.prompt.dataset.standard||''});
    return {record:targets.get(key),f};
  }
  function paintQuestionStandard(box,row){
    if(row.classList.contains('cq-txt'))return;
    const pts=row.querySelector('[data-cq-pts]');
    const prior=row.querySelector(':scope > .td-cq-sol-label');
    if(!pts||!(Number(pts.value)>0)){prior?.remove();return;}
    if(prior)return;
    const entry=feedbackFor(box,row);if(!entry)return;
    const wrap=document.createElement('label'),input=document.createElement('input'),hint=document.createElement('small');
    wrap.className='td-cq-sol-label';input.type='text';input.maxLength=150;
    input.placeholder='e.g., 4.RL.2.C';input.value=entry.record.standard;
    hint.textContent='Use only a verified code; blank means no code is added.';
    wrap.append('Verified SOL code ',input,hint);
    input.addEventListener('input',()=>{
      const current=feedbackFor(box,row)?.record;if(!current)return;
      current.standard=input.value;
      try{format.parseStandards(input.value);input.removeAttribute('aria-invalid');hint.textContent='Use only a verified code; blank means no code is added.';}
      catch(e){input.setAttribute('aria-invalid','true');hint.textContent=e.message;}
    });
    entry.f.prompt.after(wrap);
  }
  function paintQuestionFeedback(box,row){
    if(row.classList.contains('cq-txt')||row.querySelector(':scope > .td-cq-feedback'))return;
    const entry=feedbackFor(box,row);if(!entry)return;
    const details=document.createElement('details'), head=document.createElement('summary'), msg=document.createElement('p');
    details.className='td-cq-feedback';details.dataset.tdFeedbackRow='1';head.textContent='Student feedback';msg.className='td-cq-feedback-tip';
    msg.textContent=entry.f.type==='essay'?'Grading is manual. Add a note for students; Canvas feedback settings control when they see it.':'Optional hints are included in the New Quizzes ZIP. Canvas feedback settings control when students see them.';
    details.append(head,msg);
    const field=(label,kind,index)=>{
      const wrap=document.createElement('label'), input=document.createElement('textarea');input.rows=2;input.maxLength=1500;
      input.dataset.tdFeedbackKind=kind;if(index!==undefined)input.dataset.tdFeedbackChoice=String(index);
      input.value=kind==='distractors'?(entry.record.distractors[index]||''):entry.record[kind];
      wrap.append(label,input);details.append(wrap);
      input.addEventListener('input',()=>{
        const current=feedbackFor(box,row)?.record;if(!current)return;
        if(kind==='distractors')current.distractors[index]=input.value;
        else current[kind]=input.value;
      });
    };
    if(entry.f.type==='essay')field('General feedback (manually graded)','general');
    else{
      field('General feedback (optional)','general');
      field('If the answer is incorrect','incorrect');
      entry.f.choices.forEach((choice,index)=>{
        if(!entry.f.selected.has(choiceID(choice,'data-cq-ch')))field('Hint for choice '+String.fromCharCode(65+index)+': '+choice.value.trim().slice(0,110),'distractors',index);
      });
    }
    row.append(details);
  }
  function pasteFeedback(box,raw){
    if(typeof raw!=='string'||raw.length>100000)throw Error('This feedback draft is too large.');
    let values;
    try{values=JSON.parse(raw);}catch(_){throw Error('Paste just the feedback JSON, without the surrounding code block.');}
    if(values?.v!==1||values.quiz!==titleOf(box)||!Array.isArray(values.feedback)||!values.feedback.length||values.feedback.length>200)
      throw Error('This feedback is not labeled for the quiz currently open.');
    const qRows=rows(box).filter(r=>!r.classList.contains('cq-txt')),prepared=[],seen=new Set();
    const read=v=>{
      if(typeof v!=='string'||v.length>1500)throw Error('Each feedback hint must be 1,500 characters or less.');
      return v;
    };
    for(const action of values.feedback){
      if(!action||!Number.isInteger(action.question)||action.question<=0||action.question>qRows.length||seen.has(action.question))throw Error('Each entry must identify a different scored question.');
      const row=qRows[action.question-1],known=feedbackFor(box,row);if(!known)throw Error('Could not identify question '+action.question+'.');
      if(action.type!==undefined&&action.type!==known.f.type)throw Error('The type of question '+action.question+' does not match.');
      seen.add(action.question);
      const {f,record}=known, revision={record,row,distractors:{}};
      if(action.standard!==undefined){
        if(!(Number(row.querySelector('[data-cq-pts]')?.value)>0))throw Error('Question '+action.question+' has no points. SOL codes are added only to scored questions.');
        if(typeof action.standard!=='string'&&!(Array.isArray(action.standard)&&action.standard.every(v=>typeof v==='string')))throw Error('Question '+action.question+' needs a verified SOL code as text.');
        revision.standard=format.parseStandards(action.standard).join(', ');
      }
      if(action.general!==undefined)revision.general=read(action.general);
      if(action.incorrect!==undefined){
        if(f.type==='essay')throw Error('Question '+action.question+' is manually graded. Use a general note, not an automatic incorrect-answer hint.');
        revision.incorrect=read(action.incorrect);
      }
      if(action.choices!==undefined){
        if(!action.choices||Array.isArray(action.choices)||typeof action.choices!=='object'||!f.choices.length)throw Error('Question '+action.question+' does not have those answer choices.');
        for(const [letter,hint] of Object.entries(action.choices)){
          const index=/^[A-Y]$/.test(letter)?letter.charCodeAt(0)-65:-1;
          if(!f.choices[index]||f.selected.has(choiceID(f.choices[index],'data-cq-ch')))
            throw Error('Question '+action.question+', choice '+letter+' is not a wrong choice.');
          revision.distractors[index]=read(hint);
        }
      }
      if(!Object.hasOwn(revision,'standard')&&!Object.hasOwn(revision,'general')&&!Object.hasOwn(revision,'incorrect')&&!Object.keys(revision.distractors).length)
        throw Error('No feedback or SOL code was supplied for question '+action.question+'.');
      prepared.push(revision);
    }
    for(const change of prepared){
      const {record,row,distractors}=change;
      if(Object.hasOwn(change,'standard')){
        record.standard=change.standard;
        const input=row.querySelector(':scope > .td-cq-sol-label input');
        if(input){input.value=record.standard;input.removeAttribute('aria-invalid');}
      }
      if(Object.hasOwn(change,'general'))record.general=change.general;
      if(Object.hasOwn(change,'incorrect'))record.incorrect=change.incorrect;
      Object.assign(record.distractors,distractors);
      const prior=row.querySelector(':scope > .td-cq-feedback'),open=prior?.open;prior?.remove();
      paintQuestionFeedback(box,row);
      const rendered=row.querySelector(':scope > .td-cq-feedback');if(rendered)rendered.open=Boolean(open);
    }
    return prepared.length;
  }
  function paintPaste(box,reference){
    const details=document.createElement('details'), head=document.createElement('summary'), intro=document.createElement('p'),label=document.createElement('label'),input=document.createElement('textarea'),apply=document.createElement('button'),status=document.createElement('p');
    details.className='td-cq-feedback td-cq-paste';head.textContent='Apply drafted feedback or SOL codes';intro.className=status.className='td-cq-feedback-tip';status.setAttribute('role','status');
    intro.textContent='Paste the feedback and verified SOL codes prepared for this quiz. Codes go in scored question titles for finding Outcomes; this never aligns an Outcome automatically. Drafts stay in this open tab until you download the ZIP.';
    label.append('Feedback JSON ',input);input.rows=4;input.maxLength=100000;
    input.placeholder=JSON.stringify({v:1,quiz:titleOf(box),feedback:[{question:1,standard:'4.RL.2.C',incorrect:'Hint for an incorrect answer'}]},null,2);
    apply.type='button';apply.className='td-cq-new';apply.textContent='Apply feedback to preview';
    apply.addEventListener('click',()=>{
      try{const n=pasteFeedback(box,input.value);status.textContent='Draft feedback or SOL codes applied to '+n+' '+(n===1?'question':'questions')+'. Review them below, then download. Scoring did not change.';input.value='';}
      catch(e){status.textContent=e.message||'Could not apply this feedback draft.';}
    });
    details.append(head,intro,label,apply,status);reference.after(details);
  }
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
      const feedback=feedbackFor(box,row)?.record,standard=row.querySelector(':scope > .td-cq-sol-label input')?.value||feedback?.standard||undefined;
      const choices=[...row.querySelectorAll('input[data-cq-ch]')],answer=[...row.querySelectorAll('input[data-cq-cor]')];
      if(choices.length){
        const selected=new Set(answer.filter(n=>n.checked).map(n=>choiceID(n,'data-cq-cor')));
        const correct=choices.flatMap((n,j)=>selected.has(choiceID(n,'data-cq-ch'))?[j]:[]);
        return {type:answer.some(n=>n.type==='checkbox')?'multi':'mc',text,points,choices:choices.map(n=>n.value),correct,images,feedback,standard};
      }
      const header=row.querySelector('.cq-qh')?.textContent||'',response=row.querySelector('textarea[data-cq-ans]');
      if(!response)throw Error('Could not read the answer controls for entry '+(index+1)+'.');
      if(/short answer/i.test(header))return {type:'short',text,points,answers:response.value.split(/\r?\n/),images,feedback,standard};
      if(/essay/i.test(header))return {type:'essay',text,points,images,feedback,standard};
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
      status.textContent=out.count+' '+(out.count===1?'question':'questions')+' · '+out.points+' points'+(out.stimuli?' · '+out.stimuli+' attached '+(out.stimuli===1?'passage':'passages'):'')+(out.standardsMissing?' · '+out.standardsMissing+' scored '+(out.standardsMissing===1?'question has':'questions have')+' no verified SOL code':out.standardsTagged?' · SOL codes in all scored question titles':'')+'. Import inside Build, then check Preview before publishing.';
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
      paintPaste(box,status);
    }
    for(const row of rows(box)){
      paintQuestionStandard(box,row);
      paintQuestionFeedback(box,row);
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
