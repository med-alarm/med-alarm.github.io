// PC·아이패드: 복약 알림은 휴대폰에서만. 지금 주소(복약 정보 포함)를 QR로 보여 줌 — 휴대폰으로 찍으면 같은 화면
'use strict';
(function () {
  if (!window.__pc) return;
  const S = MA.read();
  let qr = '';
  if (S.has) {
    try { const q = qrcode(0, 'M'); q.addData(location.href); q.make(); qr = `<div class="qr" role="img" aria-label="이 화면 QR">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>`; }
    catch (e) { qr = ''; }
  }
  const PHONE = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#088047" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>';
  document.getElementById('v-main').innerHTML = `<div class="center">
      <span style="width:64px;height:64px;border-radius:50%;background:#EAF5EF;display:flex;align-items:center;justify-content:center">${PHONE}</span>
      <h1>휴대폰에서 열어 주세요</h1>
      <p>복약 알림은 휴대폰에서만 받을 수 있어요.<br>${qr ? '휴대폰 카메라로 아래 QR을 찍어 주세요.' : '약 봉투의 QR을 휴대폰 카메라로 찍어 주세요.'}</p>
      ${qr}</div>${MA.FOOT(false)}`;
  MA.stat('view');
})();
