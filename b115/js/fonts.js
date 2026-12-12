/* ===========================================================
   fonts.js — 일기 글씨체 10가지 (1.7.6, 사용자 결정 2026-10-25: 모두 무료)
   언어마다 어울리는 무료 글꼴(OFL)을 짝지어 하나의 '하루칸 글씨체'로 묶었다.
   한 묶음 = 라틴(영어·유럽 특수 문자) + 그 언어 글자(한글·일본어·중국어·태국어·아랍어) 글꼴.

   어디에 쓰나: 앱 전체 글씨와 PDF (2026-10-25 사용자 요청: 일기장만이 아니라 앱 전체로).
   어떻게 받나: 고른 글씨체의 '지금 언어' 글꼴만 Google Fonts 에서 받는다. 글자 조각(unicode-range)
   단위로 쓰는 글자만 받아서 가볍다. 한 번 받으면 웹뷰 캐시에 남는다. 일기 내용은 보내지 않는다
   (글꼴 파일을 요청할 뿐). 인터넷이 없으면 기본 글꼴로 보인다.
   =========================================================== */

import * as store from './store.js';
import { current as i18nCurrent } from './i18n.js';

/* scale: 글꼴마다 같은 크기에서도 보이는 크기가 달라서 맞춘다 (한글 글꼴 기준 koScale)
   stroke: 손글씨 글꼴은 획이 가늘어 폰에서 엷고 흐릿하다 (2026-11-28 사용자 '실제 글자가 너무 얇고 흐릿하다').
           글자 가장자리에 같은 색 선을 살짝 둘러(-webkit-text-stroke, CSS px) 획을 두껍게 한다. 글꼴마다 가늘기가 달라 따로 맞춤.
           settings.fontWeight: 'thin'(원래대로, 0배) | 'normal'(진하게, 기본) | 'bold'(더 진하게, 1.8배) */
