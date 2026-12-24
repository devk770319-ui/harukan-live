/* ===========================================================
   ads.js — 배너 광고 (AdMob)
   · 홈·달력·발견 화면에서만 띄운다.
     쓰기·잠금·글 보기 화면에는 절대 띄우지 않는다 — 일기 쓰고 읽는
     순간을 광고가 방해하면 이 앱의 존재 이유가 무너진다.
   · 배너는 화면 맨 아래(탭바 밑)에 붙고, 탭바와 내용은 그만큼 올라간다.
   · '하루칸 플러스'를 구매하면 adFree 메타가 켜지고 이 모듈은 잠든다.
   · 웹 브라우저에서는 아무것도 하지 않는다.
   =========================================================== */

import * as store from './store.js';
import { isNative } from './native.js';
import * as analytics from './analytics.js';

/* 실제 광고 단위. AndroidManifest.xml 의 APPLICATION_ID 와 짝이다 —
   한쪽만 바꾸면 광고가 안 나오는데 오류도 안 떠서 찾기 어렵다.
   앱 ID: ca-app-pub-2225959721715281~9622260568 */
const AD_UNIT_BANNER = 'ca-app-pub-2225959721715281/5048590736';
/* 보상형 (클로버, 2026-11-26 개발용) — 구글 공개 시험용 번호. 실제 단위는 사용자 승인 뒤 광고분석 담당이 AdMob 에 만든다 */
const AD_UNIT_REWARDED = 'ca-app-pub-2225959721715281/2423006328';   // 하루칸 클로버 보상형 (AdMob 2026-11-27 생성, 리워드 3 clover)
const REWARD_TEST = false;   // 배너와 같게: 등록된 시험 기기(S25·에뮬레이터)에는 구글이 알아서 '테스트 광고'를 준다

/* 개발용 기기. 여기 적힌 기기에는 실제 광고 대신 테스트 광고가 나온다.
   자기 앱의 진짜 광고를 누르면 '무효 트래픽'으로 AdMob 계정이 정지될 수 있다.

   ⚠ 이 해시는 앱마다 다르다. 다른 앱에서 쓰던 값을 가져다 쓰면 안 먹는다.
     (트럭러시 값 48E5EC7D… 을 넣었더니 하루칸에서는 통하지 않았다.)
   값을 얻는 법: 앱을 실행하고 logcat 에서 아래 줄을 찾는다.
     I Ads: Use RequestConfiguration.Builder().setTestDeviceIds(Arrays.asList("여기")) …
   기기를 바꾸거나 앱을 새로 만들면 다시 확인할 것. */
const TEST_DEVICES = ['E156941724EF540240C26F9B251417A6'];   // 갤럭시 S25 (SM-S931N) · 하루칸
/* 광고를 띄우는 화면.
   기준은 "일기를 쓰는 중인가" 하나다. 쓰기(write)와 잠금 화면에는 넣지 않는다.
   글을 쓰는 순간을 광고가 방해하면 이 앱을 쓸 이유가 없어지고, 키보드 바로
   윗줄은 오타로 누르기 가장 쉬운 자리라 실수 클릭 위험도 가장 크다.

   글 읽기(entry)는 넣는다 — 키보드를 쓰지 않아 실수 클릭 위험이 없고,
   지난 글을 읽는 동안은 오래 머문다.
   설정도 넣는다 — 플러스를 권하는 줄과 같은 화면에 배너가 떠 있어야
   무엇을 없애려고 돈을 내는지 눈으로 보인다. */
const SHOW_ON = new Set(['home', 'calendar', 'insights', 'plans', 'settings', 'entry', 'songs']);   // 내가 고른 음악도 훑어보는 화면 (2026-11-08)

let ready = false;        // initialize 까지 끝났나
let shown = false;        // showBanner 를 한 번이라도 불렀나
let visible = false;      // 지금 화면에 보이나
let adFree = false;
let route = '';
let locked = true;
let walled = false;       // 업데이트 안내 화면이 덮고 있나 (그 위에 배너가 뜨면 안 된다)
/* 업데이트가 필요한지 아직 모른다. 옛 버전에서 체험이 끝난 사용자가 앱을 켜면 배너를 먼저
   요청했다가 0.3초 뒤 업데이트 안내가 덮어 숨겼다 → 노출 없는 요청만 남았다 (2026-10-15 확인).
   답을 들을 때까지(최대 5초) 띄우지 않는다. */
