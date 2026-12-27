// 아이폰: 아이폰 캘린더에 반복 일정으로 등록 (.ics). 모든 계산은 휴대폰 안에서, 서버로 보내는 것 없음
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const UA = navigator.userAgent;
  const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const KAKAO = /KAKAOTALK/i.test(UA);
  const SAFARI = IOS && /Safari\//.test(UA) && !/CriOS|FxiOS|EdgiOS|OPiOS|KAKAOTALK|NAVER|Line\/|Instagram|FBAN|FBAV|DaumApps|whale|BAND\//i.test(UA);
  const { esc, icons } = MA;
  const S = MA.read();
  let icsUrl = '', main = null, last = null, opening = false;

  const pad = n => String(n).padStart(2, '0');
  const dt = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  function rruleOf(it) {
    if (it.rule === 'X' || it.n < 2) return '';
    if (it.rule[0] === 'D') return `FREQ=DAILY;INTERVAL=${it.rule.slice(1)};COUNT=${it.n}`;
    // 29~31일 기준: 그 날과 말일 중 이른 날 (캘린더 기본은 그 날이 없는 달을 건너뜀)
    if (it.rule === 'M1' && it.anchorDay >= 29) return `FREQ=MONTHLY;BYMONTHDAY=${it.anchorDay},-1;BYSETPOS=1;COUNT=${it.n}`;
    if (it.rule === 'M1') return `FREQ=MONTHLY;COUNT=${it.n}`;
    return `FREQ=WEEKLY;BYDAY=${['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].filter((_, i) => it.rule[1 + i] === '1').join(',')};COUNT=${it.n}`;
  }
  // 일정 제목: "감기약 · 저녁" (이름이 없으면 "복약 알림 · 저녁"). 약 떨어지기 전은 "… · 마지막 복용일 2일 전"
  const titleOf = (it, name) => `${name || '복약 알림'} · ${it.code === 'z' ? '마지막 복용일 2일 전' : it.code === 'np' ? '새 팩 시작' : it.name}`;
  // 같은 QR·같은 시각이면 같은 UID → 아이폰이 같은 일정으로 볼 수 있게
  function uidOf(it) {
    let h = 0; const s = `${S.key}|${it.code}|${it.t}|${it.rule}` + (it.anchorDay >= 29 ? `|${it.anchorDay}` : '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return `${dt(it.first)}-${it.code}-${(h >>> 0).toString(36)}@med-alarm.github.io`;
  }
  function icsOf(R, name) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const ev = R.items.map(it => {
      const en = new Date(it.first.getTime() + 10 * 60000), rr = rruleOf(it), title = titleOf(it, name);
      return ['BEGIN:VEVENT', `UID:${uidOf(it)}`, `DTSTAMP:${stamp}`, `SUMMARY:${title}`, `DTSTART:${dt(it.first)}`, `DTEND:${dt(en)}`,
        ...(rr ? [`RRULE:${rr}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
    });
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//med-alarm//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...ev, 'END:VCALENDAR'].join('\r\n');
  }
  // Safari: 파일 이름 없는 Blob 주소로 이동 → 다운로드 없이 '모두 추가' 화면 (data: 주소는 iOS가 막음, 2026-12-02 시험)
  function openIcs(R, name) {
    if (icsUrl) URL.revokeObjectURL(icsUrl);
    icsUrl = URL.createObjectURL(new Blob([icsOf(R, name)], { type: 'text/calendar;charset=utf-8' }));
    location.href = icsUrl;
  }

  const addLabel = R => R.items.length > 1 ? '[모두 추가]' : '[캘린더에 추가]';

  function submit(S, R, name) {
    if (!IOS) throw new Error('아이폰에서만 캘린더에 등록할 수 있어요.');
    // Safari가 아닌 곳: 바꾼 값을 싣고 Safari로 (카카오톡은 외부 브라우저 열기, 나머지는 x-safari-https)
    if (KAKAO || !SAFARI) MA.stat('handoff');
    if (KAKAO) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(MA.carry(S, 'ios.html', { go: 'ics' })); return; }
    if (!SAFARI) {
      location.href = MA.carry(S, 'ios.html', { go: 'ics' }).replace(/^https:\/\//, 'x-safari-https://');
      setTimeout(() => { $('sh-err').textContent = 'Safari가 열리지 않으면 화면의 공유·메뉴(⋯)에서 [Safari로 열기]를 눌러 주세요.'; $('sh-err').hidden = false; }, 1200);
      return;
    }
    if (opening) return;            // 두 번 눌러 캘린더가 두 번 열리지 않게
    last = { R, name };
    openIcs(R, name);
    opening = true;
    // 캘린더 '모두 추가' 화면이 뜬 뒤 이 페이지는 완료 화면으로 (추가했는지는 아이폰이 알려 주지 않음)
    setTimeout(() => { main.close(); showDone(R); }, 700);
  }

  function showDone(R) {
    const first = R.items.reduce((a, it) => !a || it.first < a ? it.first : a, null);
    const sec = first ? Math.floor((first.getTime() - Date.UTC(2001, 0, 1)) / 1000) : 0;   // 캘린더 앱의 날짜 기준(2001-01-01)
    $('v-done').innerHTML = `<div class="donehead"><span class="ok">${icons.OK}</span><h1>캘린더로 일정을 전달했어요</h1><span>${addLabel(R)}를 눌렀다면 약 드실 시간마다 알려드려요.</span></div>
      <div class="sec"><span class="cap">전달한 일정${R.items.filter(it => MA.DAILY.includes(it.code)).length === 4 ? ' · ' + esc(MA.subline(S, R)) : ''}</span>${MA.listHtml(R.items)}
        ${R.items.filter(it => MA.DAILY.includes(it.code)).length === 4 ? '' : `<span style="font-size:16px;color:#333333">${esc(MA.subline(S, R))}</span>`}</div>
      <div class="info"><b class="t">알림을 바꾸거나 지우려면</b>
        <span>아이폰 <b>캘린더</b> 앱에서 해당 날짜의 일정을 눌러 바꾸거나 지울 수 있어요. 반복 일정은 <b>'이후 모든 이벤트 삭제'</b>를 선택하세요. 아침·저녁처럼 시간이 여러 개면 각 일정에서 따로 삭제해 주세요.</span>
        <span class="sep">알림이 안 오면 <b>설정 → 캘린더 → 알림</b>을 켜 주세요.</span></div>
      <div class="spacer"></div>
      <div class="actions"><a class="btn mid" href="calshow:${sec}">${icons.CALI.replace('currentColor', '#FFFFFF')}캘린더에서 확인하기</a>
        <button type="button" class="btn2" id="dn-again">캘린더에 안 들어갔나요? 다시 등록하기</button>
        <p class="gray" style="margin-top:-4px">이미 들어갔다면 일정이 두 번 등록될 수 있어요.</p></div>${MA.FOOT(false)}`;
    $('dn-again').onclick = () => { if (last) { MA.stat('again'); openIcs(last.R, last.name); } };
    MA.show('v-done');
    MA.stat('done');
  }

  if (!S.has) MA.notice('약 봉투의 QR을<br>찍어 주세요', '약국에서 받은 약 봉투의 QR을 휴대폰 카메라로 찍으면 복약 알림을 받을 수 있어요.');
  else if (!S.ok) MA.notice('QR을 읽지 못했어요', 'QR 정보가 올바르지 않아요. 약국에 문의해 주세요.');
  else {
    main = MA.mountMain(S, {
      method: icons.CALI.replace('width="22" height="22"', 'width="18" height="18"').replace('currentColor', '#333333') + '아이폰 캘린더에 등록돼요',
      otherText: '갤럭시 등 다른 휴대폰을 쓰시나요?', otherHref: s => MA.carry(s, 'android.html'),
      priv: '개인정보 보호를 위해 알림 이름과 일정은 이 휴대폰 캘린더에만 저장해요. 약국 서버로 보내지 않아요.',
      hint: '다음 화면에서 <em id="ios-add">[모두 추가]</em>를 눌러 주세요. 그래야 알림이 와요.',
      // 일정이 1개면 아이폰 버튼이 [캘린더에 추가], 여러 개면 [모두 추가]
      onMain: (S, R) => { $('ios-add').textContent = addLabel(R); return true; },
      banner: S.go === 'ics' && SAFARI ? 'Safari로 열었어요' : '', ring: S.go === 'ics' && SAFARI,
      onSubmit: submit,
    });
    MA.stat('view');
  }
  window.addEventListener('hashchange', () => location.reload());
})();
