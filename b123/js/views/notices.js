/* ===========================================================
   views/notices.js — 공지사항 (#/notices, 1.7.0)
   업데이트 소식을 최신순으로. 맨 위(최신) 공지는 펼쳐 두고 나머지는 접는다.
   이 화면을 열면 안 읽음 표시(종 아이콘의 빨간 점)가 꺼진다.
   =========================================================== */

import * as N from '../notices.js';
import { t } from '../i18n.js';
import { back, go } from '../app.js';
import { el, esc, icon } from '../ui.js';
import * as analytics from '../analytics.js';
import * as board from '../board.js';

export async function render(root) {
  await N.load();
  const wasUnread = N.hasUnreadLocal();
  const unreadB = new Set(N.visible().filter((n) => N.isUnreadBoard(n)).map((n) => n.id));   // 서버 공지 안 읽음 (1.9.1)
  const firstLocal = N.latestLocal();
  await N.markRead();
  analytics.design('notice:list_view');

  N.visible().forEach((n, i) => {   // 앱 버전에 맞는 공지만 (2026-11-01)
    const card = el('div', { class: 'card notice-card' + (i === 0 ? ' open' : '') });
    const head = el('button', { class: 'notice-head', type: 'button' });
    head.innerHTML =
      `<span class="notice-ico">${icon('spark')}</span>
       <span class="notice-main"><span class="notice-title">${esc(N.titleOf(n))}${(n.board ? unreadB.has(n.id) : (n === firstLocal && wasUnread)) ? ' <span class="new-pill">NEW</span>' : ''}</span>
       <span class="notice-date">${esc(N.dateOf(n))}</span></span>
       <span class="notice-chev">${icon('chev', 'chev')}</span>`;
    const body = el('ul', { class: 'notice-items' });
    body.innerHTML = N.itemsHtml(n, esc);   // 항목마다 그림이 붙는 공지 (1.8.9)
    head.addEventListener('click', () => card.classList.toggle('open'));
    card.append(head);
    /* 공지 그림 (1.8.5~) — 펼쳤을 때 목록 위에 */
    if (n.image) { const pic = el('div', { class: 'notice-pic' }); pic.innerHTML = N.imageHtml(n); body.prepend(el('li', { class: 'notice-pic-li', style: 'list-style:none;margin-left:0;padding-left:0' }, pic.innerHTML)); }
    card.append(body);
    /* 서버 공지(board.js, 1.9.1): 서버가 정한 버튼 */
    if (n.board) {
      const act = board.actionOf(n.board);
      if (act) {
        const b = el('button', { class: 'btn btn-primary notice-act', type: 'button' }, esc(act.label));
        b.addEventListener('click', (ev) => { ev?.stopPropagation?.(); analytics.design('board:' + String(n.board.id).slice(0, 32) + ':list_cta'); act.run(); });
        card.append(b);
      }
    }
    /* 의견 보내기 버튼이 붙는 공지 (1.7.4) */
    if (n.action === 'feedback') {
      const b = el('button', { class: 'btn btn-primary notice-act', type: 'button' }, esc(t('의견 보내기')));
      b.addEventListener('click', () => { analytics.design('notice:list_feedback'); go('/feedback'); });
      card.append(b);
    }
    /* 메모칸 공지 (패치 114): [메모칸 받기] */
    if (n.action === 'memokan') {
      const getIt = (ev) => { ev?.stopPropagation?.(); import('../promo.js').then((P) => P.getApp('list')).catch(() => {}); };
      const b = el('button', { class: 'btn btn-primary notice-act', type: 'button' }, esc(t('메모칸 받기')));
      b.addEventListener('click', getIt);
      card.append(b);
      card.querySelectorAll('.notice-shot[src*="/memokan.webp"]').forEach((im) => { im.style.cursor = 'pointer'; im.addEventListener('click', getIt); });
    }
    /* 동기화 공지 (패치 120): [동기화 켜기] → 백업·복원 */
    if (n.action === 'sync') {
      const b = el('button', { class: 'btn btn-primary notice-act', type: 'button' }, esc(t('동기화 켜기')));
      b.addEventListener('click', (ev) => { ev?.stopPropagation?.(); analytics.design('notice:list_sync'); go('/backup'); });
      card.append(b);
    }
    /* 탁상시계 공지 (1.8.8): 그림·버튼을 누르면 탁상시계 */
    if (n.action === 'clock') {
      const openClock = (ev) => { ev?.stopPropagation?.(); analytics.design('notice:list_clock'); import('../deskclock.js').then((D) => D.show()).catch(() => {}); };
      const b = el('button', { class: 'btn btn-primary notice-act', type: 'button' }, esc(t('탁상시계 열기')));
      b.addEventListener('click', openClock);
      card.append(b);
      card.querySelector('.notice-img')?.addEventListener('click', openClock);
    }
    root.append(card);
  });
  return { title: t('공지사항'), left: { icon: 'back', onClick: back } };
}