let updKnown = false;
let typing = false;       // 입력칸에 커서가 있나 (키보드가 올라와 있다)
let lastH = 0;            // 마지막으로 확인된 배너 높이 (다시 띄울 때 여백 복원용)
let busy = Promise.resolve();   // show/hide 가 겹치지 않게 줄 세운다

/* ── 키보드가 올라오면 배너를 감춘다 ─────────────
   안드로이드는 키보드가 뜨면 화면을 줄인다. 배너는 화면 맨 아래에 붙어 있으므로
   키보드 바로 위까지 따라 올라온다. 거기는 오타로 누르기 가장 쉬운 자리다.
   AdMob 은 실수 클릭을 유발하는 배치를 금지하고, 그런 클릭이 쌓이면
   '무효 트래픽'으로 계정이 정지될 수 있다. 수익보다 잃는 게 크다.

   키보드 자체를 감지하지 않고 "입력칸에 커서가 있는가"를 본다.
   화면 크기로 재는 방법은 기기·회전·전체화면 설정에 따라 흔들리는데,
   포커스는 그런 것에 흔들리지 않고 의도와도 정확히 맞는다. */
function isTextField(node) {
  if (!node) return false;
  if (node.isContentEditable) return true;
  if (node.tagName === 'TEXTAREA') return true;
  if (node.tagName !== 'INPUT') return false;
  /* 시간·날짜·선택 칸은 키보드가 아니라 고르기 창이 뜬다 (1.6.9). 배너를 숨기면 화면이 56px 출렁여
     누른 칸이 손가락 아래에서 빠져나간다 — 그러면 고르기 창이 안 열릴 수 있다 */
  const type = (node.getAttribute('type') || 'text').toLowerCase();
  return !['time', 'date', 'datetime-local', 'month', 'week', 'checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit'].includes(type);
}

function watchKeyboard() {
  document.addEventListener('focusin', (e) => {
    if (!isTextField(e.target) || typing) return;
    typing = true;
    sync();
  });
  document.addEventListener('focusout', () => {
    // 다음 입력칸으로 옮겨가는 중일 수 있다. 한 박자 뒤에 실제 상태를 본다 —
    // 안 그러면 칸을 옮길 때마다 배너가 깜빡인다.
    setTimeout(() => {
      const now = isTextField(document.activeElement);
      if (now === typing) return;
      typing = now;
      sync();
    }, 150);
  });
}

function AdMob() { return window.Capacitor?.Plugins?.AdMob || null; }

/* ── 배너와 아래 메뉴가 겹치지 않게 (2026-11-03) ──────────────
   안드로이드 15+ 에서 광고 플러그인은 배너를 '시스템 내비게이션 바 높이'만큼 위로 띄운다.
   · WebView 가 화면 끝까지 그려지는 기기(WebView 140+, safe-area > 0): 배너는 내비게이션 바 바로 위
   · WebView 가 내비게이션 바 위에서 끝나는 기기(WebView 140 미만): 그런데도 또 띄워서 배너가 아래 메뉴를 24~48dp 가렸다
   → 실수로 광고를 누르게 되는 배치(애드몹 정책 위험). 배너가 WebView 아래 끝에서 떠 있는 만큼(bannerLift)
   아래 메뉴·여백(--ad-h)을 더 올리고, 배너 양옆·아래 빈 곳은 바탕색 띠로 덮는다(css html.has-ad::after).
   예전처럼 음수 여백으로 내리지 않는다 — 내비게이션 바(제스처 손잡이·버튼) 밑으로 광고가 들어가면 그것도 실수 클릭 자리다. */
let navTop = null;        // WebView 위 끝의 화면 위치(dp) — 첫 터치에서 잰다 (screenY - clientY)
let nativeLift = null;    // 고친 플러그인(1.8.1+)이 알려 주는 실제 값이 있으면 그것을 쓴다
let curLift = 0;
function androidMajor() { const m = /Android (\d+)/.exec(navigator.userAgent || ''); return m ? +m[1] : 0; }
/** 순수 계산 (시험용으로 분리, 2026-11-05 두 번째 신고 뒤):
    sb = safe-area(env 또는 Capacitor 값, dp) · android = 주 버전 · screenH/innerH = 화면·WebView 높이(css px) · navTop = 첫 터치로 잰 WebView 위 끝(dp, 모르면 null) · nativeLift = 고친 플러그인 값(없으면 null) */
