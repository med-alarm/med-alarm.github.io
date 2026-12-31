// 입구: 아이폰 → ios.html (아이폰 캘린더), 안드로이드 등 휴대폰 → android.html (휴대폰 알림)
//       PC·아이패드 → 이 페이지에서 "휴대폰에서 열어 주세요" (entry-pc.js)
// QR 값(# 뒤)은 그대로 넘긴다. # 뒤는 서버로 전송되지 않음
(function () {
  var ua = navigator.userAgent;
  var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var page = ipad ? '' : /iPhone|iPod/.test(ua) ? 'ios.html' : /Android|Mobi/i.test(ua) ? 'android.html' : '';
  // '데스크톱 사이트' 모드 휴대폰: PC·Mac인 척해도 터치가 되고 화면이 작으면 휴대폰으로 (아이패드는 짧은 변이 744px 이상)
  var small = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 600;
  if (!page && small) page = /Macintosh/.test(ua) ? 'ios.html' : /Linux|X11/.test(ua) ? 'android.html' : '';
  window.__pc = !page;
  // 휴대폰은 넘어가는 동안 PC 안내 문구가 잠깐 보이지 않게 숨김 (스크립트가 꺼져 있으면 안내가 그대로 보임)
  if (page) { document.documentElement.className = 'go'; location.replace(page + location.search + location.hash); }
})();
