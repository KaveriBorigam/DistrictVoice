import React, { useState, useEffect } from 'react';
import API, { SERVER_URL } from './api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Shield, LogOut, Send, Sparkles, CheckCircle, AlertCircle, MessageSquare, X } from 'lucide-react';

const MANDALS = ['Nirmal', 'Basar', 'Bhainsa', 'Khanapur', 'Mudhole', 'Kaddam', 'Narsapur', 'Dilawarpur'];
const DEPARTMENTS = ['Water Supply', 'Roads & Buildings (R&B)', 'TSSPDCL (Electricity)', 'Health & Sanitation', 'Medical & Health', 'Municipal Administration'];
const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('dv_user') || 'null');
    } catch {
      return null;
    }
  });
  const [isLogin, setIsLogin] = useState(true);
  const [authForm, setAuthForm] = useState({ name: '', email: '', phone: '', password: '', role: 'CITIZEN', department: 'Water Supply', mandal: 'Basar' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [complaints, setComplaints] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [actionError, setActionError] = useState('');

  const [form, setForm] = useState({ title: '', description: '', mandal: 'Basar', location: '', category: '', department: '', priority: 'MEDIUM' });
  const [photo, setPhoto] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatLog, setChatLog] = useState([{ from: 'ai', text: 'Namaskaram! I am Nirmal Mitra AI. Ask me about tracking IDs, filing complaints, or district helplines in English or Telugu.' }]);

  const loadData = async () => {
    if (!user) return;
    setActionError('');
    try {
      const { data } = await API.get('/complaints');
      setComplaints(data);
      if (['OFFICER', 'ADMIN'].includes(user.role)) {
        const [w, a] = await Promise.all([API.get('/users/workers'), API.get('/analytics')]);
        setWorkers(w.data);
        setAnalytics(a.data);
      }
    } catch (err) {
      if (err.response?.status === 401) handleLogout();
      else setActionError(err.response?.data?.error || 'Could not load dashboard data.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const validateAuthForm = () => {
    if (!isLogin) {
      if (authForm.name.trim().length < 3) return 'Full name must be at least 3 characters.';
      if (!PHONE_REGEX.test(authForm.phone.trim())) return 'Enter a valid 10-digit Indian mobile number (starts with 6-9).';
    }
    if (!EMAIL_REGEX.test(authForm.email.trim())) return 'Enter a valid email address.';
    if (authForm.password.length < 6) return 'Password must be at least 6 characters.';
    return '';
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    const validationErr = validateAuthForm();
    if (validationErr) {
      setAuthError(validationErr);
      return;
    }
    setAuthLoading(true);
    try {
      const { data } = await API.post(isLogin ? '/auth/login' : '/auth/register', authForm);
      localStorage.setItem('dv_token', data.token);
      localStorage.setItem('dv_user', JSON.stringify(data.user));
      setUser(data.user);
    } catch (err) {
      setAuthError(err.response?.data?.error || 'Authentication failed. Check server connection.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('dv_token');
    localStorage.removeItem('dv_user');
    setUser(null);
    setComplaints([]);
    setAnalytics(null);
  };

  const checkAI = async () => {
    setMsg({ type: '', text: '' });
    if (form.title.trim().length < 3 && form.description.trim().length < 5) {
      setMsg({ type: 'error', text: 'Enter a title or description before running AI check.' });
      return;
    }
    try {
      const { data } = await API.post('/ai/recommend', { title: form.title, description: form.description, mandal: form.mandal });
      setAiResult(data);
      setForm((prev) => ({ ...prev, category: data.category, department: data.department, priority: data.priority }));
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'AI check failed.' });
    }
  };

  const validateFile = (file) => {
    if (!file) return '';
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
      return 'Only JPG, PNG, or WEBP images are allowed.';
    }
    if (file.size > 5 * 1024 * 1024) return 'Image size must be less than 5MB.';
    return '';
  };

  const submitComplaint = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    if (form.title.trim().length < 5) return setMsg({ type: 'error', text: 'Title must be at least 5 characters.' });
    if (form.description.trim().length < 10) return setMsg({ type: 'error', text: 'Description must be at least 10 characters.' });
    if (form.location.trim().length < 3) return setMsg({ type: 'error', text: 'Location/landmark must be at least 3 characters.' });
    const fileErr = validateFile(photo);
    if (fileErr) return setMsg({ type: 'error', text: fileErr });

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (photo) fd.append('photo', photo);

    setSubmitting(true);
    try {
      const { data } = await API.post('/complaints', fd);
      setMsg({ type: 'success', text: `Submitted! Tracking ID: ${data.complaint.trackingId}` });
      setForm({ title: '', description: '', mandal: user.mandal || 'Basar', location: '', category: '', department: '', priority: 'MEDIUM' });
      setPhoto(null);
      setAiResult(null);
      loadData();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const assignWorker = async (id, workerId) => {
    if (!workerId) return;
    setActionError('');
    try {
      await API.patch(`/complaints/${id}/assign`, { workerId });
      loadData();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Could not assign worker.');
    }
  };

  const updateProgress = async (id, status, notes, file) => {
    setActionError('');
    if (status === 'RESOLVED_PENDING_VERIFY') {
      if (!file) return setActionError('Upload a proof photo before marking resolved.');
      const fileErr = validateFile(file);
      if (fileErr) return setActionError(fileErr);
    }
    const fd = new FormData();
    fd.append('status', status);
    fd.append('workerNotes', notes);
    if (file) fd.append('afterPhoto', file);
    try {
      await API.patch(`/complaints/${id}/progress`, fd);
      loadData();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Failed to update progress.');
    }
  };

  const verifyComplaint = async (id, status, notes) => {
    setActionError('');
    try {
      await API.patch(`/complaints/${id}/verify`, { status, officerNotes: notes });
      loadData();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Verification failed.');
    }
  };

  const sendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const text = chatInput.trim();
    const history = chatLog;
    setChatLog((prev) => [...prev, { from: 'user', text }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const { data } = await API.post('/ai/chat', { message: text, history });
      setChatLog((prev) => [...prev, { from: 'ai', text: data.reply }]);
    } catch {
      setChatLog((prev) => [...prev, { from: 'ai', text: 'Connection error. Please try again.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 sm:p-8">
          <div className="flex items-center gap-2 text-blue-800 mb-1">
            <Shield className="w-8 h-8" />
            <h1 className="text-2xl font-bold tracking-tight">DISTRICT VOICE</h1>
          </div>
          <p className="text-xs text-slate-500 mb-5">Nirmal District Grievance & Resolution Portal</p>

          <div className="flex bg-slate-100 rounded-lg p-1 mb-5">
            <button type="button" onClick={() => { setIsLogin(true); setAuthError(''); }} className={`flex-1 py-2 text-sm font-semibold rounded-md ${isLogin ? 'bg-white shadow text-blue-700' : 'text-slate-600'}`}>Login</button>
            <button type="button" onClick={() => { setIsLogin(false); setAuthError(''); }} className={`flex-1 py-2 text-sm font-semibold rounded-md ${!isLogin ? 'bg-white shadow text-blue-700' : 'text-slate-600'}`}>Register</button>
          </div>

          {authError && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-4 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuth} noValidate className="space-y-3">
            {!isLogin && (
              <>
                <input placeholder="Full Name (min 3 chars)" className="w-full border rounded-lg p-2.5 text-sm" value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />
                <input placeholder="10-Digit Mobile (starts 6-9)" maxLength={10} className="w-full border rounded-lg p-2.5 text-sm" value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value.replace(/\D/g, '') })} />
                <div className="grid grid-cols-2 gap-2">
                  <select className="border rounded-lg p-2.5 text-sm" value={authForm.role} onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}>
                    <option value="CITIZEN">Citizen</option>
                    <option value="OFFICER">Dept Officer</option>
                    <option value="WORKER">Field Worker</option>
                  </select>
                  <select className="border rounded-lg p-2.5 text-sm" value={authForm.mandal} onChange={(e) => setAuthForm({ ...authForm, mandal: e.target.value })}>
                    {MANDALS.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </div>
                {['OFFICER', 'WORKER'].includes(authForm.role) && (
                  <select className="w-full border rounded-lg p-2.5 text-sm" value={authForm.department} onChange={(e) => setAuthForm({ ...authForm, department: e.target.value })}>
                    {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
                  </select>
                )}
              </>
            )}
            <input type="email" placeholder="Email Address" className="w-full border rounded-lg p-2.5 text-sm" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
            <input type="password" placeholder="Password (min 6 chars)" className="w-full border rounded-lg p-2.5 text-sm" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
            <button type="submit" disabled={authLoading} className="w-full bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg">
              {authLoading ? 'Please wait...' : isLogin ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p className="mt-4 text-[11px] text-center text-slate-500">
            Admin access is restricted to the 4 fixed district administrators (admin1–admin4@nirmal.gov.in).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-blue-900 text-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-amber-400" />
            <div>
              <h1 className="font-bold leading-tight">DISTRICT VOICE</h1>
              <p className="text-xs text-blue-200">{user.name} • <span className="font-semibold text-amber-300">{user.role}</span>{user.department ? ` (${user.department})` : ''}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="flex items-center gap-1 bg-blue-800 hover:bg-blue-700 px-3 py-1.5 rounded-lg text-sm">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {actionError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {['ADMIN', 'OFFICER'].includes(user.role) && analytics && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-blue-600"><p className="text-xs text-slate-500">Total</p><p className="text-2xl font-bold">{analytics.total}</p></div>
              <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-amber-500"><p className="text-xs text-slate-500">Pending</p><p className="text-2xl font-bold">{analytics.pending}</p></div>
              <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-purple-500"><p className="text-xs text-slate-500">In Progress</p><p className="text-2xl font-bold">{analytics.inProgress}</p></div>
              <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-emerald-500"><p className="text-xs text-slate-500">Verified Closed</p><p className="text-2xl font-bold">{analytics.closed}</p></div>
            </div>
            {user.role === 'ADMIN' && analytics.total > 0 && (
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-xl shadow-sm h-64">
                  <h3 className="font-semibold text-sm mb-2">Complaints by Mandal</h3>
                  <ResponsiveContainer width="100%" height="90%">
                    <BarChart data={analytics.mandalData}><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} /></BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-white p-4 rounded-xl shadow-sm h-64">
                  <h3 className="font-semibold text-sm mb-2">Complaints by Department</h3>
                  <ResponsiveContainer width="100%" height="90%">
                    <PieChart><Pie data={analytics.deptData} dataKey="value" nameKey="name" outerRadius={75} label>
                      {analytics.deptData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie><Tooltip /></PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}

        {user.role === 'CITIZEN' && (
          <div className="bg-white rounded-xl shadow-sm p-5 border">
            <h2 className="font-bold text-lg mb-3">Register New Grievance</h2>
            {msg.text && (
              <div className={`mb-3 p-3 rounded-lg text-sm font-medium ${msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>
                {msg.text}
              </div>
            )}
            <form onSubmit={submitComplaint} noValidate className="grid md:grid-cols-2 gap-3">
              <input placeholder="Complaint Title (min 5 chars)" className="border rounded-lg p-2.5 text-sm md:col-span-2" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <textarea rows="3" placeholder="Describe the issue clearly (min 10 chars)..." className="border rounded-lg p-2.5 text-sm md:col-span-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <select className="border rounded-lg p-2.5 text-sm" value={form.mandal} onChange={(e) => setForm({ ...form, mandal: e.target.value })}>
                {MANDALS.map((m) => <option key={m}>{m}</option>)}
              </select>
              <input placeholder="Landmark / Street Address (min 3 chars)" className="border rounded-lg p-2.5 text-sm" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />

              <div className="md:col-span-2 flex flex-wrap items-center gap-2">
                <button type="button" onClick={checkAI} className="flex items-center gap-1 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium">
                  <Sparkles className="w-4 h-4" /> AI Auto-Categorize & Duplicate Check
                </button>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setPhoto(e.target.files[0] || null)} className="text-xs" />
              </div>

              {aiResult && (
                <div className="md:col-span-2 bg-purple-50 border border-purple-200 p-3 rounded-lg text-sm space-y-1">
                  <p><b>AI Recommendation:</b> {aiResult.insight}</p>
                  {aiResult.duplicates.length > 0 && (
                    <p className="text-amber-700"><b>Possible Duplicates:</b> {aiResult.duplicates.map((d) => `${d.trackingId} (${d.title})`).join(', ')}</p>
                  )}
                </div>
              )}

              <button type="submit" disabled={submitting} className="md:col-span-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg flex items-center justify-center gap-2">
                <Send className="w-4 h-4" /> {submitting ? 'Submitting...' : 'Submit Grievance'}
              </button>
            </form>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm p-5 border">
          <h2 className="font-bold text-lg mb-4">
            {user.role === 'CITIZEN' ? 'My Complaints' : user.role === 'WORKER' ? 'My Assigned Tasks' : 'Grievance Queue'}
          </h2>
          {complaints.length === 0 ? (
            <p className="text-sm text-slate-500">No complaints yet.</p>
          ) : (
            <div className="space-y-4">
              {complaints.map((c) => (
                <div key={c.id} className="border rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <span className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded font-semibold">{c.trackingId}</span>
                      <span className={`ml-2 text-xs px-2 py-0.5 rounded-full font-semibold ${c.priority === 'CRITICAL' ? 'bg-red-100 text-red-700' : c.priority === 'HIGH' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>{c.priority}</span>
                      <h3 className="font-bold mt-1">{c.title}</h3>
                      <p className="text-sm text-slate-600">{c.description}</p>
                      <p className="text-xs text-slate-500 mt-1">{c.location}, {c.mandal} • {c.department} {c.worker ? `• Worker: ${c.worker.name}` : ''}</p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800">{c.status}</span>
                  </div>

                  <div className="flex gap-4">
                    {c.beforeImage && <div><p className="text-[11px] text-slate-500">Before</p><img src={`${SERVER_URL}${c.beforeImage}`} alt="Before" className="w-28 h-20 object-cover rounded border" /></div>}
                    {c.afterImage && <div><p className="text-[11px] text-emerald-600">After Proof</p><img src={`${SERVER_URL}${c.afterImage}`} alt="After" className="w-28 h-20 object-cover rounded border" /></div>}
                  </div>

                  {['OFFICER', 'ADMIN'].includes(user.role) && c.status === 'PENDING' && (
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <select onChange={(e) => assignWorker(c.id, e.target.value)} defaultValue="" className="border rounded-lg p-1.5 text-sm">
                        <option value="" disabled>Assign Field Worker...</option>
                        {workers.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.department})</option>)}
                      </select>
                    </div>
                  )}

                  {user.role === 'WORKER' && ['ASSIGNED', 'IN_PROGRESS'].includes(c.status) && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                      <button onClick={() => updateProgress(c.id, 'IN_PROGRESS', 'Started field work')} className="bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg">Mark In Progress</button>
                      <label className="bg-emerald-600 text-white text-xs px-3 py-1.5 rounded-lg cursor-pointer">
                        Upload Proof & Complete
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => updateProgress(c.id, 'RESOLVED_PENDING_VERIFY', 'Work completed', e.target.files[0])} />
                      </label>
                    </div>
                  )}

                  {['OFFICER', 'ADMIN'].includes(user.role) && c.status === 'RESOLVED_PENDING_VERIFY' && (
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <button onClick={() => verifyComplaint(c.id, 'VERIFIED_CLOSED', 'Evidence verified')} className="flex items-center gap-1 bg-emerald-600 text-white text-xs px-3 py-1.5 rounded-lg"><CheckCircle className="w-3.5 h-3.5" /> Verify & Close</button>
                      <button onClick={() => verifyComplaint(c.id, 'REJECTED', 'Needs rework')} className="bg-red-600 text-white text-xs px-3 py-1.5 rounded-lg">Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      <div className="fixed bottom-5 right-5 z-50">
        {chatOpen ? (
          <div className="w-80 bg-white rounded-2xl shadow-2xl border flex flex-col overflow-hidden">
            <div className="bg-blue-900 text-white p-3 flex justify-between items-center">
              <span className="font-semibold text-sm flex items-center gap-1"><Sparkles className="w-4 h-4 text-amber-300" /> Nirmal Mitra AI</span>
              <button onClick={() => setChatOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="h-64 p-3 overflow-y-auto space-y-2 text-xs">
              {chatLog.map((m, i) => (
                <div key={i} className={`p-2 rounded-lg max-w-[85%] whitespace-pre-wrap ${m.from === 'user' ? 'bg-blue-600 text-white ml-auto' : 'bg-slate-100 text-slate-800'}`}>{m.text}</div>
              ))}
              {chatLoading && <div className="text-slate-400 italic">Thinking...</div>}
            </div>
            <form onSubmit={sendChat} className="p-2 border-t flex gap-1">
              <input className="flex-1 border rounded-lg px-2 py-1 text-xs" placeholder="Ask anything..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
              <button className="bg-blue-700 text-white px-3 rounded-lg text-xs">Send</button>
            </form>
          </div>
        ) : (
          <button onClick={() => setChatOpen(true)} className="bg-blue-800 hover:bg-blue-700 text-white p-3.5 rounded-full shadow-lg">
            <MessageSquare className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}
