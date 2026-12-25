/* ===========================================================
   newbadge.js — 새 기능 NEW 표시 (1.7.8, 사용자 요청 2026-10-26)

   "신규 기능을 사용자가 사용하지 않은 경우에는 NEW 를 계속 노출" —
   기능마다 한 번이라도 '쓰면' 그 기능의 NEW 가 모두 사라진다. 안 쓰면 계속 남는다.
   기록: settings.featureUsed = { map: 시각, place: 시각, … } (이 폰에만)

   붙는 자리
    map      발견 탭 · 발견의 '내가 일기 쓴 곳' 카드          → 지도 화면을 열면
    place    설정 탭 · 설정 '일기 쓴 장소 기록' · 쓰기 '+ 장소' → 장소를 한 번 남기면
    font     설정 탭 · 설정 '글씨체'                          → 글씨체 고르기 창을 열면
    cheer    쓰기 스티커 버튼 · 스티커 서랍의 캐릭터 탭         → 위로 스티커 탭을 열면
    song     쓰기 음표 버튼 (오늘의 노래, 1.7.9)                → 노래를 한 번 넣으면
    voice    쓰기 마이크 버튼                                 → 음성 입력을 한 번 하면
    collage  사진 추가 창의 '사진 묶음'                        → 사진 묶음을 만들면
    capsule  홈 '미래의 나에게 편지 쓰기'                       → 편지 쓰기 화면을 열면
    pdfDesign 설정 'PDF로 내보내기'                            → PDF 화면을 열면
    habit    알림 탭 · 펼침 메뉴 '습관' (패치 13)                  → 습관 화면을 열면
    textbox  쓰기 스티커 버튼 · 스티커 서랍 '＋ 글자 상자'        → 글자 상자를 한 번 붙이면
    fairy    설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '동화' 칸 (2026-11-01) → 동화 테마를 입혀 보거나 아이콘을 고르면
    season   설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '사계절' 칸 (2026-11-02) → 사계절 테마를 입혀 보면
    lovely   설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '러블리·아늑한 그림·고양이' 칸 (2026-11-04) → 새 테마 6종 중 하나를 입혀 보면
    tabicons 설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '아래 탭 아이콘' 칸 (2026-11-04) → 아이콘 모양을 한 번 고르면
    recovery 설정 '복구 코드' (잠금을 켠 사람만 보임)            → 복구 코드를 만들면
    backup   설정 탭 · 설정 '백업·복원' (2026-11-05)              → 백업·복원 화면을 열면
    letter   홈 '편지 쓰기' 카드 (2026-11-05, 친구에게 편지 무료)   → 기간형: 처음 보인 날부터 3일 동안 늘 보인다 (열어 봐도 안 사라짐, 사용자 2026-11-05 '설치 후 3일간')
    widget   설정 '홈 화면 위젯' (1.8.4, 위젯이 든 앱에서만 보임)        → 위젯 고르기 창을 열면
    flower   설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '꽃과 하늘' 칸 (2026-11-12) → 꽃과 하늘 배경을 입혀 보면
    felt     설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '아래 탭 아이콘' 칸 (2026-11-12) → 펠트 아이콘을 한 번 고르면
    tabart   설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '아래 탭 아이콘' 칸 (2026-11-28, 꽃 정원·카페·밤하늘 별·바다) → 그중 하나를 한 번 고르면
    attend   설정 탭 · 설정 '학교·학원 출석관리' · 알림 탭 펼침 '출석관리' (패치 94, 2026-11-23) → 출석관리를 켜거나 열면
    help     홈 ⋮(더보기) 버튼 (패치 94)                                 → 더보기 메뉴나 도움말을 열면
    mysticker 쓰기 스티커 버튼 · 스티커 서랍 '내 스티커' 탭 (패치 94)       → 내 스티커 탭을 열거나 하나 만들면
    xmas     설정 탭 · 설정 '배경 꾸미기' · 꾸미기 '아늑한 그림' 칸 (패치 98, 크리스마스 무료) → 크리스마스 배경이나 아이콘을 한 번 고르면
    routine  발견 탭 · 발견 '이번 주 나의 생활' (패치 96, 2026-11-24) → 칸을 한 번 누르면
    sentdel  편지 '보낸 편지함' (패치 94, 보낸 편지 지우기)              → 보낸 편지함을 열면
    songrange 아래 쓰기(+) 단추 · 쓰기 음표 버튼 · 노래 카드 [구간 고르기] (2026-11-27) → 구간 고르기 창을 열면
    (아래 쓰기(+) 단추는 draw·songrange 중 하나라도 새것이면 NEW — 사용자 2026-11-27 '첫 메뉴에도 NEW')
    bucket   발견 탭 · 발견 '버킷리스트·디데이' 카드 (2026-11-27)       → 화면을 열면
    draw     쓰기 사진 버튼 · 사진 추가 창 '그림 그리기' (2026-11-27)        → 그리기 창을 열면
    font2    설정 탭 · 설정 '글씨체' · 글씨체 창의 새 글꼴 4개 (2026-12-05, 메이플스토리·아네모네·송송체·나눔고딕) → 글씨체 창을 열면
    recallbig 홈 되새김 '한 달 전' 큰 카드 이름표 옆 (2026-12-05) → 카드를 누르거나 음표 단추를 누르면
    memories 홈 되새김 추억 카드 이름표 옆 (2026-12-06) → 추억 보기를 열거나 음표 단추를 누르면
    todayart 홈 '오늘의 한 칸' 이름표 옆 (패치 109, 2026-12-06) → 기간형: 처음 보인 날부터 3일
    hometodo 홈 '할 일 | 습관' 카드 탭 줄 끝 (패치 110, 2026-12-06) → 기간형: 처음 보인 날부터 3일
    autolock 설정 '자동 잠금' (잠금을 켠 사람만 보임, 2026-11-05 '바로' 잠금 강조) → 자동 잠금 창을 열면
    homeedit (2026-12-07 홈 화면 관리) → 2026-12-09 사용자 '조용히 패치(공지도 NEW도 없이)'로 NEW 표시 안 함. 기록(used)만 남김
    memokan  설정 '메모칸 혜택' (하루칸 체험·플러스 사용자만 보임, 패치 114 2026-12-11) → 메모칸 혜택 창을 열면
    mkplus   설정 '하루칸 플러스' 줄 · 플러스 화면 메모칸 카드·'메모칸 플러스 혜택' 줄 (패치 118, 2026-12-14) → 기간형: 처음 보인 날부터 3일
    cloverweek 설정 '클로버' (클로버 대상인 무료 사용자만 보임, 2026-12-11 일주일 열기) → 클로버 창을 열면
    freepass 설정 '하루칸 플러스' 줄 (패치 121, 2월 말까지 무료 중인 사람만) → 기간형: 처음 보인 날부터 3일
    sync     설정 '백업·복원' 줄 · 백업·복원 화면 '구글 드라이브로 맞추기' (패치 120, 2026-12-15 폰 동기화) → 백업·복원 화면을 열면 (드라이브가 든 앱 1.8.1+ 만)
    (설정 묶음 줄은 안에 NEW 가 하나라도 있으면 NEW — views/settings.js layout)
   글자는 모든 언어에서 'NEW' 그대로.
   =========================================================== */
