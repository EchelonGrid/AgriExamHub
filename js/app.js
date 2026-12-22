/* =====================================================================
   Agri Exam Hub — Modular Exam Engine (Vanilla ES Modules)
   ===================================================================== */

import { SCORE_ENDPOINT } from './config.js';

const STORAGE_PREFIX = 'agri_exam_hub_v1_';
const THEME_KEY = 'agri_exam_hub_theme';

const state = {
  manifest: null,
  dataset: null,
  setId: null,
  phase: 'start', // 'start' | 'exam' | 'submitted'
  answers: {},    // { [questionId]: 'a' | 'b' | 'c' | 'd' }
  remainingSec: 3600,
  elapsedSec: 0,
  startedAt: null,
  submittedAt: null,
  timedOut: false,
  resultSent: false,
  explanationsVisible: false,
  activeSubject: 'all',
  activeStatus: 'all',
  timerHandle: null,
  svgCache: {},
};

/* ---------- DOM Helpers ---------- */
const $ = (id) => document.getElementById(id);

const els = {
  startView: $('start-view'),
  examView: $('exam-view'),
  setPickerWrap: $('set-picker-wrap'),
  setSelect: $('set-select'),
  startEyebrow: $('start-eyebrow'),
  startTitle: $('start-title'),
  startSubtitle: $('start-subtitle'),
  startSubjects: $('start-subjects'),
  startBtn: $('start-btn'),
  resumeBtn: $('resume-btn'),
  lastResultBtn: $('last-result-btn'),

  stickyContainer: $('sticky-header-container'),
  homeBtn: $('home-btn'),
  headerTitle: $('header-title'),
  headerProgress: $('header-progress'),
  timerPill: $('timer-pill'),
  timerDisplay: $('timer-display'),
  progressFill: $('progress-fill'),
  paletteBtn: $('palette-btn'),
  submitBtn: $('submit-btn'),
  resetBtnHeader: $('reset-btn-header'),

  scorecardPanel: $('scorecard-panel'),
  scorecardSub: $('scorecard-sub'),
  scoreTotal: $('score-total'),
  statCorrect: $('stat-correct'),
  statPositive: $('stat-positive'),
  statWrong: $('stat-wrong'),
  statNegative: $('stat-negative'),
  statSkipped: $('stat-skipped'),
  statAccuracy: $('stat-accuracy'),
  statTime: $('stat-time'),
  subjectBreakdown: $('subject-breakdown'),
  viewExplanationsBtn: $('view-explanations-btn'),
  clearResetBtn: $('clear-reset-btn'),

  subjectTabs: $('subject-tabs'),
  reviewFilters: $('review-filters'),
  questionsContainer: $('questions-container'),
  bottomActionBar: $('bottom-action-bar'),
  bottomSummary: $('bottom-summary'),
  clearInlineBtn: $('clear-inline-btn'),
  submitBottomBtn: $('submit-bottom-btn'),

  backToTop: $('back-to-top'),

  submitDialog: $('submit-dialog'),
  submitDialogStats: $('submit-dialog-stats'),
  resetDialog: $('reset-dialog'),
  paletteDialog: $('palette-dialog'),
  paletteLegend: $('palette-legend'),
  paletteGrid: $('palette-grid'),
};

/* ---------- Theme ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  applyTheme(saved || (prefersDark ? 'dark' : 'light'));

  const toggle = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  };
  $('theme-toggle-start').addEventListener('click', toggle);
  $('theme-toggle-exam').addEventListener('click', toggle);
}

/* ---------- Storage ---------- */
function storageKey(setId) {
  return `${STORAGE_PREFIX}${setId}`;
}

