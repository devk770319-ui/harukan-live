/* ===========================================================
   subdefer.js — 구독자 다음 결제일 미루기 (2026-12-21 사용자 '월 구독 사용자에게 2월 말일까지 무료', '1년 구독도 포함')
   · 월·1년 구독 중인 폰 앱이 켜질 때 한 번, 구독 구매 번호(구매 토큰)를 혜택 서버(hk-promo)로 보낸다.
     서버는 Google Play에 그 구독이 진짜·활성인지 확인한 뒤, 지금부터 2027-03-01(한국 시각)까지의 날 수만큼 다음 결제일을 미룬다
     (Google Play subscriptionsv2.defer — 미룬 동안 구독은 그대로 쓰고 요금은 나가지 않는다). 같은 구매는 한 번만.
   · 보내는 것: 구매 상품 번호·구매 토큰. 일기·사진·이름·이메일은 보내지 않는다
   · 실패하면(인터넷 없음 등) 다음에 켤 때 다시. 3월 1일이 지나면 하지 않는다
   기록: subdefer:ok · subdefer:already · subdefer:fail:<이유>
   =========================================================== */
import * as plus from './plus.js';
import * as billing from './billing.js';
import * as analytics from './analytics.js';
import { isNative } from './native.js';

const API = 'https://bgnwwnowtzfobmirwtzu.supabase.co/functions/v1/hk-promo';
const K = 'hk.subDefer';
export const DEFER_TO = Date.parse('2027-03-01T00:00:00+09:00');

function done() { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch { return null; } }
let running = false;
/** 켤 때 부른다. 구독 영수증이 늦게 오면 잠시 뒤 몇 번 더 본다 */
export async function run(tries = 0) {
  if (running || !isNative() || !plus.FREEPASS_ON || Date.now() >= DEFER_TO) return;
  if (!plus.isMonthly()) { if (tries < 4) setTimeout(() => run(tries + 1), 15000); return; }   // 구독 확인(구매 복원)이 끝나기 전일 수 있다
  const pp = billing.promoPurchase('sub');
  if (!pp) { if (tries < 4) setTimeout(() => run(tries + 1), 15000); return; }
  if (done()?.token === pp.token) return;
  running = true;
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
    let r;
    try { r = await (await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'sub-defer', productId: pp.productId, purchaseToken: pp.token }), signal: ctl.signal })).json(); }
    catch { r = { ok: false, reason: 'network' }; } finally { clearTimeout(to); }
    if (r?.ok) {
      try { localStorage.setItem(K, JSON.stringify({ token: pp.token, until: r.until || null, at: Date.now() })); } catch { /* */ }
      analytics.design(r.already ? 'subdefer:already' : 'subdefer:ok');
    } else {
      analytics.design('subdefer:fail:' + String(r?.reason || 'unknown').replace(/[^A-Za-z0-9_]/g, '_').slice(0, 30));
      /* 다시 묻지 않을 이유: 구독이 아님·끝남·기간 지남 → 같은 구매로 또 묻지 않는다 */
      if (['not_found', 'inactive', 'expired', 'closed', 'bad_product'].includes(r?.reason)) { try { localStorage.setItem(K, JSON.stringify({ token: pp.token, fail: r.reason, at: Date.now() })); } catch { /* */ } }
    }
  } finally { running = false; }
}
