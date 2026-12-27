// 알림 도우미 (서비스 워커)
// 서버는 "지금 알림 보낼 때"라는 신호만 보낸다(내용 없음). 무슨 약·몇 시 알림인지는 이 휴대폰에 저장된 일정에서 찾아서 띄운다.
'use strict';
importScripts('store.js');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil(onPush()));

const ICON = 'favicon-192.png';
const EARLY = 60e3, LATE = 45 * 60e3;          // 예정 1분 전 ~ 45분 뒤 사이의 알림을 지금 것으로 봄 (서버가 1분마다 발송)

let pushQueue = Promise.resolve();
function exclusive(fn) {
  if (globalThis.navigator?.locks) return navigator.locks.request('med-alarm-regs', fn);
  const result = pushQueue.then(fn);
  pushQueue = result.catch(() => {});
  return result;
}
function onPush() {
  return exclusive(async () => {
    let regs;
    try { regs = await DB.all(); }
    catch {
      return show('알림 확인', '저장된 일정을 읽지 못했어요. 복약 일정을 확인해 주세요.', 'storage');
    }
    const now = Date.now(), groups = new Map();
    for (const reg of regs) {
      for (const alarm of reg.alarms || []) {
        if (alarm.shown || !Number.isFinite(alarm.at) ||
            alarm.at > now + EARLY || alarm.at < now - LATE) continue;
        const tag = alarm.kind + '-' + Math.floor(alarm.at / 60e3);
        if (!groups.has(tag)) groups.set(tag, []);
        groups.get(tag).push({ reg, alarm });
      }
    }
    const changed = new Set();
    let failure;
    for (const [tag, group] of groups) {
      const first = group[0].alarm;
      const title = [...new Set(group.map(x => x.alarm.title))].join(' · ');
      const body = first.kind === 'dose' && group.length > 1
        ? first.tm + ' · 약 드실 시간이에요'
        : [...new Set(group.map(x => x.alarm.body))].join(' · ');
      try { await show(title, body, tag); }
      catch (e) { failure = e; continue; }
      for (const { reg, alarm } of group) {
        alarm.shown = 1;
        changed.add(reg);
      }
    }
    // 맞는 일정을 못 찾으면(사이트 데이터 삭제 등) 복용 지시 없이 확인만 안내.
    // 푸시를 받고 알림을 하나도 띄우지 않으면 Chrome이 '백그라운드에서 업데이트됨' 알림을 대신 띄움
    if (!groups.size) return show('복약 알림', '알림을 눌러 등록된 일정을 확인해 주세요.', 'check');
    await Promise.allSettled([...changed].map(reg => DB.put(reg)));
    if (failure) throw failure;
  });
}

function show(title, body, tag) {
  return self.registration.showNotification(title, { body, tag, renotify: false, icon: ICON, badge: ICON, lang: 'ko', data: { url: 'android.html#manage' } });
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
