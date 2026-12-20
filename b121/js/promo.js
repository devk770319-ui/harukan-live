/* ===========================================================
   promo.js — 메모칸 혜택 코드 (2026-11-26 사용자 '그대로 진행해줘', 개발용 — 메모칸 출시 전에는 배포판에서 끈다)
   · 대상: 하루칸 체험 중 · 평생 이용권 · 월/1년 이용권 사용 중 (폰 앱)
   · 서버(Supabase 함수 hk-promo)가 구글 Play 에 구매를 직접 확인한 뒤에만 코드를 준다 — 가짜 결제 앱으로는 못 받는다
     체험은 구매가 없어 기기 하나에 코드 하나(최대 31일). 같은 구매·같은 기기에는 늘 같은 코드
   · 메모칸은 켤 때마다 이 코드로 서버에 다시 묻는다 → 환불·해지·만료가 그대로 반영된다
   · [메모칸 받기]: Play 스토어 링크에 코드를 실어 연다(설치하면 메모칸이 처음 켤 때 자동 적용). [코드 복사]: 직접 넣을 때
   · 일기·개인 정보는 보내지 않는다. 보내는 것: 구매 번호(구매 토큰)·상품 번호·무작위 기기 번호·체험 남은 날 수
   기록: promo:view · promo:issue:<종류> · promo:fail:<이유> · promo:get_app · promo:copy
   =========================================================== */
import * as plus from './plus.js';
import * as billing from './billing.js';
import * as analytics from './analytics.js';
import { t } from './i18n.js';
import { isNative } from './native.js';
import { fmtDate } from './ui.js';

export const ON = true;   // 메모칸 Play 공개(2026-12-11 확인) — 패치 114 로 켬 (사용자 2026-12-11 '메모칸 프로모션 코드까지 작업해서 조용한 패치로 배포')
const API = 'https://bgnwwnowtzfobmirwtzu.supabase.co/functions/v1/hk-promo';
const MEMOKAN = 'com.dalseongsoft.mynote';
const K_CODE = 'hk.promoCode';

/** 혜택 줄을 보여 줄 사람 */
/* 2026-12-15 사용자 '체험자에게는 메모칸 혜택이 없어야 해 … 구독과 평생구매자에게만': 체험은 대상에서 뺀다.
   이미 받은 체험 코드는 서버가 그 끝 시각까지 그대로 둔다(기존 사용자 보호). 새 체험 코드는 서버가 더 만들지 않는다 */
/* 2026-12-16 사용자 '메모칸 혜택은 기간 1월 10일까지만 제공': 새 코드는 2027-01-10(이 폰 시각) 끝까지. 이미 받은 코드가 있으면 창은 계속 열린다(코드 다시 보기) */
export const PERK_LAST_DAY = '2027-01-10';
export function perkOpen(now = Date.now()) { return now < new Date(2027, 0, 11).getTime(); }
export function deadlineText() { return t('혜택 코드는 {d}까지 받을 수 있어요.', { d: fmtDate(PERK_LAST_DAY, { year: true, weekday: false }) }); }
export function eligible() { return ON && isNative() && plus.isPlus() && (perkOpen() || !!saved()?.code); }
export function kindNow() { return plus.isLifetime() ? 'lifetime' : plus.isMonthly() ? 'sub' : null; }

function devId() {
  let d = null;
  try { d = localStorage.getItem('hk.promoDev'); } catch { /* */ }
  if (!d) {
    const r = crypto.getRandomValues(new Uint8Array(16));
    d = 'hk' + Array.from(r, (x) => x.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('hk.promoDev', d); } catch { /* */ }
  }
  return d;
}
function saved() { try { return JSON.parse(localStorage.getItem(K_CODE) || 'null'); } catch { return null; } }

async function post(body) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    return await r.json().catch(() => ({ ok: false, reason: 'server' }));
  } catch { return { ok: false, reason: 'network' }; } finally { clearTimeout(to); }
}

/** 서버에서 코드 받기 */
export async function request() {
  const kind = kindNow();
  if (!kind) return { ok: false, reason: 'not_eligible' };
  let body;
  {
    const pp = billing.promoPurchase(kind);
    if (!pp) return { ok: false, reason: 'no_receipt' };
    body = { action: 'issue', kind, productId: pp.productId, purchaseToken: pp.token, device: devId() };
  }
  const r = await post(body);
  if (r.ok) { try { localStorage.setItem(K_CODE, JSON.stringify({ code: r.code, kind: r.kind, until: r.until || null, at: Date.now() })); } catch { /* */ } }
  return r;
}

/** 공지의 [메모칸 받기] (패치 114): 혜택 대상이면 혜택 창(코드가 실린 링크), 아니면 Play 스토어 메모칸 페이지 */
/* 유입 표시(UTM, 2026-12-14): Play 콘솔 메모칸 '사용자 획득' 보고서에서 하루칸에서 온 설치를 따로 셈다.
   혜택 없는 사람(store)과 혜택 코드 링크(perk)를 나눠 본다. 메모칸은 referrer 어디에 있든 hkpromo=코드를 찾아 쓴다(harukan_perk.dart). */
