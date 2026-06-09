/* ============================================================
   AI Resume Analyzer — script.js
   ============================================================ */

'use strict';

// PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

/* ---- State ---- */
let resumeText = '';
let extractedData = {};
let jobsDB = [];
let questionsDB = {};
let roadmapDB = {};
let skillChart = null;
let topJob = null;
let allMatches = [];

/* ---- DOM Refs ---- */
const fileInput      = document.getElementById('fileInput');
const uploadZone     = document.getElementById('uploadZone');
const progressWrap   = document.getElementById('progressWrap');
const progressFill   = document.getElementById('progressFill');
const progressText   = document.getElementById('progressText');
const progressPct    = document.getElementById('progressPct');
const fileBadge      = document.getElementById('fileBadge');
const fileName       = document.getElementById('fileName');
const fileSize       = document.getElementById('fileSize');
const resultsContainer = document.getElementById('results-container');
const loader         = document.getElementById('loader');
const toast          = document.getElementById('toast');
const themeToggle    = document.getElementById('themeToggle');
const downloadBtn    = document.getElementById('downloadBtn');

/* ============================================================
   THEME
   ============================================================ */
function initTheme() {
  const saved = localStorage.getItem('resumeai-theme');
  if (saved === 'light') document.body.classList.add('light-mode');
}

themeToggle.addEventListener('click', () => {
  document.body.classList.toggle('light-mode');
  const isLight = document.body.classList.contains('light-mode');
  localStorage.setItem('resumeai-theme', isLight ? 'light' : 'dark');
  if (skillChart) updateChartTheme();
});

initTheme();

/* ============================================================
   DATA LOADING
   ============================================================ */
async function loadData() {
  try {
    const [j, q, r] = await Promise.all([
      fetch('jobs.json').then(r => r.json()),
      fetch('questions.json').then(r => r.json()),
      fetch('roadmap.json').then(r => r.json()),
    ]);
    jobsDB      = j;
    questionsDB = q;
    roadmapDB   = r;
  } catch (e) {
    console.warn('JSON files not found — using bundled fallback data');
    loadFallbackData();
  }
}

function loadFallbackData() {
  // Minimal inline fallback so the app still works if JSON files are missing
  jobsDB = [
    { title: 'Full Stack Developer', skills: ['html','css','javascript','react','node.js','sql','mongodb','git','docker'], description: 'Develop both client-side and server-side of web applications.' },
    { title: 'Data Scientist',       skills: ['python','statistics','machine learning','sql','pandas','numpy','scikit-learn','tableau'], description: 'Analyze complex datasets to extract insights.' },
    { title: 'DevOps Engineer',      skills: ['docker','kubernetes','ci/cd','jenkins','aws','terraform','linux','git','python'], description: 'Bridge development and operations.' },
    { title: 'Frontend Developer',   skills: ['html','css','javascript','react','typescript','redux','webpack','sass','figma'], description: 'Create user interfaces and interactive experiences.' },
    { title: 'Backend Developer',    skills: ['node.js','python','java','rest api','sql','mongodb','redis','docker','aws'], description: 'Build server-side logic and APIs.' },
  ];
  questionsDB = {
    javascript: ['What is the difference between var, let, and const?', 'Explain closures in JavaScript.', 'What is the event loop?'],
    python:     ['Explain Python decorators.', 'What is the GIL?', 'How does garbage collection work in Python?'],
    sql:        ['What is a JOIN?', 'Explain normalization.', 'What are indexes?'],
  };
  roadmapDB = {
    'Full Stack Developer': {
      description: 'Become proficient across the entire web stack.',
      duration: '14-18 months',
      steps: [
        { phase: 'Phase 1 — Frontend', duration: '3 months', color: '#4F46E5', items: ['HTML5, CSS3, JavaScript', 'React.js', 'TypeScript'] },
        { phase: 'Phase 2 — Backend',  duration: '3 months', color: '#7C3AED', items: ['Node.js + Express', 'REST APIs', 'PostgreSQL'] },
        { phase: 'Phase 3 — DevOps',   duration: '3 months', color: '#2563EB', items: ['Docker', 'AWS', 'CI/CD'] },
      ]
    }
  };
}

