import {Link} from 'react-router-dom';
export default function Citation({citation:c}) {
  if(!c.noteId) return <blockquote>{c.snippet}</blockquote>;
  const query = new URLSearchParams({page:c.page||1,revision:c.revision||'',start:c.start??'',end:c.end??''});
  return <blockquote><Link to={'/notes/'+c.noteId+'?'+query}>{c.title||'Source note'} · page {c.page||1}</Link><p>{c.snippet}</p></blockquote>;
}
