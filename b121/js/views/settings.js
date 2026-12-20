/* ===========================================================
   views/settings.js — 설정
   데이터 주권이 이 앱의 약속이다. 백업 파일 만들기(내보내기)는 늘 무료,
   잠금도 서버 없이 이 기기에서 끝난다. 다른 기기에서 백업 불러오기(복원)는 플러스 (2026-11-01 사용자 결정).
   =========================================================== */

import * as store from '../store.js';
import * as clover from '../clover.js';
import * as promoMod from '../promo.js';   // 메모칸 혜택 (2026-11-26, 개발용)   // 클로버 줄 (2026-11-26, 개발용)
import * as SCH from './schedule.js';
import * as ACm from '../adconsent.js';   // 한국 광고성 정보 수신동의 (패치 119)   // 스케줄표 켜고 끄기 (2026-11-21)
import * as native from '../native.js';
import { go, applyTheme, lockNow, scheduleReminder, askExactAlarm, rerender } from '../app.js';
import { deriveKey, checkVerifier, ITER_LEGACY } from '../crypto.js';
import {
  el, icon, esc, toast, openSheet, closeSheet, confirmSheet, promptSheet, pinSheet, todayKey, timeInput, fmtDate,
} from '../ui.js';
import * as plus from '../plus.js';
import * as dualsub from '../dualsub.js';
import * as analytics from '../analytics.js';
import * as theme from '../theme.js';
import { bgName } from './decor.js';
import { t, LANGS, fmtClock } from '../i18n.js';
import { applyLanguage } from '../app.js';

/* ── 설정 묶음 정리 (2026-12-07 사용자: '메뉴가 너무 많아서 항목별로 정리해서 클릭할 때마다 나오게') ──
   줄은 예전 그대로 다 만든 뒤(보이지 않는 담음통 root), 맨 끝 layout() 이 묶음별로 나눠
   · #/settings          → 묶음 목록(한 줄씩, 안에 든 줄 이름을 작게)
   · #/settings/<묶음>  → 그 묶음의 줄만 (뒤로가기로 목록)
   에 나눠 놓는다. 설정값과 동작은 하나도 바뀜지 않는다 */