/* ============================================================
   FILE UPLOAD
   ============================================================ */
uploadZone.addEventListener('click', () => fileInput.click());

uploadZone.addEventListener('dragover', e => {
  e.preventDefault();
  uploadZone.classList.add('dragover');
});

uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));

uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('dragover');
  const f = e.dataTransfer.files[0];
  if (f && f.type === 'application/pdf') handleFile(f);
  else alert('Please upload a PDF file.');
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) handleFile(fileInput.files[0]);
});

function formatBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}

async function handleFile(file) {
  fileName.textContent = file.name;
  fileSize.textContent = formatBytes(file.size);
  fileBadge.classList.add('show');

  progressWrap.style.display = 'block';
  setProgress(10, 'Reading PDF…');

  loader.classList.add('show');

  try {
    const text = await extractPDFText(file);
    resumeText = text;
    setProgress(100, 'Analysis complete!');
    setTimeout(() => { progressWrap.style.display = 'none'; }, 1200);
    await analyzeResume();
  } catch (err) {
    console.error(err);
    alert('Error reading PDF. Please try another file.');
  } finally {
    loader.classList.remove('show');
  }
}

function setProgress(pct, label) {
  progressFill.style.width = pct + '%';
  progressPct.textContent = pct + '%';
  progressText.textContent = label;
}

/* ============================================================
   PDF TEXT EXTRACTION
   ============================================================ */
async function extractPDFText(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    setProgress(10 + Math.round((i / pdf.numPages) * 50), `Extracting page ${i}/${pdf.numPages}…`);
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    fullText += content.items.map(item => item.str).join(' ') + '\n';
  }
  return fullText;
}

/* ============================================================
   MAIN ANALYSIS
   ============================================================ */
