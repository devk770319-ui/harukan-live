/* ===========================================================
   memories.js — 추억 모음 (2026-12-06 사용자: "구글 추억처럼 한 달 동안 또는 일 년 동안의 사진 중
   이쁜 사진을 모아 카드로, 여러 장이면 겹치거나 한 장씩 넘기는 애니메이션으로 추억에 잠기게")

   어떤 추억을 만드나 (앞이 먼저)
    · yearAgo   1년 전 이맘때 — 1년 전 오늘 앞뒤 7일 동안의 사진
    · thisYear  올해의 추억   — 12월 15일 ~ 1월 10일 사이에만, 그해(1월엔 지난해) 사진
    · lastMonth 지난달의 추억 — 매달 1~10일에는 지난달, 그 밖에는 '최근 한 달'(30일)
    · since     하루칸과 함께한 n — 첫 일기부터 오늘까지 (기념일 축하에서 연다)
   사진이 3장 넘게(최소 3장) 있어야 추억이 된다.

   '이쁜 사진' 고르기 (기계 학습 없이, 이 폰 안에서만)
    · 작은 그림(240px, 달력과 같은 것)을 32px로 줄여 밝기·대비·채도·선명도를 잰다
      너무 어둡거나 하얗게 날아간 것, 흐린 것, 색이 없는 것은 점수가 낮다. 화면 캡처처럼 아주 긴 세로 사진도 낮춘다
    · 그날 기분이 좋았던 글, 보관해 둔 글, 사진이 한 장뿐인 글(골라 넣은 사진일 가능성)에 점수를 더 준다
    · 같은 날 사진은 2장까지, 모두 14장까지. 고른 뒤에는 날짜 순서로 놓는다
    · 잰 점수는 이 폰에만 기억한다 (hk.memq, 사진 id → 점수). 사진·일기는 어디에도 보내지 않는다
   =========================================================== */
import * as store from './store.js';
import { t } from './i18n.js';
import { todayKey, parseKey, daysBetween } from './ui.js';

const MIN = 3;
const MAX = 14;
const PER_DAY = 2;
const SCORE_KEY = 'hk.memq';

const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shift = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return key(d); };

/** 그 기간의 사진 후보 [{ pid, entry }] (날짜 순) */
function photosIn(entries, from, to) {
  const out = [];
  for (const e of entries) {
    if (e.date < from || e.date > to) continue;
    for (const pid of (e.photos || [])) out.push({ pid, entry: e });
  }
  return out.sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : 0));
}
function entriesIn(entries, from, to) { return entries.filter((e) => e.date >= from && e.date <= to); }

/** 첫 일기 날짜 (예시 글 빼고) */
export function firstDate(entries = store.statsEntries()) {
  let f = '';
  for (const e of entries) if (!e.demo && (!f || e.date < f)) f = e.date;
  return f;
}

/** 오늘 보여 줄 추억들 (사진 점수 매기기 전, 고를 후보만) */
export function list(entries = store.statsEntries(), today = todayKey()) {
  const real = entries.filter((e) => !e.demo && !e.deletedAt);
  const td = parseKey(today);
  const out = [];
  const add = (kind, title, from, to) => {
    const cands = photosIn(real, from, to);
    if (cands.length < MIN) return;
    out.push({ kind, title, from, to, cands, entries: entriesIn(real, from, to).length, photos: cands.length });
  };
  /* 1년 전 이맘때 */
  const ya = new Date(td); ya.setFullYear(td.getFullYear() - 1);
  add('yearAgo', t('1년 전 이맘때'), shift(key(ya), -7), shift(key(ya), 7));
  /* 올해의 추억 (12/15 ~ 1/10) */
  const m = td.getMonth() + 1, dd = td.getDate();
  if ((m === 12 && dd >= 15) || (m === 1 && dd <= 10)) {
    const y = m === 12 ? td.getFullYear() : td.getFullYear() - 1;
    add('thisYear', t('{y}년의 추억', { y }), `${y}-01-01`, `${y}-12-31` < today ? `${y}-12-31` : shift(today, -1));
  }
  /* 지난달의 추억 / 최근 한 달 */
  if (dd <= 10) {
    const pm = new Date(td.getFullYear(), td.getMonth() - 1, 1);
    const last = new Date(td.getFullYear(), td.getMonth(), 0);
    add('lastMonth', t('{m}월의 추억', { m: pm.getMonth() + 1 }), key(pm), key(last));
  } else {
    add('lastMonth', t('최근 한 달의 추억'), shift(today, -30), shift(today, -1));
  }
  return out;
}