export function computeLift({ sb = 0, android = 15, screenH = 0, innerH = 0, navTop = null, nativeLift = null } = {}) {
  const rest = Math.max(0, (screenH || innerH) - innerH);   // 상태 바 + 내비게이션 바 (0에 가까우면 WebView 가 화면 끝까지 그린다)
  if (nativeLift != null) {
    /* 고친 플러그인 값. 단 앱을 켤 때는 플러그인이 insets 가 오기 전(WebView 가 아직 내비게이션 바 위에서 끝날 때) 재서 0 을 보내고,
       그 뒤 Capacitor 가 화면 끝까지로 바꾸면 배너는 실제로 safe-area 만큼 떠 있는데 값은 0 인 채다 (S25 세 번째 신고 2026-11-05, 실측:
       배너 709~765dp, 아래 메뉴 끝 722 → 13dp 격침, 플러그인 값 0, env 15). 화면 끝까지 그리는 상태에서는 safe-area 보다 작을 수 없다 */
    return Math.max(0, nativeLift, rest < 40 && sb > 0 ? Math.round(sb) : 0);
  }
  if (sb > 0) return Math.round(sb);         // 화면 끝까지 그려짐 — 배너는 내비게이션 바(=safe-area) 위
  if (android < 15) return 0;                // 14 이하: 플러그인이 띄우지 않는다
  /* WebView 가 거의 화면 전체인데(edge-to-edge) safe-area 가 아직 0 → 값이 '아직 안 온 것'이다. 이때 예전 식 rest - navTop 은
     0 이 되어 배너가 아래 메뉴를 내비게이션 바만큼 가렸다 (S25 두 번째 신고 2026-11-05 — 잠금 화면을 눌러 navTop 이 잡힌 뒤 홈이 뜨는 경우).
     navTop 과 상관없이 가장 큰 내비게이션 바(3버튼 48)로 띄운다 — 겹침보다 틈이 낫고, safe-area 가 오면 바로 그 값으로 바뀐다 */
  if (rest < 40) return 48;
  /* WebView 가 내비게이션 바 위에서 끝남: 플러그인이 띄운 높이 = 내비게이션 바 = rest - 상태 바(navTop) */
  if (navTop == null) return Math.max(24, Math.min(48, Math.round(rest - 24)));
  return Math.max(0, Math.min(64, Math.round(rest - navTop)));
}
export function bannerLift(sb = safeBottom()) {
  const vh = window.visualViewport?.height || window.innerHeight;
  return computeLift({ sb, android: androidMajor(), screenH: screen.height || vh, innerH: vh, navTop, nativeLift });
}
function watchNavTop() {
  const f = (e) => {
    const t = e.touches?.[0] || e;
    if (typeof t?.screenY !== 'number' || typeof t?.clientY !== 'number') return;
    const v = Math.max(0, t.screenY - t.clientY);
    if (navTop == null || Math.abs(v - navTop) > 0.5) { navTop = v; if (lastH && visible) setPad(lastH); }
  };
  window.addEventListener('pointerdown', f, { capture: true, passive: true });
  window.addEventListener('resize', repad);
  window.visualViewport?.addEventListener('resize', repad);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) settle(); });
  /* safe-area 가 늦게 잡혀도 다시 잰다 (2026-11-05) — env() 값이 바뀌어도 resize 는 안 온다.
     ① env(safe-area-inset-bottom) 높이의 숨은 막대를 ResizeObserver 로 지켜본다
     ② Capacitor 가 넣는 --safe-area-inset-bottom 값이 바뀌면 다시 잰다 (값이 바뀔 때만 — setPad 가 바꾸는 --ad-h 로 되돌아 돌지 않게) */
  try {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:1px;height:env(safe-area-inset-bottom,0px);pointer-events:none;visibility:hidden;';
    document.body.append(probe);
    if (typeof ResizeObserver === 'function') new ResizeObserver(repad).observe(probe);
  } catch { /* */ }
  try {
    let lastCap = capSafe();
    new MutationObserver(() => { const v = capSafe(); if (v !== lastCap) { lastCap = v; repad(); } })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  } catch { /* */ }
}
function repad() { if (lastH && visible) setPad(lastH); }
/** 배너를 띄우거나 크기가 바뀐 뒤 화면이 자리 잡을 때까지 몇 번 더 잰다 (안전 영역·WebView 크기가 늦게 바뀌는 기기) */
let settleT = [];
function settle() {
  settleT.forEach(clearTimeout);
  /* 0.5초마다 10초, 그 뒤 5초마다 1분 — safe-area·WebView 크기가 언제 바뀌어도 놓치지 않게 (2026-11-05 두 번째 신고) */
  const times = []; for (let ms = 300; ms <= 10000; ms += 500) times.push(ms); for (let ms = 15000; ms <= 60000; ms += 5000) times.push(ms);
  settleT = times.map((ms) => setTimeout(repad, ms));
  settleT.push(setTimeout(() => { if (visible && lastH && !liftLogged) { liftLogged = true; try { analytics.design('ads:lift:' + Math.round(curLift)); } catch { /* */ } } }, 5200));
}
let liftLogged = false;
/** Capacitor SystemBars 가 넣어 주는 값 (WebView 140 미만에서도 들어온다, 0 일 수 있음) */
function capSafe() { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom')); return Number.isFinite(v) ? Math.round(v) : 0; }

function setPad(px) {
  curLift = px > 0 ? bannerLift() : 0;
  const h = Math.max(0, Math.ceil(px + curLift + (px > 0 ? 2 : 0)));   // 2dp 틈 — WebView 크기 반올림으로 1~2px 이라도 겹치지 않게
  document.documentElement.style.setProperty('--ad-h', `${h}px`);
  // 배너가 떠 있는 동안 탭바는 배너 위에 앉는다 — 제스처 바 몫의 여백은 css 에서 접는다
  document.documentElement.classList.toggle('has-ad', h > 0);
}

/** 제스처 바 높이 (css px = dp). env() 는 계산된 값으로 못 읽어서 실측한다. */
function cssSafeIfFull() {
  const vh = window.visualViewport?.height || window.innerHeight;
  if ((screen.height || vh) - vh > 40) return 0;   // WebView 가 내비게이션 바 위에서 끝남 — Capacitor 값은 쓰지 않는다
  return capSafe();
}
function safeBottom() {
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:1px;height:env(safe-area-inset-bottom,0px);';
  document.body.append(p);
  const h = p.getBoundingClientRect().height;
  p.remove();
  /* WebView 가 화면 끝까지 그릴 때만 Capacitor 값과 env() 가 같은 뜻이다 — env 가 아직 0 이고 Capacitor 값이 먼저 왔으면 그것을 쓴다 */
  return Math.max(Math.round(h), cssSafeIfFull());
}

/* 체험 중에는 배너를 아예 띄우지 않는다.
   plus.js 를 정적으로 가져오면 ads → plus → ads 로 import 가 맞물리므로
   app.js 가 setTrial 로 알려준다.

   ⚠ 첫 값은 null(아직 모름)이다. false 로 두면 안 된다.
     예전에는 false 로 시작했는데, 앱을 켤 때 AdMob 초기화가 app.js 의
     syncTrial() 보다 먼저 끝나면 "체험 아님"으로 읽혀 showBanner(광고 요청)가
     나가고, 곧바로 setTrial(true) 가 숨겼다. 화면에는 안 보였지만 AdMob 에는
     요청만 쌓였다 (2026-10-11 하루칸 배너: 요청 6 · 일치율 100% · 노출 0).
     모르는 동안에는 띄우지 않는 쪽이 맞다. */
let trial = null;

/** app.js 가 체험 상태를 알려준다. 체험이 아님이 확인되거나 체험이 끝나면 그 자리에서 배너가 붙는다. */
export function setTrial(v) {
  const was = trial;
  trial = !!v;
  if (trial) {
    if (was !== true) { visible = false; setPad(0); queue(hide); }
  } else if (was !== false) {
    sync();                           // 체험이 방금 끝났거나, 체험 대상이 아님이 방금 확인됐다
  }
}

/* show/hide 는 반드시 한 줄로 세운다. 줄 밖에서 hide 를 부르면
   아직 진행 중인 show 와 순서가 뒤엉킨다. */
function queue(fn) {
  busy = busy.then(fn).catch((e) => console.error('광고', e));
}

/* 네이티브 호출은 안 끝날 수도 있다(앱이 백그라운드로 내려갈 때 등). 하나가 매달리면
   줄 전체가 멈춰서 숨기기·여백 되돌리기가 영영 안 일어난다 — 길어도 6초만 기다린다 */
function bridge(p, ms = 6000) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('ad-bridge-timeout')), ms))]);
}

