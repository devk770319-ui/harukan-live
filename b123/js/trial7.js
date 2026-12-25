/* ===========================================================
   trial7.js — 새 사용자 7일 체험 안내 (2026-12-12, 사용자 승인 — 보고 담당 전달 2번)
   7일 체험 무리(plus.isTrial7)에게만. 30일 체험(기존 사용자)에게는 아무것도 하지 않는다.

   ① 첫날 앱 안 안내(알림 아님, 한 번): '7일 동안 모든 기능이 무료예요' + [메모칸 받기]
   ② 알림 2개 — 기기 시각 저녁 8시 고정(밤 9시~아침 8시 광고성 알림 제한을 피한다. 일기 쓰는 시각을 따라가지 않는다)
      · d3: 체험 셋째 날 저녁 — 체험 중에는 메모칸도 광고 없이 → 누르면 메모칸 혜택 창
      · d5: 남은 날이 3일 이상인 마지막 저녁 8시 — '체험이 n일 남았어요. 지금 구독해도 체험이 끝나기 전에는 결제되지 않아요' → 누르면 플러스 화면
        (2026-12-12 사용자 '권장순으로': 끝나기 전날은 남은 날이 1일이라 Google 무료 체험 offer(최소 3일)가 붙지 않아 바로 결제된다.
         알림 시각에서 끝까지 60시간 이상(= 남은 날 3 이상이 알림 뒤로도 12시간 넘게 유지) 남는 마지막 저녁 8시를 고른다.
         구독 권유(플러스 기능·메모칸 광고 없음·PC 동기화)는 알림에 넣지 않고 눌러 열리는 플러스 화면에서만)
   보내지 않는 경우: 알림 권한 없음(묻지 않는다) · 플러스·평생 · 30일 체험 · 체험이 끝남. 구매하면 예약을 지운다(nudge.refresh 를 다시 부른다).
   같은 날 '쉬어 간 날 알림'이 있으면 그날은 체험 알림만 (nudge.js 가 그날을 뺀다).
   알림 글은 정해진 문구뿐 — 일기 내용은 절대 넣지 않는다.
   =========================================================== */
import * as store from './store.js';
import * as plus from './plus.js';
import * as native from './native.js';
import * as analytics from './analytics.js';
import { t } from './i18n.js';
import * as AC from './adconsent.js';   // 한국: 광고성 정보 수신동의한 사람만 (패치 119)

export const HOUR = 20, MIN = 0;
const D = 86400000;
export const D5_MARGIN = 60 * 3600000;   // 끝나기 60시간(2일 반) 전까지
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 보낼 체험 알림 (순수 계산 — 시험하기 쉽게) → [{ kind, at:Date }] */
/** 시작·끝 시각으로 두 알림 시각을 정한다 (순수 계산) */
export function times(start, end) {
  const d3 = new Date(start); d3.setDate(d3.getDate() + 2); d3.setHours(HOUR, MIN, 0, 0);        // 시작한 날이 첫째 날
  /* d5: 끝나기 60시간 전 이전의 마지막 저녁 8시 → 그 뒤 12시간 넘게 trialDaysLeft() ≥ 3 → trial-3d 이상 offer 가 붙는다 */
  const lim = end - D5_MARGIN;
  const d5 = new Date(lim); d5.setHours(HOUR, MIN, 0, 0);
  if (d5.getTime() > lim) d5.setDate(d5.getDate() - 1);
  return [{ kind: 'd3', at: d3 }, { kind: 'd5', at: d5 }].filter((x, i, a) => i === 0 || dayKey(x.at) !== dayKey(a[0].at));
}
/* 한국 사용자에게는 체험 알림(푸시)을 보내지 않는다 (2026-12-14 광고성 알림 검토, 사용자 '광고성 알림 법 검토 — 작업사항 있으면 작업').
   정보통신망법 제50조·KISA 안내서: 앱 푸시 광고는 알림 권한과 별도인 '광고성 정보 수신동의'가 있어야 하고,
   구독 권유·다른 앱(메모칸) 소개·무료 체험(무료 멤버십) 만료 안내는 광고성 정보로 본다. 앱 안 안내(첫날 창)는 그대로. */
