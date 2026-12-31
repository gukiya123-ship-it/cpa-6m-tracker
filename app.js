/* =========================================================================
   CPA 2차 6개월 공부 점검 — app.js
   · 계획 기본값: plan-data.js (window.PLAN_DATA)
   · 사용자 데이터: localStorage ('cpa6m.state.v1') — 코드 업데이트가 덮어쓰지 않음
   · 외부 라이브러리 없음 (차트는 SVG 직접 생성)
   ========================================================================= */
(function () {
  'use strict';

  const PD = window.PLAN_DATA;
  const APP_VERSION = PD.appVersion || '1.0.0';
  const STORAGE_KEY = 'cpa6m.state.v1';
  const SCHEMA = 1;
  const DAY = 86400000;
  const TABS = ['today', 'plan', 'exam', 'stats', 'settings'];
  const TAB_TITLES = { today: '오늘', plan: '진도', exam: '기출', stats: '통계', settings: '설정' };

  /* ------------------------------------------------------------------ utils */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = (p) => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = (v, fallback) => { const n = Number(v); return isFinite(n) ? n : (fallback || 0); };

  function parseKey(k) { const p = String(k).split('-').map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function dateKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function todayKey() { return dateKey(new Date()); }
  function addDays(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); }
  function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / DAY); }
  function mondayOf(k) { const d = parseKey(k); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dateKey(d); }
  function weekdayIdx(k) { return parseKey(k).getDay(); }
  const WD_KR = ['일', '월', '화', '수', '목', '금', '토'];
  function mdLabel(k) { const d = parseKey(k); return (d.getMonth() + 1) + '.' + d.getDate(); }
  function mLabel(k) { const d = parseKey(k); return (d.getMonth() + 1) + '월'; }
  function fullDateKR(k) { const d = parseKey(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WD_KR[d.getDay()] + '요일'; }

  function fmtH(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h && m) return h + 'h ' + m + 'm';
    if (h) return h + 'h';
    if (m) return m + 'm';
    return sec > 0 ? '<1m' : '0m';
  }
  function fmtHoursShort(sec) {
    const h = sec / 3600;
    if (h >= 1) return (Math.round(h * 10) / 10) + 'h';
    const m = Math.round(sec / 60);
    return m + 'm';
  }
  function fmtClock(ms) {
    const t = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  const ICON = {
    check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.4 4.4L19 7.5"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M13.5 7.5l3 3"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7.5 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8a1 1 0 0 0-1.5.86z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
    undo: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7H5V3"/><path d="M5.5 7.5a8 8 0 1 1-1.3 8.3"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    flame: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21c3.9 0 6.5-2.4 6.5-6.1 0-2.6-1.5-4.4-3-6.1-.6 1.1-1.4 1.8-2.3 1.8 0-3.2-1.6-5.6-4.2-7.1.2 2.3-.2 4.2-1.6 6.1C6.2 11.1 5.5 12.8 5.5 15c0 3.6 2.6 6 6.5 6z"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/></svg>',
    upload: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/></svg>',
    phoneOff: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.8" width="10" height="18.4" rx="2.6"/><path d="M10.5 18.3h3"/><path d="M3.5 3.5l17 17"/></svg>'
  };

  /* ------------------------------------------------------------------ state */
  function defaultSettings() {
    const sg = {};
    PD.subjects.forEach((s) => { sg[s.id] = { early: s.goals.early, late: s.goals.late }; });
    return {
      theme: 'light',
      period: Object.assign({}, PD.period),
      goals: Object.assign({}, PD.goals),
      subjectGoals: sg,
      costGuard: { goalMin: (PD.costGuard && PD.costGuard.goalMin) || 150, weekDays: (PD.costGuard && PD.costGuard.weekDays) || 6 }
    };
  }

  function defaultState() {
    const books = PD.books.map((b) => Object.assign({}, b, { targets: b.targets.slice() }));
    const bookState = {};
    books.forEach((b) => { bookState[b.id] = b.kind === 'nine' ? new Array(b.items || 9).fill(false) : 0; });
    const weeks = PD.weeks.map((w) => Object.assign({}, w, { tasks: w.tasks.map((t) => Object.assign({}, t)) }));
    const checklist = PD.checklist.map((c) => Object.assign({}, c));
    const principles = PD.principles.map((p) => Object.assign({}, p));
    const exams = [];
    PD.examSubjects.forEach((sid) => PD.examYears.forEach((y) => {
      exams.push({ id: 'ex-' + sid + '-' + y + '-1', subject: sid, year: y, round: '1회', total: 0, memo: '', marks: [] });
    }));
    const routine = PD.routine.map((r) => Object.assign({}, r));
    const focusApps = PD.focus.apps.map((a) => Object.assign({}, a));
    const weakUnits = PD.weakUnits.map((u) => Object.assign({ status: 'danger', memo: '', lastReview: null }, u));
    const rotation = PD.rotation.rules.map((r) => Object.assign({}, r, { byDay: r.byDay.slice() }));
    const exercise = PD.exercise.map((d) => Object.assign({}, d, { items: d.items.map((it) => Object.assign({}, it)) }));
    return {
      schema: SCHEMA, planRev: PD.revision, sample: false,
      settings: defaultSettings(),
      books, bookState, gsAdded: false,
      weeks, weekState: {},
      checklist, checklistState: {},
      principles, principleState: {},
      exams,
      routine, routineState: {},
      focusApps, focusState: {},
      weakUnits,
      rotation, rotationState: {},
      exercise, exerciseState: {},
      logs: {},
      timer: { subject: null, running: false, startedAt: null, accumulatedMs: 0 },
      reviews: [],
      meta: { removedIds: [] }
    };
  }

  let state = null;

  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (!raw) { state = defaultState(); save(); return; }
    try { state = migrate(JSON.parse(raw)); save(); }
    catch (e) { console.warn('저장 데이터를 읽지 못해 새로 시작합니다', e); state = defaultState(); save(); }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { toast('저장 실패 — 저장 공간이 부족해요'); }
  }
  let saveTimer = null;
  function saveDebounced() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 250); }

  /* 기본값 병합 · 버전 마이그레이션 (사용자가 바꾼 값은 절대 덮어쓰지 않는다) */
  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultState();
    const s = raw;
    s.schema = SCHEMA; // 향후 스키마 변경 시 이 지점에 단계별 변환을 추가
    const d = defaultState();
    s.settings = Object.assign({}, d.settings, s.settings || {});
    s.settings.period = Object.assign({}, d.settings.period, s.settings.period || {});
    // v1.1.0: 공식 공고 기준 시험 첫날(2027-06-26)으로 D-day 정정 (v1.0.0 기본값 06-27만 교체, 사용자 지정 날짜는 유지)
    if (s.settings.period.exam === '2027-06-27') s.settings.period.exam = '2027-06-26';
    // v2.1.6: 1단계 시작일을 2027-01-01(금)로 변경 (이전 기본값 2027-01-03만 교체, 사용자 지정 날짜는 유지)
    if ((s.planRev || 0) < 3 && s.settings.period.start === '2027-01-03') s.settings.period.start = '2027-01-01';
    s.settings.goals = Object.assign({}, d.settings.goals, s.settings.goals || {});
    s.settings.costGuard = Object.assign({}, d.settings.costGuard, s.settings.costGuard || {});
    const oldSg = s.settings.subjectGoals || {};
    s.settings.subjectGoals = {};
    PD.subjects.forEach((sub) => { s.settings.subjectGoals[sub.id] = Object.assign({}, d.settings.subjectGoals[sub.id], oldSg[sub.id] || {}); });
    if (s.settings.theme !== 'dark') s.settings.theme = 'light';
    ['books', 'bookState', 'weeks', 'weekState', 'checklist', 'checklistState', 'principles', 'principleState', 'exams', 'logs', 'reviews', 'routine', 'routineState', 'focusApps', 'focusState', 'weakUnits', 'rotation', 'rotationState', 'exercise', 'exerciseState'].forEach((k) => {
      if (s[k] == null) s[k] = d[k];
    });
    if (!Array.isArray(s.books)) s.books = d.books;
    if (!Array.isArray(s.weeks)) s.weeks = d.weeks;
    if (!Array.isArray(s.checklist)) s.checklist = d.checklist;
    if (!Array.isArray(s.principles)) s.principles = d.principles;
    if (!Array.isArray(s.exams)) s.exams = d.exams;
    if (!Array.isArray(s.reviews)) s.reviews = [];
    if (!Array.isArray(s.routine)) s.routine = d.routine;
    if (!s.routineState || typeof s.routineState !== 'object') s.routineState = {};
    if (!Array.isArray(s.focusApps)) s.focusApps = d.focusApps;
    if (!Array.isArray(s.weakUnits)) s.weakUnits = d.weakUnits;
    if (!Array.isArray(s.rotation)) s.rotation = d.rotation;
    if (!s.rotationState || typeof s.rotationState !== 'object') s.rotationState = {};
    if (!Array.isArray(s.exercise)) s.exercise = d.exercise;
    if (!s.exerciseState || typeof s.exerciseState !== 'object') s.exerciseState = {};
    if (!s.focusState || typeof s.focusState !== 'object') s.focusState = {};
    if (!s.logs || typeof s.logs !== 'object') s.logs = {};
    if (!s.bookState || typeof s.bookState !== 'object') s.bookState = d.bookState;
    if (!s.weekState || typeof s.weekState !== 'object') s.weekState = {};
    if (!s.checklistState || typeof s.checklistState !== 'object') s.checklistState = {};
    if (!s.principleState || typeof s.principleState !== 'object') s.principleState = {};
    s.timer = Object.assign({ subject: null, running: false, startedAt: null, accumulatedMs: 0 }, s.timer || {});
    if (typeof s.timer.accumulatedMs !== 'number') s.timer.accumulatedMs = 0;
    s.meta = Object.assign({ removedIds: [] }, s.meta || {});
    if (!Array.isArray(s.meta.removedIds)) s.meta.removedIds = [];
    // v2.1.1: 수면 · 기상 최종 규칙에 맞춘 기본 루틴 문구 교체 (아직 손대지 않은 기본값 항목만)
    if ((s.planRev || 0) < 2) {
      const oldRoutineText = { r01: '기상 · 물 한 잔 · 씻기', r21: '취침 (07:00 기상, 7.5시간 수면 고정)' };
      s.routine.forEach((r) => {
        if (oldRoutineText[r.id] && r.title === oldRoutineText[r.id]) {
          const def = PD.routine.find((x) => x.id === r.id);
          if (def) r.title = def.title;
        }
      });
    }
    // plan-data.js revision 이 올라가면 "빠진 기본 항목만 추가" (기존·사용자 수정·삭제 항목은 유지)
    if ((s.planRev || 0) < PD.revision) mergeNewDefaults(s);
    s.planRev = PD.revision;
    return s;
  }

  function mergeNewDefaults(s) {
    const removed = new Set(s.meta.removedIds || []);
    const d = defaultState();
    d.books.forEach((b) => {
      if (!s.books.some((x) => x.id === b.id) && !removed.has(b.id)) {
        s.books.push(b);
        if (s.bookState[b.id] == null) s.bookState[b.id] = (b.kind === 'nine' ? new Array(b.items || 9).fill(false) : 0);
      }
    });
    d.weeks.forEach((w) => {
      const cur = s.weeks.find((x) => x.num === w.num);
      if (!cur) {
        if (!removed.has('week-' + w.num)) { s.weeks.push(w); s.weeks.sort((a, b) => a.num - b.num); }
        return;
      }
      w.tasks.forEach((t) => { if (!cur.tasks.some((x) => x.id === t.id) && !removed.has(t.id)) cur.tasks.push(t); });
    });
    d.checklist.forEach((c) => { if (!s.checklist.some((x) => x.id === c.id) && !removed.has(c.id)) s.checklist.push(c); });
    d.principles.forEach((p) => { if (!s.principles.some((x) => x.id === p.id) && !removed.has(p.id)) s.principles.push(p); });
    d.exams.forEach((ex) => { if (!s.exams.some((x) => x.id === ex.id) && !removed.has(ex.id)) s.exams.push(ex); });
    d.routine.forEach((r) => { if (!s.routine.some((x) => x.id === r.id) && !removed.has(r.id)) s.routine.push(r); });
    d.focusApps.forEach((a) => { if (!s.focusApps.some((x) => x.id === a.id) && !removed.has(a.id)) s.focusApps.push(a); });
    d.weakUnits.forEach((u) => { if (!s.weakUnits.some((x) => x.id === u.id) && !removed.has(u.id)) s.weakUnits.push(u); });
    d.rotation.forEach((r) => { if (!s.rotation.some((x) => x.id === r.id) && !removed.has(r.id)) s.rotation.push(r); });
    d.exercise.forEach((day) => {
      let cur = s.exercise.find((x) => x.day === day.day);
      if (!cur) { s.exercise.push({ day: day.day, title: day.title, items: day.items.map((it) => Object.assign({}, it)) }); s.exercise.sort((x, y) => x.day - y.day); return; }
      if (!Array.isArray(cur.items)) cur.items = [];
      day.items.forEach((it) => { if (!cur.items.some((x) => x.id === it.id) && !removed.has(it.id)) cur.items.push(Object.assign({}, it)); });
    });
  }

  function markRemoved(id) { if (state.meta.removedIds.indexOf(id) === -1) state.meta.removedIds.push(id); }

  /* -------------------------------------------------------------- derived */
  function subjectById(id) { return PD.subjects.find((s) => s.id === id) || { id: 'all', name: '공통', short: '공통' }; }
  function subjectShort(id) { return subjectById(id).short; }
  function period() { return state.settings.period; }

  function logOf(k) { return state.logs[k] || {}; }
  function subTime(k, sid) { return logOf(k)[sid] || 0; }
  function dayTotal(k) { const l = logOf(k); let t = 0; PD.subjects.forEach((s) => { t += (l[s.id] || 0); }); return t; }
  function setSubTime(k, sid, sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (sec === 0) {
      if (state.logs[k]) {
        delete state.logs[k][sid];
        if (!Object.keys(state.logs[k]).length) delete state.logs[k];
      }
    } else {
      if (!state.logs[k]) state.logs[k] = {};
      state.logs[k][sid] = sec;
    }
  }

  function stageInfo(k) {
    k = k || todayKey();
    const p = period();
    if (k < p.start) return { num: 0, id: 'pre', name: '개강 전', title: '1단계 시작 전', frac: 0, start: p.start, end: addDays(p.start, -1) };
    if (k > p.exam) return { num: 4, id: 'done', name: '시험 후', title: '수고했어요', frac: 1, start: p.stage3, end: p.exam };
    if (k < p.stage2) {
      const total = Math.max(1, daysBetween(p.start, p.stage2));
      return { num: 1, id: 's1', name: '1단계', title: '뼈대 재정비', frac: clamp(daysBetween(p.start, k) / total, 0, 1), start: p.start, end: addDays(p.stage2, -1) };
    }
    if (k < p.stage3) {
      const total = Math.max(1, daysBetween(p.stage2, p.stage3));
      return { num: 2, id: 's2', name: '2단계', title: '고난도 집중', frac: clamp(daysBetween(p.stage2, k) / total, 0, 1), start: p.stage2, end: addDays(p.stage3, -1) };
    }
    const total = Math.max(1, daysBetween(p.stage3, p.exam) + 1);
    return { num: 3, id: 's3', name: '3단계', title: '오답 압축·실전', frac: clamp((daysBetween(p.stage3, k) + 1) / total, 0, 1), start: p.stage3, end: p.exam };
  }
  function stageRangeLabel(n) {
    const p = period();
    if (n === 1) return mdLabel(p.start) + '~' + mLabel(addDays(p.stage2, -1));
    if (n === 2) return mdLabel(p.stage2) + '~' + mLabel(addDays(p.stage3, -1));
    return mdLabel(p.stage3) + '~' + mLabel(p.exam);
  }
  function stageWeeksLabel(n) {
    const p = period();
    if (n === 1) return Math.max(1, Math.round(daysBetween(p.start, p.stage2) / 7)) + '주';
    if (n === 2) return Math.max(1, Math.round(daysBetween(p.stage2, p.stage3) / 7)) + '주';
    return Math.max(1, Math.round((daysBetween(p.stage3, p.exam) + 1) / 7)) + '주';
  }
  function stageTitle(n) { const s = PD.stages.find((x) => x.num === n); return s ? s.title : ''; }

  function subjGoalSec(sid, k) {
    k = k || todayKey();
    const st = stageInfo(k);
    const g = state.settings.subjectGoals[sid] || { early: 0, late: 0 };
    const h = st.num >= 3 ? num(g.late) : num(g.early);
    return Math.round(h * 3600);
  }
  function dailyGoalSec(k) {
    k = k || todayKey();
    const isSun = weekdayIdx(k) === 0;
    return Math.round(num(isSun ? state.settings.goals.sunday : state.settings.goals.daily) * 3600);
  }
  function weeklyGoalSec() { return Math.round(num(state.settings.goals.weekly) * 3600); }
  function goalDate(k) { return num(state.settings.goals.daily) + 'h / 주 ' + num(state.settings.goals.weekly) + 'h'; }

  /* 교재 */
  function bookPct(book) {
    if (book.kind === 'nine') {
      const a = state.bookState[book.id] || [];
      const n = a.length || book.items || 9;
      return Math.round((a.filter(Boolean).length / n) * 100);
    }
    return clamp(Math.round(num(state.bookState[book.id], 0)), 0, 100);
  }
  function bookIncluded(book) { return !book.optional || !!state.gsAdded; }
  function subjectBooks(sid) { return state.books.filter((b) => b.subject === sid); }
  function subjectPct(sid) {
    const bs = subjectBooks(sid).filter(bookIncluded);
    if (!bs.length) return 0;
    return Math.round(bs.reduce((a, b) => a + bookPct(b), 0) / bs.length);
  }
  function overallPct() {
    const bs = state.books.filter(bookIncluded);
    if (!bs.length) return 0;
    return Math.round(bs.reduce((a, b) => a + bookPct(b), 0) / bs.length);
  }

  /* 주차 — 월~일 기준. 시작일이 월요일이면 그날, 아니면 시작일 이후 첫 월요일이 1주차 시작(1/1 금 시작 → 1주차 1/4~1/10) */
  function weekAnchor() {
    const p = period();
    const mon = mondayOf(p.start);
    return mon === p.start ? p.start : addDays(mon, 7);
  }
  function currentWeekNum(k) {
    k = k || todayKey();
    return Math.floor(daysBetween(weekAnchor(), mondayOf(k)) / 7) + 1;
  }
  function weekTasksDone(w) { const ws = state.weekState[w.num] || {}; return w.tasks.filter((t) => ws[t.id]).length; }
  function weekComplete(w) { return w.tasks.length > 0 && weekTasksDone(w) === w.tasks.length; }

  /* 기출 */
  function examCounts(ex) {
    const c = { O: 0, D: 0, X: 0 };
    (ex.marks || []).forEach((m) => { if (c[m] != null) c[m]++; });
    return c;
  }
  const MARK_LABEL = { O: 'O', D: '△', X: 'X' };
  const MARK_CNT_KEY = { O: 'o', D: 'd', X: 'x' };

  /* 주 / 리뷰 */
  function weekRangeLabel(wk) { return mdLabel(wk) + '~' + mdLabel(addDays(wk, 6)); }
  function reviewOf(wk) { return state.reviews.find((r) => r.weekKey === wk); }

  /* 루틴 · 집중 모드 */
  function focusOf(k) {
    const f = state.focusState[k];
    return f ? { on: !!f.on, kept: !!f.kept, distractions: num(f.distractions, 0) } : { on: false, kept: false, distractions: 0 };
  }
  function focusEnsure(k) {
    if (!state.focusState[k]) state.focusState[k] = { on: false, kept: false, distractions: 0 };
    const f = state.focusState[k];
    f.on = !!f.on; f.kept = !!f.kept; f.distractions = num(f.distractions, 0);
    return f;
  }

  /* --------------------------------------------------------------- timer */
  function timerElapsedMs() {
    const t = state.timer;
    return (t.accumulatedMs || 0) + (t.running && t.startedAt ? Date.now() - t.startedAt : 0);
  }
  function selectTimerSubject(sid) {
    const t = state.timer;
    if ((t.subject || 'audit') === sid) return;
    const ms = timerElapsedMs();
    if (t.subject && ms >= 20000) {
      const sec = Math.round(ms / 1000);
      setSubTime(todayKey(), t.subject, subTime(todayKey(), t.subject) + sec);
      toast(subjectById(t.subject).name + ' ' + fmtH(sec) + ' 기록 후 전환');
    }
    state.timer = { subject: sid, running: false, startedAt: null, accumulatedMs: 0 };
    save();
    renderActiveTab();
    updateMiniTimer();
  }
  function toggleTimer() {
    const t = state.timer;
    if (!t.subject) t.subject = 'audit';
    if (t.running) { t.accumulatedMs = timerElapsedMs(); t.running = false; t.startedAt = null; }
    else {
      t.running = true; t.startedAt = Date.now();
      const f = focusEnsure(todayKey());
      if (!f.on) { f.on = true; toast('집중 모드 체크 ON — 음악·GPT·CPA 트래커 외 딴짓 금지'); }
    }
    save();
    renderActiveTab();
    updateMiniTimer();
    updateTitle();
  }
  function stopTimer() {
    const t = state.timer;
    const ms = timerElapsedMs();
    const sid = t.subject;
    let commited = 0;
    if (sid && ms >= 20000) {
      const sec = Math.round(ms / 1000);
      setSubTime(todayKey(), sid, subTime(todayKey(), sid) + sec);
      commited = sec;
      toast(subjectById(sid).name + ' ' + fmtH(sec) + ' 기록 완료 · 오늘 ' + fmtH(subTime(todayKey(), sid)));
    } else if (ms > 0) {
      toast('20초 미만은 기록하지 않았어요');
    }
    state.timer = { subject: sid || 'audit', running: false, startedAt: null, accumulatedMs: 0 };
    save();
    renderActiveTab();
    updateMiniTimer();
    updateTitle();
    return commited;
  }

  /* ------------------------------------------------------------------ ui */
  const ui = {
    tab: 'today',
    todaySub: 'summary',   // summary | cost | routine | exercise
    planSub: 'books',      // books | weak | weeks
    statsSub: 'core',      // core | charts
    routineBlock: null,    // null -> 현재 시각 시간대 자동 선택 (am | pm | eve | done)
    routineFilter: 'all',
    exerciseSub: 'ex',     // ex | focus
    weeksRange: null,      // null -> 현재 주차 범위 자동 (1-6 | 7-14 | 15-25)
    examSubject: 'all',
    examGrade: 'all',
    chartMode: '7d',
    sheet: null
  };
  let lastDay = todayKey();

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('above-sheet', !!ui.sheet);
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2300);
  }

  function ringSvg(pct, size, stroke) {
    size = size || 88; stroke = stroke || 9;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const off = c * (1 - clamp(pct, 0, 100) / 100);
    return '<svg class="ring" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<circle class="ring-track" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"/>' +
      '<circle class="ring-fill" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke-width="' + stroke + '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
      '</svg>';
  }

  function updateAppbarSub() {
    const k = todayKey();
    const st = stageInfo(k);
    $('#screenTitle').textContent = TAB_TITLES[ui.tab];
    const week = currentWeekNum(k);
    const context = {
      today: fullDateKR(k),
      plan: week >= 1 && week <= 25 ? week + '주차 · ' + st.name : (week < 1 ? (st.num === 0 ? '시작 전' : '1주차 시작 전') : '25주 종료'),
      exam: '기출문제 연습',
      stats: '이번 주 ' + weekRangeLabel(mondayOf(k)),
      settings: PD.shortName + ' · v' + APP_VERSION
    };
    $('#appbarSub').textContent = context[ui.tab];
    const chip = $('#sampleChip');
    if (chip) chip.hidden = !state.sample;
  }

  function updateTitle() {
    const t = state.timer;
    if (t.running) document.title = '▶ ' + fmtClock(timerElapsedMs()) + ' · CPA 6M';
    else document.title = 'CPA 6개월 점검';
  }

  function updateMiniTimer() {
    const el = $('#miniTimer');
    if (!el) return;
    const t = state.timer;
    const ms = timerElapsedMs();
    const show = (t.running || ms > 0) && (ui.tab !== 'today' || ui.todaySub !== 'summary');
    el.hidden = !show;
    el.classList.toggle('is-running', !!t.running);
    if (!show) return;
    const sid = t.subject || 'audit';
    el.style.setProperty('--c', 'var(--s-' + sid + ')');
    const msEl = $('#miniSubject');
    if (msEl) msEl.textContent = subjectById(sid).short + (t.running ? ' 공부 중' : ' · 일시정지');
    $('#miniInfo').setAttribute('aria-label', msEl.textContent + ' · 스톱워치로 이동');
    const mt = $('#miniTime');
    if (mt) mt.textContent = fmtClock(ms);
    const pb = $('#miniPause');
    if (pb) pb.setAttribute('aria-label', t.running ? '일시정지' : '계속');
    if (pb) pb.innerHTML = t.running
      ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7.5 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8a1 1 0 0 0-1.5.86z"/></svg>';
  }

  /* 취약 단원 */
  const WEAK_ORDER = ['danger', 'caution', 'done'];
  const WEAK_LABEL = { danger: '위험', caution: '주의', done: '정복' };
  function weakNext(st) { return st === 'danger' ? 'caution' : (st === 'caution' ? 'done' : 'danger'); }
  function rotItem(rule, k) { return rule && rule.byDay ? (rule.byDay[weekdayIdx(k)] || '') : ''; }
  function exDay(k) { const d = weekdayIdx(k); return state.exercise.find((x) => x.day === d) || state.exercise[0] || null; }

  /* 원가 사수 (cost guard) */
  function costGoalMin() { const cg = state.settings.costGuard || {}; return clamp(Math.round(num(cg.goalMin, 150)), 30, 600); }
  function costHalfMin() { return Math.round(costGoalMin() * 0.6); }
  function costMinOf(dayKey) { return Math.floor(subTime(dayKey, 'cost') / 60); }
  function costStatus(min) { const g = costGoalMin(), h = costHalfMin(); if (min >= g) return 'full'; if (min >= h) return 'half'; return 'low'; }
  function costStatusLabel(min) {
    const g = costGoalMin(), h = costHalfMin();
    if (min >= g) return g + '분↑ 확보 완료';
    if (min >= h) return h + '~' + (g - 1) + '분 60% 확보';
    return '0~' + (h - 1) + '분 진행 중';
  }
  function costStreak(k) {
    const g = costGoalMin();
    let cur = 0;
    let d = costMinOf(k) >= g ? k : addDays(k, -1);
    let guard = 0;
    while (costMinOf(d) >= g && guard < 500) { cur++; d = addDays(d, -1); guard++; }
    const keys = Object.keys(state.logs).filter((x) => state.logs[x] && state.logs[x].cost).sort();
    let best = 0;
    if (keys.length) {
      const first = keys[0];
      const last = keys[keys.length - 1] > k ? keys[keys.length - 1] : k;
      const span = Math.min(1000, daysBetween(first, last));
      let run = 0;
      for (let i = 0; i <= span; i++) {
        if (costMinOf(addDays(first, i)) >= g) { run++; if (run > best) best = run; } else run = 0;
      }
    }
    return { cur, best: Math.max(best, cur) };
  }
  function fmtMinH(min) { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; if (h && m) return h + 'h ' + m + 'm'; if (h) return h + 'h'; return m + 'm'; }
  function weakStats() {
    const out = { danger: [], caution: [], done: [] };
    state.weakUnits.forEach((u) => { if (!out[u.status]) out[u.status] = []; out[u.status].push(u); });
    return out;
  }

  /* 서브탭 버튼 (sticky) */
  function subnavHtml(items) {
    return '<nav class="subnav" role="tablist" aria-label="화면 전환">' + items.map((it) =>
      '<button type="button" role="tab" class="subnav-btn' + (it.active ? ' active' : '') + (it.tone ? ' tone-' + it.tone : '') + '"' +
        ' data-action="sub-tab" data-scope="' + it.scope + '" data-val="' + it.val + '" aria-selected="' + !!it.active + '">' +
        '<span class="subnav-label">' + esc(it.label) + '</span>' +
        '<span class="subnav-badge"' + (it.badgeId ? ' id="' + it.badgeId + '"' : '') + '>' + esc(it.badge == null ? '' : it.badge) + '</span>' +
      '</button>').join('') + '</nav>';
  }

  /* 루틴 현재 시각 매칭 */
  function routineMinutes(str) {
    const m = String(str || '').match(/(\d{1,2}):(\d{2})/);
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }
  function routineNowInfo() {
    const list = state.routine;
    if (!list.length) return { cur: -1, next: -1, hi: -1, kind: '' };
    const d = new Date();
    const nowMin = d.getHours() * 60 + d.getMinutes();
    let cur = -1, next = -1;
    list.forEach((r, i) => {
      const parts = String(r.time || '').split('~');
      const s = routineMinutes(parts[0]);
      const e = parts.length > 1 ? routineMinutes(parts[1]) : s;
      if (s == null) return;
      if (s <= nowMin && nowMin <= (e == null ? s : e)) cur = i;
      if (s > nowMin && next === -1) next = i;
    });
    let hi = cur !== -1 ? cur : next;
    let kind = cur !== -1 ? 'now' : (next !== -1 ? 'next' : '');
    if (hi === -1) { hi = list.length - 1; kind = 'end'; }
    return { cur, next, hi, kind };
  }
  function shortRoutineTitle(t) {
    let s = String(t || '').replace(/^[^\w가-힣]+/, '');
    s = s.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    s = s.split('·')[0].trim();
    s = s.replace('원가관리회계', '원가').replace('회계감사', '감사').replace('재무관리', '잼관').replace('중급회계', '중급');
    return s;
  }
  // Keep the saved wording intact, including notes on edited routines.
  function routineCaption(r) {
    const raw = String(r.title || '').trim();
    const parts = raw.match(/^(.+?)\s*\((.+)\)$/);
    const title = (parts ? parts[1] : raw).replace(/^💧\s*/, '') || raw;
    const note = parts ? parts[2] : '';
    const [start, end] = String(r.time || '').split('~').map(routineMinutes);
    const minutes = end != null && start != null ? end - start : 0;
    const duration = minutes > 0 ? minutes + '분' : '';
    let main = title;
    let tag = duration;
    if (r.kind === 'exercise' && note.includes('안압 안전')) {
      tag = '안압 안전';
    } else if (r.kind === 'med') {
      tag = note || '점안';
    } else if (r.kind === 'life' && note.includes(' · ')) {
      const [detail, extra] = note.split(' · ');
      main += ' · ' + detail;
      tag = extra;
    } else if (title.length > 14 && title.includes(' · ')) {
      const items = title.split(' · ');
      tag = items.pop();
      main = items.join(' · ');
    } else if (!duration && note) {
      tag = note.split(',')[0];
    } else if (note && !/^\d/.test(note) && note.length < 12) {
      tag = note;
    }
    return { main, tag };
  }

  function routineRow(r, on, tag) {
    const caption = routineCaption(r);
    const full = esc(r.time + ' ' + r.title);
    return '<div data-id="' + esc(r.id) + '" class="routine-big' + (on ? ' on' : '') + (tag ? ' is-now' : '') +
      '" data-kind="' + esc(r.kind) + '" data-subject="' + esc(r.kind) + '">' +
      '<button class="routine-check" data-action="routine-toggle" data-id="' + esc(r.id) +
        '" role="checkbox" aria-label="' + full + '" aria-checked="' + on + '" title="' + full + '">' +
        '<span class="checkbox">' + (on ? ICON.check : '') + '</span>' +
        '<span class="routine-main"><span class="routine-text">' + esc(caption.main) + '</span>' +
          '<span class="routine-meta"><span class="routine-time">' + esc(String(r.time || '').replace('~', ' – ')) + '</span>' +
          (caption.tag ? '<span class="routine-tag">' + esc(caption.tag) + '</span>' : '') +
          (tag ? '<span class="now-chip">' + tag + '</span>' : '') + '</span></span>' +
      '</button>' +
      '<button type="button" class="icon-btn sm ghost" data-action="routine-edit" data-id="' + esc(r.id) +
        '" aria-label="' + esc(caption.main) + ' 루틴 편집">' + ICON.pencil + '</button></div>';
  }

  function routineBrief(k) {
    const list = state.routine;
    if (!list.length) return '루틴 없음';
    const rs = state.routineState[k] || {};
    if (list.every((r) => rs[r.id])) return '오늘 루틴 완료 ✓';
    const ni = routineNowInfo();
    let idx, prefix;
    if (ni.cur !== -1) { idx = ni.cur; prefix = '지금 '; }
    else if (ni.next !== -1) { idx = ni.next; prefix = '다음 '; }
    else { idx = list.length - 1; prefix = ''; }
    const r = list[idx];
    const start = String(r.time || '').split('~')[0];
    const name = shortRoutineTitle(r.title).replace('실내 운동 20분', '실내 운동');
    return prefix + start + ' ' + name;
  }

  /* 루틴 시간대 블록 (오전/오후/저녁·밤) */
  const ROUTINE_BLOCKS = [['am', '오전'], ['pm', '오후'], ['eve', '저녁·밤'], ['done', '완료']];
  function routineBlockOf(r) {
    const s = routineMinutes(String(r.time || '').split('~')[0]);
    if (s == null) return 'am';
    if (s < 12 * 60) return 'am';
    if (s < 18 * 60) return 'pm';
    return 'eve';
  }
  function routineAutoBlock() {
    const d = new Date();
    const m = d.getHours() * 60 + d.getMinutes();
    if (m < 12 * 60) return 'am';
    if (m < 18 * 60) return 'pm';
    return 'eve';
  }

  /* ================================================================ TODAY */
  // Navigation is ephemeral. Keep it out of the saved study record.
  const positions = new Map();
  let reviewDraft = null;
  let revealId = null;
  function emptyCard(title, detail, action, label) {
    return '<div class="card empty-card"><b>' + title + '</b><p>' + detail +
      '</p><button type="button" class="btn btn-soft" ' + action + '>' + label + '</button></div>';
  }
  function switcher(key, labels, initial = 0) {
    const index = Math.min(positions.get(key) ?? initial, labels.length - 1);
    positions.set(key, index);
    return '<div class="switcher">' + labels.map((label, i) =>
      '<button data-action="view" data-key="' + esc(key) + '" data-index="' + i +
      '" aria-pressed="' + (i === index) + '">' + esc(label) + '</button>'
    ).join('') + '</div>';
  }

  function panels(key, groups) {
    const bar = switcher(key, groups.map(group => group[0]));
    return bar + groups[positions.get(key)][1];
  }

  function paginate(root, selector, key, size, label, anchor) {
    const rows = Array.from(root.querySelectorAll(selector));
    const count = Math.ceil(rows.length / size);
    if (count <= 1) return;
    // Use the final sorted order, including any active filters, after saving.
    const index = revealId == null ? -1 : rows.findIndex(row =>
      [row.dataset.id, row.dataset.book, row.dataset.exam, row.dataset.num].includes(revealId));
    const page = index < 0 ? Math.min(positions.get(key) || 0, count - 1) : Math.floor(index / size);
    positions.set(key, page);
    rows.forEach((row, i) => row.hidden = Math.floor(i / size) !== page);
    const bar = document.createElement('div');
    bar.className = 'pager';
    const arrow = (delta, text) => '<button aria-label="' + text + '" data-action="view" data-key="' + esc(key) +
      '" data-index="' + (page + delta) + '"' +
      (page + delta < 0 || page + delta >= count ? ' disabled' : '') + '>' + ICON.chevron + '</button>';
    bar.innerHTML = arrow(-1, '이전 페이지') + '<div class="page-choice"><select aria-label="페이지 선택">' +
      Array.from({length: count}, (_, i) => '<option value="' + i + '"' +
        (page === i ? ' selected' : '') + '>' + (label ? esc(label(rows[i * size])) + ' · ' : '') +
        (i + 1) + ' / ' + count + '</option>').join('') + '</select>' + ICON.chevron + '</div>' + arrow(1, '다음 페이지');
    bar.querySelector('select').onchange = e => {
      positions.set(key, Number(e.target.value));
      const pageRoot = $('#tab-' + ui.tab);
      renderActiveTab();
      const pager = $$('.pager', pageRoot).find(bar => bar.querySelector('button').dataset.key === key);
      pager?.querySelector('select').focus({ preventScroll: true });
      transitionView();
    };
    (anchor || rows[0].parentElement).after(bar);
  }

  function renderToday() {
    const k = todayKey();
    const p = period();
    const isSun = weekdayIdx(k) === 0;
    const dExam = daysBetween(k, p.exam);
    const ov = overallPct();
    const wStatsH = weakStats();
    const dangerN = wStatsH.danger.length;
    const wTotalN = state.weakUnits.length;

    /* 스톱워치 */
    const t = state.timer;
    const activeSid = t.subject || 'audit';
    const elapsed = timerElapsedMs();
    const running = !!t.running;
    const hasElapsed = elapsed > 0;
    const todaySub = subTime(k, activeSid);
    const toggleLabel = running ? '일시정지' : (hasElapsed ? '계속' : '시작');
    const toggleIcon = running ? ICON.pause : ICON.play;

    /* 오늘 목표 */
    const dayGoal = dailyGoalSec(k);
    const dayTot = dayTotal(k);
    const dayPct = dayGoal > 0 ? Math.round((dayTot / dayGoal) * 100) : 0;
    const fillPct = clamp(dayPct, 0, 100);
    const auditGoal = subjGoalSec('audit', k);
    const auditSec = subTime(k, 'audit');

    /* 원가 사수 */
    const cgGoal = costGoalMin(), cgHalf = costHalfMin();
    const costMin = costMinOf(k);
    const cgSt = costStatus(costMin);
    const cgPct = cgGoal > 0 ? Math.min(100, Math.round((costMin / cgGoal) * 100)) : 0;
    const cgRemain = Math.max(0, cgGoal - costMin);
    const previousDays = [addDays(k, -1), addDays(k, -2)];
    const cgAlertOn = k >= addDays(p.start, 2) && previousDays.some(day => dayTotal(day) > 0) &&
      previousDays.every(day => costMinOf(day) < cgHalf);

    /* 루틴 */
    const rs = state.routineState[k] || {};
    const rTotal = state.routine.length;
    const rDone = state.routine.filter((r) => rs[r.id]).length;
    const rPct = rTotal ? Math.round((rDone / rTotal) * 100) : 0;

    /* 선제 타격 */
    const rts = state.rotationState[k] || {};
    const rotTotal = state.rotation.length;
    const rotDone = state.rotation.filter((rule) => rts[rule.id]).length;

    /* 운동 */
    const exD = exDay(k);
    const exSt = state.exerciseState[k] || {};
    const exDone = exD ? exD.items.filter((it) => exSt[it.id]).length : 0;
    const exTotal = exD ? exD.items.length : 0;

    /* 집중 */
    const foc = focusOf(k);
    const focusOn = !!foc.on;

    /* ---------- 서브탭 ---------- */
    const sub = ui.todaySub;
    const timerBadge = (running || hasElapsed) ? fmtClock(elapsed).slice(3, 8) : '';
    const subnav = subnavHtml([
      { scope: 'today', val: 'summary', label: '요약', active: sub === 'summary', badge: timerBadge, badgeId: 'subTimerBadge' },
      { scope: 'today', val: 'cost', label: '원가·취약', active: sub === 'cost', badge: dangerN > 0 ? String(dangerN) : '✓', tone: dangerN > 0 ? 'bad' : 'good' },
      { scope: 'today', val: 'routine', label: '루틴', active: sub === 'routine', badge: rDone + '/' + rTotal },
      { scope: 'today', val: 'exercise', label: '운동·집중', active: sub === 'exercise', badge: exDone + '/' + exTotal }
    ]);

    let body = '';

    if (sub === 'summary') {
      /* 1) 히어로 1줄 */
      const dday = dExam === 0 ? 'D-Day' : dExam > 0 ? 'D-' + dExam : 'D+' + (-dExam);
      const examRange = mdLabel(p.exam) + '~' + mdLabel(p.examEnd || p.exam);
      const applyRange = '접수 ' + mdLabel(p.applyStart) + '~' + mdLabel(p.applyEnd);
      const heroHtml =
        '<div class="hero-toss">' +
          '<div class="hero-dday">' + dday + '</div>' +
          '<div class="hero-meta">시험 ' + examRange + '<br>' + applyRange + '</div>' +
          '<div class="hero-pct" aria-label="교재 진도 ' + ov + '%"><b>' + ov + '%</b><span>진도</span></div>' +
        '</div>';

      /* 2) 스톱워치 */
      const chips = PD.subjects.map((s) => {
        const on = s.id === activeSid;
        return '<button type="button" class="subj-chip' + (on ? ' active' : '') + '" data-action="timer-select" data-subject="' + s.id + '" style="--c:var(--s-' + s.id + ')" aria-pressed="' + on + '">' + s.short + '</button>';
      }).join('');
      const timerHtml =
        '<div class="card timer-card compact' + (running ? ' is-running' : '') + '" data-subject="' + activeSid + '">' +
          '<div class="card-head"><h3>스톱워치' + (running ? '<span class="timer-signal" role="status" aria-label="측정 중"></span>' : '') + '</h3><span class="timer-now-sub">' + subjectById(activeSid).short + ' · 오늘 ' + fmtH(todaySub) + '</span></div>' +
          '<div class="subject-chips" role="group" aria-label="공부 과목 선택">' + chips + '</div>' +
          '<div class="timer-row">' +
            '<div class="timer-display" id="timerDisplay" aria-live="off">' + fmtClock(elapsed) + '</div>' +
            '<button type="button" class="btn btn-timer' + (running ? ' is-pause' : '') + '" data-action="timer-toggle" style="--c:var(--s-' + activeSid + ')" aria-label="' + toggleLabel + '">' + toggleIcon + '<span>' + toggleLabel + '</span></button>' +
            '<button type="button" class="btn btn-stop" data-action="timer-stop"' + ((hasElapsed || running) ? '' : ' disabled') + ' aria-label="종료 기록">' + ICON.stop + '<span>종료</span></button>' +
          '</div>' +
        '</div>';

      /* 3) 오늘 목표 바 */
      let goalChip;
      if (!isSun) {
        if (auditSec < auditGoal) {
          const lvl = auditSec ? 'warn' : 'info';
          goalChip = '<span class="goal-chip ' + lvl + '">감사 ' + fmtH(auditGoal - auditSec) + ' 남음</span>';
        } else {
          goalChip = '<span class="goal-chip good">✓ 감사 ' + fmtH(auditSec) + '</span>';
        }
      } else {
        goalChip = '<span class="goal-chip info">일요일 ' + num(state.settings.goals.sunday) + 'h만</span>';
      }
      const goalHtml =
        '<div class="card goal-card">' +
          '<div class="goal-summary">오늘 목표 <b>' + dayPct + '%</b></div>' +
          '<div class="goal-row">' +
            '<div class="goal-frac' + (dayTot >= dayGoal && dayGoal > 0 ? ' done' : '') + '">' + fmtH(dayTot) + ' <small>/ ' + fmtH(dayGoal) + '</small></div>' +
            goalChip +
            '<button type="button" class="btn btn-mini-time" data-action="subject-time-sheet">시간 조정</button>' +
          '</div>' +
          '<div class="progress-bar"><span style="width:' + fillPct + '%"></span></div>' +
        '</div>';

      /* 4) 2×2 버튼 타일 */
      const cgSub = cgSt === 'full' ? '확보 완료 ✓' : ('확보까지 ' + cgRemain + '분');
      const weakSub = !rotTotal ? '선제 타격 없음' : (rotDone >= rotTotal ? '선제 타격 완료 ✓' : '선제 타격 ' + rotDone + '/' + rotTotal);
      const routineSub = routineBrief(k);
      const exSub = exD ? (WD_KR[weekdayIdx(k)] + '·' + exD.title) : '오늘 운동 없음';
      const barSpan = (pct) => '<span class="qc-bar"><span style="width:' + clamp(pct, 0, 100) + '%"></span></span>';
      const quickHtml =
        '<div class="quick-grid" role="navigation" aria-label="빠른 이동">' +
          '<button type="button" class="quick-card" data-action="sub-tab" data-scope="today" data-val="cost" data-tone="' + cgSt + '">' +
            '<span class="qc-top"><span class="qc-title">원가 사수</span><span class="qc-arrow">›</span></span>' +
            '<span class="qc-big">' + costMin + '/' + cgGoal + '분</span>' +
            '<span class="qc-sub">' + cgSub + '</span>' + barSpan(cgPct) +
          '</button>' +
          '<button type="button" class="quick-card" data-action="sub-tab" data-scope="today" data-val="cost" data-tone="' + (dangerN > 0 ? 'bad' : 'good') + '">' +
            '<span class="qc-top"><span class="qc-title">취약 단원</span><span class="qc-arrow">›</span></span>' +
            '<span class="qc-big">위험 ' + dangerN + '개</span>' +
            '<span class="qc-sub' + (rotTotal && rotDone >= rotTotal ? ' ok' : '') + '">' + weakSub + '</span>' + barSpan(rotTotal ? Math.round((rotDone / rotTotal) * 100) : 0) +
          '</button>' +
          '<button type="button" class="quick-card" data-action="sub-tab" data-scope="today" data-val="routine" data-tone="' + (rTotal && rDone >= rTotal ? 'good' : 'primary') + '">' +
            '<span class="qc-top"><span class="qc-title">오늘 루틴</span><span class="qc-arrow">›</span></span>' +
            '<span class="qc-big">' + rDone + '/' + rTotal + '</span>' +
            '<span class="qc-sub">' + esc(routineSub) + '</span>' + barSpan(rPct) +
          '</button>' +
          '<button type="button" class="quick-card" data-action="sub-tab" data-scope="today" data-val="exercise" data-tone="' + (exTotal && exDone >= exTotal ? 'good' : 'primary') + '">' +
            '<span class="qc-top"><span class="qc-title">오늘 운동</span><span class="qc-arrow">›</span></span>' +
            '<span class="qc-big">' + exDone + '/' + exTotal + '</span>' +
            '<span class="qc-sub">' + esc(exSub) + '</span>' + barSpan(exTotal ? Math.round((exDone / exTotal) * 100) : 0) +
          '</button>' +
        '</div>';

      body = heroHtml + timerHtml + goalHtml + quickHtml;
    }

    if (sub === 'cost') {
      const cgAlertHtml = cgAlertOn
        ? '<div class="cg-alert" role="alert"><span class="cg-alert-icon">!</span><span><b>이틀 연속 목표의 60% 미만</b> 취약 단원부터 30분</span></div>'
        : '';
      const cgStText = !costMin ? '시작 전' : cgSt === 'full' ? '확보 완료' : (cgSt === 'half' ? '60% 확보' : '진행 중');
      const costGuardHtml =
        '<div class="card cg-card" data-status="' + cgSt + '">' +
          '<div class="card-head"><h3>원가 사수 <span class="cg-badge ' + cgSt + '">' + cgStText + '</span></h3>' +
            '<button type="button" class="link-btn sm" data-action="cg-edit">' + ICON.pencil + '<span>목표 ' + cgGoal + '분</span></button></div>' +
          '<div class="cg-top">' +
            '<div class="cg-big">' + costMin + '<span> / ' + cgGoal + '분</span></div>' +
            '<div class="cg-pct">' + cgPct + '%</div>' +
          '</div>' +
          '<div class="cg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + cgGoal + '" aria-valuenow="' + Math.min(costMin, cgGoal) + '" aria-label="원가 사수 게이지">' +
            '<span class="cg-fill" style="width:' + cgPct + '%"></span>' +
            '<i class="cg-mark half" style="left:' + Math.round((cgHalf / cgGoal) * 100) + '%"></i>' +
          '</div>' +
          '<div class="cg-scale"><span>0분</span><span>60% · ' + cgHalf + '분</span><span>목표 ' + cgGoal + '분</span></div>' +
          '<div class="cg-quick">' +
            '<button type="button" class="q-btn plus" data-action="add-time" data-subject="cost" data-sec="900" aria-label="원가 15분 더하기">+15</button>' +
            '<button type="button" class="q-btn plus" data-action="add-time" data-subject="cost" data-sec="1800" aria-label="원가 30분 더하기">+30</button>' +
            '<button type="button" class="q-btn plus" data-action="add-time" data-subject="cost" data-sec="3000" aria-label="원가 50분 더하기">+50</button>' +
            '<button type="button" class="q-btn direct" data-action="manual-time" data-subject="cost">직접</button>' +
          '</div>' +
        '</div>';

      const rotRows = state.rotation.map((rule) => {
        const item = rotItem(rule, k);
        const on = !!rts[rule.id];
        return '<div class="rot-big' + (on ? ' on' : '') + '" data-subject="' + rule.subject + '" data-action="rot-toggle" data-id="' + rule.id + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
          '<span class="checkbox">' + (on ? ICON.check : '') + '</span>' +
          '<span class="task-subj" data-subject="' + rule.subject + '">' + subjectShort(rule.subject) + '</span>' +
          '<span class="rot-big-text">' + esc(item || '오늘 항목 없음') + '</span>' +
          '<button type="button" class="icon-btn sm ghost" data-action="rot-edit" data-id="' + rule.id + '" aria-label="로테이션 편집">' + ICON.pencil + '</button>' +
        '</div>';
      }).join('');
      const rotCard =
        '<div class="card rot-card">' +
          '<div class="card-head"><h3>오늘 선제 타격 <span class="rot-count">' + rotDone + '/' + rotTotal + '</span></h3>' +
            '<span class="rot-head-right"><span class="rot-day">' + WD_KR[weekdayIdx(k)] + '요일</span>' +
            '<button type="button" class="icon-btn info" data-action="rot-info" aria-label="정복 기준 보기">i</button></span></div>' +
          (state.rotation.length ? rotRows : '<div class="empty">로테이션이 없어요</div>') +
        '</div>';

      const weakManage =
        '<div class="card weak-counts">' +
          '<button type="button" class="wc danger" data-action="go-plan-weak"><b>' + wStatsH.danger.length + '</b><span>위험</span></button>' +
          '<button type="button" class="wc caution" data-action="go-plan-weak"><b>' + wStatsH.caution.length + '</b><span>주의</span></button>' +
          '<button type="button" class="wc done" data-action="go-plan-weak"><b>' + wStatsH.done.length + '</b><span>정복</span></button>' +
        '</div>' +
        '<button type="button" class="btn-manage" data-action="go-plan-weak">취약 단원 전체 관리 (' + wTotalN + '개) <span>›</span></button>';

      body = cgAlertHtml + costGuardHtml + rotCard + weakManage;
    }

    if (sub === 'routine') {
      const curBlock = ui.routineBlock || routineAutoBlock();
      const allItems = state.routine.map((r, i) => ({ r, i, on: !!rs[r.id], b: routineBlockOf(r) }));
      const seg =
        '<div class="seg seg4 block-seg" role="tablist" aria-label="시간대">' +
          ROUTINE_BLOCKS.map((b) => '<button type="button" role="tab" class="seg-btn' + (curBlock === b[0] ? ' active' : '') + '" data-action="routine-block" data-val="' + b[0] + '" aria-selected="' + (curBlock === b[0]) + '">' + b[1] + '</button>').join('') +
        '</div>';
      const cs = state.checklistState[k] || {};
      const clDone = state.checklist.filter((c) => cs[c.id]).length;
      const head =
        '<div class="routine-head">' +
          '<div class="routine-title"><b>생활 루틴</b><span>' + rDone + '/' + rTotal + '</span></div>' +
          '<div class="routine-actions">' +
            '<button type="button" class="btn btn-chip btn-sleep" data-action="sleep-rules">수면 규칙</button>' +
            '<button type="button" class="btn btn-chip" data-action="checklist-open">체크 ' + clDone + '/' + state.checklist.length + '</button>' +
            '<button type="button" class="btn btn-add" data-action="routine-add">＋ 추가</button>' +
          '</div>' +
        '</div>';
      const ni = routineNowInfo();
      let listHtml;
      if (curBlock === 'done') {
        const doneItems = allItems.filter((x) => x.on);
        listHtml = doneItems.length
          ? '<div class="done-grid">' + doneItems.map(({ r }) =>
              '<button type="button" class="done-tile" data-action="routine-toggle" data-id="' + r.id + '" title="' + esc(r.title) + '">' + ICON.check + '<span>' + esc(routineCaption(r).main) + '<small>' + esc(r.time) + '</small></span></button>'
            ).join('') + '</div>'
          : emptyCard('아직 완료한 루틴이 없어요', '완료한 항목은 시간대와 관계없이 여기에 모여요.',
              'data-action="routine-block" data-val="' + routineAutoBlock() + '"', '지금 시간대 보기');
      } else {
        const rows = allItems.filter((x) => x.b === curBlock);
        listHtml = rows.length
          ? '<div class="card routine-card">' + rows.map(({ r, i, on }) => {
              const isNow = i === ni.hi;
              const tag = isNow ? (ni.kind === 'now' ? '지금' : (ni.kind === 'next' ? '다음' : '')) : '';
              return routineRow(r, on, tag);
            }).join('') + '</div>'
          : emptyCard('이 시간대에 등록된 루틴이 없어요', '시작 시간에 따라 자동으로 분류돼요.', 'data-action="routine-add"', '루틴 추가');
      }
      body = head + seg + listHtml;
    }

    if (sub === 'exercise') {
      const exSub = ui.exerciseSub === 'focus' ? 'focus' : 'ex';
      const seg =
        '<div class="seg seg2 ex-seg" role="tablist" aria-label="운동 또는 집중">' +
          '<button type="button" role="tab" class="seg-btn' + (exSub === 'ex' ? ' active' : '') + '" data-action="exercise-sub" data-val="ex" aria-selected="' + (exSub === 'ex') + '">오늘 운동</button>' +
          '<button type="button" role="tab" class="seg-btn' + (exSub === 'focus' ? ' active' : '') + '" data-action="exercise-sub" data-val="focus" aria-selected="' + (exSub === 'focus') + '">폰 집중</button>' +
        '</div>';
      let inner = '';
      if (exSub === 'ex') {
        const exRows = exD && exD.items.length ? exD.items.map((it) => {
          const on = !!exSt[it.id];
          return '<div class="ex-big' + (on ? ' on' : '') + '" data-action="ex-toggle" data-id="' + it.id + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
            '<span class="checkbox">' + (on ? ICON.check : '') + '</span>' +
            '<span class="ex-text">' + esc(it.text) + '</span>' +
            '<button type="button" class="icon-btn sm ghost" data-action="ex-edit" data-day="' + exD.day + '" data-id="' + it.id + '" aria-label="운동 동작 편집">' + ICON.pencil + '</button>' +
          '</div>';
        }).join('') : '<div class="empty">운동 동작이 없어요. 아래 "＋ 동작 추가"로 만들어 보세요.</div>';
        const exMeta = (PD.exerciseInfo && PD.exerciseInfo.equipment) || '';
        inner =
          '<div class="card exercise-card">' +
            '<div class="card-head"><h3>오늘의 운동 <span class="ex-day-badge">' + WD_KR[weekdayIdx(k)] + ' · ' + esc(exD ? exD.title : '') + '</span></h3>' +
              '<button type="button" class="link-btn sm" data-action="ex-day-edit" data-day="' + (exD ? exD.day : 0) + '">분류 편집</button></div>' +
            '<div class="ex-tip">' + esc(PD.exerciseInfo.safetyTip) + '</div>' +
            (exMeta ? '<div class="ex-equip">준비: ' + esc(exMeta) + '</div>' : '') +
            '<div class="ex-list">' + exRows + '</div>' +
            '<div class="ex-foot"><span class="routine-count">' + exDone + '/' + exTotal + ' 완료</span><button type="button" class="link-btn" data-action="ex-add" data-day="' + (exD ? exD.day : 0) + '">＋ 동작 추가</button></div>' +
          '</div>';
      } else {
        const dist = Math.max(0, Math.round(num(foc.distractions, 0)));
        const kept = !!foc.kept;
        const focusAppsHtml = state.focusApps.length ? state.focusApps.slice(0, 4).map((a) => '<span class="allow-chip">' + esc(a.text) + '</span>').join('') : '<span class="empty-inline">허용 앱이 없어요</span>';
        const schedHtml = '<div class="focus-sched">' + PD.focus.schedule.map((b) => '<span class="fs-chip"><span>' + esc(b.label) + '</span><b>' + esc(b.time) + '</b></span>').join('') + '</div>';
        inner =
          '<div class="card focus-card">' +
            '<div class="card-head"><h3>폰 집중 모드</h3><button type="button" class="link-btn sm" data-action="focus-guide">설정 방법</button></div>' +
            '<button type="button" class="focus-toggle' + (focusOn ? ' on' : '') + '" data-action="focus-toggle" role="switch" aria-checked="' + focusOn + '">' +
              '<span class="focus-emoji">' + ICON.phoneOff + '</span>' +
              '<span class="focus-label"><b>집중 모드 체크</b><small>기기 설정 후 여기에 기록해요</small></span>' +
              '<span class="switch' + (focusOn ? ' on' : '') + '"><i></i></span>' +
            '</button>' +
            '<div class="focus-status">' +
              '<div class="fs-left"><div class="fs-label">오늘 딴짓</div><div class="fs-num">' + dist + '<span>회</span></div></div>' +
              '<div class="fs-dist-btns">' +
                '<button type="button" class="q-btn minus big" data-action="focus-distraction" data-delta="-1"' + (dist <= 0 ? ' disabled' : '') + ' aria-label="딴짓 횟수 빼기">−1</button>' +
                '<button type="button" class="q-btn plus big" data-action="focus-distraction" data-delta="1" aria-label="딴짓 횟수 더하기">+1</button>' +
              '</div>' +
              '<button type="button" class="kept-btn' + (kept ? ' on' : '') + '" data-action="focus-kept" aria-pressed="' + kept + '">' + (kept ? '✓ 집중 지킴' : '집중 지킴') + '</button>' +
            '</div>' +
            '<div class="focus-section-head"><span>허용 앱</span><button type="button" class="link-btn sm" data-action="focus-apps-edit">편집</button></div>' +
            '<div class="allow-chips">' + focusAppsHtml +
              (state.focusApps.length > 4 ? '<button class="allow-chip" data-action="focus-apps-edit">외 ' + (state.focusApps.length - 4) + '개</button>' : '') + '</div>' +
            '<div class="focus-section-head"><span>차단 시간표</span></div>' +
            schedHtml +
          '</div>';
      }
      body = seg + inner;
    }

    const el = $('#tab-today');
    el.innerHTML = subnav + body;
    updateMiniTimer();
    // Reserve a row for the pager only when custom routines need another page.
    if (el.querySelectorAll('.routine-big').length > 8) {
      paginate(el, '.routine-big', 'routine-' + (ui.routineBlock || routineAutoBlock()), 7);
    }
    paginate(el, '.done-tile', 'completed', 10);
    paginate(el, '.ex-big', 'exercise', 5);
  }

  function weakRowHtml(u, compact) {
    return '<div class="weak-row" data-id="' + u.id + '" data-status="' + u.status + '" data-subject="' + u.subject + '">' +
      '<button type="button" class="weak-status ' + u.status + '" data-action="weak-cycle" data-id="' + u.id + '" aria-label="' + esc(u.title) + ' 상태 전환 (' + WEAK_LABEL[u.status] + ' → ' + WEAK_LABEL[weakNext(u.status)] + ')" title="눌러서 상태 전환">' + WEAK_LABEL[u.status] + '</button>' +
      '<div class="weak-main">' +
        '<div class="weak-title"><span>' + esc(u.title) + '</span>' + (u.tag ? '<span class="mini-badge mgmt">' + esc(u.tag) + '</span>' : '') + '</div>' +
        (u.memo ? '<div class="weak-memo">' + esc(u.memo) + '</div>' : '') +
        (compact ? '' : '<div class="weak-meta">최근 복습 ' + (u.lastReview ? mdLabel(u.lastReview) + ' (' + WD_KR[weekdayIdx(u.lastReview)] + ')' : '기록 없음') + '</div>') +
      '</div>' +
      '<button type="button" class="icon-btn sm ghost" data-action="weak-edit" data-id="' + u.id + '" aria-label="취약 단원 편집">' + ICON.pencil + '</button>' +
    '</div>';
  }

  /* ================================================================= PLAN */
  function renderPlan() {
    const k = todayKey();
    const st = stageInfo(k);
    const ov = overallPct();
    const cw = currentWeekNum(k);
    const p = period();
    const gsDue = k >= p.gsCheck && k < p.newBookBan;
    const wStats = weakStats();
    const doneWeeks = state.weeks.filter(weekComplete).length;
    const totalWeeks = state.weeks.length || 25;
    const sub = ui.planSub;

    const subnav = subnavHtml([
      { scope: 'plan', val: 'books', label: '교재', active: sub === 'books' },
      { scope: 'plan', val: 'weak', label: '취약 단원', active: sub === 'weak', badge: wStats.danger.length ? String(wStats.danger.length) : '✓', tone: wStats.danger.length ? 'bad' : 'good' },
      { scope: 'plan', val: 'weeks', label: '25주차', active: sub === 'weeks', badge: doneWeeks + '/' + totalWeeks }
    ]);

    let body = '';

    if (sub === 'books') {
      const books = state.books.filter(bookIncluded);
      const finished = books.filter(book => bookPct(book) >= 100).length;
      const summaryHtml =
        '<div class="card ps-card">' +
          '<div class="ps-top">' +
            '<div class="ps-left"><div class="ps-label">전체 교재 진도</div><div class="ps-big">' + ov + '<span>%</span></div>' +
              '<div class="ps-sub">' + (st.num >= 1 && st.num <= 3 ? st.name + ' ' + Math.round(st.frac * 100) + '% 지점 · 목표 대비 진단은 통계 탭' : (st.num === 0 ? '개강 전 · 1단계 ' + stageRangeLabel(1) : '25주 완료')) + '</div></div>' +
            '<div class="ps-ring" style="color:var(--primary)">' + ringSvg(ov, 92, 10) + '<span class="ps-ring-txt"><span>' + finished + '/' + books.length + '</span><small>완료</small></span></div>' +
          '</div>' +
          '<div class="ps-subjects">' +
            PD.subjects.map((s) => {
              const pc = subjectPct(s.id);
              return '<div class="ps-srow" data-subject="' + s.id + '"><span class="dot"></span><span class="ps-sname">' + s.name + '</span><div class="bar"><span style="width:' + pc + '%"></span></div><span class="ps-spct">' + pc + '%</span></div>';
            }).join('') +
          '</div>' +
        '</div>';

      /* roadmap */
      const stageCards = PD.stages.map((sg) => {
        const n = sg.num;
        let cls, label;
        if (st.num === 4 || st.num > n) { cls = 'done'; label = '완료'; }
        else if (st.num === n) { cls = 'current'; label = '진행 중'; }
        else { cls = 'upcoming'; label = (st.num === 0 && n === 1) ? '곧 시작' : '예정'; }
        const tasks = sg.tasks.map((t) => {
          const isAll = t.subject === 'all';
          return '<div class="stage-task"><span class="task-subj" data-subject="' + (isAll ? 'all' : t.subject) + '">' + (isAll ? '전과목' : subjectShort(t.subject)) + '</span><span>' + esc(t.text) + '</span></div>';
        }).join('');
        return '<div class="stage-card ' + cls + '">' +
          '<div class="stage-head"><span class="stage-badge">' + sg.name + '</span><span class="stage-period">' + stageRangeLabel(n) + ' · ' + stageWeeksLabel(n) + '</span><span class="stage-state ' + cls + '">' + label + '</span></div>' +
          '<div class="stage-title">' + esc(sg.title) + '</div>' +
          '<div class="stage-goal">' + esc(sg.goal) + '</div>' +
          '<div class="stage-tasks">' + tasks + '</div>' +
        '</div>';
      });
      const stageBar = switcher('stage', PD.stages.map(s => s.name), clamp(st.num - 1, 0, 2));
      const roadmapHtml = stageBar + stageCards[positions.get('stage')];

      /* books */
      const bookCards = PD.subjects.map((s) => {
        const cards = subjectBooks(s.id).map((b) => {
          const pct = bookPct(b);
          const isNine = b.kind === 'nine';
          const arr = isNine ? (state.bookState[b.id] || new Array(b.items || 9).fill(false)) : null;
          const doneN = isNine ? arr.filter(Boolean).length : 0;
          const hiddenOptional = b.optional && !state.gsAdded;
          let cardBody;
          if (hiddenOptional) {
            cardBody = '<div class="gs-box"><span class="mini-badge' + (gsDue ? ' due' : '') + '">4월 말 점검</span><span class="gs-text">4월 말에 200제·하끝 상태 보고 추가 여부 결정 — 덜 익었으면 패스</span>' +
              '<button type="button" class="btn btn-soft btn-sm" data-action="gs-toggle">추가함으로 표시</button></div>';
          } else if (isNine) {
            cardBody = '<div class="nine-grid" style="--c:var(--s-' + b.subject + ');--cs:var(--s-' + b.subject + '-soft)">' +
              arr.map((on, i) => '<button type="button" class="nine-btn' + (on ? ' on' : '') + '" data-action="nine-toggle" data-id="' + b.id + '" data-idx="' + i + '" aria-pressed="' + on + '" aria-label="' + (i + 1) + '번 문제">' + (on ? ICON.check : '') + '<span>' + (i + 1) + '</span></button>').join('') +
              '</div><div class="nine-info" data-nine-info="' + b.id + '">' + doneN + ' / ' + arr.length + '문제 완료</div>';
          } else {
            cardBody = '<div class="book-slider-row" style="--c:var(--s-' + b.subject + ')">' +
              '<button type="button" class="step-btn" data-action="book-step" data-id="' + b.id + '" data-delta="-5" aria-label="5% 줄이기">−5</button>' +
              '<input type="range" min="0" max="100" step="5" value="' + pct + '" data-range-book="' + b.id + '" style="--c:var(--s-' + b.subject + ');--p:' + pct + '%" aria-label="' + esc(b.title) + ' 진행률">' +
              '<button type="button" class="step-btn" data-action="book-step" data-id="' + b.id + '" data-delta="5" aria-label="5% 늘리기">+5</button>' +
            '</div>';
          }
          const targetChips = b.targets.map((tv, i) => '<span class="t-chip"><i>' + (i + 1) + '단계</i>' + tv + '%</span>').join('');
          return '<div class="book-card" data-book="' + b.id + '">' +
            '<div class="book-top">' +
              '<div class="book-title">' + esc(b.title) + (b.status ? ' <span class="mini-badge status">' + esc(b.status) + '</span>' : '') + (b.optional ? ' <span class="mini-badge">조건부</span>' : '') + (isNine ? ' <span class="mini-badge">문제별</span>' : '') + '</div>' +
              '<span class="book-pct" data-book-pct="' + b.id + '">' + (hiddenOptional ? '제외' : pct + '%') + '</span>' +
              '<button type="button" class="icon-btn sm ghost" data-action="book-edit" data-id="' + b.id + '" aria-label="교재 편집">' + ICON.pencil + '</button>' +
            '</div>' +
            (b.note ? '<div class="book-note">' + esc(b.note) + '</div>' : '') +
            (hiddenOptional ? '' : '<div class="book-targets">' + targetChips + '</div>') +
            cardBody +
            (b.optional && state.gsAdded ? '<button type="button" class="link-btn sm" data-action="gs-toggle">조건부 추가 해제</button>' : '') +
          '</div>';
        }).join('');

        const sg = state.settings.subjectGoals[s.id] || { early: 0, late: 0 };
        return '<div class="card subject-card" data-subject="' + s.id + '">' +
          '<div class="subj-head"><span class="dot big"></span>' +
            '<div class="subj-title"><b>' + s.name + '</b><span>' + (s.tag ? s.tag + ' · ' : '') + '일 ' + num(sg.early) + 'h → ' + num(sg.late) + 'h</span></div>' +
            '<span class="subj-pct">' + subjectPct(s.id) + '%</span>' +
            '<button type="button" class="icon-btn sm" data-action="book-add" data-subject="' + s.id + '" aria-label="' + s.name + ' 교재 추가">' + ICON.plus + '</button>' +
          '</div>' +
          '<div class="book-list">' + (cards || '<div class="empty">교재가 없어요. + 로 추가하세요.</div>') + '</div>' +
        '</div>';
      });
      const booksBar = switcher('books', ['전체', ...PD.subjects.map(s => s.short)]);
      const selected = positions.get('books');
      body = booksBar + (selected ? bookCards[selected - 1] : summaryHtml + roadmapHtml);
    } else if (sub === 'weak') {
      const weakCards = PD.subjects.map((s) => {
        const list = state.weakUnits.filter((u) => u.subject === s.id).slice().sort((a, b) => WEAK_ORDER.indexOf(a.status) - WEAK_ORDER.indexOf(b.status));
        const c = { danger: 0, caution: 0, done: 0 };
        list.forEach((u) => { c[u.status]++; });
        const hint = (PD.weakHints && PD.weakHints[s.id]) || '발견하면 바로 추가하세요';
        return '<div class="card weak-subject-card" data-subject="' + s.id + '">' +
          '<div class="subj-head"><span class="dot big"></span>' +
            '<div class="subj-title"><b>' + s.name + '</b><span>위험 ' + c.danger + ' · 주의 ' + c.caution + ' · 정복 ' + c.done + '</span></div>' +
            '<button type="button" class="icon-btn sm" data-action="weak-add" data-subject="' + s.id + '" aria-label="' + s.name + ' 취약 단원 추가">' + ICON.plus + '</button>' +
          '</div>' +
          (list.length ? '<div class="weak-list">' + list.map((u) => weakRowHtml(u, false)).join('') + '</div>'
            : '<div class="weak-empty"><b>등록한 취약 단원이 없어요</b><span>' + esc(hint) + '</span><button type="button" class="btn btn-sm" data-action="weak-add" data-subject="' + s.id + '">＋ 단원 추가</button></div>') +
        '</div>';
      });
      body =
        '<div class="sec-head"><h2>취약 단원 집중 관리</h2><span class="sec-sub">위험 ' + wStats.danger.length + ' · 주의 ' + wStats.caution.length + ' · 정복 ' + wStats.done.length + '</span></div>' +
        '<div class="weak-tip"><b>위험 → 주의 → 정복</b> 순으로 상태를 바꾸면<br>오늘 날짜로 복습이 기록돼요.</div>' +
        switcher('weak', PD.subjects.map(s => s.short + ' ' + state.weakUnits.filter(u => u.subject === s.id).length),
          Math.max(0, PD.subjects.findIndex(s => state.weakUnits.some(u => u.subject === s.id)))) +
        weakCards[positions.get('weak')];
    } else {
      /* 25주차 — 범위 버튼(1~6 / 7~14 / 15~25) + 버튼형 주차 목록 → 탭하면 주차 체크 바텀시트 */
      const cwText = cw >= 1 && cw <= 25 ? '이번 주 ' + cw + '주차' : (cw < 1 ? (k >= p.start ? '1주차 ' + mdLabel(weekAnchor()) + ' 시작' : '개강 전') : '25주 종료');
      const ranges = [['1-6', '1~6주'], ['7-14', '7~14주'], ['15-25', '15~25주']];
      if (state.weeks.some(w => w.num > 25)) ranges.push(['26-99', '추가']);
      let rng = ranges.some(r => r[0] === ui.weeksRange) ? ui.weeksRange : null;
      if (!rng) rng = (cw <= 6) ? '1-6' : (cw >= 7 && cw <= 14 ? '7-14' : '15-25');
      if (!ui.weeksRange && !positions.has('week-' + rng)) revealId = String(cw);
      ui.weeksRange = rng;
      const ab = rng.split('-').map(Number);
      const rangeSeg =
        '<div class="seg seg3 week-range" role="tablist" aria-label="주차 범위">' +
          ranges.map((r) => '<button type="button" role="tab" class="seg-btn' + (rng === r[0] ? ' active' : '') + '" data-action="weeks-range" data-val="' + r[0] + '" aria-selected="' + (rng === r[0]) + '">' + r[1] + '</button>').join('') +
        '</div>';
      const sumHtml =
        '<div class="card weeks-bar">' +
          '<div class="wb-frac"><b>' + doneWeeks + '</b><span> / ' + totalWeeks + '주 완료</span><i>' + esc(cwText) + '</i></div>' +
          '<div class="wb-actions">' +
            (cw >= 1 && cw <= 25 && state.weeks.some((w) => w.num === cw) ? '<button type="button" class="btn btn-chip" data-action="week-jump">이번 주</button>' : '') +
            '<button type="button" class="btn btn-add" data-action="week-add">＋ 주차</button>' +
          '</div>' +
        '</div>';
      const list = state.weeks.filter((w) => w.num >= ab[0] && w.num <= ab[1]).sort((a, b) => a.num - b.num);
      const tiles = list.length ? list.map((w) => {
        const done = weekTasksDone(w);
        const all = w.tasks.length;
        const complete = weekComplete(w);
        const isCur = w.num === cw;
        const isNext = cw < 1 && k >= p.start && w.num === 1;
        return '<button type="button" class="week-tile' + (isCur ? ' current' : '') + (complete ? ' complete' : '') + '" data-action="week-open" data-num="' + w.num + '">' +
          '<span class="wt-top"><b>' + w.num + '주차</b>' + (isCur ? '<i class="wt-now">이번 주</i>' : (isNext ? '<i class="wt-now">곧 시작</i>' : '')) +
            '<span class="wt-prog' + (complete ? ' done' : '') + '">' + (complete ? '✓ ' : '') + done + '/' + all + '</span></span>' +
          '<span class="wt-date">' + esc(w.dateText || '') + '</span>' +
          '<span class="wt-bar"><span style="width:' + (all ? Math.round((done / all) * 100) : 0) + '%"></span></span>' +
        '</button>';
      }).join('') : emptyCard('등록된 주차가 없어요', '목표와 할 일을 추가해 보세요.', 'data-action="week-add"', '주차 추가');
      body = rangeSeg + sumHtml + '<div class="week-grid">' + tiles + '</div>';
    }

    const root = $('#tab-plan');
    root.innerHTML = subnav + body;
    const largeBook = root.querySelector('.nine-grid') || $$('.book-card', root).some(row => row.offsetHeight > 205);
    paginate(root, '.book-card', 'book-' + positions.get('books'), largeBook ? 1 : 2,
      row => row.querySelector('.book-title').textContent.slice(0, 9));
    for (const book of root.querySelectorAll('.book-card:not([hidden])')) {
      paginate(book, '.nine-btn', 'problems-' + book.dataset.book, 9);
    }
    // A two-line title and memo can make a row twice as tall as an ordinary one.
    const unitRows = $$('.weak-row', root);
    const tallUnit = unitRows.some(row => row.offsetHeight > 106);
    paginate(root, '.weak-row', 'unit-' + positions.get('weak'), tallUnit ? 2 : 3);
    paginate(root, '.week-tile', 'week-' + ui.weeksRange, 8, row => row.dataset.num + '주차부터');
  }

  /* ================================================================= EXAM */
  function renderExam() {
    const sf = ui.examSubject;
    const gf = ui.examGrade;
    const subjects = sf === 'all' ? PD.subjects : PD.subjects.filter((s) => s.id === sf);

    const inScope = state.exams.filter((ex) => (sf === 'all' || ex.subject === sf));
    let totO = 0, totD = 0, totX = 0;
    inScope.forEach((ex) => { const c = examCounts(ex); totO += c.O; totD += c.D; totX += c.X; });
    const tot = totO + totD + totX;
    const oPct = tot ? Math.round((totO / tot) * 100) : 0;
    const dPct = tot ? Math.round((totD / tot) * 100) : 0;
    const xPct = tot ? Math.max(0, 100 - oPct - dPct) : 0;

    const scope = sf === 'all' ? '전 과목' : subjectById(sf).name;
    const standards = [
      ['O', '바로 버림', '10초 안에 풀이가 떠오르고 실수 없이 맞힌 문제예요.', totO],
      ['D', '2회독', '맞혔지만 풀이를 헤맸거나 시간이 오래 걸린 문제예요.', totD],
      ['X', '끝까지', '틀렸거나 풀이 방향을 못 잡았거나 함정에 걸린 문제예요.', totX]
    ];
    const infoHtml =
      '<div class="sec-head"><h2>문제별 채점 기준</h2><span class="sec-sub">' + scope + ' · ' + tot + '문제</span></div>' +
      standards.map(([grade, label, description, count]) =>
        '<div class="card standard"><span class="mark-chip ' + grade.toLowerCase() + '">' + MARK_LABEL[grade] + '</span>' +
          '<div><h3>' + label + '<small>' + count + '문제</small></h3><p>' + description + '</p></div></div>'
      ).join('') +
      '<p class="criteria-note">개정 전 기준을 적용한 문제와 지나치게 지엽적인 소문항은 건너뛰세요.</p>' +
      '<button class="btn btn-primary" data-action="view" data-key="examMode" data-index="0">문제 기록으로 돌아가기</button>';

    const subjChips = ['all'].concat(PD.subjects.map((s) => s.id)).map((id) => {
      const label = id === 'all' ? '전체' : subjectById(id).short;
      return '<button type="button" class="seg-btn' + (sf === id ? ' active' : '') + '" data-action="exam-filter-subject" aria-pressed="' + (sf === id) + '" data-val="' + id + '"' + (id !== 'all' ? ' style="--c:var(--s-' + id + ');--cs:var(--s-' + id + '-soft)"' : '') + '>' + label + '</button>';
    }).join('');

    const gradeChips = [['all', '전체'], ['O', 'O'], ['D', '△'], ['X', 'X']].map((g) => {
      return '<button type="button" class="seg-btn grade' + (gf === g[0] ? ' active' : '') + '" data-action="exam-filter-grade" aria-pressed="' + (gf === g[0]) + '" data-val="' + g[0] + '"' + (g[0] !== 'all' ? ' data-mark="' + g[0] + '"' : '') + '>' + g[1] + '</button>';
    }).join('');

    const filterHtml =
      '<div class="filter-row"><span>과목</span><div class="seg seg5" role="group" aria-label="과목">' + subjChips + '</div></div>' +
      '<div class="filter-row"><span>표시</span><div class="seg seg4" role="group" aria-label="문제 표시">' + gradeChips + '</div></div>';

    const summaryHtml =
      '<div class="card exam-summary">' +
        '<div class="es-top"><div><div class="es-label">' + (sf === 'all' ? '전 과목' : subjectById(sf).name) + ' 표시 현황</div><div class="es-big">' + tot + '<span>문제</span></div></div>' +
          '<div class="es-pills"><span class="pill o">O ' + totO + '</span><span class="pill d">△ ' + totD + '</span><span class="pill x">X ' + totX + '</span></div></div>' +
        '<div class="ratio-bar big"><span class="r-o" style="width:' + oPct + '%"></span><span class="r-d" style="width:' + dPct + '%"></span><span class="r-x" style="width:' + xPct + '%"></span></div>' +
        '<div class="es-desc">' + (tot ? '복습 대상(△+X) <b>' + (totD + totX) + '문제</b> · O 비율 ' + oPct + '%' : '문제를 풀 때마다 아래 O·△·X를 눌러 기록하세요.') + '</div>' +
      '</div>';

    const sections = subjects.map((s) => {
      const list = state.exams.filter((ex) => ex.subject === s.id).sort((a, b) => (b.year - a.year) || String(a.round).localeCompare(String(b.round)));
      const filtered = gf === 'all' ? list : list.filter((ex) => (examCounts(ex)[gf] || 0) > 0);
      const cards = filtered.map((ex) => {
        const c = examCounts(ex);
        const n = ex.marks.length;
        const t = c.O + c.D + c.X;
        const op = t ? Math.round((c.O / t) * 100) : 0, dp = t ? Math.round((c.D / t) * 100) : 0, xp = t ? Math.max(0, 100 - op - dp) : 0;
        const last = n ? ex.marks[n - 1] : null;
        return '<div class="exam-card' + (gf !== 'all' ? ' filtered' : '') + '" data-exam="' + ex.id + '">' +
          '<div class="exam-top"><div class="exam-name"><b>' + ex.year + '학년도</b><span class="exam-round">' + esc(ex.round || '1회') + '</span>' + (ex.total > 0 ? '<span class="exam-total">총 ' + ex.total + '문항</span>' : '') + '</div>' +
            '<div class="exam-tools">' +
              '<button type="button" class="icon-btn sm ghost" data-action="exam-undo" data-id="' + ex.id + '"' + (n ? '' : ' disabled') + ' aria-label="마지막 표시 되돌리기">' + ICON.undo + '</button>' +
              '<button type="button" class="icon-btn sm ghost" data-action="exam-edit" data-id="' + ex.id + '" aria-label="회차 편집">' + ICON.pencil + '</button>' +
            '</div></div>' +
          (ex.memo ? '<div class="exam-memo">' + esc(ex.memo) + '</div>' : '') +
          '<div class="exam-marks" role="group" aria-label="' + ex.year + '학년도 ' + esc(ex.round) + ' 문제 표시">' +
            '<button type="button" class="mark o' + (gf === 'O' ? ' focus' : '') + '" data-action="exam-mark" data-id="' + ex.id + '" data-mark="O" aria-label="O 바로 버림 추가"><span class="mk">O</span><b>' + c.O + '</b><small>바로 버림</small></button>' +
            '<button type="button" class="mark d' + (gf === 'D' ? ' focus' : '') + '" data-action="exam-mark" data-id="' + ex.id + '" data-mark="D" aria-label="△ 2회독 추가"><span class="mk">△</span><b>' + c.D + '</b><small>2회독</small></button>' +
            '<button type="button" class="mark x' + (gf === 'X' ? ' focus' : '') + '" data-action="exam-mark" data-id="' + ex.id + '" data-mark="X" aria-label="X 끝까지 추가"><span class="mk">X</span><b>' + c.X + '</b><small>끝까지</small></button>' +
          '</div>' +
          '<div class="ratio-bar"><span class="r-o" style="width:' + op + '%"></span><span class="r-d" style="width:' + dp + '%"></span><span class="r-x" style="width:' + xp + '%"></span></div>' +
          '<div class="exam-foot"><span>표시 ' + n + (ex.total > 0 ? ' / ' + ex.total : '') + '문제</span><span class="exam-hint">' + (last ? '마지막 표시 ' + MARK_LABEL[last] : 'O·△·X를 눌러 추가') + '</span></div>' +
        '</div>';
      }).join('');

      return '<div class="exam-section" data-subject="' + s.id + '">' +
        '<div class="exam-subject-head"><span class="dot big"></span><b>' + s.name + '</b><span class="es-count">' + filtered.length + '회차</span>' +
          '<button type="button" class="link-btn" data-action="exam-add" data-subject="' + s.id + '">＋ 회차 추가</button></div>' +
        '<div class="exam-list">' + (cards || '<div class="card empty">' + (gf !== 'all' ? MARK_LABEL[gf] + ' 표시가 있는 회차가 없어요.' : '회차가 없어요. "＋ 회차 추가"로 만들어 보세요.') + '</div>') + '</div>' +
      '</div>';
    });

    const root = $('#tab-exam');
    root.innerHTML = panels('examMode', [
      ['문제 기록', filterHtml + summaryHtml + sections.join('')],
      ['채점 기준', infoHtml]
    ]);
    if (positions.get('examMode') !== 0) return;
    paginate(root, '.exam-card', 'exam-' + sf + '-' + gf, 1, row => {
      const subject = subjectShort(row.closest('.exam-section').dataset.subject);
      return subject + ' ' + row.querySelector('.exam-name b').textContent.replace('학년도', '') +
        ' ' + row.querySelector('.exam-round').textContent;
    }, root.lastElementChild);
    const active = root.querySelector('.exam-card:not([hidden])');
    if (!active && gf !== 'all') {
      $$('.exam-section', root).forEach(section => section.remove());
      root.insertAdjacentHTML('beforeend', emptyCard(MARK_LABEL[gf] + ' 표시가 있는 회차가 없어요',
        scope + '에서 다른 표시를 선택하거나 전체 회차를 확인하세요.',
        'data-action="exam-filter-grade" data-val="all"', '전체 회차 보기'));
      return;
    }
    const current = active ? active.closest('.exam-section') : root.querySelector('.exam-section');
    for (const section of root.querySelectorAll('.exam-section')) {
      section.hidden = section !== current;
    }
  }

  /* ================================================================ STATS */
  function niceMaxHours(h) {
    const cands = [4, 8, 12, 16, 20, 24, 32, 40, 48, 60, 72, 80, 100, 120];
    for (let i = 0; i < cands.length; i++) if (cands[i] >= h) return cands[i];
    return Math.ceil(h / 20) * 20;
  }
  function fmtAxis(h) {
    if (h === 0) return '0';
    return (Math.round(h * 10) / 10) + 'h';
  }

  function stackedBarsSvg(items, aria) {
    const W = 360, H = 210, padL = 32, padR = 6, padT = 22, padB = 30;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const maxSec = Math.max.apply(null, items.map((it) => it.total).concat([3600]));
    const maxH = niceMaxHours(maxSec / 3600);
    const y = (h) => padT + plotH - (h / maxH) * plotH;
    let svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria || '공부 시간 막대 차트') + '">';
    for (let i = 0; i <= 4; i++) {
      const hv = (maxH * i) / 4;
      const yy = y(hv);
      svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" class="grid-line"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end" class="axis-txt">' + fmtAxis(hv) + '</text>';
    }
    const n = items.length;
    const slot = plotW / n;
    const bw = Math.min(slot * 0.58, 46);
    items.forEach((it, i) => {
      const cx = padL + slot * (i + 0.5);
      const x = cx - bw / 2;
      let acc = 0;
      PD.subjects.forEach((s) => {
        const sec = it.parts[s.id] || 0;
        if (sec <= 0) return;
        const h0 = acc / 3600, h1 = (acc + sec) / 3600;
        const yTop = y(h1), yBot = y(h0);
        const hh = Math.max(1.5, yBot - yTop);
        svg += '<rect x="' + x.toFixed(1) + '" y="' + (yBot - hh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="2.5" fill="var(--s-' + s.id + ')"/>';
        acc += sec;
      });
      if (it.total > 0) {
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (y(it.total / 3600) - 6).toFixed(1) + '" text-anchor="middle" class="bar-val">' + fmtHoursShort(it.total) + '</text>';
      }
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle" class="axis-txt' + (it.today ? ' today' : '') + '">' + esc(it.label) + '</text>';
    });
    svg += '</svg>';
    return svg;
  }

  function shareChartSvg(rows) {
    const W = 360, rowH = 62, H = rows.length * rowH + 4;
    const maxV = Math.max.apply(null, rows.map((r) => Math.max(r.actual, r.target)).concat([10]));
    const scaleMax = Math.ceil(maxV / 10) * 10;
    let svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="과목별 비중 실제 대 목표 비교 차트">';
    rows.forEach((r, i) => {
      const yy = i * rowH;
      svg += '<text x="0" y="' + (yy + 13) + '" class="share-name" fill="var(--s-' + r.id + ')">' + esc(r.name) + '</text>';
      svg += '<text x="' + W + '" y="' + (yy + 13) + '" text-anchor="end" class="axis-txt">실제 ' + Math.round(r.actual) + '% · 목표 ' + Math.round(r.target) + '%</text>';
      svg += '<rect x="0" y="' + (yy + 22) + '" width="' + W + '" height="12" rx="6" fill="var(--track)"/>';
      const aw = r.actual > 0 ? Math.max(8, (W * r.actual) / scaleMax) : 0;
      if (aw > 0) svg += '<rect x="0" y="' + (yy + 22) + '" width="' + aw.toFixed(1) + '" height="12" rx="6" fill="var(--s-' + r.id + ')"/>';
      svg += '<rect x="0" y="' + (yy + 39) + '" width="' + W + '" height="8" rx="4" fill="var(--track)"/>';
      const tw = r.target > 0 ? Math.max(6, (W * r.target) / scaleMax) : 0;
      if (tw > 0) svg += '<rect x="0" y="' + (yy + 39) + '" width="' + tw.toFixed(1) + '" height="8" rx="4" fill="var(--s-' + r.id + '-soft)" stroke="var(--s-' + r.id + ')" stroke-width="1.2"/>';
    });
    svg += '</svg>';
    return svg;
  }

  function weekSummary(wk) {
    const parts = {}; let total = 0;
    PD.subjects.forEach((s) => { parts[s.id] = 0; });
    for (let i = 0; i < 7; i++) {
      const d = addDays(wk, i);
      const l = logOf(d);
      PD.subjects.forEach((s) => { const v = l[s.id] || 0; parts[s.id] += v; total += v; });
    }
    return { parts, total };
  }
  function rangeSummary(fromKey, toKey) {
    const parts = {}; let total = 0;
    PD.subjects.forEach((s) => { parts[s.id] = 0; });
    const n = daysBetween(fromKey, toKey);
    for (let i = 0; i <= n; i++) {
      const l = logOf(addDays(fromKey, i));
      PD.subjects.forEach((s) => { const v = l[s.id] || 0; parts[s.id] += v; total += v; });
    }
    return { parts, total };
  }
  function computeStreak(k) {
    const TH = 3600;
    let cur = 0;
    let d = dayTotal(k) >= TH ? k : addDays(k, -1);
    let guard = 0;
    while (dayTotal(d) >= TH && guard < 500) { cur++; d = addDays(d, -1); guard++; }
    const keys = Object.keys(state.logs).sort();
    let best = 0;
    if (keys.length) {
      const first = keys[0];
      const last = keys[keys.length - 1] > k ? keys[keys.length - 1] : k;
      const span = Math.min(1000, daysBetween(first, last));
      let run = 0;
      for (let i = 0; i <= span; i++) {
        if (dayTotal(addDays(first, i)) >= TH) { run++; if (run > best) best = run; }
        else run = 0;
      }
    }
    return { cur, best: Math.max(best, cur) };
  }

  function renderStats() {
    const k = todayKey();
    const st = stageInfo(k);
    const wStart = mondayOf(k);
    const wk = weekSummary(wStart);
    const wGoal = weeklyGoalSec();
    const wPct = wGoal > 0 ? Math.round((wk.total / wGoal) * 100) : 0;

    // 이번 주 pace 목표: 월요일~오늘까지의 일일 목표 합
    let paceTarget = 0;
    const elapsedDays = daysBetween(wStart, k) + 1;
    for (let i = 0; i < elapsedDays && i < 7; i++) paceTarget += dailyGoalSec(addDays(wStart, i));
    const paceDiff = wk.total - paceTarget;

    // 원가 사수 (주간 누적·연속 사수)
    const cgGoal = costGoalMin(), cgHalf = costHalfMin();
    const cgWeekDays = Math.max(1, Math.round(num(state.settings.costGuard.weekDays, 6)));
    const cgTargetMin = cgGoal * cgWeekDays;
    const wkCostMin = Math.floor((wk.parts.cost || 0) / 60);
    const cgWeekPct = cgTargetMin > 0 ? Math.round((wkCostMin / cgTargetMin) * 100) : 0;
    const cgStreak = costStreak(k);
    const cgTodayMin = costMinOf(k);
    const cgDotDays = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(k, -i);
      const m = costMinOf(d);
      cgDotDays.push({ label: i === 0 ? '오늘' : WD_KR[weekdayIdx(d)], st: costStatus(m), min: m });
    }

    // 최근 7일
    const last7 = rangeSummary(addDays(k, -6), k);
    const dayItems = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(k, -i);
      const l = logOf(d);
      const parts = {}; let total = 0;
      PD.subjects.forEach((s) => { parts[s.id] = l[s.id] || 0; total += parts[s.id]; });
      dayItems.push({ label: i === 0 ? '오늘' : WD_KR[weekdayIdx(d)], parts, total, today: i === 0 });
    }
    const weekItems = [];
    for (let i = 3; i >= 0; i--) {
      const ws = addDays(wStart, -7 * i);
      const sum = weekSummary(ws);
      weekItems.push({ label: i === 0 ? '이번 주' : (i === 1 ? '지난주' : i + '주 전'), parts: sum.parts, total: sum.total, today: i === 0 });
    }
    const chartItems = ui.chartMode === '4w' ? weekItems : dayItems;
    const chartTotal = chartItems.reduce((a, it) => a + it.total, 0);

    // 과목 목표 비중 (현재 단계 기준)
    const sgs = state.settings.subjectGoals;
    const gvals = PD.subjects.map((s) => ({ id: s.id, name: s.name, g: num(st.num >= 3 ? sgs[s.id].late : sgs[s.id].early, 0) }));
    const gsum = gvals.reduce((a, x) => a + x.g, 0) || 1;
    const shareRows = gvals.map((x) => {
      const actual = last7.total > 0 ? (last7.parts[x.id] / last7.total) * 100 : 0;
      return { id: x.id, name: x.name, actual, target: (x.g / gsum) * 100 };
    });
    const auditTarget = shareRows[0].target;
    const auditActual = shareRows[0].actual;
    const auditMin = Math.round(auditTarget);
    const auditMax = Math.round(Math.max(auditTarget, (num(sgs.audit.late) / (num(sgs.audit.late) + num(sgs.cost.late) + num(sgs.fin.late) + num(sgs.adv.late))) * 100));

    // 진도 진단
    const books = state.books.filter(bookIncluded);
    const diffs = [];
    if (st.num >= 1 && st.num <= 3) {
      books.forEach((b) => {
        const prev = st.num === 1 ? 0 : b.targets[st.num - 2];
        const cur = b.targets[st.num - 1];
        const exp = prev + (cur - prev) * st.frac;
        diffs.push({ id: b.id, subject: b.subject, act: bookPct(b), exp, diff: bookPct(b) - exp });
      });
    }
    const avgDiff = diffs.length ? diffs.reduce((a, d) => a + d.diff, 0) / diffs.length : 0;
    const subjDiffs = PD.subjects.map((s) => {
      const ds = diffs.filter((d) => d.subject === s.id);
      return { name: s.short, diff: ds.length ? ds.reduce((a, d) => a + d.diff, 0) / ds.length : 0 };
    });

    const streak = computeStreak(k);

    // 집중 · 루틴 (최근 7일)
    let activeDays7 = 0, keptDays7 = 0, dist7 = 0, routinePctSum = 0, focusRecordDays = 0;
    const focusDots = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(k, -i);
      const fs = state.focusState[d] || null;
      const rs = state.routineState[d] || null;
      const studied = dayTotal(d) > 0 || !!fs || !!(rs && Object.keys(rs).length > 0);
      const rDoneD = rs && state.routine.length ? state.routine.filter((r) => rs[r.id]).length : 0;
      const rPctD = state.routine.length ? (rDoneD / state.routine.length) * 100 : 0;
      if (studied) { activeDays7++; routinePctSum += rPctD; }
      if (fs) { focusRecordDays++; if (fs.kept) keptDays7++; dist7 += Math.max(0, num(fs.distractions, 0)); }
      focusDots.push({ label: i === 0 ? '오늘' : WD_KR[weekdayIdx(d)], state: fs && fs.kept ? 'kept' : (studied ? 'miss' : 'none') });
    }
    const routineAvg = activeDays7 ? Math.round(routinePctSum / activeDays7) : 0;

    // 신호등 진단
    const diag = [];
    // 1) 주간 60h
    if (wk.total <= 0) {
      diag.push({ level: 'info', title: '주간 ' + num(state.settings.goals.weekly) + 'h 달성', value: '기록 없음', desc: '이번 주(' + weekRangeLabel(wStart) + ') 아직 기록이 없어요. 스톱워치를 눌러 시작!' });
    } else {
      const paceRatio = paceTarget > 0 ? wk.total / paceTarget : 0;
      let lvl = 'bad';
      if (paceRatio >= 0.97 && paceRatio <= 1.15) lvl = 'good';
      else if (paceRatio > 1.15) lvl = 'good';
      else if (paceRatio >= 0.8) lvl = 'warn';
      diag.push({
        level: lvl, title: '주간 ' + num(state.settings.goals.weekly) + 'h 달성', value: wPct + '%',
        desc: '이번 주 ' + fmtH(wk.total) + ' / ' + fmtH(wGoal) + ' · 오늘까지 페이스 목표 ' + fmtH(paceTarget) + ' 대비 ' + (paceDiff >= 0 ? '+' : '−') + fmtH(Math.abs(paceDiff))
      });
    }
    // 2) 감사 비중
    if (last7.total <= 0) {
      diag.push({ level: 'info', title: '감사 비중(' + auditMin + '~' + auditMax + '%)', value: '기록 없음', desc: '최근 7일 기록이 쌓이면 비중을 진단해 드려요.' });
    } else {
      let lvl;
      if (Math.abs(auditActual - auditTarget) <= 3) lvl = 'good';
      else if (Math.abs(auditActual - auditTarget) <= 8) lvl = 'warn';
      else lvl = 'bad';
      const dir = auditActual < auditTarget ? '부족 — 감사 시간을 늘려야 해요' : '과다 — 계산 과목 시간이 밀리지 않았는지 확인';
      diag.push({
        level: lvl, title: '감사 비중 (목표 ' + auditMin + '~' + auditMax + '%)', value: Math.round(auditActual) + '%',
        desc: '최근 7일 감사 ' + fmtH(last7.parts.audit) + ' / 전체 ' + fmtH(last7.total) + ' · ' + (lvl === 'good' ? '목표 범위 안 — 절대 원칙 1 지키는 중' : dir)
      });
    }
    // 2-2) 원가 사수
    if (wk.total === 0 && k >= period().start) {
      diag.push({ level: 'info', title: '원가 사수', value: '기록 없음', desc: '하루 ' + cgGoal + '분씩 주 ' + cgWeekDays + '일이 목표예요.' });
    } else if (k < period().start && wkCostMin === 0) {
      diag.push({ level: 'info', title: '원가 사수 (주 ' + (cgTargetMin / 60) + 'h)', value: '개강 전', desc: '주 ' + cgWeekDays + '일 × ' + fmtMinH(cgGoal) + ' = ' + (cgTargetMin / 60) + 'h — 개강하면 매일 원가 사수 게이지로 체크해요.' });
    } else {
      let lvl;
      if (cgWeekPct >= 90) lvl = 'good';
      else if (cgWeekPct >= 60) lvl = 'warn';
      else lvl = 'bad';
      diag.push({
        level: lvl, title: '원가 사수 (주 ' + (cgTargetMin / 60) + 'h)', value: cgWeekPct + '%',
        desc: '이번 주 원가 ' + fmtMinH(wkCostMin) + ' / ' + fmtMinH(cgTargetMin) + ' · 연속 사수 ' + cgStreak.cur + '일(최고 ' + cgStreak.best + '일) · 오늘 ' + cgTodayMin + '분 (' + (cgTodayMin >= cgGoal ? '확보 완료' : (cgTodayMin >= cgHalf ? '60% 확보' : '진행 중')) + ')'
      });
    }

    // 3) 단계 진도
    if (st.num === 0) {
      diag.push({ level: 'info', title: '단계별 진도', value: '개강 전', desc: '1단계는 ' + mdLabel(period().start) + ' 시작 — 그 전에 계획·교재를 확인해 두세요.' });
    } else if (st.num === 4) {
      diag.push({ level: 'good', title: '단계별 진도', value: '완주', desc: '25주 일정이 끝났어요. 교재 진도 ' + overallPct() + '% · 고생했어요!' });
    } else {
      let lvl;
      if (avgDiff >= -5) lvl = 'good';
      else if (avgDiff >= -15) lvl = 'warn';
      else lvl = 'bad';
      const tag = avgDiff >= 5 ? '빠름' : (avgDiff >= -5 ? '적정' : '지연');
      const detail = subjDiffs.map((d) => d.name + ' ' + (d.diff >= 0 ? '+' : '−') + Math.abs(Math.round(d.diff)) + '%p').join(' · ');
      diag.push({
        level: lvl, title: st.name + ' 권장 진도 대비 현재 진도', value: tag + ' (' + (avgDiff >= 0 ? '+' : '−') + Math.abs(Math.round(avgDiff)) + '%p)',
        desc: '단계 ' + Math.round(st.frac * 100) + '% 지점 기준 · 과목별 ' + detail
      });
    }
    // 4) 5월 중순 새 교재 금지
    const banDays = daysBetween(k, period().newBookBan);
    if (k >= period().newBookBan) {
      diag.push({ level: 'bad', title: '5월 중순 이후 새 교재 금지', value: '적용 중', desc: '새 교재·새 문제집 추가 금지! 틀린 것(△·X) + 하끝만 무한 회전하세요.' });
    } else if (banDays <= 14) {
      diag.push({ level: 'warn', title: '5월 중순 이후 새 교재 금지', value: 'D-' + banDays, desc: mdLabel(period().newBookBan) + '부터 새 교재 추가 금지 — 지금 쓰는 교재 외에는 사지 마세요.' });
    } else {
      diag.push({ level: 'good', title: '5월 중순 이후 새 교재 금지', value: 'D-' + banDays, desc: mdLabel(period().newBookBan) + '부터 적용 · 그 전까지는 계획된 교재만 진행하면 돼요.' });
    }
    // 5) 4월 말 GS 점검
    const gsCheckDays = daysBetween(k, period().gsCheck);
    if (!state.gsAdded && k >= period().gsCheck && k < period().newBookBan) {
      diag.push({ level: 'warn', title: '4월 말 점검 — 5월 GS 추가 여부 판정', value: '점검 중', desc: '감사 200제·하끝이 덜 익었으면 GS 패스. 계획 탭에서 "(조건부) 5월 GS"를 추가함으로 표시하거나 그대로 두세요.' });
    } else if (state.gsAdded) {
      diag.push({ level: 'info', title: '조건부 5월 GS', value: '추가함', desc: '조건부 GS 1개가 교재 진도에 포함돼 있어요. 4월 말 기준으로 정말 필요한지 한 번 더 점검하세요.' });
    } else if (gsCheckDays > 0 && gsCheckDays <= 21) {
      diag.push({ level: 'info', title: '4월 말 GS 점검 예정', value: 'D-' + gsCheckDays, desc: mdLabel(period().gsCheck) + '에 200제·하끝 상태를 보고 5월 GS 추가 여부를 판정해요.' });
    }

    // 5-2) 취약 단원
    const wst = weakStats();
    if (!state.weakUnits.length) {
      diag.push({ level: 'info', title: '취약 단원', value: '없음', desc: '진도 탭에서 취약 단원을 추가하면 위험 단원을 매일 챙겨 드려요.' });
    } else if (wst.danger.length === 0) {
      diag.push({ level: 'good', title: '취약 단원', value: '위험 0개', desc: '주의 ' + wst.caution.length + ' · 정복 ' + wst.done.length + ' — 위험 단원 없음. 오늘의 선제 타격 로테이션만 챙기세요.' });
    } else {
      const lvl = wst.danger.length <= 2 ? 'warn' : 'bad';
      const names = wst.danger.slice(0, 4).map((u) => u.title).join(', ');
      diag.push({ level: lvl, title: '취약 단원', value: '위험 ' + wst.danger.length + '개', desc: '주의 ' + wst.caution.length + ' · 정복 ' + wst.done.length + ' · 위험: ' + names + (wst.danger.length > 4 ? ' 외' : '') + ' — 첫 25~30분 선제 타격으로 먼저 깨세요.' });
    }

    // 6) 집중 지킴
    if (activeDays7 === 0 && focusRecordDays === 0) {
      diag.push({ level: 'info', title: '집중 지킴 (집중 모드 · 딴짓 금지)', value: '기록 없음', desc: '오늘 탭에서 집중 지킴과 루틴을 체크해 보세요.' });
    } else {
      const denom = Math.max(focusRecordDays, keptDays7);
      const ratio = denom ? keptDays7 / denom : 0;
      let lvl;
      if (ratio >= 0.8) lvl = 'good';
      else if (ratio >= 0.5) lvl = 'warn';
      else lvl = 'bad';
      diag.push({
        level: lvl, title: '집중 지킴 (집중 모드 · 딴짓 금지)', value: keptDays7 + '/' + denom + '일',
        desc: '최근 7일 딴짓 ' + dist7 + '회 · 루틴 달성률 ' + routineAvg + '% · ' + (lvl === 'good' ? '집중 잘 유지 중' : (lvl === 'warn' ? '집중 모드 예약을 확인해 보세요' : '폰을 다른 방에 두고 시작해 보세요'))
      });
    }

    const nBad = diag.filter((d) => d.level === 'bad').length;
    const nWarn = diag.filter((d) => d.level === 'warn').length;
    const nGood = diag.filter((d) => d.level === 'good').length;
    const verdict = !last7.total && !focusRecordDays
      ? { cls: 'info', text: '기록을 시작해 보세요', sub: '공부 시간과 집중 기록을 바탕으로 진단해요.' }
      : {
          cls: nBad ? 'bad' : nWarn ? 'warn' : 'good',
          text: nBad ? '점검 필요' : nWarn ? '주의 구간' : '순항 중',
          sub: '점검 ' + nBad + ' · 주의 ' + nWarn + ' · 양호 ' + nGood
        };


    const focusStatHtml =
      '<div class="card focus-stat-card">' +
        '<div class="card-head"><h3>집중 · 루틴</h3><span class="hint">최근 7일</span></div>' +
        '<div class="fs-tiles">' +
          '<div class="fs-tile good"><b>' + keptDays7 + '<small>/' + Math.max(activeDays7, keptDays7) + '</small></b><span>집중 지킴</span></div>' +
          '<div class="fs-tile' + (dist7 > 0 ? ' warn' : '') + '"><b>' + dist7 + '<small>회</small></b><span>딴짓 횟수</span></div>' +
          '<div class="fs-tile"><b>' + routineAvg + '<small>%</small></b><span>루틴 달성률</span></div>' +
        '</div>' +
        '<div class="focus-dots">' + focusDots.map((d) => '<div class="fdot ' + d.state + '"><span class="fdot-c">' + (d.state === 'kept' ? '✓' : '') + '</span><span>' + d.label + '</span></div>').join('') + '</div>' +
      '</div>';

    const costStatHtml =
      '<div class="card cost-stat-card">' +
        '<div class="card-head"><h3>원가 사수</h3><span class="hint">주간 목표 ' + (cgTargetMin / 60) + 'h (' + cgWeekDays + '일 × ' + fmtMinH(cgGoal) + ')</span></div>' +
        '<div class="cs-top">' +
          '<div class="cs-left"><div class="cs-label">이번 주 원가 누적</div><div class="cs-big">' + (wkCostMin / 60).toFixed(1) + '<span>h</span></div><div class="cs-sub">/ ' + (cgTargetMin / 60).toFixed(1) + 'h · ' + cgWeekPct + '%</div></div>' +
          '<div class="cs-right"><div class="cs-label">연속 사수 일수</div><div class="cs-streak-big">' + cgStreak.cur + '<span>일</span></div><div class="cs-sub">최고 ' + cgStreak.best + '일 · ' + cgGoal + '분↑ 기준</div></div>' +
        '</div>' +
        '<div class="progress-bar big cost-bar"><span style="width:' + clamp(cgWeekPct, 0, 100) + '%"></span></div>' +
        '<div class="cg-dots">' + cgDotDays.map((d) => '<div class="cgdot ' + d.st + '" title="' + d.label + ' ' + d.min + '분"><span class="cgdot-c">' + (d.st === 'full' ? '✓' : (d.st === 'half' ? '½' : '')) + '</span><span>' + d.label + '</span></div>').join('') + '</div>' +
        '<div class="chart-foot">오늘 ' + cgTodayMin + '분 / ' + cgGoal + '분 · ' + costStatusLabel(cgTodayMin) + '</div>' +
      '</div>';

    const streakHtml =
      '<div class="card streak-card">' +
        '<div class="streak-summary"><span class="streak-icon">' + ICON.flame + '</span>' +
          '<div><h3>연속 공부 ' + streak.cur + '일</h3><span class="hint">최근 7일 · 하루 1시간 이상</span></div>' +
          '<span class="streak-best">최고 ' + streak.best + '일</span></div>' +
        '<div class="streak-days">' + dayItems.map(d => {
          const met = d.total >= 3600;
          return '<span class="streak-day' + (met ? ' met' : '') + (d.today ? ' today' : '') +
            '" aria-label="' + d.label + ' ' + esc(fmtH(d.total)) + '">' +
            '<i>' + (met ? ICON.check : '–') + '</i>' + d.label + '</span>';
        }).join('') + '</div>' +
      '</div>';

    const weekGoalHtml =
      '<div class="card weekgoal-card">' +
        '<div class="card-head"><h3>이번 주 공부 시간</h3><span class="hint">' + weekRangeLabel(wStart) + ' (월~일)</span></div>' +
        '<div class="wg-top"><div class="wg-nums"><b>' + esc(fmtH(wk.total)) + '</b> / ' + fmtH(wGoal) +
          '<div class="wg-pace">오늘까지 목표 ' + fmtH(paceTarget) + ' <strong>' +
            (paceDiff >= 0 ? '+' : '−') + esc(fmtH(Math.abs(paceDiff))) + '</strong></div></div>' +
          '<div class="wg-ring">' + ringSvg(wPct, 84, 8) + '<b>' + wPct + '%</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="card wg-subjects">' +
        '<div class="card-head"><h3>과목별 주간 기록</h3><span class="hint">공부 시간 / 목표</span></div>' +
        PD.subjects.map(s => {
          const actual = wk.parts[s.id] || 0;
          const goal = subjGoalSec(s.id, k) * 6;
          const pct = goal ? clamp(actual / goal * 100, 0, 100) : 0;
          return '<div class="wg-srow" data-subject="' + s.id + '">' +
            '<span class="dot"></span>' + s.name + '<b>' + esc(fmtH(actual)) + '</b><span>/ ' + fmtH(goal) + '</span>' +
            '<div class="progress-bar"><span style="width:' + pct + '%"></span></div></div>';
        }).join('') +
      '</div>';

    function subjectTotals(items, periodLabel) {
      return '<div class="card subject-totals"><div class="card-head"><h3>과목별 누적 시간</h3>' +
        '<span class="hint">' + periodLabel + '</span></div><div class="total-grid">' +
        PD.subjects.map(s => {
          const total = items.reduce((sum, item) => sum + item.parts[s.id], 0);
          return '<div data-subject="' + s.id + '"><span class="dot"></span>' + s.name +
            '<b>' + esc(fmtH(total)) + '</b></div>';
        }).join('') + '</div></div>';
    }

    const shareHtml =
      '<div class="card chart-card">' +
        '<div class="card-head"><h3>과목별 목표와 실제 비중</h3><span class="hint">최근 7일</span></div>' +
        '<div class="chart-wrap">' + shareChartSvg(shareRows) + '</div>' +
        '<div class="chart-legend"><span><i class="lg solid"></i>실제 비중</span><span><i class="lg outline"></i>목표 비중 (' + (st.num >= 3 ? '3단계' : '1~2단계') + ')</span></div>' +
      '</div>' + subjectTotals(dayItems, '최근 7일');

    const chartHtml =
      '<div class="card chart-card">' +
        '<div class="card-head"><h3>최근 공부 시간</h3><div class="seg seg2 mini"><button type="button" class="seg-btn' + (ui.chartMode === '7d' ? ' active' : '') + '" data-action="chart-mode" aria-pressed="' + (ui.chartMode === '7d') + '" data-mode="7d">7일</button><button type="button" class="seg-btn' + (ui.chartMode === '4w' ? ' active' : '') + '" data-action="chart-mode" aria-pressed="' + (ui.chartMode === '4w') + '" data-mode="4w">4주</button></div></div>' +
        '<div class="chart-wrap">' + (chartTotal ? stackedBarsSvg(chartItems, ui.chartMode === '4w' ? '최근 4주 주간 공부 시간 막대 차트' : '최근 7일 일별 공부 시간 막대 차트') :
          '<div class="chart-empty"><b>이 기간에 기록한 시간이 없어요</b>오늘 탭에서 공부 시간을 기록하면 과목별로 차트가 채워져요.</div>') + '</div>' +
        '<div class="chart-legend">' + PD.subjects.map((s) => '<span><i class="lg solid" style="background:var(--s-' + s.id + ')"></i>' + s.short + '</span>').join('') + '</div>' +
        '<div class="chart-foot">' + (ui.chartMode === '4w' ? '4주 합계 ' + fmtH(chartTotal) + ' · 주 평균 ' + fmtH(chartTotal / 4) : '7일 합계 ' + fmtH(chartTotal) + ' · 일 평균 ' + fmtH(chartTotal / 7)) + '</div>' +
      '</div>' + subjectTotals(chartItems, ui.chartMode === '4w' ? '최근 4주' : '최근 7일');

    const diagHtml =
      '<div class="card diag-card">' +
        '<div class="card-head"><h3>학습 진단</h3><span class="hint">실제 기록 기반 자동 진단</span></div>' +
        '<div class="verdict ' + verdict.cls + '"><span class="lamp ' + verdict.cls + '"></span><div><b>' + verdict.text + '</b><span>' + verdict.sub + '</span></div></div>' +
        '<div class="diag-list">' +
          diag.map((d) => '<div class="diag-item ' + d.level + '"><span class="lamp ' + d.level + '"></span><div class="diag-body"><div class="diag-title"><span>' + esc(d.title) + '</span><b>' + esc(d.value) + '</b></div><div class="diag-desc">' + esc(d.desc) + '</div></div></div>').join('') +
        '</div>' +
      '</div>';

    /* reviews */
    const draft = reviewDraft?.weekKey === wStart ? reviewDraft : null;
    const curReview = draft || reviewOf(wStart) || { good: '', miss: '', fix: '' };
    const reviewFormHtml =
      '<div class="card review-form">' +
        '<div class="card-head"><h3>이번 주 셀프 리뷰</h3><span class="hint">' + (draft ? '작성 중' : weekRangeLabel(wStart)) + '</span></div>' +
        '<label class="field"><span>잘한 점</span><textarea id="rvGood" rows="2" maxlength="400" placeholder="예: 감사 시간 6일 내내 지킴">' + esc(curReview.good) + '</textarea></label>' +
        '<label class="field"><span>밀린 이유</span><textarea id="rvMiss" rows="2" maxlength="400" placeholder="예: 수요일 늦잠으로 3h 밀림">' + esc(curReview.miss) + '</textarea></label>' +
        '<label class="field"><span>다음 주 수정 1줄</span><textarea id="rvFix" rows="2" maxlength="200" placeholder="예: 아침 8시 전 감사 하끝 먼저 시작">' + esc(curReview.fix) + '</textarea></label>' +
        '<button type="button" class="btn btn-primary" data-action="review-save">' + (reviewOf(wStart) ? '이번 주 리뷰 수정 저장' : '이번 주 리뷰 저장') + '</button>' +
      '</div>';

    const history = state.reviews.slice().sort((a, b) => (a.weekKey < b.weekKey ? 1 : -1));
    const historyHtml = history.length ? history.map((r) => {
      const isCur = r.weekKey === wStart;
      return '<div class="review-item' + (isCur ? ' current' : '') + '">' +
        '<div class="ri-head"><b>' + weekRangeLabel(r.weekKey) + ' 주간</b>' + (isCur ? '<span class="week-now">이번 주</span>' : '') +
          '<span class="ri-tools"><button type="button" class="icon-btn sm ghost" data-action="review-edit" data-week="' + r.weekKey + '" aria-label="리뷰 편집">' + ICON.pencil + '</button>' +
          '<button type="button" class="icon-btn sm ghost" data-action="review-delete" data-week="' + r.weekKey + '" aria-label="리뷰 삭제">✕</button></span></div>' +
        (r.good ? '<div class="ri-line"><span>잘한 점</span><p>' + esc(r.good) + '</p></div>' : '') +
        (r.miss ? '<div class="ri-line"><span>밀린 이유</span><p>' + esc(r.miss) + '</p></div>' : '') +
        (r.fix ? '<div class="ri-line fix"><span>다음 주 수정</span><p>' + esc(r.fix) + '</p></div>' : '') +
      '</div>';
    }).join('') : emptyCard('아직 저장한 리뷰가 없어요', '잘한 점이나 다음 주 바꾸고 싶은 습관을 한 줄로 남겨 보세요.',
      'data-action="view" data-key="charts" data-index="2"', '이번 주 리뷰 쓰기');

    const reviewsHtml =
      '<div class="sec-head sub"><h2>리뷰 히스토리</h2><span class="sec-sub">' + history.length + '주 기록</span></div>' +
      '<div class="history">' + historyHtml + '</div>';

    const statsSubnav = subnavHtml([
      { scope: 'stats', val: 'core', label: '핵심·원가', active: ui.statsSub === 'core' },
      { scope: 'stats', val: 'charts', label: '차트·리뷰', active: ui.statsSub === 'charts' }
    ]);
    const root = $('#tab-stats');
    root.innerHTML = statsSubnav + (ui.statsSub === 'charts'
      ? panels('charts', [['시간', chartHtml], ['비중', shareHtml], ['리뷰', reviewFormHtml], ['기록', reviewsHtml]])
      : panels('core', [['요약', weekGoalHtml + streakHtml], ['집중·원가', focusStatHtml + costStatHtml], ['진단', diagHtml]]));
    paginate(root, '.diag-item', 'diagnosis', 4);
    paginate(root, '.review-item', 'reviews', 1);
  }

  /* ============================================================= SETTINGS */
  function allocationCard() {
    const sumEarly = PD.subjects.reduce((a, s) => a + num(state.settings.subjectGoals[s.id].early), 0);
    const sumLate = PD.subjects.reduce((a, s) => a + num(state.settings.subjectGoals[s.id].late), 0);

    function allocation(label, phase, sum) {
      const bar = PD.subjects.map(s => {
        const share = sum ? num(state.settings.subjectGoals[s.id][phase]) / sum * 100 : 0;
        return '<i data-subject="' + s.id + '" style="width:' + share + '%"></i>';
      }).join('');
      return '<div class="allocation"><span>' + label + '</span><b>' + Number(sum.toFixed(2)) + 'h</b>' +
        '<div class="allocation-bar" aria-hidden="true">' + bar + '</div></div>';
    }

    return (
      '<div class="card allocation-card">' +
        '<h3>단계별 하루 배분</h3>' +
        allocation('1~2단계', 'early', sumEarly) + allocation('3단계', 'late', sumLate) +
        '<p>회계감사는 하루 3.5시간 이상을 유지하세요.</p>' +
      '</div>');
  }

  function renderSettings() {
    const k = todayKey();
    const p = period();
    const g = state.settings.goals;
    const ps = state.principleState[k] || {};

    const officialDate = key => PD.period[key].replace(/-/g, '.');
    const periodCard =
      '<div class="card period-card">' +
        '<div class="card-head"><h3>기간 · 목표</h3><span class="hint">바꾸면 바로 저장돼요</span></div>' +
        '<div class="field-grid">' +
          '<label class="field"><span>시작일 (1단계)</span><input type="date" data-setting="period.start" value="' + esc(p.start) + '"></label>' +
          '<label class="field"><span>시험 첫날 (D-day 기준)</span><input type="date" data-setting="period.exam" value="' + esc(p.exam) + '"></label>' +
          '<label class="field"><span>2단계 전환일</span><input type="date" data-setting="period.stage2" value="' + esc(p.stage2) + '"></label>' +
          '<label class="field"><span>3단계 전환일</span><input type="date" data-setting="period.stage3" value="' + esc(p.stage3) + '"></label>' +
          '<label class="field"><span>새 교재 금지일 (5월 중순)</span><input type="date" data-setting="period.newBookBan" value="' + esc(p.newBookBan) + '"></label>' +
          '<label class="field"><span>GS 점검일 (4월 말)</span><input type="date" data-setting="period.gsCheck" value="' + esc(p.gsCheck) + '"></label>' +
        '</div>' +
        '<div class="field-grid3">' +
          '<label class="field"><span>일일 목표 (h)</span><input type="number" inputmode="decimal" step="0.5" min="0" max="24" data-setting="goals.daily" value="' + num(g.daily) + '"></label>' +
          '<label class="field"><span>주간 목표 (h)</span><input type="number" inputmode="decimal" step="1" min="0" max="150" data-setting="goals.weekly" value="' + num(g.weekly) + '"></label>' +
          '<label class="field"><span>일요일 목표 (h)</span><input type="number" inputmode="decimal" step="0.5" min="0" max="12" data-setting="goals.sunday" value="' + num(g.sunday) + '"></label>' +
        '</div>' +
      '</div>' +
      '<div class="card official-dates">' +
        '<div class="card-head"><h3>제62회 2차 시험</h3><span class="hint">금융위원회 제2026-767호</span></div>' +
        '<div class="info-row"><span>원서 접수</span><b>' + officialDate('applyStart') + ' ~ ' + officialDate('applyEnd').slice(5) + ' 18:00</b></div>' +
        '<div class="info-row"><span>시험일</span><b>' + officialDate('exam') + ' ~ ' + officialDate('examEnd').slice(5) + '</b></div>' +
        '<div class="info-row"><span>합격자 발표</span><b>' + officialDate('resultDate') + '</b></div>' +
      '</div>';

    const sgRows = PD.subjects.map((s) => {
      const sg = state.settings.subjectGoals[s.id] || { early: 0, late: 0 };
      return '<div class="gt-row" data-subject="' + s.id + '"><span class="gt-name"><span class="dot"></span>' + s.name + '</span>' +
        '<label class="gt-input"><input type="number" inputmode="decimal" step="0.5" min="0" max="14" data-goal-subject="' + s.id + '" data-goal-kind="early" value="' + num(sg.early) + '" aria-label="' + s.name + ' 1~4월 목표 시간"><span>h</span></label>' +
        '<label class="gt-input"><input type="number" inputmode="decimal" step="0.5" min="0" max="14" data-goal-subject="' + s.id + '" data-goal-kind="late" value="' + num(sg.late) + '" aria-label="' + s.name + ' 5~6월 목표 시간"><span>h</span></label></div>';
    }).join('');
    const goalCard =
      '<div class="card">' +
        '<div class="card-head"><h3>과목별 일일 목표 시간</h3><span class="hint">변경 시 자동 저장</span></div>' +
        '<div class="goal-table">' +
          '<div class="gt-head"><span>과목</span><span>1~4월</span><span>5~6월</span></div>' + sgRows +
        '</div>' +
      '</div>' +
      allocationCard();

    const pRows = state.principles.length ? state.principles.map((pr, i) => {
      const on = !!ps[pr.id];
      return '<div class="check-row' + (on ? ' on' : '') + '" data-action="toggle-principle" data-id="' + pr.id + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
        '<span class="checkbox">' + (on ? ICON.check : '') + '</span>' +
        '<span class="check-text"><b class="pr-num">' + (i + 1) + '.</b> ' + esc(pr.text) + '</span>' +
        '<button type="button" class="icon-btn sm ghost" data-action="principle-edit" data-id="' + pr.id + '" aria-label="원칙 편집">' + ICON.pencil + '</button>' +
      '</div>';
    }).join('') : '<div class="empty">원칙이 없어요. "+ 원칙 추가"로 만들어 보세요.</div>';

    const checked = state.principles.filter(pr => ps[pr.id]).length;
    const principlePct = state.principles.length ? checked / state.principles.length * 100 : 0;
    const principleCard =
      '<div class="card daily-principles">' +
        '<div class="card-head"><h3>오늘 지킨 원칙</h3><span class="hint">' + fullDateKR(k) + '</span></div>' +
        '<div class="principle-score"><b>' + checked + '</b> / ' + state.principles.length + '개</div>' +
        '<div class="progress-bar"><span style="width:' + principlePct + '%"></span></div>' +
        '<p>날짜가 바뀌면 새로 체크해요.</p>' +
      '</div>' +
      '<div class="card principle-card">' +
        '<div class="card-head"><h3>일일 절대 원칙</h3><button type="button" class="link-btn" data-action="principle-add">＋ 원칙 추가</button></div>' +
        '<div class="check-list">' + pRows + '</div>' +
      '</div>';

    const loggedDays = Object.keys(state.logs).filter(day => dayTotal(day) > 0).length;
    const marks = state.exams.reduce((sum, ex) => sum + ex.marks.length, 0);
    const dataCard =
      '<div class="card storage-card">' +
        '<div class="card-head"><h3>이 기기의 기록</h3>' + (state.sample ? '<span class="mini-badge due">샘플 데이터</span>' : '') + '</div>' +
        '<div class="record-counts">' +
          '<span>공부한 날<b>' + loggedDays + '일</b></span>' +
          '<span>기출 표시<b>' + marks + '문제</b></span>' +
          '<span>주간 리뷰<b>' + state.reviews.length + '개</b></span>' +
        '</div>' +
        '<p>기록은 이 브라우저에만 저장돼요. 브라우저 데이터를 지우거나 기기를 옮기기 전에 백업해 주세요.</p>' +
      '</div>' +
      '<div class="card backup-card">' +
        '<h3>백업과 복원</h3>' +
        '<p>JSON 파일을 가져오면 지금 기록을 덮어써요.</p>' +
        '<div class="btn-grid">' +
          '<button type="button" class="btn btn-primary" data-action="export-json">' + ICON.download + 'JSON 내보내기</button>' +
          '<button type="button" class="btn btn-soft" data-action="import-json">' + ICON.upload + 'JSON 가져오기</button>' +
        '</div>' +
      '</div>' +
      '<div class="card reset-card">' +
        '<h3>샘플과 초기화</h3>' +
        '<p>샘플을 넣으면 기존 기록과 편집 내용이 대체돼요. 샘플을 지워도 이전 기록은 복원되지 않아요.</p>' +
        '<div class="btn-grid">' +
          '<button type="button" class="btn btn-soft" data-action="sample-load">샘플 데이터 넣기</button>' +
          '<button type="button" class="btn btn-soft" data-action="sample-clear"' + (state.sample ? '' : ' disabled') + '>샘플 지우기</button>' +
        '</div>' +
        '<button type="button" class="btn btn-danger-soft full" data-action="reset-all">전체 초기화 (모든 기록 삭제)</button>' +
      '</div>';

    const infoCard =
      '<div class="card app-identity">' +
        '<img src="./icons/icon-192.png" width="72" height="72" alt="">' +
        '<div><h3>' + esc(PD.appName) + '</h3><span>v' + APP_VERSION + ' · 계획 리비전 ' + PD.revision + '</span></div>' +
      '</div>' +
      '<div class="card update-card">' +
        '<h3>앱 업데이트</h3>' +
        '<p>앱을 열면 새 버전을 확인하고 자동으로 업데이트해요. 편집 중에는 저장한 뒤 배너를 눌러 주세요.</p>' +
        '<div class="info-row"><span>마지막 확인</span><b id="updateStatus" role="status">' + esc(lastUpdateStatus) + '</b></div>' +
        '<button type="button" class="btn btn-primary full" data-action="update-check">' + ICON.refresh + '업데이트 확인</button>' +
      '</div>' +
      '<div class="card install-card">' +
        '<h3>홈 화면에 추가</h3>' +
        '<p>홈 화면의 아이콘을 누르면 앱을 바로 열 수 있어요.</p>' +
        '<div class="info-row"><span>Chrome</span><b>메뉴 ⋮ → 홈 화면에 추가</b></div>' +
        '<div class="info-row"><span>Safari</span><b>공유 → 홈 화면에 추가</b></div>' +
      '</div>';

    const root = $('#tab-settings');
    root.innerHTML = panels('settings', [
      ['일정', periodCard], ['목표', goalCard], ['원칙', principleCard], ['데이터', dataCard], ['정보', infoCard]
    ]);
    paginate(root, '.check-list > *', 'principles', 3);
  }

  /* ------------------------------------------------------- render switch */
  function renderActiveTab() {
    if (!state) return;
    const fn = { today: renderToday, plan: renderPlan, exam: renderExam, stats: renderStats, settings: renderSettings }[ui.tab] || renderToday;
    fn();
    revealId = null;
    updateAppbarSub();
  }

  function setTab(tab, push) {
    if (TABS.indexOf(tab) === -1) tab = 'today';
    ui.tab = tab;
    if (push !== false) { try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; } }
    TABS.forEach((t) => { const el = document.getElementById('tab-' + t); if (el) el.hidden = t !== tab; });
    $$('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.nav === tab);
      if (b.dataset.nav === tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    renderActiveTab();
    updateMiniTimer();
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------ sheets */
  function sheetForm(inner, opts) {
    return '<form id="sheetForm" class="sheet-form" autocomplete="off" novalidate>' + inner +
      '<div class="sheet-actions">' +
        (opts.deleteLabel ? '<button type="button" class="btn btn-danger-soft" data-action="sheet-delete">' + opts.deleteLabel + '</button>' : '') +
        '<button type="button" class="btn btn-soft" data-action="sheet-cancel">취소</button>' +
        '<button type="submit" class="btn btn-primary">' + (opts.submit || '저장') + '</button>' +
      '</div></form>';
  }
  // Keep background controls out of the focus order until the sheet closes.
  let sheetOpener;
  function sizeSheet() {
    const viewport = window.visualViewport;
    if (!ui.sheet || !viewport) return;
    const layer = $('#sheetBackdrop');
    layer.style.height = viewport.height + 'px';
    layer.style.top = viewport.offsetTop + 'px';
    const field = document.activeElement;
    if (field && field.matches('input, textarea, select') && layer.contains(field)) {
      field.scrollIntoView({ block: 'nearest' });
    }
  }

  function openSheet(config) {
    if (!ui.sheet) sheetOpener = document.activeElement;
    ui.sheet = config;
    $('#toast').classList.remove('show');
    $('#sheetTitle').textContent = config.title;
    $('#sheetBody').innerHTML = config.html;
    $('#sheetBackdrop').hidden = false;
    $('#sheet').scrollTop = 0;
    document.body.classList.add('no-scroll');
    $('#sheetTitle').focus({ preventScroll: true });
    $$('.appbar, #app, .bottom-nav, #miniTimer, #updateBanner').forEach(el => el.inert = true);
    sizeSheet();
  }

  function closeSheet() {
    ui.sheet = null;
    $('#sheetBackdrop').hidden = true;
    $('#toast').classList.remove('show');
    $('#sheetBody').replaceChildren();
    document.body.classList.remove('no-scroll');
    $$('.appbar, #app, .bottom-nav, #miniTimer, #updateBanner').forEach(el => el.inert = false);
    const previous = sheetOpener;
    requestAnimationFrame(() => {
      if (!ui.sheet && !$('#confirmDialog').open && previous?.isConnected) previous.focus({ preventScroll: true });
    });
  }

  function cancelSheet() {
    const config = ui.sheet;
    if (!config) return;
    if (config.returnWeek) return openWeekCheckSheet(config.returnWeek);
    if (config.returnList) return openChecklistListSheet();
    if (config.returnTime) return openSubjectTimeSheet();
    closeSheet();
  }

  function confirmChange(message, label = '삭제', title = '삭제 확인', detail = '') {
    const dialog = $('#confirmDialog');
    if (dialog.open) return Promise.resolve(false);
    $('#confirmTitle').textContent = title;
    $('#confirmText').textContent = message;
    $('#confirmDetail').hidden = !detail;
    $('#confirmDetail').textContent = detail;
    $('#confirmButton').textContent = label;
    $('#confirmButton').classList.toggle('primary', label === '업데이트');
    dialog.returnValue = '';
    return new Promise(resolve => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
      dialog.showModal();
    });
  }

  const fv = (fd, n) => String(fd.get(n) == null ? '' : fd.get(n)).trim();

  function openBookSheet(book, subjectId) {
    const isEdit = !!book;
    const b = book || { subject: subjectId, title: '', note: '', targets: [100, 100, 100], kind: 'slider', items: 9, optional: false };
    const html = sheetForm(
      '<label class="field"><span>교재 이름</span><input name="title" type="text" value="' + esc(b.title) + '" placeholder="예: 손보승 기본서" required maxlength="60"></label>' +
      '<label class="field"><span>메모</span><input name="note" type="text" value="' + esc(b.note || '') + '" placeholder="예: 매일 말로/백지 인출" maxlength="100"></label>' +
      '<label class="field"><span>상태 배지 (선택)</span><input name="status" type="text" value="' + esc(b.status || '') + '" placeholder="예: 1/2 완강 예정" maxlength="20"></label>' +
      '<div class="field"><span>단계별 목표 진도 (%)</span><div class="field-row3">' +
        '<label class="num-field"><small>1단계 말</small><input name="t1" type="number" inputmode="numeric" min="0" max="100" step="5" value="' + num(b.targets[0]) + '"></label>' +
        '<label class="num-field"><small>2단계 말</small><input name="t2" type="number" inputmode="numeric" min="0" max="100" step="5" value="' + num(b.targets[1]) + '"></label>' +
        '<label class="num-field"><small>3단계 말</small><input name="t3" type="number" inputmode="numeric" min="0" max="100" step="5" value="' + num(b.targets[2]) + '"></label>' +
      '</div></div>' +
      '<div class="field-row">' +
        '<label class="field"><span>진행 방식</span><select name="kind"><option value="slider"' + (b.kind === 'slider' ? ' selected' : '') + '>진행률 슬라이더</option><option value="nine"' + (b.kind === 'nine' ? ' selected' : '') + '>문제별 체크</option></select></label>' +
        '<label class="field"><span>문제 수</span><input name="items" type="number" inputmode="numeric" min="1" max="50" step="1" value="' + num(b.items, 9) + '"></label>' +
      '</div>' +
      '<label class="check-inline"><input type="checkbox" name="optional"' + (b.optional ? ' checked' : '') + '><span>조건부 교재 (추가 전엔 진도 계산에서 제외)</span></label>',
      { submit: isEdit ? '수정 저장' : '교재 추가', deleteLabel: isEdit ? '삭제' : null }
    );
    openSheet({ kind: 'book', bookId: book ? book.id : null, subjectId: book ? book.subject : subjectId, title: isEdit ? '교재 편집' : '교재 추가', html });
  }

  function weekSheetBody(num) {
    const w = state.weeks.find((x) => x.num === num);
    if (!w) return '<div class="empty">주차가 없어요</div>';
    const ws = state.weekState[w.num] || {};
    const done = weekTasksDone(w);
    const all = w.tasks.length;
    const cw = currentWeekNum(todayKey());
    const rows = w.tasks.length ? w.tasks.map((t) => {
      const on = !!ws[t.id];
      return '<div class="task-row big' + (on ? ' on' : '') + '" data-action="week-task-toggle" data-num="' + w.num + '" data-tid="' + t.id + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
        '<span class="checkbox">' + (on ? ICON.check : '') + '</span>' +
        '<span class="task-subj" data-subject="' + (t.subject === 'all' ? 'all' : t.subject) + '">' + (t.subject === 'all' ? '전과목' : subjectShort(t.subject)) + '</span>' +
        '<span class="task-text">' + esc(t.text) + '</span>' +
        '<button type="button" class="icon-btn sm ghost" data-action="week-task-edit" data-num="' + w.num + '" data-tid="' + t.id + '" data-return="1" aria-label="항목 편집">' + ICON.pencil + '</button>' +
      '</div>';
    }).join('') : '<div class="empty">항목이 없어요. 아래 "＋ 항목 추가"로 넣어 보세요.</div>';
    return '<div class="wk-sheet">' +
      '<div class="wk-meta"><span class="wk-date">' + esc(w.dateText || '') + '</span>' + (w.num === cw ? '<span class="week-now">이번 주</span>' : '') + '<b class="wk-prog">' + done + ' / ' + all + '</b></div>' +
      '<div class="progress-bar"><span style="width:' + (all ? Math.round((done / all) * 100) : 0) + '%"></span></div>' +
      (w.note ? '<div class="week-note">' + esc(w.note) + '</div>' : '') +
      '<div class="week-tasks">' + rows + '</div>' +
      '<div class="wk-sheet-actions">' +
        '<button type="button" class="btn btn-soft" data-action="week-task-add" data-num="' + w.num + '" data-return="1">＋ 항목 추가</button>' +
        '<button type="button" class="btn btn-soft" data-action="week-edit" data-num="' + w.num + '" data-return="1">주차 편집</button>' +
      '</div>' +
    '</div>';
  }
  function openWeekCheckSheet(num) {
    if (!state.weeks.some((x) => x.num === num)) return;
    openSheet({ kind: 'weekCheck', num, title: num + '주차 체크', html: weekSheetBody(num) });
  }
  function refreshWeekCheckSheet(num) {
    if (ui.sheet && ui.sheet.kind === 'weekCheck' && ui.sheet.num === num) {
      const sb = $('#sheetBody');
      if (sb) sb.innerHTML = weekSheetBody(num);
    }
  }

  function openWeekSheet(num, returnWeek) {
    const w = num ? state.weeks.find((x) => x.num === num) : null;
    const maxNum = state.weeks.reduce((m, x) => Math.max(m, x.num), 0);
    const html = sheetForm(
      (w ? '' : '<label class="field"><span>주차 번호</span><input name="num" type="number" inputmode="numeric" min="1" max="99" value="' + (maxNum + 1) + '" required></label>') +
      '<label class="field"><span>날짜 표기</span><input name="dateText" type="text" value="' + esc(w ? w.dateText : '') + '" placeholder="예: 1/4~1/10" required maxlength="30"></label>' +
      '<label class="field"><span>주차 메모 (선택)</span><input name="note" type="text" value="' + esc(w ? (w.note || '') : '') + '" placeholder="예: ★ 5월 GS 여부 최종 판정 주간" maxlength="100"></label>',
      { submit: w ? '수정 저장' : '주차 추가', deleteLabel: w ? '주차 삭제' : null }
    );
    openSheet({ kind: 'week', num: w ? w.num : null, title: w ? w.num + '주차 편집' : '주차 추가', html, returnWeek: returnWeek || null });
  }

  function openWeekTaskSheet(num, tid, returnWeek) {
    const w = state.weeks.find((x) => x.num === num);
    if (!w) return;
    const task = tid ? w.tasks.find((t) => t.id === tid) : null;
    const opts = PD.subjects.map((s) => '<option value="' + s.id + '"' + (task && task.subject === s.id ? ' selected' : '') + '>' + s.name + '</option>').join('') +
      '<option value="all"' + (task && task.subject === 'all' ? ' selected' : '') + '>공통 / 전과목</option>';
    const html = sheetForm(
      '<label class="field"><span>과목</span><select name="subject">' + opts + '</select></label>' +
      '<label class="field"><span>세부 목표</span><textarea name="text" rows="3" required maxlength="160">' + esc(task ? task.text : '') + '</textarea></label>',
      { submit: task ? '수정 저장' : '항목 추가', deleteLabel: task ? '항목 삭제' : null }
    );
    openSheet({ kind: 'weekTask', num, tid: tid || null, title: task ? num + '주차 항목 편집' : num + '주차 항목 추가', html, returnWeek: returnWeek || null });
  }

  function checklistListBody() {
    const k = todayKey();
    const cs = state.checklistState[k] || {};
    const rows = state.checklist.length ? state.checklist.map((c) => {
      const on = !!cs[c.id];
      return '<div class="check-row big' + (on ? ' on' : '') + '" data-action="toggle-check" data-id="' + c.id + '" role="checkbox" aria-checked="' + on + '" tabindex="0">' +
        '<span class="checkbox">' + (on ? ICON.check : '') + '</span>' +
        '<span class="check-text">' + esc(c.text) + '</span>' +
        '<button type="button" class="icon-btn sm ghost" data-action="checklist-edit" data-id="' + c.id + '" aria-label="항목 편집">' + ICON.pencil + '</button>' +
      '</div>';
    }).join('') : '<div class="empty">항목이 없어요. "＋ 항목 추가"로 만들어 보세요.</div>';
    return '<div class="check-list">' + rows + '</div>' +
      '<div class="wk-sheet-actions single"><button type="button" class="btn btn-primary" data-action="checklist-add">＋ 항목 추가</button></div>';
  }
  function openChecklistListSheet() {
    openSheet({ kind: 'checklistList', title: '오늘의 체크리스트', html: checklistListBody() });
  }
  function openRotInfoSheet() {
    const rulesHtml = state.rotation.map((r) => '<div class="guide-row"><span><span class="task-subj" data-subject="' + r.subject + '">' + subjectShort(r.subject) + '</span> ' + esc(r.desc || '') + '</span><b>' + esc(rotItem(r, todayKey()) || '-') + '</b></div>').join('');
    const html =
      '<div class="guide-body">' +
        '<div class="guide-note big">' + esc(PD.rotation.masteryNote) + '</div>' +
        (rulesHtml ? '<div class="guide-sched">' + rulesHtml + '</div>' : '') +
        '<ol class="guide-steps">' +
          '<li>매일 첫 <b>25~30분</b>은 취약 단원부터 깨는 선제 타격 시간이에요.</li>' +
          '<li>요일마다 돌아가며 취약 단원 <b>1~2문제</b>를 풀어요.</li>' +
          '<li>완료하면 왼쪽 체크박스를 눌러 오늘 기록해요.</li>' +
          '<li>단원·요일은 오른쪽 <b>✎</b> 버튼으로 편집할 수 있어요.</li>' +
        '</ol>' +
      '</div>' +
      '<div class="sheet-actions single"><button type="button" class="btn btn-primary" data-action="sheet-cancel">확인</button></div>';
    openSheet({ kind: 'rotInfo', title: '오늘의 선제 타격 기준', html });
  }
  function sleepRulesBody() {
    const rules = PD.sleepRules || [];
    return '<ol class="sleep-list" aria-label="수면 · 기상 최종 규칙">' +
      rules.map((r, i) => '<li class="sleep-item" data-tone="' + esc(r.tone || 'plain') + '">' +
        '<span class="sleep-when"><i>' + (i + 1) + '</i>' + esc(r.when) + '</span>' +
        '<p class="sleep-text">' + esc(r.text) + '</p>' +
      '</li>').join('') +
      '</ol>' +
      '<div class="sheet-actions single"><button type="button" class="btn btn-primary" data-action="sheet-cancel">확인</button></div>';
  }
  function openSleepRulesSheet() {
    openSheet({ kind: 'sleepRules', title: '수면 · 기상 규칙', html: sleepRulesBody() });
  }

  function openChecklistSheet(id, returnList) {
    const item = id ? state.checklist.find((c) => c.id === id) : null;
    const html = sheetForm('<label class="field"><span>체크리스트 항목</span><input name="text" type="text" value="' + esc(item ? item.text : '') + '" placeholder="예: 하끝 인출 (말로/백지)" required maxlength="80"></label>',
      { submit: item ? '수정 저장' : '항목 추가', deleteLabel: item ? '항목 삭제' : null });
    openSheet({ kind: 'checklist', id: item ? item.id : null, title: item ? '체크리스트 편집' : '체크리스트 항목 추가', html, returnList: !!returnList });
  }

  function openPrincipleSheet(id) {
    const item = id ? state.principles.find((p) => p.id === id) : null;
    const html = sheetForm('<label class="field"><span>절대 원칙</span><textarea name="text" rows="3" required maxlength="160">' + esc(item ? item.text : '') + '</textarea></label>',
      { submit: item ? '수정 저장' : '원칙 추가', deleteLabel: item ? '원칙 삭제' : null });
    openSheet({ kind: 'principle', id: item ? item.id : null, title: item ? '절대 원칙 편집' : '절대 원칙 추가', html });
  }

  function openExamSheet(ex, subjectId) {
    const e = ex || { subject: subjectId || 'audit', year: parseKey(todayKey()).getFullYear() - 1, round: '1회', total: 0, memo: '' };
    const opts = PD.subjects.map((s) => '<option value="' + s.id + '"' + (e.subject === s.id ? ' selected' : '') + '>' + s.name + '</option>').join('');
    const html = sheetForm(
      '<div class="field-row">' +
        '<label class="field"><span>과목</span><select name="subject">' + opts + '</select></label>' +
        '<label class="field"><span>연도</span><input name="year" type="number" inputmode="numeric" min="2000" max="2100" value="' + e.year + '" required></label>' +
      '</div>' +
      '<div class="field-row">' +
        '<label class="field"><span>회차</span><input name="round" type="text" value="' + esc(e.round || '1회') + '" placeholder="예: 1회" maxlength="20"></label>' +
        '<label class="field"><span>문항 수</span><input name="total" type="number" inputmode="numeric" min="0" max="200" value="' + num(e.total, 0) + '"></label>' +
      '</div>' +
      '<label class="field"><span>메모</span><input name="memo" type="text" value="' + esc(e.memo || '') + '" placeholder="예: 계산 실수 3개 · 12번 함정" maxlength="120"></label>',
      { submit: ex ? '수정 저장' : '회차 추가', deleteLabel: ex ? '회차 삭제' : null }
    );
    openSheet({ kind: 'exam', examId: ex ? ex.id : null, title: ex ? '기출 회차 편집' : '기출 회차 추가', html });
  }

  function openRoutineSheet(id) {
    const item = id ? state.routine.find((r) => r.id === id) : null;
    const kinds = [['life', '생활'], ['exercise', '운동'], ['med', '안약 점안'], ['audit', '회계감사'], ['cost', '원가관리회계'], ['fin', '재무관리'], ['adv', '중급회계'], ['study', '기타 공부']];
    const kopts = kinds.map((kk) => '<option value="' + kk[0] + '"' + ((item ? item.kind : 'life') === kk[0] ? ' selected' : '') + '>' + kk[1] + '</option>').join('');
    const html = sheetForm(
      '<div class="field-row">' +
        '<label class="field"><span>시간</span><input name="time" type="text" value="' + esc(item ? item.time : '') + '" placeholder="08:15~11:30" required maxlength="20"></label>' +
        '<label class="field"><span>구분</span><select name="kind">' + kopts + '</select></label>' +
      '</div>' +
      '<label class="field"><span>할 일</span><textarea name="title" rows="4" placeholder="예: 💧 안약 점안 (녹내장)" required maxlength="80">' + esc(item ? item.title : '') + '</textarea></label>',
      { submit: item ? '수정 저장' : '루틴 추가', deleteLabel: item ? '삭제' : null }
    );
    openSheet({ kind: 'routine', id: item ? item.id : null, title: item ? '루틴 편집' : '루틴 항목 추가', html });
  }

  function openFocusGuide() {
    const sch = PD.focus.schedule.map((b) => '<div class="guide-row"><span>' + esc(b.label) + '</span><b>' + esc(b.time) + '</b></div>').join('');
    const apps = state.focusApps.map((a) => '<span class="allow-chip">' + esc(a.text) + '</span>').join('');
    const html =
      '<div class="guide-body">' +
        '<div class="guide-sec"><div class="guide-label">추천 차단 스케줄 (월~토)</div><div class="guide-sched">' + sch + '</div></div>' +
        '<div class="guide-sec"><div class="guide-label">허용 앱 (이것만 체크)</div><div class="allow-chips">' + apps + '</div></div>' +
        '<div class="guide-sec"><div class="guide-label">안드로이드 설정 경로</div><ol class="guide-steps">' +
          '<li>설정 앱 → <b>디지털 웰빙 및 자녀 보호</b> → <b>집중 모드</b></li>' +
          '<li>집중 모드 → <b>예약</b> 또는 <b>지금 시작</b></li>' +
          '<li>위 ' + PD.focus.schedule.length + '개 시간대를 예약으로 추가 (요일: 월~토)</li>' +
          '<li><b>허용 앱</b>에 위 앱들만 체크하고 저장</li>' +
        '</ol></div>' +
        '<div class="guide-note">집중 모드 중에도 긴급 전화·알람은 받을 수 있어요. 타이머를 켜면 "집중 모드 체크"가 자동으로 켜지고, 딴짓 횟수와 "집중 지킴 ✅"을 매일 기록하면 통계 탭에 함께 집계돼요.</div>' +
      '</div>' +
      '<div class="sheet-actions single"><button type="button" class="btn btn-primary" data-action="sheet-cancel">확인</button></div>';
    openSheet({ kind: 'guide', title: '폰 집중 모드 설정 방법', html });
  }

  function openFocusAppsSheet() {
    const list = state.focusApps.length ? state.focusApps.slice(0, 4).map((a) =>
      '<div class="app-row"><span class="allow-chip">' + esc(a.text) + '</span><button type="button" class="icon-btn sm ghost" data-action="focus-app-del" data-id="' + a.id + '" aria-label="허용 앱 삭제">✕</button></div>'
    ).join('') : '<div class="empty">허용 앱이 없어요.</div>';
    const html = sheetForm(
      '<div class="field"><span class="field-label">허용 앱 목록 (공부 중 이것만 사용)</span><div class="app-list">' + list + '</div></div>' +
      '<label class="field"><span>허용 앱 추가</span><input name="app" type="text" placeholder="예: 타이머, 멜론" maxlength="40"></label>',
      { submit: '추가' }
    );
    openSheet({ kind: 'focusApps', title: '허용 앱 편집', html });
  }

  function subjectTimeSheetHtml() {
    const k = todayKey();
    const isSun = weekdayIdx(k) === 0;
    const rows = PD.subjects.map((s) => {
      const goal = subjGoalSec(s.id, k);
      const actual = subTime(k, s.id);
      const pctS = goal > 0 ? Math.min(100, Math.round((actual / goal) * 100)) : 0;
      const met = !isSun && goal > 0 && actual >= goal;
      return '<div class="sg-row sheet-sg' + (met ? ' met' : '') + '" data-subject="' + s.id + '">' +
        '<div class="sg-top"><span class="dot"></span><b class="sg-name">' + s.name + '</b>' +
          '<span class="sg-val">' + fmtH(actual) + ' <span class="sl">/ ' + fmtH(goal) + '</span></span>' + (met ? '<span class="met-badge">달성</span>' : '') + '</div>' +
        '<div class="bar"><span style="width:' + pctS + '%"></span></div>' +
        '<div class="sg-quick">' +
          '<button type="button" class="q-btn minus" data-action="add-time" data-subject="' + s.id + '" data-sec="-1800" aria-label="' + s.name + ' 30분 빼기">−30</button>' +
          '<button type="button" class="q-btn minus" data-action="add-time" data-subject="' + s.id + '" data-sec="-900" aria-label="' + s.name + ' 15분 빼기">−15</button>' +
          '<button type="button" class="q-btn plus" data-action="add-time" data-subject="' + s.id + '" data-sec="900" aria-label="' + s.name + ' 15분 더하기">+15</button>' +
          '<button type="button" class="q-btn plus" data-action="add-time" data-subject="' + s.id + '" data-sec="1800" aria-label="' + s.name + ' 30분 더하기">+30</button>' +
          '<button type="button" class="q-btn direct" data-action="manual-time" data-subject="' + s.id + '">직접</button>' +
        '</div>' +
      '</div>';
    }).join('');
    return '<div class="sg-list sheet-sg-list">' + rows + '</div>' +
      '<div class="sheet-actions single"><button type="button" class="btn btn-soft" data-action="sheet-cancel">닫기</button></div>';
  }
  function openSubjectTimeSheet() {
    openSheet({ kind: 'subjectTime', title: '과목별 오늘 시간', html: subjectTimeSheetHtml() });
  }

  function openCostGoalSheet() {
    const g = costGoalMin();
    const html = sheetForm(
      '<label class="field"><span>하루 원가 사수 목표 (분)</span><input name="goalMin" type="number" inputmode="numeric" min="30" max="600" step="5" value="' + g + '" required>' +
        '<p class="field-hint">현재 ' + g + '분 (' + fmtMinH(g) + ') · 중간 기준 ' + costHalfMin() + '분(60%) · 주간 목표 ' + ((g * num(state.settings.costGuard.weekDays, 6)) / 60) + 'h (주 ' + num(state.settings.costGuard.weekDays, 6) + '일 × ' + fmtMinH(g) + ')</p></label>',
      { submit: '적용' }
    );
    openSheet({ kind: 'costGoal', title: '원가 사수 목표 편집', html });
  }

  function openExDaySheet(day) {
    const d = state.exercise.find((x) => x.day === day);
    if (!d) return;
    const html = sheetForm('<label class="field"><span>' + WD_KR[day] + '요일 운동 분류 제목</span><input name="title" type="text" value="' + esc(d.title) + '" placeholder="예: 하체·코어 20분" required maxlength="40"></label>', { submit: '저장' });
    openSheet({ kind: 'exDay', day, title: WD_KR[day] + '요일 운동 분류 편집', html });
  }
  function openExItemSheet(day, itemId) {
    const d = state.exercise.find((x) => x.day === day);
    if (!d) return;
    const it = itemId ? d.items.find((x) => x.id === itemId) : null;
    const html = sheetForm(
      '<label class="field"><span>운동 동작</span><input name="text" type="text" value="' + esc(it ? it.text : '') + '" placeholder="예: 7kg 고블릿 스쿼트 (12회×3세트, 올라올 때 내쉬기)" required maxlength="90"></label>' +
      '<div class="field-hint">안전 팁: ' + esc(PD.exerciseInfo.safetyTip) + '</div>',
      { submit: it ? '수정 저장' : '동작 추가', deleteLabel: it ? '삭제' : null }
    );
    openSheet({ kind: 'exItem', day, itemId: itemId || null, title: it ? WD_KR[day] + '요일 동작 편집' : WD_KR[day] + '요일 동작 추가', html });
  }

  function openRotSheet(id) {
    const rule = state.rotation.find((r) => r.id === id);
    if (!rule) return;
    const opts = PD.subjects.map((s) => '<option value="' + s.id + '"' + (rule.subject === s.id ? ' selected' : '') + '>' + s.name + '</option>').join('');
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const dayInputs = days.map((d, i) => '<label class="num-field"><small>' + d + '</small><input name="d' + i + '" type="text" value="' + esc(rule.byDay[i] || '') + '" maxlength="20"></label>').join('');
    const html = sheetForm(
      '<div class="field-row">' +
        '<label class="field"><span>과목</span><select name="subject">' + opts + '</select></label>' +
        '<label class="field"><span>첫 시간(분)</span><input name="minutes" type="number" inputmode="numeric" min="5" max="120" step="5" value="' + num(rule.minutes, 25) + '"></label>' +
      '</div>' +
      '<label class="field"><span>설명</span><input name="desc" type="text" value="' + esc(rule.desc || '') + '" placeholder="예: 첫 25분 · 1~2문제" maxlength="40"></label>' +
      '<div class="field"><span>요일별 단원 (일~토)</span><div class="rot-days-grid">' + dayInputs + '</div></div>' +
      '<div class="field-hint">일요일에는 주간 오답을 정리하세요. 정복 기준은 ' + esc(PD.rotation.masteryNote) + '</div>',
      { submit: '로테이션 저장' }
    );
    openSheet({ kind: 'rotation', id: rule.id, title: '취약 단원 로테이션 편집', html });
  }

  function openWeakSheet(id, subjectId) {
    const item = id ? state.weakUnits.find((u) => u.id === id) : null;
    const subj = item ? item.subject : (subjectId || 'adv');
    const opts = PD.subjects.map((s) => '<option value="' + s.id + '"' + (subj === s.id ? ' selected' : '') + '>' + s.name + '</option>').join('');
    const curSt = item ? item.status : 'danger';
    const stOpts = WEAK_ORDER.map((st) => '<option value="' + st + '"' + (curSt === st ? ' selected' : '') + '>' + WEAK_LABEL[st] + '</option>').join('');
    const html = sheetForm(
      '<div class="field-row">' +
        '<label class="field"><span>과목</span><select name="subject">' + opts + '</select></label>' +
        '<label class="field"><span>상태</span><select name="status">' + stOpts + '</select></label>' +
      '</div>' +
      '<label class="field"><span>단원 이름</span><input name="title" type="text" value="' + esc(item ? item.title : '') + '" placeholder="예: 법인세" required maxlength="50"></label>' +
      '<label class="field"><span>메모 (틀리는 이유 1줄)</span><input name="memo" type="text" value="' + esc(item ? (item.memo || '') : '') + '" placeholder="예: 이연법인세 방향 반대로 씀" maxlength="100"></label>' +
      '<label class="check-inline"><input type="checkbox" name="mgmt"' + (item && item.tag ? ' checked' : '') + '><span>관리 우선 배지 달기 (원가 관리 파트 등 우선 단원)</span></label>',
      { submit: item ? '수정 저장' : '단원 추가', deleteLabel: item ? '삭제' : null }
    );
    openSheet({ kind: 'weak', id: item ? item.id : null, subjectId: subj, title: item ? '취약 단원 편집' : '취약 단원 추가', html });
  }

  function openManualSheet(sid) {
    const k = todayKey();
    const cur = Math.round(subTime(k, sid) / 60);
    const s = subjectById(sid);
    const html = sheetForm(
      '<label class="field"><span>오늘 ' + esc(s.name) + ' 총 공부 시간 (분)</span>' +
        '<input name="minutes" type="number" inputmode="numeric" min="0" max="1440" step="5" value="' + cur + '" required>' +
        '<p class="field-hint">현재 ' + fmtH(subTime(k, sid)) + ' · 입력한 분으로 오늘 합계를 바꿔요. 0을 입력하면 이 과목의 오늘 기록을 지워요.</p></label>',
      { submit: '적용' }
    );
    openSheet({ kind: 'manual', returnTime: ui.sheet?.kind === 'subjectTime', subject: sid, title: s.name + ' 시간 직접 입력', html });
  }

  function openReviewSheet(weekKey) {
    const r = reviewOf(weekKey) || { good: '', miss: '', fix: '' };
    const html = sheetForm(
      '<label class="field"><span>잘한 점</span><textarea name="good" rows="2" maxlength="400">' + esc(r.good) + '</textarea></label>' +
      '<label class="field"><span>밀린 이유</span><textarea name="miss" rows="2" maxlength="400">' + esc(r.miss) + '</textarea></label>' +
      '<label class="field"><span>다음 주 수정 1줄</span><textarea name="fix" rows="2" maxlength="200">' + esc(r.fix) + '</textarea></label>',
      { submit: '저장' }
    );
    openSheet({ kind: 'review', weekKey, title: weekRangeLabel(weekKey) + ' 주간 리뷰', html });
  }

  function saveReview(weekKey, good, miss, fix) {
    const i = state.reviews.findIndex((r) => r.weekKey === weekKey);
    if (!good && !miss && !fix) return false;
    if (reviewDraft?.weekKey === weekKey) reviewDraft = null;
    if (i >= 0) { state.reviews[i].good = good; state.reviews[i].miss = miss; state.reviews[i].fix = fix; state.reviews[i].updatedAt = Date.now(); }
    else state.reviews.push({ id: uid('rv'), weekKey, good, miss, fix, updatedAt: Date.now() });
    return true;
  }

  /* sheet submit */
  function handleSheetSubmit(config, fd) {
    const kind = config.kind;
    if (kind === 'book') {
      const title = fv(fd, 'title');
      if (!title) return toast('교재 이름을 넣어 주세요');
      const t = [clamp(num(fv(fd, 't1'), 0), 0, 100), clamp(num(fv(fd, 't2'), 0), 0, 100), clamp(num(fv(fd, 't3'), 0), 0, 100)];
      const bk = fv(fd, 'kind') === 'nine' ? 'nine' : 'slider';
      const items = clamp(Math.round(num(fv(fd, 'items'), 9)), 1, 50);
      const optional = fd.get('optional') != null;
      if (config.bookId) {
        const b = state.books.find((x) => x.id === config.bookId);
        if (!b) return closeSheet();
        const prevKind = b.kind;
        b.title = title; b.note = fv(fd, 'note'); b.status = fv(fd, 'status'); b.targets = t; b.kind = bk; b.items = items; b.optional = optional;
        if (bk === 'nine' && prevKind !== 'nine') state.bookState[b.id] = new Array(items).fill(false);
        else if (bk === 'nine') { const cur = state.bookState[b.id] || []; const arr = new Array(items).fill(false); for (let i = 0; i < Math.min(cur.length, items); i++) arr[i] = !!cur[i]; state.bookState[b.id] = arr; }
        else if (prevKind === 'nine') state.bookState[b.id] = 0;
      } else {
        const id = uid('bk');
        state.books.push({ id, subject: config.subjectId, title, note: fv(fd, 'note'), status: fv(fd, 'status'), targets: t, kind: bk, items, optional });
        state.bookState[id] = bk === 'nine' ? new Array(items).fill(false) : 0;
      }
      revealId = config.bookId || state.books.at(-1).id;
      save(); closeSheet(); renderActiveTab(); toast(config.bookId ? '교재를 수정했어요' : '교재를 추가했어요'); return;
    }
    if (kind === 'week') {
      const dateText = fv(fd, 'dateText');
      if (!dateText) return toast('날짜 표기를 넣어 주세요');
      if (config.num) {
        const w = state.weeks.find((x) => x.num === config.num);
        if (!w) return closeSheet();
        w.dateText = dateText; w.note = fv(fd, 'note');
      } else {
        const n = Math.round(num(fv(fd, 'num'), 0));
        if (n < 1 || n > 99) return toast('1~99 사이의 주차를 넣어 주세요');
        if (state.weeks.some((x) => x.num === n)) return toast(n + '주차는 이미 있어요');
        // 삭제 표시를 지워 두면 기본 주차가 다시 추가되지 않음
        state.weeks.push({ num: n, dateText, note: fv(fd, 'note'), tasks: [] });
        revealId = String(n);
        ui.weeksRange = n <= 6 ? '1-6' : n <= 14 ? '7-14' : n <= 25 ? '15-25' : '26-99';
        state.weeks.sort((a, b) => a.num - b.num);
      }
      save(); closeSheet(); renderActiveTab(); if (config.returnWeek) openWeekCheckSheet(config.returnWeek); toast('주차를 저장했어요'); return;
    }
    if (kind === 'weekTask') {
      const text = fv(fd, 'text');
      if (!text) return toast('세부 목표를 넣어 주세요');
      const w = state.weeks.find((x) => x.num === config.num);
      if (!w) return closeSheet();
      const subject = fv(fd, 'subject') || 'all';
      if (config.tid) {
        const t = w.tasks.find((x) => x.id === config.tid);
        if (t) { t.text = text; t.subject = subject; }
      } else {
        w.tasks.push({ id: uid('wt'), subject, text });
        if (!state.weekState[w.num]) state.weekState[w.num] = {};
      }
      save(); closeSheet(); renderActiveTab(); if (config.returnWeek) openWeekCheckSheet(config.returnWeek); toast('항목을 저장했어요'); return;
    }
    if (kind === 'checklist') {
      const text = fv(fd, 'text');
      if (!text) return toast('항목 내용을 넣어 주세요');
      if (config.id) { const c = state.checklist.find((x) => x.id === config.id); if (c) c.text = text; }
      else state.checklist.push({ id: uid('cl'), text });
      save(); closeSheet(); renderActiveTab(); if (config.returnList) openChecklistListSheet(); toast('체크리스트를 저장했어요'); return;
    }
    if (kind === 'principle') {
      const text = fv(fd, 'text');
      if (!text) return toast('원칙 내용을 넣어 주세요');
      if (config.id) { const p = state.principles.find((x) => x.id === config.id); if (p) p.text = text; }
      else state.principles.push({ id: uid('pr'), text });
      revealId = config.id || state.principles.at(-1).id;
      save(); closeSheet(); renderActiveTab(); toast('절대 원칙을 저장했어요'); return;
    }
    if (kind === 'exam') {
      const subject = fv(fd, 'subject') || 'audit';
      const year = Math.round(num(fv(fd, 'year'), 0));
      const total = clamp(Math.round(num(fv(fd, 'total'), 0)), 0, 200);
      const round = fv(fd, 'round') || '1회';
      const memo = fv(fd, 'memo');
      if (year < 2000 || year > 2100) return toast('연도를 확인해 주세요');
      if (config.examId) {
        const ex = state.exams.find((x) => x.id === config.examId);
        if (!ex) return closeSheet();
        ex.subject = subject; ex.year = year; ex.round = round; ex.total = total; ex.memo = memo;
      } else {
        state.exams.push({ id: uid('ex'), subject, year, round, total, memo, marks: [] });
      }
      if (!config.examId) ui.examGrade = 'all';
      if (ui.examSubject !== 'all') ui.examSubject = subject;
      revealId = config.examId || state.exams.at(-1).id;
      save(); closeSheet(); renderActiveTab(); toast('회차를 저장했어요'); return;
    }
    if (kind === 'manual') {
      const mins = num(fv(fd, 'minutes'), 0);
      if (mins < 0 || mins > 1440) return toast('0~1440분 사이로 넣어 주세요');
      setSubTime(todayKey(), config.subject, Math.round(mins * 60));
      save(); cancelSheet(); renderActiveTab(); toast(subjectById(config.subject).short + ' 오늘 시간을 ' + fmtH(mins * 60) + '으로 저장했어요'); return;
    }
    if (kind === 'costGoal') {
      const g = clamp(Math.round(num(fv(fd, 'goalMin'), 150)), 30, 600);
      if (!state.settings.costGuard) state.settings.costGuard = { goalMin: 150, weekDays: 6 };
      state.settings.costGuard.goalMin = g;
      save(); closeSheet(); renderActiveTab(); toast('원가 사수 목표를 ' + g + '분으로 저장했어요'); return;
    }
    if (kind === 'exDay') {
      const d = state.exercise.find((x) => x.day === config.day);
      const title = fv(fd, 'title');
      if (!d || !title) return toast('운동 분류 제목을 넣어 주세요');
      d.title = title; save(); closeSheet(); renderActiveTab(); toast('운동 분류를 저장했어요'); return;
    }
    if (kind === 'exItem') {
      const d = state.exercise.find((x) => x.day === config.day);
      const text = fv(fd, 'text');
      if (!d || !text) return toast('동작 내용을 넣어 주세요');
      if (config.itemId) { const it = d.items.find((x) => x.id === config.itemId); if (it) it.text = text; }
      else d.items.push({ id: uid('exi'), text });
      revealId = config.itemId || d.items.at(-1).id;
      save(); closeSheet(); renderActiveTab(); toast('운동 동작을 저장했어요'); return;
    }
    if (kind === 'rotation') {
      const rule = state.rotation.find((r) => r.id === config.id);
      if (!rule) return closeSheet();
      rule.subject = fv(fd, 'subject') || rule.subject;
      rule.minutes = clamp(Math.round(num(fv(fd, 'minutes'), rule.minutes || 25)), 5, 120);
      rule.desc = fv(fd, 'desc') || rule.desc;
      rule.byDay = [0, 1, 2, 3, 4, 5, 6].map((i) => fv(fd, 'd' + i));
      save(); closeSheet(); renderActiveTab(); toast('로테이션을 저장했어요'); return;
    }
    if (kind === 'weak') {
      const title = fv(fd, 'title');
      if (!title) return toast('단원 이름을 넣어 주세요');
      const subject = fv(fd, 'subject') || 'adv';
      const status = fv(fd, 'status') || 'danger';
      const memo = fv(fd, 'memo');
      const tag = fd.get('mgmt') != null ? '관리 우선' : '';
      if (config.id) {
        const u = state.weakUnits.find((x) => x.id === config.id);
        if (u) {
          if (u.status !== status) u.lastReview = todayKey();
          u.subject = subject; u.title = title; u.memo = memo; u.status = status; u.tag = tag;
        }
      } else {
        state.weakUnits.push({ id: uid('wu'), subject, title, memo, status, tag, lastReview: null });
      }
      positions.set('weak', PD.subjects.findIndex(s => s.id === subject));
      revealId = config.id || state.weakUnits.at(-1).id;
      save(); closeSheet(); renderActiveTab(); toast('취약 단원을 저장했어요'); return;
    }
    if (kind === 'routine') {
      const time = fv(fd, 'time'); const title = fv(fd, 'title'); const kindv = fv(fd, 'kind') || 'life';
      if (!time || !title) return toast('시간과 할 일을 모두 넣어 주세요');
      if (config.id) { const r = state.routine.find((x) => x.id === config.id); if (r) { r.time = time; r.title = title; r.kind = kindv; } }
      else state.routine.push({ id: uid('rt'), time, title, kind: kindv });
      revealId = config.id || state.routine.at(-1).id;
      ui.routineBlock = routineBlockOf({ time });
      save(); closeSheet(); renderActiveTab(); toast('루틴을 저장했어요'); return;
    }
    if (kind === 'focusApps') {
      const text = fv(fd, 'app');
      if (!text) { closeSheet(); return; }
      state.focusApps.push({ id: uid('fa'), text });
      save(); openFocusAppsSheet(); renderActiveTab(); toast('허용 앱을 추가했어요'); return;
    }
    if (kind === 'review') {
      const ok = saveReview(config.weekKey, fv(fd, 'good'), fv(fd, 'miss'), fv(fd, 'fix'));
      if (!ok) return toast('한 항목 이상 입력해 주세요');
      save(); closeSheet(); renderActiveTab(); toast('리뷰를 저장했어요'); return;
    }
  }

  async function handleSheetDelete(config) {
    const kind = config.kind;
    if (kind === 'book' && config.bookId) {
      const b = state.books.find((x) => x.id === config.bookId);
      if (!b) return closeSheet();
      if (!await confirmChange('"' + b.title + '" 교재를 삭제할까요? 진행률도 함께 사라져요.')) return;
      state.books = state.books.filter((x) => x.id !== config.bookId);
      delete state.bookState[config.bookId];
      markRemoved(config.bookId);
    } else if (kind === 'week' && config.num) {
      const w = state.weeks.find((x) => x.num === config.num);
      if (!w) return closeSheet();
      if (!await confirmChange(w.num + '주차를 삭제할까요? 이 주차의 세부 항목·체크가 함께 사라져요.')) return;
      state.weeks = state.weeks.filter((x) => x.num !== config.num);
      delete state.weekState[config.num];
      markRemoved('week-' + config.num);
    } else if (kind === 'weekTask') {
      const w = state.weeks.find((x) => x.num === config.num);
      if (!w || !config.tid) return closeSheet();
      if (!await confirmChange('이 항목을 삭제할까요?')) return;
      w.tasks = w.tasks.filter((t) => t.id !== config.tid);
      if (state.weekState[config.num]) delete state.weekState[config.num][config.tid];
      markRemoved(config.tid);
    } else if (kind === 'exItem' && config.itemId) {
      const d = state.exercise.find((x) => x.day === config.day);
      if (!d) return closeSheet();
      if (!await confirmChange('이 운동 동작을 삭제할까요?')) return;
      d.items = d.items.filter((x) => x.id !== config.itemId);
      markRemoved(config.itemId);
    } else if (kind === 'weak' && config.id) {
      const u = state.weakUnits.find((x) => x.id === config.id);
      if (!u) return closeSheet();
      if (!await confirmChange('"' + u.title + '" 단원을 삭제할까요?')) return;
      state.weakUnits = state.weakUnits.filter((x) => x.id !== config.id);
      markRemoved(config.id);
    } else if (kind === 'routine' && config.id) {
      if (!await confirmChange('이 루틴 항목을 삭제할까요?')) return;
      state.routine = state.routine.filter((x) => x.id !== config.id);
      markRemoved(config.id);
    } else if (kind === 'checklist' && config.id) {
      if (!await confirmChange('이 체크리스트 항목을 삭제할까요?')) return;
      state.checklist = state.checklist.filter((x) => x.id !== config.id);
      markRemoved(config.id);
    } else if (kind === 'principle' && config.id) {
      if (!await confirmChange('이 절대 원칙을 삭제할까요?')) return;
      state.principles = state.principles.filter((x) => x.id !== config.id);
      markRemoved(config.id);
    } else if (kind === 'exam' && config.examId) {
      const ex = state.exams.find((x) => x.id === config.examId);
      if (!ex) return closeSheet();
      if (!await confirmChange(ex.year + '학년도 ' + ex.round + ' 회차를 삭제할까요? 표시한 O/△/X도 사라져요.')) return;
      state.exams = state.exams.filter((x) => x.id !== config.examId);
      markRemoved(config.examId);
    } else return;
    save(); closeSheet(); renderActiveTab();
    if (config.returnWeek) openWeekCheckSheet(config.returnWeek);
    if (config.returnList && kind === 'checklist') openChecklistListSheet();
    toast('삭제했어요');
  }

  /* ------------------------------------------------------------- actions */
  async function handleAction(action, el) {
    const k = todayKey();
    switch (action) {
      case 'view':
        positions.set(el.dataset.key, Number(el.dataset.index));
        renderActiveTab();
        break;
      case 'sub-tab': {
        const scope = el.dataset.scope, val = el.dataset.val;
        if (el.classList.contains('quick-card')) {
          if (val === 'exercise') ui.exerciseSub = 'ex';
          if (val === 'routine') {
            const item = state.routine[routineNowInfo().hi];
            ui.routineBlock = item ? routineBlockOf(item) : routineAutoBlock();
            revealId = item?.id;
          }
        }
        if (scope === 'today' && ['summary', 'cost', 'routine', 'exercise'].indexOf(val) !== -1) ui.todaySub = val;
        else if (scope === 'plan' && ['books', 'weak', 'weeks'].indexOf(val) !== -1) ui.planSub = val;
        else if (scope === 'stats' && ['core', 'charts'].indexOf(val) !== -1) ui.statsSub = val;
        else break;
        renderActiveTab();
        window.scrollTo(0, 0);
        break;
      }
      case 'routine-filter': {
        ui.routineFilter = ['all', 'todo', 'done'].indexOf(el.dataset.val) !== -1 ? el.dataset.val : 'all';
        renderToday();
        break;
      }
      case 'weeks-range': {
        ui.weeksRange = ['1-6', '7-14', '15-25', '26-99'].indexOf(el.dataset.val) !== -1 ? el.dataset.val : '1-6';
        renderPlan();
        window.scrollTo(0, 0);
        break;
      }
      case 'week-open': openWeekCheckSheet(+el.dataset.num); break;
      case 'routine-block': {
        ui.routineBlock = ['am', 'pm', 'eve', 'done'].indexOf(el.dataset.val) !== -1 ? el.dataset.val : null;
        renderToday();
        break;
      }
      case 'exercise-sub': {
        ui.exerciseSub = el.dataset.val === 'focus' ? 'focus' : 'ex';
        renderToday();
        break;
      }
      case 'rot-info': openRotInfoSheet(); break;
      case 'sleep-rules': openSleepRulesSheet(); break;
      case 'checklist-open': openChecklistListSheet(); break;
      case 'subject-time-sheet': openSubjectTimeSheet(); break;
      case 'timer-select': selectTimerSubject(el.dataset.subject); break;
      case 'timer-toggle': toggleTimer(); break;
      case 'timer-stop': stopTimer(); break;
      case 'add-time': {
        const sid = el.dataset.subject; const delta = +el.dataset.sec;
        const cur = subTime(k, sid); const nxt = Math.max(0, cur + delta);
        if (nxt === cur && delta < 0) { toast('0분이라 더 줄일 수 없어요'); break; }
        setSubTime(k, sid, nxt); save(); renderToday();
        if (ui.sheet && ui.sheet.kind === 'subjectTime') { const sb = $('#sheetBody'); if (sb) sb.innerHTML = subjectTimeSheetHtml(); }
        toast(subjectShort(sid) + ' ' + (delta > 0 ? '+' : '−') + Math.abs(delta / 60) + '분 · 오늘 ' + fmtH(nxt));
        break;
      }
      case 'manual-time': openManualSheet(el.dataset.subject); break;
      case 'toggle-check': {
        const id = el.dataset.id;
        if (!state.checklistState[k]) state.checklistState[k] = {};
        if (state.checklistState[k][id]) delete state.checklistState[k][id];
        else state.checklistState[k][id] = true;
        save(); renderToday();
        if (ui.sheet && ui.sheet.kind === 'checklistList') { const sb = $('#sheetBody'); if (sb) sb.innerHTML = checklistListBody(); }
        break;
      }
      case 'checklist-edit': openChecklistSheet(el.dataset.id, ui.sheet && ui.sheet.kind === 'checklistList'); break;
      case 'checklist-add': openChecklistSheet(null, ui.sheet && ui.sheet.kind === 'checklistList'); break;
      case 'book-edit': { const b = state.books.find((x) => x.id === el.dataset.id); if (b) openBookSheet(b); break; }
      case 'book-add': openBookSheet(null, el.dataset.subject); break;
      case 'book-step': {
        const id = el.dataset.id; const delta = +el.dataset.delta;
        const cur = clamp(Math.round(num(state.bookState[id], 0)), 0, 100);
        state.bookState[id] = clamp(cur + delta, 0, 100); save(); renderPlan();
        break;
      }
      case 'nine-toggle': {
        const id = el.dataset.id; const idx = +el.dataset.idx;
        const arr = (state.bookState[id] || []).slice();
        arr[idx] = !arr[idx]; state.bookState[id] = arr; save(); renderPlan();
        break;
      }
      case 'gs-toggle': {
        state.gsAdded = !state.gsAdded; save(); renderPlan();
        toast(state.gsAdded ? '조건부 GS를 추가함으로 표시했어요' : '조건부 GS를 진도에서 제외했어요');
        break;
      }
      case 'week-jump': {
        const cw = currentWeekNum(k);
        if (cw >= 1 && cw <= 25) {
          ui.weeksRange = cw <= 6 ? '1-6' : (cw <= 14 ? '7-14' : '15-25');
          revealId = String(cw);
          renderActiveTab();
          toast(cw + '주차로 이동했어요');
        } else toast('이번 주차가 없어요');
        break;
      }
      case 'week-edit': openWeekSheet(+el.dataset.num, el.dataset.return === '1' ? +el.dataset.num : null); break;
      case 'week-add': openWeekSheet(null); break;
      case 'week-task-add': openWeekTaskSheet(+el.dataset.num, null, el.dataset.return === '1' ? +el.dataset.num : null); break;
      case 'week-task-edit': openWeekTaskSheet(+el.dataset.num, el.dataset.tid, el.dataset.return === '1' ? +el.dataset.num : null); break;
      case 'week-task-toggle': {
        const n = +el.dataset.num; const tid = el.dataset.tid;
        if (!state.weekState[n]) state.weekState[n] = {};
        if (state.weekState[n][tid]) delete state.weekState[n][tid]; else state.weekState[n][tid] = true;
        save(); renderPlan(); refreshWeekCheckSheet(n);
        break;
      }
      case 'exam-filter-subject': ui.examSubject = el.dataset.val; renderExam(); break;
      case 'exam-filter-grade': ui.examGrade = el.dataset.val; renderExam(); break;
      case 'exam-mark': {
        const ex = state.exams.find((x) => x.id === el.dataset.id);
        if (!ex) break;
        if (ex.total > 0 && ex.marks.length >= ex.total) { toast('총 ' + ex.total + '문항을 이미 다 표시했어요. 되돌리거나 문항 수를 수정하세요'); break; }
        ex.marks.push(el.dataset.mark); save(); renderExam();
        break;
      }
      case 'exam-undo': {
        const ex = state.exams.find((x) => x.id === el.dataset.id);
        if (ex && ex.marks.length) { ex.marks.pop(); save(); renderExam(); }
        break;
      }
      case 'exam-edit': { const ex = state.exams.find((x) => x.id === el.dataset.id); if (ex) openExamSheet(ex); break; }
      case 'exam-add': openExamSheet(null, el.dataset.subject); break;
      case 'cg-edit': openCostGoalSheet(); break;
      case 'ex-toggle': {
        const id = el.dataset.id;
        if (!state.exerciseState[k]) state.exerciseState[k] = {};
        if (state.exerciseState[k][id]) delete state.exerciseState[k][id]; else state.exerciseState[k][id] = true;
        save(); renderToday();
        break;
      }
      case 'ex-edit': openExItemSheet(+el.dataset.day, el.dataset.id); break;
      case 'ex-add': openExItemSheet(+el.dataset.day, null); break;
      case 'ex-day-edit': openExDaySheet(+el.dataset.day); break;
      case 'weak-cycle': {
        const u = state.weakUnits.find((x) => x.id === el.dataset.id);
        if (!u) break;
        u.status = weakNext(u.status);
        u.lastReview = todayKey();
        save(); renderActiveTab();
        toast(u.title + ' → ' + WEAK_LABEL[u.status] + ' (최근 복습 오늘)');
        break;
      }
      case 'weak-add': openWeakSheet(null, el.dataset.subject); break;
      case 'weak-edit': openWeakSheet(el.dataset.id); break;
      case 'go-plan-weak': ui.planSub = 'weak'; setTab('plan'); break;
      case 'rot-toggle': {
        const id = el.dataset.id;
        if (!state.rotationState[k]) state.rotationState[k] = {};
        if (state.rotationState[k][id]) delete state.rotationState[k][id]; else state.rotationState[k][id] = true;
        save(); renderToday();
        break;
      }
      case 'rot-edit': openRotSheet(el.dataset.id); break;
      case 'routine-toggle': {
        const id = el.dataset.id;
        if (!state.routineState[k]) state.routineState[k] = {};
        if (state.routineState[k][id]) delete state.routineState[k][id]; else state.routineState[k][id] = true;
        save(); renderToday();
        break;
      }
      case 'routine-edit': openRoutineSheet(el.dataset.id); break;
      case 'routine-add': openRoutineSheet(null); break;
      case 'focus-toggle': {
        const f = focusEnsure(k); f.on = !f.on; save(); renderActiveTab();
        toast(f.on ? '집중 모드 사용을 기록했어요' : '집중 모드 체크를 해제했어요');
        break;
      }
      case 'focus-kept': {
        const f = focusEnsure(k); f.kept = !f.kept; save(); renderToday();
        toast(f.kept ? '오늘 집중 지킴을 기록했어요' : '집중 지킴 체크를 해제했어요');
        break;
      }
      case 'focus-distraction': {
        const f = focusEnsure(k); f.distractions = clamp(num(f.distractions, 0) + (+el.dataset.delta), 0, 99); save(); renderToday();
        break;
      }
      case 'focus-guide': openFocusGuide(); break;
      case 'focus-apps-edit': openFocusAppsSheet(); break;
      case 'focus-app-del': {
        const id = el.dataset.id;
        state.focusApps = state.focusApps.filter((a) => a.id !== id); markRemoved(id); save(); renderActiveTab(); openFocusAppsSheet();
        toast('허용 앱을 삭제했어요');
        break;
      }
      case 'chart-mode': ui.chartMode = el.dataset.mode === '4w' ? '4w' : '7d'; renderStats(); break;
      case 'review-save': {
        const wStart = mondayOf(k);
        const good = ($('#rvGood') || {}).value || ''; const miss = ($('#rvMiss') || {}).value || ''; const fix = ($('#rvFix') || {}).value || '';
        const ok = saveReview(wStart, good.trim(), miss.trim(), fix.trim());
        if (!ok) return toast('한 항목 이상 입력해 주세요');
        positions.set('reviews', 0);
        save(); renderStats(); toast('이번 주 리뷰를 저장했어요');
        break;
      }
      case 'review-edit': openReviewSheet(el.dataset.week); break;
      case 'review-delete': {
        const wk = el.dataset.week;
        if (!await confirmChange(weekRangeLabel(wk) + ' 주간 리뷰를 삭제할까요?')) break;
        if (reviewDraft?.weekKey === wk) reviewDraft = null;
        state.reviews = state.reviews.filter((r) => r.weekKey !== wk);
        save(); renderStats(); toast('리뷰를 삭제했어요');
        break;
      }
      case 'toggle-principle': {
        const id = el.dataset.id;
        if (!state.principleState[k]) state.principleState[k] = {};
        if (state.principleState[k][id]) delete state.principleState[k][id]; else state.principleState[k][id] = true;
        save(); renderSettings();
        break;
      }
      case 'principle-edit': openPrincipleSheet(el.dataset.id); break;
      case 'principle-add': openPrincipleSheet(null); break;
      case 'export-json': exportJson(); break;
      case 'import-json': { const inp = $('#importFile'); if (inp) inp.click(); break; }
      case 'sample-load': loadSampleData(); break;
      case 'sample-clear': clearSampleData(); break;
      case 'reset-all': resetAll(); break;
      case 'update-check': checkForUpdate(true); break;
      case 'sheet-cancel': cancelSheet(); break;
      case 'sheet-delete': if (ui.sheet) handleSheetDelete(ui.sheet); break;
      default: return false;
    }
    return true;
  }

  /* ----------------------------------------------------- settings fields */
  function applySettingField(t) {
    const field = t.dataset.setting;
    const parts = field.split('.');
    const group = parts[0], key = parts[1];
    let val;
    if (t.type === 'date') {
      val = t.value;
      if (!val) { toast('날짜를 골라 주세요'); renderSettings(); return; }
    } else {
      val = Number(t.value);
      if (!t.value || !isFinite(val) || val < 0 || t.validity.rangeOverflow) {
        t.value = state.settings[group][key];
        toast('0~' + t.max + '시간 사이로 넣어 주세요');
        return;
      }
    }
    if (group === 'period') {
      const np = Object.assign({}, state.settings.period);
      np[key] = val;
      if (!(np.start < np.stage2 && np.stage2 < np.stage3 && np.stage3 <= np.exam)) {
        toast('날짜 순서를 확인해 주세요 (시작 < 2단계 < 3단계 ≤ 시험일)');
        renderSettings(); return;
      }
      state.settings.period = np;
    } else if (group === 'goals') {
      state.settings.goals = Object.assign({}, state.settings.goals, { [key]: val });
    }
    save(); toast('저장됐어요');
  }
  function applySubjectGoal(t) {
    const sid = t.dataset.goalSubject; const kind = t.dataset.goalKind;
    const val = Number(t.value);
    if (!t.value || !isFinite(val) || val < 0 || val > 14) {
      t.value = state.settings.subjectGoals[sid][kind];
      toast('0~14시간 사이로 넣어 주세요');
      return;
    }
    if (!state.settings.subjectGoals[sid]) state.settings.subjectGoals[sid] = { early: 0, late: 0 };
    state.settings.subjectGoals[sid][kind] = val;
    save();
    $('.allocation-card').outerHTML = allocationCard();
    toast('과목 목표 시간을 저장했어요');
  }

  /* ------------------------------------------------------------- data io */
  function exportJson() {
    const payload = Object.assign({ exportedAt: new Date().toISOString(), app: 'cpa-6m-tracker', version: APP_VERSION }, state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cpa-6m-backup-' + dateKey(d).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('JSON 백업 파일을 내려받았어요');
  }

  function handleImportFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onerror = () => toast('백업 파일을 읽을 수 없어요. 파일을 다시 선택해 주세요.');
    reader.onload = async () => {
      try {
        const obj = JSON.parse(String(reader.result));
        if (!obj || typeof obj !== 'object' || !obj.logs || !obj.settings) throw new Error('bad');
        const detail = f.name + ' · 공부 기록 ' + Object.keys(obj.logs).length + '일';
        if (!await confirmChange('현재 기록과 설정이 백업 파일의 내용으로 바뀝니다. 필요한 기록은 먼저 내보내세요.', '복원', '백업을 복원할까요?', detail)) return;
        const theme = state && state.settings ? state.settings.theme : 'light';
        const next = migrate(obj);
        if (!next.settings.theme) next.settings.theme = theme;
        reviewDraft = null;
        state = next;
        save(); applyTheme(); renderActiveTab(); updateMiniTimer(); toast('백업 데이터를 복원했어요');
      } catch (err) { toast('올바른 백업 파일이 아니에요'); }
    };
    reader.readAsText(f);
  }

  async function loadSampleData() {
    if (!await confirmChange('기존 기록과 편집 내용은 백업 파일로만 복원할 수 있어요.', '샘플 넣기', '샘플로 바꿀까요?')) return;
    const keepSettings = JSON.parse(JSON.stringify(state.settings));
    const base = defaultState();
    base.settings = keepSettings;
    base.sample = true;
    const k = todayKey();
    for (let i = 34; i >= 0; i--) {
      const day = addDays(k, -i);
      const wd = weekdayIdx(day);
      if (i > 4 && (i === 9 || i === 17 || i === 26)) continue; // 중간중간 휴식일
      if (wd === 0) { base.logs[day] = { audit: 5400, cost: 0, fin: 1800, adv: 1800 }; continue; }
      const jit = 0.86 + ((i * 37) % 27) / 100;
      const mult = i === 0 ? 0.66 : (i === 1 ? 0.92 : jit);
      base.logs[day] = {
        audit: Math.round(3.5 * 3600 * Math.min(1.04, mult)),
        cost: Math.round(2.5 * 3600 * Math.min(1.05, mult * 0.96)),
        fin: Math.round(2.0 * 3600 * Math.min(1.02, mult * 0.98)),
        adv: Math.round(2.0 * 3600 * Math.min(1.0, mult * 0.92))
      };
    }
    // 교재 진도
    const prog = { 'a-son': 100, 'a-hk': 82, 'a-gi': 35, 'a-200': 8, 'c-work': 68, 'c-gi': 25, 'c-seung': 0, 'f-gi': 100, 'f-70': 48, 'f-min': 0, 'g-gi': 100, 'g-han': 22, 'g-jae': 0 };
    Object.keys(prog).forEach((id) => { if (base.bookState[id] != null) base.bookState[id] = prog[id]; });
    base.bookState['c-tnw'] = new Array(9).fill(false).map((_, i) => i < 7);
    // 주차 체크
    base.weekState = { 1: { w1t1: true, w1t2: true, w1t3: true, w1t4: true }, 2: { w2t1: true, w2t2: true, w2t3: true, w2t4: false }, 3: { w3t1: true, w3t2: false, w3t3: false, w3t4: false } };
    // 오늘 체크리스트·원칙
    base.checklistState[k] = { 'c-hk': true, 'c-eth': true };
    base.principleState[k] = { 'p-audit': true, 'p-ethics': true };
    // 루틴·집중 샘플 (최근 7일)
    for (let i = 6; i >= 0; i--) {
      const day = addDays(k, -i);
      const rs = {};
      base.routine.forEach((r, idx) => { if (i === 0 ? idx < 9 : (!(i === 3 && idx > 11) && !(i === 5 && idx % 5 === 4))) rs[r.id] = true; });
      base.routineState[day] = rs;
      base.focusState[day] = { on: i !== 5, kept: i !== 3 && i !== 5, distractions: i === 3 ? 3 : (i === 1 ? 1 : (i === 4 ? 1 : 0)) };
    }
    // 기출 표시
    const sampleMarks = {
      'ex-cost-2026-1': ['O', 'O', 'O', 'X', '△', 'O', 'O', 'X', '△', 'O', 'O', 'O', 'X', 'O', '△', 'O', 'O', 'X'],
      'ex-fin-2026-1': ['O', 'O', '△', 'O', 'X', 'O', 'O', 'O', '△', 'O', 'O', 'X', 'O', 'O', 'O'],
      'ex-adv-2026-1': ['O', '△', 'O', 'X', 'O', 'O', '△', 'X', 'O', 'O', '△', 'O'],
      'ex-audit-2026-1': ['O', 'O', '△', 'X', 'O', '△', 'O', 'X'],
      'ex-cost-2025-1': ['O', '△', 'O', 'O', 'X', 'O', 'O', '△', 'O', 'O', 'O', 'X'],
      'ex-fin-2025-1': ['O', 'O', 'O', '△', 'O', 'O', 'X', 'O', 'O', 'O']
    };
    base.exams.forEach((ex) => { if (sampleMarks[ex.id]) { ex.marks = sampleMarks[ex.id].slice(); ex.total = 25; } });
    // 취약 단원 · 로테이션
    const wuSample = {
      'wu-adv-tax': { status: 'danger', memo: '이연법인세 방향 반대로 씀', lastReview: addDays(k, -1) },
      'wu-adv-rev': { status: 'caution', memo: '수행의무 진행률 계산 헷갈림', lastReview: addDays(k, -2) },
      'wu-cost-alt': { status: 'caution', memo: '사내대체가격이 기회비용보다 낮을 때 판단 실수', lastReview: addDays(k, -1) },
      'wu-cost-rel': { status: 'danger', memo: '매몰원가는 무시하는데 기회원가를 자꾸 빠뜨림', lastReview: addDays(k, -3) },
      'wu-cost-cvp': { status: 'done', memo: '복합품 판매배합 공식 정리 완료', lastReview: addDays(k, -2) }
    };
    base.weakUnits.forEach((u) => { const s = wuSample[u.id]; if (s) Object.assign(u, s); });
    base.rotationState[k] = { 'rot-adv': true };
    // 리뷰
    const w0 = mondayOf(k);
    base.reviews = [
      { id: 'rv-s1', weekKey: addDays(w0, -7), good: '감사 하끝을 매일 아침 먼저 시작해서 3.5h 지킴', miss: '수요일 늦잠으로 2시간 밀림', fix: '전날 밤에 다음 날 첫 과목(감사 하끝)만 정해 두기', updatedAt: Date.now() - 7 * DAY },
      { id: 'rv-s2', weekKey: addDays(w0, -14), good: '원가 타임어택 10분 단축 성공', miss: '잼관 70제 마무리 미룸', fix: '잼관은 점심 전 1시간 고정 슬롯으로 옮기기', updatedAt: Date.now() - 14 * DAY }
    ];
    reviewDraft = null;
    state = base;
    save(); applyTheme(); renderActiveTab(); updateMiniTimer();
    toast('샘플 데이터를 넣었어요');
  }

  async function clearSampleData() {
    if (!state.sample) { toast('지울 샘플 데이터가 없어요'); return; }
    if (!await confirmChange('설정과 교재·주차 목록은 유지돼요. 샘플을 넣은 뒤 직접 기록한 공부 시간과 체크 내역도 지워져요.', '샘플 지우기', '샘플을 지울까요?')) return;
    const d = defaultState();
    reviewDraft = null;
    state.sample = false;
    state.logs = {};
    state.bookState = d.bookState;
    state.weekState = {};
    state.checklistState = {};
    state.principleState = {};
    state.routineState = {};
    state.focusState = {};
    state.rotationState = {};
    state.exerciseState = {};
    state.gsAdded = false;
    state.exams.forEach((ex) => { ex.marks = []; ex.total = 0; ex.memo = ''; });
    state.reviews = [];
    state.timer = d.timer;
    save(); renderActiveTab(); updateMiniTimer();
    toast('샘플 데이터를 지웠어요');
  }

  async function resetAll() {
    if (!await confirmChange('모든 공부 기록과 편집 내용, 설정이 삭제돼요. 이 작업은 되돌릴 수 없어요.', '초기화', '전체 초기화할까요?')) return;
    const theme = state.settings.theme;
    state = defaultState();
    reviewDraft = null;
    state.settings.theme = theme;
    ui.examSubject = 'all'; ui.examGrade = 'all'; ui.chartMode = '7d';
    ui.todaySub = 'summary'; ui.planSub = 'books'; ui.statsSub = 'core'; ui.routineFilter = 'all';
    ui.routineBlock = null; ui.exerciseSub = 'ex'; ui.weeksRange = null;
    save(); renderActiveTab(); updateMiniTimer();
    toast('처음 상태로 초기화했어요');
  }

  /* --------------------------------------------------------- theme & boot */
  function applyTheme() {
    const dark = state.settings.theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const icon = $('#themeIcon');
    $('#themeToggle').setAttribute('aria-label', dark ? '라이트 모드 전환' : '다크 모드 전환');
    if (icon) {
      icon.innerHTML = dark
        ? '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"/>'
        : '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#10121B' : '#F3F5FA');
  }

  /* ----------------------------------------------------- service worker */
  let swReg = null, swApplyRequested = false, lastSwCheck = 0, waitingNotified = false;

  function showUpdateBanner(show) {
    $('#updateBanner').hidden = !show;
  }

  function applyUpdate() {
    if (swReg && swReg.waiting) {
      swApplyRequested = true;
      showUpdateBanner(false);
      toast('새 버전으로 업데이트 중…');
      try { swReg.waiting.postMessage('SKIP_WAITING'); } catch (e) {}
      setTimeout(() => { if (swApplyRequested) { swApplyRequested = false; location.reload(); } }, 2500);
    } else {
      location.reload();
    }
  }

  function onNewVersion(worker) {
    showUpdateBanner(true);
    if (waitingNotified) return;
    waitingNotified = true;
    // The banner alone announces the update and remains available during editing.
    // 앱을 열자마자 자동 업데이트. 편집 시트가 열려 있으면 배너(1탭)로 남겨 둔다.
    setTimeout(() => {
      if ($('#updateBanner').hidden) return;
      if (ui.sheet || reviewDraft || document.activeElement?.matches('input, textarea, select') || $('#confirmDialog').open || document.hidden) { showUpdateBanner(true); return; }
      applyUpdate();
    }, 1300);
  }

  async function initSW() {
    if (!('serviceWorker' in navigator)) return;
    try {
      swReg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      if (swReg.waiting && navigator.serviceWorker.controller) onNewVersion(swReg.waiting);
      swReg.addEventListener('updatefound', () => {
        const nw = swReg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) onNewVersion(nw);
        });
      });
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swApplyRequested) { swApplyRequested = false; location.reload(); }
      });
      setInterval(() => { if (swReg) swReg.update().catch(() => {}); }, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && swReg && Date.now() - lastSwCheck > 10 * 60 * 1000) {
          lastSwCheck = Date.now();
          swReg.update().catch(() => {});
        }
      });
    } catch (e) { console.warn('Service Worker 등록 실패', e); }
  }

  let lastUpdateStatus = '—';
  async function checkForUpdate(manual) {
    function status(message) {
      lastUpdateStatus = message;
      if ($('#updateStatus')) $('#updateStatus').textContent = message;
    }
    if (!swReg) {
      if (manual) toast('이 환경에서는 자동 업데이트를 쓸 수 없어요');
      status('자동 업데이트 미지원');
      return;
    }
    if (manual) status('확인 중…');
    try {
      await swReg.update();
      await new Promise((r) => setTimeout(r, 1200));
      if (swReg.waiting) {
        status('새 버전 준비 완료');
        onNewVersion(swReg.waiting);
        return;
      }
      let remote = null;
      try {
        const res = await fetch('./sw.js?ts=' + Date.now(), { cache: 'no-store' });
        const txt = await res.text();
        const m = txt.match(/const VERSION = '([^']+)'/);
        if (m) remote = m[1];
      } catch (e) {}
      const now = new Date();
      const tstr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      if (remote && remote !== APP_VERSION) {
        if (manual) toast('새 버전(v' + remote + ')이 배포됐어요 — 잠시 후 자동 적용돼요');
      } else if (manual) {
        toast('최신 버전(v' + APP_VERSION + ')이에요');
      }
      status((remote && remote !== APP_VERSION ? '새 버전 v' + remote : '최신 v' + APP_VERSION) + ' · ' + tstr);
      lastSwCheck = Date.now();
    } catch (e) {
      if (manual) toast('업데이트 확인에 실패했어요');
      status('확인 실패 · 다시 시도해 주세요');
    }
  }

  /* --------------------------------------------------------------- events */
  // Renders replace the DOM, so CSS transitions alone lose the previous widths.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const progressSelector = '.cg-fill, .progress-bar > span, .qc-bar > span, .wt-bar > span, .ratio-bar > span, .sg-row .bar > span';
  function animateProgress(render) {
    if (reduceMotion.matches || !Element.prototype.animate) return render();
    const root = $('#tab-' + ui.tab);
    const bars = () => $$(progressSelector, root).concat(ui.sheet ? $$(progressSelector, $('#sheetBody')) : []);
    const widths = bars().map(bar => bar.style.width);
    render();
    bars().forEach((bar, i) => {
      const width = bar.style.width;
      if (!widths[i] || width === widths[i]) return;
      bar.animate([{ width: widths[i] }, { width }], { duration: 320, easing: 'cubic-bezier(.2,.75,.25,1)' });
    });
  }

  function transitionView() {
    if (reduceMotion.matches || !Element.prototype.animate) return;
    const root = $('#tab-' + ui.tab);
    root.animate([{ opacity: .74 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
  }

  function activate(el) {
    const { action, id, tid, idx } = el.dataset;
    const check = el.matches('[role="checkbox"], .nine-btn');
    const changesProgress = check || ['add-time', 'timer-stop', 'exam-mark', 'exam-undo'].includes(action);
    const focused = document.activeElement === el;
    if (!changesProgress) {
      const navigation = el.matches('.pager button, .subnav-btn, .seg-btn, .switcher button, .quick-card');
      handleAction(action, el);
      if (navigation) {
        transitionView();
        if (focused) {
          const target = $$('[data-action]', $('#tab-' + ui.tab)).find(button =>
            button.dataset.action === action && button.dataset.key === el.dataset.key &&
            button.dataset.val === el.dataset.val && button.dataset.mode === el.dataset.mode &&
            (el.closest('.pager') ? button.getAttribute('aria-label') === el.getAttribute('aria-label') :
              button.dataset.index === el.dataset.index));
          if (target && !target.disabled) target.focus({ preventScroll: true });
          else target?.closest('.pager')?.querySelector('select').focus({ preventScroll: true });
        }
      }
      return;
    }
    animateProgress(() => handleAction(action, el));
    if (!check) return;
    const scope = ui.sheet ? $('#sheetBody') : $('#tab-' + ui.tab);
    const next = $$('[data-action]', scope).find(({ dataset: d }) =>
      d.action === action && d.id === id && d.tid === tid && d.idx === idx);
    if (!next) return;
    if (focused) next.focus({ preventScroll: true });
    if (next.matches('[aria-checked="true"], [aria-pressed="true"]')) next.classList.add('just-checked');
  }

  function bindEvents() {
    window.visualViewport?.addEventListener('resize', sizeSheet);
    window.visualViewport?.addEventListener('scroll', sizeSheet);
    document.addEventListener('click', (e) => {
      const navBtn = e.target.closest('.nav-btn');
      if (navBtn) { setTab(navBtn.dataset.nav); return; }
      const el = e.target.closest('[data-action]');
      if (el) activate(el);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ui.sheet && !$('#confirmDialog').open) { cancelSheet(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('[data-action][role="checkbox"], [data-action][role="button"]')) {
        e.preventDefault();
        activate(e.target);
      }
    });

    document.addEventListener('input', (e) => {
      const t = e.target;
      if (t.matches('.review-form textarea')) {
        const weekKey = mondayOf(todayKey());
        const draft = { good: $('#rvGood').value, miss: $('#rvMiss').value, fix: $('#rvFix').value };
        const saved = reviewOf(weekKey);
        const dirty = Object.keys(draft).some(key => draft[key] !== (saved?.[key] || ''));
        reviewDraft = dirty ? { weekKey, ...draft } : null;
        $('.review-form .hint').textContent = dirty ? '작성 중' : weekRangeLabel(weekKey);
      }
      if (t.closest('#sheetForm')) {
        t.removeAttribute('aria-invalid');
        $('#formError')?.remove();
      }
      if (t && t.matches && t.matches('[data-range-book]')) {
        const id = t.dataset.rangeBook;
        const v = clamp(Math.round(num(t.value, 0)), 0, 100);
        state.bookState[id] = v;
        t.style.setProperty('--p', v + '%');
        const pctEl = $('[data-book-pct="' + id + '"]');
        if (pctEl) pctEl.textContent = v + '%';
        saveDebounced();
      }
    });

    document.addEventListener('change', (e) => {
      const t = e.target;
      if (!t || !t.matches) return;
      if (t.matches('[data-range-book]')) { save(); renderPlan(); }
      else if (t.matches('[data-setting]')) applySettingField(t);
      else if (t.matches('[data-goal-subject]')) applySubjectGoal(t);
    });

    document.addEventListener('submit', (e) => {
      if (e.target && e.target.id === 'sheetForm') {
        e.preventDefault();
        if (ui.sheet) {
          const form = e.target;
          const invalid = Array.from(form.elements).find(field =>
            (field.required && !field.value.trim()) || field.validity?.badInput ||
            field.validity?.rangeOverflow || field.validity?.rangeUnderflow);
          if (invalid) {
            $('#formError')?.remove();
            const error = document.createElement('p');
            error.id = 'formError';
            error.setAttribute('role', 'alert');
            const label = invalid.labels?.[0]?.querySelector('span')?.textContent || '입력값';
            error.textContent = invalid.value.trim() && invalid.min && invalid.max
              ? label + ' 범위는 ' + invalid.min + '~' + invalid.max + '입니다.'
              : label + ' 항목을 확인해 주세요.';
            form.querySelector('.sheet-actions').before(error);
            invalid.setAttribute('aria-invalid', 'true');
            invalid.focus();
            return;
          }
          const submit = () => handleSheetSubmit(ui.sheet, new FormData(e.target));
          if (['manual', 'costGoal'].includes(ui.sheet.kind)) animateProgress(submit);
          else submit();
        }
      }
    });

    const tb = $('#themeToggle');
    if (tb) tb.addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      save(); applyTheme();
    });

    const sc = $('#sheetClose');
    if (sc) sc.addEventListener('click', cancelSheet);
    const sb = $('#sheetBackdrop');
    if (sb) sb.addEventListener('click', (e) => { if (e.target === sb) cancelSheet(); });

    $('#updateLater').addEventListener('click', () => showUpdateBanner(false));
    const ub = $('#updateNowBtn');
    if (ub) ub.addEventListener('click', async () => {
      if (reviewDraft && !await confirmChange('저장하지 않은 리뷰는 지워져요.', '업데이트', '지금 업데이트할까요?')) return;
      applyUpdate();
    });

    const mi = $('#miniInfo');
    if (mi) mi.addEventListener('click', () => { ui.todaySub = 'summary'; setTab('today'); });
    const mp = $('#miniPause');
    if (mp) mp.addEventListener('click', () => { toggleTimer(); });

    const imp = $('#importFile');
    if (imp) imp.addEventListener('change', handleImportFile);

    window.addEventListener('hashchange', () => {
      const t = (location.hash || '').replace('#', '');
      if (TABS.indexOf(t) !== -1 && t !== ui.tab) setTab(t, false);
    });
  }

  function startTick() {
    setInterval(() => {
      const t = state.timer;
      if (t.running) {
        const txt = fmtClock(timerElapsedMs());
        const td = $('#timerDisplay');
        if (td) td.textContent = txt;
        const mt = $('#miniTime');
        if (mt) mt.textContent = txt;
        const sb = $('#subTimerBadge');
        if (sb) sb.textContent = txt.slice(3, 8);
        updateTitle();
      }
      const k = todayKey();
      if (k !== lastDay) {
        lastDay = k;
        updateAppbarSub();
        renderActiveTab();
        updateMiniTimer();
      }
    }, 250);
  }

  function boot() {
    loadState();
    applyTheme();
    bindEvents();
    const hash = (location.hash || '').replace('#', '');
    ui.tab = TABS.indexOf(hash) !== -1 ? hash : 'today';
    TABS.forEach((t) => { const el = document.getElementById('tab-' + t); if (el) el.hidden = t !== ui.tab; });
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === ui.tab));
    renderActiveTab();
    updateMiniTimer();
    startTick();
    initSW();
    if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist().catch(() => {}); } catch (e) {} }
    // 콘솔에서 디버깅·검증할 수 있게 최소 핸들 노출
    window.__cpa6m = { version: APP_VERSION, getState: () => state, getUi: () => ui };
    // 안드로이드 래퍼(APK) 전용 최소 제어 핸들 — 허용 앱 밖으로 나가면 스톱워치를 정확히 일시정지·재개한다.
    // 일반 브라우저에서는 아무도 호출하지 않으므로 화면·데이터에 영향이 없다.
    window.__cpaNativeControl = {
      version: 3,
      status: function () {
        const t = state.timer;
        const ms = timerElapsedMs();
        return {
          running: !!t.running, subject: t.subject || 'audit',
          startedAt: t.startedAt || 0, accumulatedMs: t.accumulatedMs || 0,
          elapsedMs: ms, hasSession: !!t.running || (t.accumulatedMs || 0) > 0,
          todaySec: dayTotal(todayKey()), todayKey: todayKey()
        };
      },
      // 과목 전환(측정 중에는 웹에서 직접) — 알림·타일·플로팅 버튼에서 과목 고를 때
      setSubject: function (sid) {
        if (!PD.subjects.some((s) => s.id === sid)) return false;
        if ((state.timer.subject || 'audit') === sid) return true;
        if (state.timer.running) return false;
        selectTimerSubject(sid);
        return (state.timer.subject || 'audit') === sid;
      },
      // 알림바·퀵세팅 타일·플로팅 버튼에서 시작 (과목을 넘기면 대기 상태에서 그 과목으로 전환)
      start: function (subject, atMs) {
        const t = state.timer;
        if (t.running) return false;
        if (subject && PD.subjects.some((s) => s.id === subject) && (t.subject || 'audit') !== subject) {
          if ((t.accumulatedMs || 0) > 0) return false;
          t.subject = subject;
          t.accumulatedMs = 0;
        }
        if (!t.subject) t.subject = 'audit';
        const at = Number(atMs);
        t.running = true;
        t.startedAt = (at > 0 && at <= Date.now()) ? at : Date.now();
        const f = focusEnsure(todayKey());
        if (!f.on) f.on = true;
        save(); renderActiveTab(); updateMiniTimer(); updateTitle();
        return true;
      },
      pause: function () {
        const t = state.timer;
        if (!t.running) return false;
        t.accumulatedMs = timerElapsedMs();
        t.running = false; t.startedAt = null;
        save(); renderActiveTab(); updateMiniTimer(); updateTitle();
        return true;
      },
      // 앱이 백그라운드에 있어 JS가 늦게 호출된 경우, 지정한 시각까지만 측정한 것으로 맞춘다.
      pauseAt: function (atMs) {
        const t = state.timer;
        if (!t.running) return false;
        const now = Date.now();
        const at = Number(atMs) || now;
        const end = Math.min(now, Math.max(at, t.startedAt || 0));
        t.accumulatedMs = (t.accumulatedMs || 0) + (t.startedAt ? Math.max(0, end - t.startedAt) : 0);
        t.running = false; t.startedAt = null;
        save(); renderActiveTab(); updateMiniTimer(); updateTitle();
        return true;
      },
      resume: function (atMs) {
        const t = state.timer;
        if (t.running) return false;
        if (!t.subject) t.subject = 'audit';
        const at = Number(atMs);
        t.running = true;
        t.startedAt = (at > 0 && at <= Date.now()) ? at : Date.now();
        save(); renderActiveTab(); updateMiniTimer(); updateTitle();
        return true;
      },
      // 종료(저장): 20초 이상이면 오늘 기록에 누적한다. 기록한 초를 돌려준다.
      stop: function (atMs) {
        const t = state.timer;
        if (t.running) {
          const now = Date.now();
          const at = Number(atMs);
          const end = Math.min(now, Math.max(at > 0 ? at : now, t.startedAt || 0));
          t.accumulatedMs = (t.accumulatedMs || 0) + (t.startedAt ? Math.max(0, end - t.startedAt) : 0);
          t.running = false; t.startedAt = null;
        }
        const committed = stopTimer();
        return Number(committed) || 0;
      },
      stopAt: function (atMs) { return this.stop(atMs); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
