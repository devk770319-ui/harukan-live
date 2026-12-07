/* ===========================================================
   todayart.js — 홈 '오늘의 한 칸' 카드 그림 (2026-12-06 사용자)
   · 구성 A '그림 가득': 카드 전체에 그림, 왼쪽은 하루칸 색이 번져 글자를 지킨다 (app.css .today-cta.has-art)
   · "계속 돌아가는 게 아니라, 접속할 때마다 새롭게" — 앱을 열 때 한 장을 골라 그대로 둔다.
     같은 실행 안에서 홈을 다시 그려도 같은 그림. 앱을 새로 열거나, 30분 넘게 내려 두었다가 돌아오면 다른 그림.
     최근에 본 4장은 다시 고르지 않는다.
   · "낮과 밤, 계절별로, 그 나라에 맞게" — 폰 시간대로 기후를 나눈다
       north  북반구 온대(한국·일본·유럽·미국 등)  봄·여름·가을·겨울
       south  남반구 온대(호주·뉴질랜드·칠레·아르헨티나·남아공 등)  계절을 뒤집는다
       tropic 열대(동남아·브라질·중미·카리브·적도 아프리카 등)  눈·단풍·벚꽃 없이 여름·사계절·열대 그림
     낮·밤은 폰 시각으로 (해 뜨고 지는 시각을 계절에 따라 대략 바꾼다)
   · 그림: img/today/t01~t40.webp (나노바나나, 손그림 물감풍, 앱 안 파일 — 인터넷 필요 없음)
   =========================================================== */

/* s: 계절 1 봄 2 여름 3 가을 4 겨울 (0 = 사계절), t: 'd' 낮 / 'n' 밤, trop: 열대 전용 */
export const ART = [
  null,
  { s: [0], t: 'd' }, { s: [0], t: 'n' }, { s: [1], t: 'd' }, { s: [2], t: 'd' }, { s: [3], t: 'd' },          // 1~5
  { s: [4], t: 'n' }, { s: [0], t: 'n' }, { s: [0], t: 'd' }, { s: [2, 3], t: 'n' }, { s: [2], t: 'd' },     // 6~10
  { s: [0], t: 'd' }, { s: [1, 2], t: 'd' }, { s: [1], t: 'd' }, { s: [0], t: 'n' }, { s: [0], t: 'n' },     // 11~15
  { s: [2, 3], t: 'd' }, { s: [1, 2, 3], t: 'd' }, { s: [3, 4], t: 'n' }, { s: [0], t: 'd' }, { s: [1, 2], t: 'd' }, // 16~20
  { s: [4], t: 'd' }, { s: [4], t: 'd' }, { s: [4], t: 'd' }, { s: [4], t: 'd' },                           // 21~24 겨울 낮
  { s: [4], t: 'n' }, { s: [4], t: 'n' }, { s: [1], t: 'n' }, { s: [1], t: 'n' },                           // 25~28
  { s: [1], t: 'n' }, { s: [1], t: 'd' }, { s: [2], t: 'n' }, { s: [2], t: 'n' },                           // 29~32
  { s: [3], t: 'n' }, { s: [3], t: 'n' }, { s: [3], t: 'd' }, { s: [3], t: 'd' },                           // 33~36
  { s: [2], t: 'd', trop: true }, { s: [2], t: 'd', trop: true }, { s: [2], t: 'n', trop: true }, { s: [2], t: 'n', trop: true }, // 37~40 열대
];
export const COUNT = ART.length - 1;
export const src = (n) => `img/today/t${String(n).padStart(2, '0')}.webp`;

const SOUTH = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham)|^America\/(Santiago|Punta_Arenas|Argentina|Buenos_Aires|Montevideo|Asuncion)|^Africa\/(Johannesburg|Maseru|Mbabane|Windhoek|Gaborone)|^Atlantic\/(Stanley|South_Georgia)/;
const TROPIC = /^Asia\/(Bangkok|Ho_Chi_Minh|Saigon|Jakarta|Pontianak|Makassar|Jayapura|Manila|Singapore|Kuala_Lumpur|Kuching|Phnom_Penh|Vientiane|Yangon|Rangoon|Colombo|Brunei|Dili)|^America\/(Sao_Paulo|Rio_Branco|Manaus|Belem|Fortaleza|Recife|Bahia|Maceio|Araguaina|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Santarem|Noronha|Bogota|Caracas|Panama|Costa_Rica|El_Salvador|Guatemala|Tegucigalpa|Managua|Belize|Cancun|Merida|Guayaquil|Lima|La_Paz|Puerto_Rico|Santo_Domingo|Havana|Jamaica|Port_of_Spain|Barbados|Martinique|Guadeloupe|Curacao|Aruba|Cayenne|Paramaribo|Guyana|Port-au-Prince|Nassau)|^Africa\/(Lagos|Accra|Abidjan|Dakar|Nairobi|Kampala|Dar_es_Salaam|Kinshasa|Lubumbashi|Luanda|Addis_Ababa|Kigali|Douala|Libreville|Maputo|Harare|Lusaka|Blantyre|Mogadishu|Djibouti|Conakry|Freetown|Monrovia|Bamako|Lome|Porto-Novo|Niamey|Ndjamena|Bangui|Brazzaville|Malabo|Sao_Tome|Bujumbura|Asmara)|^Pacific\/(Honolulu|Guam|Saipan|Fiji|Tongatapu|Apia|Port_Moresby|Noumea|Tahiti|Palau|Majuro|Efate|Guadalcanal)|^Indian\/(Maldives|Mauritius|Reunion|Mahe|Antananarivo|Comoro|Mayotte|Chagos)/;

