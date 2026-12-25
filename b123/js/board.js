/* ===========================================================
   board.js — 서버 공지 (1.9.1 · 패치 116, 2026-12-14 사용자
   "공지사항 같은 내용을 매번 업데이트 말고 만들어서 자동으로 보여지게")

   패치 서버(harukan-live)의 board.json 을 읽어 공지사항 목록·팝업을 띄운다.
   앱 업데이트·패치 없이 서버 파일만 고치면 바뀐다.
   · 읽기만 한다(GET). 일기·사진·설정은 보내지 않는다 — 패치 확인(manifest.json)과 같은 방식.
   · 3시간에 한 번까지만 받는다. 받은 것은 폰에 두고(hk.board), 인터넷이 없으면 그것을 쓴다.
   · 못 받거나 모양이 틀리면 아무것도 하지 않는다(앱은 그대로).

   board.json 모양 (v:1)
   { "v": 1, "items": [ {
       "id": "ye2026-memokan",                 // 영문·숫자·-_ 만
       "date": "2026-12-15",                   // 공지사항 목록 날짜·순서
       "start": "2026-12-15T00:00:00+09:00",   // 이때부터 (없으면 바로)
       "end":   "2027-01-10T23:59:59+09:00",   // 이때까지 (지나면 목록·팝업에서 저절로 빠짐)
       "who": ["sub", "lifetime"],             // sub(월·1년) lifetime(평생) trial(체험 중) free(무료) — 없으면 모두
                                               // freepass(2월 말까지 무료 중인 무료 사용자) subpass(결제일 미루기 대상 구독자) — 패치 121 부터. 옛 앱은 모르는 값이라 안 보여 준다
       "countries": ["MX"], "notCountries": ["TR"],   // 기기 지역(언어 설정의 -MX 등). 없으면 모두
       "langs": ["ko","en"],                   // 이 언어 사용자에게만 (없으면 모두, 글이 없는 언어는 en → ko 글)
       "minNative": 64,                        // 이 앱 버전(versionCode) 이상만
       "list": true,                           // 알림 › 공지사항 목록에도 넣기
       "popup": { "design": 1, "designBy": { "MX": 2, "TR": 4 }, "every": 24, "max": 6, "newDays": 1, "image": "https://…" },
       "action": "memokan" | "plus" | "notices" | "route" | "url" | "none",
       "route": "/plus", "url": "https://…",
       "text": { "ko": { "title": "…", "chip": "…", "sub": "…", "body": "…", "devices": ["모바일","태블릿","PC"],
                         "button": "…", "items": ["공지사항 목록에 보일 문단", "…"] }, "en": { … } }
   } ] }
   팝업: [다시 보지 않기]를 켜고 닫으면 다시 안 뜬다. 버튼을 누른 사람에게도 다시 안 띄운다.
         그냥 닫으면 every 시간(기본 24) 뒤에 다시, max 번(기본 5)까지.
   =========================================================== */

import * as store from './store.js';
import * as i18n from './i18n.js';
import { t } from './i18n.js';
import * as plus from './plus.js';
import * as analytics from './analytics.js';

export const BOARD_URL = 'https://devk770319-ui.github.io/harukan-live/board.json';
const CK = 'hk.board';
const EVERY = 3 * 3600e3;
const H = 3600e3, D = 864e5;

