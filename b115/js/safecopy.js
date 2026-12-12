/* ===========================================================
   safecopy.js — 일기 안전 사본 (2026-12-04)
   왜: '앱을 열었더니 일기가 전부 지워졌다'(리뷰·의견 5건, 분석으로 100여 건) — 에뮬레이터에서 두 번 재현했다.
       폰 저장 공간이 꽉 차서 쓰기가 실패하면, 그 뒤 공간이 생겼을 때 안드로이드 웹뷰가 IndexedDB(일기·사진·설정)를
       통째로 지운다. localStorage 는 남는다. 웹뷰 저장소는 앱이 막을 수 없다.
   무엇: 웹뷰 저장소가 아닌 앱 전용 파일 폴더(Capacitor Filesystem 'DATA' = 앱 files 폴더)에 사본을 둔다.
       이 폴더는 웹뷰가 지우지 못하고, 앱을 지울 때만 함께 지워진다.
         safecopy/core.json     글·일정·설정(meta) 원본 레코드 그대로 — 잠금을 켠 사람의 글은 암호화된 채
         safecopy/p/<id>.json   사진 한 장씩 (원본 레코드, 한 번 쓰면 다시 쓰지 않는다)
         safecopy/m/<키>.json   큰 설정 값(배경으로 고른 내 사진 등) — 바뀔 때만
   언제 쓰나: 저장소에 쓰기가 끝날 때마다 조금 있다가(묶어서), 앱을 떠날 때.
       저장소에 '설정'이 없으면(새로 설치했거나 웹뷰가 지운 상태) 사본을 덮어쓰지 않는다.
   되살리기: 앱을 켤 때 저장소에 글도 설정도 없는데(웹뷰가 지운 모습) 사본이 있으면 그대로 되살린다.
       사용자가 글을 하나씩 다 지운 경우는 설정이 남아 있으므로 되살리지 않는다.
       앱의 '초기화'(store.wipeEverything)는 사본도 지운다.
   =========================================================== */
import * as store from './store.js';
import * as analytics from './analytics.js';

const CORE = 'safecopy/core.json';
const PDIR = 'safecopy/p';
const MDIR = 'safecopy/m';
const BIG = 100 * 1024;           // 이보다 큰 설정 값은 따로 파일로 (바뀔 때만 다시 쓴다)
const PHOTOS_PER_RUN = 30;        // 한 번에 사진 30장까지 — 처음엔 나눠서, 공간이 적은 폰을 한꺼번에 채우지 않게

function FS() { return window.Capacitor?.Plugins?.Filesystem || null; }
export function available() {
  const f = FS();
  return !!(f?.writeFile && f?.readFile && (window.Capacitor?.isNativePlatform?.() || window.__hkSCTest === true));   // __hkSCTest: 시험(rt_safecopy)에서만
}
const W = (path, data) => FS().writeFile({ path, data, directory: 'DATA', encoding: 'utf8', recursive: true });
const R = async (path) => (await FS().readFile({ path, directory: 'DATA', encoding: 'utf8' }))?.data;
async function LS(path) {
  try { const r = await FS().readdir({ path, directory: 'DATA' }); return (r?.files || []).map((f) => (typeof f === 'string' ? f : f.name)); }
  catch { return []; }
}
const DEL = (path) => FS().deleteFile({ path, directory: 'DATA' }).catch(() => {});
const fname = (id) => String(id).replace(/[^A-Za-z0-9_\-]/g, '_') + '.json';
const bucket = (x) => (x >= 100 ? '100plus' : x >= 30 ? '30plus' : x >= 10 ? '10plus' : x >= 3 ? '3plus' : String(x));

const getAll = (name) => store._reqP(store._tx([name]).objectStore(name).getAll());
const getKeys = (name) => store._reqP(store._tx([name]).objectStore(name).getAllKeys());
const getOne = (name, k) => store._reqP(store._tx([name]).objectStore(name).get(k));
const putOne = (name, v) => store._reqP(store._tx([name], 'readwrite').objectStore(name).put(v));

/* ── 쓰기 ── */
let busy = false, again = false, timer = null, photoPauseUntil = 0;
export function schedule(reason = 'write', ms = 4000) {
  if (!available()) return;
  clearTimeout(timer);
  timer = setTimeout(() => { save(reason).catch(() => {}); }, ms);
}