export async function render(viewRoot, params = {}) {
  const root = el('div');
  const NBm = await import('../newbadge.js');   // 새 기능 NEW (1.7.8)
  const s = store.getSettings();
  const fontsMod = await import('../fonts.js');
  const widgetMod = await import('../widget.js');   // 홈 화면 위젯 (1.8.4)

  // 이 화면의 컨트롤들은 스스로 자기 DOM 을 갱신한다.
  // 그래서 저장은 조용히 한다 — emit 하면 조작 도중에 화면이 다시 그려진다.
  const save = (patch) => store.saveSettings(patch, { silent: true });

  /* ── 하루칸 플러스 ─────────────────────────
     맨 위에 둔다. 웹(PWA)에는 광고 자체가 없으므로 네이티브에서만 보인다.
     1.5.0: 구매·복원·체험 설명을 플러스 화면(views/plusview.js)으로 옮기고 여기엔 한 줄만 둔다.
     혜택이 늘어나면서 설정 맨 위가 광고판처럼 길어졌기 때문이다. */
  if (native.isNative()) {
    const isPlus = plus.isPlus();
    const left = isPlus ? null : plus.trialDaysLeft();
    const price = plus.price();
    root.append(group(t('하루칸 플러스'), [
      linkRow(t('하루칸 플러스'),
        isPlus ? t('구매해 주셔서 고맙습니다. 모든 플러스 기능이 열려 있어요.')
               : t('광고 제거 · 일정 무제한 · 배경 꾸미기 · PDF 내보내기 · 위로 스티커 120종을 한 번에.'),
        isPlus ? t('쓰는 중') : left ? t('체험 {n}일 남음', { n: left }) : (plus.yearlyAvailable() && plus.yearlyPerMonth() ? t('한 달 {p}꼴', { p: plus.yearlyPerMonth() }) : (price || '')),   // 평생 가격 대신 1년 이용권의 한 달 값 (2026-11-26 사용자)
        () => go('/plus'), { ico: 'heart', tone: 'orange', pill: isPlus ? '' : 'accent', badge: (plus.freePass() && NBm.isNew('freepass')) || NBm.isNew('mkplus') ? 'NEW' : '' }),   // 메모칸 강조 NEW (패치 118) · 2월 말까지 무료 NEW (패치 121, 3일)
      /* 메모칸 혜택 (2026-11-26, 개발용): 체험 중·평생·구독 중인 사람에게 메모칸을 무료로 여는 코드 */
      ...(promoMod.eligible() ? [linkRow(t('메모칸 혜택'), t('AI 도우미·할 일·명함첩·동기화까지, 메모칸을 광고 없이 함께 써요.') + (promoMod.perkOpen() ? ' ' + promoMod.deadlineText() : ''), '', () => promoMod.open('settings'), { ico: 'spark', tone: 'plum', badge: NBm.isNew('memokan') || NBm.isNew('mkai') || NBm.isNew('mkdue') ? 'NEW' : '' })] : []),
    ], { ico: 'heart', tone: 'orange' }));
    /* 평생 이용권 + 월 이용권 자동 갱신 중이면 바로 아래에 경고 카드 (2026-11-04) */
    const dc = await dualsub.card('settings');
    if (dc) { dc.classList.add('dsub-card-settings'); root.append(dc); }
  }

  /* ── 화면 ─────────────────────────────────── */
  root.append(group(t('화면'), [

    segmentedRow(t('테마'), ['auto', 'light', 'dark'], [t('시스템'), t('밝게'), t('어둡게')], s.theme,
      (v) => save({ theme: v }).then(applyTheme),
      theme.forcesDark() ? t('지금 배경을 쓰는 동안에는 늘 어둡게 보여요.') : ''),
    /* 배경 꾸미기 (1.5.0, 플러스) — 그림 배경·내 사진. 플러스가 아니면 PLUS 알약을 달아
       눌러보기 전에 알린다. 들어가면 미리보기는 된다. */
    /* NEW 표시 (1.6.6) — 배경을 새로 단장했다. 꾸미기 화면을 한 번 열면 사라진다 (settings.bgNewSeen) */
    ...(plus.cloverEligible() ? [linkRow(t('클로버'), t('광고를 보고 모은 클로버로 플러스 기능을 하루나 일주일씩 써요.'), '🍀 ' + t('{n}개', { n: clover.count() }), () => plus.cloverSheet('settings'), { ico: 'heart', tone: 'plum', badge: NBm.isNew('cloverweek') ? 'NEW' : '' })] : []),   // 클로버 (2026-11-26, 개발용)
    linkRow(t('배경 꾸미기'), t('그림 배경이나 내 사진으로 화면을 꾸며요.'),
      plus.canUseBackground() ? bgName(s.bgTheme) : 'PLUS',
      () => go('/decor'), { ico: 'spark', tone: 'plum', pill: plus.canUseBackground() ? '' : 'accent', badge: s.bgNewSeen && !NBm.isNew('fairy') && !NBm.isNew('season') && !NBm.isNew('lovely') && !NBm.isNew('tabicons') && !NBm.isNew('flower') && !NBm.isNew('felt') && !NBm.isNew('tabart') && !NBm.isNew('xmas') ? '' : 'NEW' }),   // 동화·사계절 테마 NEW (2026-11-01)
    /* 탁상시계 (2026-11-13, 플러스) — 가로로 눕혀 두는 시계. 가로·화면 켜 두기 플러그인이 든 앱(1.8.8+)에서만 보인다 */
    /* 탁상시계는 홈 상단 '칸이 시계' 버튼으로 옮김 (2026-11-13 사용자 '환경설정 말고 홈에') */
    /* 하루칸이 (하루칸 캐릭터, 패치 75 — 사용자 2026-11-14: 모두 무료, 기본으로 켬). 끄면 홈에서 숨는다 */
    /* 스케줄표 (2026-11-21 사용자: '설정에서 ON/OFF') — 켜면 알림 탭에 일정·습관·스케줄표, 끄면 일정·습관만. 기록은 지우지 않는다 */
    toggleRow(t('학교·학원 출석관리'), SCH.enabled(), t('다니는 곳 출석·진도·주간/월간 보고서를 알림 탭에서 봐요. 꺼도 기록은 그대로 남아요.'),
      async (v) => { await save({ scheduleOn: v }); analytics.design('schedule:setting:' + (v ? 'on' : 'off')); if (v) { NBm.used('attend'); toast(t('알림 탭에 출석관리가 생겼어요.')); } return true; }, { ico: 'book', tone: 'blue', badge: NBm.isNew('attend') ? 'NEW' : '' }),
    toggleRow(t('하루칸이 보이기'), s.kanOn !== false, t('홈 화면에서 하루칸이가 걸어 다녀요. 끌어서 옮길 수 있어요.'),
      async (v) => { await save({ kanOn: v }); if (!v) import('../kanslot.js').then((m) => m.hideNow()).catch(() => {}); return true; }, { ico: 'spark', tone: 'plum' }),
    /* 글씨체 하나로 합침 (1.7.6, 사용자 요청 2026-10-25) — 예전에는 '글꼴(고딕/명조)' 줄과
       '글씨체(손글씨)' 줄이 따로 있어 헷갈렸다. 이제 글씨체 창 하나에서 고딕·명조·손글씨를 고른다.
       저장은 그대로: 고딕/명조 = settings.font, 손글씨 = settings.diaryFont (있으면 이것이 이긴다) */
    linkRow(t('글씨체'), t('앱 전체 글씨와 PDF를 손글씨 글꼴로 바꿔요.'), fontLabel(fontsMod, s),
      () => pickDiaryFont(), { ico: 'edit', tone: 'amber', badge: (NBm.isNew('font') || NBm.isNew('font2')) ? 'NEW' : '' }),
    /* 홈 화면 위젯 (1.8.4) — 위젯이 든 앱(네이티브 1.8.4+)에서만 보인다 */
    widgetMod.available() ? linkRow(t('홈 화면 위젯'), t('오늘의 질문, 습관, 1년의 칸을 홈 화면에 놓아요.'), '',
      () => widgetMod.showPicker(), { ico: 'spark', tone: 'plum', badge: NBm.isNew('widget') ? 'NEW' : '' }) : null,
    sliderRow(t('글자 크기'), s.fontSize, 14, 21, (v) => save({ fontSize: v }).then(applyTheme)),
    /* 가로 화면 (2026-11-14 사용자 '하루칸 가로로 되게') — 폰만(태블릿은 원래 돌아간다). 부품이 든 앱(1.8.9+)에서만 보인다.
       켜면 폰의 자동 회전을 따른다. 키보드를 연결하면 이 설정과 상관없이 돌아간다 */
    (window.Capacitor?.Plugins?.DeskClock?.rotate && Math.min(screen.width, screen.height) < 600)
      ? toggleRow(t('가로 화면'), !!s.rotateOn, t('폰을 눕히면 가로로 보여요. 폰의 자동 회전이 켜져 있어야 해요. 키보드를 연결하면 이 설정과 상관없이 가로로 쓸 수 있어요.'),
        async (v) => { try { await window.Capacitor.Plugins.DeskClock.rotate({ on: v }); } catch { return false; } await save({ rotateOn: v }); return true; }, { ico: 'sun', tone: 'amber' })
      : null,
    segmentedRow(t('달력 보기'), ['plain', 'photo'], [t('일반'), t('사진')], s.calendarStyle,
      (v) => {
        // 아직 개발 중이라 항상 통과한다. 잠글 때를 대비해 되돌리는 길까지 만들어 둔다.
        if (v === 'photo' && !plus.canPhotoCalendar()) { plus.lockSheet('photo_cal', t('사진 달력은 하루칸 플러스 기능이에요'), t('달력 칸을 그날 찍은 사진으로 채워요.')); return false; }
        return save({ calendarStyle: v });
      },
      t('“일반”은 그날의 기분 색으로 칸을 칠해요. “사진”은 그날 올린 사진으로 칸을 채웁니다. 사진이 없는 날은 기분 색 그대로예요.')),
    linkRow(t('언어'), '', langName(s.language), pickLanguage, { ico: 'type', tone: 'amber' }),
  ], { ico: 'sun', tone: 'amber' }));

  /* ── 쓰기 ─────────────────────────────────── */
  const wxMod = await import('../weather.js');
  /* 켜 두었어도 권한이 사라졌으면 꺼진 것으로 보여 준다 — 다시 켜면 권한을 다시 묻는다 (1.7.6) */
  const wxOn = !!s.weatherAuto && wxMod.available() && (await wxMod.permState()) === 'granted';
  const plMod = await import('../place.js');
  const plOn = !!s.placeAuto && plMod.available() && ['granted', 'approx'].includes(await plMod.permState());
  const stMod = await import('../steps.js');   // 걸음 수 (1.8.5)
  const stSt = stMod.available() ? await stMod.status() : null;
  const stOn = stMod.isOn() && !!(stSt && (stSt.hcGranted || (stSt.sensor && stSt.sensorGranted)));
  root.append(group(t('쓰기'), [
    segmentedRow(t('기본 모드'), ['free', 'oneline', 'guided'], [t('자유'), t('한 줄'), t('질문')], s.defaultMode,
      (v) => save({ defaultMode: v })),
    stepperRow(t('주간 목표'), t('주 {n}회', { n: s.weeklyGoal }), s.weeklyGoal, 1, 7,
      (v) => save({ weeklyGoal: v }),
      t('매일 스트릭 대신 주 단위 목표를 씁니다. 하루 놓쳐도 무너지지 않아요.')),
    toggleRow(t('태그 자동 추천'), s.autoTags, t('본문에서 키워드를 뽑아 태그를 제안해요.'),
      (v) => save({ autoTags: v }), { ico: 'tag', tone: 'orange' }),
    /* 하루칸 카메라 무음 (1.8.9, 2026-11-15) — 일기 사진을 찍을 때 셔터 소리 없이. 카메라 화면 위쪽 단추와 같은 설정 */
    ...(window.Capacitor?.Plugins?.PhotoPick && (window.Capacitor?.PluginHeaders || []).some((h) => h.name === 'PhotoPick' && h.methods.some((m) => m.name === 'hasCamera'))
      ? [toggleRow(t('무음 촬영'), s.camSilent !== false, t('일기에 넣을 사진을 하루칸 카메라로 찍을 때 셔터 소리를 내지 않아요. 필터도 고를 수 있어요.'),
        async (v) => { if (!plus.canSilentCamera()) { plus.lockSheet('silent_camera', t('무음 카메라는 하루칸 플러스 기능이에요'), t('셔터 소리 없이 찍고, 흑백·바랜 빛 같은 필터 10가지를 쓸 수 있어요. 일반 카메라 촬영은 무료예요.')); return false; } await save({ camSilent: v }); return true; },
        { ico: 'camera', tone: 'blue', pill: plus.canSilentCamera() ? '' : 'accent' })] : []),
    ...(wxMod.available() ? [toggleRow(t('날씨 자동 기록'), wxOn, t('일기를 쓸 때 지금 있는 곳의 날씨를 붙여요. 위치는 저장하지 않아요.'),
      async (v) => {
        if (v) {
          /* 1.7.6: 켤 때마다 위치 권한을 다시 묻는다. 안드로이드가 더는 창을 띄우지 않으면(두 번 거절 등)
             폰 설정의 하루칸 권한 화면으로 바로 보낸다 */
          const st = await wxMod.requestPerm();
          analytics.design('weather:settings_perm:' + st);
          if (st !== 'granted') {
            const { confirmSheet } = await import('../ui.js');
            const go = await confirmSheet({
              title: t('위치를 허용해 주세요'),
              text: t('날씨를 가져오려면 위치 권한이 필요해요. 폰 설정에서 하루칸의 위치를 \'앱 사용 중에만 허용\'으로 바꾼 뒤, 다시 켜 주세요.'),
              ok: t('설정 열기'),
            });
            if (go) await wxMod.openSettings('app');
            return false;
          }
          if (!(await wxMod.locationEnabled())) {
            const { confirmSheet } = await import('../ui.js');
            const go = await confirmSheet({ title: t('폰의 위치가 꺼져 있어요'), text: t('날씨를 가져오려면 폰의 위치 기능을 켜 주세요.'), ok: t('설정 열기') });
            if (go) await wxMod.openSettings('location');
          }
        }
        return save({ weatherAuto: v, weatherAsked: true });
      }, { ico: 'sun', tone: 'amber' })] : []),
    ...(plMod.available() ? [toggleRow(t('일기 쓴 장소 기록'), plOn, t('새 일기에 지금 있는 곳(정확한 위치)을 남겨 발견 › 내가 일기 쓴 곳 지도에 모아요. 이 폰에만 저장돼요.'),
      async (v) => {
        if (v) { const { enablePlace } = await import('./map.js'); return (await enablePlace()) ? true : false; }
        return save({ placeAuto: false });
      }, { ico: 'pin', tone: 'orange', badge: NBm.isNew('place') ? 'NEW' : '' })] : []),
    ...(stMod.available() && stSt && (stSt.hc || stSt.sensor) ? [toggleRow(t('걸음 수 가져오기'), stOn, t('삼성 헬스·구글 핏(헬스 커넥트)이나 폰 걸음 센서에서 걸음 수를 가져와요. 이 폰에만 저장돼요.'),
      async (v) => {
        if (!v) { await stMod.disconnect(); return true; }
        if (!(await stMod.disclose())) return false;   // 무엇을 왜 읽는지 먼저 (2026-11-09)
        const r = await stMod.connect();
        if (r === 'ok') {
          /* 삼성 헬스는 있는데 헬스 커넥트로 걸음이 안 들어오면 동기화를 켜도록 안내 (그동안은 폰 센서로 센다) */
          if (await stMod.needsShealthSync()) {
            const { confirmSheet } = await import('../ui.js');
            const go = await confirmSheet({
              title: t('삼성 헬스 걸음을 가져오려면'),
              text: t('삼성 헬스 › 설정 › 헬스 커넥트에서 걸음 수 동기화를 켜 주세요. 그전까지는 폰 걸음 센서로 오늘부터 셉니다.'),
              ok: t('삼성 헬스 열기'),
            });
            if (go) await stMod.openSamsungHealth();
          }
          return true;
        }
        const { confirmSheet } = await import('../ui.js');
        const st2 = await stMod.status();
        const go = await confirmSheet({
          title: t('걸음 수를 가져오지 못했어요'),
          text: st2?.hc ? t('헬스 커넥트에서 하루칸의 걸음 권한을 켜 주세요. 삼성 헬스를 쓰면 삼성 헬스 › 설정 › 헬스 커넥트에서 걸음 동기화도 켜 주세요.')
            : t('폰 설정에서 하루칸의 \'신체 활동\' 권한을 허용해 주세요.'),
          ok: t('설정 열기'),
        });
        if (go) { if (st2?.hc) await stMod.openHealthSettings(); else await wxMod.openSettings('app'); }
        return false;
      }, { ico: 'dumbbell', tone: 'green' })] : []),
    linkRow(t('오늘은 이런 날 편집'), t('안 쓰는 칩은 숨기고, 내 칩을 만들어요.'), '', async () => { const m = await import('../chipedit.js'); m.openChipEditor(); }, { ico: 'tag', tone: 'orange' }),
    toggleRow(t('기분부터 고르기'), s.askMood !== false, t('새 일기를 열면 기분과 오늘은 이런 날을 먼저 고르고 써요.'),
      (v) => save({ askMood: v }), { ico: 'heart', tone: 'orange' }),
    toggleRow(t('배경음악 자동 재생'), s.bgmAuto !== false, t('배경음악을 고른 일기를 열면 음악이 바로 흘러요.'),
      (v) => save({ bgmAuto: v }), { ico: 'music', tone: 'orange' }),
    toggleRow(t('되새김 음악'), s.recallMusic !== false, t('홈에서 한 달 전 카드가 보이면 잔잔한 음악이 흘러요.'),
      (v) => save({ recallMusic: v }), { ico: 'music', tone: 'orange' }),
    toggleRow(t('오늘의 노래 자동 재생'), s.songAuto !== false, t('일기를 열면 그날의 노래를 바로 틀어요. 유튜브 링크는 작은 화면으로, 검색으로 고른 노래는 30초 미리듣기로 들려줘요.'),
      (v) => save({ songAuto: v }), { ico: 'music', tone: 'orange' }),
  ], { ico: 'edit', tone: 'orange' }));

  /* ── 알림 ─────────────────────────────────── */
  const nativeApp = native.isNative();
  /* 1.7.9: 매일 알림은 기본 켬이지만, 폰의 알림 권한이 없으면 실제로 오지 않는다 → 스위치는 사실대로(꺼짐) 보여 준다 */
  const remOn = !!s.reminderOn && (!nativeApp || (await native.notifyPermission()) === 'granted');
  root.append(group(t('알림'), [
    toggleRow(t('저녁 알림'), remOn,
      nativeApp
        ? t('매일 {t}에 알려드려요. 그날 이미 썼으면 건너뜁니다. 앱이 꺼져 있어도 옵니다.', { t: fmtClock(store.reminderTimeOf(s)) })
        : t('매일 {t}에 아직 안 썼으면 알려드려요. (웹에서는 앱이 열려 있을 때만 동작해요)', { t: fmtClock(store.reminderTimeOf(s)) }),
      async (v) => {
        if (v) {
          const NC = await import('../notifcard.js');
          const r = nativeApp ? await NC.askPermission() : ((await native.requestNotifyPermission()) ? 'granted' : 'denied');
          if (r !== 'granted') {
            /* 1.7.9: 두 번 거절해 창이 안 뜨는 사람은 폰 설정으로 안내한다 */
            if (r === 'blocked' && (await NC.guideToSettings())) {
              await save({ reminderOn: true, reminderOffByUser: false });
              const back = async () => {
                if (document.hidden) return;
                document.removeEventListener('visibilitychange', back);
                await scheduleReminder();
                if ((await native.notifyPermission()) === 'granted') toast(t('알림을 켰어요.'));
                rerender();
              };
              document.addEventListener('visibilitychange', back);
            } else if (r !== 'blocked') toast(t('알림 권한이 거부되었어요.'));
            return false;
          }
        }
        await save({ reminderOn: v, reminderOffByUser: !v });   // 직접 끈 기록 (습관 알림이 다시 켜지 않게)
        const r = await scheduleReminder();
        if (v && r === 'need-exact') await askExactAlarm();
        else if (v) toast(t('알림을 켰어요.'));
        return true;
      }, { ico: 'bell', tone: 'amber' }),
    timeRow(t('알림 시간'), store.reminderTimeOf(s), async (v) => {
      await save({ reminderTime: v, reminderTimeSet: true });   // 직접 고르면 그 시각 고정 (1.7.9 패치)
      await scheduleReminder();
      toast(t('{v}로 바꿨어요.', { v }));
    }, { ico: 'clock', tone: 'amber' }),
    /* 알림에 최근 일기 한 줄 (1.7.9 패치, 사용자 지시 2026-10-30) — 기기 안에서만 만든다. 잠금을 켜면 넣지 않는다 */
    nativeApp ? toggleRow(t('알림에 최근 일기 한 줄'), s.notifRecall !== false,
      t("'어제 ○○라고 쓰셨어요'처럼 알림에 최근 일기 첫 줄을 보여 줘요. 잠금을 켜면 보이지 않아요."),
      async (v) => { await save({ notifRecall: v }); await scheduleReminder(); return true; }, { ico: 'bell', tone: 'amber' }) : null,
    /* 쉬어 간 날 알림 (1.7.6) — 매일 알림이 꺼져 있을 때만 보인다 (켜면 이쪽은 보내지 않는다) */
    nativeApp && !remOn ? toggleRow(t('쉬어 간 날 알림'), s.nudgeOn !== false,
      t('하루 넘게 쓰지 않으면 한 번만 살짝 알려드려요.'),
      async (v) => {
        if (v && !(await native.requestNotifyPermission())) { toast(t('알림 권한이 거부되었어요.')); return false; }
        await save({ nudgeOn: v });
        const m = await import('../nudge.js');
        await m.refresh();
        return true;
      }, { ico: 'bell', tone: 'amber' }) : null,
    /* 한국 광고성 정보 수신동의 (패치 119) — 체험 안내·새 기능·메모칸 혜택 알림은 동의한 사람에게만 */
    nativeApp && ACm.needed() ? toggleRow(t('혜택 알림 받기 (광고성 정보)'), ACm.consented(),
      ACm.consented() ? t('{d}에 동의했어요. 오전 8시~오후 9시에만 보내고, 여기서 언제든 끌 수 있어요.', { d: ACm.since() })
        : t('체험 안내·새 기능·메모칸 혜택 소식을 알림으로 받아요. 선택 사항이에요.'),
      async (v) => {
        if (v) { if ((await native.notifyPermission()) !== 'granted' && !(await native.requestNotifyPermission())) { toast(t('알림 권한이 거부되었어요.')); return false; } const ok = await ACm.ask('settings'); rerender(); return ok; }
        await ACm.set(false, 'settings'); rerender(); return true;
      }, { ico: 'bell', tone: 'amber', badge: NBm.isNew('adconsent') ? 'NEW' : '' }) : null,
    remOn ? linkRow(t('알림 테스트'), nativeApp ? t('5초 뒤에 보내봅니다. 앱을 닫고 기다려보세요.') : t('지금 알림을 하나 보내봅니다.'), '',
      async () => { toast(await native.testNotification()); }, { ico: 'spark', tone: 'amber' }) : null,
  ].filter(Boolean), { ico: 'bell', tone: 'amber' }));

  /* ── 잠금 ─────────────────────────────────── */
  const lockCfg = await store.metaGet('lock', null);
  const locked = !!lockCfg;
  const bioOn = await store.metaGet('bio', false);
  const bioAv = locked ? await native.bioAvailable() : { ok: false };

  root.append(group(t('잠금'), [
    toggleRow(t('비밀번호 사용'), locked,
      locked ? t('앱을 열 때 숫자 네 자리를 물어봅니다. 본문·제목·태그·사진이 AES-256으로 암호화돼요.')
             : t('켜면 숫자 네 자리로 잠그고, 일기 내용이 이 기기 안에서 암호화됩니다.'),
      async (v) => {
        go(v ? '/passcode' : '/passcode?m=off');
        return false;                     // 스위치는 설정 화면이 아니라 그 화면에서 바뀐다
      }, { ico: 'lock', tone: 'violet' }),

    locked ? linkRow(t('비밀번호 변경'), t('현재 비밀번호를 확인한 뒤 새로 정합니다.'), '',
      () => go('/passcode?m=change'), { ico: 'refresh', tone: 'violet' }) : null,

    locked ? toggleRow(t('지문·얼굴로 열기'), !!bioOn && bioAv.ok,   // 얼굴 인식도 같은 창(BiometricPrompt)으로 — 등록된 쪽이 뜨다 (2026-11-05)
      bioAv.ok
        ? t('비밀번호 대신 지문이나 얼굴로 빠르게 열 수 있어요. 비밀번호는 그대로 남습니다.')
        : (native.isNative() ? t('이 기기에 등록된 지문·얼굴이 없어요. 휴대폰 설정에서 먼저 등록해 주세요.')
                             : t('앱(APK)에서만 쓸 수 있어요. 브라우저에서는 지원되지 않습니다.')),
      async (v) => {
        if (!bioAv.ok) { toast(native.isNative() ? t('기기에 등록된 지문이 없어요.') : t('앱에서만 쓸 수 있어요.')); return false; }
        if (!v) { await native.bioForget(); await store.metaSet('bio', false); toast(t('지문 열기를 껐어요.')); return true; }
        const pass = await pinSheet({
          title: t('비밀번호를 한 번 확인할게요'),
          text: t('지문으로 열려면 비밀번호를 기기의 보안 저장소에 넣어둬야 합니다. 앱은 비밀번호를 따로 보관하지 않으니 지금 한 번만 넣어주세요.'),
        });
        if (!pass) return false;
        const key = await deriveKey(pass, lockCfg.salt, lockCfg.iter || ITER_LEGACY);
        if (!(await checkVerifier(key, lockCfg.verifier))) { toast(t('비밀번호가 맞지 않습니다.')); return false; }
        try {
          await native.bioEnroll(pass);
          await store.metaSet('bio', true);
          toast(t('이제 지문으로 열 수 있어요.'));
          return true;
        } catch { toast(t('지문 등록을 취소했어요.')); return false; }
      }, { ico: 'finger', tone: 'violet' }) : null,

    /* 복구 코드 (2026-10-30) — 비밀번호를 잊었을 때 여는 유일한 길. 만들려면 지금 비밀번호를 한 번 확인한다 */
    locked ? linkRow(t('복구 코드'),
      lockCfg.rec
        ? t('{d}에 만들었어요. 잊었거나 잃어버렸으면 새로 만들 수 있어요.', { d: fmtDate(todayKey(new Date(lockCfg.rec.at || Date.now())), { weekday: false }) })
        : t('아직 없어요. 비밀번호를 잊으면 복구 코드로만 열 수 있어요.'),
      lockCfg.rec ? t('새로 만들기') : t('만들기'),
      async () => {
        if (lockCfg.rec && !(await confirmSheet({
          title: t('복구 코드를 새로 만들까요?'),
          text: t('새로 만들면 예전 코드는 더 이상 쓸 수 없어요.'),
          ok: t('새로 만들기'),
        }))) return;
        const pass = await pinSheet({
          title: t('비밀번호를 한 번 확인할게요'),
          text: t('복구 코드를 만들려면 지금 비밀번호가 필요해요.'),
        });
        if (!pass) return;
        const key = await deriveKey(pass, lockCfg.salt, lockCfg.iter || ITER_LEGACY);
        if (!(await checkVerifier(key, lockCfg.verifier))) { toast(t('비밀번호가 맞지 않습니다.')); return; }
        if (await (await import('../recovery.js')).createFlow(pass)) { NBm.used('recovery'); rerender(); }
      }, { ico: 'lock', tone: 'violet', badge: !lockCfg.rec && NBm.isNew('recovery') ? 'NEW' : '' }) : null,

    /* 다른 앱에 갔다 오면 다시 잠그는 시간 (2026-11-01) */
    /* NEW 표시는 badge 로 (2026-11-09 사용자 신고: 제목에 붙인 NBm.pill() HTML 이 esc 되어 '<span class="new-pill"...>NEW</span>' 글자가 보였다) */
    locked ? linkRow(t('자동 잠금'), t('다른 앱에 갔다 오면 다시 잠가요.'), lockAfterLabel(+s.lockAfter || 0), async () => {
      NBm.used('autolock');   // '바로 잠금' NEW (2026-11-05)
      const { openSheet } = await import('../ui.js');
      openSheet({
        title: t('자동 잠금'),
        items: [0, 60, 300].map((v) => ({
          label: lockAfterLabel(v) + ((+s.lockAfter || 0) === v ? ' ✓' : ''),
          onClick: async () => { await store.saveSettings({ lockAfter: v }); analytics.design('lock:after:' + v); rerender(); },
        })),
      });
    }, { ico: 'lock', tone: 'violet', badge: NBm.isNew('autolock') ? 'NEW' : '' }) : null,
    /* 화면 캡처 막기는 사용자 선택이 아니라 항상 켜져 있다 (2026-11-05 사용자) — 설정 줄 없음, app.js forceSecure */
    locked ? linkRow(t('지금 잠그기'), '', '', () => lockNow(), { ico: 'eye', tone: 'violet' }) : null,
  ].filter(Boolean), { ico: 'lock', tone: 'violet' }));

  /* ── 데이터 ───────────────────────────────── */
  const u = await store.usage();
  const trashN = store.trashed().length;
  root.append(group(t('내 데이터'), [
    /* 백업·복원 화면 (2026-11-05): 지금 백업 · 자동 백업 · 복원 · 새 폰으로 옮기기 */
    linkRow(t('백업·복원'), t('지금 백업, 자동 백업, 복원, 새 폰으로 옮기기.'), s.lastBackupAt ? fmtDate(todayKey(new Date(+s.lastBackupAt)), { year: false, weekday: false }) : '', () => go('/backup'),
      { ico: 'shield', tone: 'orange', badge: (NBm.isNew('backup') || NBm.isNew('sync')) ? 'NEW' : '' }),
    /* PDF (1.6.0) — 날짜·월·연도별 카드 모양. 간직하고 인쇄하는 용도라 맨 위 가까이에 */
    linkRow(t('PDF로 내보내기'), t('일기를 카드 모양으로 묶어 하루·한 달·한 해 단위로 PDF를 만들어요. 인쇄해서 간직할 수 있어요.'),
      plus.canExportPdf() ? '' : 'PLUS',     // 플러스 기능 (미리보기는 누구나)
      () => go('/pdf'), { ico: 'book', tone: 'plum', pill: plus.canExportPdf() ? '' : 'accent', badge: NBm.isNew('pdfDesign') ? 'NEW' : '' }),
    linkRow(t('마크다운으로 내보내기'), t('다른 앱이나 메모장에서 읽을 수 있는 텍스트로.'), '', exportMarkdown,
      { ico: 'fileTxt', tone: 'blue' }),
    linkRow(t('휴지통'), t('지운 글은 30일간 여기 보관돼요.'), trashN ? t('{n}편', { n: trashN }) : t('비어 있음'), () => go('/trash'),
      { ico: 'trash', tone: 'red' }),
    linkRow(t('저장소 사용량'), u ? t('{n}MB 사용 중', { n: (u.used / 1048576).toFixed(1) }) : t('확인 불가'), '', null,
      { ico: 'db', tone: 'blue' }),
  ], { ico: 'folder', tone: 'blue' }));

  /* ── 의견 보내기 (1.7.4) ─────────────────── */
  root.append(group(t('의견'), [
    linkRow(t('의견 보내기'), t('불편한 점이나 있었으면 하는 기능을 알려 주세요. 좋은 의견은 앱에 반영해요.'), '',
      () => go('/feedback'), { ico: 'quote', tone: 'green' }),
  ], { ico: 'heart', tone: 'green' }));

  /* ── 둘러보기 ─────────────────────────────── */
  const demo = await import('../demo.js');
  const demoOn = demo.isLoaded();
  root.append(group(t('둘러보기'), [
    linkRow(t('사용 안내 다시 보기'), t('처음 설치했을 때 본 안내를 다시 봐요.'), '',
      async () => (await import('../guide.js')).show(), { ico: 'book', tone: 'violet' }),
    /* 배경음악 저작자 표시 (1.7.9, CC BY 4.0 조건) */
    linkRow(t('음악 출처'), 'Kevin MacLeod (incompetech.com) · CC BY 4.0', '', async () => {
      const B = await import('../bgm.js');
      const box = el('div', { class: 'credit-list' });
      for (const x of B.TRACKS) box.append(el('div', { class: 'credit-item' }, `<b>${esc(t(x.name))}</b><span>"${esc(x.title)}" ${esc(B.CREDIT_AUTHOR)}</span>`));
      box.append(el('div', { class: 'credit-lic muted' }, esc(B.CREDIT_LICENSE)));
      openSheet({ title: t('음악 출처'), text: t('하루칸 배경음악은 아래 곡을 저작자 표시 조건으로 씁니다.'), content: box });
    }, { ico: 'music', tone: 'violet' }),
    linkRow(demoOn ? t('예시 데이터 지우기') : t('예시 데이터로 둘러보기'),
      demoOn ? t('예시로 만든 글만 골라서 지웁니다. 직접 쓴 글은 그대로 남아요.')
             : t('지난 1년치 가상의 일기를 넣어 달력·발견 화면이 어떻게 보이는지 미리 봅니다. 언제든 지울 수 있어요.'),
      '', async () => {
        if (demoOn) {
          const n = await demo.unload();
          toast(t('예시 {n}편을 지웠어요.', { n }));
        } else {
          toast(t('예시 데이터를 만드는 중…'));
          const n = await demo.load();
          toast(t('예시 {n}편을 넣었어요. 달력과 발견을 열어보세요.', { n }));
        }
        rerender();
      }, { ico: 'db', tone: 'violet' }),
  ], { ico: 'compass', tone: 'violet' }));

  /* '모든 데이터 지우기' 줄은 뺐다 (2026-12-06 사용자 '설정에 있는 모든 데이터 지우기는 삭제해줘').
     비밀번호를 잊었을 때의 초기화(잠금 화면, app.js)는 그대로 둔다 */

  /* ── 정보 ─────────────────────────────────── */
  const about = el('div', { class: 'about' });
  about.innerHTML =
    /* 1.4.2 까지는 한국어로 박혀 있었고(번역 안 됨), '광고 없음·서버 없음'처럼 지금과 맞지 않는
       말도 있었다. 사실만 남기고 번역한다 (2026-10-14 번역 검수) */
    `<div style="font-weight:750;color:var(--muted);margin-bottom:6px">${esc(t('하루칸'))} <span class="tnum" data-ver></span></div>
     <div>${esc(t('하루 한 칸. 쓰기만 하고 끝나는 일기가 아니라, 쌓인 칸이 나에 대해 말해주는 일기장.'))}</div>
     <div style="margin-top:12px">${esc(t('계정 없이 쓰는 일기장이에요. 일기와 사진은 이 기기에만 저장됩니다.'))}</div>`
    + (native.isNative() ? '' : `<div style="margin-top:12px;opacity:.8">${esc(t('단축키(데스크톱): N 새 글 · H 홈 · C 달력 · S 찾기 · I 발견'))}</div>`);
  root.append(about);
  window.Capacitor?.Plugins?.App?.getInfo?.()
    .then(async (i) => {
      const v = about.querySelector('[data-ver]');
      if (!v || !i?.version) return;
      const b = await import('../liveupdate.js').then((m) => m.currentBuild()).catch(() => 0);   // 내려받은 내용 묶음 번호 (1.7.8)
      v.textContent = 'v' + i.version + (b ? ' · ' + t('패치 {n}', { n: b }) : '');   // 패치 버전으로 표시 (2026-11-28 사용자 '앞으로 패치버전으로 표시해줘')
    })
    .catch(() => {});

  return layout(viewRoot, root, params.id, { s, remOn, locked, NBm });
}

