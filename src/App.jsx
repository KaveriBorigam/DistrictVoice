import React, { useState, useEffect, useMemo, useRef } from 'react';
import API, { SERVER_URL } from './api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, CartesianGrid,
} from 'recharts';
import {
  Shield, LogOut, Send, Sparkles, CheckCircle, AlertCircle,
  MessageSquare, X, LayoutDashboard, FilePlus2, ListChecks,
  UploadCloud, Trash2, Search, MapPin, Building2, Clock,
  Menu, UserCheck, Eye, BarChart3, ChevronRight,
} from 'lucide-react';

const MANDALS = ['Nirmal', 'Basar', 'Bhainsa', 'Khanapur', 'Mudhole', 'Kaddam', 'Narsapur', 'Dilawarpur'];
const DEPARTMENTS = [
  'Water Supply',
  'Roads & Buildings (R&B)',
  'TSSPDCL (Electricity)',
  'Health & Sanitation',
  'Medical & Health',
  'Municipal Administration',
];
const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;

const STATUS_META = {
  PENDING: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  ASSIGNED: { label: 'Assigned', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  RESOLVED_PENDING_VERIFY: { label: 'Pending Verify', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  VERIFIED_CLOSED: { label: 'Verified Closed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const PRIORITY_META = {
  LOW: 'bg-slate-100 text-slate-700',
  MEDIUM: 'bg-sky-100 text-sky-700',
  HIGH: 'bg-orange-100 text-orange-700',
  CRITICAL: 'bg-rose-100 text-rose-700',
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('dv_user') || 'null');
    } catch {
      return null;
    }
  });

  // Auth State
  const [isLogin, setIsLogin] = useState(true);
  const [authForm, setAuthForm] = useState({
    name: '', email: '', phone: '', password: '',
    role: 'CITIZEN', department: 'Water Supply', mandal: 'Basar',
  });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation & UI
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [actionError, setActionError] = useState('');
  const [toast, setToast] = useState('');

  // Data
  const [complaints, setComplaints] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loadingData, setLoadingData] = useState(false);

  // Citizen Form + Photo Upload
  const [form, setForm] = useState({
    title: '', description: '', mandal: 'Basar', location: '',
    category: '', department: '', priority: 'MEDIUM',
  });
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  // Chatbot
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatLog, setChatLog] = useState([
    { from: 'ai', text: 'Namaskaram! I am Nirmal Mitra AI. Ask me about tracking IDs, filing complaints, or district helplines in English or Telugu.' },
  ]);

  const showToast = (text) => {
    setToast(text);
    setTimeout(() => setToast(''), 3500);
  };

  const loadData = async () => {
    if (!user) return;
    setLoadingData(true);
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
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadData();
    setActiveTab('dashboard');
  }, [user]);

  // Derived Role KPIs (works for ALL 4 roles)
  const roleStats = useMemo(() => {
    const total = complaints.length;
    const pending = complaints.filter((c) => c.status === 'PENDING').length;
    const inProgress = complaints.filter((c) => ['ASSIGNED', 'IN_PROGRESS', 'RESOLVED_PENDING_VERIFY'].includes(c.status)).length;
    const closed = complaints.filter((c) => c.status === 'VERIFIED_CLOSED').length;
    return { total, pending, inProgress, closed };
  }, [complaints]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const q = searchTerm.toLowerCase();
      const matchSearch = !q ||
        c.trackingId?.toLowerCase().includes(q) ||
        c.title?.toLowerCase().includes(q) ||
        c.mandal?.toLowerCase().includes(q) ||
        c.department?.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [complaints, statusFilter, searchTerm]);

  // -------------------- AUTH --------------------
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
    const err = validateAuthForm();
    if (err) return setAuthError(err);
    setAuthLoading(true);
    try {
      const { data } = await API.post(isLogin ? '/auth/login' : '/auth/register', authForm);
      localStorage.setItem('dv_token', data.token);
      localStorage.setItem('dv_user', JSON.stringify(data.user));
      setUser(data.user);
    } catch (error) {
      setAuthError(error.response?.data?.error || 'Authentication failed. Check server connection.');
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

  // -------------------- PHOTO UPLOAD HELPERS --------------------
  const validateFile = (file) => {
    if (!file) return '';
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
      return 'Only JPG, PNG, or WEBP images are allowed.';
    }
    if (file.size > 5 * 1024 * 1024) return 'Image size must be less than 5MB.';
    return '';
  };

  const handlePhotoSelect = (file) => {
    if (!file) return;
    const err = validateFile(file);
    if (err) {
      setMsg({ type: 'error', text: err });
      return;
    }
    setMsg({ type: '', text: '' });
    setPhoto(file);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    setPhoto(null);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // -------------------- AI & COMPLAINT SUBMIT --------------------
  const checkAI = async () => {
    setMsg({ type: '', text: '' });
    if (form.title.trim().length < 3 && form.description.trim().length < 5) {
      return setMsg({ type: 'error', text: 'Enter a title or description before running AI check.' });
    }
    setAiLoading(true);
    try {
      const { data } = await API.post('/ai/recommend', {
        title: form.title, description: form.description, mandal: form.mandal,
      });
      setAiResult(data);
      setForm((prev) => ({ ...prev, category: data.category, department: data.department, priority: data.priority }));
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'AI check failed.' });
    } finally {
      setAiLoading(false);
    }
  };

  const submitComplaint = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    if (form.title.trim().length < 5) return setMsg({ type: 'error', text: 'Title must be at least 5 characters.' });
    if (form.description.trim().length < 10) return setMsg({ type: 'error', text: 'Description must be at least 10 characters.' });
    if (form.location.trim().length < 3) return setMsg({ type: 'error', text: 'Location/landmark must be at least 3 characters.' });

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (photo) fd.append('photo', photo);

    setSubmitting(true);
    try {
      const { data } = await API.post('/complaints', fd);
      setMsg({ type: 'success', text: `Grievance submitted! Tracking ID: ${data.complaint.trackingId}` });
      setForm({ title: '', description: '', mandal: user.mandal || 'Basar', location: '', category: '', department: '', priority: 'MEDIUM' });
      clearPhoto();
      setAiResult(null);
      await loadData();
      showToast(`Created ${data.complaint.trackingId}`);
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------- WORKFLOW ACTIONS --------------------
  const assignWorker = async (id, workerId) => {
    if (!workerId) return;
    setActionError('');
    try {
      await API.patch(`/complaints/${id}/assign`, { workerId });
      showToast('Worker assigned successfully');
      loadData();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Could not assign worker.');
    }
  };

  const updateProgress = async (id, status, notes, file) => {
    setActionError('');
    if (status === 'RESOLVED_PENDING_VERIFY') {
      if (!file) return setActionError('Upload a proof photo before marking resolved.');
      const err = validateFile(file);
      if (err) return setActionError(err);
    }
    const fd = new FormData();
    fd.append('status', status);
    fd.append('workerNotes', notes);
    if (file) fd.append('afterPhoto', file);
    try {
      await API.patch(`/complaints/${id}/progress`, fd);
      showToast(status === 'IN_PROGRESS' ? 'Marked In Progress' : 'Proof uploaded & sent for verification');
      loadData();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Failed to update progress.');
    }
  };

  const verifyComplaint = async (id, status, notes) => {
    setActionError('');
    try {
      await API.patch(`/complaints/${id}/verify`, { status, officerNotes: notes });
      showToast(status === 'VERIFIED_CLOSED' ? 'Grievance verified & closed' : 'Grievance rejected for rework');
      loadData();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Verification failed.');
    }
  };

  // -------------------- CHATBOT --------------------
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

  // ==================== AUTH SCREEN ====================
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex">
        {/* Left Branding Panel (Desktop) */}
        <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-blue-900 via-blue-950 to-slate-950 text-white p-12 flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl" />
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-amber-400/10 rounded-full blur-3xl" />
          <div className="relative flex items-center gap-3">
            <div className="p-2.5 bg-amber-400/20 border border-amber-400/30 rounded-xl">
              <Shield className="w-7 h-7 text-amber-300" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">DISTRICT VOICE</h1>
              <p className="text-xs text-blue-200">Nirmal District • Telangana</p>
            </div>
          </div>

          <div className="relative space-y-6">
            <h2 className="text-4xl font-bold leading-tight">
              Transparent Citizen Grievance & Resolution Portal
            </h2>
            <p className="text-blue-200 text-sm leading-relaxed max-w-md">
              Report local civic issues with photo evidence, get AI-powered department routing, track field workers in real time, and verify resolutions.
            </p>
            <div className="grid grid-cols-2 gap-3 max-w-md pt-2">
              {['Photo Evidence Upload', 'AI Auto-Categorization', 'Role-Based Dashboards', 'Nirmal Mitra AI Chat'].map((item) => (
                <div key={item} className="bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-blue-100 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="relative text-xs text-blue-300/70">Collectorate Control Room: 1800-425-0011 • Emergency: 100 / 108</p>
        </div>

        {/* Right Form Panel */}
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8 bg-slate-50">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6 sm:p-8">
            <div className="flex lg:hidden items-center gap-2 text-blue-900 mb-4">
              <Shield className="w-7 h-7 text-amber-500" />
              <span className="text-xl font-bold">DISTRICT VOICE</span>
            </div>

            <h2 className="text-2xl font-bold text-slate-900">{isLogin ? 'Welcome back' : 'Create an account'}</h2>
            <p className="text-sm text-slate-500 mt-1 mb-6">
              {isLogin ? 'Sign in to access your role dashboard.' : 'Register as a Citizen, Officer, or Field Worker.'}
            </p>

            <div className="flex bg-slate-100 rounded-xl p-1 mb-5">
              <button
                type="button"
                onClick={() => { setIsLogin(true); setAuthError(''); }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${isLogin ? 'bg-white shadow text-blue-700' : 'text-slate-600'}`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => { setIsLogin(false); setAuthError(''); }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${!isLogin ? 'bg-white shadow text-blue-700' : 'text-slate-600'}`}
              >
                Register
              </button>
            </div>

            {authError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm p-3 rounded-xl mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAuth} noValidate className="space-y-3.5">
              {!isLogin && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                    <input
                      placeholder="Enter your full name"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number</label>
                    <input
                      placeholder="10-digit mobile (starts with 6-9)"
                      maxLength={10}
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={authForm.phone}
                      onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value.replace(/\D/g, '') })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Role</label>
                      <select
                        className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        value={authForm.role}
                        onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                      >
                        <option value="CITIZEN">Citizen</option>
                        <option value="OFFICER">Dept Officer</option>
                        <option value="WORKER">Field Worker</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Mandal</label>
                      <select
                        className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        value={authForm.mandal}
                        onChange={(e) => setAuthForm({ ...authForm, mandal: e.target.value })}
                      >
                        {MANDALS.map((m) => <option key={m}>{m}</option>)}
                      </select>
                    </div>
                  </div>
                  {['OFFICER', 'WORKER'].includes(authForm.role) && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
                      <select
                        className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        value={authForm.department}
                        onChange={(e) => setAuthForm({ ...authForm, department: e.target.value })}
                      >
                        {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
                      </select>
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="you@example.com"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
                <input
                  type="password"
                  placeholder="Minimum 6 characters"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl shadow-sm transition mt-2"
              >
                {authLoading ? 'Please wait...' : isLogin ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <p className="mt-5 text-[11px] text-center text-slate-500">
              Admin access is restricted to the 4 fixed district administrators (<span className="font-mono">admin1–admin4@nirmal.gov.in</span>).
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Navigation items by role
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ...(user.role === 'CITIZEN' ? [{ id: 'new', label: 'Submit Grievance', icon: FilePlus2 }] : []),
    {
      id: 'complaints',
      label: user.role === 'CITIZEN' ? 'My Complaints' : user.role === 'WORKER' ? 'Assigned Tasks' : 'Grievance Queue',
      icon: ListChecks,
    },
    ...(user.role === 'ADMIN' ? [{ id: 'analytics', label: 'District Analytics', icon: BarChart3 }] : []),
  ];

  const kpiCards = [
    { label: user.role === 'WORKER' ? 'Assigned Tasks' : 'Total Grievances', value: user.role === 'ADMIN' && analytics ? analytics.total : roleStats.total, icon: ListChecks, color: 'text-blue-600 bg-blue-50 border-blue-200' },
    { label: 'Pending Action', value: user.role === 'ADMIN' && analytics ? analytics.pending : roleStats.pending, icon: Clock, color: 'text-amber-600 bg-amber-50 border-amber-200' },
    { label: 'In Progress', value: user.role === 'ADMIN' && analytics ? analytics.inProgress : roleStats.inProgress, icon: UserCheck, color: 'text-purple-600 bg-purple-50 border-purple-200' },
    { label: 'Verified Closed', value: user.role === 'ADMIN' && analytics ? analytics.closed : roleStats.closed, icon: CheckCircle, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  ];

  // Reusable Complaint Card
  const renderComplaintCard = (c) => {
    const statusInfo = STATUS_META[c.status] || { label: c.status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    return (
      <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition">
        <div className="flex flex-wrap justify-between items-start gap-3">
          <div className="space-y-1.5 flex-1 min-w-[240px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">{c.trackingId}</span>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${PRIORITY_META[c.priority] || PRIORITY_META.MEDIUM}`}>
                {c.priority}
              </span>
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusInfo.cls}`}>
                {statusInfo.label}
              </span>
            </div>
            <h3 className="font-bold text-slate-900 text-base">{c.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{c.description}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {c.location}, {c.mandal}</span>
              <span className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {c.department}</span>
              {c.worker && <span className="flex items-center gap-1 text-indigo-600 font-medium"><UserCheck className="w-3.5 h-3.5" /> {c.worker.name}</span>}
            </div>
          </div>
        </div>

        {(c.beforeImage || c.afterImage) && (
          <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t border-slate-100">
            {c.beforeImage && (
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wide">Before Photo</p>
                <a href={`${SERVER_URL}${c.beforeImage}`} target="_blank" rel="noreferrer" className="block group relative">
                  <img src={`${SERVER_URL}${c.beforeImage}`} alt="Before" className="w-40 h-28 object-cover rounded-xl border border-slate-200 group-hover:opacity-90 transition" />
                  <span className="absolute bottom-1.5 right-1.5 bg-slate-900/70 text-white text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1"><Eye className="w-3 h-3" /> View</span>
                </a>
              </div>
            )}
            {c.afterImage && (
              <div>
                <p className="text-[11px] font-semibold text-emerald-600 mb-1 uppercase tracking-wide">After Proof</p>
                <a href={`${SERVER_URL}${c.afterImage}`} target="_blank" rel="noreferrer" className="block group relative">
                  <img src={`${SERVER_URL}${c.afterImage}`} alt="After proof" className="w-40 h-28 object-cover rounded-xl border border-emerald-200 group-hover:opacity-90 transition" />
                  <span className="absolute bottom-1.5 right-1.5 bg-emerald-900/70 text-white text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1"><Eye className="w-3 h-3" /> View</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* Officer / Admin Assign */}
        {['OFFICER', 'ADMIN'].includes(user.role) && c.status === 'PENDING' && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <select
              onChange={(e) => assignWorker(c.id, e.target.value)}
              defaultValue=""
              className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-slate-50 focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="" disabled>Assign Field Worker...</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({w.department})</option>
              ))}
            </select>
            {workers.length === 0 && <span className="text-xs text-amber-600">No field workers registered in this department yet.</span>}
          </div>
        )}

        {/* Worker Actions */}
        {user.role === 'WORKER' && ['ASSIGNED', 'IN_PROGRESS'].includes(c.status) && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            {c.status === 'ASSIGNED' && (
              <button
                onClick={() => updateProgress(c.id, 'IN_PROGRESS', 'Started field work')}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
              >
                Mark In Progress
              </button>
            )}
            <label className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer flex items-center gap-1.5 transition">
              <UploadCloud className="w-4 h-4" />
              Upload After Proof & Complete
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => updateProgress(c.id, 'RESOLVED_PENDING_VERIFY', 'Work completed with proof', e.target.files[0])}
              />
            </label>
          </div>
        )}

        {/* Officer / Admin Verify */}
        {['OFFICER', 'ADMIN'].includes(user.role) && c.status === 'RESOLVED_PENDING_VERIFY' && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => verifyComplaint(c.id, 'VERIFIED_CLOSED', 'Evidence verified')}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
            >
              <CheckCircle className="w-4 h-4" /> Verify & Close
            </button>
            <button
              onClick={() => verifyComplaint(c.id, 'REJECTED', 'Needs rework')}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
            >
              Reject
            </button>
          </div>
        )}
      </div>
    );
  };

  // ==================== MAIN AUTHENTICATED SHELL ====================
  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 bg-blue-950 text-white flex-col justify-between p-5 shrink-0">
        <div>
          <div className="flex items-center gap-2.5 mb-8">
            <div className="p-2 bg-amber-400/20 rounded-xl">
              <Shield className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="font-bold tracking-tight leading-tight">DISTRICT VOICE</h1>
              <p className="text-[11px] text-blue-300">Nirmal District Portal</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${active ? 'bg-blue-600 text-white shadow' : 'text-blue-200 hover:bg-white/10'}`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 pt-4 space-y-3">
          <div className="bg-white/5 rounded-xl p-3">
            <p className="text-sm font-semibold truncate">{user.name}</p>
            <p className="text-[11px] text-amber-300 font-medium">{user.role}{user.department ? ` • ${user.department}` : ''}</p>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-rose-600 text-white py-2 rounded-xl text-sm font-medium transition"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-blue-950 text-white p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="font-bold flex items-center gap-2"><Shield className="w-5 h-5 text-amber-300" /> DISTRICT VOICE</span>
                <button onClick={() => setMobileMenu(false)}><X className="w-5 h-5" /></button>
              </div>
              <nav className="space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => { setActiveTab(item.id); setMobileMenu(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${activeTab === item.id ? 'bg-blue-600 text-white' : 'text-blue-200'}`}
                    >
                      <Icon className="w-4 h-4" /> {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
            <button onClick={handleLogout} className="flex items-center justify-center gap-2 bg-white/10 py-2 rounded-xl text-sm">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileMenu(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="lg:hidden p-2 rounded-lg hover:bg-slate-100">
              <Menu className="w-5 h-5 text-slate-700" />
            </button>
            <div>
              <h2 className="font-bold text-slate-900 text-base sm:text-lg capitalize">
                {navItems.find((n) => n.id === activeTab)?.label || 'Dashboard'}
              </h2>
              <p className="text-xs text-slate-500 hidden sm:block">Welcome, {user.name} ({user.role})</p>
            </div>
          </div>
          <button
            onClick={() => setChatOpen(true)}
            className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-xl text-xs font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5" /> Nirmal Mitra AI
          </button>
        </header>

        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">
          {toast && (
            <div className="fixed top-20 right-5 z-50 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" /> {toast}
            </div>
          )}

          {actionError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm p-3.5 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* ==================== DASHBOARD TAB ==================== */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Role-Aware KPI Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {kpiCards.map((k) => {
                  const Icon = k.icon;
                  return (
                    <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500">{k.label}</p>
                        <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">{k.value}</p>
                      </div>
                      <div className={`p-3 rounded-xl border ${k.color}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Citizen Quick Call-to-Action */}
              {user.role === 'CITIZEN' && (
                <div className="bg-gradient-to-r from-blue-700 to-indigo-700 text-white rounded-2xl p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold">Spotted a civic issue in {user.mandal || 'Nirmal'}?</h3>
                    <p className="text-sm text-blue-100 mt-1">Upload a photo, let AI auto-assign the right department, and track resolution step by step.</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('new')}
                    className="bg-white text-blue-800 hover:bg-blue-50 font-semibold px-5 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 shrink-0 shadow"
                  >
                    <FilePlus2 className="w-4 h-4" /> Submit New Grievance
                  </button>
                </div>
              )}

              {/* Admin Charts */}
              {user.role === 'ADMIN' && analytics && analytics.total > 0 && (
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-72">
                    <h3 className="font-bold text-sm text-slate-800 mb-3">Complaints by Mandal</h3>
                    <ResponsiveContainer width="100%" height="88%">
                      <BarChart data={analytics.mandalData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-72">
                    <h3 className="font-bold text-sm text-slate-800 mb-3">Complaints by Department</h3>
                    <ResponsiveContainer width="100%" height="88%">
                      <PieChart>
                        <Pie data={analytics.deptData} dataKey="value" nameKey="name" outerRadius={80} label>
                          {analytics.deptData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Recent Activity */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">Recent Grievances</h3>
                  <button
                    onClick={() => setActiveTab('complaints')}
                    className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-0.5"
                  >
                    View all <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {loadingData ? (
                  <div className="bg-white rounded-2xl border p-8 text-center text-sm text-slate-500">Loading dashboard...</div>
                ) : complaints.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
                    <ListChecks className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">No complaints yet</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {user.role === 'CITIZEN' ? 'Click "Submit New Grievance" above to report your first issue.' : 'New grievances will appear here automatically.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">{complaints.slice(0, 3).map(renderComplaintCard)}</div>
                )}
              </div>
            </div>
          )}

          {/* ==================== CITIZEN NEW GRIEVANCE TAB ==================== */}
          {activeTab === 'new' && user.role === 'CITIZEN' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-7 max-w-3xl">
              <h3 className="text-lg font-bold text-slate-900">Register New Grievance</h3>
              <p className="text-xs text-slate-500 mt-0.5 mb-5">Provide clear details and attach a photo so officers can act quickly.</p>

              {msg.text && (
                <div className={`mb-4 p-3.5 rounded-xl text-sm font-medium flex items-center gap-2 ${msg.type === 'error' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
                  {msg.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
                  <span>{msg.text}</span>
                </div>
              )}

              <form onSubmit={submitComplaint} noValidate className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Complaint Title *</label>
                  <input
                    placeholder="e.g., Broken drinking water pipe near bus stand"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Description *</label>
                  <textarea
                    rows="4"
                    placeholder="Explain what happened, how long it has been an issue, and who is affected..."
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mandal *</label>
                    <select
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                      value={form.mandal}
                      onChange={(e) => setForm({ ...form, mandal: e.target.value })}
                    >
                      {MANDALS.map((m) => <option key={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Landmark / Street *</label>
                    <input
                      placeholder="e.g., Opposite RGUKT Main Gate"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={form.location}
                      onChange={(e) => setForm({ ...form, location: e.target.value })}
                    />
                  </div>
                </div>

                {/* UPGRADED DRAG & DROP PHOTO UPLOAD */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Evidence Photo (JPG, PNG, WEBP — max 5 MB)</label>
                  {!photoPreview ? (
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => { e.preventDefault(); setIsDragging(false); handlePhotoSelect(e.dataTransfer.files[0]); }}
                      onClick={() => fileInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${isDragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'}`}
                    >
                      <UploadCloud className="w-9 h-9 text-blue-600 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-700">Click to upload or drag & drop a photo</p>
                      <p className="text-xs text-slate-500 mt-0.5">Clear photos help field workers resolve your issue faster</p>
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 flex items-center gap-4">
                      <img src={photoPreview} alt="Preview" className="w-28 h-20 object-cover rounded-xl border border-slate-200 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate">{photo?.name}</p>
                        <p className="text-xs text-slate-500">{photo ? `${(photo.size / 1024).toFixed(0)} KB` : ''}</p>
                      </div>
                      <button
                        type="button"
                        onClick={clearPhoto}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                        title="Remove photo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handlePhotoSelect(e.target.files[0])}
                    className="hidden"
                  />
                </div>

                {/* AI Check Button */}
                <button
                  type="button"
                  onClick={checkAI}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition"
                >
                  <Sparkles className="w-4 h-4" />
                  {aiLoading ? 'Analyzing...' : 'AI Auto-Categorize & Duplicate Check'}
                </button>

                {aiResult && (
                  <div className="bg-purple-50 border border-purple-200 p-4 rounded-xl text-sm space-y-1">
                    <p className="text-purple-900"><b>AI Recommendation:</b> {aiResult.insight}</p>
                    {aiResult.duplicates.length > 0 && (
                      <p className="text-amber-700 text-xs pt-1">
                        <b>Possible Duplicates:</b> {aiResult.duplicates.map((d) => `${d.trackingId} (${d.title})`).join(', ')}
                      </p>
                    )}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 sm:flex-none bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Send className="w-4 h-4" /> {submitting ? 'Submitting...' : 'Submit Grievance'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ==================== COMPLAINTS QUEUE TAB ==================== */}
          {activeTab === 'complaints' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    placeholder="Search by tracking ID, title, mandal, or department..."
                    className="w-full border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <select
                  className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  {Object.entries(STATUS_META).map(([key, meta]) => (
                    <option key={key} value={key}>{meta.label}</option>
                  ))}
                </select>
              </div>

              {filteredComplaints.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
                  No matching complaints found.
                </div>
              ) : (
                <div className="space-y-4">{filteredComplaints.map(renderComplaintCard)}</div>
              )}
            </div>
          )}

          {/* ==================== ADMIN ANALYTICS TAB ==================== */}
          {activeTab === 'analytics' && user.role === 'ADMIN' && (
            <div className="space-y-5">
              {analytics && analytics.total > 0 ? (
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-80">
                    <h3 className="font-bold text-sm text-slate-800 mb-3">Complaints by Mandal</h3>
                    <ResponsiveContainer width="100%" height="88%">
                      <BarChart data={analytics.mandalData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm h-80">
                    <h3 className="font-bold text-sm text-slate-800 mb-3">Complaints by Department</h3>
                    <ResponsiveContainer width="100%" height="88%">
                      <PieChart>
                        <Pie data={analytics.deptData} dataKey="value" nameKey="name" outerRadius={90} label>
                          {analytics.deptData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center text-sm text-slate-500">
                  Submit at least one complaint to populate district analytics charts.
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ==================== FLOATING NIRMAL MITRA AI ==================== */}
      <div className="fixed bottom-5 right-5 z-50">
        {chatOpen ? (
          <div className="w-[330px] sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="bg-blue-950 text-white px-4 py-3 flex justify-between items-center">
              <span className="font-semibold text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" /> Nirmal Mitra AI
              </span>
              <button onClick={() => setChatOpen(false)} className="hover:bg-white/10 p-1 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            <div className="h-72 p-3.5 overflow-y-auto space-y-2.5 text-xs bg-slate-50">
              {chatLog.map((m, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-xl max-w-[85%] whitespace-pre-wrap leading-relaxed ${m.from === 'user' ? 'bg-blue-600 text-white ml-auto rounded-br-sm' : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-sm'}`}
                >
                  {m.text}
                </div>
              ))}
              {chatLoading && <div className="text-slate-400 italic text-xs">Thinking...</div>}
            </div>
            <form onSubmit={sendChat} className="p-2.5 border-t border-slate-200 bg-white flex gap-2">
              <input
                className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="Ask in English or Telugu..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
              />
              <button className="bg-blue-700 hover:bg-blue-800 text-white px-3.5 rounded-xl text-xs font-semibold">Send</button>
            </form>
          </div>
        ) : (
          <button
            onClick={() => setChatOpen(true)}
            className="bg-blue-900 hover:bg-blue-800 text-white p-3.5 rounded-full shadow-xl transition"
            title="Open Nirmal Mitra AI"
          >
            <MessageSquare className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}
