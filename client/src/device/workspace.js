import {openDB} from 'idb';

const database=openDB('notesense-study',1,{upgrade(db){
  for(const store of ['notes','doubts','cards'])db.createObjectStore(store,{keyPath:'_id'});
}});
const stop=new Set('a an the and or of for from in how is are was were when what where do does did with often me it be on this that your to'.split(' '));
const words=text=>(text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!stop.has(w));
const now=()=>new Date().toISOString();
const uuid=()=>crypto.randomUUID();
const sessions=new Map();

export async function enterDevice(){
  const db=await database;
  const tx=db.transaction('notes','readwrite');
  if(!(await tx.store.count())){
    await tx.store.add({_id:'observatory-field-guide',title:'Observatory field guide',subject:'Astronomy',topicLabel:'Calibration',
      pages:['The eastern dome houses the observatory telescope. The night team records atmospheric conditions before each observation.',
        'The observatory checks its amber calibration lamp every seventeen nights. The lamp is mounted inside the eastern dome.'],
      revision:1,status:'ready',createdAt:now()});
  }
  await tx.done;
}

async function processNote(id){
  if(sessions.has(id))return sessions.get(id);
  const task=navigator.locks.request('notesense-ingest-'+id,async()=>{
    const db=await database,note=await db.get('notes',id);
    if(!note||!['queued','processing'].includes(note.status))return;
    note.status='processing';await db.put('notes',note);
    try{
      if(!note.pages.length)note.pages=await (await import('./documents')).extract(note.file);
      if(note.pages.join('').length>250000)throw new Error('Split this document into smaller notes.');
      if(!note.pages.some(p=>p.trim()))throw new Error('No readable text. Enter a transcript to continue.');
      note.topicLabel=note.subject||words(note.pages.join(' ')).slice(0,2).join(' ')||'General';
      note.status='ready';note.error='';
    }catch(e){note.status='failed';note.error=e.message;}
    await db.put('notes',note);
  }).finally(()=>sessions.delete(id));
  sessions.set(id,task);return task;
}
async function allNotes(){
  const rows=await (await database).getAll('notes');
  for(const n of rows)if(['queued','processing'].includes(n.status))processNote(n._id).catch(console.error);
  return rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
function search(notes,q,topic,subject){
  const terms=[...new Set(words(q))];
  const results=[];
  for(const n of notes.filter(n=>n.status==='ready'&&(!subject||n.subject===subject)&&(!topic||n.topicLabel===topic))){
    n.pages.forEach((text,index)=>{
      for(const m of text.matchAll(/[^.!?\n]+[.!?]?/g)){
        const snippet=m[0].trim();if(!snippet)continue;
        const tokens=new Set(words(snippet)),matches=terms.filter(t=>tokens.has(t)).length;
        if(!matches)continue;
        const start=Array.from(text.slice(0,m.index+m[0].indexOf(snippet))).length;
        results.push({noteId:n._id,title:n.title,page:index+1,revision:n.revision,start,end:start+Array.from(snippet).length,snippet,score:matches/Math.sqrt(Math.max(1,tokens.size))});
      }
    });
  }
  return results.sort((a,b)=>b.score-a.score).slice(0,5);
}
function summary(n){const {file:_file,...rest}=n;return rest;}
export async function deviceOriginal(id){
  const n=await (await database).get('notes',id);
  if(!n?.file)throw new Error('Original file unavailable.');
  return n.file;
}
async function noteAction(parts,method,body,options){
  const db=await database, [,id,action,page]=parts;
  if(!id&&method==='GET')return (await allNotes()).map(n=>({_id:n._id,title:n.title,subject:n.subject,topicLabel:n.topicLabel,status:n.status,createdAt:n.createdAt}));
  if(!id){
    const form=options.body instanceof FormData?options.body:null,file=form?.get('file');
    if(file&&file.size>5*1024*1024)throw new Error('Maximum file size is 5 MiB.');
    const note={_id:options.headers?.['Idempotency-Key']||uuid(),title:form?.get('title')||body.title,subject:form?.get('subject')||body.subject,
      pages:file?[]:[body.text],file,mime:file?.type,createdAt:now(),revision:1,status:'queued'};
    if(!note.title?.trim()||(!file&&!body.text?.trim()))throw new Error('Enter a title and note content.');
    const tx=db.transaction('notes','readwrite');
    if(!await tx.store.getKey(note._id))await tx.store.add(note);
    await tx.done;processNote(note._id).catch(console.error);return {noteId:note._id};
  }
  const tx=db.transaction('notes',method==='GET'?'readonly':'readwrite'), note=await tx.store.get(id);
  if(!note)throw new Error('Source note unavailable.');
  if(method==='GET'){
    if(['queued','processing'].includes(note.status))processNote(id).catch(console.error);
    return summary(note);
  }
  if(action==='pages'){
    if(note.revision!==body.revision||!['failed','ready'].includes(note.status))throw new Error('Reload the current revision before saving.');
    if(!body.text?.trim()||!Number.isInteger(+page)||+page<1||+page>note.pages.length)throw new Error('Enter a valid transcript.');
    note.pages[+page-1]=body.text;note.revision++;
  }else if(action!=='retry'||note.status!=='failed')return {noteId:id};
  note.status='queued';await tx.store.put(note);await tx.done;processNote(id).catch(console.error);return {noteId:id};
}
async function practice(parts,query,body){
  const db=await database,notes=(await allNotes()).filter(n=>n.status==='ready');
  if(parts[1]==='generate'){
    const tx=db.transaction('cards','readwrite');let count=0;
    for(const n of notes.filter(n=>n.topicLabel===body.topic)){
      for(const [i,text] of n.pages.entries()){
        const sentence=text.split(/[.!?\n]/).map(s=>s.trim()).find(s=>s.split(/\s+/).length>=4);
        if(!sentence)continue;
        const answer=words(sentence).sort((a,b)=>b.length-a.length)[0];if(!answer)continue;
        const start=sentence.toLowerCase().indexOf(answer),_id=n._id+':'+n.revision+':'+i;
        if(!await tx.store.getKey(_id))await tx.store.add({_id,question:sentence.slice(0,start)+'____'+sentence.slice(start+answer.length),
          answer,explanation:sentence,page:i+1,sourceRevision:n.revision,noteId:n._id,topic:n.topicLabel,__v:0,due:0,interval:0,repetitions:0,ease:2.5});
        count++;
      }
    }
    await tx.done;return {count};
  }
  if(['due','quiz'].includes(parts[1])){
    const cards=(await db.getAll('cards')).filter(c=>notes.some(n=>n._id===c.noteId&&n.revision===c.sourceRevision));
    return parts[1]==='due'?cards.filter(c=>c.due<=Date.now()):cards.filter(c=>c.topic===query.get('topic')).slice(0,12).map(c=>({_id:c._id,question:c.question,version:c.__v}));
  }
  const tx=db.transaction('cards','readwrite'),card=await tx.store.get(parts[1]);
  if(!card||card.__v!==body.version||!notes.some(n=>n._id===card.noteId&&n.revision===card.sourceRevision))throw new Error('Reload this practice set.');
  const quiz=parts[2]==='answer',correct=quiz&&body.response.trim().toLowerCase()===card.answer.toLowerCase(),quality=quiz?(correct?4:1):body.quality;
  card.ease=Math.max(1.3,card.ease+0.1-(5-quality)*(0.08+(5-quality)*0.02));
  card.repetitions=quality<3?0:card.repetitions+1;
  card.interval=card.repetitions<=1?1:card.repetitions===2?6:Math.round(card.interval*card.ease);
  card.due=Date.now()+(quiz&&!correct?0:card.interval*86400000);card.__v++;
  await tx.store.put(card);await tx.done;return {...card,correct};
}
export async function deviceApi(endpoint,options){
  const url=new URL(endpoint,'https://notesense.local'), parts=url.pathname.split('/').filter(Boolean);
  const q=url.searchParams,body=typeof options.body==='string'?JSON.parse(options.body):{},method=options.method||'GET',db=await database;
  if(parts[0]==='notes'&&parts[1]==='search')return search(await allNotes(),q.get('q'),q.get('topic'),q.get('subject'));
  if(parts[0]==='notes')return noteAction(parts,method,body,options);
  if(parts[0]==='flashcards')return practice(parts,q,body);
  if(parts[0]==='doubts'){
    if(method==='GET')return (await db.getAll('doubts')).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const citations=search(await allNotes(),body.question,body.topic).slice(0,1);
    const d={_id:uuid(),question:body.question,citations,createdAt:now(),grounded:!!citations.length,
      answer:citations.length?'Closest passage from your notes:\n'+citations[0].snippet:'No matching passage found in this workspace.'};
    await db.put('doubts',d);return d;
  }
  throw new Error('Unknown workspace action.');
}