/** 기후: 'north' | 'south' | 'tropic' (폰 시간대로) */
export function climate(tz) {
  try { tz = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { tz = ''; }
  if (TROPIC.test(tz)) return 'tropic';
  if (SOUTH.test(tz)) return 'south';
  return 'north';
}
/** 계절 1 봄 2 여름 3 가을 4 겨울 (남반구는 뒤집는다, 열대는 늘 여름으로 본다) */
export function season(d = new Date(), cl = climate()) {
  if (cl === 'tropic') return 2;
  let m = d.getMonth() + 1;
  if (cl === 'south') m = ((m + 5) % 12) + 1;
  return m >= 3 && m <= 5 ? 1 : m >= 6 && m <= 8 ? 2 : m >= 9 && m <= 11 ? 3 : 4;
}
/** 낮인가 — 해 뜨고 지는 시각을 계절에 따라 대략 (겨울 7~17시, 여름 5~19시, 봄·가을·열대 6~18시) */
export function isDay(d = new Date(), cl = climate()) {
  const s = season(d, cl), h = d.getHours() + d.getMinutes() / 60;
  const [a, b] = cl === 'tropic' ? [6, 18] : s === 4 ? [7, 17] : s === 2 ? [5, 19] : [6, 18];
  return h >= a && h < b;
}
/** 지금 고를 수 있는 그림 번호들 */
export function candidates(d = new Date(), cl = climate()) {
  const s = season(d, cl), t = isDay(d, cl) ? 'd' : 'n';
  const out = [];
  for (let n = 1; n <= COUNT; n++) {
    const a = ART[n];
    if (a.t !== t) continue;
    if (cl === 'tropic') { if (a.trop || a.s.includes(0) || (a.s.includes(2) && !a.s.includes(4))) out.push(n); continue; }
    if (a.trop) continue;
    if (a.s.includes(0) || a.s.includes(s)) out.push(n);
  }
  return out;
}

const RECENT = 'hk.todayArtRecent';
const AWAY_MS = 30 * 60 * 1000;
let chosen = 0;          // 이번 실행에서 고른 그림 (홈을 다시 그려도 그대로)
let hiddenAt = 0;
/** 새로 한 장 고른다 (최근 본 4장은 피한다) */
export function pickNew(d = new Date(), cl = climate(), rnd = Math.random) {
  const list = candidates(d, cl);
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(RECENT) || '[]') || []; } catch { /* */ }
  const keep = Math.min(4, Math.max(0, list.length - 2));
  const pool = keep ? list.filter((n) => !recent.slice(-keep).includes(n)) : list;
  const from = pool.length ? pool : list;
  const n = from[Math.floor(rnd() * from.length)] || 1;
  try { localStorage.setItem(RECENT, JSON.stringify([...recent.filter((x) => x !== n), n].slice(-8))); } catch { /* */ }
  return n;
}
/** 이번에 보여 줄 그림 (앱을 열고 처음 부를 때 고르고, 그 뒤엔 같은 그림) */
export function current() {
  if (!chosen) chosen = pickNew();
  return chosen;
}
/** 시험용: 다시 연 것처럼 */
export function reopen() { chosen = 0; return current(); }
/* 30분 넘게 내려 두었다가 돌아오면 '다시 연 것'으로 본다 */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) {
    chosen = 0;
    const card = document.querySelector('.today-cta.has-art');
    const im = card?.querySelector('.today-art-bg img');
    if (card && im) { const n = current(); im.classList.remove('on'); im.onload = () => im.classList.add('on'); im.src = src(n); card.dataset.art = String(n); }
  }
  hiddenAt = 0;
});

/** 카드에 그림을 깐다 (한 장, 움직이지 않음) */
export function mount(card) {
  const n = current();
  const box = document.createElement('div');
  box.className = 'today-art-bg';
  box.setAttribute('aria-hidden', 'true');
  const im = document.createElement('img');
  im.alt = ''; im.decoding = 'async';
  box.append(im);
  const fade = document.createElement('div');
  fade.className = 'today-art-fade';
  card.classList.add('has-art');
  card.dataset.art = String(n);
  card.prepend(box, fade);
  im.onload = () => im.classList.add('on');
  im.onerror = () => { im.remove(); };
  im.src = src(n);
  if (im.complete && im.naturalWidth) im.classList.add('on');
}