let failN = 0;   // 연달아 못 받은 횟수 (보이면 0)
export async function init() {
  const ad = AdMob();
  if (!isNative() || !ad) return;
  adFree = await store.metaGet('adFree', false);
  if (adFree) return;

  try {
    // 배너 크기는 기기마다 다르다(적응형). 실제로 잡힌 높이만큼 화면을 밀어올린다.
    // 플러그인은 dp 로 보내고, WebView 에서 dp = css px 라 그대로 쓴다.
    /* 여백은 플러그인이 알려주는 '실제 배너 크기'로만 정한다 (1.6.5).
       크기 0 은 배너가 없다는 뜻이다 — 숨김·제거·로드 실패 때 플러그인이 0 을 보낸다. */
    watchNavTop();
    ad.addListener('bannerAdSizeChanged', (s) => {
      const h = s?.height || 0;
      if (typeof s?.liftBottom === 'number') nativeLift = Math.max(0, s.liftBottom);   // 고친 플러그인(1.8.1+)
      if (h) lastH = h;
      setPad(visible ? h : 0);
      if (visible && h) settle();
    });
    /* 광고 4단계 (익명 통계): offer = 배너를 띄우려 함(show), done = 노출, click = 눌러서 열림, fail = 못 받음.
       어느 화면이었는지(route)를 자리 이름으로 붙인다 */
    /* 로드 실패 — 플러그인은 이때 배너를 통째로 부수고 없앤다(처음 로드든 60초마다의 새로고침이든).
       예전엔 그걸 모르고 다음에 resumeBanner(할 게 없어 아무 일도 안 함)를 부른 뒤 기억해 둔 높이로
       여백을 되살렸다 → 배너는 없는데 아래 메뉴만 떠 있었다 (1.6.4 사용자 신고, 실기기 재현).
       이제는 '배너 없음'으로 적어 두고, 다음에 보여줄 때 새로 만든다. */
    ad.addListener('bannerAdFailedToLoad', () => {
      shown = false; lastH = 0; setPad(0);
      analytics.ad('banner', route, 'fail');
      /* 다시 시도: 처음 실패는 30초 뒤, 그 뒤로는 1분 뒤 (바로 재요청하면 실패가 쌓인다, 2026-11-07 첫 화면 빈 배너 줄이기) */
      if (visible) { visible = false; failN++; setTimeout(sync, failN === 1 ? 30000 : 60000); }
    });
    ad.addListener('bannerAdImpression', () => { failN = 0; analytics.ad('banner', route, 'done'); });
    ad.addListener('bannerAdOpened', () => analytics.ad('banner', route, 'click'));
    /* 등록한 기기에만 테스트 광고를 내보낸다. 그 외 사용자에게는 실제 광고가 나간다.
       initializeForTesting 을 켜야 testingDevices 목록이 실제로 적용된다. */
    /* 첫 화면 배너가 안 나오던 것 (2026-11-07 사용자 신고 '처음 화면에서 아래 배너를 못 불러오는 경우가 종종'):
       내려받기 패치를 적용하거나 되돌리면 앱은 그대로인 채 웹 화면만 다시 열린다. 이때 네이티브 배너는 앞 화면이 숨긴 채(GONE·멈춤) 남아 있고,
       새 화면의 showBanner 는 그 배너에 광고만 다시 불러 숨긴 채로 둔다(플러그인 updateExistingAdView) → 배너 없이 여백만 생기거나 안 보인다.
       화면이 열릴 때 남아 있는 배너를 먼저 치우고 새로 만든다 (없으면 아무 일도 안 함) */
    try { await bridge(ad.removeBanner(), 2000); await new Promise((r) => setTimeout(r, 300)); } catch { /* */ }
    await ad.initialize({ testingDevices: TEST_DEVICES, initializeForTesting: true });
    ready = true;
    setTimeout(onUpdateKnown, 5000);    // 업데이트 확인이 답을 못 받아도 5초 뒤에는 띄운다
    watchKeyboard();
    sync();
  } catch (e) {
    console.error('광고 초기화 실패', e);
  }
}

