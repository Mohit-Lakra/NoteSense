import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {api} from '../api/client';
import Citation from '../components/Citation';

export default function Dashboard() {
  const [notes,setNotes] = useState(null), [error,setError] = useState('');
  const [q,setQ] = useState(''), [subject,setSubject] = useState(''), [topic,setTopic] = useState('');
  const [hits,setHits] = useState(null), [busy,setBusy] = useState(false);
  useEffect(()=>{
    let live=true, timer;
    async function refresh() {
      try {
        const rows=await api('/notes');
        if(live) {
          setNotes(rows);
          if(rows.some(n=>['queued','processing'].includes(n.status))) timer=setTimeout(refresh,3500);
        }
      } catch(e) {if(live) setError(e.message);}
    }
    refresh();
    return ()=>{live=false;clearTimeout(timer);};
  },[]);
  async function search(e) {
    e.preventDefault(); setError('');setBusy(true);
    try {setHits(await api('/notes/search?'+new URLSearchParams({q,subject,topic})));} catch(e){setError(e.message);}
    finally {setBusy(false);}
  }
  const visible=(notes||[]).filter(n=>(!subject||n.subject===subject)&&(!topic||n.topicLabel===topic));
  return <main className="main-content"><h2>Your notes</h2>
    <form className="toolbar" onSubmit={search}>
      <input className="input-field" aria-label="Search passages" value={q} placeholder={localStorage.getItem('notesense_token')==='device'?'Search words in your notes':'Find a passage by meaning'} onChange={e=>{setQ(e.target.value);setHits(null);}} required/>
      {[[subject,setSubject,'subject','Subjects'],[topic,setTopic,'topicLabel','Topics']].map(([value,set,key,label])=>
        <select aria-label={label} key={key} value={value} onChange={e=>{set(e.target.value);setHits(null);}}>
          <option value="">All {label.toLowerCase()}</option>{[...new Set((notes||[]).map(n=>n[key]).filter(Boolean))].map(v=><option key={v}>{v}</option>)}
        </select>)}
      <button className="btn" disabled={busy}>{busy?'Searching…':'Search'}</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {hits!==null&&<section><h3>Matching passages</h3>{hits.length?hits.map((c,i)=><Citation key={i} citation={c}/>):<p>No matching passages.</p>}</section>}
    <div className="notes-grid">{visible.map(n=><Link className="card" to={'/notes/'+n._id} key={n._id}><h3>{n.title}</h3>
      <p>{[n.subject,n.topicLabel].filter(Boolean).join(' · ')}</p><small>{n.status}</small></Link>)}</div>
    {notes===null&&!error&&<p>Loading notes…</p>}
    {notes&&!visible.length&&<p>No notes in this selection. <Link to="/upload">Upload a note</Link></p>}
  </main>;
}