export function isKorea() {
  if (typeof window !== 'undefined' && window.__hkRegionTest) return window.__hkRegionTest === 'KR';   // 시험용(rt_trial7·rt_campaign)
  try { if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Seoul') return true; } catch { /* */ }
  try { for (const l of navigator.languages || [navigator.language]) if (/^ko\b|[-_]KR$/i.test(l || '')) return true; } catch { /* */ }
  return false;
}
export function plan(now = Date.now()) {
  if (!plus.isTrial7() || plus.isPlus() || !plus.inTrial()) return [];
  if (plus.trialExtended()) return [];   // 체험이 2월 말까지 늘어난 동안은 구독 권유 알림(d5)을 보내지 않는다 — 결제가 안 되는 기간 (2026-12-25)
  if (isKorea() && !AC.consented()) return [];   // 패치 119: 동의하면 보낸다((광고) 표시·수신거부 안내·밤 9시~아침 8시 제외)
  const end = plus.trialEndsAt();
  /* 패치 120 (2026-12-15 사용자 '체험판에는 메모칸 혜택을 주지 말자'): 셋째 날 '메모칸도 광고 없이' 알림(d3)은 보내지 않는다. d5 만 */
  return times(plus.trialStartedAt(), end).filter((x) => x.kind !== 'd3' && x.at.getTime() > now + 60000 && x.at.getTime() < end && AC.allowedAt(x.at.getTime()));
}
/** 체험 알림이 가는 날(YYYY-MM-DD) — 그날은 쉬어 간 날 알림을 뺀다 */
export function days(now = Date.now()) { return plan(now).map((x) => dayKey(x.at)); }

/** 그 알림 시각에 남은 날 (trialDaysLeft 와 같은 계산) */
export function leftAt(at) { const end = plus.trialEndsAt(); return end ? Math.max(1, Math.ceil((end - at) / D)) : 0; }
function body(kind, at) {
  return kind === 'd3'
    ? t('하루칸 체험 중에는 메모칸도 광고 없이 쓸 수 있어요.')
    : t('체험이 {n}일 남았어요. 지금 구독해도 체험이 끝나기 전에는 결제되지 않아요.', { n: leftAt(at) });
}

/** 예약을 지금 상태에 맞춘다 (nudge.refresh 가 부른다: 켤 때·돌아올 때·저장 뒤·구매 뒤) */
export async function refresh() {
  if (!native.isNative()) return false;
  try {
    await native.cancelTrial7();
    const list = plan();
    if (!list.length) return true;
    if ((await native.notifyPermission()) !== 'granted') return 'no-permission';
    await native.scheduleTrial7(list.map((x) => ({ kind: x.kind, at: x.at, title: AC.title(t('내 체험 안내')), body: AC.body(body(x.kind, x.at.getTime())) })));
    const logged = await store.metaGet('trial7Logged', []);
    const fresh = list.map((x) => x.kind).filter((k) => !logged.includes(k));
    for (const k of fresh) analytics.design('trial7:notify:' + k + ':scheduled');
    if (fresh.length) await store.metaSet('trial7Logged', [...logged, ...fresh]);
    return true;
  } catch (e) { console.error('체험 안내 알림', e); return false; }
}

/** 알림을 눌러 들어왔을 때 (app.js) */
export async function opened(kind, go) {
  const k = kind === 'd5' ? 'd5' : 'd3';
  analytics.design('trial7:notify:' + k + ':open');
  if (k === 'd5') { go('/plus'); return; }
  go('/home');   // 패치 120: 예전에 예약된 d3 를 눌러도 메모칸으로 보내지 않는다(체험은 메모칸 혜택 없음)
}

/** 체험 길이 표시 — 체험을 시작한 지 60일 안이면 하루 한 번 'trial:len:7' / 'trial:len:30' (두 무리 비교용) */
export function reportLen() {
  try {
    const s = plus.trialStartedAt();
    if (!native.isNative() || !s || Date.now() - s > 60 * D) return;
    const dk = dayKey(new Date());
    if (localStorage.getItem('hk.trialLenDay') === dk) return;
    localStorage.setItem('hk.trialLenDay', dk);
    analytics.design('trial:len:' + plus.trialLength());
  } catch { /* */ }
}

/* ── ① 첫날 안내 (한 번) ── */
async function welcomeDue() {
  if (!native.isNative() || !plus.isTrial7() || plus.isPlus() || !plus.inTrial()) return false;
  if (Date.now() - plus.trialStartedAt() > 2 * D) return false;            // 첫날(늦어도 이튿날)만
  if (!store.getSettings().guideSeen) return false;
  return !(await store.metaGet('trial7WelcomeShown', false));
}
let wT = null;
export function welcome(tries = 0) {
  clearTimeout(wT);
  wT = setTimeout(async () => {
    if (!(await welcomeDue())) return;
    const h = location.hash || '#/home';
    const lk = document.getElementById('lockscreen');
    const busy = document.hidden || (lk && !lk.hidden)
      || document.querySelector('#sheetRoot .sheet, .live-ov, .tp-root, .ob-root, .ps-root, .alarm-root, .ms-root')
      || document.documentElement.classList.contains('alarm-open') || !(h === '#/' || h.startsWith('#/home'));
    /* 첫 실행은 처음 안내·권한 안내·첫 일기 쓰기로 2분을 넘기기 쉽다 — 예전(40번=2분)에는 첫날에 못 띄우고 다음에 켤 때에야 떴다
       (2026-12-13 1.9.1 에뮬레이터 새 설치 확인). 앱을 켜 둔 30분 동안 홈으로 돌아오기를 기다린다 */
    if (busy) { if (tries < 600) welcome(tries + 1); return; }
    await store.metaSet('trial7WelcomeShown', true);
    analytics.design('trial7:welcome:shown');
    const { openSheet, closeSheet, el, esc, fmtDate } = await import('./ui.js');
    let picked = false;
    const box = el('div', { class: 't7-box' });
    /* 패치 120 (2026-12-15 사용자 '체험판에는 메모칸 혜택을 주지 말자'): 메모칸 상자 대신 체험으로 열리는 하루칸 플러스 기능 (체험 끝 창과 같은 칩) */
    box.append(el('div', { class: 'te-perks', style: 'margin-top:4px' }, [t('습관 기록·알림'), t('배경 꾸미기'), t('PDF로 내보내기'), t('배너 광고 없음')].map((x) => `<span>${esc(x)}</span>`).join('')));
    /* 한국: 광고성 정보 수신동의를 여기서 고를 수 있게 (패치 119) — 미리 체크하지 않는다. 체크하고 버튼을 누르면 동의 */
    let adBox = null;
    if (AC.needed() && !AC.consented()) {
      const lab = el('label', { class: 't7-ad', style: 'display:flex;gap:10px;align-items:flex-start;margin-top:12px;font-size:13.5px;line-height:1.5;color:var(--ink-2,inherit)' });
      adBox = el('input', { type: 'checkbox', style: 'margin-top:3px;width:18px;height:18px;flex:none' });
      lab.append(adBox, el('span', {}, esc(t('체험 안내·혜택 알림 받기 (광고성 정보 수신 동의, 선택) — 오전 8시~오후 9시에만 보내고, 설정 › 알림에서 끌 수 있어요.'))));
      box.append(lab);
    }
    const adPicked = () => { if (adBox && adBox.checked) AC.set(true, 'trial7_welcome'); };
    const row = el('div', { class: 'btn-col', style: 'display:grid;gap:8px;margin-top:14px' });
    const ok = el('button', { class: 'btn btn-primary btn-block', type: 'button' }, esc(t('확인')));
    ok.addEventListener('click', () => { picked = true; adPicked(); analytics.design('trial7:welcome:ok'); closeSheet(); });
    row.append(ok);
    box.append(row);
    const xEnd = plus.trialExtended() ? new Date(plus.trialEndsAt() - 1) : null;   // 체험이 2월 말까지 늘어난 사람 (2026-12-25)
    const xTitle = xEnd ? t('{d}까지 플러스 무료', { d: fmtDate(`${xEnd.getFullYear()}-${String(xEnd.getMonth() + 1).padStart(2, '0')}-${String(xEnd.getDate()).padStart(2, '0')}`, { year: false, weekday: false }) }) : null;
    openSheet({ center: true, title: xTitle || t('7일 동안 모든 기능이 무료예요'), content: box,
      onClose: () => setTimeout(() => { if (!picked) analytics.design('trial7:welcome:close'); }, 0) });
  }, tries ? 3000 : 3500);
}