export async function save(reason = 'manual') {
  if (!available()) return null;
  if (busy) { again = true; return 'busy'; }
  busy = true; again = false;
  try {
    /* 설정이 없는 저장소(새 설치·웹뷰가 지운 상태)로 좋은 사본을 덮지 않는다 */
    if (!(await getOne('meta', 'settings'))) return 'skip-empty';
    const [entries, meta, plans] = await Promise.all([getAll('entries'), getAll('meta'), getAll('plans')]);
    const small = [];
    let sig = {};
    try { sig = JSON.parse(localStorage.getItem('hk.scSig') || '{}'); } catch { sig = {}; }
    for (const m of meta) {
      let s = '';
      try { s = JSON.stringify(m.v) || ''; } catch { s = ''; }
      if (s.length > BIG) {
        small.push({ k: m.k, $file: true });
        const sg = s.length + ':' + s.slice(-48);
        if (sig[m.k] !== sg) { await W(`${MDIR}/${fname(m.k)}`, JSON.stringify({ k: m.k, v: m.v })); sig[m.k] = sg; }
      } else small.push(m);
    }
    try { localStorage.setItem('hk.scSig', JSON.stringify(sig)); } catch { /* */ }
    const core = { app: 'harukan', kind: 'safecopy', v: 1, at: Date.now(), entries, meta: small, plans };
    const text = JSON.stringify(core);
    /* 다 쓴 다음 바꿔 끼운다 — 쓰다가 끊겨도 옛 사본은 그대로 남는다 */
    await W(CORE + '.tmp', text);
    try { await FS().rename({ from: CORE + '.tmp', to: CORE, directory: 'DATA', toDirectory: 'DATA' }); }
    catch { await W(CORE, text); DEL(CORE + '.tmp'); }

    /* 사진: 아직 안 쓴 것만, 한 번에 30장까지 */
    if (Date.now() > photoPauseUntil) {
      const have = new Set(await LS(PDIR));
      const ids = await getKeys('photos');
      let n = 0;
      for (const id of ids) {
        const f = fname(id);
        if (have.has(f)) continue;
        if (n >= PHOTOS_PER_RUN) { again = true; break; }
        const rec = await getOne('photos', id);
        if (!rec) continue;
        try { await W(`${PDIR}/${f}`, JSON.stringify(rec)); n++; have.add(f); }
        catch { photoPauseUntil = Date.now() + 6 * 3600e3; analytics.design('safecopy:photo_fail'); break; }   // 공간이 없으면 몇 시간 쉰다
      }
      /* 지운 사진은 사본에서도 정리 */
      const live = new Set(ids.map(fname));
      for (const f of have) if (!live.has(f)) await DEL(`${PDIR}/${f}`);
    }
    try { localStorage.setItem('hk.scAt', String(Date.now())); } catch { /* */ }
    return 'ok';
  } catch (e) {
    analytics.design('safecopy:fail:' + String(e?.name || 'err').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 24));
    return 'fail';
  } finally {
    busy = false;
    if (again) schedule('more', 6000);
  }
}

/** 앱의 '초기화' — 사본도 지운다 */
export async function clear() {
  if (!available()) return;
  try { await FS().rmdir({ path: 'safecopy', directory: 'DATA', recursive: true }); } catch { /* 없으면 그만 */ }
  try { localStorage.removeItem('hk.scSig'); localStorage.removeItem('hk.scAt'); } catch { /* */ }
}

/* ── 되살리기 ── */
/** 앱을 켤 때(설정을 읽기 전에) 부른다. 웹뷰가 지운 모습이고 사본이 있으면 되살린다 → { entries, photos } 또는 null */
export async function restoreIfWiped({ onProgress } = {}) {
  if (!available()) return null;
  const raw = await store.rawEntryCount();
  const settings = await getOne('meta', 'settings');
  if (raw > 0 || settings) return null;                       // 저장소가 살아 있다 (또는 사용자가 글만 지웠다)
  let core = null;
  try { core = JSON.parse(await R(CORE)); } catch { core = null; }
  const prev = +(localStorage.getItem('hk.entryCount') || 0);
  const snum = +(localStorage.getItem('ga.snum') || 0);
  if (!core || core.app !== 'harukan' || core.kind !== 'safecopy') {
    if (prev > 0 || snum > 3) {
      analytics.design('store:reset_suspect:nocopy:' + bucket(prev));   // 이 기능 전에 지워진 경우 — 되살릴 사본이 없다
      try { localStorage.setItem('hk.wipeSeenAt', JSON.stringify({ at: Date.now(), prev })); } catch { /* */ }
    }
    return null;
  }
  const t0 = Date.now();
  /* 1) 사진 먼저 (중간에 끊겨도 다음에 켤 때 처음부터 다시 — 설정을 마지막에 넣으니까) */
  const pfiles = await LS(PDIR);
  let photos = 0;
  for (const f of pfiles) {
    try { const rec = JSON.parse(await R(`${PDIR}/${f}`)); if (rec?.id) { await putOne('photos', rec); photos++; } } catch { /* 그 사진만 건너뜀 */ }
    if (onProgress && photos % 10 === 0) { try { onProgress(photos, pfiles.length); } catch { /* */ } }
  }
  /* 2) 큰 설정 값 */
  for (const m of core.meta || []) {
    if (!m.$file) continue;
    try { const v = JSON.parse(await R(`${MDIR}/${fname(m.k)}`)); if (v?.k) await putOne('meta', v); } catch { /* */ }
  }
  /* 3) 글·일정·설정 — 설정이 마지막(이게 들어가야 '살아 있는 저장소'로 본다) */
  for (const e of core.entries || []) await putOne('entries', e);
  for (const p of core.plans || []) await putOne('plans', p);
  const metas = (core.meta || []).filter((m) => !m.$file);
  for (const m of metas.filter((x) => x.k !== 'settings')) await putOne('meta', m);
  const st = metas.find((x) => x.k === 'settings');
  if (st) await putOne('meta', st);
  else await putOne('meta', { k: 'settings', v: {} });
  const n = (core.entries || []).length;
  analytics.design('store:restored:' + bucket(n) + ':ph' + bucket(photos));
  try { localStorage.setItem('hk.restoredAt', JSON.stringify({ at: Date.now(), n, photos, copyAt: core.at })); } catch { /* */ }   // 문의가 오면 확인용
  return { entries: n, photos, ms: Date.now() - t0, at: core.at };
}
