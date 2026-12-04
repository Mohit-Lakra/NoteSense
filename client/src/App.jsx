import React, { useState, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';
import ShareRoute from './components/ShareRoute';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Upload from './pages/Upload';
import DoubtChat from './pages/DoubtChat';
import Practice from './pages/Practice';
import NoteViewer from './pages/NoteViewer';
import { auth, getAuthToken, needsEndpoint, configuredAPI, saveEndpoint } from './api/client';
import './index.css';

const AuthScreen = ({ onLogin }) => {
  const [serverMode,setServerMode]=useState(false);
  const [isLogin, setIsLogin] = useState(true);
  const [endpoint,setEndpoint]=useState(configuredAPI());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if(needsEndpoint) saveEndpoint(endpoint);
      let res;
      if (isLogin) {
        res = await auth.login(email, password);
        toast.success("Welcome back!");
      } else {
        res = await auth.signup(name, email, password);
        toast.success("Account created successfully!");
      }
      onLogin(res.token);
    } catch (err) {
      toast.error(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-primary)' }}>
      <div className="card animate-fade-in glass-card" style={{ width: '100%', maxWidth: '400px' }}>
        <h2 style={{ textAlign: 'center', marginBottom: '0.5rem', background: 'linear-gradient(to right, #3b82f6, #8b5cf6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          NoteSense
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', marginBottom: '2rem' }}>
          {isLogin ? 'Welcome back' : 'Create an account'}
        </p>

        <button className="btn" style={{width:'100%'}} disabled={loading} onClick={async()=>{
          setLoading(true);
          try {await (await import('./device/workspace')).enterDevice();onLogin('device');}
          catch(e){toast.error(e.message);}finally{setLoading(false);}
        }}>Open on-device workspace</button>
        <p style={{margin:'1rem 0'}}>Notes and revision history stay in this browser or app. A sample field guide is included.</p>
        <button className="btn-secondary" onClick={()=>setServerMode(!serverMode)}>Connect to a study server</button>
        {serverMode&&<><form onSubmit={handleSubmit}>
          {needsEndpoint&&<label>Study server URL<input className="input-field" type="url" required value={endpoint} placeholder="https://your-server.example/api" onChange={e=>setEndpoint(e.target.value)}/></label>}
          {!isLogin && (
            <div className="input-group">
              <label htmlFor="auth-text" className="input-label">Name</label>
              <input id="auth-text" type="text" className="input-field" value={name} onChange={e => setName(e.target.value)} required />
            </div>
          )}
          <div className="input-group">
            <label htmlFor="auth-email" className="input-label">Email</label>
            <input id="auth-email" type="email" className="input-field" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <div className="input-group">
            <label htmlFor="auth-password" className="input-label">Password</label>
            <input id="auth-password" type="password" className="input-field" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>
          <button type="submit" className="btn" style={{ width: '100%' }} disabled={loading}>
            {loading ? 'Processing...' : (isLogin ? 'Login' : 'Sign Up')}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
          <button className="btn-secondary" style={{ border: 'none', padding: 0 }} onClick={() => setIsLogin(!isLogin)}>
            {isLogin ? "Don't have an account? Sign up" : "Already have an account? Login"}
          </button>
        </div></>}
      </div>
    </div>
  );
};

const ProtectedRoute = ({ children, isAuthenticated }) => {
  if (!isAuthenticated) return <Navigate to="/" replace />;
  return children;
};

const App = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(!!getAuthToken());

  useEffect(()=>{const expire=()=>setIsAuthenticated(false);window.addEventListener('session-expired',expire);return ()=>window.removeEventListener('session-expired',expire);},[]);
  const handleLogin = (token) => {
    localStorage.setItem('notesense_token', token);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('notesense_token');
    setIsAuthenticated(false);
    toast.success("Logged out successfully");
  };

  return (
    <>
      <Toaster 
        position="top-center" 
        toastOptions={{
          style: {
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            backdropFilter: 'blur(10px)'
          }
        }} 
      />
      {!isAuthenticated ? (
        <AuthScreen onLogin={handleLogin} />
      ) : (
        <HashRouter>
          <div className="app-container">
            <ShareRoute/>
            <Navbar onLogout={handleLogout} />
            <Routes>
              <Route path="/" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Dashboard /></ProtectedRoute>} />
              <Route path="/notes/:id" element={<NoteViewer/>}/>
              <Route path="/upload" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Upload /></ProtectedRoute>} />
              <Route path="/ask" element={<ProtectedRoute isAuthenticated={isAuthenticated}><DoubtChat /></ProtectedRoute>} />
              <Route path="/flashcards" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Practice /></ProtectedRoute>} />
            </Routes>
          </div>
        </HashRouter>
      )}
    </>
  );
};

export default App;