const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s);
const okHttps = (s) => typeof s === 'string' && /^https:\/\/[^\s"'<>]+$/.test(s);

/* 시험용 주소: 자동 시험(window.__hkBoardUrl) · 개발판(hk.devBuild)의 hk.boardUrl — 스토어판은 항상 BOARD_URL */
function url() {
  try { if (typeof window.__hkBoardUrl === 'string') return window.__hkBoardUrl; } catch { /* */ }
  try { if (localStorage.getItem('hk.devBuild') === '1' && localStorage.getItem('hk.boardUrl')) return localStorage.getItem('hk.boardUrl'); } catch { /* */ }
  return BOARD_URL;
}

/** 모양 검사 — 틀린 항목은 버린다 */
export function clean(j) {
  if (!j || j.v !== 1 || !Array.isArray(j.items)) return null;
  const items = j.items.filter((it) => it && okId(it.id) && it.text && typeof it.text === 'object'
    && Object.values(it.text).some((x) => x && typeof x.title === 'string')).slice(0, 30);
  const fp = typeof j.freePassEnd === 'string' && Number.isFinite(Date.parse(j.freePassEnd)) ? { freePassEnd: j.freePassEnd } : {};   // 2월 말까지 무료의 끝 시각(서버에서 조정)
  return { v: 1, items, ...fp };
}

let data = null;
function fromCache() {
  if (data) return data;
  try { const c = JSON.parse(localStorage.getItem(CK) || 'null'); data = c && clean(c.data); } catch { data = null; }
  return data;
}

let inflight = null;
/** 서버에서 받기 (3시간에 한 번까지, force 면 바로). 받은 뒤 바뀌었으면 true */
export function refresh(force = false) {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      let at = 0; try { at = JSON.parse(localStorage.getItem(CK) || 'null')?.at || 0; } catch { /* */ }
      if (!force && Date.now() - at < EVERY && fromCache()) return false;
      const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 8000);
      let j;
      try { const r = await fetch(url() + '?t=' + Math.floor(Date.now() / 600000), { cache: 'no-store', signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); j = await r.json(); }
      finally { clearTimeout(tm); }
      const c = clean(j);
      if (!c) return false;
      const before = JSON.stringify(fromCache());
      data = c;
      try { localStorage.setItem(CK, JSON.stringify({ at: Date.now(), data: c })); } catch { /* */ }
      return before !== JSON.stringify(c);
    } catch { return false; }
    finally { setTimeout(() => { inflight = null; }, 0); }
  })();
  return inflight;
}

/* ── 누구에게 ── */
let nativeBuild = Infinity;
let nbLoaded = false;
async function loadNative() {
  if (nbLoaded) return; nbLoaded = true;
  try { const A = window.Capacitor?.isNativePlatform?.() ? window.Capacitor?.Plugins?.App : null; if (A?.getInfo) { const i = await A.getInfo(); const b = +i.build; if (Number.isFinite(b) && b > 0) nativeBuild = b; } } catch { /* */ }
}
/* 2월 말까지 무료 (2026-12-21): 이 기능이 들어간 앱만 아는 구분을 더한다 — 공지가 기능 없는 옛 앱에 뜨지 않게 */
function kinds() {
  const k = kind(); const out = [k];
  try { if (plus.freePass() || plus.trialExtended()) out.push('freepass');   // 체험이 2월 말까지 늘어난 사람도 '2월 28일까지 무료' 공지 대상 (2026-12-25)
    if (k === 'sub' && plus.FREEPASS_ON && JSON.parse(localStorage.getItem('hk.subDefer') || 'null')?.until) out.push('subpass'); } catch { /* */ }   // subpass: 결제일이 실제로 미뤄진 구독자만
  return out;
}
export function kind() {
  try { return plus.isLifetime() ? 'lifetime' : plus.isMonthly() ? 'sub' : plus.inTrial() ? 'trial' : 'free'; } catch { return 'free'; }
}
export function region() {
  try {
    for (const l of navigator.languages || [navigator.language]) { const m = /[-_]([A-Za-z]{2})$/.exec(l || ''); if (m) return m[1].toUpperCase(); }
  } catch { /* */ }
  return '';
}
const time = (s) => { const v = Date.parse(s); return Number.isFinite(v) ? v : null; };
export function textOf(it) { const L = it.text || {}; return L[i18n.current()] || L.en || L.ko || Object.values(L)[0]; }

