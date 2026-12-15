/* ──────────────────────────────────────────────────────────────
   memoryplayer.js — 추억 보기 (2026-12-06 사용자: "구글 추억처럼… 한 장씩 넘기는 애니메이션, 추억에 잠기는 느낌")

   화면 가득, 이야기책처럼 흘러간다
    · 처음: 첫 사진을 흐리게 깔고 제목(예: 11월의 추억)과 기간이 천천히 떠오른다 (2.8초)
    · 사진마다 4.8초 — 천천히 다가가거나 옆으로 흐르는 움직임(켄 번스), 다음 사진은 겹쳐 스며들듯 바뀐다
      아래에 그날 날짜와 일기 한 줄이 떠오른다
    · 끝: 고른 사진들이 폴라로이드처럼 겹쳐 내려앉고, '사진 n장 · 일기 n편', [다시 보기] [닫기]
    · 위에 진행 막대. 오른쪽(가운데 포함)을 누르면 다음, 왼쪽 1/3을 누르면 이전, 꾹 누르면 잠깐 멈춤, 아래로 내리면 닫힘
    · 음악: 잔잔한 곡이 부드럽게 커진다(설정 '되새김 음악'을 끈 사람은 조용히). 닫으면 줄여 멈춘다
    · '동작 줄이기'를 켠 폰은 움직임 없이 바뀌기만 한다. 배너 광고는 사진 크게 보기처럼 숨긴다
   ────────────────────────────────────────────────────────────── */
import * as store from './store.js';
import { t } from './i18n.js';
import * as analytics from './analytics.js';
import * as BGM from './bgm.js';
import { fmtDate } from './ui.js';

const INTRO_MS = 2800;
const SLIDE_MS = 4800;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let root = null;
let closeFn = null;
try { window.__hkMemBack = () => { if (!root) return false; closeFn?.(); return true; }; window.__hkMemClose = () => closeFn?.(); } catch { /* */ }
export function isOpen() { return !!root; }

function lineOf(e) {
  if (e.title) return e.title;
  const s = (e.body || '').replace(/\s+/g, ' ').trim();
  const m = s.match(/^(.{6,70}?[.!?。！？])(\s|$)/);
  return m ? m[1] : (s.length > 60 ? s.slice(0, 60) + '…' : s);
}

/**
 * @param {{title:string, kind:string, from:string, to:string, entries:number}} mem
 * @param {Array<{pid:string, entry:object}>} items  날짜 순
 * @param {{track?:string, onClose?:Function, keepMusic?:boolean}} opts
 */
