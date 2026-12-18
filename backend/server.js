require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const app = express();

const MANDALS = ['Nirmal', 'Basar', 'Bhainsa', 'Khanapur', 'Mudhole', 'Kaddam', 'Narsapur', 'Dilawarpur'];
const DEPARTMENTS = [
  'Water Supply',
  'Roads & Buildings (R&B)',
  'TSSPDCL (Electricity)',
  'Health & Sanitation',
  'Medical & Health',
  'Municipal Administration',
];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;

if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// -------------------- SAFE MULTER CONFIG --------------------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, PNG, or WEBP image files are allowed (max 5MB).'));
  },
});

const singleUpload = (fieldName) => (req, res, next) => {
  upload.single(fieldName)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Image upload failed.' });
    }
    next();
  });
};

// -------------------- AI RECOMMENDATION ENGINE --------------------
function runAIEngine(text) {
  const t = String(text || '').toLowerCase();
  let category = 'General Grievance';
  let department = 'Municipal Administration';
  let priority = 'MEDIUM';

  if (/water|pipe|leak|tap|drain|sewage|borewell|drinking/.test(t)) {
    category = 'Water & Drainage';
    department = 'Water Supply';
  } else if (/road|pothole|street|highway|bridge|mud/.test(t)) {
    category = 'Roads & Transport';
    department = 'Roads & Buildings (R&B)';
  } else if (/light|power|electric|current|pole|transformer|dark/.test(t)) {
    category = 'Electricity & Streetlights';
    department = 'TSSPDCL (Electricity)';
  } else if (/garbage|trash|waste|sanitation|smell|mosquito|dustbin/.test(t)) {
    category = 'Sanitation & Waste';
    department = 'Health & Sanitation';
  } else if (/hospital|doctor|medicine|clinic|ambulance|fever/.test(t)) {
    category = 'Public Health';
    department = 'Medical & Health';
  }

  if (/urgent|emergency|danger|accident|flood|fire|electrocution|death|broken main/.test(t)) {
    priority = 'CRITICAL';
  } else if (/days|week|no water|blocked|overflow|severe|school/.test(t)) {
    priority = 'HIGH';
  } else if (/minor|request|clean|trim/.test(t)) {
    priority = 'LOW';
  }

  return {
    category,
    department,
    priority,
    insight: `Auto-routed to ${department} (${priority} priority) based on description keywords.`,
  };
}

// -------------------- HELPERS --------------------
const getJwtSecret = () => process.env.JWT_SECRET || 'nirmal_district_voice_fallback_secret';

const auth = (roles = []) => (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  try {
    const decoded = jwt.verify(header.split(' ')[1], getJwtSecret());
    req.user = decoded;
    if (roles.length && !roles.includes(decoded.role)) {
      return res.status(403).json({ error: 'Access denied for your role.' });
    }
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
};

// -------------------- HEALTH CHECK --------------------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'DISTRICT VOICE API' });
});

// -------------------- 1. AUTH ROUTES --------------------
app.post('/api/auth/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    const role = String(req.body.role || 'CITIZEN').trim().toUpperCase();
    const mandal = String(req.body.mandal || 'Nirmal').trim();
    const department = String(req.body.department || '').trim();

    if (name.length < 3) return res.status(400).json({ error: 'Full name must be at least 3 characters.' });
    if (!EMAIL_REGEX.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!PHONE_REGEX.test(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (starts with 6-9).' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    if (!MANDALS.includes(mandal)) return res.status(400).json({ error: 'Select a valid Nirmal district mandal.' });

    if (!['CITIZEN', 'OFFICER', 'WORKER'].includes(role)) {
      return res.status(403).json({ error: 'Admin accounts are fixed and cannot be registered publicly.' });
    }

    if (['OFFICER', 'WORKER'].includes(role) && !DEPARTMENTS.includes(department)) {
      return res.status(400).json({ error: 'Select a valid department for Officer or Field Worker.' });
    }

    const exists = await prisma.user.findFirst({ where: { OR: [{ email }, { phone }] } });
    if (exists) return res.status(409).json({ error: 'Email or phone number is already registered.' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        password: hashedPassword,
        role,
        department: ['OFFICER', 'WORKER'].includes(role) ? department : null,
        mandal,
      },
      select: { id: true, name: true, email: true, phone: true, role: true, department: true, mandal: true },
    });

    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name, department: user.department },
      getJwtSecret(),
      { expiresIn: '7d' }
    );
    res.status(201).json({ message: 'Account created successfully!', token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!EMAIL_REGEX.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!password) return res.status(400).json({ error: 'Password is required.' });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Invalid email or password.' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'Invalid email or password.' });

    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name, department: user.department },
      getJwtSecret(),
      { expiresIn: '7d' }
    );
    const { password: _, ...safeUser } = user;
    res.json({ message: 'Login successful!', token, user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error during login.' });
  }
});

