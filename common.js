// 복약 알림 공통 코드 — ios.html·android.html이 함께 씀
// QR 주소 예: https://med-alarm.github.io/#p=m,e&d=30   (약국 검수 화면 scan.html에서 만든 QR)
//   p  매일(조합 가능) m 아침 l 점심 e 저녁 b 자기전                    d = 일수
//      단독 o 하루 한 번 d2 2일 d3 3일 w 일주일 h8 8시간 h12 12시간      d = 일수
//           mo 한 달에 1번                                            d = 개월 수
//           wd 요일 지정 + w=월화수목금토일 1/0                          d = 일수
//           c  주기 복용 + c=복용일-휴약일 (21-7 등)                     d = 팩 수(1~3)
//           x  1회 알림 + x=알림 수(1~2)  — 날짜·시각은 손님이 지정
//   이어받는 값(다른 브라우저로 넘어올 때): tt 시각, dd 날짜, nm 이름, tk 방금 먹음, zz 소진 알림(1/0), go 넘어온 표시
// 복용 방법과 일수는 약국이 정한 그대로. 손님은 시각(과 주기 시작일·1회 알림 날짜)만 바꾼다. 개인정보는 받지 않는다.
'use strict';
var MA = (function () {
  const NAME = { m: '아침', l: '점심', e: '저녁', b: '자기전', o: '하루 한 번', d2: '2일에 한 번', d3: '3일에 한 번',
    w: '일주일에 한 번', mo: '한 달에 한 번', h8: '8시간마다', h12: '12시간마다', wd: '요일 복용', c: '주기 복용', x: '알림',
    np: '새 팩 시작', z: '약 떨어지기 전' };
  const DEFT = { m: '08:00', l: '12:30', e: '19:30', b: '22:00', o: '12:00', d2: '19:00', d3: '19:00', w: '08:00',
    mo: '08:00', h8: '07:00', h12: '09:00', wd: '08:00', c: '21:00', x1: '08:00', x2: '20:00' };
  const IV = { o: 1, d2: 2, d3: 3, w: 7 };
  const DAILY = ['m', 'l', 'e', 'b'], WEEK = '월화수목금토일', DOW = '일월화수목금토';
  // 달력 점 색: 시간대마다 고정, 1회성(소진·새 팩)은 빨강, 그 밖의 단독 복용은 초록
  const DOT = { m: '#F2994A', l: '#0CAB60', e: '#2F80ED', b: '#9B51E0', z: '#EB5757', np: '#EB5757' };
  const dotOf = code => DOT[code] || '#0CAB60';

  const pad = n => String(n).padStart(2, '0');
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // 자기전 시각이 자정을 넘기면(0~4시) 전날 밤 복용으로 침 → 날짜를 하루 뒤로
  const night = (code, hhmm) => code === 'b' && +hhmm.slice(0, 2) < 5 ? 1 : 0;
  const at = (d0, add, hhmm) => new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + add, +hhmm.slice(0, 2), +hhmm.slice(3));
  // offset달 뒤 기준일(anchorDay). 그 날이 없는 달은 그달 말일 (1월 31일 → 2월 28일 → 3월 31일)
  function monthlyDate(start, offset, anchorDay) {
    const month = start.getMonth() + offset;
    const lastDay = new Date(start.getFullYear(), month + 1, 0).getDate();
    return new Date(start.getFullYear(), month, Math.min(anchorDay, lastDay), start.getHours(), start.getMinutes());
  }
  const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const wk = d => (d.getDay() + 6) % 7;                      // 월=0 … 일=6
  const today0 = d => { const n = d || new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const apOf = t => +t.slice(0, 2) < 12 ? '오전' : '오후';
  const hmOf = t => `${+t.slice(0, 2) % 12 || 12}:${t.slice(3)}`;
  const fmtT = t => `${apOf(t)} ${hmOf(t)}`;
  // 날짜: 이번 달이면 '22일(화)', 다른 달이면 '1월 3일(토)'
  const dayK = (d, full) => `${full || d.getMonth() !== new Date().getMonth() || d.getFullYear() !== new Date().getFullYear() ? `${d.getMonth() + 1}월 ` : ''}${d.getDate()}일(${DOW[d.getDay()]})`;
  // 시각은 1분 단위 (서버가 1분마다 발송)
  const r5 = v => { const m = (+v.slice(0, 2) * 60 + +v.slice(3)) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
  const plusH = (t, h) => { const m = (+t.slice(0, 2) * 60 + +t.slice(3) + h * 60) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };

  // ---- QR 값 읽기 (# 뒤: 서버로 전송되지 않음. 다른 브라우저로 넘길 때는 ? 로 올 수도 있음) ----
  function read(src) {
    const q = new URLSearchParams(src != null ? src : (location.hash.length > 1 ? location.hash.slice(1) : location.search.slice(1)));
    const P = [...new Set((q.get('p') || '').split(',').filter(Boolean))];
    const D = parseInt(q.get('d') || '', 10);
    let kind = '';
    if (P.length && P.every(k => DAILY.includes(k))) kind = 'daily';
    else if (P.length === 1 && NAME[P[0]] && !DAILY.includes(P[0]) && !['np', 'z'].includes(P[0])) kind = P[0];
    const W = /^[01]{7}$/.test(q.get('w') || '') ? q.get('w') : '';
    const C = (/^(\d{1,2})-(\d{1,2})$/.exec(q.get('c') || '') || []).slice(1).map(Number);
    const XN = Math.min(2, Math.max(1, parseInt(q.get('x') || '1', 10) || 1));
    const ok = kind === 'x' ? true
      : kind === 'c' ? (C.length === 2 && C[0] >= 1 && C[0] <= 60 && C[1] >= 1 && C[1] <= 30 && D >= 1 && D <= 3)
      : kind === 'mo' ? (D >= 1 && D <= 24)
      : kind === 'wd' ? (W.includes('1') && D >= 1 && D <= 365)
      : kind ? (D >= 1 && D <= 365) : false;
    // 이 QR을 가리키는 값(손님이 바꾼 값 제외) — 같은 QR로 다시 들어왔는지 알아볼 때 씀
    const base = new URLSearchParams();
    ['p', 'd', 'w', 'c', 'x'].forEach(k => { if (q.get(k)) base.set(k, q.get(k)); });
    const S = { q, kind, P, D, W, C, XN, ok, has: !!q.get('p'), key: base.toString(), T: {}, DT: {},
      took: q.get('tk') === '1', z: q.get('zz') !== '0', name: cleanName(q.get('nm') || ''), go: q.get('go') || '' };
    const tomorrow = isoDate(at(today0(), 1, '00:00'));
    if (kind === 'daily') P.forEach(k => S.T[k] = DEFT[k]);
    else if (kind === 'x') { S.T.x1 = DEFT.x1; S.DT.x1 = tomorrow; if (XN > 1) { S.T.x2 = DEFT.x2; S.DT.x2 = tomorrow; } }
    else if (kind) S.T[kind] = DEFT[kind];
    if (kind === 'c') S.DT.c = isoDate(today0());
    (q.get('tt') || '').split(',').forEach(x => { const m = /^([a-z0-9]{1,3}):(\d{2}:\d{2})$/.exec(x); if (m && m[1] in S.T) S.T[m[1]] = r5(m[2]); });
    (q.get('dd') || '').split(',').forEach(x => { const m = /^([a-z0-9]{1,3}):(\d{4}-\d{2}-\d{2})$/.exec(x); if (m && m[1] in S.DT) S.DT[m[1]] = m[2]; });
    return S;
  }
  // 알림 이름: 한글·영문·숫자·공백·( ) - · 만, 10자 이내
  function cleanName(v) {
    return String(v || '').normalize('NFC').replace(/[^가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 ()·\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 10);
  }

  // ---- 알림 계획: 항목 = {code, name, first, rule(D1~D7 | W1010100 | M1 | X), n, t} ----
  //  - 등록하는 지금 이후 가장 가까운 복용 시간부터 (지난 시간은 건너뜀)
  //  - '방금 약을 먹었어요': 지금과 가장 가까운 오늘 복용분을 먹은 것으로 보고 1회 빼고 그 다음부터
  // 시간 변경은 남은 실제 알림에만 적용한다. 원래 복용 기간을 다시 시작하지 않는다.
  function remainingPlan(S, now) {
    const items = [], pending = new Map(), active = new Set();
    let err = '', last = null, zAt = null;
    for (const a of S.edit.alarms) {
      if (a.shown || a.at <= now) continue;
      const key = a.kind + ':' + a.at;
      pending.set(key, (pending.get(key) || 0) + 1);
    }
    for (const raw of S.edit.items) {
      const it = { ...raw, first: new Date(raw.first) };
      const kind = ['np', 'z'].includes(it.code) ? it.code : 'dose';
      const slot = it.code === 'x' ? (it.slot || (it.name === '알림 2' ? 'x2' : 'x1'))
        : it.code === 'np' ? 'c' : it.code;
      const interval = slot === 'h8' ? 8 : slot === 'h12' ? 12 : 0;
      const t = slot === 'z' ? it.t : interval ? plusH(S.T[slot], interval * (it.idx - 1)) : S.T[slot];
      let run;
      for (const w of occOf(it)) {
        const key = kind + ':' + w.getTime();
        if (!pending.get(key)) { run = null; continue; }
        pending.set(key, pending.get(key) - 1);
        active.add(slot);
        let changed;
        if (interval) {
          // 8·12시간마다: 바뀐 만큼 모든 알림을 같이 옮김 (간격 유지, 자정을 넘겨도 됨)
          const mm = v => +v.slice(0, 2) * 60 + +v.slice(3);
          let dm = (mm(t) - mm(it.t)) % 1440; if (dm > 720) dm -= 1440; if (dm <= -720) dm += 1440;
          changed = new Date(w.getTime() + dm * 60e3);
        } else if (it.code === 'x') changed = new Date(S.DT[slot] + 'T' + t);
        else {
          // 자기전 0~4시는 전날 밤 복용: 원래 날짜에서 밤 보정을 빼고 새 시각 기준으로 다시 붙임
          const base = at(w, -night(it.code, it.t), '00:00');
          changed = at(base, night(it.code, t), t);
        }
        if (!(changed > now)) err = '이미 지난 시간이 있어요. 남은 알림을 모두 받을 수 있도록 시간을 늦춰 주세요.';
        if (kind === 'dose' && (!last || last < changed)) last = changed;
        if (slot === 'z') { zAt = changed; if (!S.z) continue; }
        if (run) run.n++;
        else {
          run = { ...it, first: changed, n: 1, t, slot };
          items.push(run);
        }
      }
    }
    if ([...pending.values()].some(Boolean)) err = '저장된 일정과 알림이 달라요. 알림 관리 화면에서 확인해 주세요.';
    if (!['c', 'x'].includes(S.kind) && !zAt && last && S.canAddZ) {
      const z = at(today0(last), -2, '10:00');
      if (z > now) {
        zAt = z;
        if (S.z) items.push({ code:'z', name:NAME.z, first:z, rule:'X', n:1, t:'10:00' });
      }
    }
    const doses = alarmsOf(items).filter(a => a.kind === 'dose');
    if (S.kind === 'h8' || S.kind === 'h12') {
      const step = (S.kind === 'h8' ? 8 : 12) * 3600000;
      if (doses.some((a,i) => i && a.at - doses[i-1].at !== step))
        err = '날짜를 유지하면서 복용 간격을 맞출 수 없어요. 다른 시각을 선택해 주세요.';
    }
    return { items, last, zAt, err, active, count:doses.length };
  }

  // 같은 시각에 두 번 복용하도록 잡힌 경우 (아침·점심을 같은 시각으로 바꾼 경우 등)
  function dupErr(S, active) {
    if (S.kind === 'daily') {
      const ks = S.P.filter(k => !active || active.has(k)).sort((a, b) => DAILY.indexOf(a) - DAILY.indexOf(b));
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++)
        if (S.T[ks[i]] === S.T[ks[j]]) return `${NAME[ks[i]]}과 ${NAME[ks[j]]} 시각이 같아요. 다른 시각으로 바꿔 주세요.`;
    }
    if (S.kind === 'x' && S.XN > 1 && (!active || (active.has('x1') && active.has('x2')))
        && S.T.x1 === S.T.x2 && S.DT.x1 === S.DT.x2) return '알림 1과 알림 2의 날짜·시각이 같아요. 다르게 바꿔 주세요.';
    return '';
  }
  function plan(S, now) {
    const R = planRaw(S, now), d = dupErr(S, R.active);
    if (d && !R.err) R.err = d;
    return R;
  }
  function planRaw(S, now) {
    now = now || new Date();
    if (S.edit) return remainingPlan(S, now);
    const today = today0(now), items = [], took = S.took, D = S.D, T = S.T, DT = S.DT, kind = S.kind;
    let err = '';
    if (kind === 'daily' || kind === 'h8' || kind === 'h12') {
      const slots = kind === 'daily'
        ? S.P.map(k => ({ code: k, name: NAME[k], t: T[k], nx: night(k, T[k]) }))
        : Array.from({ length: kind === 'h8' ? 3 : 2 }, (_, i) => ({ code: kind, name: NAME[kind], idx: i + 1, t: plusH(T[kind], (kind === 'h8' ? 8 : 12) * i), nx: 0 }));
      const occ = [];
      if (kind === 'daily') {
        // 하루 안의 순서: 자정 넘긴 자기전은 맨 뒤
        slots.sort((a, b) => (a.nx - b.nx) || a.t.localeCompare(b.t));
        for (let d = -1; d <= D + 1; d++) for (const s of slots) occ.push({ s, day: d, when: at(today, d + s.nx, s.t) });
      } else {
        // 8·12시간마다: '첫 알림' 시각을 기준으로 간격대로 이어지는 하나의 줄 (어제 첫 알림부터)
        const step = (kind === 'h8' ? 8 : 12) * 3600e3, a0 = at(today, -1, T[kind]).getTime();
        for (let k = 0; k < (D + 3) * slots.length; k++) occ.push({ s: slots[k % slots.length], day: Math.floor(k / slots.length) - 1, when: new Date(a0 + k * step) });
      }
      let total = D * slots.length, from;
      // '방금 먹었어요': 어제·오늘 복용분 중 지금과 가장 가까운 것을 먹은 것으로 (자정 넘긴 자기전 포함)
      const cand = occ.filter(o => o.day <= 0);
      const near = cand.reduce((a, o) => !a || Math.abs(o.when - now) < Math.abs(a.when - now) ? o : a, null);
      if (took && near) { total -= 1; from = occ.indexOf(near) + 1; }
      // 8·12시간마다는 지정한 첫 알림 시각부터 시작
      else from = occ.findIndex(o => o.when > now && (kind === 'daily' || o.s === slots[0]));
      const pick = occ.slice(from, from + Math.max(0, total));
      for (const s of slots) {
        const mine = pick.filter(o => o.s === s);
        if (mine.length) items.push({ code: s.code, name: s.name, idx: s.idx, first: mine[0].when, rule: 'D1', n: mine.length, t: s.t });
      }
    } else if (IV[kind]) {
      const iv = IV[kind], t = T[kind];
      let total = Math.ceil(D / iv), first;
      if (took) { total -= 1; first = at(today, iv, t); } else first = at(today, 0, t) > now ? at(today, 0, t) : at(today, 1, t);
      if (total > 0) items.push({ code: kind, name: NAME[kind], first, rule: 'D' + iv, n: total, t });
    } else if (kind === 'mo') {
      const t = T.mo;
      const base = took || at(today, 0, t) > now ? at(today, 0, t) : at(today, 1, t);
      const offset = took ? 1 : 0, count = D - offset, anchorDay = base.getDate();
      if (count > 0) items.push({ code: 'mo', name: NAME.mo, first: monthlyDate(base, offset, anchorDay), rule: 'M1', anchorDay, n: count, t });
    } else if (kind === 'wd') {
      const t = T.wd, occ = [];
      for (let d = 0; d < D; d++) { const w = at(today, d, t); if (S.W[wk(w)] === '1') occ.push(w); }
      let list = occ;
      if (took && occ.length && occ[0].toDateString() === today.toDateString()) list = occ.slice(1);
      list = list.filter(w => w > now);
      if (list.length) items.push({ code: 'wd', name: '매주 ' + [...WEEK].filter((_, i) => S.W[i] === '1').join('·'), first: list[0], rule: 'W' + S.W, n: list.length, t });
    } else if (kind === 'c') {
      const [a, b] = S.C, t = T.c, s0 = new Date(DT.c + 'T00:00');
      for (let i = 0; i < D; i++) {
        let first = at(s0, i * (a + b), t), n = a;
        if (i === 0 && first.toDateString() === today.toDateString() && (took || first <= now)) { first = at(s0, 1, t); n = a - 1; }
        if (n > 0) items.push({ code: 'c', name: NAME.c + (D > 1 ? ` (${i + 1}팩)` : ''), first, rule: 'D1', n, t });
        items.push({ code: 'np', name: NAME.np, first: at(s0, (i + 1) * (a + b), t), rule: 'X', n: 1, t });
      }
    } else if (kind === 'x') {
      for (let i = 1; i <= S.XN; i++) {
        const w = new Date(`${DT['x' + i]}T${T['x' + i]}`);
        if (!(w > now)) err = '알림 날짜·시각이 지났어요. 앞으로의 날짜로 바꿔 주세요.';
        items.push({ code: 'x', name: S.XN > 1 ? `알림 ${i}` : '알림', first: w, rule: 'X', n: 1, t: T['x' + i] });
      }
    }
    // 약 떨어지기 전 알림: 첫 알림~마지막 복용이 7일 이상일 때만. 마지막 복용일 2일 전(날짜 기준) 오전 10시
    let last = null, firstAll = null;
    for (const it of items) if (it.code !== 'np') {
      const o = occOf(it); if (!last || o[o.length - 1] > last) last = o[o.length - 1];
      if (!firstAll || it.first < firstAll) firstAll = it.first;
    }
    let zAt = null;
    if (!['c', 'x'].includes(kind) && last && firstAll) {
      const span = Math.round((today0(last) - today0(firstAll)) / 864e5) + 1;
      const zw = at(today0(last), -2, '10:00');
      if (span >= 7 && zw > now) zAt = zw;
    }
    if (S.z && zAt) items.push({ code: 'z', name: NAME.z, first: zAt, rule: 'X', n: 1, t: '10:00' });
    return { items, last, zAt, err };
  }

  // 알림이 울리는 모든 시각 (ics 반복 규칙과 같은 계산. 매월은 그 날짜가 없는 달을 건너뜀)
  function occOf(it) {
    const out = [it.first];
    if (it.rule === 'X' || it.n < 2) return out;
    if (it.rule[0] === 'D') { for (let k = 1; k < it.n; k++) out.push(at(it.first, k * +it.rule.slice(1), hm(it.first))); }
    else if (it.rule === 'M1') {
      const anchor = it.anchorDay || it.first.getDate();
      for (let month = 1; out.length < it.n; month++) {
        const date = monthlyDate(it.first, month, anchor);
        // 기준일이 없는(이전 버전에서 등록된) 일정은 이미 예약된 날짜를 유지
        if (it.anchorDay || date.getDate() === anchor) out.push(date);
      }
    } else {
      for (let d = at(it.first, 1, hm(it.first)); out.length < it.n; d = at(d, 1, hm(it.first))) if (it.rule[1 + wk(d)] === '1') out.push(d);
    }
    return out;
  }
  // 알림 하나하나 (휴대폰 알림·서버 발송 시각에 씀). label = 알림 본문 앞부분
  function alarmsOf(items) {
    const out = [];
    for (const it of items) for (const w of occOf(it)) {
      const kind = it.code === 'z' ? 'z' : it.code === 'np' ? 'np' : 'dose';
      out.push({ at: w.getTime(), kind, label: kind === 'dose' ? (DAILY.includes(it.code) ? `${it.name} ${fmtT(hm(w))}` : fmtT(hm(w))) : '' });
    }
    return out.sort((a, b) => a.at - b.at);
  }
  const bodyOf = a => a.kind === 'z' ? '마지막 복용일 2일 전이에요.' : a.kind === 'np' ? '새 약 팩을 시작하는 날이에요.' : `${a.label} · 약 드실 시간이에요`;

  // ---- 문구 ----
  function headline(S) {
    const k = S.kind, D = S.D;
    if (k === 'daily') return `하루 ${S.P.length}번, ${D}일 동안`;
    if (k === 'o') return `하루 1번, ${D}일 동안`;
    if (IV[k]) return `${NAME[k]}, ${D}일 동안`;
    if (k === 'mo') return `한 달에 한 번, ${D}개월 동안`;
    if (k === 'h8' || k === 'h12') return `${NAME[k]}, ${D}일 동안`;
    if (k === 'wd') return `매주 ${[...WEEK].filter((_, i) => S.W[i] === '1').join('·')}, ${D}일 동안`;
    if (k === 'c') return `${S.C[0]}일 먹고 ${S.C[1]}일 쉬기${D > 1 ? `, ${D}팩` : ''}`;
    if (k === 'x') return S.XN > 1 ? '알림 2번' : '알림 1번';
    return '복약 알림';
  }
  // 첫 알림: '오늘 저녁 오후 7:30' / '내일 오전 8:00' / '12월 21일(월) 오전 8:00'
  function firstDose(R) {
    const a = alarmsOf(R.items).find(x => x.kind === 'dose');
    if (!a) return null;
    const d = new Date(a.at), t0 = today0(), diff = Math.round((today0(d) - t0) / 864e5);
    const when = diff === 0 ? '오늘' : diff === 1 ? '내일' : dayK(d, true);
    return { at: d, label: a.label, when };
  }
  function subline(S, R) {
    const doses = alarmsOf(R.items).filter(a => a.kind === 'dose');
    if (!doses.length) return '';
    const f = new Date(doses[0].at), l = new Date(doses[doses.length - 1].at);
    const fi = R.items.find(it => it.first.getTime() === doses[0].at && it.code !== 'z');
    const fl = fi && DAILY.includes(fi.code) ? fi.name : fmtT(hm(f));
    if (doses.length === 1) return `${dayK(f, true)} ${fmtT(hm(f))}`;
    if (S.kind === 'x') return isoDate(f) === isoDate(l) ? `${dayK(f, true)} ${doses.map(d => fmtT(hm(new Date(d.at)))).join(' · ')}`
      : doses.map(d => `${dayK(new Date(d.at), true)} ${fmtT(hm(new Date(d.at)))}`).join(' · ');
    return `${dayK(f, true)} ${fl}부터 ${dayK(l, l.getMonth() !== f.getMonth())}까지`;
  }

  // ---- 달력: 한 주 줄 + 펼치는 전체 달력(알림 있는 달만, 옆으로 넘김). 점 1개 = 알림 1번 ----
  function calHtml(items, open) {
    const marks = new Map();
    let first = null;
    for (const it of items) for (const w of occOf(it)) {
      const k = isoDate(w); if (!marks.has(k)) marks.set(k, []); marks.get(k).push({ w, c: dotOf(it.code) });
      if (!first || w < first) first = w;
    }
    if (!first) return '';
    marks.forEach(v => v.sort((a, b) => a.w - b.w));
    const tk = isoDate(new Date()), WH = [...DOW].map((w, i) => `<span class="w${i ? '' : ' s'}">${w}</span>`).join('');
    const cell = d => {
      const k = isoDate(d), cs = marks.get(k) || [];
      const cls = ['c', d.getDay() === 0 ? 's' : '', k === tk ? 'td' : '', cs.length ? 'on' : ''].filter(Boolean).join(' ');
      return `<span class="${cls}"><b>${d.getDate()}</b><em>${cs.slice(0, 6).map(x => `<i style="background:${x.c}"></i>`).join('')}</em><small>${k === tk ? '오늘' : ''}</small></span>`;
    };
    const ws = at(first, -first.getDay(), '00:00');
    let strip = WH; for (let i = 0; i < 7; i++) strip += cell(at(ws, i, '00:00'));
    const yms = [...new Set([...marks.keys()].sort().map(k => k.slice(0, 7)))];
    const months = yms.map((ym, i) => {
      const f = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1), dim = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
      let c = WH; for (let j = 0; j < f.getDay(); j++) c += '<span></span>';
      for (let d = 1; d <= dim; d++) c += cell(new Date(f.getFullYear(), f.getMonth(), d));
      return `<section><div class="mh"><b>${f.getMonth() + 1}월</b>${yms.length > 1 ? `<span>${i + 1} / ${yms.length}${i < yms.length - 1 ? ' · 옆으로 넘겨 보세요 ›' : ''}</span>` : ''}</div><div class="g">${c}</div></section>`;
    }).join('');
    return `<div class="g"${open ? ' hidden' : ''}>${strip}</div><div class="months"${open ? '' : ' hidden'}>${months}</div>`
      + `<button type="button" class="calbtn" data-cal>${open ? '달력 접기' : '한 달 달력 보기'}${CHEV}</button>`;
  }

  // ---- 아이콘 ----
  const CLOCK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M5 4 3 6M19 4l2 2"/></svg>';
  const CALI = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  const CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  const BELL = (c, s) => `<svg width="${s || 26}" height="${s || 26}" viewBox="0 0 24 24" fill="none" stroke="${c || '#FFFFFF'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`;
  const LOCK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#088047" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 22px;margin-top:1px"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const OK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#088047" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  const DOWNI = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#7A5200" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 24px;margin-top:2px"><circle cx="12" cy="12" r="10"/><path d="m16 12-4 4-4-4M12 8v8"/></svg>';

  // ---- 시각·날짜 상자 ----
  function tbox(key, t, size) {
    const cls = size === 'big' ? 'tb big' : size === 'small' ? 'tb small' : 'tb';
    return `<label class="${cls}" aria-label="시간 바꾸기, 지금 ${fmtT(t)}">`
      + `<span class="v">${size === 'small' ? '' : CLOCK}<span class="t"><span class="ap">${apOf(t)}</span><span class="hm">${hmOf(t)}</span></span></span>`
      + `<span class="chg">${size === 'small' ? '' : '바꾸기'}${CHEV}</span>`
      + `<input type="time" step="60" data-t="${key}" value="${t}"></label>`;
  }
  function dbox(key, v, min, max) {
    const d = new Date(v + 'T00:00');
    return `<label class="tb date" aria-label="날짜 바꾸기, 지금 ${dayK(d, true)}">`
      + `<span class="v">${CALI}<span class="t"><span class="hm">${dayK(d, true)}</span></span></span>`
      + `<span class="chg">바꾸기${CHEV}</span>`
      + `<input type="date" data-d="${key}" value="${v}" min="${min}" max="${max}"></label>`;
  }
  function timesHtml(S, active) {
    const k = S.kind, T = S.T, row = (code, label, inner) =>
      `<div class="trow"><span class="slot"><i class="dot" style="background:${dotOf(code)}"></i>${label}</span>${inner}</div>`;
    const single = (code, label, inner, note) =>
      `<div class="single"><span class="slot"><i class="dot" style="background:${dotOf(code)}"></i>${label}</span>${inner}${note ? `<span class="note">${note}</span>` : ''}</div>`;
    if (k === 'daily') {
      const ks = S.P.filter(k => !active || active.has(k)).sort((a, b) => DAILY.indexOf(a) - DAILY.indexOf(b));
      if (ks.length === 4) return `<div class="tgrid">${ks.map(c => `<div><span class="slot"><i class="dot" style="background:${dotOf(c)}"></i>${NAME[c]}</span>${tbox(c, T[c], 'small')}</div>`).join('')}</div>`;
      if (ks.length === 1) return single(ks[0], NAME[ks[0]], tbox(ks[0], T[ks[0]], 'big'));
      return `<div class="times">${ks.map(c => row(c, NAME[c], tbox(c, T[c]))).join('')}</div>`;
    }
    if (k === 'h8' || k === 'h12') {
      const n = k === 'h8' ? 3 : 2, st = k === 'h8' ? 8 : 12;
      const list = Array.from({ length: n }, (_, i) => fmtT(plusH(T[k], st * i))).join(' · ');
      return single(k, '첫 알림', tbox(k, T[k], 'big'), `${list}에 알려드려요`);
    }
    if (IV[k] || k === 'mo' || k === 'wd') return single(k, '복용 시각', tbox(k, T[k], 'big'));
    if (k === 'c') {
      if (active) return single('c', '남은 알림 시각', tbox('c', T.c, 'big'), '처음 정한 복용일과 휴약일은 유지돼요.');
      const t0 = today0();
      return `<div class="single"><span class="slot"><i class="dot" style="background:${dotOf('c')}"></i>복용 시작일</span>${dbox('c', S.DT.c, isoDate(t0), isoDate(at(t0, 60, '00:00')))}`
        + `<span class="slot" style="margin-top:6px"><i class="dot" style="background:${dotOf('c')}"></i>복용 시각</span>${tbox('c', T.c, 'big')}</div>`;
    }
    if (k === 'x') {
      const t0 = today0();
      let h = '';
      for (let i = 1; i <= S.XN; i++) if (!active || active.has('x' + i)) h += `<div class="single"><span class="slot"><i class="dot" style="background:#0CAB60"></i>${S.XN > 1 ? `알림 ${i}` : '알림'}</span>`
        + dbox('x' + i, S.DT['x' + i], isoDate(t0), isoDate(at(t0, 180, '00:00'))) + tbox('x' + i, T['x' + i], 'big') + '</div>';
      return h;
    }
    return '';
  }

  // ---- 등록한 알림 목록 (완료·관리 화면) ----
  function listHtml(items, nextAt) {
    const isNext = it => nextAt && occOf(it).some(w => w.getTime() === nextAt);
    const tag = it => isNext(it) ? '<span class="tag">다음 알림</span>' : '';
    const daily = items.filter(it => DAILY.includes(it.code));
    let h = '';
    if (daily.length === 4) {
      h += '<div class="q">' + daily.map(it => `<div${isNext(it) ? ' style="background:#EAF5EF"' : ''}><span class="k"><i class="dot" style="background:${dotOf(it.code)}"></i>${it.name}</span><span class="v">${fmtT(it.t)}</span></div>`).join('') + '</div>';
    } else {
      h += daily.map(it => `<div class="r${isNext(it) ? ' next' : ''}"><span class="k"><i class="dot" style="background:${dotOf(it.code)}"></i>${it.name}${tag(it)}</span><span class="v">${fmtT(it.t)}</span></div>`).join('');
    }
    const hh = items.filter(it => it.code === 'h8' || it.code === 'h12');
    if (hh.length) h += `<div class="r${hh.some(isNext) ? ' next' : ''}"><span class="k"><i class="dot" style="background:#0CAB60"></i>${hh[0].name}</span><span class="v s">${hh.map(it => fmtT(it.t)).join(' · ')}</span></div>`;
    for (const it of items) {
      if (DAILY.includes(it.code) || it.code === 'h8' || it.code === 'h12') continue;
      const one = it.rule === 'X';
      const v = one ? `${dayK(it.first)} ${fmtT(hm(it.first))}` : fmtT(it.t);
      h += `<div class="r${isNext(it) ? ' next' : ''}"><span class="k"><i class="dot" style="background:${dotOf(it.code)}"></i>${esc(it.name)}${tag(it)}</span><span class="v${one ? ' s' : ''}">${v}</span></div>`;
    }
    return `<div class="list">${h}</div>`;
  }

  // ---- 메인 화면 ----
  // cfg: { plat:'ios'|'android', method, otherText, otherHref, priv, hint, banner, ring, onMain(S,R) → true면 시트 열기, onSubmit(S,R,name) }
  function mountMain(S, cfg) {
    const root = $('v-main');
    let calOpen = false, R = null;
    root.innerHTML = `${cfg.banner ? `<div class="banner">${DOWNI}<span><b>${cfg.banner}</b><span>아래 <b style="display:inline;font-size:inherit">[복약 알림 받기]</b>를 한 번 더 눌러 주세요.</span></span></div>` : ''}
      <div class="head"><h1 id="m-h1"></h1><span class="sub" id="m-sub"></span></div>
      <div id="m-times"></div>
      <div class="calbox" id="m-cal"></div>
      <div class="toggles">
        <button type="button" class="tg" id="m-took" aria-pressed="false"><span class="bx">${CHECK}</span><span class="tx"><b>방금 약을 먹었어요</b><span id="m-took-s"></span></span></button>
        <button type="button" class="tg" id="m-z" aria-pressed="false"><span class="bx">${CHECK}</span><span class="tx"><b>약 떨어지기 전에 알려주세요</b><span id="m-z-s"></span></span></button>
      </div>
      <p class="err" id="m-err" role="alert" hidden style="margin:14px 24px 0"></p>
      <div class="spacer"></div>
      ${FOOT(true, cfg.otherText, typeof cfg.otherHref === 'function' ? cfg.otherHref(S) : cfg.otherHref)}
      <div class="dockpad"></div>
      <div class="dock" id="m-dock"><div><span class="method">${cfg.method}</span>
        <button type="button" class="btn${cfg.ring ? ' ring' : ''}" id="m-go">${BELL()}복약 알림 받기</button></div></div>
      <div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t"><div class="dim" data-close></div><div class="box">
        <div class="sheet-body">
        <div><h2 id="sh-t" tabindex="-1">알림 이름을 붙일까요?</h2><span class="lead">약이 여러 개면 구분하기 좋아요. 비워 두셔도 돼요.</span></div>
        <label>알림 이름 (선택)<input type="text" id="sh-name" maxlength="10" placeholder="예) 감기약, 피부과약" autocomplete="off" enterkeyhint="done"></label>
        <div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:14px;font-weight:700;color:#555555">이렇게 알려드려요</span>
          <div class="pv"><span class="ic">${BELL('#FFFFFF', 22)}</span><span><b id="sh-pt"></b><span id="sh-pb"></span></span></div></div>
        <div class="priv">${LOCK}<span><b>약국은 알림 이름을 볼 수 없어요</b><span>${cfg.priv}</span></span></div>
        <div class="hintbox">${cfg.hint}</div>
      </div><div class="sheet-bottom">
        <p class="err" id="sh-err" role="alert" hidden></p>
        <button type="button" class="btn" id="sh-ok">알림 받기</button>
        <button type="button" class="link" style="text-decoration:none;color:#444444" data-close>닫기</button>
      </div></div></div>`;
    const sheet = $('sheet'), nameEl = $('sh-name');
    nameEl.value = S.name;

    function render() {
      R = plan(S);
      $('m-h1').textContent = S.edit ? (R.count ? '남은 복약 알림 ' + R.count + '회' : '남은 알림 시간 변경') : headline(S);
      // 기간 + 총 횟수 (1회 알림 제외)
      const nDose = alarmsOf(R.items).filter(a => a.kind === 'dose').length;
      $('m-sub').textContent = subline(S, R) + (nDose > 1 && S.kind !== 'x' ? ` · 총 ${nDose}번` : '');
      // 다른 휴대폰 링크: 지금 바꾼 시각·체크를 실어서
      const oth = root.querySelector('a.other');
      if (oth && typeof cfg.otherHref === 'function') oth.href = cfg.otherHref(S);
      $('m-times').innerHTML = timesHtml(S, R.active);
      $('m-cal').innerHTML = calHtml(R.items, calOpen);
      $('m-cal').hidden = !R.items.length;
      const fd = firstDose(R);
      $('m-took').hidden = !!S.edit || S.kind === 'x';
      $('m-took').setAttribute('aria-pressed', S.took);
      $('m-took-s').textContent = fd ? `${fd.when} ${fd.label}부터 알려드려요` : '';
      $('m-z').hidden = !R.zAt;
      $('m-z').setAttribute('aria-pressed', S.z);
      if (R.zAt) $('m-z-s').textContent = S.z ? `${dayK(R.zAt)} 오전 10:00에 알려드려요` : '마지막 복용 2일 전에 알려드려요';
      const msg = R.err || (!R.items.length ? '남은 복용 알림이 없어요.' : '');
      $('m-err').hidden = !msg; $('m-err').textContent = msg;
      $('m-go').disabled = !!msg;
      // 시트 미리보기: 제목 = 알림 이름(없으면 복약 알림), 본문 = 첫 복용
      $('sh-pt').textContent = cleanName(nameEl.value) || '복약 알림';
      $('sh-pb').textContent = fd ? `${fd.label} · 약 드실 시간이에요` : '약 드실 시간이에요';
      root.querySelectorAll('input[data-t]').forEach(el => el.onchange = () => {
        if (/^\d{2}:\d{2}$/.test(el.value)) S.T[el.dataset.t] = r5(el.value);
        render();
      });
      root.querySelectorAll('input[data-d]').forEach(el => el.onchange = () => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) S.DT[el.dataset.d] = el.value;
        render();
      });
      const cb = root.querySelector('[data-cal]'); if (cb) cb.onclick = () => { calOpen = !calOpen; render(); };
    }
    $('m-took').onclick = () => { S.took = !S.took; render(); };
    $('m-z').onclick = () => { S.z = !S.z; render(); };
    nameEl.oninput = () => { S.name = cleanName(nameEl.value); $('sh-pt').textContent = S.name || '복약 알림'; };
    // 시트를 열면 뒤 화면은 비활성, 포커스는 시트 안에서만
    const openSheet = () => {
      for (const el of root.children) if (el !== sheet) el.inert = true;
      sheet.classList.add('on');
      sheet.querySelector('.sheet-body').scrollTop = 0;
      $('sh-t').focus({ preventScroll: true });
    };
    const close = () => {
      sheet.classList.remove('on');
      for (const el of root.children) el.inert = false;
      $('sh-err').hidden = true;
      if (root.classList.contains('on')) $('m-go').focus({ preventScroll: true });
    };
    sheet.querySelectorAll('[data-close]').forEach(el => el.onclick = close);
    sheet.onkeydown = e => {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      const first = nameEl, last = sheet.querySelector('button[data-close]');
      if (e.shiftKey && [first, $('sh-t')].includes(e.target)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
    };
    $('m-go').onclick = () => {
      if (cfg.onMain && cfg.onMain(S, R) === false) return;
      stat('sheet');
      openSheet();
    };
    $('sh-ok').onclick = async () => {
      S.name = cleanName(nameEl.value);
      stat('submit');
      const b = $('sh-ok'); b.disabled = true;
      try {
        // 시트를 연 사이 시각이 지나 일정이 바뀌었으면 다시 확인
        const next = plan(S);
        if (next.err || !next.items.length || JSON.stringify(alarmsOf(next.items)) !== JSON.stringify(alarmsOf(R.items))) {
          close(); render(); toast('일정이 바뀌었어요. 첫 알림을 다시 확인해 주세요.'); return;
        }
        await cfg.onSubmit(S, next, S.name);
      }
      catch (e) { $('sh-err').textContent = (e && e.message) || '잠시 후 다시 시도해 주세요.'; $('sh-err').hidden = false; }
      finally { b.disabled = false; }
    };
    render();
    return { render, close, openSheet };
  }

  // 하단: 문의·개인정보처리방침 (+ 다른 휴대폰 링크)
  function FOOT(line, otherText, otherHref) {
    return `<div class="foot${line ? ' line' : ''}">문의 <a href="mailto:ahyeonolive@naver.com">ahyeonolive@naver.com</a> · <a href="privacy.html">개인정보처리방침</a>`
      + (otherText ? `<br><a class="other" href="${otherHref}">${otherText}</a>` : '') + '</div>';
  }

  // 지금 화면의 값(바꾼 시각·이름·체크)을 실은 주소. useQuery: # 대신 ? (안드로이드 intent는 # 를 못 넘김)
  function carry(S, page, extra, useQuery) {
    const h = new URLSearchParams(S.key);
    const tt = Object.entries(S.T).map(([k, v]) => `${k}:${v}`).join(','), dd = Object.entries(S.DT).map(([k, v]) => `${k}:${v}`).join(',');
    if (tt) h.set('tt', tt); if (dd) h.set('dd', dd);
    if (S.name && !useQuery) h.set('nm', S.name);
    if (S.took) h.set('tk', '1'); h.set('zz', S.z ? '1' : '0');
    Object.entries(extra || {}).forEach(([k, v]) => h.set(k, v));
    const base = location.origin + location.pathname.replace(/[^/]*$/, '') + (page || '');
    return base + (useQuery ? '?' : '#') + h.toString();
  }
  // 이용 횟수: 날짜·화면·이벤트별 합계 +1만 (쿠키·기기 정보 없음)
  // 집계에서 뺄 것: 자동화 브라우저·봇, 그리고 QR 정보 없이 연 화면 (실제 손님은 QR을 찍어 #p=… 를 갖고 옴)
  const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview/i;
  const hasQR = () => !!new URLSearchParams(location.hash.slice(1) || location.search.slice(1)).get('p');
  function stat(e) {
    if (navigator.webdriver || BOT.test(navigator.userAgent)) return;
    if (e === 'view' && !hasQR()) return;
    try {
      const p = /ios\.html$/.test(location.pathname) ? 'ios' : /android\.html$/.test(location.pathname) ? 'android' : 'pc';
      navigator.sendBeacon('https://pill-alarm.alarming.workers.dev/stat', new Blob([JSON.stringify({ p, e })], { type: 'text/plain' }));
    } catch (x) { /* 집계 실패는 무시 */ }
  }
  function show(id) { document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === id)); window.scrollTo(0, 0); }
  function toast(msg) {
    let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3000);
  }
  // 안내 화면(QR 없음·잘못된 QR)
  function notice(title, text) {
    $('v-main').innerHTML = `<div class="center"><h1>${title}</h1><p>${text}</p></div>${FOOT(false)}`;
  }

  return { NAME, DAILY, stat, read, plan, occOf, alarmsOf, bodyOf, headline, subline, firstDose, listHtml, mountMain, carry, show, toast, notice,
    FOOT, esc, fmtT, hm, dayK, isoDate, today0, cleanName, dotOf, icons: { BELL, OK, CALI, CLOCK, CHEV, DOWNI } };
})();
