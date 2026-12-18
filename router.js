// 입구: 아이폰 → ios.html (아이폰 캘린더), 안드로이드 등 휴대폰 → android.html (휴대폰 알림)
//       PC·아이패드 → 이 페이지에서 "휴대폰에서 열어 주세요" (pc.js)
// QR 값(# 뒤)은 그대로 넘긴다. # 뒤는 서버로 전송되지 않음
(function () {
  var ua = navigator.userAgent;
  var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var page = ipad ? '' : /iPhone|iPod/.test(ua) ? 'ios.html' : /Android|Mobi/i.test(ua) ? 'android.html' : '';
  window.__pc = !page;
  if (page) location.replace(page + location.search + location.hash);
})();