export function active(it, now = Date.now()) {
  const s = time(it.start), e = time(it.end);
  if (s != null && now < s) return false;
  if (e != null && now > e) return false;
  if (it.minNative && !(nativeBuild >= it.minNative)) return false;
  if (Array.isArray(it.who) && it.who.length && !kinds().some((k) => it.who.includes(k))) return false;
  const rg = region();
  if (Array.isArray(it.countries) && it.countries.length && !it.countries.includes(rg)) return false;
  if (Array.isArray(it.notCountries) && rg && it.notCountries.includes(rg)) return false;
  if (Array.isArray(it.langs) && it.langs.length && !it.langs.includes(i18n.current())) return false;
  return !!textOf(it);
}
export function items() { const d = fromCache(); return d ? d.items.filter((it) => active(it)) : []; }

/* ── 공지사항 목록에 넣을 모양 (notices.js 가 합친다) ── */
export function listItems() {
  return items().filter((it) => it.list).map((it) => {
    const x = textOf(it);
    return { id: 'b:' + it.id, board: it, date: /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') ? it.date : new Date().toISOString().slice(0, 10),
      title: { [i18n.current()]: (x.listTitle || x.title || '').replace(/\n/g, ' ') }, items: { [i18n.current()]: Array.isArray(x.items) && x.items.length ? x.items : [x.body || ''].filter(Boolean) },
      image: okHttps(it.image) ? it.image : undefined };
  });
}

/** 버튼이 하는 일 — 없으면 null */
export function actionOf(it) {
  const x = textOf(it) || {};
  const a = it.action;
  if (!a || a === 'none') return null;
  const label = x.button || (a === 'memokan' ? t('메모칸 받기') : t('확인'));
  if (a === 'memokan') return { label, run: () => import('./promo.js').then((P) => P.getApp('board_' + it.id)).catch(() => {}) };
  if (a === 'plus') return { label, run: () => import('./app.js').then((A) => A.go('/plus')).catch(() => {}) };
  if (a === 'notices') return { label, run: () => import('./app.js').then((A) => A.go('/notices')).catch(() => {}) };
  if (a === 'route' && typeof it.route === 'string' && /^\/[A-Za-z0-9/_?=&.-]*$/.test(it.route)) return { label, run: () => import('./app.js').then((A) => A.go(it.route)).catch(() => {}) };
  if (a === 'url' && okHttps(it.url)) return { label, run: () => { try { window.__hkOutAt = Date.now(); } catch { /* */ } window.open(it.url, '_blank'); } };
  return null;
}

/* ── 팝업 ── */
const ST = 'boardPop';   // meta: { [id]: { n, last, off, done } }
async function stateAll() { return (await store.metaGet(ST, {})) || {}; }
async function setState(id, patch) { const all = await stateAll(); all[id] = { ...(all[id] || {}), ...patch }; await store.metaSet(ST, all); }

async function due(now = Date.now()) {
  const all = await stateAll();
  const s = store.getSettings();
  for (const it of items()) {
    const p = it.popup; if (!p || typeof p !== 'object') continue;
    const st = all[it.id] || {};
    if (st.off || st.done) continue;
    if ((st.n || 0) >= (p.max || 5)) continue;
    if (st.last && now - st.last < (p.every || 24) * H) continue;
    const nd = p.newDays == null ? 1 : +p.newDays;   // 새 설치 첫날은 처음 안내가 많아 띄우지 않는다
    if (nd > 0 && s.trialStartedAt && now - s.trialStartedAt < nd * D) continue;
    return it;
  }
  return null;
}