// -------------------- 2. AI RECOMMENDATION & DUPLICATE CHECK --------------------
app.post('/api/ai/recommend', auth(), async (req, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const mandal = String(req.body.mandal || '').trim();

    if (title.length < 3 && description.length < 5) {
      return res.status(400).json({ error: 'Enter a title or description before running AI check.' });
    }

    const ai = runAIEngine(`${title} ${description}`);
    const words = description.split(/\s+/).filter((w) => w.length > 4).slice(0, 2);
    let duplicates = [];

    if (words.length > 0 && MANDALS.includes(mandal)) {
      duplicates = await prisma.complaint.findMany({
        where: {
          mandal,
          status: { not: 'VERIFIED_CLOSED' },
          OR: words.map((kw) => ({ description: { contains: kw, mode: 'insensitive' } })),
        },
        select: { trackingId: true, title: true, status: true },
        take: 3,
      });
    }

    res.json({ ...ai, duplicates });
  } catch (err) {
    console.error('AI recommend error:', err);
    res.status(500).json({ error: 'Failed to analyze complaint.' });
  }
});

// -------------------- 3. NIRMAL MITRA AI (FREE GEMINI 3.8 FLASH) --------------------
app.post('/api/ai/chat', auth(), async (req, res) => {
  try {
    const message = String(req.body.message || '').trim();
    const history = Array.isArray(req.body.history) ? req.body.history : [];
    if (!message) return res.status(400).json({ error: 'Message cannot be empty.' });

    const [total, pending, closed, recent] = await Promise.all([
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: 'PENDING' } }),
      prisma.complaint.count({ where: { status: 'VERIFIED_CLOSED' } }),
      prisma.complaint.findMany({
        where: req.user.role === 'CITIZEN' ? { citizenId: req.user.id } : {},
        select: { trackingId: true, title: true, department: true, mandal: true, priority: true, status: true },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
    ]);

    const systemInstruction = `
You are "Nirmal Mitra AI", the official assistant for DISTRICT VOICE (Nirmal District, Telangana).
User: ${req.user.name} (Role: ${req.user.role}${req.user.department ? `, Dept: ${req.user.department}` : ''}).

Live PostgreSQL Stats: Total=${total}, Pending=${pending}, Verified & Closed=${closed}.
Recent Complaints: ${JSON.stringify(recent)}

Helplines: Collectorate 1800-425-0011 | Police 100 | Ambulance 108 | Electricity 1912.

Instructions:
- Give clear, in-depth, actionable answers tailored to the user's role.
- Check the complaint list above when asked about any DV-XXXX tracking ID.
- Respond in the same language the user uses (English, Telugu, or Tenglish).
`;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'YOUR_FREE_GEMINI_API_KEY') {
      return res.json({ reply: 'Add your free GEMINI_API_KEY in backend environment variables to enable full AI chat.' });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`;
    const contents = [
      ...history.slice(-6).map((h) => ({
        role: h.from === 'user' ? 'user' : 'model',
        parts: [{ text: String(h.text || '') }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: { temperature: 0.5, maxOutputTokens: 500 },
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(502).json({ reply: 'AI is temporarily busy (free-tier rate limit). Please try again shortly.' });
    }
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Could not generate a response.';
    res.json({ reply });
  } catch (err) {
    console.error('AI chat error:', err);
    res.status(500).json({ reply: 'Server error contacting Nirmal Mitra AI.' });
  }
});

// -------------------- 4. COMPLAINT WORKFLOW --------------------
app.post('/api/complaints', auth(['CITIZEN']), singleUpload('photo'), async (req, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const mandal = String(req.body.mandal || '').trim();
    const location = String(req.body.location || '').trim();
    const category = String(req.body.category || '').trim();
    const department = String(req.body.department || '').trim();
    const priority = String(req.body.priority || '').trim().toUpperCase();

    if (title.length < 5) return res.status(400).json({ error: 'Title must be at least 5 characters.' });
    if (description.length < 10) return res.status(400).json({ error: 'Description must be at least 10 characters.' });
    if (!MANDALS.includes(mandal)) return res.status(400).json({ error: 'Select a valid mandal.' });
    if (location.length < 3) return res.status(400).json({ error: 'Location/landmark must be at least 3 characters.' });

    const ai = runAIEngine(`${title} ${description}`);
    const trackingId = `DV-${Math.floor(100000 + Math.random() * 900000)}`;

    const complaint = await prisma.complaint.create({
      data: {
        trackingId,
        title,
        description,
        mandal,
        location,
        category: category || ai.category,
        department: DEPARTMENTS.includes(department) ? department : ai.department,
        priority: PRIORITIES.includes(priority) ? priority : ai.priority,
        aiSuggestion: ai.insight,
        beforeImage: req.file ? `/uploads/${req.file.filename}` : null,
        citizenId: req.user.id,
      },
    });
    res.status(201).json({ message: 'Complaint submitted successfully!', complaint });
  } catch (err) {
    console.error('Create complaint error:', err);
    res.status(500).json({ error: 'Failed to submit complaint.' });
  }
});

app.get('/api/complaints', auth(), async (req, res) => {
  try {
    let where = {};
    if (req.user.role === 'CITIZEN') where = { citizenId: req.user.id };
    if (req.user.role === 'WORKER') where = { workerId: req.user.id };
    if (req.user.role === 'OFFICER' && req.user.department) where = { department: req.user.department };

    const complaints = await prisma.complaint.findMany({
      where,
      include: {
        citizen: { select: { name: true, phone: true } },
        worker: { select: { name: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(complaints);
  } catch (err) {
    console.error('Fetch complaints error:', err);
    res.status(500).json({ error: 'Failed to load complaints.' });
  }
});

app.get('/api/users/workers', auth(['OFFICER', 'ADMIN']), async (req, res) => {
  try {
    const where = req.user.role === 'OFFICER' && req.user.department
      ? { role: 'WORKER', department: req.user.department }
      : { role: 'WORKER' };
    const workers = await prisma.user.findMany({
      where,
      select: { id: true, name: true, department: true, phone: true, mandal: true },
    });
    res.json(workers);
  } catch (err) {
    console.error('Fetch workers error:', err);
    res.status(500).json({ error: 'Failed to load workers.' });
  }
});

app.patch('/api/complaints/:id/assign', auth(['OFFICER', 'ADMIN']), async (req, res) => {
  try {
    const complaintId = Number(req.params.id);
    const workerId = Number(req.body.workerId);
    if (!Number.isInteger(complaintId) || !Number.isInteger(workerId)) {
      return res.status(400).json({ error: 'Valid complaint and worker IDs are required.' });
    }

    const updated = await prisma.complaint.update({
      where: { id: complaintId },
      data: { workerId, status: 'ASSIGNED' },
    });
    res.json({ message: 'Worker assigned successfully!', complaint: updated });
  } catch (err) {
    console.error('Assign error:', err);
    res.status(404).json({ error: 'Complaint or worker not found.' });
  }
});

app.patch('/api/complaints/:id/progress', auth(['WORKER']), singleUpload('afterPhoto'), async (req, res) => {
  try {
    const complaintId = Number(req.params.id);
    const status = String(req.body.status || '').trim();
    const workerNotes = String(req.body.workerNotes || '').trim();

    if (!Number.isInteger(complaintId)) return res.status(400).json({ error: 'Invalid complaint ID.' });
    if (!['IN_PROGRESS', 'RESOLVED_PENDING_VERIFY'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status update.' });
    }
    if (status === 'RESOLVED_PENDING_VERIFY' && !req.file) {
      return res.status(400).json({ error: 'Please upload a completion proof photo before resolving.' });
    }

    const data = { status, workerNotes };
    if (req.file) data.afterImage = `/uploads/${req.file.filename}`;

    const updated = await prisma.complaint.update({
      where: { id: complaintId },
      data,
    });
    res.json({ message: 'Progress updated!', complaint: updated });
  } catch (err) {
    console.error('Progress error:', err);
    res.status(500).json({ error: 'Failed to update progress.' });
  }
});

app.patch('/api/complaints/:id/verify', auth(['OFFICER', 'ADMIN']), async (req, res) => {
  try {
    const complaintId = Number(req.params.id);
    const status = String(req.body.status || '').trim();
    const officerNotes = String(req.body.officerNotes || '').trim();

    if (!Number.isInteger(complaintId)) return res.status(400).json({ error: 'Invalid complaint ID.' });
    if (!['VERIFIED_CLOSED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid verification decision.' });
    }

    const updated = await prisma.complaint.update({
      where: { id: complaintId },
      data: { status, officerNotes },
    });
    res.json({ message: `Complaint marked as ${status}`, complaint: updated });
  } catch (err) {
    console.error('Verify error:', err);
    res.status(500).json({ error: 'Verification failed.' });
  }
});

app.get('/api/analytics', auth(['ADMIN', 'OFFICER']), async (req, res) => {
  try {
    const all = await prisma.complaint.findMany();
    const byMandal = {};
    const byDept = {};

    all.forEach((c) => {
      byMandal[c.mandal] = (byMandal[c.mandal] || 0) + 1;
      byDept[c.department] = (byDept[c.department] || 0) + 1;
    });

    res.json({
      total: all.length,
      pending: all.filter((c) => c.status === 'PENDING').length,
      inProgress: all.filter((c) => ['ASSIGNED', 'IN_PROGRESS', 'RESOLVED_PENDING_VERIFY'].includes(c.status)).length,
      closed: all.filter((c) => c.status === 'VERIFIED_CLOSED').length,
      mandalData: Object.entries(byMandal).map(([name, count]) => ({ name, count })),
      deptData: Object.entries(byDept).map(([name, value]) => ({ name, value })),
    });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Failed to load analytics.' });
  }
});

// Global fallback error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`District Voice API running on port ${PORT}`));