/** 화면이 바뀔 때마다 app.js 가 불러준다 */
export function onRoute(name) { route = name; sync(); repad(); settle(); }   // 화면을 옮길 때마다 띄우는 높이를 다시 잰다 (2026-11-05)
/** 잠금 화면이 뜨고 사라질 때 */
export function onLock(v) { locked = v; sync(); }
/** 사진 크게 보기 중에는 배너를 내린다 (2026-11-06) — 잠금처럼 다룬다 */
let viewing = false;
export function onPhotoView(v) { viewing = !!v; sync(); }
/** 업데이트 안내 화면이 뜨고 사라질 때. 배너는 네이티브 뷰라 웹 화면 위를 덮는다 */
export function onUpdateWall(v) { walled = v; sync(); }
/** 업데이트 확인이 끝났을 때 (필요하면 안내 화면을 먼저 띄운 뒤에) app.js 가 부른다 */
export function onUpdateKnown() { if (updKnown) return; updKnown = true; sync(); }

/* 클로버 10개로 '플러스 기능 전부'를 연 24시간 동안은 배너도 없다 (2026-11-26 사용자 '클로버를 적용했는데 왜 배너가 안 사라져', 개발용).
   기능 하나만 연 경우(클로버 2개)는 배너가 그대로다 */
/* 2월 말까지 무료 (2026-12-21): 무료 사용자 배너도 그 기간 동안 끈다. 플러스·체험은 원래 배너가 없으니 끝 시각만 받는다 */
let passUntil = 0, passT = null;
const passOn = () => passUntil > Date.now();
export function setFreePass(until) {
  passUntil = +until || 0;
  clearTimeout(passT);
  if (passOn()) {
    if (visible) { visible = false; setPad(0); queue(hide); }
    passT = setTimeout(() => { passUntil = 0; sync(); }, Math.min(passUntil - Date.now() + 500, 2000000000));
  } else sync();
}
let cloverAllUntil = 0, cloverT = null;
const cloverAllOn = () => cloverAllUntil > Date.now();
export function setCloverAll(until) {
  cloverAllUntil = +until || 0;
  clearTimeout(cloverT);
  if (cloverAllOn()) {
    if (visible) { visible = false; setPad(0); queue(hide); }
    cloverT = setTimeout(() => { cloverAllUntil = 0; sync(); }, Math.min(cloverAllUntil - Date.now() + 500, 2000000000));
  } else sync();
}
function sync() {
  if (!ready || adFree || sub || trial !== false || !updKnown || cloverAllOn() || passOn()) return;   // 체험 중이거나, 체험·업데이트 여부를 아직 모르면 띄우지 않는다
  const want = !locked && !walled && !typing && !viewing && SHOW_ON.has(route);
  if (want === visible) return;
  visible = want;
  // 연달아 화면을 넘겨도 브리지 호출이 순서대로 가게 한다
  queue(want ? show : hide);
}