let pT = null; let shownThisRun = false;
/** 켤 때·돌아올 때 부른다. 다른 창이 떠 있으면 닫힐 때까지 기다린다(10분) */
export function maybePopup(tries = 0) {
  if (shownThisRun) return;
  clearTimeout(pT);
  pT = setTimeout(async () => {
    try {
      await loadNative();
      const it = await due(); if (!it) return;
      const h = location.hash || '#/home';
      const lk = document.getElementById('lockscreen');
      const busy = document.hidden || (lk && !lk.hidden)
        || document.querySelector('#sheetRoot .sheet, .live-ov, .tp-root, .ob-root, .ps-root, .alarm-root, .ms-root, .upd-wall:not([hidden])')
        || document.documentElement.classList.contains('alarm-open') || !(h === '#/' || h.startsWith('#/home'));
      if (busy) { if (tries < 200) maybePopup(tries + 1); return; }
      shownThisRun = true;
      await show(it);
    } catch (e) { console.error('서버 공지 팝업', e); }
  }, tries ? 3000 : 6000);
}

/** 앱을 켤 때 (app.js): 가진 것으로 먼저, 받은 뒤 바뀌었으면 다시 */
export async function boot() {
  await loadNative();
  maybePopup();
  const changed = await refresh();
  if (changed) { maybePopup(); bellDot().catch(() => {}); }
}
/* 홈이 이미 그려진 뒤 새 서버 공지가 오면 종 아이콘에 빨간 점만 단다(화면을 다시 그리지 않음) */
async function bellDot() {
  const N = await import('./notices.js');
  if (!N.hasUnread()) return;
  const lb = t('공지사항');
  document.querySelectorAll('button').forEach((b) => {
    if ((b.getAttribute('aria-label') === lb || b.getAttribute('title') === lb) && !b.querySelector('.dot-badge')) {
      const s = document.createElement('span'); s.className = 'dot-badge'; s.setAttribute('aria-hidden', 'true'); b.append(s);
    }
  });
}

const evId = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);