/* ── 묶음 나누기 (2026-12-07) ──
   줄은 원래 묶음(화면·쓰기…)의 기본 자리로 가고, ROW_SEC 에 적은 줄만 따로 옮긴다.
   새 줄을 넣으면 원래 묶음의 기본 자리로 자동으로 들어간다 */
const SECTIONS = [
  { id: 'home', title: '홈 화면 관리', ico: 'home', tone: 'orange', band: '꾸미기' },
  { id: 'display', title: '화면·글씨', ico: 'image', tone: 'plum', band: '꾸미기' },
  { id: 'sound', title: '소리·음악', ico: 'music', tone: 'violet', band: '꾸미기' },
  { id: 'write', title: '일기 쓰기', ico: 'edit', tone: 'orange', band: '기록' },
  { id: 'auto', title: '자동 기록', ico: 'pin', tone: 'green', band: '기록' },
  { id: 'notif', title: '알림', ico: 'bell', tone: 'amber', band: '기록' },
  { id: 'lock', title: '잠금', ico: 'lock', tone: 'violet', band: '내 일기 지키기' },
  { id: 'data', title: '백업·내보내기', ico: 'db', tone: 'blue', band: '내 일기 지키기' },
  { id: 'extra', title: '기능 더하기', ico: 'plus', tone: 'green', band: '더 보기' },
  { id: 'lang', band: '더 보기' },   // 언어는 묶음 없이 줄 그대로
  { id: 'help', title: '도움·의견', ico: 'mail', tone: 'plum', band: '더 보기' },
];
const BAND_ICO = { '꾸미기': ['sun', 'amber'], '기록': ['edit', 'orange'], '내 일기 지키기': ['shield', 'violet'], '더 보기': ['dots', 'blue'] };
const GROUP_SEC = { '화면': 'display', '쓰기': 'write', '알림': 'notif', '잠금': 'lock', '내 데이터': 'data', '의견': 'help', '둘러보기': 'help' };
const ROW_SEC = {
  '클로버': 'extra', '학교·학원 출석관리': 'extra', '홈 화면 위젯': 'extra', '워치 연결': 'extra',
  '하루칸이 보이기': 'home', '언어': 'lang',
  '날씨 자동 기록': 'auto', '일기 쓴 장소 기록': 'auto', '걸음 수 가져오기': 'auto',
  '배경음악 자동 재생': 'sound', '되새김 음악': 'sound', '오늘의 노래 자동 재생': 'sound',
};

