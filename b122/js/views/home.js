/* ===========================================================
   views/home.js — 홈
   구성: 인사 → 오늘 쓰기 → 되새김(과거의 글) → 주간 목표 → 최근 글
   =========================================================== */

import * as store from '../store.js';
import * as NB from '../newbadge.js';
import * as wx from '../weather.js';
import { go } from '../app.js';
import * as notices from '../notices.js';
import * as clockMod from '../deskclock.js';
import * as homeOrder from '../homeorder.js';
import {
  $, $$, el, icon, esc, toast, haptic, openSheet, infoButton,
  todayKey, fmtDate, relDay, moodColor, moodWord, parseKey, WD, summaryText, daysBetween,
} from '../ui.js';
import { buildRecalls, monthAgo } from '../recall.js';
import * as BGM from '../bgm.js';
import * as MEM from '../memories.js';
import * as TODAYART from '../todayart.js';
import { t, monthTitle, locale, fmtClock } from '../i18n.js';
import * as stickers from '../stickers.js';
import * as analytics from '../analytics.js';
import { weekProgress, goalStreakWeeks, recentMoodAvg } from '../insights.js';
import { pickPrompts } from '../prompts.js';
import { todayMotto } from '../motto.js';
import { current as curLang } from '../i18n.js';

/* 새 버전 묻는 창 (2026-11-10 사용자: "업그레이드 여부를 묻게 해서, 그 창에 '업그레이드하면 이제부터 걸음수가 기록이 돼요',
   업그레이드할지 취소할지 묻는")
   · Play 중요도 1~3 새 버전이 있을 때, 같은 버전(versionCode)에 한 번만. 취소해도 홈 위 작은 띠는 남는다
   · 걸음 수가 든 앱(58~)으로 올라갈 때만 걸음 문구, 그 밖엔 일반 문구
   · 잠금 화면·다른 창(공지 등)·습관 알람이 떠 있으면 비켜 줄 때까지(최대 30초) 기다린다 */
const STEPS_FROM_VC = 58;
/* 1.9.0(63) 습관 알람 업데이트 안내 (2026-11-20 사용자: '업데이트 공지로 알람 기능 업데이트를 알려주고 업데이트 여부를 묻는 팝업으로').
   63 미만 앱에서 63 이상 새 버전이 보일 때 한 번 — 공지처럼 바뀐 점을 보여 주고 [나중에] [업데이트] */
