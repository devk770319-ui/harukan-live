/* ===========================================================
   adconsent.js — 한국 광고성 정보 수신동의 (패치 119, 2026-12-14 사용자 '대기중인 작업들 진행해줘')

   정보통신망법 제50조·KISA 「불법 스팸 방지를 위한 정보통신망법 안내서」 기준:
   · 앱 푸시 광고는 알림 권한과 따로 '광고성 정보 수신동의'를 받아야 한다(미리 체크해 두지 않는다)
   · 보낼 때 제목 앞에 (광고), 본문에 수신거부 방법
   · 밤 9시~아침 8시는 따로 동의가 필요하다 → 이 시간에는 아예 보내지 않는다
   · 동의·철회하면 처리 결과(날짜·내용)를 알린다 → 토스트
   · 동의한 날부터 2년마다 동의 여부를 알린다 → 앱을 켤 때 한 번 안내 창
   한국 사용자(trial7.isKorea)만 해당. 다른 나라는 지금처럼 보낸다.
   기록: settings.adConsent = { on: bool, at: 동의·철회 시각, remindedAt: 마지막 2년 안내 시각 } (이 폰에만)
   =========================================================== */
import * as store from './store.js';
import * as analytics from './analytics.js';
import { t, fmtDateParts } from './i18n.js';
import { isKorea } from './trial7.js';

const D = 86400000;
export const REMIND_DAYS = 730;          // 2년
export const START_H = 8, END_H = 21;    // 08:00 ~ 20:59 에만

const rec = () => store.getSettings().adConsent || null;
/** 한국 사용자로 동의했는가 */
export function consented() { const r = rec(); return !!(r && r.on); }
/** 그 시각에 광고성 알림을 보내도 되는가 (한국이 아니면 늘 됨) */
export function allowedAt(at) {
  if (!isKorea()) return true;
  if (!consented()) return false;
  const h = new Date(at).getHours();
  return h >= START_H && h < END_H;
}
/** 한국이면 동의 화면이 필요한 사람 */
export function needed() { return isKorea(); }

/** 알림 제목·본문에 (광고)·수신거부 방법을 붙인다 (한국만) */
export function title(s) { return isKorea() ? t('(광고)') + ' ' + s : s; }
export function body(s) { return isKorea() ? s + ' ' + t('수신거부: 하루칸 설정 › 알림') : s; }

function dateText(ms) {
  return fmtDateParts(new Date(ms), { year: true, weekday: false });
}
export function since() { const r = rec(); return r && r.on ? dateText(r.at) : ''; }

/** 동의·철회 — 결과를 토스트로 알리고, 예약된 알림을 다시 맞춘다 */
export async function set(on, from = 'settings') {
  const now = Date.now();
  await store.saveSettings({ adConsent: { on: !!on, at: now, remindedAt: on ? now : null } });
  analytics.design('adconsent:' + (on ? 'on' : 'off') + ':' + from);
  try {
    const { toast } = await import('./ui.js');
    toast(on ? t('{d} 혜택 알림 수신에 동의했어요.', { d: dateText(now) }) : t('{d} 혜택 알림 수신 동의를 철회했어요.', { d: dateText(now) }));
  } catch { /* */ }
  try { const N = await import('./nudge.js'); await N.refresh(); } catch { /* */ }
  try { const C = await import('./campaign.js'); await C.schedulePending(); } catch { /* */ }
  return true;
}

/** 설정 스위치에서 켤 때: 내용을 보여 주고 [동의]를 받는다 */
export async function ask(from = 'settings') {
  const { confirmSheet } = await import('./ui.js');
  const ok = await confirmSheet({ title: t('혜택 알림 수신 동의'), text: t('하루칸이 체험 안내, 새 기능, 메모칸 혜택 같은 광고성 정보를 알림으로 보내요. 오전 8시~오후 9시에만 보내고, 설정 › 알림에서 언제든 끌 수 있어요. 동의하지 않아도 하루칸은 그대로 쓸 수 있어요.'), ok: t('동의') });
  if (!ok) { analytics.design('adconsent:ask_cancel:' + from); return false; }
  return set(true, from);
}

/** 앱을 켤 때 한 번: 동의한 지 2년이 지났으면 동의 여부를 알린다 */
export async function remindIfDue(now = Date.now()) {
  if (!isKorea()) return false;
  const r = rec();
  if (!r || !r.on) return false;
  const base = r.remindedAt || r.at;
  if (now - base < REMIND_DAYS * D) return false;
  await store.saveSettings({ adConsent: { ...r, remindedAt: now } });
  analytics.design('adconsent:remind');
  const { confirmSheet } = await import('./ui.js');
  const stop = await confirmSheet({ title: t('혜택 알림 수신 동의 안내'), text: t('{d}에 동의한 혜택 알림(광고성 정보)을 계속 받고 있어요. 원하지 않으면 그만 받을 수 있어요.', { d: dateText(r.at) }), ok: t('그만 받기') });
  if (stop) await set(false, 'remind');   // 닫거나 [취소]면 계속 받는다
  return true;
}