export const FONT_SETS = [
  { id: 'pencil',  name: '연필 일기',     la: 'Caveat',                 ko: 'Nanum Pen Script',   ja: 'Klee One',           zh: 'Long Cang',     th: 'Sriracha',   ar: 'Aref Ruqaa',       scale: 1.2,  koScale: 1.32, stroke: 0.42 },
  { id: 'mongle',  name: '몽글몽글',      la: 'Patrick Hand',           ko: 'Gaegu',              ja: 'Yomogi',             zh: 'ZCOOL KuaiLe',  th: 'Mali',       ar: 'Marhey',           scale: 1.1,  koScale: 1.12, stroke: 0.38 },
  { id: 'jelly',   name: '동글 젤리',     la: 'Baloo 2',                ko: 'Jua',                ja: 'Kiwi Maru',          zh: 'ZCOOL KuaiLe',  th: 'Itim',       ar: 'Baloo Bhaijaan 2', scale: 1.0,  koScale: 1.0, stroke: 0.12 },
  { id: 'potato',  name: '감자꽃',        la: 'Indie Flower',           ko: 'Gamja Flower',       ja: 'Yusei Magic',        zh: 'Zhi Mang Xing', th: 'Charmonman', ar: 'Lemonada',         scale: 1.1,  koScale: 1.12, stroke: 0.38 },
  { id: 'melody',  name: '멜로디',        la: 'Shadows Into Light Two', ko: 'Hi Melody',          ja: 'Zen Kurenaido',      zh: 'Long Cang',     th: 'Kodchasan',  ar: 'El Messiri',       scale: 1.12, koScale: 1.22, stroke: 0.4 },
  { id: 'twinkle', name: '반짝 하루',     la: 'Itim',                   ko: 'Single Day',         ja: 'Hachi Maru Pop',     zh: 'ZCOOL KuaiLe',  th: 'Itim',       ar: 'Marhey',           scale: 1.05, koScale: 1.06, stroke: 0.3 },
  { id: 'whisper', name: '소곤 이야기',   la: 'Chilanka',               ko: 'Poor Story',         ja: 'Zen Kurenaido',      zh: 'Zhi Mang Xing', th: 'Kodchasan',  ar: 'Harmattan',        scale: 1.05, koScale: 1.06, stroke: 0.35 },
  { id: 'squishy', name: '말랑 동글',     la: 'Grandstander',           ko: 'Dongle',             ja: 'M PLUS Rounded 1c',  zh: 'ZCOOL KuaiLe',  th: 'Itim',       ar: 'Baloo Bhaijaan 2', scale: 1.0,  koScale: 1.45, stroke: 0.25 },
  { id: 'neat',    name: '단정한 손글씨', la: 'Kalam',                  ko: 'Gowun Dodum',        ja: 'Zen Maru Gothic',    zh: 'ZCOOL XiaoWei', th: 'Mali',       ar: 'Tajawal',          scale: 1.0,  koScale: 1.0, stroke: 0.28 },
  { id: 'brush',   name: '붓펜 필기체',   la: 'Dancing Script',         ko: 'Nanum Brush Script', ja: 'Yuji Syuku',         zh: 'Ma Shan Zheng', th: 'Charm',      ar: 'Aref Ruqaa',       scale: 1.12, koScale: 1.28, stroke: 0.25 },
  /* 2026-12-05 사용자 '다른 일기장 앱의 글꼴 넣어줘' — 회사·작가가 무료로 공개한 글꼴(공식 배포 파일 그대로).
     네 글꼴 모두 한글+영어만 들어 있다(글자표 확인: 유럽 특수 문자·일본어 한자·중국어·태국어·아랍어 없음).
     koFirst: 한국어에서는 이 글꼴의 영어 글자도 그대로 쓴다(없는 글자만 짝 글꼴로). 다른 언어는 비슷한 느낌의 짝 글꼴.
     Google Fonts 에 없는 세 글꼴은 패치 서버(harukan-live/fonts/)에 두고, 그 글씨체를 고른 사람만 받는다
     (2026-12-06 사용자 '패치 크기 줄여 줘' — 패치에 실으면 모두가 2MB를 더 받는다). 한 번 받으면 웹뷰 캐시에 남는다.
     송송체(어비)는 '변환 결과물도 무료로 제공'이 조건 — 플러스 전용으로 잠그지 말 것. 메이플스토리는 수정 금지(파일 그대로). */
  { id: 'maple',   name: '메이플스토리', la: 'Fredoka',                ko: 'Maplestory',         ja: 'M PLUS Rounded 1c',  zh: 'ZCOOL KuaiLe',  th: 'Itim',       ar: 'Baloo Bhaijaan 2', scale: 1.0,  koScale: 1.0,  stroke: 0, koFirst: true },
  { id: 'anemone', name: '아네모네',     la: 'Lilita One',             ko: 'Cafe24 Ohsquare',    ja: 'Dela Gothic One',    zh: 'ZCOOL QingKe HuangYou', th: 'Kanit', ar: 'Lalezar',     scale: 1.0,  koScale: 0.98, stroke: 0, koFirst: true },
  { id: 'songsong', name: '송송체',      la: 'Gochi Hand',             ko: 'UhBee Song',         ja: 'Yomogi',             zh: 'Long Cang',     th: 'Mali',       ar: 'Marhey',           scale: 1.1,  koScale: 1.12, stroke: 0.3, koFirst: true },
  { id: 'nanum',   name: '나눔고딕',     la: 'Open Sans',              ko: 'Nanum Gothic',       ja: 'Zen Kaku Gothic New', zh: 'Noto Sans SC', th: 'Sarabun',    ar: 'Tajawal',          scale: 1.0,  koScale: 1.0,  stroke: 0, koFirst: true },
];
/** 새로 넣은 글씨체 (글씨체 창 NEW 표시용) */
export const NEW_FONTS = ['maple', 'anemone', 'songsong', 'nanum'];
/* 패치 서버에서 받는 글꼴 (Google Fonts 에 없음) — 이름 → 파일. 라이선스: 같은 폴더 LICENSE-fonts.txt
   공식 배포 파일 그대로(메이플스토리는 수정 금지). 시험에서는 window.__hkFontBase 로 바꾼다 */
const FONT_BASE = 'https://devk770319-ui.github.io/harukan-live/fonts/';
const LOCAL = {
  'Maplestory': 'MaplestoryLight.ttf',
  'Cafe24 Ohsquare': 'Cafe24Ohsquare.woff2',
  'UhBee Song': 'UhBeesong.ttf',
};
const fontUrl = (x) => (window.__hkFontBase || FONT_BASE) + LOCAL[x];

/* 앱 언어 → 그 언어 글자 글꼴 칸 (라틴 문자만 쓰는 언어는 라틴 글꼴만) */
const SCRIPT = { ko: 'ko', ja: 'ja', zh: 'zh', th: 'th', ar: 'ar' };

export function setOf(id) { return FONT_SETS.find((f) => f.id === id) || null; }
export function currentId() { const id = store.getSettings().diaryFont; return setOf(id) ? id : ''; }