async function show() {
  const ad = AdMob();
  if (!ad) return;
  analytics.ad('banner', route, 'offer');
  if (!shown) {
    shown = true;
    // 안드로이드 15+ 에서 플러그인이 제스처 바 높이만큼 배너를 위로 띄운다 (구글 지침).
    // 화면 맨 아래에 딱 붙이고 싶으므로 그만큼 음수 여백으로 상쇄한다.
    // 단 3버튼 내비게이션(≈48dp)은 진짜 버튼이 가려지므로 상쇄하지 않는다 — 제스처(≈24dp)만.
    const sb = safeBottom();
    await bridge(ad.showBanner({
      adId: AD_UNIT_BANNER,
      adSize: 'ADAPTIVE_BANNER',   // 작은(적응형) 배너로 되돌림 (2026-11-05 사용자: '배너는 원래대로 작은 배너로'). 11/03~ 큰 배너 LARGE_BANNER
      position: 'BOTTOM_CENTER',
      /* 2026-11-03: 음수 여백으로 내비게이션 바 밑까지 내리지 않는다 — 배너는 늘 내비게이션 바 위, 아래 메뉴는 bannerLift 만큼 더 위.
         안드로이드 14 이하에서 화면 끝까지 그려지는 기기는 플러그인이 안 띄우므로 직접 올린다 */
      margin: androidMajor() < 15 && sb > 0 ? sb : 0,
      /* false 여야 실제 광고가 나간다. 개발 기기는 위 testingDevices 로 걸러진다 —
         여기를 true 로 두면 모든 사용자에게 테스트 광고가 나가고 수익이 0 이 된다. */
      isTesting: false,
    }));
  } else {
    /* resumeBanner 는 배너가 있을 때만 다시 보이고 실제 크기 이벤트를 보낸다 — 여백은 그 이벤트가 정한다.
       배너가 없으면(플러그인이 치웠으면) 아무 일도 안 하고 끝난다. 예전처럼 기억해 둔 높이를 돌려놓으면
       배너 없이 메뉴만 떠 있게 된다. */
    await bridge(ad.resumeBanner());
  }
}

async function hide() {
  const ad = AdMob();
  if (!ad) return;
  setPad(0);
  if (!shown) return;
  try { await bridge(ad.hideBanner()); }
  catch (e) {
    // "never shown" — 플러그인 쪽에서 이미 배너가 없어졌다. 다음에는 새로 만든다
    if (/never shown/i.test(e?.message || '')) shown = false;
    else throw e;
  }
}

/**
 * '광고 없이 쓰기' 구매가 완료되면 부른다 (Play 결제 붙일 때 연결).
 * 즉시 배너를 없애고 다시는 켜지 않는다.
 */