function saveState() {
  if (!state.setId || state.phase === 'start') return;
  const payload = {
    phase: state.phase,
    answers: state.answers,
    remainingSec: state.remainingSec,
    elapsedSec: state.elapsedSec,
    startedAt: state.startedAt,
    submittedAt: state.submittedAt,
    timedOut: state.timedOut,
    resultSent: state.resultSent,
    explanationsVisible: state.explanationsVisible,
  };
  try {
    localStorage.setItem(storageKey(state.setId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function loadSaved(setId) {
  try {
    const raw = localStorage.getItem(storageKey(setId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearSaved(setId) {
  try {
    localStorage.removeItem(storageKey(setId));
  } catch {
    // Ignore
  }
}

/* ---------- Math (KaTeX) ---------- */
function renderMath(root) {
  if (typeof window.renderMathInElement === 'function') {
    window.renderMathInElement(root, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
      ],
      throwOnError: false,
      strict: 'ignore',
    });
  } else {
    // Retry shortly if deferred KaTeX script is still loading
    setTimeout(() => {
      if (typeof window.renderMathInElement === 'function') {
        renderMath(root);
      }
    }, 180);
  }
}

/* ---------- Inline SVG Loader (theme-aware graphs) ---------- */
async function loadSvgAsset(path) {
  if (state.svgCache[path]) return state.svgCache[path];
  try {
    const res = await fetch(path);
    if (!res.ok) return '';
    const markup = await res.text();
    state.svgCache[path] = markup;
    return markup;
  } catch {
    return '';
  }
}

/* ---------- Formatting ---------- */
function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ---------- Grading ---------- */
function gradeQuestion(q, choice) {
  if (!choice) return 'skipped';
  return q.answer.includes(choice) ? 'correct' : 'wrong';
}

function computeScore() {
  const neg = state.dataset.negativeMark;
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  const bySubject = {};

  for (const s of state.dataset.subjects) {
    bySubject[s.id] = { id: s.id, name: s.name, bn: s.bn, total: 0, correct: 0, wrong: 0, skipped: 0, score: 0 };
  }

  for (const q of state.dataset.questions) {
    const bucket = bySubject[q.subject];
    bucket.total += 1;
    const status = gradeQuestion(q, state.answers[q.id]);
    if (status === 'correct') {
      correct += 1;
      bucket.correct += 1;
      bucket.score += 1;
    } else if (status === 'wrong') {
      wrong += 1;
      bucket.wrong += 1;
      bucket.score -= neg;
    } else {
      skipped += 1;
      bucket.skipped += 1;
    }
  }

  const positiveMarks = correct;
  const negativeMarks = wrong * neg;
  const totalScore = positiveMarks - negativeMarks;
  const attempted = correct + wrong;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

  return {
    totalQuestions: state.dataset.questions.length,
    correct,
    wrong,
    skipped,
    positiveMarks,
    negativeMarks,
    totalScore,
    accuracy,
    bySubject: state.dataset.subjects.map((s) => bySubject[s.id]),
  };
}

/* ---------- Timer ---------- */
function stopTimer() {
  if (state.timerHandle) {
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }
}

function updateTimerUI() {
  els.timerDisplay.textContent = formatTime(state.remainingSec);
  els.timerPill.classList.remove('is-warning', 'is-danger', 'is-done');
  if (state.phase === 'submitted') {
    els.timerPill.classList.add('is-done');
    els.timerDisplay.textContent = 'Done';
    return;
  }
  if (state.remainingSec <= 120) {
    els.timerPill.classList.add('is-danger');
  } else if (state.remainingSec <= 600) {
    els.timerPill.classList.add('is-warning');
  }
}

function startTimer() {
  stopTimer();
  updateTimerUI();
  state.timerHandle = setInterval(() => {
    if (state.phase !== 'exam') {
      stopTimer();
      return;
    }
    state.remainingSec = Math.max(0, state.remainingSec - 1);
    state.elapsedSec += 1;
    updateTimerUI();

    if (state.remainingSec % 5 === 0) {
      saveState();
    }
    if (state.remainingSec <= 0) {
      stopTimer();
      finalizeSubmission(true);
    }
  }, 1000);
}

/* ---------- Progress ---------- */
function updateProgressUI() {
  const total = state.dataset.questions.length;
  const answered = Object.keys(state.answers).length;
  const pct = total > 0 ? (answered / total) * 100 : 0;
  els.headerProgress.textContent =
    state.phase === 'submitted'
      ? `Submitted · ${answered} / ${total} answered`
      : `${answered} / ${total} answered`;
  els.progressFill.style.width = `${pct}%`;
  els.bottomSummary.textContent = `You have answered ${answered} of ${total} questions (${total - answered} skipped).`;
}

/* ---------- Start View ---------- */
function renderStartView() {
  stopTimer();
  state.phase = 'start';
  els.examView.hidden = true;
  els.startView.hidden = false;

  const meta = state.manifest.sets.find((s) => s.id === state.setId);
  const dayLabel = String(meta?.day ?? 1).padStart(2, '0');
  els.startEyebrow.textContent = `Day ${dayLabel} · Mock Examination`;
  els.startTitle.textContent = state.dataset.title;
  const subtitle = (state.dataset.subtitle || '').trim();
  els.startSubtitle.textContent = subtitle;
  els.startSubtitle.hidden = !subtitle;

  els.startSubjects.innerHTML = state.dataset.subjects
    .map((s) => {
      const count = s.range[1] - s.range[0] + 1;
      return `<span class="subject-pill">${escapeHtml(s.name)} (${count})</span>`;
    })
    .join('');

  const saved = loadSaved(state.setId);
  const hasOngoing = Boolean(saved && saved.phase === 'exam');
  const hasSubmitted = Boolean(saved && saved.phase === 'submitted');

  els.startBtn.hidden = hasOngoing;
  els.resumeBtn.hidden = !hasOngoing;
  els.resumeBtn.textContent = 'Resume Ongoing Exam';
  els.resumeBtn.classList.toggle('btn-primary', hasOngoing);
  els.resumeBtn.classList.toggle('btn-secondary', !hasOngoing);

  els.lastResultBtn.hidden = !hasSubmitted;
  els.startBtn.querySelector('span').textContent = 'Start Exam';
  els.startBtn.classList.add('btn-primary');
  els.startBtn.classList.remove('btn-secondary');
}

/* ---------- Subject Tabs ---------- */
function renderSubjectTabs() {
  const allBtn = `<button type="button" role="tab" class="tab-btn ${state.activeSubject === 'all' ? 'active' : ''}" data-subject="all" aria-selected="${state.activeSubject === 'all'}">All (${state.dataset.questions.length})</button>`;
  const subjectBtns = state.dataset.subjects
    .map((s) => {
      const count = s.range[1] - s.range[0] + 1;
      const active = state.activeSubject === s.id;
      return `<button type="button" role="tab" class="tab-btn ${active ? 'active' : ''}" data-subject="${s.id}" aria-selected="${active}">${escapeHtml(s.name)} (${count})</button>`;
    })
    .join('');
  els.subjectTabs.innerHTML = allBtn + subjectBtns;

  els.subjectTabs.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeSubject = btn.dataset.subject;
      renderSubjectTabs();
      renderQuestions();
    });
  });
}

/* ---------- Scorecard ---------- */
function renderScorecard() {
  const res = computeScore();
  els.scorecardPanel.hidden = false;
  els.scorecardSub.textContent = state.timedOut
    ? 'Time ran out and your exam was submitted automatically.'
    : `Submitted in ${formatTime(state.elapsedSec)} out of ${state.dataset.durationMinutes}:00.`;

  els.scoreTotal.textContent = res.totalScore.toFixed(2);
  els.statCorrect.textContent = String(res.correct);
  els.statPositive.textContent = `+${res.positiveMarks.toFixed(2)} marks`;
  els.statWrong.textContent = String(res.wrong);
  els.statNegative.textContent = `−${res.negativeMarks.toFixed(2)} penalty`;
  els.statSkipped.textContent = String(res.skipped);
  els.statAccuracy.textContent = `${res.accuracy}%`;
  els.statTime.textContent = `Time: ${formatTime(state.elapsedSec)}`;

  els.subjectBreakdown.innerHTML = res.bySubject
    .map((b) => {
      const pct = Math.max(0, Math.min(100, Math.round((b.score / b.total) * 100)));
      return `
        <div class="breakdown-row">
          <span class="breakdown-name">${escapeHtml(b.name)}</span>
          <div class="breakdown-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(b.name)} score percentage">
            <div class="breakdown-bar-fill" style="width:${pct}%"></div>
          </div>
          <span class="breakdown-score">${b.score.toFixed(2)} / ${b.total}</span>
        </div>`;
    })
    .join('');

  els.viewExplanationsBtn.textContent = state.explanationsVisible
    ? 'Hide Explanations'
    : 'View Explanations';
}

/* ---------- Questions Renderer ---------- */
async function renderQuestions() {
  const isSubmitted = state.phase === 'submitted';
  const showExplanations = isSubmitted && state.explanationsVisible;

  const filtered = state.dataset.questions.filter((q) => {
    if (state.activeSubject !== 'all' && q.subject !== state.activeSubject) return false;
    if (isSubmitted && state.activeStatus !== 'all') {
      return gradeQuestion(q, state.answers[q.id]) === state.activeStatus;
    }
    return true;
  });

  if (filtered.length === 0) {
    els.questionsContainer.innerHTML = `<div class="empty-state">No questions match this filter.</div>`;
    return;
  }

  // Preload any SVG assets referenced by filtered questions (and unlocked explanations)
  const svgPaths = [
    ...new Set([
      ...filtered.map((q) => q.image).filter(Boolean),
      ...(showExplanations ? filtered.map((q) => q.explanationImage).filter(Boolean) : []),
    ]),
  ];
  await Promise.all(svgPaths.map((p) => loadSvgAsset(p)));

  const subjectMap = Object.fromEntries(state.dataset.subjects.map((s) => [s.id, s]));
  let lastSubject = null;
  const html = [];

  for (const q of filtered) {
    if (q.subject !== lastSubject) {
      lastSubject = q.subject;
      const s = subjectMap[q.subject];
      const count = filtered.filter((item) => item.subject === q.subject).length;
      html.push(`
        <div class="subject-section-heading">
          <h2 class="subject-section-title">${escapeHtml(s.name)} <span style="font-weight:500;color:var(--muted);font-size:0.92rem;">· ${escapeHtml(s.bn)}</span></h2>
          <span class="subject-section-count">${count} questions</span>
        </div>
      `);
    }

    const userChoice = state.answers[q.id];
    const status = isSubmitted ? gradeQuestion(q, userChoice) : null;
    const cardClasses = ['question-card'];
    if (!isSubmitted && userChoice) cardClasses.push('is-answered');
    if (isSubmitted) cardClasses.push(`status-${status}`);

    const badge = isSubmitted
      ? `<span class="q-status-badge badge-${status}">${status === 'correct' ? 'Correct' : status === 'wrong' ? 'Wrong' : 'Skipped'}</span>`
      : '';

    const figure = q.image && state.svgCache[q.image]
      ? `<figure class="q-figure">${state.svgCache[q.image]}</figure>`
      : '';

    const optionsHtml = ['a', 'b', 'c', 'd']
      .map((key) => {
        const cls = ['option-label'];
        const isSelected = userChoice === key;
        if (isSubmitted) {
          cls.push('is-locked');
          if (q.answer.includes(key)) cls.push('is-correct-answer');
          else if (isSelected && !q.answer.includes(key)) cls.push('is-wrong-choice');
        } else if (isSelected) {
          cls.push('is-selected');
        }

        return `
          <label class="${cls.join(' ')}" data-qid="${q.id}" data-key="${key}">
            <input type="radio" name="q-${q.id}" value="${key}" ${isSelected ? 'checked' : ''} ${isSubmitted ? 'disabled' : ''} />
            <span class="option-key">${key}</span>
            <span class="option-text">${escapeHtml(q.options[key])}</span>
          </label>`;
      })
      .join('');

    const explanationFigure =
      showExplanations && q.explanationImage && state.svgCache[q.explanationImage]
        ? `<figure class="explanation-figure">${state.svgCache[q.explanationImage]}</figure>`
        : '';

    const explanationHtml = showExplanations
      ? `
        <div class="explanation-box">
          <span class="explanation-label">Explanation · Answer: ${q.answer.map((a) => `(${a})`).join(', ')}</span>
          <div>${escapeHtml(q.explanation)}</div>
          ${explanationFigure}
        </div>`
      : '';

    html.push(`
      <article id="q-${q.id}" class="${cardClasses.join(' ')}" data-qid="${q.id}">
        <div class="q-head">
          <div class="q-stem">
            <span class="q-num">${String(q.id).padStart(2, '0')}</span>
            <span>${escapeHtml(q.text)}</span>
          </div>
          ${badge}
        </div>
        ${figure}
        <div class="options-grid" role="radiogroup" aria-label="Question ${q.id} options">
          ${optionsHtml}
        </div>
        ${explanationHtml}
      </article>
    `);
  }

  els.questionsContainer.innerHTML = html.join('');
  renderMath(els.questionsContainer);

  if (!isSubmitted) {
    // Allow selecting AND clicking an already-selected choice to unselect (skip to avoid -0.25)
    els.questionsContainer.querySelectorAll('.option-label').forEach((label) => {
      label.addEventListener('click', (e) => {
        e.preventDefault();
        const qid = Number(label.dataset.qid);
        const key = label.dataset.key;
        if (state.answers[qid] === key) {
          delete state.answers[qid];
        } else {
          state.answers[qid] = key;
        }
        syncQuestionCardSelection(qid);
        updateProgressUI();
        saveState();
      });
    });
  }
}

function syncQuestionCardSelection(qid) {
  const card = document.getElementById(`q-${qid}`);
  if (!card) return;
  const choice = state.answers[qid];
  card.classList.toggle('is-answered', Boolean(choice));
  card.querySelectorAll('.option-label').forEach((label) => {
    const isSel = label.dataset.key === choice;
    label.classList.toggle('is-selected', isSel);
    const input = label.querySelector('input');
    if (input) input.checked = isSel;
  });
}

/* ---------- Transitions ---------- */
function enterExamView() {
  els.startView.hidden = true;
  els.examView.hidden = false;
  els.headerTitle.textContent = state.dataset.title;

  const isSubmitted = state.phase === 'submitted';
  els.submitBtn.hidden = isSubmitted;
  els.resetBtnHeader.hidden = !isSubmitted;
  els.bottomActionBar.hidden = isSubmitted;
  els.reviewFilters.hidden = !isSubmitted;
  els.scorecardPanel.hidden = !isSubmitted;

  if (isSubmitted) {
    renderScorecard();
  }

  renderSubjectTabs();
  updateProgressUI();
  updateTimerUI();
  renderQuestions();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function startFreshExam() {
  state.phase = 'exam';
  state.answers = {};
  state.remainingSec = state.dataset.durationMinutes * 60;
  state.elapsedSec = 0;
  state.startedAt = Date.now();
  state.submittedAt = null;
  state.timedOut = false;
  state.resultSent = false;
  state.explanationsVisible = false;
  state.activeSubject = 'all';
  state.activeStatus = 'all';
  syncStatusChips();
  saveState();
  enterExamView();
  startTimer();
}

function resumeSavedExam() {
  const saved = loadSaved(state.setId);
  if (!saved) {
    startFreshExam();
    return;
  }
  state.phase = saved.phase;
  state.answers = saved.answers || {};
  state.remainingSec = saved.remainingSec ?? state.dataset.durationMinutes * 60;
  state.elapsedSec = saved.elapsedSec ?? 0;
  state.startedAt = saved.startedAt;
  state.submittedAt = saved.submittedAt;
  state.timedOut = Boolean(saved.timedOut);
  state.resultSent = Boolean(saved.resultSent);
  state.explanationsVisible = Boolean(saved.explanationsVisible);
  state.activeSubject = 'all';
  state.activeStatus = 'all';
  syncStatusChips();
  enterExamView();
  if (state.phase === 'exam') startTimer();
}

function submitScoreToSheet(res) {
  if (!SCORE_ENDPOINT || state.resultSent) return;
  const subjects = {};
  for (const b of res.bySubject) {
    subjects[b.id] = `${b.score.toFixed(2)} / ${b.total}`;
  }
  const payload = {
    examTitle: state.dataset.title,
    setId: state.setId,
    totalScore: res.totalScore,
    correct: res.correct,
    wrong: res.wrong,
    skipped: res.skipped,
    negativeMarks: res.negativeMarks,
    accuracy: res.accuracy,
    timeTaken: formatTime(state.elapsedSec),
    timedOut: state.timedOut,
    subjects,
  };

  state.resultSent = true;
  saveState();

  fetch(SCORE_ENDPOINT, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    // Allow retry if network dropped while submitting
    state.resultSent = false;
    saveState();
  });
}

function finalizeSubmission(timedOut = false) {
  stopTimer();
  state.phase = 'submitted';
  state.timedOut = timedOut;
  state.submittedAt = Date.now();
  state.explanationsVisible = false;
  saveState();

  els.submitBtn.hidden = true;
  els.resetBtnHeader.hidden = false;
  els.bottomActionBar.hidden = true;
  els.reviewFilters.hidden = false;

  const res = computeScore();
  submitScoreToSheet(res);

  renderScorecard();
  updateProgressUI();
  updateTimerUI();
  renderQuestions();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetEverything() {
  stopTimer();
  clearSaved(state.setId);
  state.answers = {};
  state.remainingSec = state.dataset.durationMinutes * 60;
  state.elapsedSec = 0;
  state.startedAt = null;
  state.submittedAt = null;
  state.timedOut = false;
  state.resultSent = false;
  state.explanationsVisible = false;
  state.activeSubject = 'all';
  state.activeStatus = 'all';
  syncStatusChips();
  renderStartView();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function syncStatusChips() {
  els.reviewFilters.querySelectorAll('.chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.status === state.activeStatus);
  });
}

/* ---------- Dialogs (modern-web-guidance) ---------- */
function openSubmitDialog() {
  const total = state.dataset.questions.length;
  const answered = Object.keys(state.answers).length;
  const skipped = total - answered;
  els.submitDialogStats.innerHTML = `
    <div class="modal-stat-pill"><strong>${answered}</strong>Answered</div>
    <div class="modal-stat-pill"><strong>${skipped}</strong>Skipped</div>
    <div class="modal-stat-pill"><strong>${formatTime(state.remainingSec)}</strong>Left</div>
  `;
  els.submitDialog.showModal();
}

function openPaletteDialog() {
  const isSubmitted = state.phase === 'submitted';
  els.paletteLegend.innerHTML = isSubmitted
    ? `
      <span class="legend-item"><span class="legend-dot correct"></span>Correct</span>
      <span class="legend-item"><span class="legend-dot wrong"></span>Wrong</span>
      <span class="legend-item"><span class="legend-dot skipped"></span>Skipped</span>`
    : `
      <span class="legend-item"><span class="legend-dot answered"></span>Answered</span>
      <span class="legend-item"><span class="legend-dot"></span>Unanswered</span>`;

  els.paletteGrid.innerHTML = state.dataset.questions
    .map((q) => {
      let cls = '';
      if (isSubmitted) cls = gradeQuestion(q, state.answers[q.id]);
      else if (state.answers[q.id]) cls = 'answered';
      return `<button type="button" class="palette-cell ${cls}" data-jump="${q.id}" aria-label="Go to question ${q.id}">${q.id}</button>`;
    })
    .join('');

  els.paletteGrid.querySelectorAll('.palette-cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      const qid = Number(cell.dataset.jump);
      els.paletteDialog.close();
      state.activeSubject = 'all';
      state.activeStatus = 'all';
      syncStatusChips();
      renderSubjectTabs();
      renderQuestions().then(() => {
        document.getElementById(`q-${qid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  });

  els.paletteDialog.showModal();
}

function setupDialogs() {
  els.submitDialog.addEventListener('close', () => {
    const val = els.submitDialog.returnValue;
    els.submitDialog.returnValue = '';
    if (val === 'submit') finalizeSubmission(false);
  });

  els.resetDialog.addEventListener('close', () => {
    const val = els.resetDialog.returnValue;
    els.resetDialog.returnValue = '';
    if (val === 'reset') resetEverything();
  });

  // Progressive enhancement fallback for closedby="any" on browsers without support
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }
}

/* ---------- Sticky Header Observer Fallback ---------- */
function setupStickyFallback() {
  const observer = new IntersectionObserver(
    ([entry]) => {
      els.stickyContainer.classList.toggle('is-stuck', entry.intersectionRatio < 1);
    },
    { threshold: [1], rootMargin: '-1px 0px 0px 0px' }
  );
  observer.observe(els.stickyContainer);
}

/* ---------- Events ---------- */
function bindEvents() {
  els.startBtn.addEventListener('click', startFreshExam);
  els.resumeBtn.addEventListener('click', resumeSavedExam);
  els.lastResultBtn.addEventListener('click', resumeSavedExam);
  els.homeBtn.addEventListener('click', () => {
    saveState();
    renderStartView();
  });

  els.paletteBtn.addEventListener('click', openPaletteDialog);
  els.submitBtn.addEventListener('click', openSubmitDialog);
  els.submitBottomBtn.addEventListener('click', openSubmitDialog);
  els.resetBtnHeader.addEventListener('click', () => els.resetDialog.showModal());
  els.clearResetBtn.addEventListener('click', () => els.resetDialog.showModal());
  els.clearInlineBtn.addEventListener('click', () => {
    state.answers = {};
    els.questionsContainer.querySelectorAll('.question-card').forEach((card) => {
      syncQuestionCardSelection(Number(card.dataset.qid));
    });
    updateProgressUI();
    saveState();
  });

  els.viewExplanationsBtn.addEventListener('click', () => {
    state.explanationsVisible = !state.explanationsVisible;
    els.viewExplanationsBtn.textContent = state.explanationsVisible
      ? 'Hide Explanations'
      : 'View Explanations';
    saveState();
    renderQuestions().then(() => {
      if (state.explanationsVisible) {
        els.questionsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  els.reviewFilters.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.activeStatus = chip.dataset.status;
      syncStatusChips();
      renderQuestions();
    });
  });

  els.backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('scroll', () => {
    els.backToTop.hidden = window.scrollY < 480 || els.examView.hidden;
  }, { passive: true });

  window.addEventListener('beforeunload', saveState);
}

/* ---------- Bootstrap ---------- */
async function loadSet(setId) {
  const meta = state.manifest.sets.find((s) => s.id === setId) || state.manifest.sets[0];
  state.setId = meta.id;
  const res = await fetch(meta.file);
  if (!res.ok) throw new Error(`Failed to load ${meta.file}`);
  state.dataset = await res.json();
  renderStartView();
}

async function init() {
  initTheme();
  setupDialogs();
  setupStickyFallback();
  bindEvents();

  const res = await fetch('sets/manifest.json');
  state.manifest = await res.json();

  if (state.manifest.sets.length > 1) {
    els.setPickerWrap.hidden = false;
    els.setSelect.innerHTML = state.manifest.sets
      .map((s) => `<option value="${s.id}">Day ${s.day} — ${escapeHtml(s.title)}</option>`)
      .join('');
    els.setSelect.addEventListener('change', (e) => loadSet(e.target.value));
  }

  await loadSet(state.manifest.sets[0].id);
}

init().catch((err) => {
  console.error(err);
  els.startTitle.textContent = 'Could not load exam set';
  els.startSubtitle.textContent = 'Please serve this folder over HTTP (e.g. python3 -m http.server) or deploy on Vercel / GitHub Pages.';
});
