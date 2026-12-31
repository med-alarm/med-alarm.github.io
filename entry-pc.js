// PC·아이패드만 처리. QR이 없는 기본 안내는 스크립트 없이도 표시된다.
'use strict';
(function () {
  if (!window.__pc) return;
  // 실제 손님만 집계: QR 정보(#p=…)가 있고 봇·자동화 브라우저가 아닐 때
  const real = !navigator.webdriver && !/bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent)
    && !!new URLSearchParams(location.hash.slice(1) || location.search.slice(1)).get('p');
  if (real) try {
    navigator.sendBeacon('https://pill-alarm.alarming.workers.dev/stat',
      new Blob([JSON.stringify({ p: 'pc', e: 'view' })], { type: 'text/plain' }));
  } catch (e) { /* 집계 오류가 QR 표시를 막지 않게 한다. */ }

  const guide = document.getElementById('guide');
  const qr = document.getElementById('qr');
  const fallback = guide.textContent;
  let loading = false;
  function render() {
    qr.hidden = true;
    qr.textContent = '';
    guide.textContent = fallback;
    const params = location.hash.length > 1 ? location.hash : location.search;
    if (!new URLSearchParams(params.slice(1)).get('p')) return;
    if (typeof qrcode !== 'function') {
      if (loading) return;
      loading = true;
      const script = document.createElement('script');
      script.src = 'qrcode.js';
      script.onload = () => {
        loading = false;
        if (typeof qrcode === 'function') render();
      };
      script.onerror = () => { loading = false; };
      document.head.appendChild(script);
      return;
    }
    try {
      const q = qrcode(0, 'M');
      q.addData(location.href);
      q.make();
      qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      qr.hidden = false;
      guide.textContent = '휴대폰 카메라로 아래 QR을 찍어 주세요.';
    } catch (e) { /* 너무 긴 주소는 약 봉투의 QR 안내를 유지한다. */ }
  }
  window.addEventListener('hashchange', render);
  render();
})();
