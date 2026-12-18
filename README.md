# DISTRICT VOICE

**Citizen Grievance & Resolution Management System — Nirmal District, Telangana**

DISTRICT VOICE is a full-stack web application designed to streamline how local civic issues are reported, tracked, and resolved across Nirmal District. It connects **Citizens**, **Department Officers**, **Field Workers**, and **District Administrators** on a single platform with role-based dashboards, photo proof verification, analytics, and an integrated AI assistant (**Nirmal Mitra AI**).

Built as an academic mini-project with a clean, understandable architecture suited for real-world cloud deployment.

---

## Core Features

### 1. Role-Based Access & Authentication
- **JWT + bcryptjs** authentication with full client-side and server-side input validation.
- **4 Fixed District Administrators:** Public registration is strictly locked to `CITIZEN`, `OFFICER`, and `WORKER`. Admin accounts are pre-seeded and cannot be created via the signup form or API.
- **Manual Data Entry:** The database starts clean (no dummy complaints or fake users). All records are entered live by each role.

### 2. End-to-End Grievance Workflow
1. **Citizen** registers, submits a complaint with location/mandal and an optional before-photo, and receives a unique tracking ID (e.g., `DV-482910`).
2. **Department Officer** reviews incoming complaints for their department and assigns them to a registered **Field Worker**.
3. **Field Worker** marks the task as `IN_PROGRESS` and uploads a completion proof photo (`afterImage`) to mark it `RESOLVED_PENDING_VERIFY`.
4. **Officer / Admin** verifies the before/after evidence and either marks the grievance `VERIFIED_CLOSED` or `REJECTED`.

### 3. AI Integration
- **AI Recommendation Engine:** Analyzes the complaint title and description to suggest the category, department, and priority level, while checking PostgreSQL for potential duplicate active complaints in the same mandal.
- **Nirmal Mitra AI (Chatbot):** Powered by the **Google Gemini API (Free Tier)** using live PostgreSQL context. Answers role-aware questions about tracking IDs, complaint counts, filing tips, and district helplines in English, Telugu, or Tenglish.

### 4. District Analytics
- Live KPI cards (Total, Pending, In Progress, Verified Closed).
- Interactive **Recharts** bar and pie charts showing complaint volume by mandal and department.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, Axios, Lucide React |
| **Backend** | Node.js, Express.js, JWT, bcryptjs, Multer |
| **Database** | PostgreSQL, Prisma ORM |
| **AI** | Google Gemini API (Free Tier) + Keyword-based Triage Engine |
| **Deployment** | GitHub, Neon (PostgreSQL), Render (Backend), Vercel (Frontend) |

---

## Project Structure

```text
district-voice/
├── .gitignore
├── README.md
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.js          # Seeds only the 4 fixed Admin accounts
│   ├── .env.example
│   ├── package.json
│   └── server.js
└── frontend/
    ├── src/
    │   ├── api.js           # Dynamic VITE_API_URL Axios config
    │   ├── App.jsx          # Auth + all 4 role dashboards + AI chat
    │   ├── main.jsx
    │   └── index.css
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    └── vite.config.js
