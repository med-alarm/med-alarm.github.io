// 안드로이드 등: 웹 푸시로 이 휴대폰에 알림
// 서버에는 구독 주소·알림 보낼 시각(분 단위)·등록 번호만 보낸다. 알림 이름·복용 방법은 이 휴대폰(IndexedDB)에만 저장.
'use strict';
(function () {
  const SERVER = 'https://pill-alarm.alarming.workers.dev';
  const $ = id => document.getElementById(id);
  const UA = navigator.userAgent;
  const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  const KAKAO = /KAKAOTALK/i.test(UA);
  // 앱 안 브라우저(카카오톡·네이버·인스타그램·페이스북·라인·다음·밴드 등) 또는 웹 푸시가 없는 브라우저
  const INAPP = KAKAO || /NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|BAND\/|everytimeApp|; wv\)/i.test(UA) || !PUSH_OK;
  const SAMSUNG = /SamsungBrowser/i.test(UA);
  const { esc, icons } = MA;
  const OTHER = ['아이폰을 쓰시나요?', ''];

  let S = MA.read(), main = null, replaceRid = '';

  // ---------- 다른 브라우저로 넘기기 ----------
  function handoff() {
    MA.stat('handoff');
    if (KAKAO) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(MA.carry(S, 'android.html', { go: 'push' }));
    else {
      // intent 주소는 # 를 넘기지 못해서 ? 로 (알림 이름은 싣지 않음 — 아직 입력 전)
      const u = new URL(MA.carry(S, 'android.html', { go: 'push' }, true));
      location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;end`;
    }
    setTimeout(() => { if (document.visibilityState === 'visible') showInapp(); }, 1500);
  }
  function showInapp() {
    $('v-inapp').innerHTML = `<div class="alert yellow">
        <div class="icons"><span>${CHROME}</span><span>${SAMSUNG_I}</span></div>
        <h1>Chrome 또는<br>삼성 인터넷으로<br>열어 주세요</h1><span>지금 이 화면에서는 알림을 켤 수 없어요.</span></div>
      <div class="info"><b class="t">버튼이 안 되면</b><span>오른쪽 위 <b>점 세 개</b>를 누르고<br><b>'다른 브라우저로 열기'</b>를 눌러 주세요.</span></div>
      <div class="spacer"></div>
      <div class="actions"><button type="button" class="btn mid" id="ia-go">${ARROW}알림 켜러 가기</button>
        <p class="gray">Chrome이나 삼성 인터넷으로 열려요.</p></div>${MA.FOOT(false)}`;
    $('ia-go').onclick = handoff;
    MA.show('v-inapp');
    MA.stat('inapp');
  }

  // ---------- 알림이 막힌 경우 ----------
  function showBlocked() {
    const s1 = SAMSUNG ? '주소창의 <b>자물쇠</b> 아이콘을 눌러 주세요.' : '주소창 왼쪽 <b>아이콘</b>을 눌러 주세요.';
    $('v-blocked').innerHTML = `<div class="alert red"><span class="ic">${BELL_OFF}</span><h1>알림이 막혀 있어요</h1><span>권한을 켠 뒤 등록을 마쳐 주세요.</span></div>
      <div class="steps">
        <div class="s"><span class="n">1</span><span>${s1}</span></div>
        <div class="addr"><i>${SAMSUNG ? LOCK_I : TUNE}</i>${esc(location.host)}</div>
        <div class="s"><span class="n">2</span><span><b>권한</b>을 눌러 주세요.</span></div>
        <div class="s"><span class="n">3</span><span><b>알림</b>을 켜 주세요.</span></div>
        <div class="s"><span class="n">4</span><span>이 화면으로 돌아와 아래 버튼을 눌러 주세요.</span></div>
      </div>
      <div class="spacer"></div>
      <div class="actions"><button type="button" class="btn mid" id="bl-go">${icons.BELL()}다시 확인하기</button>
        <button type="button" class="link" id="bl-back" style="text-decoration:none">처음 화면으로</button></div>${MA.FOOT(false)}`;
    $('bl-go').onclick = () => {
      if (Notification.permission !== 'denied') { MA.show('v-main'); main.openSheet(); $('sh-ok').focus(); }
      else MA.toast('아직 알림이 꺼져 있어요. 위 순서대로 켜 주세요.');
    };
    $('bl-back').onclick = () => MA.show('v-main');
    MA.show('v-blocked');
    MA.stat('blocked');
  }

  // ---------- 등록 ----------
  async function subscribe() {
    const reg = await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    const res = await fetch(SERVER + '/push/key');
    if (!res.ok) throw new Error('알림 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    const k = (await res.json()).k, key = b64u(k);
    let sub = await reg.pushManager.getSubscription();
    if (sub && !same(sub.options && sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    return { reg, sub };
  }
  async function post(path, body) {
    let r;
    try {
      r = await fetch(SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch (e) { throw new Error('연결이 끊겼어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'); }
    if (!r.ok) throw new Error('알림을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  async function submit(S, R, name) {
    if (S.edit && !R.active) throw new Error('최신 화면이 필요해요. 새로고침한 뒤 다시 시도해 주세요.');
    if (Notification.permission === 'denied') { main.close(); return showBlocked(); }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm === 'denied') { main.close(); return showBlocked(); }
    if (perm !== 'granted') throw new Error('[허용]을 눌러야 알림이 와요. 다시 눌러 주세요.');
    let sub;
    try { sub = (await subscribe()).sub; } catch (e) {
      MA.stat('fail');
      if (Notification.permission === 'denied') { main.close(); return showBlocked(); }
      throw new Error('알림에 연결하지 못했어요. 인터넷 연결과 브라우저 알림 권한을 확인해 주세요.');
    }
    // 권한 창·구독을 기다리는 사이 첫 알림 시각이 지났을 수 있음 → 새 등록·시간 변경 모두 다시 계산해서 비교
    if (replaceRid) {
      const saved = (await DB.all()).find(r => r.rid === replaceRid);
      if (!saved) throw new Error('이전 일정이 바뀌었어요. 화면을 새로 열어 주세요.');
      S.edit = saved;
    }
    const current = MA.plan(S);
    if (current.err || JSON.stringify(MA.alarmsOf(R.items)) !== JSON.stringify(MA.alarmsOf(current.items))) {
      main.render();
      throw new Error('일정이 바뀌었어요. 닫기를 눌러 첫 알림을 확인한 뒤 다시 눌러 주세요.');
    }
    const now = Date.now(), title = name || '복약 알림';
    const alarms = MA.alarmsOf(R.items).filter(a => !a.shown && a.at > now).map(a => ({ at: a.at, kind: a.kind, title, body: MA.bodyOf(a), tm: MA.fmtT(MA.hm(new Date(a.at))) }));
    if (!alarms.length) throw new Error('남은 복용 알림이 없어요.');
    const rid = rnd();
    try { await post('/push/add', { ep: sub.endpoint, rid, at: [...new Set(alarms.map(a => Math.floor(a.at / 60e3)))] }); }
    catch (e) { MA.stat('fail'); throw e; }

    const reg = { rid, key: S.key, name, title: MA.headline(S), sub: MA.subline(S, R), T: S.T, DT: S.DT, z: S.z,
      items: R.items.map(it => Object.assign({}, it, { first: it.first.getTime() })), alarms, created: now };
    // 새 일정이 기기에 저장되기 전에 기존 알림을 지우지 않는다.
    try { await DB.put(reg); }
    catch (e) {
      MA.stat('fail');
      try { await post('/push/cancel', { ep: sub.endpoint, rid }); }
      catch (err) { throw new Error('저장과 취소를 확인하지 못했어요. 추가 알림이 올 수 있어요. 약국에 문의해 주세요.'); }
      throw new Error('저장하지 못했어요. 휴대폰의 저장 공간과 브라우저 설정을 확인해 주세요.');
    }
    if (replaceRid) {
      const old = replaceRid;
      replaceRid = '';
      try {
        await post('/push/cancel', { ep: sub.endpoint, rid: old });
        await removeReg(old);
      } catch (e) {
        // 새 알림을 다시 등록하지 않도록 이전 일정의 해제만 재시도한다.
        main.close();
        MA.stat('fail');
        S = MA.read();
        try { return await showManage(await regsNow(S.ok ? S.key : null), old); }
        catch (err) {
          MA.notice('이전 알림을 확인해 주세요', '새 알림은 등록했어요. 이전 알림도 올 수 있으니 QR을 다시 찍어 이전 알림을 꺼 주세요.');
          return MA.show('v-main');
        }
      }
    }
    main.close();
    showDone(reg);
  }

  // ---------- 완료 ----------
  function itemsOf(reg) { return reg.items.map(it => Object.assign({}, it, { first: new Date(it.first) })); }
  function showDone(reg) {
    $('v-done').innerHTML = `<div class="donehead"><span class="ok">${icons.OK}</span><h1>알림을 켰어요</h1><span>약 드실 시간마다 이 휴대폰으로 알려드려요.</span></div>
      <div class="sec"><span class="cap">등록한 알림${reg.name ? ' · ' + esc(reg.name) : ''}</span>${MA.listHtml(itemsOf(reg))}<span style="font-size:16px;color:#333333">${esc(reg.sub)}</span></div>
      <div class="info"><b class="t">알림을 끄거나 바꾸려면</b><span>알림을 누르거나, 이 QR을 다시 찍으면 <b>알림 관리</b> 화면이 열려요.</span></div>
      <div class="spacer"></div>
      <div class="actions"><button type="button" class="btn mid" id="dn-test">${icons.BELL()}테스트 알림 보내기</button>
        <p class="gray">지금 알림이 오는지 확인해 보세요.<br>알림은 몇 분 늦게 올 수 있어요.</p></div>${MA.FOOT(false)}`;
    $('dn-test').onclick = testNotice;
    MA.show('v-done');
    MA.stat('done');
  }
  async function testNotice() {
    MA.stat('test');
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('복약 알림', { body: '알림이 잘 와요. 약 드실 시간에 이렇게 알려드려요.', tag: 'test', icon: 'favicon-192.png', badge: 'favicon-192.png' });
      MA.toast('알림을 보냈어요. 안 보이면 휴대폰 설정 → 애플리케이션 → 이 브라우저 → 알림을 켜 주세요.');
    } catch (e) { MA.toast('알림을 보내지 못했어요. 알림 허용을 확인해 주세요.'); }
  }

  // ---------- 알림 관리 (이 QR로 등록한 휴대폰, 또는 알림을 눌러 들어온 경우) ----------
  // 푸시 처리기가 표시 상태를 기록하는 중에 삭제한 일정이 되살아나지 않도록 한다.
  function removeReg(id) {
    return navigator.locks ? navigator.locks.request('med-alarm-regs', () => DB.del(id)) : DB.del(id);
  }
  async function regsNow(onlyKey) {
    const now = Date.now();
    let regs = await DB.all();
    for (const r of regs) if (!r.alarms.some(a => !a.shown && a.at >= now - 45 * 60000)) await removeReg(r.rid);       // 끝난 알림은 정리
    regs = regs.filter(r => r.alarms.some(a => !a.shown && a.at > now));
    return onlyKey != null ? regs.filter(r => r.key === onlyKey) : regs;
  }
  async function showManage(regs, previous) {
    const now = Date.now();
    const cards = regs.sort((a, b) => a.created - b.created).map(r => {
      const left = r.alarms.filter(a => !a.shown && a.at > now), dz = left.filter(a => a.kind === 'z').length, dd = left.length - dz;
      const next = left[0] ? left[0].at : 0;
      return `<div class="mcard" data-rid="${esc(r.rid)}">
        ${r.rid === previous ? '<div class="info" role="alert"><b class="t">이전 알림을 꺼 주세요</b><span>새 알림은 등록했지만 이전 알림 해제를 확인하지 못했어요. 아래에서 이전 알림만 꺼 주세요.</span></div>' : ''}
        <div class="mhead"><span class="on">${icons.BELL('#088047', 16)}알림 켜져 있음</span><h1>${esc(r.name || '복약')} 알림</h1>
          <span class="p">${esc(r.sub)}<br>남은 알림 ${left.length}번</span>
          <span class="c">(약 알림 ${dd}회${dz ? ` + 떨어지기 전 알림 ${dz}회` : ''})</span></div>
        <div class="sec">${MA.listHtml(r.items.map(it => Object.assign({}, it, { first: new Date(it.first) })), next)}</div>
        <div class="actions"><button type="button" class="btn mid" data-edit>${icons.CLOCK}시간 바꾸기</button>
          <button type="button" class="btn2 red" data-off>${BELL_OFF_S}${r.rid === previous ? '이전 알림 끄기' : '이 알림 끄기'}</button></div></div>`;
    }).join('');
    $('v-manage').innerHTML = cards + `<div class="spacer"></div><div class="actions" style="padding-top:0">
        <button type="button" class="link" id="mg-test">테스트 알림 보내기</button>
        ${S.ok ? '<button type="button" class="link" id="mg-new">이 QR로 새로 등록하기</button>' : ''}</div>${MA.FOOT(false)}`;
    $('mg-test').onclick = testNotice;
    if ($('mg-new')) $('mg-new').onclick = () => { replaceRid = ''; S = MA.read(); startMain(); MA.show('v-main'); };
    $('v-manage').querySelectorAll('.mcard').forEach(card => {
      const r = regs.find(x => x.rid === card.dataset.rid);
      card.querySelector('[data-edit]').onclick = () => editReg(r);
      const off = card.querySelector('[data-off]');
      off.onclick = async () => {
        if (!off.dataset.sure) { off.dataset.sure = '1'; off.lastChild.textContent = '한 번 더 누르면 알림이 꺼져요'; return; }
        off.disabled = true;
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = reg && await reg.pushManager.getSubscription();
          if (sub) await post('/push/cancel', { ep: sub.endpoint, rid: r.rid });
          await removeReg(r.rid);
          MA.stat('off');
          MA.toast('알림을 껐어요.');
          const rest = await regsNow(S.ok && location.hash !== '#manage' ? S.key : null);
          if (rest.length) return showManage(rest, previous);
          replaceRid = '';
          S = MA.read();
          if (S.ok) startMain();
          else MA.notice('등록된 알림이 없어요', '알림을 새로 받으려면 약 봉투의 QR을 찍어 주세요.');
          MA.show('v-main');
        } catch (e) { off.disabled = false; MA.toast('알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.'); }
      };
    });
    MA.show('v-manage');
    MA.stat('manage');
  }
  // 시간 바꾸기: 저장된 값으로 첫 화면을 다시 열고, 다시 등록하면 이전 알림은 지움
  function editReg(r) {
    S = MA.read(r.key);
    Object.assign(S.T, r.T); Object.assign(S.DT, r.DT); S.z = r.z; S.name = r.name || ''; S.took = false;
    S.edit = r;
    const dates = r.alarms.filter(a => a.kind === 'dose').map(a => a.at);
    S.canAddZ = !r.alarms.some(a => a.kind === 'z') && dates.length > 1 &&
      Math.round((MA.today0(new Date(Math.max(...dates))) - MA.today0(new Date(Math.min(...dates)))) / 864e5) >= 6;
    replaceRid = r.rid;
    MA.stat('edit');
    startMain(true);
    MA.show('v-main');
  }

  // ---------- 첫 화면 ----------
  function startMain(editing) {
    main = MA.mountMain(S, {
      method: icons.BELL('#333333', 18) + '이 휴대폰 알림으로 받아요',
      otherText: OTHER[0], otherHref: s => MA.carry(s, 'ios.html'),
      priv: '개인정보 보호를 위해 알림 이름은 휴대폰에만 저장해요. 서버에는 알림 보낼 시각만 잠시 두었다가, 보낸 후 바로 삭제해요.',
      hint: PUSH_OK && Notification.permission === 'granted' ? '알림 권한이 켜져 있어요. 아래 버튼으로 등록을 마쳐 주세요.' : '다음 화면에서 <em>[허용]</em>을 눌러 주세요. 그래야 알림이 와요.',
      banner: S.go === 'push' ? '기본 브라우저로 열었어요' : '', ring: S.go === 'push',
      onMain: () => {
        if (INAPP) { handoff(); return false; }
        if (Notification.permission === 'denied') { showBlocked(); return false; }
        return true;
      },
      onSubmit: submit,
    });
    // 시간을 바꾸는 중에는 '방금 약을 먹었어요'를 감춤 (이미 진행 중인 일정)
    $('sh-err').setAttribute('role', 'alert');
    $('m-err').setAttribute('role', 'alert');
    if (editing) {
      $('m-took').hidden = true;
      $('sh-ok').textContent = '변경한 시간으로 저장하기';
    }
    else MA.stat('view');
  }

  async function start() {
    const fromNotice = location.hash === '#manage';
    if (fromNotice || S.ok) {
      try {
        const regs = await regsNow(fromNotice ? null : S.key);
        if (regs.length) return showManage(regs);
      } catch (e) {
        MA.notice('저장된 알림을 확인하지 못했어요', '중복 등록을 피하려면 브라우저의 사이트 저장 권한을 확인하고 다시 열어 주세요.');
        return;
      }
      if (fromNotice) return MA.notice('등록된 알림이 없어요', '알림을 새로 받으려면 약 봉투의 QR을 찍어 주세요.');
    }
    if (!S.has) return MA.notice('약 봉투의 QR을<br>찍어 주세요', '약국에서 받은 약 봉투의 QR을 휴대폰 카메라로 찍으면 복약 알림을 받을 수 있어요.');
    if (!S.ok) return MA.notice('QR을 읽지 못했어요', 'QR 정보가 올바르지 않아요. 약국에 문의해 주세요.');
    startMain();
  }

  // ---------- 도구 ----------
  function b64u(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); }
  function same(buf, u8) { if (!buf) return false; const a = new Uint8Array(buf); return a.length === u8.length && a.every((v, i) => v === u8[i]); }
  function rnd() { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, v => v.toString(36).padStart(2, '0').slice(-2)).join(''); }

  const CHROME = '<svg width="40" height="40" viewBox="0 0 48 48" role="img" aria-label="Chrome"><path d="M24 24 L4.95 13 A22 22 0 0 1 43.05 13 Z" fill="#EA4335"/><path d="M24 24 L43.05 13 A22 22 0 0 1 24 46 Z" fill="#FBBC04"/><path d="M24 24 L24 46 A22 22 0 0 1 4.95 13 Z" fill="#34A853"/><circle cx="24" cy="24" r="10" fill="#FFFFFF"/><circle cx="24" cy="24" r="7.5" fill="#1A73E8"/></svg>';
  const SAMSUNG_I = '<svg width="40" height="40" viewBox="0 0 48 48" role="img" aria-label="삼성 인터넷"><circle cx="24" cy="24" r="22" fill="#6C4CE0"/><circle cx="24" cy="24" r="9" fill="#FFFFFF"/><ellipse cx="24" cy="24" rx="17" ry="5.5" fill="none" stroke="#FFFFFF" stroke-width="2.6" transform="rotate(-25 24 24)"/></svg>';
  const ARROW = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const BELL_OFF = '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#B42318" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M3 3l18 18"/></svg>';
  const BELL_OFF_S = BELL_OFF.replace(/width="32" height="32"/, 'width="22" height="22"');
  const TUNE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
  const LOCK_I = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  window.addEventListener('hashchange', () => location.reload());
  start();
})();