export async function setAdFree(v) {
  adFree = !!v;
  await store.metaSet('adFree', adFree);
  if (adFree) {
    visible = false;
    setPad(0);
    try { await AdMob()?.removeBanner(); } catch { /* 없으면 그만 */ }
  } else {
    sync();
  }
}

export function isAdFree() { return adFree; }

/* ── 하루칸 플러스 월 이용권 (정기 결제, 2026-11-03 사용자 결정) ──────────
   평생 이용권(adFree)과 따로 둔다 — 월 이용권이 끝나도 평생 구매자는 절대 건드리지 않는다.
   결제 모듈이 Play 보유 상태(서명 확인)를 볼 때마다 setSub 로 알려 준다. 앱을 켤 때는 마지막으로 확인한 값을 먼저 쓰되,
   마지막 확인에서 40일이 지나면(오래 오프라인) 꺼진 것으로 본다 */
let sub = false;
const SUB_STALE = 40 * 86400000;
/* 오프라인 이용 기한 (2026-11-13 사용자: '해지하고 인터넷 없이 쓰면 계속 쓰게 된다 — 기간 만료를 함께 넣어 오프라인에서도 원래대로').
   Play 에서 서명이 맞는 보유를 확인할 때마다, 서명된 구매 시각(또는 이 기기에서 산 첫 결제일)에서 한 달씩 센 '이번 결제 기간 끝'을 적어 둔다.
   해지한 사람(자동 갱신 꺼짐)은 그 끝에서 바로, 갱신 중인 사람은 결제 실패 유예를 생각해 7일 뒤에 꺼진다.
   인터넷에 다시 연결되면 Play 확인이 우선이라 실제로 갱신된 사람은 곧바로 다시 켜진다. 기록(일기·고른 배경)은 지우지 않는다 */
const DAY = 864e5, SLACK = 6 * 3600e3, K_SEEN = 'hk.seenMax';
function addMonths(ms, n) {
  const d = new Date(ms), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));   // 31일 → 그 달 마지막 날 (Play 와 같음)
  return d.getTime();
}
export function subUntil(info, now = Date.now()) {
  const pt = +info?.purchaseTime || 0;
  /* 1년 이용권(2026-11-16): 12달씩. 월에서 바꾼 사람은 바뀌는 날(planFrom)이 기준 — 그날까지는 이미 결제한 달 */
  const yearly = info?.plan === 'yearly';
  const step = yearly ? 12 : 1;
  let anchor = yearly && +info?.planFrom ? +info.planFrom : (+info?.firstChargeAt || 0);
  const far = yearly && +info?.planFrom ? Infinity : yearly ? 400 * DAY : 62 * DAY;
  if (pt && (!anchor || anchor < pt - DAY || anchor > pt + far)) anchor = pt;      // 다른 기기에서 샀거나 옛 주문 기록이면 서명된 구매 시각
  if (!anchor) return 0;
  /* 2026-11-21 점검: 첫 결제일이 아직 오지 않았으면(체험 중 구매) 결제할 한 기간까지 — 예전엔 첫 결제일 + 7일.
     단 체험 중에 해지했으면(renewing false) 결제가 없으니 체험이 끝나는 날(첫 결제일)까지 — rt_suboffline 이 잡음 */
  let end = info?.renewing === false && anchor > now ? anchor : addMonths(anchor, step);
  for (let i = 2; i < 600 && end <= now; i++) end = addMonths(anchor, i * step);
  return end + (info?.renewing === false ? SLACK : 7 * DAY);
}
function seenMax(now) {
  let m = 0; try { m = +localStorage.getItem(K_SEEN) || 0; } catch { /* */ }
  if (now > m) try { localStorage.setItem(K_SEEN, String(now)); } catch { /* */ }
  return m;
}
export function subValid(s, now = Date.now()) {
  if (!s || !s.active) return false;
  const m = seenMax(now);
  if (m && now < m - SLACK) return false;                          // 폰 시계를 뒤로 돌렸다
  if (s.checkedAt && now < s.checkedAt - SLACK) return false;
  if (now - (s.checkedAt || 0) >= SUB_STALE) return false;          // 40일 넘게 확인 못 함
  if (s.until && now >= s.until) return false;                     // 결제 기간 끝
  return true;
}
export function isSub() { return sub; }
/* 정기 이용권 기록 (plan: 'monthly'|'yearly', planFrom: 1년으로 바뀌는 날) — 화면이 바로 읽게 들고 있는다 */
let subRec = null;
export function subRecNow() { return subRec; }
export async function setSub(v, info = {}) {
  const was = sub;
  sub = !!v;
  const prev = (await store.metaGet('plusSub', null)) || {};
  const now = Date.now();
  const rec = { ...prev, ...info, active: sub, checkedAt: now };
  rec.until = sub ? subUntil(rec, now) : 0;
  if (sub) try { localStorage.setItem(K_SEEN, String(now)); } catch { /* */ }   // Play 가 확인해 줬다 — 시계 기준도 새로
  await store.metaSet('plusSub', rec); subRec = rec;
  if (sub) { visible = false; setPad(0); try { await AdMob()?.hideBanner(); } catch { /* 없으면 그만 */ } }
  else sync();
  return was !== sub;
}
export async function subInfo() { return (await store.metaGet('plusSub', null)) || null; }
/** 월 → 1년으로 바꿨다 (구글 결제창이 끝난 뒤). from = 바뀌는 날(지금 달이 끝나는 날) */
export async function setSubPlan(plan, from = 0) {
  const prev = (await store.metaGet('plusSub', null)) || {};
  const rec = { ...prev, plan, planFrom: from || 0 };
  if (prev.active) rec.until = subUntil(rec);
  await store.metaSet('plusSub', rec); subRec = rec;
  return rec;
}
async function loadSub() {
  const s = await store.metaGet('plusSub', null);
  subRec = s; sub = subValid(s);
  return sub;
}
/** 켜 둔 채(또는 오프라인으로) 이용 기한이 지났으면 무료로 돌린다. 바뀌었으면 true */
export async function expireIfDue() {
  if (!sub) return false;
  if (subValid(await store.metaGet('plusSub', null))) return false;
  await setSub(false);
  try { (await import('./analytics.js')).design('plus:sub:offline_expired'); } catch { /* */ }
  return true;
}

