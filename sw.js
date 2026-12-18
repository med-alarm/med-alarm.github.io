// 알림 도우미 (서비스 워커)
// 서버는 "지금 알림 보낼 때"라는 신호만 보낸다(내용 없음). 무슨 약·몇 시 알림인지는 이 휴대폰에 저장된 일정에서 찾아서 띄운다.
'use strict';
importScripts('store.js');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil(onPush()));

const ICON = 'favicon-192.png';
const EARLY = 60e3, LATE = 45 * 60e3;          // 예정 1분 전 ~ 45분 뒤 사이의 알림을 지금 것으로 봄 (서버가 1분마다 발송)

async function onPush() {
  const now = Date.now(), dose = [], once = [];
  let regs = [];
  try { regs = await DB.all(); } catch (e) { /* 저장소를 못 읽으면 기본 문구로 */ }
  for (const r of regs) {
    let changed = false;
    for (const a of r.alarms || []) {
      if (a.shown || a.at > now + EARLY || a.at < now - LATE) continue;
      a.shown = 1; changed = true;
      (a.kind === 'dose' ? dose : once).push(a);
    }
    if (changed) { try { await DB.put(r); } catch (e) { /* 다음 알림에 영향 없음 */ } }
  }
  const shows = [];
  if (dose.length) {
    // 같은 시각에 약이 여럿이면 알림 하나로: 제목 "감기약 · 피부과약"
    const titles = [...new Set(dose.map(a => a.title))];
    const body = dose.length === 1 ? dose[0].body : `${dose[0].tm} · 약 드실 시간이에요`;
    shows.push(show(titles.join(' · '), body, 'dose-' + Math.round(dose[0].at / 60e3)));
  }
  for (const a of once) shows.push(show(a.title, a.body, a.kind + '-' + Math.round(a.at / 60e3)));
  // 휴대폰의 일정이 지워졌거나 못 찾으면 기본 문구 (알림은 반드시 하나 띄워야 함)
  if (!shows.length) shows.push(show('복약 알림', '약 드실 시간이에요', 'dose-x'));
  await Promise.all(shows);
}

function show(title, body, tag) {
  return self.registration.showNotification(title, { body, tag, renotify: true, icon: ICON, badge: ICON, lang: 'ko', data: { url: 'android.html#manage' } });
}

// 알림을 누르면 알림 관리 화면
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || 'android.html#manage', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.split('#')[0] === url.split('#')[0] && 'focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
