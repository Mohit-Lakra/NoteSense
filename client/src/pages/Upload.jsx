import React, { useState,useEffect } from 'react';
import {share,android} from '../nativeShare';
import { useNavigate,useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { notes } from '../api/client';

const Upload = () => {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [subject,setSubject]=useState('');
  const [inputType, setInputType] = useState('text'); // 'text' or 'file'
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const [query]=useSearchParams();
  const sharedId=query.get('share');
  useEffect(()=>{
    if(!sharedId||!android)return;
    let live=true;
    share.peek({withData:true}).then(item=>{
      if(!live||item.id!==sharedId)return;
      const bytes=Uint8Array.from(atob(item.data),ch=>ch.charCodeAt(0));
      const name='Shared note.'+({'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[item.type]);
      setFile(new File([bytes],name,{type:item.type}));setInputType('file');setTitle(name);
    }).catch(e=>toast.error(e.message));
    return ()=>{live=false;};
  },[sharedId]);
  const discard=async()=>{await share.clear({id:sharedId});setFile(null);navigate('/upload',{replace:true});};
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (inputType === 'text') {
        await notes.uploadText(title, text, subject);
      } else {
        if (!file) throw new Error("Please select a file.");
        await notes.uploadFile(title, file, subject, sharedId);
      }
      if(sharedId&&android) await share.clear({id:sharedId});
      toast.success("Note uploaded successfully!");
      navigate('/');
    } catch (err) {
      toast.error(err.message || "Failed to upload note");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="main-content animate-fade-in">
      <h2>Upload New Note</h2>
      <div className="card" style={{ marginTop: '2rem', maxWidth: '600px' }}>
        
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
          <button 
            className={inputType === 'text' ? 'btn' : 'btn-secondary'} 
            onClick={() => setInputType('text')}
            style={{ flex: 1 }}
          >
            Type Text
          </button>
          <button 
            className={inputType === 'file' ? 'btn' : 'btn-secondary'} 
            onClick={() => setInputType('file')}
            style={{ flex: 1 }}
          >
            Upload File
          </button>
        </div>

        {sharedId&&file&&<p>{file.name} <button type="button" onClick={discard}>Discard import</button></p>}
        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label>Subject<input className="input-field" maxLength="100" value={subject} onChange={e=>setSubject(e.target.value)} placeholder="e.g. Computer Networks"/></label>
            <label htmlFor="title" className="input-label">Note title</label>
            <input 
              id="title" type="text" 
              className="input-field" 
              value={title} 
              onChange={e => setTitle(e.target.value)} 
              required
              placeholder="e.g. Thermodynamics - Lecture 1"
            />
          </div>
          
          {inputType === 'text' ? (
            <div className="input-group">
              <label htmlFor="transcript" className="input-label">Note Content (Text)</label>
              <textarea id="transcript" 
                className="input-field" 
                rows="10" 
                value={text} 
                onChange={e => setText(e.target.value)} 
                required={inputType === 'text'}
                placeholder="Paste your notes here..."
              ></textarea>
            </div>
          ) : (
            <div className="input-group">
              <label htmlFor="upload-file" className="input-label">Document or Image (PDF, DOCX, JPG, PNG)</label>
              <input 
                id="upload-file" type="file" 
                className="input-field"
                accept=".pdf,.docx,.jpg,.jpeg,.png,.txt"
                onChange={e => setFile(e.target.files[0])}
                required={!file && inputType === 'file'}
                style={{ padding: '1rem 0' }}
              />
            </div>
          )}
          
          <button type="submit" className="btn" disabled={loading} style={{ width: '100%', marginTop: '1rem' }}>
            {loading ? 'Uploading & Processing...' : 'Save Note'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Upload;
