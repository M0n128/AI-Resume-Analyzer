# 🤖 AI Resume Analyzer & Career Recommendation System

A complete, production-ready AI-powered resume analysis dashboard built with vanilla HTML, CSS, and JavaScript — no backend required. Runs entirely in your browser.

---

## ✨ Features

| Feature | Description |
|---|---|
| 📄 PDF Upload | Drag & drop or browse — multi-page PDF support via PDF.js |
| 🎯 ATS Score | Score out of 100 with animated ring + breakdown by category |
| 👤 Resume Overview | Auto-extracts name, email, phone, education, projects, certifications |
| 💼 Job Matching | Matches against 30+ job roles, shows Top 5 with match % bars |
| 📈 Skill Chart | Interactive radar chart via Chart.js showing skill category proficiency |
| 🔍 Missing Skills | Compares your skills against best job match, highlights gaps |
| 🎤 Interview Questions | 100+ questions across 10 topics, tabbed by skill area |
| 🗺️ Career Roadmap | Step-by-step career progression for 6 major roles |
| 🌙 Dark / Light Mode | Toggle with localStorage persistence |
| 📥 Download Report | Generates a complete HTML report you can save or print |

---

## 🚀 Quick Start

### Option 1 — VS Code Live Server (Recommended)

1. **Clone or download** this folder
2. **Open** the `AI-Resume-Analyzer` folder in VS Code
3. **Install** the [Live Server extension](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) if you don't have it
4. **Right-click** `index.html` → **"Open with Live Server"**
5. Browser opens at `http://127.0.0.1:5500` — done!

### Option 2 — Any Local HTTP Server

```bash
# Python 3
cd AI-Resume-Analyzer
python -m http.server 5500
# Then open http://localhost:5500
```

```bash
# Node.js (npx)
cd AI-Resume-Analyzer
npx serve .
```

> ⚠️ **Do NOT open `index.html` directly as a `file://` URL** — the JSON files require a local HTTP server to load correctly.

---

## 📁 File Structure

```
AI-Resume-Analyzer/
├── index.html        ← Main app (single-page)
├── style.css         ← Glassmorphism dark/light theme
├── script.js         ← All analysis logic (PDF.js, Chart.js, matching)
├── jobs.json         ← 30+ job roles with required skills
├── questions.json    ← 100+ interview questions across 10 topics
├── roadmap.json      ← Career roadmaps for 6 major roles
└── README.md         ← This file
```

---

## 🛠️ How It Works

1. **PDF.js** reads your PDF file in the browser and extracts all text
2. **Regex & keyword matching** parses name, email, phone, education, skills
3. **ATS scoring** evaluates contact info (20pts), skills (30pts), experience (25pts), education (15pts), certifications (10pts)
4. **Job matching** compares detected skills against all 30+ job skill arrays and ranks by percentage
5. **Chart.js** renders a radar chart grouping skills into 8 categories
6. **Missing skills** are derived by diffing your skills against the top-matched job's requirements
7. **Interview questions** are selected based on your detected skill categories
8. **Report** is generated as a self-contained HTML file and downloaded

---

## 🔒 Privacy

All processing happens **100% locally in your browser**. Your resume is never uploaded to any server.

---

## 📦 External CDN Libraries

- [PDF.js 3.11](https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js)
- [Chart.js 4.4](https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js)
- [Google Fonts — Syne + DM Sans](https://fonts.google.com)

These load from CDN — you need an internet connection on first load for fonts and libraries.

---

## 💡 Tips for Best Results

- Use a **text-based PDF** (not a scanned image)
- Include your **email and phone number** clearly
- List your **skills explicitly** (e.g., "Python, React, Docker")
- Add **section headers** like "Experience", "Education", "Projects"
- Include **certification names** for a higher ATS score

---

## 🎨 Customization

- **Add jobs**: Edit `jobs.json` and add a new object with `title`, `skills[]`, `description`
- **Add questions**: Edit `questions.json` and add to any category array
- **Add roadmaps**: Edit `roadmap.json` following the existing structure
- **Change colors**: Edit CSS variables in `:root` in `style.css`

---

Built with ❤️ — 100% frontend, zero backend, fully private.