async function analyzeResume() {
  setProgress(65, 'Parsing resume data…');
  extractedData = parseResume(resumeText);

  setProgress(75, 'Calculating ATS score…');
  const ats = calculateATS(extractedData);

  setProgress(85, 'Matching jobs…');
  allMatches = matchJobs(extractedData.skills);

  setProgress(92, 'Generating recommendations…');

  // Render all sections
  renderOverview(extractedData);
  renderATS(ats);
  renderJobs(allMatches.slice(0, 5));
  renderChart(extractedData.skills, allMatches[0]);
  renderMissingSkills(extractedData.skills, allMatches[0]);
  renderQuestions(extractedData.skills);
  renderRoadmap(allMatches[0] ? allMatches[0].title : null);

  // Show results
  resultsContainer.classList.add('visible');
  setTimeout(() => resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
  setProgress(100, 'Done!');
}

/* ============================================================
   RESUME PARSER
   ============================================================ */
function parseResume(text) {
  const lower = text.toLowerCase();

  // Name — first non-empty capitalized line
  let name = '—';
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 8)) {
    if (/^[A-Z][a-z]+ [A-Z][a-z]+/.test(line) && line.length < 50) {
      name = line;
      break;
    }
  }

  // Email
  const emailMatch = text.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0] : '—';

  // Phone
  const phoneMatch = text.match(/(\+?\d[\d\s\-().]{8,16}\d)/);
  const phone = phoneMatch ? phoneMatch[0].trim() : '—';

  // Education
  const eduKeywords = ['bachelor', 'master', 'b.tech', 'b.e.', 'b.sc', 'm.tech', 'mba', 'phd', 'degree', 'university', 'college', 'engineering', 'computer science', 'information technology'];
  const eduLines = lines.filter(l => eduKeywords.some(k => l.toLowerCase().includes(k)));
  const education = eduLines.length > 0 ? eduLines[0].slice(0, 60) : '—';

  // Projects
  const projMatch = lower.match(/project[s]?\s*[:\-]?\s*(\d+)|(\d+)\s*project/);
  const projectCount = projMatch ? (projMatch[1] || projMatch[2]) : null;
  const hasProjectSection = lower.includes('project') || lower.includes('built') || lower.includes('developed');
  const projects = projectCount ? `${projectCount} Projects` : (hasProjectSection ? 'Projects mentioned' : '—');

  // Certifications
  const certKeywords = ['certified', 'certification', 'certificate', 'aws certified', 'google certified', 'microsoft certified', 'cisco', 'comptia', 'coursera', 'udemy'];
  const certLines = lines.filter(l => certKeywords.some(k => l.toLowerCase().includes(k)));
  const certs = certLines.length > 0 ? `${certLines.length} Certification${certLines.length > 1 ? 's' : ''}` : '—';

  // Skills detection
  const ALL_SKILLS = [
    'python','java','javascript','typescript','c++','c#','c','r','go','rust','swift','kotlin','dart','php','ruby','scala',
    'html','css','sass','tailwind','bootstrap','jquery',
    'react','vue','angular','node.js','express','django','flask','spring boot','fastapi','next.js','nuxt',
    'sql','mysql','postgresql','mongodb','redis','sqlite','oracle','firebase','dynamodb',
    'machine learning','deep learning','tensorflow','pytorch','scikit-learn','keras','nlp','computer vision','pandas','numpy','matplotlib','seaborn',
    'docker','kubernetes','jenkins','ci/cd','ansible','terraform','git','linux','bash',
    'aws','azure','gcp','heroku','netlify','vercel',
    'rest api','graphql','microservices','websocket',
    'android','ios','flutter','react native',
    'figma','sketch','adobe xd','ui design','ux design',
    'agile','scrum','jira','kanban',
    'penetration testing','ethical hacking','kali linux','metasploit','nmap','wireshark','burp suite','owasp',
    'unity','unreal engine','c#',
    'solidity','ethereum','web3.js','blockchain',
    'embedded c','rtos','arduino','raspberry pi','mqtt','iot',
    'tableau','power bi','excel','data visualization','statistics',
    'network security','firewalls','tcp/ip','vpn',
  ];

  const detectedSkills = ALL_SKILLS.filter(skill => lower.includes(skill));

  return { name, email, phone, education, projects, certs, skills: detectedSkills, rawText: text };
}

/* ============================================================
   ATS SCORE
   ============================================================ */
function calculateATS(data) {
  const lower = data.rawText.toLowerCase();
  let contact = 0, skills = 0, experience = 0, education = 0, certifications = 0;

  // Contact (max 20)
  if (data.email !== '—') contact += 8;
  if (data.phone !== '—') contact += 7;
  if (lower.includes('linkedin') || lower.includes('github') || lower.includes('portfolio')) contact += 5;

  // Skills (max 30)
  const skillScore = Math.min(data.skills.length * 2, 30);
  skills = skillScore;

  // Experience & Projects (max 25)
  if (lower.includes('experience') || lower.includes('work history')) experience += 10;
  if (lower.includes('project')) experience += 8;
  if (lower.includes('intern')) experience += 4;
  if (/\d{4}\s*[–-]\s*(\d{4}|present|current)/i.test(data.rawText)) experience += 3;
  experience = Math.min(experience, 25);

  // Education (max 15)
  if (data.education !== '—') education += 10;
  if (lower.includes('gpa') || lower.includes('cgpa')) education += 5;
  education = Math.min(education, 15);

  // Certifications (max 10)
  if (data.certs !== '—') {
    const num = parseInt(data.certs) || 1;
    certifications = Math.min(num * 3, 10);
  }

  const total = contact + skills + experience + education + certifications;

  return { total, contact, skills, experience, education, certifications };
}

/* ============================================================
   JOB MATCHING
   ============================================================ */
function matchJobs(detectedSkills) {
  const lower = detectedSkills.map(s => s.toLowerCase());

  return jobsDB.map(job => {
    const matched = job.skills.filter(s => lower.includes(s.toLowerCase()));
    const pct = Math.round((matched.length / job.skills.length) * 100);
    return { ...job, matchedSkills: matched, matchPct: pct };
  }).sort((a, b) => b.matchPct - a.matchPct);
}

