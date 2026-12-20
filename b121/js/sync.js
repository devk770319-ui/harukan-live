/* ===========================================================
   sync.js — 여러 기기에서 쓰기 (구글 드라이브로 맞추기)
   2026-12-01 사용자: '하루칸도 여러 디바이스에서 사용하려면 구글 드라이브를 사용하면 가능하지 않아?' → '무료 기능으로'

   · 어디에: 사용자 본인의 구글 드라이브 'Harukan' 폴더 (자동 백업과 같은 연결, drive.file 권한 — 하루칸이 만든 파일만 보인다).
     우리 서버에는 아무것도 가지 않는다.
       harukan-sync.json          맞추기 장부: 글·일정 전부 + 지운 흔적 + 사진 목록 (동기화 암호로 잠금)
       harukan-sync-p-<사진id>     사진 한 장씩 (동기화 암호로 잠금) — 한 번 올린 사진은 다시 올리지 않는다
   · 암호: 사용자가 처음 켤 때 정하는 '동기화 암호'. 다른 기기에서도 같은 암호를 넣는다. 이 폰에만 저장(메타 syncPw).
   · 맞추는 규칙
       글·일정마다 '고친 시각(updatedAt)'이 더 늦은 쪽이 이긴다. 휴지통(deletedAt)도 고친 것으로 친다.
       완전히 지운 글·일정은 흔적(syncTomb: id → 지운 시각)을 남겨, 지운 뒤에 고치지 않았으면 다른 기기에서도 지운다.
       둘러보기 예시 글(demo)은 맞추지 않는다. 동영상·습관·설정은 아직 맞추지 않는다(기기마다 따로).
   · 언제: 앱을 열 때 · 글·일정을 저장한 뒤 조금 있다가 · 앱으로 돌아올 때 · [지금 맞추기].
     잠금을 풀기 전에는 하지 않는다(글을 읽을 수 없으니).
   · 동시에 두 기기가 올리면: 올리기 직전에 장부가 그사이 바뀌었는지 보고, 바뀌었으면 한 번 더 받아서 합친다.
   =========================================================== */
import * as store from './store.js';
import * as plans from './plans.js';
import * as C from './crypto.js';
import * as analytics from './analytics.js';

const MAN = 'harukan-sync.json';
const PHP = 'harukan-sync-p-';
const K_ON = 'syncOn', K_PW = 'syncPw', K_LAST = 'syncLast';
const TOMB_KEEP = 400 * 864e5;           // 지운 흔적은 400일까지 (그 뒤엔 오래 안 켠 기기에서 되살아날 수 있지만 장부가 끝없이 커지지 않게)

/* 드라이브 다리: 폰은 앱 본체의 BackupDest(DriveBackup.java), PC(윈도우 하루칸)는 같은 모양의 window.hkDrive (harukan-windows/desktop/gdrive.js).
   둘 다 내 드라이브 'Harukan' 폴더·drive.file · 같은 이름은 덮어쓰기 — 그래서 폰과 PC 가 같은 장부를 본다 (2026-12-07) */
function BD() { return window.hkDrive || window.Capacitor?.Plugins?.BackupDest || null; }
/* 목록: 폰은 driveFiles(1.9.2+). 1.8.1~1.9.1 의 driveList 는 네이티브 버그로 늘 빈 목록이라, 그 앱에서 켜면 장부를 못 보고 덮어쓴다 (2026-12-15 실기에서 확인) */
function listFn() { const p = BD(); return window.hkDrive ? p?.driveList : p?.driveFiles; }
/** 이 앱에서 쓸 수 있나 (폰은 목록이 제대로 오는 앱 본체 1.9.2+, PC 는 hkDrive) */
export function available() { const p = BD(); return !!(listFn() && p?.driveUpload && p?.driveDownload); }

export async function isOn() { return !!(await store.metaGet(K_ON, false)); }
export async function lastInfo() { return store.metaGet(K_LAST, null); }   // { at, pulled, pushed, err }

/* ── 열쇠 (같은 암호·소금이면 다시 만들지 않는다) ── */
let keyMemo = null;
async function keyFor(pw, salt, iter) {
  const tag = pw + '|' + salt + '|' + iter;
  if (keyMemo?.tag === tag) return keyMemo.key;
  const key = await C.deriveKey(pw, salt, iter);
  keyMemo = { tag, key };
  return key;
}

/* ── 드라이브 ── */
async function findManifest() {
  const r = await listFn().call(BD(), { prefix: MAN });
  return (r?.files || []).find((f) => f.name === MAN) || null;
}
async function readManifest(f) {
  if (!f) return null;
  const r = await BD().driveDownload({ id: f.id, text: true });
  try { const j = JSON.parse(r?.text || ''); return j && j.app === 'harukan' && j.kind === 'sync' ? j : null; } catch { return null; }
}
const why = (e) => String(e?.message || e || '').replace(/^Error:\s*/, '').slice(0, 40);