export async function show(it, { preview = false } = {}) {
  const x = textOf(it); if (!x) return;
  const { openSheet, el } = await import('./ui.js');
  const p = it.popup || {};
  const rg = region();
  const n = Math.min(10, Math.max(1, +((p.designBy && p.designBy[rg]) || p.design || 1) || 1));
  const V = DESIGNS[n - 1];
  injectCss();
  if (!preview) { const st = (await stateAll())[it.id] || {}; await setState(it.id, { n: (st.n || 0) + 1, last: Date.now() }); analytics.design('board:' + evId(it.id) + ':shown:' + n); }

  let off = false, acted = false;
  const card = el('div', { class: 'rn-card', style: `--rn-bg:${V.bg};--rn-ink:${V.ink};--rn-sub:${V.sub};--rn-acc:${V.acc};--rn-on:${V.on};--rn-dev:${V.devbg};--rn-x:${V.x};--rn-xc:${V.xc || V.ink}` });
  const art = el('div', { class: 'rn-art' });
  art.innerHTML = okHttps(p.image)
    ? `<img src="${esc(p.image)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">`
    : `<svg viewBox="0 0 316 168" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${V.art()}</svg>`;
  const xb = el('button', { class: 'rn-x', type: 'button', 'aria-label': t('닫기') }, '✕');
  art.append(xb);
  const body = el('div', { class: 'rn-body' });
  const devs = Array.isArray(x.devices) && x.devices.length === 3 ? x.devices : null;
  body.innerHTML =
    (x.chip ? `<span class="rn-chip">${esc(x.chip)}</span>` : '')
    + `<div class="rn-t">${esc(x.title).replace(/\n/g, '<br>')}</div>`
    + (x.sub ? `<div class="rn-s">${esc(x.sub)}</div>` : '')
    + (x.body ? `<div class="rn-p">${esc(x.body).replace(/\n/g, '<br>')}</div>` : '')
    + (devs ? `<div class="rn-dev">${['m', 't', 'p'].map((k, i) => `<div>${DEV_ICON[k]}<span>${esc(devs[i])}</span></div>`).join('')}</div>` : '');
  const act = actionOf(it);
  if (act) {
    const b = el('button', { class: 'rn-cta', type: 'button' }, esc(act.label));
    b.addEventListener('click', () => { acted = true; if (!preview) { setState(it.id, { done: true }).catch(() => {}); analytics.design('board:' + evId(it.id) + ':cta'); } close(); setTimeout(() => act.run(), 0); });
    body.append(b);
  }
  const foot = el('div', { class: 'rn-foot' });
  const lab = el('label', { class: 'rn-off' });
  const cb = el('input', { type: 'checkbox' });
  cb.addEventListener('change', () => { off = cb.checked; });
  lab.append(cb, el('span', {}, esc(t('다시 보지 않기'))));
  const cl = el('button', { class: 'rn-close', type: 'button' }, esc(t('닫기')));
  foot.append(lab, cl);
  body.append(foot);
  card.append(art, body);

  const close = openSheet({ center: true, content: card, onClose: () => {
    if (preview) return;
    if (off) { setState(it.id, { off: true }).catch(() => {}); analytics.design('board:' + evId(it.id) + ':off'); }
    else if (!acted) analytics.design('board:' + evId(it.id) + ':close');
  } });
  const sheet = card.closest('.sheet'); sheet?.classList.add('rn-sheet');
  xb.addEventListener('click', () => close());
  cl.addEventListener('click', () => close());
}

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ── 모양 10가지 (2026-12-14 연말 시안 1~10) ── */
const DEV_ICON = {
  m: '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="8" y="3" width="10" height="20" rx="2.4"/><path d="M11.5 19.5h3"/></svg>',
  t: '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="18" height="18" rx="2.4"/><path d="M11.5 19h3"/></svg>',
  p: '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="20" height="13" rx="1.8"/><path d="M9 22h8M13 18v4"/></svg>',
};
let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
function snow(n, col, maxr = 1.8, h = 168, sd = 7) { seed = sd; let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${(rnd() * 316).toFixed(1)}" cy="${(rnd() * h).toFixed(1)}" r="${(0.5 + rnd() * maxr).toFixed(2)}" fill="${col}" opacity="${(0.35 + rnd() * 0.6).toFixed(2)}"/>`; return s; }
function burst(cx, cy, r, col, n = 16) { let s = ''; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r1 = r * 0.35, r2 = r * (0.85 + ((i % 2) ? 0 : 0.15)); s += `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-linecap="round"/><circle cx="${(cx + Math.cos(a) * (r2 + 4)).toFixed(1)}" cy="${(cy + Math.sin(a) * (r2 + 4)).toFixed(1)}" r="1.2" fill="${col}"/>`; } return s; }
function star8(cx, cy, R, r, col) { const p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r : (i % 4 ? R * 0.6 : R); p.push((cx + Math.cos(a) * rr).toFixed(1) + ',' + (cy + Math.sin(a) * rr).toFixed(1)); } return `<polygon points="${p.join(' ')}" fill="${col}"/>`; }
function wreath(cx, cy, R) {
  let s = '';
  for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, deg = a * 180 / Math.PI + (i % 2 ? 40 : -40); s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="3.6" fill="${i % 3 ? '#2f5a3f' : '#3f7352'}" transform="rotate(${deg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.3, rr = R + (i % 2 ? 5 : -5); s += `<circle cx="${(cx + Math.cos(a) * rr).toFixed(1)}" cy="${(cy + Math.sin(a) * rr).toFixed(1)}" r="3" fill="#a3242f"/>`; }
  return s + `<path d="M${cx - 12} ${cy + R + 2} q12 -10 24 0 M${cx} ${cy + R - 4} l-9 22 M${cx} ${cy + R - 4} l9 22" stroke="#a3242f" stroke-width="3" fill="none" stroke-linecap="round"/>`;
}
function cal() {
  let s = ''; const x0 = 64, y0 = 40, w = 26, h = 19;
  for (let i = 0; i < 35; i++) { const c = i % 7, r = Math.floor(i / 7), d = i - 1; if (d < 0 || d > 30) continue; const x = x0 + c * w, y = y0 + r * h, last = d === 30;
    s += `<rect x="${x}" y="${y}" width="${w - 4}" height="${h - 4}" rx="4" fill="${last ? '#c9a25a' : '#2b2620'}" opacity="${last ? 1 : (0.08 + 0.025 * d).toFixed(3)}"/>`;
    if (last) s += `<text x="${x + 11}" y="${y + 12}" font-size="9" font-weight="800" text-anchor="middle" fill="#fff">31</text>`; }
  return s;
}
const DESIGNS = [
  { bg: '#14213d', ink: '#f3eee4', sub: '#d8b56a', acc: '#d8b56a', on: '#14213d', devbg: 'rgba(255,255,255,.06)', x: 'rgba(255,255,255,.14)',
    art: () => `<defs><linearGradient id="rnA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1730"/><stop offset="1" stop-color="#1d2f55"/></linearGradient></defs><rect width="316" height="168" fill="url(#rnA)"/>${snow(70, '#fff', 1.6)}<path d="M246 44a24 24 0 1 0 22 34a19 19 0 1 1 -22 -34z" fill="#d8b56a"/><path d="M0 150 Q80 128 160 146 T316 138 V168 H0z" fill="#f3eee4" opacity=".92"/>` },
  { bg: '#11342a', ink: '#f2ece0', sub: '#d6b26a', acc: '#d6b26a', on: '#11342a', devbg: 'rgba(255,255,255,.06)', x: 'rgba(255,255,255,.14)',
    art: () => `<rect width="316" height="168" fill="#0c281f"/>${snow(40, '#f2ece0', 1.2)}${[[70, 70, 40], [158, 38, 64], [246, 70, 40]].map(([x, y, w]) => `<path d="M${x} ${y} L${x + w / 2} 150 L${x - w / 2} 150 Z" fill="none" stroke="#d6b26a" stroke-width="1.4"/><path d="M${x} ${y + 30} L${x + w / 3.2} ${y + 62}M${x} ${y + 30} L${x - w / 3.2} ${y + 62}" stroke="#d6b26a" stroke-width="1" opacity=".55"/>`).join('')}${star8(158, 32, 10, 3, '#e9c97f')}<line x1="20" y1="150" x2="296" y2="150" stroke="#d6b26a" stroke-width="1"/>` },
  { bg: '#fbf6ee', ink: '#3a1d21', sub: '#8a2433', acc: '#6e1a26', on: '#fbe9d2', devbg: '#f3e9dc', x: 'rgba(255,255,255,.22)', xc: '#fff',
    art: () => `<rect width="316" height="168" fill="#5e1722"/><rect x="146" y="0" width="24" height="168" fill="#c9a25a"/><rect x="0" y="118" width="316" height="20" fill="#c9a25a"/><path d="M158 118 C128 82 96 96 112 116 C120 126 146 122 158 118 C170 122 196 126 204 116 C220 96 188 82 158 118Z" fill="none" stroke="#e6c681" stroke-width="5" stroke-linejoin="round"/><circle cx="158" cy="118" r="8" fill="#e6c681"/>` },
  { bg: '#121212', ink: '#f1ede4', sub: '#cfae6b', acc: '#cfae6b', on: '#121212', devbg: 'rgba(255,255,255,.06)', x: 'rgba(255,255,255,.14)',
    art: () => `<rect width="316" height="168" fill="#121212"/><line x1="24" y1="36" x2="292" y2="36" stroke="#cfae6b" stroke-width=".7" opacity=".5"/><line x1="24" y1="140" x2="292" y2="140" stroke="#cfae6b" stroke-width=".7" opacity=".5"/><text x="158" y="122" text-anchor="middle" font-size="84" font-weight="200" letter-spacing="6" fill="none" stroke="#cfae6b" stroke-width="1.4">2027</text><text x="158" y="30" text-anchor="middle" font-size="9.5" letter-spacing="5" fill="#cfae6b">HAPPY NEW YEAR</text>${snow(14, '#cfae6b', 1)}` },
  { bg: '#fffaf3', ink: '#24304d', sub: '#c0623c', acc: '#24304d', on: '#fff', devbg: '#f5ede2', x: 'rgba(255,255,255,.25)', xc: '#fff',
    art: () => `<defs><linearGradient id="rnS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a63"/><stop offset=".55" stop-color="#b9708a"/><stop offset="1" stop-color="#f3b58a"/></linearGradient></defs><rect width="316" height="168" fill="url(#rnS)"/><circle cx="158" cy="104" r="44" fill="#fbe3b8" opacity=".18"/><circle cx="158" cy="104" r="30" fill="#fbe3b8"/><path d="M0 168 L0 128 L60 98 L104 124 L150 92 L206 128 L250 104 L316 136 L316 168Z" fill="#24304d"/><path d="M0 168 L0 146 L80 126 L150 150 L230 128 L316 152 L316 168Z" fill="#1a2440"/>${snow(10, '#fff', 0.8, 70)}` },
  { bg: '#0e1430', ink: '#f1eee8', sub: '#e2bd73', acc: '#e2bd73', on: '#0e1430', devbg: 'rgba(255,255,255,.06)', x: 'rgba(255,255,255,.14)',
    art: () => `<rect width="316" height="168" fill="#0a0f26"/>${burst(92, 66, 40, '#e2bd73', 18)}${burst(214, 52, 30, '#f1eee8', 14)}${burst(250, 112, 18, '#e2bd73', 10)}${burst(50, 124, 14, '#f1eee8', 10)}${snow(26, '#f1eee8', 0.9)}` },
  { bg: '#f8f1e6', ink: '#2d241b', sub: '#ad6436', acc: '#ad6436', on: '#fff', devbg: '#efe4d4', x: 'rgba(0,0,0,.08)', xc: '#2d241b',
    art: () => `<rect width="316" height="168" fill="#efe2cf"/><rect x="88" y="16" width="140" height="152" rx="70" ry="70" fill="#2b2a3d"/><rect x="88" y="86" width="140" height="82" fill="#2b2a3d"/>${(() => { seed = 21; let s = ''; for (let i = 0; i < 22; i++) s += `<circle cx="${(96 + rnd() * 124).toFixed(1)}" cy="${(24 + rnd() * 136).toFixed(1)}" r="${(0.6 + rnd() * 1.3).toFixed(2)}" fill="#fff" opacity=".7"/>`; return s; })()}<line x1="158" y1="16" x2="158" y2="168" stroke="#efe2cf" stroke-width="4"/><line x1="88" y1="92" x2="228" y2="92" stroke="#efe2cf" stroke-width="4"/><rect x="0" y="150" width="316" height="18" fill="#d9c5a8"/><circle cx="158" cy="104" r="22" fill="#f0a64a" opacity=".18"/><rect x="146" y="112" width="24" height="40" rx="3" fill="#f6efe2"/><path d="M158 92 C150 102 152 110 158 112 C164 110 166 102 158 92Z" fill="#f0a64a"/>` },
  { bg: '#1b1c3a', ink: '#efeaf7', sub: '#c9b6f0', acc: '#efeaf7', on: '#1b1c3a', devbg: 'rgba(255,255,255,.06)', x: 'rgba(255,255,255,.14)',
    art: () => `<defs><radialGradient id="rnR" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#3b3a74"/><stop offset="1" stop-color="#15162e"/></radialGradient></defs><rect width="316" height="168" fill="url(#rnR)"/>${snow(55, '#fff', 1, 168, 3)}<polyline points="40,120 78,96 112,108 150,72" fill="none" stroke="#c9b6f0" stroke-width=".8" opacity=".6"/><polyline points="196,104 236,86 276,114" fill="none" stroke="#c9b6f0" stroke-width=".8" opacity=".6"/><circle cx="158" cy="74" r="40" fill="#fff" opacity=".06"/>${star8(158, 74, 24, 4, '#fff6dc')}` },
  { bg: '#fbf8f1', ink: '#1f3a2b', sub: '#a3242f', acc: '#1f3a2b', on: '#fbf8f1', devbg: '#f0ebe0', x: 'rgba(0,0,0,.06)', xc: '#1f3a2b',
    art: () => `<rect width="316" height="168" fill="#f3eee2"/>${snow(30, '#c9bfae', 1.2, 168, 11)}${wreath(158, 78, 48)}<text x="158" y="84" text-anchor="middle" font-size="13" font-weight="800" fill="#1f3a2b" letter-spacing="1">2026</text>` },
  { bg: '#f7f3ec', ink: '#2b2620', sub: '#ad6436', acc: '#2b2620', on: '#f7f3ec', devbg: '#efe8dc', x: 'rgba(0,0,0,.06)', xc: '#2b2620',
    art: () => `<rect width="316" height="168" fill="#efe8dc"/>${cal()}<text x="158" y="30" font-size="11" font-weight="800" text-anchor="middle" fill="#2b2620" letter-spacing="2">DECEMBER 2026</text><path d="M262 112 l14 0 m-5 -5 l5 5 l-5 5" stroke="#ad6436" stroke-width="1.6" fill="none" stroke-linecap="round"/><text x="282" y="116" font-size="10" font-weight="800" fill="#ad6436">JAN</text>` },
];
export const DESIGN_COUNT = DESIGNS.length;