/* 묶음 제목 — '일기 쓰기'처럼 버튼과 같은 한국어라도 메뉴 이름은 따로 번역('묶음:' 키, 없으면 그대로) */
function secT(x) { const k = '묶음:' + x; const v = t(k); return v === k ? t(x) : v; }

async function layout(viewRoot, pool, secId, ctx) {
  const { s, remOn, locked, NBm } = ctx;
  const tr = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [t(k), v]));
  const gSec = tr(GROUP_SEC), rSec = tr(ROW_SEC);
  const bucket = Object.fromEntries(SECTIONS.map((x) => [x.id, []]));
  const top = [];   // 하루칸 플러스 묶음 · 두 이용권 경고 카드 — 목록 맨 위에 그대로
  let about = null;
  for (const n of [...pool.children]) {
    if (n.classList.contains('about')) { about = n; continue; }
    const g = n.dataset.g;
    if (!n.classList.contains('set-group') || !(g in gSec)) { top.push(n); continue; }
    for (const r of [...n.querySelectorAll(':scope > .set-list > .set-row')]) {
      (bucket[rSec[r.dataset.k] || gSec[g]] || bucket.help).push(r);
    }
  }
  const sec = SECTIONS.find((x) => x.id === secId && x.title);

  /* ── 묶음 하나 ── */
  if (sec) {
    if (sec.id === 'home') await homeSection(viewRoot, bucket.home, NBm);
    else viewRoot.append(group('', bucket[sec.id]));
    return {
      title: secT(sec.title),
      left: { icon: 'back', onClick: () => ((history.state?.d | 0) > 0 ? history.back() : go('/settings')) },
    };
  }

  /* ── 묶음 목록 ── */
  for (const n of top) viewRoot.append(n);
  const val = {
    display: ({ auto: t('시스템'), light: t('밝게'), dark: t('어둡게') })[s.theme] || '',
    notif: remOn ? fmtClock(store.reminderTimeOf(s)) : t('꺼짐'),
    lock: locked ? t('켜짐') : t('꺼짐'),
    data: s.lastBackupAt ? fmtDate(todayKey(new Date(+s.lastBackupAt)), { year: false, weekday: false }) : '',
  };
  const bands = [];
  for (const x of SECTIONS) {
    let b = bands.find((y) => y.name === x.band);
    if (!b) bands.push(b = { name: x.band, rows: [] });
    if (x.id === 'lang') { b.rows.push(...bucket.lang); continue; }
    const rows = bucket[x.id];
    if (x.id !== 'home' && !rows.length) continue;
    const names = rows.map((r) => r.dataset.k).filter(Boolean);
    if (x.id === 'home') names.unshift(t('홈 상자 숨기기·순서 바꾸기'));
    const isNew = rows.some((r) => r.querySelector('.new-pill'));   /* 홈 화면 관리 NEW 는 2026-12-09 '조용히 패치'로 뺌 */
    b.rows.push(linkRow(secT(x.title), names.join(', '), val[x.id] || '', () => go('/settings/' + x.id),
      { ico: x.ico, tone: x.tone, badge: isNew ? 'NEW' : '' }));
  }
  for (const b of bands) if (b.rows.length) viewRoot.append(group(t(b.name), b.rows, { ico: BAND_ICO[b.name][0], tone: BAND_ICO[b.name][1] }));
  if (about) viewRoot.append(about);
  return { title: t('설정') };
}