/** 드라이브에 장부가 이미 있나 (다른 기기에서 먼저 켰나) */
export async function remoteExists() {
  if (!available()) return false;
  try { return !!(await findManifest()); } catch { return false; }
}

/** 암호가 드라이브 장부와 맞는지 (없으면 true) */
export async function checkPassword(pw) {
  const m = await readManifest(await findManifest());
  if (!m) return true;
  try { const key = await keyFor(pw, m.salt, m.iter); await C.decryptJSON(key, m.check); return true; } catch { return false; }
}

/** 켜기: 암호 확인 → 저장 → 바로 한 번 맞춘다 */
export async function enable(pw) {
  if (!(await checkPassword(pw))) throw new Error('badpw');
  await store.metaSet(K_PW, pw);
  await store.metaSet(K_ON, true);
  analytics.design('sync:on');
  return syncNow('enable');
}
export async function disable() {
  await store.metaSet(K_ON, false);
  analytics.design('sync:off');
}

/* ── 맞추기 ── */
let running = null;
let onApplied = null;
/** 다른 기기 것을 받아 화면이 바뀌어야 할 때 부를 함수 (app.js 가 넣는다) */
export function setOnApplied(fn) { onApplied = fn; }

export function syncNow(reason = 'manual') {
  if (running) return running;
  running = (async () => {
    try { return await doSync(reason); }
    finally { running = null; }
  })();
  return running;
}

let timer = null;
/** 조금 있다가 맞춘다 (저장할 때마다 바로 올리지 않게) */
export function schedule(reason = 'change', ms = 20000) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try { if (await isOn()) await syncNow(reason); } catch { /* 결과는 lastInfo 에 남는다 */ }
  }, ms);
}

async function readyToRead() {
  /* 잠금을 풀기 전(글을 못 읽는 상태)이면 하지 않는다 — 빈 목록을 '다 지웠다'로 올리면 안 된다 */
  const raw = await store.rawEntryCount();
  return !(raw > 0 && store.all().length + store.unreadableCount() < raw);
}