/** 첫 일기부터 오늘까지 (기념일 축하용) */
export function since(entries = store.statsEntries(), today = todayKey(), title = '') {
  const real = entries.filter((e) => !e.demo && !e.deletedAt);
  const f = firstDate(real);
  if (!f) return null;
  const cands = photosIn(real, f, today);
  return { kind: 'since', title: title || t('하루칸과 함께한 날들'), from: f, to: today, cands, entries: real.length, photos: cands.length };
}

/* ── 사진 점수 ─────────────────────────────── */
let scores = null;
function loadScores() {
  if (scores) return scores;
  try { scores = JSON.parse(localStorage.getItem(SCORE_KEY) || '{}') || {}; } catch { scores = {}; }
  return scores;
}
let saveT = 0;
function saveScores() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      const s = loadScores(); const ks = Object.keys(s);
      if (ks.length > 3000) for (const k of ks.slice(0, ks.length - 3000)) delete s[k];   // 너무 커지지 않게
      localStorage.setItem(SCORE_KEY, JSON.stringify(s));
    } catch { /* 가득 차면 다음에 다시 잰다 */ }
  }, 800);
}

/** 사진 한 장의 보기 좋은 정도 (0~1). 못 읽으면 0.4 */
export function measure(pid) {
  const s = loadScores();
  if (typeof s[pid] === 'number') return Promise.resolve(s[pid]);
  return new Promise((resolve) => {
    const img = new Image();
    let done = false;
    const fin = (v) => { if (done) return; done = true; s[pid] = +v.toFixed(3); saveScores(); resolve(s[pid]); };
    const fail = () => { if (done) return; done = true; resolve(0.4); };
    setTimeout(fail, 6000);
    img.onload = () => {
      try {
        const N = 32;
        const c = document.createElement('canvas'); c.width = N; c.height = N;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, N, N);
        const d = x.getImageData(0, 0, N, N).data;
        let sum = 0, sum2 = 0, col = 0, edge = 0;
        const L = new Float32Array(N * N);
        for (let i = 0, p = 0; i < d.length; i += 4, p++) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          L[p] = l; sum += l; sum2 += l * l;
          const rg = Math.abs(r - g), yb = Math.abs(0.5 * (r + g) - b);
          col += Math.sqrt(rg * rg + yb * yb);
        }
        const n = N * N, mean = sum / n, sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
        for (let y = 1; y < N - 1; y++) for (let k = 1; k < N - 1; k++) {
          const p = y * N + k;
          edge += Math.abs(4 * L[p] - L[p - 1] - L[p + 1] - L[p - N] - L[p + N]);
        }
        edge /= (N - 2) * (N - 2);
        const bright = 1 - Math.min(1, Math.abs(mean - 135) / 115);        // 알맞은 밝기
        const contrast = Math.min(1, sd / 60);                              // 밋밋하지 않게
        const color = Math.min(1, (col / n) / 70);                          // 빛깔
        const sharp = Math.min(1, edge / 38);                               // 흐리지 않게
        const ar = img.naturalHeight / Math.max(1, img.naturalWidth);
        const shape = ar > 1.9 ? 0.35 : 1;                                  // 화면 캡처처럼 아주 긴 세로 사진
        fin((0.3 * bright + 0.25 * contrast + 0.25 * color + 0.2 * sharp) * shape);
      } catch { fail(); }
    };
    img.onerror = fail;
    store.fillThumb(img, pid, fail, 240);
  });
}