/* 패치 119 (2026-12-15 사용자 '추천대로'): utm_medium 에 들어온 길을 적는다 — welcome · trial_d3 · plus_card · plus_list · settings · notice · board · app(그 밖) */
const MEDIUM = (from) => {
  const f = String(from || '');
  if (/^trial7_welcome/.test(f)) return 'welcome';
  if (/^trial7_d3/.test(f)) return 'trial_d3';
  if (/^board/.test(f)) return 'board';
  if (/^(popup|list|notice)/.test(f)) return 'notice';
  if (/^(plus_card|plus_list|settings)$/.test(f)) return f;
  return 'app';
};
const utm = (from, campaign) => `utm_source=harukan&utm_medium=${MEDIUM(from)}&utm_campaign=${campaign}`;
export const STORE_URL = storeLink();
export function storeLink(from = 'app') { return `https://play.google.com/store/apps/details?id=${MEMOKAN}&referrer=${encodeURIComponent(utm(from, 'store'))}`; }
export async function getApp(from = 'notice') {
  analytics.design('promo:notice_get:' + from + ':' + (eligible() ? 'perk' : 'store'));
  if (eligible()) return open(from);
  try { window.__hkOutAt = Date.now(); } catch { /* */ }
  window.open(storeLink(from), '_blank');
}
export function storeUrl(code, from = 'app') {
  return `https://play.google.com/store/apps/details?id=${MEMOKAN}&referrer=${encodeURIComponent(utm(from, 'perk') + '&hkpromo=' + code)}`;
}

/** 설정 '메모칸 혜택' 창 */
export async function open(from = 'settings') {
  const { openSheet, closeSheet, el, esc, toast } = await import('./ui.js');
  analytics.design('promo:view');
  try { const NB = await import('./newbadge.js'); NB.used('memokan'); NB.used('mkdue'); } catch { /* NEW (패치 114) */ }
  const kind = kindNow();
  /* 패치 119: 메모칸 27 에서 하루칸 혜택으로 실제로 열리는 것(메모칸 담당 확인 2026-12-15) — AI 도우미·할 일·명함첩·동기화·광고 없음 */
  const head = kind === 'lifetime' ? t('평생 이용권이 있으면 메모칸 플러스도 평생 무료예요. AI 도우미·할 일·명함첩·폰·PC 동기화를 광고 없이 써요.')
    : t('하루칸 플러스를 쓰는 동안 메모칸 플러스도 무료예요. AI 도우미·할 일·명함첩·폰·PC 동기화를 광고 없이 써요.');
  const box = el('div', { class: 'promo-box' });
  const codeEl = el('div', { class: 'promo-code' }, esc(saved()?.code || '…'));
  /* 패치 119: 코드를 받은 뒤 바로 설치로 — [메모칸 받기]를 큰 주 버튼으로, 코드 복사는 작은 보조 버튼. 스토어로 저절로 넘기지는 않는다 */
  let code = saved()?.code || null;
  const get = el('button', { class: 'btn btn-primary btn-block promo-get', type: 'button' }, esc(t('메모칸 받기')));
  const copy = el('button', { class: 'btn btn-ghost promo-copy', type: 'button' }, esc(t('코드 복사')));
  get.disabled = !code;
  get.addEventListener('click', () => { if (!code) return; analytics.design('promo:get_app'); analytics.design('promo:get_app:' + MEDIUM(from)); try { window.__hkOutAt = Date.now(); } catch { /* */ } closeSheet(); window.open(storeUrl(code, from), '_blank'); });
  copy.addEventListener('click', async () => { if (!code) return; analytics.design('promo:copy'); try { await navigator.clipboard.writeText(code); toast(t('코드를 복사했어요.')); } catch { toast(code); } });
  box.append(el('p', { class: 'promo-head' }, esc(head)), el('p', { class: 'promo-due', style: 'margin:-4px 0 10px;font-size:13px;font-weight:700;color:var(--accent,#c55)' }, esc(perkOpen() ? deadlineText() : t('메모칸 혜택 코드 받기는 {d}에 끝났어요.', { d: fmtDate(PERK_LAST_DAY, { year: true, weekday: false }) }))), codeEl, get,
    el('p', { class: 'promo-auto' }, esc(t('이 버튼으로 설치하면 처음 켤 때 코드가 자동으로 적용돼요.'))),
    el('div', { class: 'promo-copyrow' }, ''),
    el('p', { class: 'promo-how' }, esc(t('안 되면 메모칸 › 메모칸 플러스 › 하루칸 혜택에 코드를 넣어 주세요.')) + '<br>' + esc(t('AI 도우미는 다듬기 월 10번, 요약·할 일 뽑기 월 50번까지예요. 안드로이드 메모칸, 코드 하나에 기기 2대까지예요.'))));
  box.querySelector('.promo-copyrow').append(copy);
  openSheet({ center: true, title: t('메모칸 혜택'), content: box });
  const r = await request();
  if (r.ok) { code = r.code; codeEl.textContent = r.code; get.disabled = false; analytics.design('promo:issue:' + r.kind); return; }
  analytics.design('promo:fail:' + (r.reason || 'unknown'));
  codeEl.textContent = code || '—';
  if (!code) {
    toast(r.reason === 'network' ? t('인터넷에 연결한 뒤 다시 해 주세요.')
      : r.reason === 'perk_closed' ? t('메모칸 혜택 코드 받기는 {d}에 끝났어요.', { d: fmtDate(PERK_LAST_DAY, { year: true, weekday: false }) })
      : r.reason === 'not_found' || r.reason === 'no_receipt' ? t('구매 정보를 확인하지 못했어요. 설정 › 하루칸 플러스에서 구매 복원을 한 뒤 다시 해 주세요.')
        : t('지금은 코드를 받지 못했어요. 잠시 뒤 다시 해 주세요.'));
  }
}