/* ── 홈 화면 관리 (2026-12-07 사용자: '홈 화면의 상자를 없애거나 옮길 수 있는 메뉴') ──
   스위치 = 홈에 보이기(끄면 settings.homeHidden), 왼쪽 손잡이를 끌면 순서(settings.homeOrder).
   홈에서 길게 눌러 옮기는 방법도 그대로 둔다. 기록은 지우지 않는다 */
async function homeSection(viewRoot, extraRows, NBm) {
  const HO = await import('../homeorder.js');
  NBm.used('homeedit');
  const box = group(t('홈 상자'), [], { ico: 'home', tone: 'orange' });
  const list = box.querySelector('.set-list');
  box.insertBefore(el('div', { class: 'set-row-sub', style: 'margin:0 6px 8px' },
    esc(t('끄면 홈에서 숨겨져요. 기록은 지워지지 않아요. 왼쪽 손잡이를 끌면 순서가 바뀌어요.'))), list);

  const paint = () => {
    list.innerHTML = '';
    const hid = HO.hiddenSet();
    for (const k of HO.order()) {
      const fixed = HO.FIXED.includes(k);
      const row = el('div', { class: 'set-row ho-row' });
      row.dataset.blk = k;
      const handle = el('div', { class: 'set-ico ico-blue ho-handle', role: 'button', 'aria-label': t('순서 바꾸기') }, icon('list'));
      handle.style.cssText = 'touch-action:none;cursor:grab';
      row.append(handle);
      const main = el('div', { class: 'set-row-main' });
      main.append(el('div', { class: 'set-row-title' }, esc(HO.labelOf(k))));
      if (fixed) main.append(el('div', { class: 'set-row-sub' }, esc(t('일기를 쓰는 자리라 늘 보여요.'))));
      else if (HO.CONDITIONAL.has(k)) main.append(el('div', { class: 'set-row-sub' }, esc(t('보여 줄 내용이 있을 때만 나와요.'))));
      row.append(main);
      if (fixed) {
        row.append(el('div', { class: 'set-ico ico-violet', style: 'opacity:.6' }, icon('lock')));
      } else {
        const on = !hid.has(k);
        const sw = el('div', { class: 'switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': HO.labelOf(k) });
        row.append(sw);
        main.style.cursor = 'pointer';
        const flip = async () => {
          const next = !sw.classList.contains('on');
          await HO.setHidden(k, !next);
          sw.classList.toggle('on', next);
          sw.setAttribute('aria-checked', String(next));
          analytics.design('homeedit:' + k + ':' + (next ? 'on' : 'off'));
        };
        sw.addEventListener('click', flip);
        main.addEventListener('click', flip);
      }
      bindDrag(handle, row);
      list.append(row);
    }
  };

  /* 손잡이를 누른 채 위아래로 끌면 그 자리로 옮기고, 손을 떼면 순서를 저장한다 */
  const bindDrag = (handle, row) => {
    handle.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      /* 줄을 옮기면(insertBefore) 손잡이의 포인터 캡처가 풀린다 → 움직임은 창 전체에서 받는다 */
      const pid = e.pointerId;
      row.classList.add('ho-lift');
      try { navigator.vibrate?.(8); } catch { /* */ }
      const move = (ev) => {
        if (ev.pointerId !== pid) return;
        if (ev.cancelable) ev.preventDefault();
        const y = ev.clientY;
        let before = null;
        for (const r of list.children) {
          if (r === row) continue;
          const b = r.getBoundingClientRect();
          if (y < b.top + b.height / 2) { before = r; break; }
        }
        if (before !== row.nextElementSibling || (!before && list.lastElementChild !== row)) list.insertBefore(row, before);
        /* 화면 위·아래 끝에서는 조금씩 스크롤 */
        if (y < 90) window.scrollBy(0, -12); else if (y > innerHeight - 110) window.scrollBy(0, 12);
      };
      const up = async (ev) => {
        if (ev && ev.pointerId !== pid) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        row.classList.remove('ho-lift');
        await HO.saveOrder([...list.children].map((r) => r.dataset.blk));
        analytics.design('homeedit:order');
      };
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  };

  paint();
  viewRoot.append(box);
  if (extraRows.length) viewRoot.append(group(t('홈 꾸미기'), extraRows, { ico: 'spark', tone: 'plum' }));
  viewRoot.append(group('', [linkRow(t('처음 상태로 되돌리기'), t('모든 상자를 다시 켜고 기본 순서로 돌려요.'), '', async () => {
    if (!(await confirmSheet({ title: t('홈 화면을 처음 상태로 되돌릴까요?'), text: t('숨긴 상자가 다시 보이고, 순서는 처음대로 돌아가요. 기록은 그대로예요.'), ok: t('되돌리기') }))) return;
    await HO.reset();
    paint();
    toast(t('홈 화면을 처음 상태로 되돌렸어요.'));
  }, { ico: 'undo', tone: 'blue' })]));
}