const ALARM_FROM_VC = 63;
const ALARM_ITEMS = [
  '습관 알람이 울리면 앱을 열지 않고 잠금 화면에서 바로 끌 수 있어요.',
  '[다 했어요]를 누르면 오늘 습관이 체크돼요.',
  '알림을 밀어서 지워도 알람이 멈춰요.',
];
function alarmUpdateSheet() {
  return import('../ui.js').then(({ openSheet, el: mk, esc: e2 }) => new Promise((resolve) => {
    const box = mk('div');
    /* 2026-11-21 사용자: '공지사항에 키보드 오류 수정 및 알람기능을 보완하였습니다. 업데이트 해주세요 라고 글을 넣어서' — 사용자 문장 그대로 */
    box.innerHTML = `<p style="margin:2px 0 6px;line-height:1.6;font-size:16px">${e2(t('키보드 오류 수정 및 알람기능을 보완하였습니다. 업데이트 해주세요.'))}</p>`;
    const row = mk('div', { class: 'btn-row', style: 'margin-top:8px' });
    const later = mk('button', { class: 'btn', type: 'button' }, e2(t('나중에')));
    const okB = mk('button', { class: 'btn btn-primary', type: 'button' }, e2(t('업데이트')));
    let done = false;
    const fin = (v) => { if (done) return; done = true; obs.disconnect(); close(); resolve(v); };
    later.addEventListener('click', () => fin(false));
    okB.addEventListener('click', () => fin(true));
    row.append(later, okB);
    box.append(row);
    const close = openSheet({ title: t('업데이트 안내'), content: box });
    const obs = new MutationObserver(() => { if (!document.body.contains(box) && !done) { done = true; obs.disconnect(); resolve(false); } });
    obs.observe(document.getElementById('sheetRoot'), { childList: true, subtree: true });
  }));
}
let askBusy = false;
async function askUpdateOnce(N, u) {
  const key = 'hk.updAsk:' + u.vc;
  try { if (localStorage.getItem(key) || askBusy) return; } catch { return; }
  askBusy = true;
  try {
    const t0 = Date.now();
    const busy = () => !!document.querySelector('#sheetRoot .sheet') || document.getElementById('lockscreen')?.hidden === false
      || document.documentElement.classList.contains('alarm-open') || !location.hash.match(/^(#\/home)?$/) && location.hash !== '';
    while (busy() && Date.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 1000));
    if (busy()) return;
    let cur = 0; try { cur = +(await window.Capacitor?.Plugins?.App?.getInfo?.())?.build || 0; } catch { /* */ }
    const steps = u.vc >= STEPS_FROM_VC && cur > 0 && cur < STEPS_FROM_VC;
    const alarm = u.vc >= ALARM_FROM_VC && cur > 0 && cur < ALARM_FROM_VC;
    try { localStorage.setItem(key, String(Date.now())); } catch { /* */ }
    analytics.design('update:ask:shown' + (alarm ? ':alarm' : steps ? ':steps' : ''));
    const { confirmSheet, toast } = await import('../ui.js');
    const go = alarm ? await alarmUpdateSheet() : await confirmSheet({
      title: t('새 버전이 나왔어요'),
      text: steps ? t('업데이트하면 이제부터 걸음 수가 기록돼요.') : t('업데이트하면 새 기능과 고친 점을 바로 쓸 수 있어요.'),
      ok: t('업데이트'),
    });
    analytics.design('update:ask:' + (go ? 'ok' : 'cancel') + (alarm ? ':alarm' : ''));
    if (!go) return;
    const r = await N.runUpdate();
    if (r === 'fail' && !(await N.openStore())) toast(t('업데이트를 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.'));
  } finally { askBusy = false; }
}

/* 도움말(⋮) 메뉴 — 시안 승인·다국어 번역 뒤 true 로 (2026-11-08, 1.8.5 출시에서는 숨김) */
const HELP_MENU = true;   // 2026-11-22 사용자 '더보기로 개발폰에 넣어줘'

/* 오늘 쓰기 카드의 장식 선화 — 펼친 종이와 잎사귀. 아이콘(24 그리드)과 별개 규격이다. */
const CTA_ART = `<svg viewBox="0 0 120 140" aria-hidden="true">
  <rect x="13" y="14" width="72" height="98" rx="11"/>
  <path d="M29 42h40M29 58h40M29 74h24"/>
  <path d="M99 58c-15 4-23 15-25 30 17-2 26-12 25-30Z"/>
  <path d="M70 96c9-11 17-19 26-24"/>
</svg>`;

function greetWord() {
  const h = new Date().getHours();
  if (h < 5) return t('늦은 밤이네요');
  if (h < 11) return t('좋은 아침이에요');
  if (h < 14) return t('점심 무렵이에요');
  if (h < 18) return t('오후예요');
  if (h < 22) return t('저녁이에요');
  return t('하루가 저물어요');
}

/* 홈 상자 순서 바꾸기 (2026-11-14 사용자: '박스들을 길게 눌러서 위아래 순서를 바꾸게') — 상자마다 이름표를 달고, 다 그린 뒤 저장한 순서로 다시 놓는다 */
const blk = (key, node) => { node.dataset.blk = key; return node; };

export async function render(root) {
  const today = todayKey();
  const entries = store.live();
  const s = store.getSettings();
  const todays = store.byDate(today);

  /* ── 인사 ─────────────────────────────────── */
  const greet = el('div', { class: 'greet' });
  greet.innerHTML =
    `<div class="greet-date">${esc(fmtDate(today, { weekday: true }))}</div>
     <div class="greet-title">${esc(greetWord())}</div>`;
  root.append(greet);
  /* 하루칸이 (하루칸 캐릭터, 패치 75) — 홈 위에 떠서 걸어 다닌다. 설정에서 끌 수 있다 */
  import('../kanslot.js').then((m) => m.mount(greet)).catch(() => {});
  /* 새 버전 안내 띠 (2026-11-08 사용자) — Play 중요도 1~3 새 버전이 있을 때만. 닫으면 같은 버전은 3일 동안 안 띄운다 */
  {
    const uslot = el('div', { class: 'upd-slot' });
    root.append(uslot);
    import('../native.js').then(async (N) => {
      const u = await N.optionalUpdate();
      if (!u || !uslot.isConnected) return;
      askUpdateOnce(N, u);   // 새 버전마다 한 번 '업데이트할까요?' 창 (2026-11-10)
      let hide = null; try { hide = JSON.parse(localStorage.getItem('hk.updBarHide') || 'null'); } catch { /* */ }
      if (hide && hide.vc === u.vc && Date.now() < hide.until) return;
      const bar = el('div', { class: 'card upd-bar', style: 'display:flex;align-items:center;gap:10px;padding:12px 12px 12px 16px;margin:0 0 12px' });
      bar.innerHTML = `<span style="flex:1;font-weight:600;line-height:1.35">${esc(t('새 버전이 나왔어요'))}</span>`;
      const go1 = el('button', { class: 'btn btn-primary', type: 'button', style: 'flex:none;width:auto;padding:8px 16px;min-height:0' }, esc(t('업데이트')));
      const x = el('button', { type: 'button', 'aria-label': t('닫기'), style: 'flex:none;background:none;border:0;padding:6px 8px;font-size:20px;line-height:1;color:var(--muted,#999)' }, '×');
      go1.addEventListener('click', async () => {
        analytics.design('update:bar:tap');
        const r = await N.runUpdate();
        if (r === 'fail' && !(await N.openStore())) { const U = await import('../ui.js'); U.toast(t('업데이트를 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.')); }
      });
      x.addEventListener('click', () => {
        analytics.design('update:bar:close');
        try { localStorage.setItem('hk.updBarHide', JSON.stringify({ vc: u.vc, until: Date.now() + 3 * 86400000 })); } catch { /* */ }
        bar.remove();
      });
      bar.append(go1, x);
      uslot.append(bar);
      try { if (!sessionStorage.getItem('hk.updBarShown')) { sessionStorage.setItem('hk.updBarShown', '1'); analytics.design('update:bar:shown:p' + u.priority); } } catch { /* */ }
    }).catch(() => {});
  }
  /* 오늘 걸음 (1.8.5) — 켠 사람만, 자리만 잡고 기다리지 않는다 */
  {
    const sslot = el('div', { class: 'steps-slot' });
    /* 걸음 칩과 클로버 칩을 한 줄에 (2026-11-26 사용자 '클로버가 홈 화면에 안 보인다', 개발용) */
    const chips = el('div', { class: 'greet-chips' });
    chips.append(sslot); greet.append(chips);
    Promise.all([import('../plus.js'), import('../clover.js')]).then(([P, C]) => {
      if (!P.cloverEligible() || !chips.isConnected) return;
      const b = el('button', { class: 'steps-pill clv-pill', type: 'button' });
      const paint = () => {
        if (!b.isConnected && b.dataset.on) { window.removeEventListener('hk:clover', onEv); return; }   // 홈을 떠났으면 그만
        const open = C.openList()[0];
        b.innerHTML = `<span class="clv-pill-i">🍀</span><span>${esc(t('가진 클로버 {n}개', { n: C.count() }))}</span>`
          + (open ? `<span class="clv-pill-t">${esc(t('{h}시간 남음', { h: C.hoursLeft(open.until) }))}</span>` : '');
      };
      const onEv = () => setTimeout(paint, 0);
      paint(); b.dataset.on = '1';
      window.addEventListener('hk:clover', onEv);   // 선물·광고·사용 뒤 숫자를 바로 고친다
      b.addEventListener('click', () => P.cloverSheet('home'));
      chips.append(b);
    }).catch(() => {});
    import('../steps.js').then(async (S) => {
      if (!S.isOn()) return;
      const n = await S.today();
      if (!n || !sslot.isConnected) return;   // 아직 0걸음(센서를 막 켰을 때 등)이면 안 보인다
      sslot.innerHTML = `<span class="steps-pill">${S.FOOT}<span>${esc(t('오늘 {n}걸음', { n: n.toLocaleString(locale()) }))}</span></span>`;
      S.sync().catch(() => {});
    }).catch(() => {});
  }

  /* ── 이번 주 정리 (2026-11-07): 설치 7일째, 일요일 저녁 — 자리만 잡고 기다리지 않는다 */
  {
    const wslot = el('div', { class: 'weekly-slot' });
    root.append(wslot);
    import('../streak.js').then(async (m) => { const c = await m.weeklyCard(); if (c && wslot.isConnected) wslot.append(c); }).catch(() => {});
  }

  /* ── 알림을 허용해 주세요 (1.7.9) — 매일 알림이 실제로 꺼져 있을 때만. 그리는 동안 기다리지 않게 자리만 잡아 둔다 */
  {
    const slot = el('div', { class: 'notif-slot' });
    root.append(slot);
    import('../notifcard.js').then(async (m) => { const c = await m.card(); if (c && slot.isConnected) slot.append(c); }).catch(() => {});
  }

  /* ── 저장하지 않은 일기 (1.4.6) ──
     자동 저장은 하지 않는다(사용자 결정). 대신 홈 버튼·앱 전환으로 나가 임시 원고로만 남은 글이
     있으면 맨 위에 알려 이어 쓰게 한다. 원고는 하나뿐이다 (store.saveDraft) */
  try {
    const dr = await store.loadDraft();
    const de = dr?.entry;
    const has = de && ((de.body || '').trim() || (de.title || '').trim() || de.photos?.length || de.mood || de.chips?.length || de.stickers?.length
      || (de.guided?.answers || []).some((a) => (a || '').trim()));
    if (has) {
      const card = el('button', { class: 'draft-card', type: 'button' });
      const sum = (de.title || de.body || (de.guided?.answers || []).join(' ') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      card.innerHTML =
        `<div class="draft-top">${icon('edit')}<span>${esc(t('저장하지 않은 일기가 있어요'))}</span></div>
         <div class="draft-sub">${esc(fmtDate(de.date, { weekday: true }))}${sum ? ' · ' + esc(sum) : ''}</div>
         <div class="draft-go">${esc(t('이어 쓰기'))}${icon('chev')}</div>`;
      card.addEventListener('click', () => {
        analytics.design('write:draft_card');
        go(dr.key.startsWith('id:') ? `/write?id=${dr.key.slice(3)}&resume=1`
          : dr.key.startsWith('capsule:') ? `/write?capsule=1&d=${dr.key.slice(8)}&resume=1`   // 2026-11-21 점검: 'ule:날짜'로 열려 원고가 사라지던 것
            : `/write?d=${dr.key.slice(4)}&resume=1`);
      });
      root.append(card);
    }
  } catch (e) { console.error('임시 원고 카드', e); }

  /* ── 오늘 쓰기 / 오늘 쓴 글 ───────────────── */
  if (todays.length === 0) {
    const daysSinceLast = entries.length
      ? Math.max(0, Math.round((parseKey(today) - parseKey(entries[0].date)) / 86400000))
      : null;
    /* 2026-11-20 사용자: 카드 문구 100개(하루칸 문구 75 + 명언 25)를 켤 때마다 무작위로, 명언은 출처까지.
       일주일 넘게 쉬었다 돌아온 사람에게는 예전처럼 '돌아온 날' 질문 */
    const motto = daysSinceLast != null && daysSinceLast >= 7 ? null : todayMotto(curLang());
    const prompt = motto ? motto.text : pickPrompts({
      dateKey: today,
      daysSinceLast,
      recentMoodAvg: recentMoodAvg(entries),
      nth: entries.length + 1,
    })[0];

    const cta = el('button', { class: 'today-cta', type: 'button' });
    cta.innerHTML =
      `<div class="today-cta-art" aria-hidden="true">${CTA_ART}</div>
       <div class="today-cta-label">${t('오늘의 한 칸')}${NB.pill('todayart')}</div>
       <div class="today-cta-title${String(prompt).length > 40 ? ' long' : ''}">${esc(prompt)}</div>${motto?.by ? `<div class="today-cta-by">— ${esc(motto.by)}</div>` : ''}
       <div class="today-cta-bottom">
         <div class="today-cta-foot">${icon('edit')}<span>${t('한 줄이면 충분해요')}</span></div>
         <span class="today-cta-go">${icon('chev')}</span>
       </div>`;
    cta.addEventListener('click', () => go(`/write?d=${today}`));
    /* 그림 20장을 돌려 보여 준다 (2026-12-06 사용자 구성 A '그림 가득') */
    try { TODAYART.mount(cta); } catch (e) { console.error('오늘 그림', e); }
    root.append(blk('today', cta));
  } else {
    for (const e of todays) {
      const done = el('button', { class: 'today-done', type: 'button' });
      done.innerHTML =
        `<div class="today-done-top">${icon('check')}<span>${todays.length > 1 ? t('오늘 {n}번째 한 칸을 채웠어요', { n: todays.indexOf(e) + 1 }) : t('오늘 한 칸을 채웠어요')}</span></div>
         <div class="today-done-row">
           <div class="today-done-excerpt">${esc(summaryText(e, 0, { lines: true }))}</div>
         </div>`;
      if (e.photos?.length) {
        const img = el('img', { class: 'today-done-thumb', alt: '', loading: 'lazy' });
        done.querySelector('.today-done-row').prepend(img);
        store.fillImage(img, e.photos[0], () => img.remove());
      }
      /* 카드 모서리에 스티커를 얹던 것은 뺐다 (2026-11-05 사용자: 목록에서 스티커가 글자를 가린다는 불편 신고) */

      done.addEventListener('click', () => go(`/entry/${e.id}`));
      root.append(blk('today', done));
    }
    const more = el('button', { class: 'btn btn-ghost btn-block', type: 'button', style: 'margin-top:8px' },
      icon('plus') + `<span>${t('오늘 한 편 더 쓰기')}</span>`);
    more.addEventListener('click', () => go(`/write?d=${today}`));
    root.append(blk('today', more));
  }

  /* ── 오늘 할 일 · 오늘의 습관 (2026-12-06 사용자 B안 '습관과 한 상자, 카드 형식으로 손가락으로 넘겨서') ──
     카드 두 장(할 일 | 습관)을 옆으로 넘긴다. 위 탭을 눌러도 넘어간다. 다음 카드가 살짝 보여 넘길 수 있다는 걸 알린다.
     · 할 일: 오늘 날짜 일정만, 시간 순(종일은 뒤). 시간이 지났는데 안 끝낸 것은 'n시간 지남'으로 붉게. 바로 끝냄 체크. 4개까지
     · 습관: 예전 '오늘의 습관' 칸 그대로(체험이 끝나 못 쓰면 감춤). 4개까지
     · 둘 다 없으면 상자 없음. 하나만 있으면 카드 한 장(넘김 없음). 홈 순서 바꾸기의 '습관' 자리를 그대로 쓴다 */
  try {
    const PLN = await import('../plans.js');
    await PLN.loadAll();
    const HB = await import('../habits.js');
    await HB.load();
    const PL = await import('../plus.js');
    const habitsOk = HB.split().due.length > 0 && PL.canUseHabits(HB.active());
    const todayPlans = () => PLN.all().filter((p) => p.date === today)
      .sort((a, b) => (a.time ? 0 : 1) - (b.time ? 0 : 1) || String(a.time || '').localeCompare(String(b.time || '')) || (a.createdAt || 0) - (b.createdAt || 0));
    if (todayPlans().length || habitsOk) {
      const HV = habitsOk ? await import('./habits.js') : null;
      const sec = el('div', { class: 'tdh' });
      const tabs = el('div', { class: 'tdh-tabs', role: 'tablist' });
      const strip = el('div', { class: 'tdh-strip' });
      sec.append(tabs, strip);
      const cards = [];
      /* 카드의 스크롤 위치 (오른쪽에서 왼쪽 언어는 음수) */
      const offOf = (cd) => { const d = Math.abs(cd.offsetLeft - strip.firstElementChild.offsetLeft); return getComputedStyle(strip).direction === 'rtl' ? -d : d; };
      const addCard = (key, label) => {
        const tb = el('button', { class: 'tdh-tab', type: 'button', role: 'tab', 'data-k': key }, `<span>${esc(label)}</span><i></i>`);
        const cd = el('div', { class: 'tdh-card', 'data-k': key, role: 'tabpanel' });
        tabs.append(tb); strip.append(cd); cards.push({ key, tb, cd });
        tb.addEventListener('click', () => { strip.scrollTo({ left: offOf(cd), behavior: 'smooth' }); try { localStorage.setItem('hk.tdhTab', key); } catch { /* */ } });
        return { tb, cd };
      };
      /* 할 일 카드 */
      let todo = null;
      if (todayPlans().length) {
        todo = addCard('todo', t('할 일'));
        const paintTodo = () => {
          const list = todayPlans();
          const left = list.filter((p) => !p.done).length;
          todo.tb.querySelector('i').textContent = left ? String(left) : '✓';
          todo.cd.innerHTML = '';
          const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
          if (!left) todo.cd.append(el('div', { class: 'tdh-empty' }, esc(t('오늘 할 일을 모두 끝냈어요'))));
          for (const p of list.slice(0, 4)) {
            const [hh, mm] = String(p.time || '').split(':').map(Number);
            const at = p.time ? hh * 60 + mm : null;
            const late = !p.done && at != null && at < nowMin;
            const r = el('div', { class: 'tdh-row' + (p.done ? ' done' : '') + (late ? ' late' : '') });
            const ck = el('button', { class: 'tdh-ck' + (p.done ? ' on' : ''), type: 'button', 'aria-label': p.done ? t('안 끝냄으로 되돌리기') : t('끝냄으로 표시') }, p.done ? icon('check') : '');
            ck.addEventListener('click', async (ev) => { ev.stopPropagation(); haptic(); const was = p.done; await PLN.toggleDone(p.id); await PLN.loadAll();   /* 저장하면 일정 캐시가 비워진다 — 다시 읽고 그린다 */
              analytics.design('home:todo:' + (was ? 'undo' : 'done')); paintTodo(); });
            const diff = late ? nowMin - at : 0;
            const lateTx = late ? (diff >= 60 ? t('{n}시간 지남', { n: Math.floor(diff / 60) }) : t('{n}분 지남', { n: diff })) : '';
            const main = el('button', { class: 'tdh-main', type: 'button' },
              `<span class="tdh-tm">${esc(p.time ? fmtClock(p.time) : t('종일'))}</span><span class="tdh-t">${esc(p.title || t('(제목 없음)'))}</span>${late ? `<span class="tdh-late">${esc(lateTx)}</span>` : ''}`);
            main.addEventListener('click', () => go('/plans'));
            r.append(ck, main);
            todo.cd.append(r);
          }
          if (list.length > 4) {
            const m = el('button', { class: 'tdh-more', type: 'button' }, esc(t('할 일 모두 보기 ({n})', { n: list.length })));
            m.addEventListener('click', () => go('/plans'));
            todo.cd.append(m);
          }
        };
        paintTodo();
      }
      /* 습관 카드 */
      if (habitsOk) {
        const hb = addCard('habit', t('습관'));
        const day = HB.today();
        const paintHb = () => {
          const { due } = HB.split(day);
          hb.cd.innerHTML = '';
          const list = el('div', { class: 'hb-list' });
          for (const h of due.slice(0, 4)) list.append(HV.habitRow(h, day, { onChange: paintHb }));
          hb.cd.append(list);
          const doneN = list.querySelectorAll('.hb-row.done').length;
          hb.tb.querySelector('i').textContent = `${doneN}/${due.length}`;
          if (due.length > 4) { const m = el('button', { class: 'tdh-more', type: 'button' }, esc(t('습관 모두 보기 ({n})', { n: due.length }))); m.addEventListener('click', () => go('/habits')); hb.cd.append(m); }
        };
        paintHb();
      }
      tabs.insertAdjacentHTML('beforeend', NB.pill('hometodo'));   /* 패치 110 새 기능 NEW (3일) */
      if (cards.length < 2) sec.classList.add('single');
      /* 지금 보이는 카드 → 탭 밑줄 */
      const cur = () => { const x = Math.abs(strip.scrollLeft); let best = 0, bd = 1e9; cards.forEach((c, i) => { const d = Math.abs(Math.abs(offOf(c.cd)) - x); if (d < bd) { bd = d; best = i; } }); return best; };
      const paintTabs = () => { const i = cur(); cards.forEach((c, k) => { c.tb.classList.toggle('on', k === i); c.tb.setAttribute('aria-selected', String(k === i)); }); };
      strip.addEventListener('scroll', paintTabs, { passive: true });
      strip.addEventListener('scrollend', () => { const k = cards[cur()]?.key; try { if (k) localStorage.setItem('hk.tdhTab', k); } catch { /* */ } });
      /* 처음 카드: 남은 할 일이 있으면 할 일, 다 끝냈으면 습관. 마지막으로 본 카드를 기억했으면 그것 */
      let start = 0;
      try { const k = localStorage.getItem('hk.tdhTab'); const i = cards.findIndex((c) => c.key === k); if (i >= 0) start = i; } catch { /* */ }
      if (todo && !todayPlans().some((p) => !p.done) && cards[1]) start = 1;
      requestAnimationFrame(() => { if (start) strip.scrollLeft = offOf(cards[start].cd); paintTabs(); });
      root.append(blk('habits', sec));
    }
  } catch (e) { console.error('홈 할 일·습관', e); }

  /* ── 열린 글 ───────────────────────────────
     묻어둔 글이 열리는 날은 그 사람이 몇 년 전에 정한 날이다. 잊고 있다가
     마주치는 게 전부인 기능이라, 열린 날 화면 맨 위에서 먼저 말을 건다.
     한 번 펼치면(openedAt) 사라진다. */
  for (const e of store.justOpened()) {
    const card = el('button', { class: 'card open-card', type: 'button' });
    const 묻은날 = fmtDate(e.date, { year: true });
    card.innerHTML =
      `<div class="open-top">${icon('unlock')}<span>${t('묻어둔 글이 열렸어요')}</span></div>
       <div class="open-when">${esc(t('{d}의 내가 오늘의 나에게', { d: 묻은날 }))}</div>
       <div class="open-go">${esc(t('펼쳐보기'))}${icon('chev')}</div>`;
    card.addEventListener('click', () => go(`/entry/${e.id}`));
    root.append(blk('opened', card));
  }

  /* ── 묻어둔 글 ─────────────────────────────
     내용은 한 글자도 보여주지 않는다. 언제 열리는지만 알린다. */
  const sealed = store.sealedList();
  if (sealed.length) {
    const next = sealed[0];
    const row = el('button', { class: 'card sealed-card', type: 'button' });
    row.innerHTML =
      `<div class="sealed-l">${icon('lock')}
         <div>
           <div class="sealed-t">${esc(t('미래의 나에게'))}</div>
           <div class="sealed-s">${esc(t('묻어둔 글 {n}개', { n: sealed.length }))}</div>
         </div>
       </div>
       <div class="sealed-r">
         <div class="sealed-d">${esc(t('{n}일 남음', { n: daysBetween(today, next.sealedUntil).toLocaleString() }))}</div>
         <div class="sealed-s">${esc(fmtDate(next.sealedUntil, { year: true }))}</div>
       </div>`;
    row.addEventListener('click', () => openSheet({
      title: t('미래의 나에게'),
      text: t('정한 날까지는 쓴 사람도 못 봅니다. 그날이 되면 홈에서 알려드려요.'),
      items: [{ label: t('새로 묻어두기'), sub: t('1년 뒤 오늘 열려요. 그날까지는 나도 못 봐요.'), icon: 'edit', onClick: () => go('/write?capsule=1') },
        ...sealed.map((s) => ({
        label: fmtDate(s.sealedUntil, { year: true }),
        sub: t('{n}일 남음 · {d}에 씀', {
          n: daysBetween(today, s.sealedUntil).toLocaleString(),
          d: fmtDate(s.date, { year: true }),
        }),
        icon: 'lock',
      }))],
    }));
    root.append(blk('sealed', row));
  }

  /* ── 편지 쓰기 (2026-11-03 사용자: 일기 앱에 편지 버튼이 따로 여기저기 있으면 헷갈린다)
     '미래의 나에게'와 '친구에게'를 카드 하나로 묶고, 누르면 둘 중 고른다. ＋ 는 일기만 ── */
  {
    const lc = el('button', { class: 'card letter-card', type: 'button' });
    lc.innerHTML =
      `<div class="letter-card-ico">${icon('mail')}</div>
       <div class="letter-card-txt"><div class="letter-card-t">${esc(t('편지 쓰기'))}${NB.pill('letter')}</div>
         <div class="letter-card-s">${esc(t('미래의 나에게 · 친구에게'))}</div></div>
       <div class="letter-card-r">${icon('chev')}</div>`;
    lc.addEventListener('click', async () => {
      analytics.design('letter:home_card');
      const { openSheet } = await import('../ui.js');
      openSheet({
        center: true,
        title: t('편지 쓰기'),
        items: [
          { label: t('친구에게'), sub: t('예쁜 카드로 만들어 카톡·메시지로 보내요'), icon: 'mail', onClick: () => { analytics.design('letter:pick_friend'); go('/letter?new=1'); } },
          { label: t('미래의 나에게'), sub: t('1년 뒤 오늘 열려요. 그날까지는 나도 못 봐요.'), icon: 'lock', onClick: () => { analytics.design('capsule:invite_tap'); go('/write?capsule=1'); } },
          { label: t('보낸 편지함'), icon: 'chev', onClick: () => go('/letters') },
        ],
      });
    });
    root.append(blk('letter', lc));
  }
  /* ── 되새김 ───────────────────────────────── */
  /* 한 달 전 큰 카드(2026-12-05)에 나온 글은 아래 작은 카드에서 뺀다 (같은 글 두 번 X) */
  /* 추억 (2026-12-06 사용자 '구글 추억처럼'): 사진이 3장 넘는 기간이 있으면 사진 더미 카드. 없으면 어제 만든 '한 달 전' 큰 카드 */
  const mems = MEM.list(store.statsEntries(), today);
  const ma = mems.length ? null : monthAgo(entries, today);
  const maIds = new Set((ma?.entries || []).map((e) => e.id));
  const recalls = buildRecalls(entries, today).filter((r) => !maIds.has(r.entry.id));
  if (recalls.length || ma || mems.length) {
    const sec = el('div', { class: 'section' });
    const rhead = el('div', { class: 'section-head' },
      `<div class="section-title" style="color:var(--hue-red-2)">${icon('rewind')}<span>${t('되새김')}</span></div>
       <div class="section-more" style="color:var(--hue-red-2)">${t('{n}장', { n: recalls.length + (ma ? 1 : 0) + mems.length })}</div>`);
    rhead.querySelector('.section-title').append(infoButton(t('되새김'),
      t('예전에 쓴 글 중에서 오늘 다시 읽어볼 만한 것을 꺼내 놓는 자리예요. 한 달 전·반년 전·1년 전처럼 날짜가 맞아떨어지는 글과, 직접 보관해 둔 글을 골라 옵니다. 새로 쓰지 않아도 쌓인 글이 말을 걸게 하려는 자리예요.')));
    sec.append(rhead);
    if (mems.length) sec.append(memStrip(mems));
    if (ma) sec.append(monthCard(ma));
    /* 새 모양 (2026-11-26 사용자 '되새김을 더 눈에 띄게'): 따뜻한 빛깔 카드 · '1년 전 오늘' 같은 이름표 · 사진 · 따옴표 글 · [다시 읽기].
       두 장 이상이면 옆으로 넘겨 보는 줄(다음 카드가 살짝 보인다) + 점 */
    const strip = el('div', { class: 'recall-strip' + (recalls.length > 1 ? ' multi' : '') });
    for (const r of recalls) {
      /* 카드 안에 보관 버튼이 들어가므로 카드 자체는 버튼이 될 수 없다
         (버튼 안의 버튼은 안 된다). 대신 투명한 덮개 버튼을 깔아 카드 전체를 누를 수 있게 한다. */
      const c = el('div', { class: 'card recall' });
      c.innerHTML =
        `<div class="recall-kicker">${icon(r.kind === 'bookmark' ? 'bookmark' : 'rewind')}<span>${esc(r.label)}</span></div>
         <div class="recall-main"><div class="recall-text">
           <div class="recall-date">${esc(fmtDate(r.entry.date, { year: true }))} · ${esc(relDay(r.entry.date))}</div>
           <div class="recall-body">${esc(r.excerpt)}</div>
         </div></div>
         <div class="recall-foot"><span>${esc(r.reason)}</span><span class="recall-go">${esc(t('다시 읽기'))}${icon('chev')}</span></div>`;
      if (r.entry.photos?.length) {
        const img = el('img', { class: 'recall-photo', alt: '', loading: 'lazy' });
        c.querySelector('.recall-main').prepend(img);
        store.fillImage(img, r.entry.photos[0], () => img.remove());
      }
      const open = el('button', { class: 'recall-open', type: 'button' },
        `<span class="sr-only">${esc(r.label)}</span>`);
      open.addEventListener('click', () => go(`/entry/${r.entry.id}`));
      c.append(open, bookmarkButton(r.entry));
      strip.append(c);
    }
    if (recalls.length) sec.append(strip);
    if (recalls.length > 1) {
      const dots = el('div', { class: 'recall-dots', 'aria-hidden': 'true' }, recalls.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join(''));
      strip.addEventListener('scroll', () => {
        const w = strip.firstElementChild?.getBoundingClientRect().width || 1;
        const i = Math.round(Math.abs(strip.scrollLeft) / (w + 10));
        dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i));
      }, { passive: true });
      sec.append(dots);
    }
    root.append(blk('recall', sec));
  }

  /* 일기 쓴 지 한 달·100일·1년… 기념 화면 (2026-12-06). 공지·안내 창이 먼저 뜨면 그날은 건너뛴다(다음에 홈을 열 때) */
  if (!window.__hkMsTried) {
    window.__hkMsTried = true;
    setTimeout(() => { if (/^(#\/home)?$/.test(location.hash)) import('../milestone.js').then((m) => { if (!m.maybeShow()) window.__hkMsTried = false; }).catch(() => {}); }, 2400);
  }

  /* ── 보관함 ───────────────────────────────── */
  /* 직접 표시해 둔 글. 표시했는데 다시 찾아갈 길이 없으면 표시가 의미를 잃는다. */
  const marks = store.bookmarked();
  if (marks.length) {
    const sec = el('div', { class: 'section' });
    const head = el('div', { class: 'section-head' },
      `<div class="section-title" style="color:var(--hue-amber-2)">${icon('bookmark')}<span>${t('보관함')}</span></div>`);
    if (marks.length > 3) {
      const all = el('button', { class: 'section-more', type: 'button', style: 'color:var(--hue-amber-2)' },
        t('{n}편 전체 보기', { n: marks.length }));
      all.addEventListener('click', () => go('/search?b=1'));
      head.append(all);
    }
    sec.append(head);
    const list = el('div', { class: 'elist' });
    for (const e of marks.slice(0, 3)) list.append(entryItem(e));
    sec.append(list);
    root.append(blk('saved', sec));
  }

  /* ── 주간 목표 ────────────────────────────── */
  /* 예시 데이터가 목표를 대신 채워주면 안 되니 통계용 목록으로 센다 */
  const stats = store.statsEntries();
  const wp = weekProgress(stats, s.weeklyGoal, today);
  const streak = goalStreakWeeks(stats, s.weeklyGoal, today);
  const sec2 = el('div', { class: 'section' });
  sec2.append(el('div', { class: 'section-head' },
    `<div class="section-title">${icon('cal')}<span>${t('이번 주')}</span></div>`));

  const pctDone = Math.min(1, wp.done / wp.goal);
  const C = 2 * Math.PI * 26;
  const goalTitle = t('주 {n}회 목표', { n: wp.goal });
  const card = el('button', { class: 'card weekgoal-card', type: 'button', 'aria-label': goalTitle });
  const dots = wp.days.map((d, i) => {
    const cls = 'weekdot' + (wp.filled[i] ? ' on' : '') + (d === today ? ' today' : '');
    return `<div class="${cls}" title="${esc(d)}"></div>`;
  }).join('');
  const sub = wp.met
    ? (streak > 1 ? t('목표 달성! {n}주 연속이에요.', { n: streak }) : t('이번 주 목표를 채웠어요.'))
    : t('{n}번만 더 쓰면 이번 주 목표예요. 하루쯤 건너뛰어도 괜찮아요.', { n: wp.goal - wp.done });
  card.innerHTML =
    `<span class="info-mark" aria-hidden="true">${icon('info')}</span>
     <div class="weekgoal">
       <div class="ring">
         <svg viewBox="0 0 64 64">
           <circle class="bg" cx="32" cy="32" r="26"/>
           <circle class="fg" cx="32" cy="32" r="26"
             stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pctDone)).toFixed(1)}"/>
         </svg>
         <div class="ring-num">${wp.done}/${wp.goal}</div>
       </div>
       <div class="weekgoal-body">
         <div class="weekgoal-title">${goalTitle}</div>
         <div class="weekgoal-sub">${esc(sub)}</div>
         <div class="weekdots">${dots}</div>
       </div>
     </div>`;
  // 숫자만 던지지 않는다 — 무엇을 어떻게 센 값인지 말해준다.
  // 아래에서 올라오는 시트는 배너 광고에 가리므로 가운데 팝업을 쓴다.
  card.addEventListener('click', () => openSheet({
    title: goalTitle,
    text: t('이번 주에 일기를 쓴 날이 며칠인지 세요. 하루에 여러 편을 써도 하루로 세요. 아래 점 일곱 개는 월요일부터 일요일까지고, 채워진 점이 쓴 날이에요. 매일 쓰라고 다그치지 않으려고 주 단위로 셉니다 — 하루쯤 건너뛰어도 목표는 무너지지 않아요. 설정 → 쓰기 → 주간 목표에서 주 1~7회로 바꿀 수 있어요.'),
    center: true,
  }));
  sec2.append(card);
  root.append(blk('week', sec2));

  /* ── 최근 글 ──────────────────────────────── */
  const recent = entries.filter((e) => e.date !== today).slice(0, 12);
  if (recent.length) {
    const sec3 = el('div', { class: 'section' });
    const head3 = el('div', { class: 'section-head' },
      `<div class="section-title">${icon('book')}<span>${t('지난 글')}</span></div>`);
    if (entries.length > 1) {
      const all = el('button', { class: 'section-more', type: 'button' }, t('전체 보기'));
      all.addEventListener('click', () => go('/search'));
      head3.append(all);
    }
    sec3.append(head3);
    const list = el('div', { class: 'elist' });
    let lastMonth = today.slice(0, 7);
    for (const e of recent) {
      const m = e.date.slice(0, 7);
      if (m !== lastMonth) {
        lastMonth = m;
        list.append(el('div', { class: 'month-label', style: 'margin:10px 4px 2px' },
          monthTitle(Number(m.slice(0, 4)), Number(m.slice(5)))));
      }
      list.append(entryItem(e));
    }
    sec3.append(list);
    root.append(blk('recent', sec3));   // '전체 보기'는 섹션 헤더 오른쪽으로 옮겼다
  } else if (entries.length === 0) {
    root.append(el('div', { class: 'empty', style: 'margin-top:24px' },
      `<span class="empty-emoji">🌱</span>
       <div class="empty-title">${t('아직 첫 칸이 비어 있어요')}</div>
       <div class="empty-sub">${t('잘 써야 한다는 부담은 내려놓으세요.')}<br>
       ${t('“피곤하다” 한 마디로 시작해도 충분합니다.')}<br>
       ${t('칸이 몇 개 쌓이면 앱이 당신의 리듬을 찾아드릴게요.')}</div>`));
  }

  /* 상자 순서 (사용자가 길게 눌러 바꾼 순서) + 길게 누르기 */
  homeOrder.apply(root);
  homeOrder.bindLongPress(root);

  return {
    title: t('하루칸'),
    right: [
      /* 칸이 시계 = 탁상시계 (2026-11-13 사용자: 홈 찾기 버튼 옆) */
      ...[clockMod?.homeButton?.()].filter(Boolean),
      { icon: 'search', label: t('검색'), onClick: () => go('/search') },
      /* 종 아이콘 = 공지사항 (1.7.0). 안 읽은 업데이트 소식이 있으면 빨간 점 */
      { icon: 'bell', label: t('공지사항'), onClick: () => go('/notices'),
        build: (b) => { if (notices.hasUnread()) b.append(el('span', { class: 'dot-badge', 'aria-hidden': 'true' })); } },
      /* ⋮ 더보기 = 사용 설명서·자주 묻는 질문·고객센터 (2026-11-08) — 시안 승인·번역 전이라 아직 숨긴다(HELP_MENU). 패치로 켠다 */
      ...(HELP_MENU ? [{ icon: 'dots', label: t('더보기'), build: (b) => { NB.corner(b, 'help'); }, onClick: (ev) => { const btn = ev.currentTarget; import('./help.js').then((H) => H.openMenu(btn)); } }] : []),
    ],
  };
}

/* ── 보관(북마크) 버튼 ─────────────────────────
   화면을 다시 그리지 않고 눌린 버튼만 바꾼다 (목록 중간에서 눌러도 스크롤이 안 튄다).
   같은 글의 버튼이 화면에 여러 개 떠 있을 수 있어 id 로 모두 맞춰준다. */
export function bookmarkButton(entry, { cls = 'bm-btn' } = {}) {
  const b = el('button', { class: cls, type: 'button', 'data-bm-id': entry.id });
  paintBookmark(b, !!entry.bookmarkedAt);
  b.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const on = await store.toggleBookmark(entry.id);
    haptic();
    syncBookmark(entry.id, on);
    toast(on ? t('보관함에 넣었어요.') : t('보관을 해제했어요.'));
  });
  return b;
}

export function paintBookmark(btn, on) {
  btn.classList.toggle('bm-on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.setAttribute('aria-label', on ? t('보관 해제') : t('보관함에 넣기'));
  btn.innerHTML = icon('bookmark');
}

export function syncBookmark(id, on) {
  for (const b of $$(`[data-bm-id="${CSS.escape(id)}"]`)) paintBookmark(b, on);
}

/* ── 리스트 아이템 (다른 화면에서도 재사용) ───── */
export function entryItem(e) {
  const d = parseKey(e.date);
  const b = el('button', { class: 'eitem', type: 'button' });
  const excerpt = summaryText(e, 0, { title: false });   // 제목은 아래에서 따로 보여준다
  const meta = [];
  if (e.bookmarkedAt) meta.push(`<span class="eitem-bm" title="${t('보관한 글')}">${icon('bookmark')}</span>`);
  if (e.weather?.k) meta.push(`<span class="wx-mini">${wx.wxSvg(e.weather.k, 22)}${esc(wx.nameOf(e.weather.k))}</span>`);
  if (e.mood) meta.push(`<span class="mood-dot" style="background:${moodColor(e.mood)}" title="${esc(moodWord(e.mood))}"></span>`);
  for (const tg of (e.tags || []).slice(0, 2)) meta.push(`<span class="tag">${esc(tg)}</span>`);
  if (e.wordCount) meta.push(`<span class="eitem-wc">${t('{n}자', { n: e.wordCount })}</span>`);

  b.innerHTML =
    `<div class="eitem-day">
       <div class="eitem-dnum">${d.getDate()}</div>
       <div class="eitem-dwk">${WD[d.getDay()]}</div>
     </div>
     <div class="eitem-main">
       ${e.title ? `<div class="eitem-title">${esc(e.title)}</div>` : ''}
       ${excerpt ? `<div class="eitem-ex">${esc(excerpt)}</div>` : ''}
       ${meta.length ? `<div class="eitem-meta">${meta.join('')}</div>` : ''}
     </div>`;

  if (e.photos?.length) {
    const img = el('img', { class: 'eitem-thumb', alt: '', loading: 'lazy' });
    b.append(img);
    store.fillImage(img, e.photos[0]);
  }
  b.addEventListener('click', () => go(`/entry/${e.id}`));
  return b;
}

/* ── 한 달 전 큰 카드 (2026-12-05 사용자: '되새김 카드를 크게, 한 달 전 일기 내용·사진을 슬라이드로, 보이면 아늑한 노래') ──
   · 사진 한 장 = 한 칸, 글 = 한 칸 (사진이 있으면 첫 사진 → 글 → 나머지 사진). 8칸까지.
   · 4.5초마다 저절로 넘어간다. 손으로 만지면 8초 쉰다. '동작 줄이기'를 켠 폰은 저절로 넘기지 않는다.
   · 카드가 화면에 60% 넘게 보이면 음악을 부드럽게 키우고, 화면 밖으로 거의 나가면 줄여 멈춘다.
     곡: 그날 일기에 고른 배경음악이 있으면 그 곡, 없으면 '잔잔한 피아노'(하루칸이 가진 곡, 인터넷 필요 없음).
     카드의 음표 단추와 설정 '되새김 음악'(기본 켬)으로 끈다. 화면을 옮기거나 앱을 내리면 bgm.js 가 멈춘다. */
const MA_TRACK = 'piano';
const MA_MAX = 8;
function monthCard(ma) {
  const withBgm = ma.entries.find((e) => BGM.trackOf(e.bgm));
  const track = withBgm ? withBgm.bgm : MA_TRACK;
  const card = el('div', { class: 'card recall-big' });
  const label = ma.exact ? t('한 달 전 오늘') : t('한 달 전 이맘때');
  card.innerHTML =
    `<div class="rb-top"><div class="recall-kicker">${icon('rewind')}<span>${esc(label)}</span></div>${NB.pill('recallbig')}
       <button class="rb-music" type="button"></button></div>
     <div class="rb-date">${esc(fmtDate(ma.date, { year: true }))} · ${esc(relDay(ma.date))}</div>
     <div class="rb-view"></div>
     <div class="rb-foot"><div class="rb-dots" aria-hidden="true"></div>
       <button class="recall-go rb-go" type="button">${esc(t('다시 읽기'))}${icon('chev')}</button></div>`;
  const view = card.querySelector('.rb-view');
  const dots = card.querySelector('.rb-dots');
  const open = (e) => { NB.used('recallbig'); analytics.design('recall:big:open'); go(`/entry/${e.id}`); };
  const slides = [];
  for (const e of ma.entries) {
    const txt = (e.body || '').replace(/\s+/g, ' ').trim();
    const cap = (e.title || txt).slice(0, 60);
    const textSlide = () => {
      if (!txt && !e.title) return;
      const d = el('button', { class: 'rb-slide rb-tx', type: 'button' });
      d.innerHTML = (e.title ? `<div class="rb-title">${esc(e.title)}</div>` : '')
        + `<div class="rb-body">${esc(txt.length > 240 ? txt.slice(0, 240) + '…' : txt)}</div>`;
      slides.push([d, e]);
    };
    const photoSlide = (id) => {
      const d = el('button', { class: 'rb-slide rb-ph', type: 'button' });
      const img = el('img', { alt: '', decoding: 'async' });
      d.append(img);
      if (cap) d.append(el('div', { class: 'rb-cap' }, esc(cap)));
      store.fillImage(img, id, () => { d.remove(); paintDots(); });
      slides.push([d, e]);
    };
    const ph = (e.photos || []).slice(0, 6);
    if (ph.length) { photoSlide(ph[0]); textSlide(); ph.slice(1).forEach(photoSlide); } else textSlide();
  }
  for (const [d, e] of slides.slice(0, MA_MAX)) { d.addEventListener('click', () => open(e)); view.append(d); }
  card.querySelector('.rb-go').addEventListener('click', () => open(ma.entries[0]));

  /* 점 · 지금 칸 */
  const idx = () => Math.round(Math.abs(view.scrollLeft) / Math.max(1, view.clientWidth));
  function paintDots() {
    const n = view.children.length;
    dots.innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => `<i class="${i === idx() ? 'on' : ''}"></i>`).join('') : '';
  }
  paintDots();
  view.addEventListener('scroll', () => { const i = idx(); dots.querySelectorAll('i').forEach((x, k) => x.classList.toggle('on', k === i)); }, { passive: true });

  /* 저절로 넘기기 */
  let visible = false;
  let pauseUntil = 0;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  for (const ev of ['touchstart', 'pointerdown', 'wheel']) view.addEventListener(ev, () => { pauseUntil = Date.now() + 8000; }, { passive: true });
  const timer = setInterval(() => {
    if (!card.isConnected) { clearInterval(timer); return; }
    const n = view.children.length;
    if (reduce || document.hidden || !visible || n < 2 || Date.now() < pauseUntil) return;
    const rtl = getComputedStyle(view).direction === 'rtl';
    const to = (rtl ? -1 : 1) * ((idx() + 1) % n) * view.clientWidth;
    view.scrollTo({ left: to, behavior: 'smooth' });
    /* 부드럽게 넘기다 도중에 멈추면(다른 스크롤·화면 멈춤) 칸 사이에 걸린다 — 잠시 뒤 그 칸에 딱 맞춘다 */
    setTimeout(() => {
      if (!card.isConnected || Date.now() < pauseUntil) return;
      if (Math.abs(Math.abs(view.scrollLeft) - Math.abs(to)) > 1) view.scrollTo({ left: to, behavior: 'instant' });
    }, 1100);
  }, 4500);

  /* 음악 */
  cardMusic(card, track, 'recallbig', (v) => { visible = v; });
  try { const dk = todayKey(); if (localStorage.getItem('hk.rbShow') !== dk) { localStorage.setItem('hk.rbShow', dk); analytics.design('recall:big:show' + (ma.entries.some((e) => (e.photos || []).length) ? ':ph' : ':tx')); } } catch { /* 무시 */ }
  return card;
}

/* 카드가 화면에 60% 넘게 보이면 음악을 부드럽게 키우고, 거의 나가면 줄여 멈춘다 (되새김 큰 카드·추억 카드 함께 씀).
   카드 안 .rb-music 단추로 끄고 켠다(설정 '되새김 음악'). 화면을 옮기거나 앱을 내리면 bgm.js·app.js 가 멈춘다 */
function cardMusic(card, track, nbKey, onVisible) {
  let visible = false;
  const btn = card.querySelector('.rb-music');
  let own = false;
  const musicOn = () => store.getSettings().recallMusic !== false;
  const paintBtn = () => {
    const st = BGM.state();
    const on = musicOn();
    btn.classList.toggle('playing', on && st.playing && st.id === track);
    btn.classList.toggle('off', !on);
    btn.innerHTML = icon('music');   /* 이름표가 긴 언어(영어 등)에서도 잘리지 않게 동그란 음표만. 곡 이름은 읽어 주기·길게 누르기 글로 */
    btn.title = on ? BGM.nameOf(track) : t('음악 꺼짐');
    btn.setAttribute('aria-label', (on ? t('되새김 음악 끄기') : t('되새김 음악 켜기')) + ' · ' + BGM.nameOf(track));
    btn.setAttribute('aria-pressed', String(on));
  };
  const start = () => {
    if (!musicOn() || document.hidden || !visible) return;
    own = true;
    const st = BGM.state();
    if (st.playing && st.id === track) { paintBtn(); return; }      // 홈이 다시 그려져도 끊기지 않고 이어진다
    BGM.play(track).then((ok) => {
      if (!ok) return;
      analytics.design('recall:music:auto');
      const s = store.getSettings();
      if (!s.recallMusicTold) {
        store.saveSettings({ recallMusicTold: true }, { silent: true }).catch(() => {});
        toast(t('추억 카드가 보이면 잔잔한 음악이 흘러요. 음표를 누르면 꺼져요.'));
      }
    });
  };
  const halt = () => {
    if (own && BGM.state().id === track) BGM.stop();
    own = false;
  };
  btn.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    NB.used(nbKey);
    const on = !musicOn();
    await store.saveSettings({ recallMusic: on }, { silent: true });
    analytics.design('recall:music:' + (on ? 'on' : 'off'));
    if (on) start(); else halt();
    paintBtn();
  });
  paintBtn();
  const un = BGM.subscribe(() => { if (!card.isConnected) { un(); return; } paintBtn(); });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((list) => {
      for (const it of list) {
        if (!card.isConnected) { io.disconnect(); return; }   // 화면에서 빠진 카드는 손을 뗀다(새로 그린 카드가 이어받는다)
        visible = it.intersectionRatio >= 0.6;
        onVisible?.(visible);
        if (visible) start();
        else if (it.intersectionRatio < 0.25) halt();
      }
    }, { threshold: [0, 0.25, 0.6, 1] });
    io.observe(card);
  }
  return { start, halt, get visible() { return visible; } };
}