function injectCss() {
  if (document.getElementById('rn-css')) return;
  const st = document.createElement('style'); st.id = 'rn-css';
  st.textContent = `
.sheet.rn-sheet{padding:0;background:transparent;box-shadow:none;width:min(340px,calc(100vw - 36px));overflow:visible;max-height:92vh}
.sheet.rn-sheet>.sheet-x{display:none}
.rn-card{background:var(--rn-bg);color:var(--rn-ink);border-radius:24px;overflow:hidden;box-shadow:0 18px 40px rgba(0,0,0,.35);max-height:90vh;overflow-y:auto}
.rn-art{position:relative;height:140px;overflow:hidden;direction:ltr}
.rn-art svg{position:absolute;inset:0;width:100%;height:100%;font-family:inherit}
.rn-x{position:absolute;inset-inline-end:12px;top:12px;width:32px;height:32px;border-radius:50%;border:0;background:var(--rn-x);color:var(--rn-xc);font-size:16px;display:grid;place-items:center}
.rn-body{padding:18px 22px 14px}
.rn-chip{display:inline-block;font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:99px;color:var(--rn-sub);border:1px solid var(--rn-sub);border:1px solid color-mix(in srgb,var(--rn-sub) 40%,transparent);background:color-mix(in srgb,var(--rn-sub) 14%,transparent)}
.rn-t{font-size:19.5px;font-weight:800;letter-spacing:-.03em;line-height:1.32;margin-top:10px}
.rn-s{font-size:13px;font-weight:700;margin-top:4px;color:var(--rn-sub)}
.rn-p{font-size:13px;line-height:1.62;margin-top:10px;opacity:.86}
.rn-dev{display:flex;margin-top:14px;padding:10px 6px;border-radius:14px;background:var(--rn-dev)}
.rn-dev>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11.5px;font-weight:600;text-align:center}
.rn-dev svg{width:26px;height:26px}
.rn-cta{display:block;width:100%;margin-top:16px;min-height:48px;border:0;border-radius:14px;font-size:15.5px;font-weight:800;background:var(--rn-acc);color:var(--rn-on);font-family:inherit;padding:8px 12px}
.rn-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;font-size:12.5px;opacity:.85}
.rn-off{display:flex;align-items:center;gap:7px;min-height:36px}
.rn-off input{width:17px;height:17px;accent-color:var(--rn-acc);margin:0}
.rn-close{border:0;background:none;color:inherit;font:inherit;min-height:36px;padding:0 4px}`;
  document.head.append(st);
}
