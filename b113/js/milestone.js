/* ──────────────────────────────────────────────────────────────
   milestone.js — 일기 쓴 지 한 달·100일·1년… 기념 화면 (2026-12-06 사용자:
   "일기 쓴 지 한 달이 되었거나 일 년이 되었을 때 뭔가 이벤트 애니메이션이 있으면 좋겠다")

   · 언제: 첫 일기(예시 글 빼고)부터 30일·100일·365일·730일·1095일이 된 뒤 14일 안에 홈을 열면 한 번.
     글이 3편 넘게(최소 3편) 있어야 한다. 본 기념일은 settings.milestoneSeen[일수] 에 적어 다시 안 띄운다.
     오래전에 지난 기념일은 건너뛰고 다음 기념일을 기다린다 (기존 사용자에게 갑자기 '한 달'이 뜨지 않게).
   · 모습(절제된 고급스러움): 짙은 남색→자주 빛 바탕에 금빛 빛가루가 천천히 떠오르고,
     '하루칸과 함께한 지' → 큰 글씨 '한 달'이 빛을 머금고 떠오른다. 첫 일기 날짜, 일기·사진·쓴 날 수,
     그동안의 사진 몇 장이 폴라로이드처럼 하나씩 내려앉는다. [그동안의 추억 보기] [닫기]
   · 음악: '꿈꾸는 오후'(설정 '되새김 음악'을 끈 사람은 조용히). 모두 이 폰 안에서만 — 아무것도 보내지 않는다
   ────────────────────────────────────────────────────────────── */
import * as store from './store.js';
import { t, current as curLang } from './i18n.js';
import * as analytics from './analytics.js';
import * as BGM from './bgm.js';
import * as M from './memories.js';
import { fmtDate } from './ui.js';

const TRACK = 'dream';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let root = null;
let closeFn = null;
try { window.__hkMilestoneBack = () => { if (!root) return false; closeFn?.(); return true; }; window.__hkMilestoneClose = () => closeFn?.(); } catch { /* */ }
export function isOpen() { return !!root; }

function message(days) {
  if (days === 30) return t('한 달 동안 하루를 차곡차곡 남겨 왔어요. 그 하루들이 여기 모여 있어요.');
  if (days === 100) return t('백 번의 하루가 지났어요. 그사이 적어 둔 마음들을 다시 꺼내 볼까요?');
  if (days === 365) return t('1년 전의 나부터 오늘의 나까지, 한 해가 고스란히 담겼어요.');
  return t('그동안 쌓인 하루들이 여기 있어요. 오늘도 와 주어서 고마워요.');
}

/** 홈을 그린 뒤 부른다. 띄웠으면 true */
export function maybeShow() {
  if (root) return false;
  if (document.querySelector('#sheetRoot .sheet') || document.documentElement.classList.contains('pv-open')) return false;
  const lock = document.getElementById('lockscreen');
  if (lock && !lock.hidden) return false;
  const due = M.dueMilestone();
  if (!due) return false;
  show(due);
  return true;
}