/** 이 글씨체를 이 언어로 쓸 때의 글꼴 이름들 (앞이 먼저) */
export function familiesFor(id, lang = i18nCurrent()) {
  const f = setOf(id);
  if (!f) return [];
  const sc = SCRIPT[lang];
  if (!sc) return [f.la];
  return sc === 'ko' && f.koFirst ? [f.ko, f.la] : [f.la, f[sc]];
}
/* 받지 못한 글자는 원래 앱 글꼴로 (--sans 를 덮어쓰므로 변수가 아니라 이름으로 적는다) */
const BASE = '"Noto Sans KR", "Pretendard Variable", Pretendard, -apple-system, system-ui, Roboto, "Segoe UI", sans-serif';
/** CSS font-family 값 (못 받았으면 기본 글꼴로 넘어간다) */
export function stackFor(id, lang = i18nCurrent()) {
  const fam = familiesFor(id, lang);
  return fam.length ? fam.map((x) => `"${x}"`).join(', ') + ', ' + BASE : '';
}
/** 캔버스(PDF)용 — CSS 변수를 못 쓰니 기본 글꼴 이름을 이어 붙인다 */
export function canvasStack(id, lang = i18nCurrent(), fallback = 'sans-serif') {
  const fam = familiesFor(id, lang);
  return fam.length ? fam.map((x) => `"${x}"`).join(', ') + ', ' + fallback : '';
}
export const WEIGHTS = [['thin', '원래대로', 0], ['normal', '진하게', 1], ['bold', '더 진하게', 1.8]];
export function weightId() { const w = store.getSettings().fontWeight; return WEIGHTS.some((x) => x[0] === w) ? w : 'normal'; }
/** 이 글씨체를 지금 굵기로 쓸 때 둘러줄 선 두께(px). 고딕·명조(손글씨 아님)는 0 */
export function strokeFor(id, w = weightId()) {
  const f = setOf(id);
  if (!f || !f.stroke) return 0;
  const m = (WEIGHTS.find((x) => x[0] === w) || WEIGHTS[1])[2];
  return +(f.stroke * m).toFixed(3);
}
export function scaleFor(id, lang = i18nCurrent()) {
  const f = setOf(id);
  if (!f) return 1;
  return lang === 'ko' ? f.koScale : f.scale;
}

/* ── 받기 ── */
const linked = new Set();
function linkFamilies(fams) {
  const need0 = fams.filter((x) => !linked.has(x));
  if (!need0.length) return;
  need0.forEach((x) => linked.add(x));
  /* 앱 안 글꼴은 @font-face 로 (웹뷰가 앱 파일에서 바로 읽는다, 인터넷 필요 없음) */
  const loc = need0.filter((x) => LOCAL[x]);
  if (loc.length) {
    const st = document.createElement('style');
    st.dataset.diaryFont = '1';
    st.textContent = loc.map((x) => `@font-face{font-family:"${x}";src:url("${fontUrl(x)}");font-display:swap;}`).join('\n');
    document.head.append(st);
  }
  const need = need0.filter((x) => !LOCAL[x]);
  if (!need.length) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?' + need.map((x) => 'family=' + x.replace(/ /g, '+')).join('&') + '&display=swap';
  l.dataset.diaryFont = '1';
  document.head.append(l);
}

/** 글꼴을 받아 둔다 (sample 글자가 들어 있는 조각까지). 실패해도 조용히 기본 글꼴 */
export async function load(id, lang = i18nCurrent(), sample = '') {
  const fam = familiesFor(id, lang);
  if (!fam.length) return false;
  linkFamilies(fam);
  const text = sample || (lang === 'ko' ? '오늘 하루 가나다 Aa' : lang === 'ja' ? '今日 あいう Aa' : lang === 'zh' ? '今天 你好 Aa' : lang === 'th' ? 'วันนี้ Aa' : lang === 'ar' ? 'اليوم Aa' : 'Today Aa ąęłśćğşı');
  try {
    await Promise.race([
      Promise.all(fam.map((x) => document.fonts.load(`24px "${x}"`, text))),
      new Promise((r) => setTimeout(r, 6000)),
    ]);
    return fam.every((x) => document.fonts.check(`24px "${x}"`, text));
  } catch { return false; }
}

/** 지금 설정을 화면에 입힌다 (부팅 · 언어 바꿈 · 글씨체 바꿈) */
export function apply() {
  const id = currentId();
  const root = document.documentElement;
  const props = ['--diary-font', '--sans', '--font-body', '--serif', '--dscale-ui', '--dscale-txt', '--dstroke'];
  if (!id) {
    delete root.dataset.dfont;
    for (const p of props) root.style.removeProperty(p);
    return;
  }
  const stack = stackFor(id);
  const sc = scaleFor(id);
  const ui = Math.min(1.15, sc);                // 화면 전체는 조금만 (버튼·글자가 칸을 넘지 않게)
  root.dataset.dfont = id;
  root.style.setProperty('--diary-font', stack);
  root.style.setProperty('--sans', stack);
  root.style.setProperty('--font-body', stack);
  root.style.setProperty('--serif', stack);
  root.style.setProperty('--dscale-ui', String(ui));
  root.style.setProperty('--dscale-txt', (sc / ui).toFixed(3));
  root.style.setProperty('--dstroke', strokeFor(id) + 'px');
  load(id).catch(() => {});
}