/* ============================================================
   RENDER FUNCTIONS
   ============================================================ */

// ATS Score
function renderATS(ats) {
  const score = Math.min(ats.total, 100);

  // Animate number
  animateNumber(document.getElementById('atsScoreNum'), 0, score, 1500);

  // Ring
  const circumference = 2 * Math.PI * 65; // ~408
  const ring = document.getElementById('ringFill');
  const offset = circumference - (score / 100) * circumference;

  let gradeClass = '', gradeLabel = '', msg = '';
  if (score >= 80) {
    gradeClass = 'grade-excellent'; gradeLabel = '🌟 Excellent';
    msg = 'Your resume is well-optimized for ATS systems. Great job!';
    ring.style.stroke = '#10b981';
  } else if (score >= 60) {
    gradeClass = 'grade-good'; gradeLabel = '✅ Good';
    msg = 'Your resume performs well. A few improvements can push it higher.';
    ring.style.stroke = '#06b6d4';
  } else if (score >= 40) {
    gradeClass = 'grade-average'; gradeLabel = '⚠️ Average';
    msg = 'Your resume needs some improvements to pass ATS filters effectively.';
    ring.style.stroke = '#f59e0b';
  } else {
    gradeClass = 'grade-poor'; gradeLabel = '🔴 Needs Improvement';
    msg = 'Your resume has significant gaps. Focus on the breakdown areas below.';
    ring.style.stroke = '#ef4444';
  }

  const badge = document.getElementById('atsGrade');
  badge.textContent = gradeLabel;
  badge.className = 'ats-grade-badge ' + gradeClass;
  document.getElementById('atsMessage').textContent = msg;

  setTimeout(() => { ring.style.strokeDashoffset = offset; }, 200);

  // Breakdown
  setBreakdown('contact', ats.contact, 20);
  setBreakdown('skills', ats.skills, 30);
  setBreakdown('exp', ats.experience, 25);
  setBreakdown('edu', ats.education, 15);
  setBreakdown('cert', ats.certifications, 10);
}

function setBreakdown(id, val, max) {
  document.getElementById(`bd-${id}`).textContent = `${val}/${max}`;
  setTimeout(() => {
    document.getElementById(`bdf-${id}`).style.width = ((val / max) * 100) + '%';
  }, 300);
}

