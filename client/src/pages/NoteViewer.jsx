import {useEffect,useState} from 'react';
import {useParams,useSearchParams} from 'react-router-dom';
import {api, original} from '../api/client';

export default function NoteViewer(){
  const {id}=useParams(), [query,setQuery]=useSearchParams();
  const requested=Number(query.get('page'))||1;
  const [note,setNote]=useState(null),[error,setError]=useState(''),[tick,refresh]=useState(0);
  const [draft,setDraft]=useState(null),[source,setSource]=useState(''),[saving,setSaving]=useState(false);
  useEffect(()=>{
    let live=true,timer;
    async function load(){
      try{const n=await api('/notes/'+id);if(live){setNote(n);if(['processing','queued'].includes(n.status)) timer=setTimeout(load,2500);}}
      catch(e){if(live)setError(e.message);}
    }
    setError('');load();return ()=>{live=false;clearTimeout(timer);};
  },[id,tick]);
  useEffect(()=>{setDraft(null);},[id,requested]);
  useEffect(()=>{
    let live=true,url;
    setSource('');
    if(note?.mime) original(id).then(blob=>{if(live){url=URL.createObjectURL(blob);setSource(url);}}).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;if(url)URL.revokeObjectURL(url);};
  },[id,note?.mime]);
  async function change(action,body,method){
    setSaving(true);
    try{await api('/notes/'+id+action,{method,body:JSON.stringify(body)});setDraft(null);refresh(x=>x+1);}
    catch(e){setError(e.message);}finally{setSaving(false);}
  }
  if(!note)return <main className="main-content">{error||'Opening note…'}</main>;
  const page=Math.max(1,Math.min(requested,note.pages.length||1)),text=note.pages[page-1]||'';
  const old=query.get('revision') && Number(query.get('revision'))!==note.revision;
  const start=Number(query.get('start')),end=Number(query.get('end')),chars=Array.from(text);
  return <main className="main-content"><h2>{note.title}</h2><p aria-live="polite">{note.status} · Revision {note.revision}</p>
    {error&&<p role="alert">{error}</p>}{old&&<p>This citation refers to an earlier revision. The current page is shown below.</p>}
    {note.status==='failed'&&<p>{note.error} <button onClick={()=>change('/retry',{},'POST')} disabled={saving}>Retry processing</button></p>}
    {!!note.pages.length&&<label>Page <select value={page} onChange={e=>setQuery({page:e.target.value})}>{note.pages.map((_,i)=><option key={i}>{i+1}</option>)}</select> of {note.pages.length}</label>}
    <div className="reader">{source&&<section><h3>Original</h3>{note.mime.startsWith('image/')?<img alt="Original uploaded page" src={source}/>:note.mime==='application/pdf'?<object aria-label="Original PDF" type="application/pdf" data={source+'#page='+page}><a href={source} download={note.title+'.pdf'}>Download PDF</a></object>:<a href={source} download={note.title}>Download source</a>}</section>}
    <section><h3>Transcript</h3>{draft===null?<><p className="transcript">{!old&&end>start?<>{chars.slice(0,start).join('')}<mark>{chars.slice(start,end).join('')}</mark>{chars.slice(end).join('')}</>:text}</p>
      {!!note.pages.length&&['ready','failed'].includes(note.status)&&<button onClick={()=>setDraft(text)}>Edit transcript</button>}</>:
      <><textarea className="input-field" aria-label="Page transcript" rows="12" value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button disabled={saving||!draft.trim()} onClick={()=>change('/pages/'+page,{text:draft,revision:note.revision},'PATCH')}>Save and reindex</button> <button onClick={()=>setDraft(null)}>Cancel</button></>}</section></div>
  </main>;
}