import * as store from './store.js';

const used0 = () => store.getSettings().featureUsed || {};

/* 기간형 NEW (2026-11-05): 키마다 며칠 동안 보일지. 처음 isNew 를 물은 시각을 settings.featureSeen[id] 에 적고,
   그때부터 days 일이 지나면 사라진다. 열어 봐도(used) 기간 안에는 계속 보인다 */
export const DAYS = { freepass: 3, letter: 3, todayart: 3, hometodo: 3, mkplus: 3, adconsent: 3, mkai: 3, mkdue: 3 };   /* mkdue: 메모칸 혜택 1/10 기한(패치 120) — 3일 */   /* mkai: 메모칸 혜택 AI·할 일·명함첩 문구(패치 119) — 3일 */   /* adconsent: 한국 '혜택 알림 받기(광고성 정보)' 줄(패치 119) — 3일 */   /* mkplus: 플러스 화면 메모칸 강조(패치 118) — 처음 보인 날부터 3일 */   /* todayart: 오늘의 한 칸 그림(패치 109) — 그림이라 누를 곳이 없어 3일 동안만 */
const seen0 = () => store.getSettings().featureSeen || {};
function timedNew(id) {
  const days = DAYS[id];
  if (!days) return null;
  const seen = seen0();
  let at = seen[id];
  if (!at) {
    at = Date.now();
    store.saveSettings({ featureSeen: { ...seen, [id]: at } }, { silent: true }).catch(() => {});
  }
  return Date.now() - at < days * 864e5;
}

