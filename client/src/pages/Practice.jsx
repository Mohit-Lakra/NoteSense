import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {api} from '../api/client';
export default function Practice(){
  const [topics,setTopics]=useState([]),[topic,setTopic]=useState(''),[cards,setCards]=useState([]);
  const [mode,setMode]=useState('due'),[response,setResponse]=useState(''),[show,reveal]=useState(false);
  const [message,setMessage]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(true);
  async function run(job){setBusy(true);setErr('');try{await job();}catch(e){setErr(e.message);}finally{setBusy(false);}}
  useEffect(()=>{run(async()=>{const rows=await api('/notes');const available=[...new Set(rows.filter(n=>n.status==='ready').map(n=>n.topicLabel))];
    setTopics(available);setTopic(available[0]||'');setCards(await api('/flashcards/due'));});},[]);
  const card=cards[0];
  function start(next){run(async()=>{
    if(next==='quiz')await api('/flashcards/generate',{method:'POST',body:JSON.stringify({topic})});
    setCards(await api(next==='quiz'?'/flashcards/quiz?'+new URLSearchParams({topic}):'/flashcards/due'));
    setMode(next);setMessage('');reveal(false);setResponse('');
  });}
  function grade(quality){run(async()=>{
    const quiz=mode==='quiz',result=await api('/flashcards/'+card._id+'/'+(quiz?'answer':'review'),{
      method:'POST',body:JSON.stringify({quality,response,version:card.version??card.__v??0})});
    setMessage(quiz?(result.correct?'Correct. ':'Added to your revision queue. ')+result.explanation:'Review saved.');
    setCards(cards.slice(1));setResponse('');reveal(false);
  });}
  return <main className="main-content"><h2>Practice</h2><div className="toolbar">
    <select aria-label="Practice topic" value={topic} onChange={e=>setTopic(e.target.value)}>{topics.map(t=><option key={t}>{t}</option>)}</select>
    <button disabled={!topic||busy} onClick={()=>start('quiz')}>Start topic quiz</button><button disabled={busy} onClick={()=>start('due')}>Due flashcards</button></div>
    {err&&<p role="alert">{err}</p>}<p aria-live="polite">{message}</p>
    {card?<section className="card"><small>{mode==='quiz'?'Topic quiz':'Revision'} · {cards.length} remaining</small>
      <h3>{card.question}</h3>{mode==='quiz'?<form onSubmit={e=>{e.preventDefault();grade();}}><label>Missing word<input className="input-field" value={response} onChange={e=>setResponse(e.target.value)} required/></label><button disabled={busy}>Check answer</button></form>:
      show?<><p>{card.answer}</p><p>{card.explanation}</p>{card.noteId&&<Link to={'/notes/'+card.noteId+'?page='+(card.page||1)}>Open source</Link>}
      <div className="toolbar">{[['Again',1],['Hard',3],['Good',4],['Easy',5]].map(([l,q])=><button key={l} disabled={busy} onClick={()=>grade(q)}>{l}</button>)}</div></>:<button onClick={()=>reveal(true)}>Reveal answer</button>}</section>:
      <p>{busy?'Loading practice…':mode==='due'?'No flashcards due. Start a topic quiz to create practice cards.':'No questions left in this quiz.'}</p>}
  </main>;
}