export function open(mem, items, opts = {}) {
  if (!items?.length) return;
  if (root) closeFn?.();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const track = opts.track || 'piano';
  const musicOn = store.getSettings().recallMusic !== false;
  analytics.design('mem:open:' + mem.kind);
  const nEntries = new Set(items.map((x) => x.entry.id)).size;

  root = document.createElement('div');
  root.className = 'mp-root' + (reduce ? ' mp-calm' : '');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', mem.title);
  root.innerHTML = `
    <div class="mp-stage"><div class="mp-layer"><img class="mp-blur" alt=""><img class="mp-fg" alt=""></div><div class="mp-layer"><img class="mp-blur" alt=""><img class="mp-fg" alt=""></div></div>
    <div class="mp-shade"></div>
    <div class="mp-bars">${items.map(() => '<span><i></i></span>').join('')}</div>
    <div class="mp-top"><div class="mp-ttl">${esc(mem.title)}</div>
      <button class="mp-x" type="button" aria-label="${esc(t('닫기'))}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="mp-intro"><div class="mp-eyebrow">${esc(t('추억'))}</div><div class="mp-big">${esc(mem.title)}</div><div class="mp-range"></div></div>
    <div class="mp-cap"><div class="mp-date"></div><div class="mp-line"></div></div>
    <div class="mp-end" hidden>
      <div class="mp-fan"></div>
      <div class="mp-end-ttl">${esc(mem.title)}</div>
      <div class="mp-end-sub">${esc(t('사진 {p}장 · 일기 {e}편', { p: items.length, e: nEntries }))}</div>
      <div class="mp-end-btns"><button class="mp-again" type="button">${esc(t('다시 보기'))}</button><button class="mp-done" type="button">${esc(t('닫기'))}</button></div>
    </div>`;
  document.body.append(root);
  document.documentElement.classList.add('pv-open', 'mp-open');
  import('./ads.js').then((A) => A.onPhotoView?.(true)).catch(() => {});
  const R = root;
  const layers = [...R.querySelectorAll('.mp-layer')];
  const bars = [...R.querySelectorAll('.mp-bars i')];
  const cap = R.querySelector('.mp-cap');
  const intro = R.querySelector('.mp-intro');
  const end = R.querySelector('.mp-end');
  R.querySelector('.mp-range').textContent = mem.from === mem.to ? fmtDate(mem.from, { weekday: false })
    : fmtDate(mem.from, { weekday: false }) + ' ~ ' + fmtDate(mem.to, { weekday: false });

  /* 미리 채워 둔다 (전체 크기 사진 — 잠긴 사진도 store 가 푼다) */
  const urls = new Array(items.length).fill('');
  const want = (k) => new Promise((res) => {
    if (k < 0 || k >= items.length) return res('');
    if (urls[k]) return res(urls[k]);
    store.getPhoto(items[k].pid).then((d) => { urls[k] = d || ''; res(urls[k]); }, () => res(''));
  });

  let idx = -1;                 // -1 = 처음 제목, items.length = 끝
  let front = 0;                // 지금 보이는 층
  let elapsed = 0;
  let last = performance.now();
  let paused = false;
  let raf = 0;
  const durOf = (i) => (i < 0 ? INTRO_MS : SLIDE_MS);
  const KB = ['kb-in-l', 'kb-in-r', 'kb-out', 'kb-pan'];

  async function show(i, dir = 1) {
    idx = i;
    elapsed = 0;
    bars.forEach((b, k) => { b.style.width = k < i ? '100%' : '0%'; });
    if (i >= items.length) { finish(); return; }
    end.hidden = true; R.classList.remove('mp-ended');
    const k = Math.max(0, i);
    const url = await want(k);
    want(k + 1);
    if (!root || idx !== i) return;
    const next = layers[1 - front];
    next.className = 'mp-layer';
    if (url) next.querySelectorAll('img').forEach((im) => { im.src = url; });   /* 뒤는 흐린 배경, 앞은 잘리지 않은 사진 */
    void next.offsetWidth;
    next.classList.add('on', reduce ? 'kb-none' : KB[(k + (dir < 0 ? 1 : 0)) % KB.length]);
    layers[front].classList.remove('on');
    front = 1 - front;
    if (i < 0) {
      R.classList.add('mp-intro-on');
      cap.classList.remove('on');
    } else {
      R.classList.remove('mp-intro-on');
      const e = items[i].entry;
      const prevE = i > 0 ? items[i - 1].entry : null;
      const same = prevE && prevE.id === e.id && dir > 0;
      if (!same) {
        cap.classList.remove('on');
        setTimeout(() => {
          if (!root || idx !== i) return;
          cap.querySelector('.mp-date').textContent = fmtDate(e.date, { year: 'auto' });
          cap.querySelector('.mp-line').textContent = lineOf(e);
          cap.classList.add('on');
        }, reduce ? 0 : 650);
      }
    }
  }

  function finish() {
    idx = items.length;
    R.classList.remove('mp-intro-on');
    R.classList.add('mp-ended');
    cap.classList.remove('on');
    layers.forEach((l) => l.classList.add('dim'));
    const fan = end.querySelector('.mp-fan');
    fan.innerHTML = '';
    const pick = items.length <= 5 ? items : [0, 1, 2, 3, 4].map((j) => items[Math.round(j * (items.length - 1) / 4)]);
    pick.forEach((it, j) => {
      const c = document.createElement('div');
      c.className = 'mp-pol';
      const n = pick.length, mid = (n - 1) / 2;
      c.style.setProperty('--r', ((j - mid) * 9) + 'deg');
      c.style.setProperty('--x', ((j - mid) * 46) + 'px');
      c.style.setProperty('--y', (Math.abs(j - mid) * 10) + 'px');
      c.style.animationDelay = (reduce ? 0 : 120 + j * 140) + 'ms';
      const im = document.createElement('img'); im.alt = '';
      if (urls[items.indexOf(it)]) im.src = urls[items.indexOf(it)]; else store.fillThumb(im, it.pid, () => {}, 240);
      c.append(im);
      fan.append(c);
    });
    end.hidden = false;
    analytics.design('mem:done:' + mem.kind);
  }

  function tick(now) {
    if (!root) return;
    const dt = now - last; last = now;
    if (!paused && idx < items.length && !document.hidden) {
      elapsed += dt;
      if (idx >= 0) bars[idx].style.width = Math.min(100, (elapsed / SLIDE_MS) * 100) + '%';
      if (elapsed >= durOf(idx)) show(idx + 1);
    }
    raf = requestAnimationFrame(tick);
  }

  /* 누르기: 왼쪽 1/3 이전 · 나머지 다음 · 꾹 누르면 멈춤 · 아래로 내리면 닫기 */
  let downAt = 0, downX = 0, downY = 0, held = false, holdT = 0;
  R.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button')) return;
    downAt = Date.now(); downX = ev.clientX; downY = ev.clientY; held = false;
    clearTimeout(holdT);
    holdT = setTimeout(() => { held = true; paused = true; R.classList.add('mp-paused'); }, 350);
  });
  R.addEventListener('pointermove', (ev) => {
    if (!downAt) return;
    const dy = ev.clientY - downY;
    if (dy > 10) R.style.transform = `translateY(${Math.min(dy, 260)}px)`;
  });
  const up = (ev) => {
    if (!downAt) return;
    clearTimeout(holdT);
    const dy = ev.clientY - downY, dx = ev.clientX - downX;
    downAt = 0;
    R.style.transform = '';
    if (held) { held = false; paused = false; R.classList.remove('mp-paused'); return; }
    if (dy > 110 && Math.abs(dx) < 120) { close(); return; }
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) show(Math.min(items.length, idx + 1)); else show(Math.max(-1, idx - 1), -1); return; }
    if (idx >= items.length) return;
    if (ev.clientX < window.innerWidth / 3) show(Math.max(-1, idx - 1), -1);
    else show(idx + 1);
  };
  R.addEventListener('pointerup', up);
  R.addEventListener('pointercancel', () => { clearTimeout(holdT); downAt = 0; R.style.transform = ''; if (held) { held = false; paused = false; R.classList.remove('mp-paused'); } });

  function close() {
    if (!root) return;
    const r = root; root = null; closeFn = null;
    cancelAnimationFrame(raf);
    r.classList.add('mp-out');
    document.documentElement.classList.remove('pv-open', 'mp-open');
    import('./ads.js').then((A) => A.onPhotoView?.(false)).catch(() => {});
    if (!opts.keepMusic && BGM.state().id === track) BGM.stop();   // 홈 추억 카드에서 연 것은 카드 음악이 끊기지 않게 이어 간다
    analytics.design('mem:close:' + (idx >= items.length ? 'end' : Math.max(0, idx)));
    setTimeout(() => r.remove(), 320);
    try { opts.onClose?.(); } catch { /* */ }
  }
  closeFn = close;
  R.querySelector('.mp-x').addEventListener('click', close);
  R.querySelector('.mp-done').addEventListener('click', close);
  R.querySelector('.mp-again').addEventListener('click', () => { layers.forEach((l) => l.classList.remove('dim')); show(0); });

  if (musicOn) BGM.play(track);
  requestAnimationFrame(() => R.classList.add('mp-in'));
  show(-1);
  raf = requestAnimationFrame(tick);
  return { close, get index() { return idx; } };
}