/* ── 추억 카드 (2026-12-06 사용자: '구글 추억처럼 이쁜 사진을 모아 카드로, 겹치거나 한 장씩 넘기는 애니메이션') ──
   짙은 빛깔 카드 위에 고른 사진 네 장이 폴라로이드처럼 겹쳐 있고, 3.6초마다 맨 위 사진이 옆으로 날아가 맨 아래로 들어간다.
   카드를 누르면 화면 가득 '추억 보기'(memoryplayer.js). 보이면 잔잔한 음악(cardMusic). 둘 이상이면 옆으로 넘긴다 */
const MEM_TRACK = 'piano';
function memStrip(mems) {
  const wrap = el('div', { class: 'mem-strip' + (mems.length > 1 ? ' multi' : '') });
  for (const m of mems) wrap.append(memCard(m));
  return wrap;
}
function memCard(mem) {
  /* C안 '시네마 와이드' (2026-12-06 사용자 'C안으로 진행해줘'): 짙은 화면에 큰 사진이 영화처럼 천천히 흐르며 겹쳐 바뀌고(3.4초),
     위에 진행 막대, 아래 필름 띠(작은 사진 줄)의 금빛 테두리가 지금 사진을 따라간다. 필름 띠의 사진을 누르면 그 사진으로.
     카드를 누르면 화면 가득 '추억 보기'(memoryplayer.js). 보이면 잔잔한 음악(cardMusic). 추억이 둘 이상이면 옆으로 넘긴다 */
  const card = el('div', { class: 'card mem-card mem-c', 'data-kind': mem.kind, role: 'button', tabindex: '0', 'aria-label': mem.title + ' · ' + t('추억 보기') });
  const range = MEM.rangeText(mem, fmtDate);
  card.innerHTML =
    `<div class="mc-stage"><div class="mc-imgs" aria-hidden="true"></div><div class="mc-bars" aria-hidden="true"></div>
       <button class="rb-music mc-music" type="button"></button>
       <div class="mc-ov"><div class="mc-t"><div class="mc-chips"><span class="mc-chip">${esc(t('추억'))}</span>${NB.pill('memories')}</div>
         <div class="mem-title">${esc(mem.title)}</div><div class="mem-sub">${esc(range)}</div></div>
         <span class="mc-play" aria-hidden="true">${icon('play')}</span></div></div>
     <div class="mc-film"><div class="mc-row"></div></div>`;
  const imgs = card.querySelector('.mc-imgs');
  const bars = card.querySelector('.mc-bars');
  const row = card.querySelector('.mc-row');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let picked = null;
  const getPick = () => (picked ||= MEM.pick(mem));
  let visible = false;
  let cur = 0;
  let K = 0;
  let pauseUntil = 0;
  const go1 = (i) => {
    if (!K) return;
    const st = imgs.children, bs = bars.children, th = row.children;
    st[cur]?.classList.remove('on', 'l', 'r');
    cur = ((i % K) + K) % K;
    st[cur]?.classList.add('on', cur % 2 ? 'r' : 'l');
    for (let k = 0; k < bs.length; k++) bs[k].className = k < cur ? 'done' : k === cur ? 'cur' : '';
    if (bs[cur]) { const ii = bs[cur].firstChild; ii.style.animation = 'none'; void ii.offsetWidth; ii.style.animation = ''; }
    for (let k = 0; k < th.length; k++) th[k].classList.toggle('cur', k === cur);
    const tw = (th[0]?.getBoundingClientRect().width || 46) + 6;
    const vis = Math.max(1, Math.floor((row.parentElement.clientWidth - 12) / tw));
    const rtl = getComputedStyle(row).direction === 'rtl';
    row.style.transform = `translateX(${(rtl ? 1 : -1) * Math.max(0, Math.min(cur - Math.floor(vis / 2), th.length - vis)) * tw}px)`;
    card.dataset.i = String(cur);
  };
  getPick().then((list) => {
    card.querySelector('.mem-sub').textContent = range + ' · ' + t('사진 {n}장', { n: list.length });
    const show = list.slice(0, 8);
    K = show.length;
    show.forEach((it) => {
      const im = el('img', { alt: '', decoding: 'async' });
      store.fillThumb(im, it.pid, () => {}, 720);
      imgs.append(im);
      bars.append(el('span', {}, '<i></i>'));
    });
    show.forEach((it, k) => {
      const th = el('button', { class: 'mc-th', type: 'button', 'aria-label': t('사진 {n}장', { n: k + 1 }) });
      const im = el('img', { alt: '', decoding: 'async' });
      store.fillThumb(im, it.pid, () => {}, 120);
      th.append(im);
      th.addEventListener('click', (ev) => { ev.stopPropagation(); pauseUntil = Date.now() + 6000; go1(k); });
      row.append(th);
    });
    go1(0);
  }).catch(() => {});
  const timer = setInterval(() => {
    if (!card.isConnected) { clearInterval(timer); return; }
    card.classList.toggle('mc-paused', !visible || document.hidden);
    if (reduce || document.hidden || !visible || K < 2 || Date.now() < pauseUntil) return;
    go1(cur + 1);
  }, 3400);
  const mus = cardMusic(card, MEM_TRACK, 'memories', (v) => { visible = v; card.classList.toggle('mc-paused', !v); });
  const open = async () => {
    NB.used('memories');
    const list = await getPick();
    if (list.length < 3) return;
    const P = await import('../memoryplayer.js');
    P.open(mem, list, { track: MEM_TRACK, keepMusic: true, onClose: () => setTimeout(() => mus.start(), 60) });
  };
  card.addEventListener('click', (ev) => { if (ev.target.closest('.rb-music, .mc-th')) return; open(); });
  card.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
  try { const dk = todayKey() + mem.kind; if (localStorage.getItem('hk.memShow') !== dk) { localStorage.setItem('hk.memShow', dk); analytics.design('mem:card:' + mem.kind); } } catch { /* 무시 */ }
  return card;
}