function nativeApp() { try { return !!window.Capacitor?.isNativePlatform?.(); } catch { return false; } }

export function isNew(id) {
  const s = store.getSettings();
  if (id === 'font' && s.diaryFontSeen) return false;              // 1.7.6 의 글씨체 NEW 를 이미 지운 사람
  if (id === 'place' && s.placeAuto) return false;                  // 이미 켠 사람
  if ((id === 'place' || id === 'voice') && !nativeApp()) return false;   // 앱에서만 되는 기능
  if (id === 'sync' && !window.Capacitor?.Plugins?.BackupDest?.driveFiles) return false;   // 목록이 제대로 오는 앱(1.9.2+)에서만
  const timed = timedNew(id);
  if (timed !== null) return timed;                                  // 기간형은 쓴 적과 관계없이 기간으로만
  return !used0()[id];
}

/** 그 기능을 썼다 — NEW 를 모두 지운다 */
export function used(id) {
  if (!used0()[id]) {
    store.saveSettings({ featureUsed: { ...used0(), [id]: Date.now() } }, { silent: true }).catch(() => {});
  }
  if (DAYS[id]) { paintTabs(); return; }                             // 기간형은 써도 기간이 끝날 때까지 남는다
  for (const n of document.querySelectorAll(`[data-new="${id}"]`)) {
    n.parentElement?.classList.remove('has-new');
    n.remove();
  }
  paintTabs();
}

/** 버튼 모서리의 작은 NEW (아이콘 버튼용) */
export function corner(btn, id) {
  if (btn && isNew(id) && !btn.querySelector(`[data-new="${id}"]`)) {
    btn.classList.add('has-new');
    const s = document.createElement('span');
    s.className = 'new-badge';
    s.dataset.new = id;
    s.setAttribute('aria-hidden', 'true');
    s.textContent = 'NEW';
    btn.append(s);
  }
  return btn;
}

/** 글 옆에 붙는 NEW 알약 (HTML) */
export function pill(id) {
  return isNew(id) ? `<span class="new-pill" data-new="${id}" aria-hidden="true">NEW</span>` : '';
}

/* 아래 탭: 그 탭 안에 아직 안 써 본 새 기능이 있으면 NEW */
const TAB = { '#tabWrite': ['draw', 'songrange'], insights: ['map', 'routine', 'bucket'], settings: ['font', 'font2', 'place', 'fairy', 'season', 'lovely', 'tabicons', 'flower', 'felt', 'tabart', 'backup', 'attend', 'xmas', 'memokan', 'cloverweek', 'mkplus', 'adconsent', 'mkai', 'mkdue', 'sync'], plans: ['habit'] };
/* 그 줄이 보이는 사람에게만 탭 NEW (패치 114): 메모칸 혜택은 체험·플러스만, 클로버는 체험 끝난 무료만 — app.js 가 조건을 알려 준다 */
const WHEN = {};
export function when(id, fn) { WHEN[id] = fn; }
const shown = (id) => { try { return !WHEN[id] || !!WHEN[id](); } catch { return false; } };
export function paintTabs() {
  for (const [tab, ids] of Object.entries(TAB)) {
    const a = document.querySelector(tab.startsWith('#') ? tab : `.tab[data-tab="${tab}"]`);   // '#tabWrite' = 아래 쓰기(+) 단추
    if (!a) continue;
    const want = ids.some((id) => isNew(id) && shown(id));
    const has = a.querySelector('.tab-new');
    if (want && !has) {
      a.classList.add('has-new');
      const s = document.createElement('span');
      s.className = 'new-badge tab-new';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = 'NEW';
      a.append(s);
    } else if (!want && has) {
      has.remove();
      a.classList.remove('has-new');
    }
  }
}