/* 부팅 맨 앞에서 플러스 여부만 먼저 읽는다 (1.5.0).
   init() 은 광고 플러그인을 기다리느라 늦게 끝나고 기다려 주지도 않는다. 그 사이 배경 꾸미기가
   '플러스 아님'으로 보고 기본 배경을 그렸다가 바뀌는 일을 막는다. */
export async function loadAdFree() {
  if (!adFree) adFree = !!(await store.metaGet('adFree', false));
  await loadSub();
  return adFree;
}

/** 보상형 광고 (클로버). 끝까지 보면(onRewardedVideoAdReward) 바로 onReward 를 부른다 — 창을 닫기 전에 앱이 꺼져도 받게.
 *  @returns {'ok'|'closed'|'error'|'unavailable'} */
export async function showRewarded(onReward) {
  const ad = AdMob();
  if (!ad?.prepareRewardVideoAd || !ad?.showRewardVideoAd) return 'unavailable';
  try { if (!ready) await init(); } catch { /* 배너 준비가 안 돼도 보상형은 해 본다 */ }
  let got = false; const hs = [];
  const on = async (ev, fn) => { try { hs.push(await ad.addListener(ev, fn)); } catch { /* */ } };
  try {
    let endR; const end = new Promise((r) => { endR = r; });
    await on('onRewardedVideoAdReward', async () => { if (got) return; got = true; try { await onReward?.(); } catch { /* */ } });
    await on('onRewardedVideoAdDismissed', () => endR('dismissed'));
    await on('onRewardedVideoAdFailedToShow', () => endR('error'));
    await on('onRewardedVideoAdFailedToLoad', () => endR('error'));
    await ad.prepareRewardVideoAd({ adId: AD_UNIT_REWARDED, isTesting: REWARD_TEST });
    window.__hkOutAt = Date.now();   // 앱이 일부러 띄운 바깥 화면 — 돌아와도 다시 잠그지 않는다 (가상 폰 점검 2026-11-26: 광고 뒤 PIN 을 또 물었다)
    ad.showRewardVideoAd().then(() => { if (!got) { got = true; Promise.resolve(onReward?.()).catch(() => {}); } }).catch(() => endR('error'));
    const r = await Promise.race([end, new Promise((z) => setTimeout(() => z('timeout'), 180000))]);
    await new Promise((z) => setTimeout(z, 300));                  // 보상 알림이 닫힘보다 늦게 올 때
    return got ? 'ok' : (r === 'dismissed' ? 'closed' : 'error');
  } catch { return got ? 'ok' : 'error'; } finally { hs.forEach((h) => { try { h?.remove?.(); } catch { /* */ } }); }
}
