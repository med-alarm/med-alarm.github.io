# med-alarm

약국 복약 알림 페이지 (GitHub Pages). 약 봉투의 QR을 찍으면 복용 알림을 등록한다.

| 파일 | 역할 |
|---|---|
| `index.html` + `router.js` | 입구. 아이폰 → `ios.html`, 안드로이드 등 휴대폰 → `android.html`, PC·아이패드 → "휴대폰에서 열어 주세요"(`entry-pc.js`, QR은 필요할 때만 `qrcode.js`) |
| `ios.html` + `ios.js` | 아이폰 캘린더에 반복 일정(.ics, Blob)으로 등록. 카카오톡 등 앱 안 브라우저는 Safari로 넘김. 서버 전송 없음 |
| `android.html` + `android.js` | 웹 푸시. 구독 주소·발송 시각(분)·등록 번호만 서버로. 알림 이름·일정은 IndexedDB(`store.js`)에만 |
| `sw.js` | 서비스 워커. 내용 없는 푸시를 받으면 휴대폰에 저장된 일정에서 지금 알림을 찾아 띄움 |
| `common.js` / `common.css` | QR 값 읽기, 알림 계획, 달력, 첫 화면·시트·목록 |
| `privacy.html` | 개인정보처리방침 |

발송 서버: Cloudflare Worker `pill-alarm` (D1 + 1분 Cron). 코드는 프로젝트 문서 `claude/med-alarm-worker.js`.

QR 값 형식은 `common.js` 맨 위 주석 참고 (예: `#p=m,e&d=7`).