function animateNumber(el, start, end, duration) {
  const startTime = performance.now();
  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(start + (end - start) * eased);
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// Resume Overview
function renderOverview(data) {
  document.getElementById('ov-name').textContent   = data.name;
  document.getElementById('ov-email').textContent  = data.email;
  document.getElementById('ov-phone').textContent  = data.phone;
  document.getElementById('ov-edu').textContent    = data.education;
  document.getElementById('ov-projects').textContent = data.projects;
  document.getElementById('ov-certs').textContent  = data.certs;

  const pillsContainer = document.getElementById('ov-skills');
  pillsContainer.innerHTML = '';
  if (data.skills.length === 0) {
    pillsContainer.innerHTML = '<span style="color:var(--text-muted);font-size:0.85rem;">No skills detected. Ensure your resume contains skill keywords.</span>';
    return;
  }
  data.skills.forEach(skill => {
    const pill = document.createElement('span');
    pill.className = 'skill-pill';
    pill.textContent = skill;
    pillsContainer.appendChild(pill);
  });
}

// Job Matches
function renderJobs(matches) {
  const grid = document.getElementById('jobsGrid');
  grid.innerHTML = '';
  if (matches.length === 0) {
    grid.innerHTML = '<p style="color:var(--text-muted)">No job matches found. Try uploading a different resume.</p>';
    return;
  }
  topJob = matches[0];

  matches.forEach((job, i) => {
    const card = document.createElement('div');
    card.className = 'job-card' + (i === 0 ? ' top-match' : '');
    card.innerHTML = `
      <div class="job-rank">#${i + 1} Match</div>
      <div class="job-title">${job.title}</div>
      <div class="job-desc">${job.description}</div>
      <div class="match-bar-wrap">
        <div class="match-label">
          <span style="color:var(--text-secondary);font-size:0.8rem;">Match Score</span>
          <span class="match-pct">${job.matchPct}%</span>
        </div>
        <div class="match-bar-track">
          <div class="match-bar-fill" data-pct="${job.matchPct}"></div>
        </div>
      </div>
      <div class="job-skills-wrap">
        ${job.matchedSkills.slice(0, 5).map(s => `<span class="job-skill-tag">${s}</span>`).join('')}
        ${job.matchedSkills.length > 5 ? `<span class="job-skill-tag">+${job.matchedSkills.length - 5} more</span>` : ''}
      </div>
    `;
    grid.appendChild(card);
  });

  // Animate bars after DOM insertion
  setTimeout(() => {
    document.querySelectorAll('.match-bar-fill').forEach(bar => {
      bar.style.width = bar.dataset.pct + '%';
    });
  }, 100);
}

// Skill Chart
function renderChart(detectedSkills, topJobMatch) {
  const ctx = document.getElementById('skillChart').getContext('2d');
  if (skillChart) { skillChart.destroy(); skillChart = null; }

  // Build skill categories with scores
  const categories = {
    'Frontend': ['html','css','javascript','typescript','react','vue','angular','sass','tailwind','bootstrap'],
    'Backend':  ['node.js','python','java','express','django','flask','spring boot','rest api','php','ruby'],
    'Database': ['sql','mysql','postgresql','mongodb','redis','firebase','sqlite','oracle'],
    'DevOps':   ['docker','kubernetes','ci/cd','jenkins','ansible','terraform','git','linux','aws','azure'],
    'ML/AI':    ['machine learning','deep learning','tensorflow','pytorch','scikit-learn','nlp','keras','pandas'],
    'Security': ['penetration testing','ethical hacking','kali linux','network security','owasp','wireshark'],
    'Mobile':   ['android','ios','flutter','react native','kotlin','swift','dart'],
    'Design':   ['figma','sketch','adobe xd','ui design','ux design'],
  };

  const labels = [], data = [], bgColors = [], borderColors = [];
  const palette = [
    ['rgba(79,70,229,0.6)','#4F46E5'],
    ['rgba(124,58,237,0.6)','#7C3AED'],
    ['rgba(6,182,212,0.6)','#06b6d4'],
    ['rgba(16,185,129,0.6)','#10b981'],
    ['rgba(245,158,11,0.6)','#f59e0b'],
    ['rgba(239,68,68,0.6)','#ef4444'],
    ['rgba(236,72,153,0.6)','#ec4899'],
    ['rgba(99,102,241,0.6)','#6366f1'],
  ];

  let pi = 0;
  for (const [cat, skills] of Object.entries(categories)) {
    const matched = skills.filter(s => detectedSkills.includes(s));
    if (matched.length > 0 || skills.some(s => detectedSkills.includes(s))) {
      const score = Math.round((matched.length / skills.length) * 100);
      labels.push(cat);
      data.push(score);
      bgColors.push(palette[pi % palette.length][0]);
      borderColors.push(palette[pi % palette.length][1]);
      pi++;
    }
  }

  if (labels.length === 0) {
    labels.push('General');
    data.push(Math.min(detectedSkills.length * 5, 100));
    bgColors.push('rgba(79,70,229,0.6)');
    borderColors.push('#4F46E5');
  }

  const isDark = !document.body.classList.contains('light-mode');
  const textColor = isDark ? '#94a3b8' : '#4338ca';

  skillChart = new Chart(ctx, {
    type: 'radar',
    data: {
      labels,
      datasets: [{
        label: 'Skill Proficiency (%)',
        data,
        backgroundColor: 'rgba(79,70,229,0.15)',
        borderColor: '#4F46E5',
        borderWidth: 2,
        pointBackgroundColor: borderColors,
        pointBorderColor: '#fff',
        pointRadius: 5,
        pointHoverRadius: 8,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0, max: 100,
          ticks: { stepSize: 20, color: textColor, font: { size: 11 }, backdropColor: 'transparent' },
          grid: { color: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(79,70,229,0.1)' },
          angleLines: { color: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(79,70,229,0.1)' },
          pointLabels: { color: textColor, font: { size: 12, family: 'Syne', weight: '600' } },
        }
      },
      plugins: {
        legend: { labels: { color: textColor, font: { size: 12 } } },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.raw}% proficiency`
          }
        }
      }
    }
  });
}

function updateChartTheme() {
  if (!skillChart) return;
  const isDark = !document.body.classList.contains('light-mode');
  const tc = isDark ? '#94a3b8' : '#4338ca';
  skillChart.options.scales.r.ticks.color = tc;
  skillChart.options.scales.r.grid.color = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(79,70,229,0.1)';
  skillChart.options.scales.r.angleLines.color = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(79,70,229,0.1)';
  skillChart.options.scales.r.pointLabels.color = tc;
  skillChart.options.plugins.legend.labels.color = tc;
  skillChart.update();
}

// Missing Skills
function renderMissingSkills(detectedSkills, topJobMatch) {
  const container = document.getElementById('missingSkillsGrid');
  container.innerHTML = '';

  if (!topJobMatch) {
    container.innerHTML = '<p style="color:var(--text-muted)">No job matches available.</p>';
    return;
  }

  const lower = detectedSkills.map(s => s.toLowerCase());
  const missing = topJobMatch.skills.filter(s => !lower.includes(s.toLowerCase()));

  if (missing.length === 0) {
    container.innerHTML = `<div class="no-missing">🎉 You have all the required skills for ${topJobMatch.title}!</div>`;
    return;
  }

  missing.forEach(skill => {
    const item = document.createElement('div');
    item.className = 'missing-skill-item';
    item.innerHTML = `<div class="missing-skill-dot"></div><div class="missing-skill-name">${skill}</div>`;
    container.appendChild(item);
  });
}

// Interview Questions
function renderQuestions(detectedSkills) {
  const tabsEl = document.getElementById('questionsTabs');
  const listEl = document.getElementById('questionsList');
  tabsEl.innerHTML = '';

  // Map skills to question categories
  const categoryMap = {
    python: ['python', 'django', 'flask', 'pandas'],
    java: ['java', 'spring boot', 'hibernate'],
    sql: ['sql', 'mysql', 'postgresql', 'database'],
    javascript: ['javascript', 'node.js', 'typescript'],
    react: ['react', 'vue', 'angular'],
    aws: ['aws', 'azure', 'gcp', 'cloud'],
    docker: ['docker', 'kubernetes', 'devops', 'ci/cd'],
    machine_learning: ['machine learning', 'deep learning', 'tensorflow', 'pytorch', 'scikit-learn'],
    cyber_security: ['penetration testing', 'ethical hacking', 'network security', 'kali linux', 'owasp'],
    cloud_computing: ['cloud', 'microservices', 'serverless', 'terraform', 'ansible'],
  };

  const lowerSkills = detectedSkills.map(s => s.toLowerCase());
  let relevantCategories = [];

  for (const [cat, keywords] of Object.entries(categoryMap)) {
    if (questionsDB[cat] && keywords.some(k => lowerSkills.some(s => s.includes(k)))) {
      relevantCategories.push(cat);
    }
  }

  // Always include at least 3 categories
  if (relevantCategories.length < 3) {
    const fallback = Object.keys(questionsDB).filter(c => !relevantCategories.includes(c));
    relevantCategories = [...relevantCategories, ...fallback].slice(0, 5);
  }

  let activeTab = relevantCategories[0];

  function renderTab(cat) {
    activeTab = cat;
    tabsEl.querySelectorAll('.q-tab').forEach(t => t.classList.toggle('active', t.dataset.cat === cat));
    const questions = questionsDB[cat] || [];
    listEl.innerHTML = '';
    questions.forEach((q, i) => {
      const item = document.createElement('div');
      item.className = 'q-item';
      item.innerHTML = `<div class="q-num">Q${i + 1}</div><div class="q-text">${q}</div>`;
      listEl.appendChild(item);
    });
  }

  relevantCategories.forEach(cat => {
    const tab = document.createElement('button');
    tab.className = 'q-tab' + (cat === activeTab ? ' active' : '');
    tab.dataset.cat = cat;
    tab.textContent = cat.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    tab.addEventListener('click', () => renderTab(cat));
    tabsEl.appendChild(tab);
  });

  renderTab(activeTab);
}

// Career Roadmap
function renderRoadmap(jobTitle) {
  const container = document.getElementById('roadmapContainer');
  container.innerHTML = '';

  // Find closest roadmap
  let roadmap = roadmapDB[jobTitle];
  if (!roadmap) {
    // Find closest by key
    const keys = Object.keys(roadmapDB);
    const match = keys.find(k => jobTitle && jobTitle.toLowerCase().includes(k.toLowerCase().split(' ')[0]));
    roadmap = roadmapDB[match || keys[0]];
    jobTitle = match || keys[0];
  }

  if (!roadmap) {
    container.innerHTML = '<p style="color:var(--text-muted)">No roadmap available.</p>';
    return;
  }

  const meta = document.createElement('div');
  meta.className = 'roadmap-meta';
  meta.innerHTML = `
    <div>
      <div class="roadmap-title">🗺️ ${jobTitle} Roadmap</div>
      <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:0.2rem;">${roadmap.description}</div>
    </div>
    <div class="roadmap-duration">⏱ ${roadmap.duration}</div>
  `;
  container.appendChild(meta);

  const timeline = document.createElement('div');
  timeline.className = 'roadmap-timeline';

  roadmap.steps.forEach(step => {
    const s = document.createElement('div');
    s.className = 'roadmap-step';
    s.style.setProperty('--step-color', step.color);
    s.innerHTML = `
      <div class="step-header">
        <div class="step-phase">${step.phase}</div>
        <div class="step-duration">${step.duration}</div>
      </div>
      <div class="step-items">
        ${step.items.map(item => `<div class="step-item">${item}</div>`).join('')}
      </div>
    `;
    timeline.appendChild(s);
  });

  container.appendChild(timeline);
}

/* ============================================================
   DOWNLOAD REPORT
   ============================================================ */
downloadBtn.addEventListener('click', generateReport);

function generateReport() {
  if (!resumeText) { alert('Please upload a resume first.'); return; }

  const score = document.getElementById('atsScoreNum').textContent;
  const grade = document.getElementById('atsGrade').textContent;
  const skillsList = extractedData.skills.join(', ') || 'None detected';
  const jobMatchesHTML = allMatches.slice(0, 5).map((j, i) =>
    `<tr><td>#${i+1}</td><td><strong>${j.title}</strong></td><td>${j.matchPct}%</td><td>${j.matchedSkills.slice(0,4).join(', ')}</td></tr>`
  ).join('');

  const missing = topJob ? topJob.skills.filter(s => !extractedData.skills.includes(s)) : [];

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Resume Analysis Report — ResumeAI</title>
<style>
  body { font-family: 'Segoe UI', sans-serif; max-width: 860px; margin: 40px auto; color: #1e293b; background: #f8fafc; padding: 0 20px; }
  h1 { color: #4F46E5; font-size: 2rem; border-bottom: 3px solid #4F46E5; padding-bottom: 0.5rem; }
  h2 { color: #4F46E5; font-size: 1.2rem; margin-top: 2rem; }
  .meta { color: #64748b; font-size: 0.85rem; margin-bottom: 2rem; }
  .score-block { background: linear-gradient(135deg,#4F46E5,#7C3AED); color: white; border-radius: 12px; padding: 1.5rem; display: inline-block; text-align: center; margin: 1rem 0; }
  .score-block .num { font-size: 4rem; font-weight: 900; line-height: 1; }
  .score-block .lbl { font-size: 0.85rem; opacity: 0.85; }
  .badge { display: inline-block; padding: 0.3rem 1rem; border-radius: 50px; font-weight: 700; background: #e0e7ff; color: #4F46E5; font-size: 0.9rem; margin-left: 1rem; vertical-align: middle; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
  th { background: #4F46E5; color: white; padding: 0.7rem; text-align: left; }
  td { padding: 0.65rem; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) { background: #f1f5f9; }
  .skill-pill { display: inline-block; padding: 0.25rem 0.75rem; border-radius: 50px; background: #e0e7ff; color: #4F46E5; font-size: 0.78rem; margin: 0.2rem; font-weight: 500; }
  .missing-pill { display: inline-block; padding: 0.25rem 0.75rem; border-radius: 50px; background: #fee2e2; color: #ef4444; font-size: 0.78rem; margin: 0.2rem; font-weight: 500; }
  .section { background: white; border-radius: 12px; padding: 1.5rem; margin: 1.5rem 0; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
  .roadmap-step { border-left: 3px solid #4F46E5; padding: 0.5rem 1rem; margin: 0.7rem 0; background: #f8fafc; border-radius: 0 8px 8px 0; }
  footer { text-align: center; margin-top: 3rem; color: #94a3b8; font-size: 0.8rem; border-top: 1px solid #e2e8f0; padding-top: 1rem; }
</style>
</head>
<body>
<h1>🤖 Resume Analysis Report</h1>
<div class="meta">Generated by ResumeAI · ${new Date().toLocaleDateString('en-US', {year:'numeric',month:'long',day:'numeric'})}</div>

<div class="section">
  <h2>👤 Resume Overview</h2>
  <p><strong>Name:</strong> ${extractedData.name}</p>
  <p><strong>Email:</strong> ${extractedData.email}</p>
  <p><strong>Phone:</strong> ${extractedData.phone}</p>
  <p><strong>Education:</strong> ${extractedData.education}</p>
  <p><strong>Projects:</strong> ${extractedData.projects}</p>
  <p><strong>Certifications:</strong> ${extractedData.certs}</p>
</div>

<div class="section">
  <h2>🎯 ATS Score</h2>
  <div class="score-block">
    <div class="num">${score}</div>
    <div class="lbl">ATS Score / 100</div>
  </div>
  <span class="badge">${grade}</span>
  <p style="margin-top:1rem;color:#475569;">${document.getElementById('atsMessage').textContent}</p>
</div>

<div class="section">
  <h2>⚡ Detected Skills (${extractedData.skills.length})</h2>
  ${extractedData.skills.map(s => `<span class="skill-pill">${s}</span>`).join('') || '<em>None detected</em>'}
</div>

<div class="section">
  <h2>💼 Top Job Matches</h2>
  <table>
    <tr><th>Rank</th><th>Role</th><th>Match %</th><th>Key Matched Skills</th></tr>
    ${jobMatchesHTML}
  </table>
</div>

${missing.length > 0 ? `
<div class="section">
  <h2>🔍 Missing Skills for "${topJob.title}"</h2>
  ${missing.map(s => `<span class="missing-pill">${s}</span>`).join('')}
</div>` : ''}

<div class="section">
  <h2>🗺️ Career Roadmap</h2>
  ${topJob && roadmapDB[topJob.title] ? roadmapDB[topJob.title].steps.map(step =>
    `<div class="roadmap-step"><strong>${step.phase}</strong> (${step.duration})<br>${step.items.join(' · ')}</div>`
  ).join('') : '<em>No roadmap available for this role.</em>'}
</div>

<footer>Generated by ResumeAI · All processing done locally · Your data stays private</footer>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ResumeAI_Report_${Date.now()}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast('✅ Report downloaded successfully!');
}

/* ============================================================
   TOAST
   ============================================================ */
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3000);
}

/* ============================================================
   INIT
   ============================================================ */
loadData();