async function doSync(reason, attempt = 0) {
  if (!available()) throw new Error('unsupported');
  if (!(await isOn())) throw new Error('off');
  const pw = await store.metaGet(K_PW, '');
  if (!pw) throw new Error('nopassword');
  if (!(await readyToRead())) throw new Error('locked');
  const t0 = Date.now();
  const res = { pulled: 0, pushed: 0, gone: 0, photosUp: 0, photosDown: 0 };
  try {
    /* 1) 드라이브 장부 받기 */
    const mf = await findManifest();
    const m = await readManifest(mf);
    let salt, iter, key, R = { entries: [], plans: [], tomb: {}, photos: {} };
    if (m) {
      salt = m.salt; iter = m.iter;
      key = await keyFor(pw, salt, iter);
      try { await C.decryptJSON(key, m.check); } catch { throw new Error('badpw'); }
      R = { ...R, ...(await C.decryptJSON(key, m.sec)) };
    } else {
      salt = C.b64(C.randomBytes(16)); iter = C.ITER;
      key = await keyFor(pw, salt, iter);
    }

    /* 2) 지운 흔적 합치기 (늦은 시각) */
    const LT = (await store.metaGet('syncTomb', {})) || {};
    const tomb = { e: {}, p: {} };
    for (const k of ['e', 'p']) for (const src of [R.tomb?.[k] || {}, LT[k] || {}]) for (const [id, ts] of Object.entries(src)) tomb[k][id] = Math.max(tomb[k][id] || 0, ts);
    const cut = Date.now() - TOMB_KEEP;
    for (const k of ['e', 'p']) for (const [id, ts] of Object.entries(tomb[k])) if (ts < cut) delete tomb[k][id];
    /* 백업에서 복원한 글·일정은 지운 흔적보다 앞선다 (store.importRaw 가 남긴 syncRevive, 2026-12-15) */
    const RV = await store.metaGet('syncRevive', null);
    if (RV) for (const k of ['e', 'p']) for (const id of RV[k] || []) delete tomb[k][id];

    /* 3) 글 */
    const Lm = new Map(store.all().filter((e) => !e.demo).map((e) => [e.id, e]));
    const Rm = new Map((R.entries || []).map((e) => [e.id, e]));
    const outE = [];
    const needPhotos = new Set();
    for (const id of new Set([...Lm.keys(), ...Rm.keys()])) {
      const l = Lm.get(id), r = Rm.get(id);
      const tt = tomb.e[id];
      if (tt && (!l || (l.updatedAt || 0) <= tt) && (!r || (r.updatedAt || 0) <= tt)) {
        if (l) { await store.hardDelete(id); res.gone++; }
        continue;
      }
      if (tt) delete tomb.e[id];                                    // 지운 뒤에 다시 고쳤다 → 살린다
      let win = l || r;
      if (l && r) {
        win = (r.updatedAt || 0) > (l.updatedAt || 0) ? r : l;
        /* 고친 게 아닌 표시(읽은 때·열어 본 때)는 늦은 쪽을 남긴다 */
        win = { ...win, lastReadAt: Math.max(l.lastReadAt || 0, r.lastReadAt || 0) || null, openedAt: l.openedAt || r.openedAt || null };
      }
      const marksDiffer = l && ((win.lastReadAt || null) !== (l.lastReadAt || null) || (win.openedAt || null) !== (l.openedAt || null));
      if (win !== l && (!l || (win.updatedAt || 0) > (l.updatedAt || 0) || marksDiffer)) {
        await store.put({ ...win }, { silent: true, touch: false });
        if (!l || (win.updatedAt || 0) > (l.updatedAt || 0)) res.pulled++;
      }
      if (!r || (win.updatedAt || 0) > (r.updatedAt || 0)) res.pushed++;
      outE.push(win);
      for (const pid of win.photos || []) needPhotos.add(pid);
    }

    /* 4) 일정 */
    await plans.loadAll();
    const Lp = new Map(plans.all().map((p) => [p.id, p]));
    const Rp = new Map((R.plans || []).map((p) => [p.id, p]));
    const outP = [];
    for (const id of new Set([...Lp.keys(), ...Rp.keys()])) {
      const l = Lp.get(id), r = Rp.get(id);
      const tt = tomb.p[id];
      if (tt && (!l || (l.updatedAt || 0) <= tt) && (!r || (r.updatedAt || 0) <= tt)) {
        if (l) { await plans.dropForSync(id); res.gone++; }
        continue;
      }
      if (tt) delete tomb.p[id];
      const win = !l ? r : !r ? l : ((r.updatedAt || 0) > (l.updatedAt || 0) ? r : l);
      if (win !== l) { await plans.putKeep({ ...win }); res.pulled++; }
      else if (!r || (l.updatedAt || 0) > (r.updatedAt || 0)) res.pushed++;
      outP.push(win);
    }

    /* 5) 사진: 없는 쪽으로 보낸다 */
    const photos = { ...(R.photos || {}) };
    const have = new Set(await store.photoKeys());
    let budget = 40;                                   // 한 번에 40장까지 — 처음 켤 때 사진이 많아도 오래 붙잡지 않게, 나머지는 곧바로 이어서
    for (const pid of needPhotos) {
      if (budget <= 0) { res.more = true; break; }
      if (have.has(pid) && !photos[pid]) {
        budget--;
        const d = await store.getPhoto(pid);
        if (!d) continue;
        const sec = await C.encryptJSON(key, d);
        const up = await BD().driveUpload({ name: PHP + pid, text: JSON.stringify({ sec }), mime: 'application/json' });
        if (up?.id) { photos[pid] = up.id; res.photosUp++; }
      } else if (!have.has(pid) && photos[pid]) {
        budget--;
        try {
          const dl = await BD().driveDownload({ id: photos[pid], text: true });
          const d = await C.decryptJSON(key, JSON.parse(dl.text).sec);
          if (d) { await store.putPhotoAs(pid, d); res.photosDown++; }
        } catch (e) { if (/404/.test(why(e))) delete photos[pid]; }
      }
    }
    /* 쓰는 글이 없어진 사진은 드라이브에서도 정리 */
    for (const [pid, fid] of Object.entries(photos)) {
      if (needPhotos.has(pid)) continue;
      try { await BD().driveDelete({ id: fid }); } catch { /* 다음에 */ }
      delete photos[pid];
    }

    /* 6) 올리기 — 그사이 다른 기기가 올렸으면 한 번 더 받아 합친다 */
    const changed = res.pushed || res.photosUp || res.gone || !m || JSON.stringify(tomb) !== JSON.stringify(R.tomb || {}) || outE.length !== (R.entries || []).length || outP.length !== (R.plans || []).length;
    if (changed) {
      const now = await findManifest();
      if (mf && now && now.mtime && mf.mtime && now.mtime !== mf.mtime && attempt < 1) return doSync(reason, attempt + 1);
      const payload = { at: Date.now(), entries: outE, plans: outP, tomb, photos };
      const man = { app: 'harukan', kind: 'sync', v: 1, salt, iter, check: await C.encryptJSON(key, C.VERIFY_TEXT || 'harukan-ok'), sec: await C.encryptJSON(key, payload) };
      await BD().driveUpload({ name: MAN, text: JSON.stringify(man), mime: 'application/json' });
    }
    await store.metaSet('syncTomb', tomb);
    if (RV) await store.metaSet('syncRevive', null);
    if (res.pulled || res.gone || res.photosDown) {
      await store.loadAll();
      await plans.loadAll();
      try { onApplied?.(res); } catch { /* */ }
    }
    const info = { at: Date.now(), ...res, err: null, ms: Date.now() - t0 };
    await store.metaSet(K_LAST, info);
    if (res.more) schedule('more', 3000);
    analytics.design('sync:ok:' + reason);
    return info;
  } catch (e) {
    const err = why(e);
    await store.metaSet(K_LAST, { ...(await lastInfo() || {}), err, errAt: Date.now() });
    analytics.design('sync:err:' + (err.split(':')[0].replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 24) || 'unknown'));
    throw e;
  }
}