/**
 * 추억에 넣을 사진 고르기 → [{ pid, entry }] (날짜 순, MAX 장까지)
 * 사진이 많으면 날짜를 고루 섞어 60장까지만 재 본다 (폰이 무겁지 않게)
 */
export async function pick(mem, max = MAX) {
  let cands = mem.cands;
  if (cands.length > 60) {
    const step = cands.length / 60;
    cands = Array.from({ length: 60 }, (_, i) => cands[Math.floor(i * step)]);
  }
  const scored = [];
  for (const c of cands) {
    const q = await measure(c.pid);
    const e = c.entry;
    const mood = typeof e.mood?.v === 'number' ? e.mood.v : 0;              // -1 ~ 1
    let s = q + 0.12 * Math.max(0, mood) + (e.bookmarkedAt ? 0.12 : 0) + ((e.photos || []).length === 1 ? 0.04 : 0);
    scored.push({ ...c, s, q });
  }
  scored.sort((a, b) => b.s - a.s);
  /* 너무 어둡거나 밋밋하거나 화면 캡처 같은 사진(점수 0.35 미만)은 빼다. 좋은 사진이 3장도 안 되면 어쩔 수 없이 넣는다 */
  const good = scored.filter((c) => c.q >= 0.35);
  if (good.length >= MIN) scored.splice(0, scored.length, ...good);
  const perDay = new Map();
  const chosen = [];
  for (const c of scored) {
    const n = perDay.get(c.entry.date) || 0;
    if (n >= PER_DAY) continue;
    perDay.set(c.entry.date, n + 1);
    chosen.push(c);
    if (chosen.length >= max) break;
  }
  return chosen.sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : (a.entry.photos || []).indexOf(a.pid) - (b.entry.photos || []).indexOf(b.pid)));
}

/** 추억 기간 글자 (예: 11월 1일 ~ 11월 30일) — 짧게 */
export function rangeText(mem, fmt) {
  if (mem.from === mem.to) return fmt(mem.from, { year: 'auto', weekday: false });
  /* 같은 해면 끝 날짜에는 연도를 빼서 짧게 (예: 2025년 11월 29일 ~ 12월 13일) */
  const same = mem.from.slice(0, 4) === mem.to.slice(0, 4);
  return fmt(mem.from, { year: 'auto', weekday: false }) + ' ~ ' + fmt(mem.to, { year: same ? false : 'auto', weekday: false });
}

/* ── 기념일 (첫 일기부터 30일·100일·1년·2년·3년) ── */
export const MILESTONES = [[30, '한 달'], [100, '100일'], [365, '1년'], [730, '2년'], [1095, '3년']];
const WINDOW = 14;      // 기념일이 지나고 14일 안에 앱을 열면 한 번 보여 준다 (오래전에 지난 기념일은 건너뛴다)

/** 오늘 보여 줄 기념일 → { days, label, first, entries, photos, writtenDays } 또는 null */
export function dueMilestone(entries = store.statsEntries(), today = todayKey(), seen = store.getSettings().milestoneSeen || {}) {
  const real = entries.filter((e) => !e.demo && !e.deletedAt);
  if (real.length < 3) return null;
  const f = firstDate(real);
  if (!f) return null;
  const days = daysBetween(f, today);
  for (let i = MILESTONES.length - 1; i >= 0; i--) {
    const [n, label] = MILESTONES[i];
    if (days < n) continue;
    if (days >= n + WINDOW || seen[n]) return null;
    return { days: n, label, first: f, entries: real.length,
      photos: real.reduce((a, e) => a + (e.photos || []).length, 0),
      writtenDays: new Set(real.map((e) => e.date)).size };
  }
  return null;
}
/* 번역 검사(check-i18n)가 찾도록 */
void [t('기념일:한 달'), t('기념일:100일'), t('기념일:1년'), t('기념일:2년'), t('기념일:3년'), t('기념일:일기'), t('기념일:사진')];