export async function show(due) {
  if (root) closeFn?.();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const seen = { ...(store.getSettings().milestoneSeen || {}), [due.days]: Date.now() };
  store.saveSettings({ milestoneSeen: seen }, { silent: true }).catch(() => {});
  analytics.design('milestone:show:' + due.days);
  /* 기념 화면 글자는 다른 화면과 같은 낱말이라도 따로 번역한다('한 달'은 PDF 기간 고르기에도 쓰여 'Month', 여기서는 '1 month').
     한국어는 그대로 보이고, 다른 언어는 '기념일:…' 키로 (2026-12-06 원어민 검수) */
  const MSK = { '한 달': () => t('기념일:한 달'), '100일': () => t('기념일:100일'), '1년': () => t('기념일:1년'), '2년': () => t('기념일:2년'), '3년': () => t('기념일:3년'), '일기': () => t('기념일:일기'), '사진': () => t('기념일:사진') };
  const ms = (ko) => (curLang() === 'ko' || !MSK[ko] ? ko : MSK[ko]());
  const label = ms(due.label);
  root = document.createElement('div');
  root.className = 'ms-root' + (reduce ? ' ms-calm' : '');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
    <canvas class="ms-dust" aria-hidden="true"></canvas>
    <div class="ms-glow" aria-hidden="true"></div>
    <button class="ms-x" type="button" aria-label="${esc(t('닫기'))}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="ms-body">
      <div class="ms-eyebrow">${esc(t('하루칸과 함께한 지'))}</div>
      <div class="ms-big">${esc(label)}</div>
      <div class="ms-first">${esc(t('{date}에 첫 일기를 썼어요', { date: fmtDate(due.first, { year: true, weekday: false }) }))}</div>
      <div class="ms-fan"></div>
      <div class="ms-stats">
        <div><b>${due.entries}</b><span>${esc(ms('일기'))}</span></div>
        <div><b>${due.photos}</b><span>${esc(ms('사진'))}</span></div>
        <div><b>${due.writtenDays}</b><span>${esc(t('쓴 날'))}</span></div>
      </div>
      <p class="ms-msg">${esc(message(due.days))}</p>
      <div class="ms-btns"></div>
    </div>`;
  document.body.append(root);
  document.documentElement.classList.add('pv-open', 'ms-open');
  import('./ads.js').then((A) => A.onPhotoView?.(true)).catch(() => {});
  const R = root;
  const btns = R.querySelector('.ms-btns');
  const mem = M.since(undefined, undefined, t('하루칸과 함께한 {label}', { label }));
  let items = [];
  if (mem && mem.cands.length >= 3) {
    const go = document.createElement('button');
    go.type = 'button'; go.className = 'ms-go'; go.textContent = t('그동안의 추억 보기');
    go.addEventListener('click', async () => {
      analytics.design('milestone:memories:' + due.days);
      const list = items.length >= 3 ? await M.pick(mem) : await M.pick(mem);
      close({ keepMusic: true });
      const P = await import('./memoryplayer.js');
      P.open(mem, list, { track: TRACK });
    });
    btns.append(go);
  }
  const done = document.createElement('button');
  done.type = 'button'; done.className = 'ms-done'; done.textContent = t('닫기');
  btns.append(done);

  /* 사진 몇 장 (그동안 가장 보기 좋은 것) — 폴라로이드처럼 하나씩 */
  if (mem && mem.cands.length) {
    M.pick(mem, 5).then((list) => {
      items = list;
      if (!root) return;
      const fan = R.querySelector('.ms-fan');
      const n = list.length, mid = (n - 1) / 2;
      list.forEach((it, j) => {
        const c = document.createElement('div');
        c.className = 'mp-pol ms-pol';
        c.style.setProperty('--r', ((j - mid) * 8) + 'deg');
        c.style.setProperty('--x', ((j - mid) * 40) + 'px');
        c.style.setProperty('--y', (Math.abs(j - mid) * 8) + 'px');
        c.style.animationDelay = (reduce ? 0 : 1500 + j * 160) + 'ms';
        const im = document.createElement('img'); im.alt = '';
        store.fillThumb(im, it.pid, () => c.remove(), 240);
        c.append(im); fan.append(c);
      });
      if (!n) fan.remove();
    }).catch(() => {});
  } else R.querySelector('.ms-fan').remove();

  /* 금빛 빛가루 */
  const cv = R.querySelector('.ms-dust');
  let raf = 0;
  if (!reduce) {
    const ctx = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; };
    size();
    const P = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.00006 + Math.random() * 0.00016, w: Math.random() * 6.28, a: 0.25 + Math.random() * 0.6 }));
    let last = performance.now();
    const draw = (now) => {
      if (!root) return;
      const dt = Math.min(60, now - last); last = now;
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const p of P) {
        p.y -= p.v * dt; p.w += dt * 0.0012;
        if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        const tw = 0.55 + 0.45 * Math.sin(p.w);
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 214, 140, ${p.a * tw})`;
        ctx.shadowColor = 'rgba(255, 200, 110, .9)'; ctx.shadowBlur = 6 * dpr;
        ctx.arc((p.x + Math.sin(p.w * 0.5) * 0.01) * cv.width, p.y * cv.height, p.r * dpr, 0, 6.29);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
  }

  function close({ keepMusic = false } = {}) {
    if (!root) return;
    const r = root; root = null; closeFn = null;
    cancelAnimationFrame(raf);
    r.classList.add('ms-out');
    document.documentElement.classList.remove('pv-open', 'ms-open');
    import('./ads.js').then((A) => A.onPhotoView?.(false)).catch(() => {});
    if (!keepMusic && BGM.state().id === TRACK) BGM.stop();
    setTimeout(() => r.remove(), 420);
  }
  closeFn = () => { analytics.design('milestone:close:' + due.days); close(); };
  R.querySelector('.ms-x').addEventListener('click', closeFn);
  done.addEventListener('click', closeFn);
  if (store.getSettings().recallMusic !== false) BGM.play(TRACK);
  requestAnimationFrame(() => R.classList.add('ms-in'));
}

/* 시험·미리보기용: window.__hkMilestoneTest(30) */
try { window.__hkMilestoneTest = (days = 30) => { const m = M.MILESTONES.find((x) => x[0] === days) || M.MILESTONES[0]; const real = store.statsEntries().filter((e) => !e.demo); show({ days: m[0], label: m[1], first: M.firstDate(real) || store.statsEntries().slice(-1)[0]?.date, entries: real.length, photos: real.reduce((a, e) => a + (e.photos || []).length, 0), writtenDays: new Set(real.map((e) => e.date)).size }); }; } catch { /* */ }