/* ── 행 만들기 ──────────────────────────────────────
   opts = { ico: 아이콘 이름, tone: 'orange'|'amber'|'green'|'blue'|'violet'|'plum'|'red' }
   선두 아이콘만 의미색을 갖는다 (BRIEF §4-6 결정).
   ------------------------------------------------ */

/* ── 언어 선택 ────────────────────────────────── */
function langName(v) {
  if (!v || v === 'auto') return t('시스템 언어');
  return LANGS.find((l) => l.code === v)?.name || v;
}

/* 고딕·명조는 손글씨 묶음이 아니라서 고르기 창에서만 쓰는 표식 */
const FONT_SANS = '', FONT_SERIF = '__serif';
function fontLabel(F, s) {
  const id = F.currentId();
  if (id) return t(F.setOf(id).name);
  return s.font === 'serif' ? t('명조') : t('고딕');
}

/** 일기 글씨체 고르기: 지금 언어로 된 예문을 그 글꼴로 보여 주고 고른다.
 *  맨 위 두 칸은 고딕(기본)·명조, 그 아래가 손글씨 묶음 */
async function pickDiaryFont() {
  const NBf = await import('../newbadge.js');
  const fresh = NBf.isNew('font2');                  // 새 글꼴 4개 NEW: 이번에 연 창에서는 보이고, 다음부터 사라진다
  NBf.used('font'); NBf.used('font2');
  const F = await import('../fonts.js');
  const analytics = await import('../analytics.js');
  await store.saveSettings({ diaryFontSeen: true }, { silent: true });
  const cur = F.currentId() || (store.getSettings().font === 'serif' ? FONT_SERIF : FONT_SANS);
  const box = el('div', { class: 'font-pick' });
  const sample = t('오늘은 바다에 다녀왔다. 바람이 시원했다.');
  const opt = (id, name) => {
    const b = el('button', { class: 'font-opt' + (id === cur ? ' on' : ''), type: 'button' });
    const nm = el('span', { class: 'fo-name' }, esc(name));
    if (fresh && F.NEW_FONTS.includes(id)) nm.append(el('span', { class: 'new-pill', 'aria-hidden': 'true' }, 'NEW'));
    b.append(nm);
    const sm = el('span', { class: 'fo-sample' }, esc(sample));
    const hand = id && id !== FONT_SERIF;
    if (hand) { sm.style.fontFamily = F.stackFor(id); sm.style.fontSize = (1.18 * F.scaleFor(id)).toFixed(2) + 'rem'; sm.style.lineHeight = '1.45'; sm.dataset.hand = id; sm.style.webkitTextStrokeWidth = F.strokeFor(id) + 'px'; F.load(id, undefined, sample).catch(() => {}); }
    else if (id === FONT_SERIF) { sm.style.fontFamily = '"Noto Serif KR", "Nanum Myeongjo", Batang, Georgia, serif'; }
    else { sm.style.fontFamily = '"Noto Sans KR", "Pretendard Variable", system-ui, sans-serif'; }
    if (!hand) sm.style.webkitTextStrokeWidth = '0px';   // 둘러진 손글씨 선이 고딕·명조 예문에 묻어나지 않게
    b.append(sm);
    b.addEventListener('click', async () => {
      closeSheet();
      /* 고딕·명조를 고르면 손글씨를 끄고 settings.font 를 바꾼다. 손글씨는 diaryFont 만 바꾼다 */
      const patch = hand ? { diaryFont: id } : { diaryFont: '', font: id === FONT_SERIF ? 'serif' : 'sans' };
      await store.saveSettings(patch);                  // 설정 화면이 다시 그려진다
      analytics.design('font:pick:' + (hand ? id : (id === FONT_SERIF ? 'serif' : 'default')));
      applyTheme();                                     // data-font(고딕/명조)와 손글씨(fonts.apply)를 함께 다시 건다
      toast(hand ? t('글씨체를 바꿨어요. 처음 한 번은 글꼴을 내려받아요.') : t('글씨체를 바꿨어요.'));
    });
    return b;
  };
  /* 손글씨 굵기 (2026-11-28 사용자 '실제 글자가 너무 얇고 흐릿하다'): 누르면 바로 저장·적용, 아래 예문도 같이 바뀐다 */
  const wl = el('div', { class: 'font-weight-label' }, esc(t('손글씨 굵기')));
  const wr = el('div', { class: 'font-weight-row', role: 'group' });
  const paintW = () => {
    const w = F.weightId();
    wr.querySelectorAll('button').forEach((x) => { const on = x.dataset.w === w; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    box.querySelectorAll('.fo-sample[data-hand]').forEach((x) => { x.style.webkitTextStrokeWidth = F.strokeFor(x.dataset.hand, w) + 'px'; });
  };
  for (const [w, label] of F.WEIGHTS) {
    const wb = el('button', { type: 'button', 'data-w': w }, esc(t(label)));
    wb.addEventListener('click', async () => {
      await store.saveSettings({ fontWeight: w }, { silent: true });
      analytics.design('font:weight:' + w);
      F.apply();
      paintW();
    });
    wr.append(wb);
  }
  box.append(wl, wr);
  box.append(opt(FONT_SANS, t('고딕')));
  box.append(opt(FONT_SERIF, t('명조')));
  /* 새로 넣은 글꼴(메이플스토리·아네모네·송송체·나눔고딕, 2026-12-05)을 고딕·명조 바로 아래에 */
  const order = [...F.FONT_SETS].sort((x, y) => (F.NEW_FONTS.includes(y.id) ? 1 : 0) - (F.NEW_FONTS.includes(x.id) ? 1 : 0));
  for (const f of order) box.append(opt(f.id, t(f.name)));
  paintW();
  /* 출처 (메이플스토리 서체 사용 조건: 출처 표기 권장 · 저작권 안내 포함) */
  box.append(el('p', { class: 'font-credit' }, esc(t('메이플스토리 서체: 넥슨코리아 · 아네모네: 카페24 · 송송체: 어비 · 나눔고딕: 네이버'))));
  openSheet({ title: t('글씨체'), text: t('처음 고를 때 글꼴을 내려받아요(인터넷이 필요해요). 일기 내용은 보내지 않아요.'), content: box });
}

async function pickLanguage() {
  const s = store.getSettings();
  openSheet({
    title: t('언어'),
    items: [
      { label: t('시스템 언어'), icon: s.language === 'auto' ? 'check' : undefined,
        onClick: () => setLanguage('auto') },
      ...LANGS.filter((l) => l.code !== 'auto').map((l) => ({
        label: l.name, icon: s.language === l.code ? 'check' : undefined,
        onClick: () => setLanguage(l.code),
      })),
    ],
  });
}

async function setLanguage(v) {
  await store.saveSettings({ language: v }, { silent: true });
  await applyLanguage(v);          // 사전 로드 + 고정 문구 + 현재 화면 다시 그리기
}

/* 하루칸 플러스 구매·복원은 1.5.0 부터 plus.js (confirmBuy / restore) 가 맡는다.
   설정과 플러스 화면이 같은 흐름을 쓴다 (views/plusview.js). */

function group(label, rows, opts = {}) {
  const g = el('div', { class: 'set-group' });
  g.dataset.g = label;   // 묶음 나누기(layout)가 원래 묶음을 알아본다
  if (label) {
    const lab = el('div', { class: 'set-label' + (opts.tone ? ' ico-' + opts.tone : '') });
    lab.style.color = opts.tone ? 'var(--ico)' : '';
    lab.innerHTML = (opts.ico ? icon(opts.ico) : '') + `<span>${esc(label)}</span>`;
    g.append(lab);
  }
  const list = el('div', { class: 'set-list' });
  for (const r of rows) if (r) list.append(r);
  g.append(list);
  return g;
}

function baseRow(title, sub, opts = {}) {
  const row = el('div', { class: 'set-row' });
  row.dataset.k = title;   // 묶음 나누기(layout)가 줄을 알아본다
  if (opts.ico) {
    row.append(el('div', { class: 'set-ico' + (opts.tone ? ' ico-' + opts.tone : '') }, icon(opts.ico)));
  }
  const main = el('div', { class: 'set-row-main' });
  main.append(el('div', { class: 'set-row-title' }, esc(title) + (opts.badge ? ` <span class="new-pill">${esc(opts.badge)}</span>` : '')));
  if (sub) main.append(el('div', { class: 'set-row-sub' }, esc(sub)));
  row.append(main);
  return { row, main };
}

function lockAfterLabel(v) { return v >= 300 ? t('5분 뒤') : v >= 60 ? t('1분 뒤') : t('바로'); }

function linkRow(title, sub, value, onClick, opts = {}) {
  const { row } = baseRow(title, sub, opts);
  if (value) {
    row.append(opts.pill
      ? el('div', { class: 'set-pill pill-' + opts.pill }, esc(value))
      : el('div', { class: 'set-row-val' }, esc(value)));
  }
  if (onClick) {
    row.innerHTML += icon('chev', 'chev');
    row.style.cursor = 'pointer';
    row.addEventListener('click', onClick);
  }
  return row;
}


function toggleRow(title, on, sub, onChange, opts = {}) {
  const { row } = baseRow(title, sub, opts);
  const sw = el('div', { class: 'switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on) });
  row.append(sw);
  row.style.cursor = 'pointer';
  row.addEventListener('click', async () => {
    const next = !sw.classList.contains('on');
    const ok = await onChange(next);
    if (ok === false) return;
    sw.classList.toggle('on', next);
    sw.setAttribute('aria-checked', String(next));
  });
  return row;
}

/** @param sub 설명 한 줄 (선택). onChange 가 false 를 돌려주면 고른 것을 되돌린다. */
function segmentedRow(title, values, labels, cur, onChange, sub = '') {
  const row = el('div', { class: 'set-row', style: 'flex-direction:column;align-items:stretch;gap:10px' });
  row.dataset.k = title;
  row.append(el('div', { class: 'set-row-title' }, esc(title)));
  const seg = el('div', { class: 'segmented' });
  let on = cur;
  const paint = () => [...seg.children].forEach((c, i) => c.classList.toggle('on', values[i] === on));
  values.forEach((v, i) => {
    const b = el('button', { class: v === cur ? 'on' : '', type: 'button' }, esc(labels[i]));
    b.addEventListener('click', async () => {
      const prev = on;
      on = v;
      paint();
      // 막힌 선택지를 눌렀으면 눌린 채로 두지 않는다 — 켜진 줄 알고 화면을 보러 간다
      if (await onChange(v) === false) { on = prev; paint(); }
    });
    seg.append(b);
  });
  row.append(seg);
  if (sub) row.append(el('div', { class: 'set-row-sub' }, esc(sub)));
  return row;
}

function sliderRow(title, cur, min, max, onChange) {
  const row = el('div', { class: 'set-row', style: 'flex-direction:column;align-items:stretch;gap:8px' });
  row.dataset.k = title;
  const head = el('div', { style: 'display:flex;justify-content:space-between;align-items:baseline' });
  head.append(el('div', { class: 'set-row-title' }, esc(title)));
  const val = el('div', { class: 'set-row-val' }, cur + 'px');
  head.append(val);
  const inp = el('input', { type: 'range', min, max, step: '1', value: cur, style: 'width:100%;accent-color:var(--accent)' });
  inp.addEventListener('input', () => { val.textContent = inp.value + 'px'; onChange(Number(inp.value)); });
  row.append(head, inp);
  return row;
}

function stepperRow(title, valueText, cur, min, max, onChange, sub) {
  const { row } = baseRow(title, sub);
  const box = el('div', { style: 'display:flex;align-items:center;gap:8px' });
  /* 값 칸의 '줄 너비 45%' 제한은 이 작은 상자 안에서는 너무 좁아 'Haftada …'로 잘렸다 (2026-11-15 의견 44번, 튀르키예어) — 제한을 풀고 길면 두 줄로 */
  const v = el('div', { class: 'set-row-val', style: 'min-width:54px;max-width:104px;text-align:center;white-space:normal;overflow:visible;overflow-wrap:anywhere;line-height:1.2' }, valueText);
  const mk = (delta, label) => {
    const b = el('button', { class: 'chip', type: 'button', style: 'width:34px;justify-content:center;padding:0' }, label);
    b.addEventListener('click', () => {
      cur = Math.max(min, Math.min(max, cur + delta));
      v.textContent = t('주 {n}회', { n: cur });
      onChange(cur);
    });
    return b;
  };
  box.append(mk(-1, '−'), v, mk(1, '+'));
  row.append(box);
  return row;
}

function timeRow(title, cur, onChange, opts = {}) {
  const { row } = baseRow(title, '', opts);
  const { wrap, input: inp } = timeInput(cur, {
    faceClass: 'set-time',
    faceStyle: 'display:inline-block;background:var(--hue-amber-bg);color:var(--hue-amber-2);'
         + 'border-radius:var(--radius-pill);padding:6px 12px;font-weight:700;font-size:.82rem',
  });
  inp.addEventListener('change', () => { if (inp.value) onChange(inp.value); });
  row.append(wrap);
  /* 줄 어디를 눌러도 시간 고르기 창 (2026-11-06 사용자: 시간 글자를 눌러야만 바뀌는 게 아니라 바를 눌러도) */
  row.classList.add('row-tap');
  row.addEventListener('click', (ev) => { if (ev.target.closest('.time-field')) return; wrap.click(); });
  return row;
}

/* ── 데이터 동작 ────────────────────────────────── */

/**
 * 백업 암호를 두 번 받는다. 이 암호를 잊으면 백업 파일은 못 연다 —
 * 앱 잠금과 같은 이유로 복구 수단이 없으므로 확인 입력을 반드시 거친다.
 * @returns {Promise<string|null>}
 */
async function askNewBackupPassword() {
  const p1 = await promptSheet({
    title: t('백업 암호 정하기'),
    text: t('이 암호로 백업 파일을 잠급니다. 앱 비밀번호와 달라도 돼요. 잊으면 백업을 열 수 없으니 꼭 기억해 두세요.'),
    placeholder: t('4자 이상'),
    ok: t('다음'),
    type: 'password',
  });
  if (!p1) return null;
  if (p1.length < 4) { toast(t('4자 이상으로 정해주세요.')); return null; }
  const p2 = await promptSheet({
    title: t('한 번 더 입력'),
    text: t('같은 암호를 다시 입력해 주세요.'),
    placeholder: t('백업 암호'),
    ok: t('확인'),
    type: 'password',
  });
  if (p2 === null) return null;
  if (p1 !== p2) { toast(t('두 암호가 서로 달라요.')); return null; }
  return p1;
}

async function exportBackup() {
  const backup = await import('../backup.js');
  const est = await backup.estimate();
  if (!est.entries) { toast(t('내보낼 글이 없어요.')); return; }

  const pw = await askNewBackupPassword();
  if (!pw) return;

  toast(t('백업 파일을 만드는 중…'));
  try {
    const data = await backup.createEncrypted(pw, { includePhotos: true });
    const name = `harukan-backup-${todayKey()}.json`;
    const json = JSON.stringify(data);
    const res = await backup.saveFile(name, json);
    await store.saveSettings({ lastBackupAt: Date.now() }, { silent: true });
    /* 저장 위치가 폴더·구글 드라이브면 거기에도 한 벌 (1.8.1). 실패해도 문서 폴더 저장은 끝났으니 이유만 알린다 */
    let extra = '';
    try { const AB = await import('../autobackup.js'); const d = await AB.copyManual(name, json); if (d) extra = ' ' + t('{where}에도 저장했어요.', { where: AB.destLabel(t, d) }); }
    catch (e) { const AB = await import('../autobackup.js'); const m = String(e?.message || e); extra = ' ' + t('고른 저장 위치에는 저장하지 못했어요: {why}', { why: AB.failText(t, m === 'folderlost' ? 'folderlost' : m.startsWith('drive:') ? m.slice(6) : 'error') }); }

    if (res.where === 'native') {
      // 저장은 됐다. 이제 다른 폰으로 옮길 수 있게 공유 창을 띄운다.
      const ok = await confirmSheet({
        title: t('{n}편을 저장했어요.', { n: data.summary.entries }),
        text: t('문서 폴더에 “{name}” 으로 저장했습니다. 새 폰으로 옮기려면 드라이브나 메일로 보내두세요.', { name: res.path || name }) + extra,
        ok: t('다른 앱으로 보내기'),
      });
      if (ok) { const sh = await backup.shareFile(res.uri, t('하루칸 백업')); analytics.design(sh ? 'backup:share_app:' + backup.shareAppTag() : 'backup:share_cancel'); }   // 어느 앱으로 보냈나 (광고분석 요청 2026-11-05)
    } else {
      toast(t('{n}편을 파일로 저장했어요.', { n: data.summary.entries }));
    }
  } catch (e) {
    console.error(e);
    // 실패했으면 절대 성공했다고 말하지 않는다
    toast(t('백업 파일을 저장하지 못했어요. 저장 공간을 확인해 주세요.'));
  }
}

async function exportMarkdown() {
  const backup = await import('../backup.js');
  const md = store.toMarkdown(store.realLive());   // 예시 글은 빼고 (1.6.5)
  const name = `harukan-${todayKey()}.md`;
  try {
    const res = await backup.saveFile(name, md, 'text/markdown');
    if (res.where === 'native') {
      const ok = await confirmSheet({
        title: t('마크다운으로 내보냈어요.'),
        text: t('문서 폴더에 “{name}” 으로 저장했습니다. 이 파일은 암호가 걸려 있지 않아요.', { name: res.path || name }),
        ok: t('다른 앱으로 보내기'),
      });
      if (ok) await backup.shareFile(res.uri, t('하루칸 일기'));
    } else {
      toast(t('마크다운으로 내보냈어요.'));
    }
  } catch (e) {
    console.error(e);
    toast(t('파일을 저장하지 못했어요. 저장 공간을 확인해 주세요.'));
  }
}

async function importBackup() {
  /* 불러오기(복원)는 플러스 — 안내 창으로 알리고 플러스 화면으로 (2026-11-01 사용자 결정, 공지에는 넣지 않음) */
  if (!plus.canRestore()) {
    analytics.design('backup:restore:locked');
    plus.lockSheet('restore', t('백업 불러오기는 하루칸 플러스 기능이에요'), t('백업 파일 만들기는 무료예요. 다른 기기에서 만든 백업을 이 기기로 불러와 여러 기기에서 쓰려면 플러스가 필요해요.'));
    return;
  }
  const backup = await import('../backup.js');
  const picked = await backup.pickFile();
  if (!picked) return;

  let data;
  try { data = JSON.parse(picked.text); }
  catch { toast(t('파일을 읽지 못했어요. 하루칸 백업 파일이 맞나요?')); return; }

  const kind = backup.detect(data);
  if (!kind) { toast(t('파일을 읽지 못했어요. 하루칸 백업 파일이 맞나요?')); return; }

  try {
    if (kind === backup.KIND_RAW) return await restoreRaw(data);
    if (kind === backup.KIND_ENC) return await restoreEncrypted(backup, data);
    return await restorePlain(data);                      // 옛 평문 백업
  } catch (e) {
    console.error(e);
    toast(e?.message || t('가져오지 못했어요.'));
  }
}

/** 암호화된 백업 — 암호를 받아 풀고 합친다 */
async function restoreEncrypted(backup, data) {
  const n = data.summary?.entries ?? 0;
  const pw = await promptSheet({
    title: t('백업 암호를 입력하세요'),
    text: t('{n}편이 들어 있어요. 이 백업을 만들 때 정한 암호가 필요합니다.', { n }),
    placeholder: t('백업 암호'),
    ok: t('열기'),
    type: 'password',
  });
  if (!pw) return;

  toast(t('여는 중…'));
  const inner = await backup.decrypt(data, pw);
  if (!inner) { toast(t('암호가 맞지 않아요.')); return; }

  const ok = await confirmSheet({
    title: t('가져올까요?'),
    text: t('{n}편이 들어 있어요. 같은 글은 건너뛰고 없는 글만 추가합니다. 지금 데이터는 지워지지 않아요.',
      { n: (inner.entries || []).length }),
    ok: t('가져오기'),
  });
  if (!ok) return;
  const r = await store.importJSON(inner, { mode: 'merge' });
  await (await import('../app.js')).afterRestore();
  toast(t('{n}편을 가져왔어요. (중복 {m}편 제외)', { n: r.added, m: r.skipped }));
}

/** 옛 평문 백업 (version 1) — 그대로 받아준다 */
async function restorePlain(data) {
  const ok = await confirmSheet({
    title: t('가져올까요?'),
    text: t('{n}편이 들어 있어요. 같은 글은 건너뛰고 없는 글만 추가합니다. 지금 데이터는 지워지지 않아요.',
      { n: (data.entries || []).length }),
    ok: t('가져오기'),
  });
  if (!ok) return;
  const r = await store.importJSON(data, { mode: 'merge' });
  await (await import('../app.js')).afterRestore();
  toast(t('{n}편을 가져왔어요. (중복 {m}편 제외)', { n: r.added, m: r.skipped }));
}

/**
 * 원본(raw) 백업 되돌리기 — 비밀번호를 잊었을 때 빼둔 그 파일.
 * 암호화된 레코드를 통째로 되돌리므로 지금 데이터를 덮어쓴다.
 * 되돌린 뒤에는 그때 쓰던 비밀번호로 열어야 한다.
 */
async function restoreRaw(data) {
  const n = (data.entries || []).length;
  const ok = await confirmSheet({
    title: t('원본 백업을 되돌릴까요?'),
    text: t('{n}편이 들어 있어요. 이 파일은 그때 쓰던 비밀번호로 잠겨 있습니다. 되돌리면 지금 이 기기의 글과 잠금 설정을 덮어씁니다.', { n }),
    ok: t('되돌리기'),
    danger: true,
  });
  if (!ok) return;
  const r = await store.importRaw(data);
  await confirmSheet({
    title: t('되돌렸어요.'),
    text: t('글 {n}편을 되돌렸습니다. 앱을 다시 시작하면 그때 쓰던 비밀번호로 열 수 있어요.', { n: r.entries }),
    ok: t('확인'),
  });
  location.reload();
}

/* ── 정확 알람 권한 안내 ────────────────────────
   안드로이드 13+ 는 "정해진 시각에 울리는 알림"에 별도 권한을 요구한다.
   그냥 시스템 화면으로 튕겨보내면 사용자가 왜 이게 뜨는지 모르므로 먼저 설명한다. */
/* askExactAlarm 은 app.js 로 옮겼다 — 일정 알림도 같은 안내를 써야 하는데,
   화면 파일에 갇혀 있으면 다른 화면에서 못 쓴다. */

/* 비밀번호 설정·변경·끄기는 전용 화면(views/passcode.js)에서 처리한다.
   한 번 입력 → 다시 확인하는 흐름이 시트로는 제대로 안 나온다. */

/* 백업·복원 화면(views/backup.js)이 같은 줄 모양·흐름을 쓴다 (2026-11-05) */
export { group, linkRow, toggleRow, exportBackup, importBackup, askNewBackupPassword, restoreEncrypted };

