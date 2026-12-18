// 이 휴대폰에만 저장하는 알림 정보 (IndexedDB). 서버로 보내지 않는다.
// 한 건 = { rid, key(QR 값), name, title, sub, S(바꾼 시각 등), items, alarms:[{at, kind, title, body, tm, shown}], created }
'use strict';
var DB = (function () {
  const NAME = 'med-alarm', STORE = 'regs';
  let p = null;
  function open() {
    if (!p) p = new Promise((ok, ng) => {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'rid' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { p = null; ng(r.error); };
    });
    return p;
  }
  function tx(mode, fn) {
    return open().then(db => new Promise((ok, ng) => {
      const t = db.transaction(STORE, mode), st = t.objectStore(STORE);
      const req = fn(st);
      t.oncomplete = () => ok(req && req.result);
      t.onerror = () => ng(t.error);
    }));
  }
  return {
    all: () => tx('readonly', st => st.getAll()).then(x => x || []),
    put: reg => tx('readwrite', st => st.put(reg)),
    del: rid => tx('readwrite', st => st.delete(rid)),
  };
})();
