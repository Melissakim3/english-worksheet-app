// 원본: Melissakim3/cm-variant public/lib/workbook.js — 모양을 바꿀 때는 두 곳을 같이 고칠 것
// 지문 완전정복 워크북 (종이 절약형) — 선생님이 고른 모양 그대로 (2026-10-08, 올림포스1 Ch.05 견본)
//   1쪽 STAGE 1 문장 뜯어보기 · 2쪽 STAGE 2 흐름 지도 + Lv1~4 · 3쪽 Lv5 + 쉬운 말로 다시 읽기 · 4쪽 정답
//   모양(칸 비율·글꼴·색·순서)은 여기서만 정하고, 지문마다 바뀌는 내용은 워크북.json으로 받음 (모양 설명: docs/workbook.md)
//   번호(문장 번호, 선지 ①~⑤, 끼울 자리)는 코드가 붙이고, json에는 글만 둠
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// __밑줄__ → <u>밑줄</u> (요약 상자·한 줄 요지에서 핵심어 표시)
const marked = (s) => esc(s).replace(/__(.+?)__/g, '<u>$1</u>');
const CIRCLE = ['①', '②', '③', '④', '⑤'];
// 4-C 문장 넣기는 7문장 이상일 때만 (주어진 문장을 뺀 뒤 6문장 이상이어야 ①~⑤ 자리). 짧은 지문은 4-C만 빼고 나머지는 그대로
export const canInsert = (n) => n >= 7;
// 같은 지문이면 늘 같은 자리 (generate.js와 같은 방식)
function seeded(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}
// 낱말 경계로 찾기 (대소문자 그대로) → [시작, 끝] 또는 null
export function findIn(sentence, target) {
  const t = String(target ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const m = new RegExp(`(?<![A-Za-z’'])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z])`).exec(sentence);
  return m ? [m.index, m.index + t.length] : null;
}
const FLOW_COLORS = ['#e8c547', '#5bb974', '#e8829a', '#5b9bd5', '#a07cc5', '#e39b4f', '#4fb3b3'];

// 워크북 구성 — 선생님이 골라서 만듦 (keys = 그 부분에 필요한 json 칸). 고르지 않으면 BASE 다섯 개 (원래 4쪽 워크북)
export const PARTS = [
  { id: 'study', name: '문장 뜯어보기', keys: ['study'], desc: '문장마다 해석 · 논리 꼬리표 · 어법 · 단어/동의어/반의어' },
  { id: 'flow', name: '흐름 지도', keys: ['flow', 'core', 'fmarks'], desc: '흐름 단계별 문장 묶음(□ 빈칸 · 〰 어법 · ― 서술형 표시) + 주제 · 요지 · 핵심 대조' },
  { id: 'basic', name: 'Lv1~3 기본', keys: ['lv1', 'lv2', 'lv3'], desc: '단어 · 내용 O/X · 지칭(㉠) · 순서 배열 · 핵심어(보기) · 내 말로 한 줄' },
  { id: 'exam', name: 'Lv4~5 수능·변형', keys: ['lv4', 'lv5'], desc: '지문 가리고: 제목 · 빈칸 · 문장 넣기 · 요약문 · 어법 · 어휘 · 바뀐 문장' },
  { id: 'wrap', name: '쉬운 말로 다시 읽기', keys: ['wrap'], desc: '1번부터 쉬운 말로 소리 내어 읽기 + 주제 · 제목 영어/한글 + 한 줄 요지' },
];
export const BASE_PARTS = ['study', 'flow', 'basic', 'exam', 'wrap'];

// 2쪽 새 모양 (2026-10-19 선생님): 흐름 지도에 표시(□ 빈칸 · 점선 어법 · 밑줄 서술형 · ㉠ 지칭),
//   2-B 순서 배열(모든 문장의 쉬운 말을 섞어서 · 역할은 뺌) · 3-A 핵심어(보기 상자) · 3-B 내 말로 한 줄(틀 문장). 연결어 문제는 뺌
//   □ 빈칸 기준(선생님): type 요지(주제·요지 속 말) · 원인·결과(왜→그래서 부분) · 근거(같은 뜻이 다른 문장에 — why에 'N번'), 이유 없으면 네모 X
//   lv3.keys가 있으면 새 모양, 없으면 예전 모양 그대로
export const newBasic = (d) => !!d?.lv3?.keys;
const REF_MARK = '㉠㉡㉢㉣㉤㉥㉦';
const FMARK_RANGE = { blank: [2, 4], grammar: [3, 6], write: [1, 2] };
const FMARK_NAME = { blank: '빈칸', grammar: '어법', write: '서술형' };
export const BLANK_TYPES = ['요지', '원인·결과', '근거'];
// 흐름 지도에 표시할 자리 (지칭 + 표시) — 문장마다 [시작, 끝, 종류]
function flowSpans(d) {
  const out = {};
  const add = (s, target, kind, extra) => {
    const at = findIn(d.sentences[s - 1] || '', target);
    if (at) (out[s] ||= []).push({ at, kind, ...extra });
    return at;
  };
  if (newBasic(d)) {
    (d.lv2.refs || []).forEach((r, i) => add(r.s, r.target, 'ref', { no: REF_MARK[i] }));
  }
  for (const m of d.fmarks || []) add(m.s, m.target, m.kind);
  return out;
}

// ── AI 답 손보기 (2026-12-04 선생님: Haiku 답이 겹침 · 글자 다름 · 개수로 자꾸 실패) ──
//   검사 전에 코드가 고칠 수 있는 것만 고침 — 내용은 새로 쓰지 않음
//   ① target이 문장에 글자 그대로 없으면: 따옴표 바꾸기 → 첫 낱말~끝 낱말 사이(낱말 2개까지 더 · 덜) → 다른 문장에서 찾기
//   ② 겹치는 표시 · 괄호는 개수에 여유가 있는 쪽을 뺌  ③ 같은 어법 포인트가 너무 많으면 남는 것을 뺌
//   ④ 쉬운 말이 문장 수와 다르면 번호를 맞추고, 빠진 문장은 다른 쉬운 말 · 해석에서 채움
function allIn(sentence, word, flags = 'g') {
  const out = [];
  const re = new RegExp(`(?<![A-Za-z’'])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z])`, flags);
  for (let m; (m = re.exec(sentence));) out.push([m.index, m.index + word.length]);
  return out;
}
const QUOTES = [(t) => t.replace(/'/g, '’'), (t) => t.replace(/’/g, "'"), (t) => t.replace(/[“”]/g, '"'), (t) => t.replace(/"/g, '“')];
function nearIn(sentence, target) {
  const t = String(target ?? '').replace(/\s+/g, ' ').trim();
  if (!t || !sentence) return null;
  if (findIn(sentence, t)) return t;
  for (const f of QUOTES) { const u = f(t); if (u !== t && findIn(sentence, u)) return u; }
  const w = t.split(' ').map((x) => x.replace(/^[^A-Za-z0-9’']+|[^A-Za-z0-9’']+$/g, '')).filter(Boolean);
  if (w.length < 2) return null;
  let best = null;
  for (const [a] of allIn(sentence, w[0], 'gi')) { // 대소문자는 달라도 됨 (AI가 She ↔ she)
    for (const [, b] of allIn(sentence, w[w.length - 1], 'gi')) {
      if (b <= a) continue;
      const span = sentence.slice(a, b);
      const sw = span.split(/\s+/);
      if (Math.abs(sw.length - w.length) > 2) continue;
      const same = w.filter((x) => sw.some((y) => y.replace(/[^A-Za-z0-9’']/g, '').toLowerCase() === x.toLowerCase())).length;
      if (same < Math.ceil(w.length * 0.6)) continue;
      if (!best || span.length < best.length) best = span;
    }
  }
  return best;
}
// m.s 문장에서 먼저, 없으면 가까운 문장부터 → { s, target } 또는 null
function relocate(S, s, target) {
  const order = S.map((_, i) => i + 1).sort((a, b) => (a === s ? -1 : b === s ? 1 : Math.abs(a - s) - Math.abs(b - s)));
  for (const k of order) { const t = nearIn(S[k - 1], target); if (t) return { s: k, target: t }; }
  return null;
}
export function repairWorkbook(d, parts = BASE_PARTS) {
  if (!d?.sentences?.length) return d;
  const S = d.sentences;
  const n = S.length;
  const fixSpot = (m) => {
    if (!m || typeof m !== 'object') return false;
    const s = Number(m.s);
    if (Number.isInteger(s) && s >= 1 && s <= n && findIn(S[s - 1], m.target)) { m.s = s; return true; }
    const r = relocate(S, Number.isInteger(s) ? s : 1, m.target);
    if (!r) return false;
    m.s = r.s; m.target = r.target;
    return true;
  };
  const has = (p) => parts.includes(p);
  if (Array.isArray(d.fmarks)) {
    const nb = has('basic') && newBasic(d);
    const refs = nb ? (d.lv2.refs || []).filter(fixSpot) : [];
    let marks = (d.fmarks || []).filter((m) => m && (!(m.kind in FMARK_RANGE) || fixSpot(m)));
    const count = (k) => marks.filter((m) => m.kind === k).length;
    // 흐름 지도: 지칭이 먼저 자리를 잡고, 표시가 겹치면 여유 있는 쪽을 뺌
    const items = [...refs.map((r) => ({ r, kind: 'ref' })), ...marks.map((m) => ({ m, kind: m.kind }))];
    const kept = [];
    const spare = (it) => (it.kind === 'ref' ? refs.length > 2 : count(it.kind) > (FMARK_RANGE[it.kind]?.[0] ?? 0));
    const drop = (it) => { if (it.kind === 'ref') refs.splice(refs.indexOf(it.r), 1); else marks = marks.filter((x) => x !== it.m); };
    for (const it of items) {
      const o = it.r || it.m;
      it.s = o.s; it.at = findIn(S[o.s - 1], o.target);
      if (!it.at) { kept.push(it); continue; }
      const hit = kept.find((x) => x.at && x.s === it.s && x.at[0] < it.at[1] && it.at[0] < x.at[1]);
      if (!hit) { kept.push(it); continue; }
      if (spare(it)) drop(it);
      else if (hit.kind !== 'ref' && spare(hit)) { drop(hit); kept.splice(kept.indexOf(hit), 1, it); }
      else kept.push(it);
    }
    if (nb) d.lv2.refs = refs;
    d.fmarks = marks;
  }
  // 쉬운 말 개수 맞추기
  const ko = (k) => d.study?.[k - 1]?.ko || S[k - 1];
  if (has('basic') && Array.isArray(d.lv2?.easy)) {
    let e = d.lv2.easy.filter((x) => Array.isArray(x) && x[0]);
    if (e.length === n && new Set(e.map(([, k]) => k)).size !== n) e = e.map(([t], i) => [t, i + 1]);
    const by = new Map();
    for (const [t, k] of e) if (Number.isInteger(k) && k >= 1 && k <= n && !by.has(k)) by.set(k, t);
    const wrapEasy = Array.isArray(d.wrap?.easy) && d.wrap.easy.length === n ? d.wrap.easy : null;
    d.lv2.easy = S.map((_, i) => [by.get(i + 1) ?? wrapEasy?.[i]?.[1] ?? ko(i + 1), i + 1]);
  }
  if (has('wrap') && Array.isArray(d.wrap?.easy) && d.wrap.easy.length !== n) {
    const w = d.wrap.easy.filter((x) => Array.isArray(x) && x[1]).slice(0, n);
    const lv2 = new Map((d.lv2?.easy || []).map(([t, k]) => [k, t]));
    for (let i = w.length; i < n; i++) w.push([d.study?.[i]?.tag || '', lv2.get(i + 1) ?? ko(i + 1)]);
    d.wrap.easy = w;
  }
  // 5-B 어법 · 5-C 어휘 괄호
  if (has('exam') && (grammarInPassage(d.lv5?.grammar) || grammarInPassage(d.lv5?.vocab))) {
    const [lo] = grammarRange(n);
    let g = grammarInPassage(d.lv5.grammar) ? d.lv5.grammar.filter(fixSpot) : null;
    let v = grammarInPassage(d.lv5.vocab) ? d.lv5.vocab.filter(fixSpot) : null;
    const spans = {};
    const fits = (m) => {
      const at = findIn(S[m.s - 1], m.target);
      const list = (spans[m.s] ||= []);
      if (list.length >= 3 || list.some(([a, b]) => at[0] < b && a < at[1])) return false;
      list.push(at);
      return true;
    };
    if (g) {
      const limit = pointLimit(g.length);
      const points = {};
      const out = [];
      g.forEach((m, i) => {
        const left = g.length - i - 1; // 뒤에 남은 개수
        const room = out.length + left >= lo; // 빼도 최소 개수는 지킴
        const p = String(m.point || '').replace(/\s/g, '').toLowerCase();
        if (room && p && (points[p] || 0) >= limit) return;
        if (!fits(m) && room) return;
        if (p) points[p] = (points[p] || 0) + 1;
        out.push(m);
      });
      d.lv5.grammar = out;
    }
    if (v) {
      const out = [];
      v.forEach((m, i) => { if (fits(m) || out.length + (v.length - i - 1) < 2) out.push(m); });
      d.lv5.vocab = out;
    }
  }
  return d;
}

// ── 마지막 손보기 (2026-12-09 선생님: "내 워크북 왜 작동을 안 해? 빨리 고쳐 줘") ──
//   AI 두 번 다 모양이 안 맞으면 멈추지 않고: 못 찾는 표시 · 겹치는 표시 · 넘치는 어법 포인트는 빼고,
//   빠진 쉬운 말은 해석에서 채운 뒤 '개수 최소'는 덜 엄하게 봄(d._lenient) — 내용은 새로 쓰지 않음
export function salvageWorkbook(d, parts = BASE_PARTS) {
  if (!d?.sentences?.length) return d;
  repairWorkbook(d, parts);
  const S = d.sentences;
  const n = S.length;
  const has = (p) => parts.includes(p);
  const ok = (m) => m && Number.isInteger(m.s) && m.s >= 1 && m.s <= n && findIn(S[m.s - 1], m.target);
  if (has('flow') || has('basic')) {
    const spans = {};
    const free = (m) => {
      const at = findIn(S[m.s - 1], m.target);
      const list = (spans[m.s] ||= []);
      if (list.some(([a, b]) => at[0] < b && a < at[1])) return false;
      list.push(at);
      return true;
    };
    if (newBasic(d)) d.lv2.refs = (d.lv2.refs || []).filter((r) => ok(r) && r.answer && free(r)).slice(0, REF_MARK.length);
    if (Array.isArray(d.fmarks)) {
      const count = { blank: 0, grammar: 0, write: 0 };
      d.fmarks = d.fmarks.filter((m) => {
        if (!(m?.kind in count) || !ok(m)) return false;
        if (m.kind === 'blank') {
          if (!BLANK_TYPES.includes(m.type) || !m.why) return false;
          const k = Number((String(m.why).match(/(\d+)\s*번/) || [])[1]);
          if (m.type === '근거' && (!k || k === m.s || k > n)) return false;
        }
        if (count[m.kind] >= FMARK_RANGE[m.kind][1] || !free(m)) return false;
        count[m.kind]++;
        return true;
      });
    }
  }
  const ko = (k) => d.study?.[k - 1]?.ko || S[k - 1];
  if (has('basic') && newBasic(d) && (!Array.isArray(d.lv2.easy) || d.lv2.easy.length !== n)) {
    const by = new Map((Array.isArray(d.lv2.easy) ? d.lv2.easy : []).filter((x) => Array.isArray(x)).map(([t, k]) => [k, t]));
    d.lv2.easy = S.map((_, i) => [by.get(i + 1) || d.wrap?.easy?.[i]?.[1] || ko(i + 1), i + 1]);
  }
  if (has('wrap') && d.wrap && (!Array.isArray(d.wrap.easy) || d.wrap.easy.length !== n)) {
    const w = (Array.isArray(d.wrap.easy) ? d.wrap.easy : []).filter((x) => Array.isArray(x) && x[1]).slice(0, n);
    for (let i = w.length; i < n; i++) w.push([d.study?.[i]?.tag || '', d.lv2?.easy?.[i]?.[0] || ko(i + 1)]);
    d.wrap.easy = w;
  }
  if (has('exam') && d.lv5) {
    const spans = {};
    const fits = (m) => {
      const at = findIn(S[m.s - 1], m.target);
      const list = (spans[m.s] ||= []);
      if (list.length >= 3 || list.some(([a, b]) => at[0] < b && a < at[1])) return false;
      list.push(at);
      return true;
    };
    const good = (m) => ok(m) && m.why && String(m.wrong || '').trim() && String(m.wrong).trim().toLowerCase() !== String(m.target).trim().toLowerCase();
    if (grammarInPassage(d.lv5.grammar)) {
      const [, hi] = grammarRange(n);
      const points = {};
      const limit = 2; // 남는 개수와 상관없이 늘 통과하는 수
      d.lv5.grammar = d.lv5.grammar.filter((m) => {
        const p = String(m?.point || '').replace(/\s/g, '').toLowerCase();
        if (!p || !good(m) || (points[p] || 0) >= limit || !fits(m)) return false;
        points[p] = (points[p] || 0) + 1;
        return true;
      }).slice(0, hi);
    }
    if (grammarInPassage(d.lv5.vocab)) d.lv5.vocab = d.lv5.vocab.filter((m) => good(m) && fits(m)).slice(0, 6);
  }
  d._lenient = true;
  return d;
}

// 내용이 모양에 맞는지 먼저 봄 — 틀린 곳을 모두 모아 알려 줌 (빈 배열이면 통과)
//   parts: 고른 구성만 검사 (안 주면 BASE_PARTS)
export function checkWorkbook(d, parts = BASE_PARTS) {
  const errs = [];
  const has = (p) => parts.includes(p);
  const lenient = !!d?._lenient; // 마지막 손보기를 거친 답: 개수 최소는 덜 엄하게
  const n = d?.sentences?.length || 0;
  const inRange = (k, where) => { if (!(Number.isInteger(k) && k >= 1 && k <= n)) errs.push(`${where}: 문장 번호 ${k}가 1~${n} 밖`); };
  const five = (q, where) => {
    if (!q) return errs.push(`${where}: 없음`);
    if (q.options?.length !== 5) errs.push(`${where}: 선지는 5개`);
    if (!(q.answer >= 1 && q.answer <= 5)) errs.push(`${where}: 정답 번호는 1~5`);
  };
  if (!d?.title) errs.push('title: 지문 이름 없음');
  if (!n) errs.push('sentences: 영어 문장 없음');
  (d?.heads || []).forEach((h, i) => { inRange(h?.s, `heads ${i + 1}`); if (!h?.en) errs.push(`heads ${i + 1}: 영어 소제목(en) 없음`); });
  if (has('study')) {
    if (d?.study?.length !== n) errs.push(`study: 문장 ${n}개마다 하나씩 (지금 ${d?.study?.length ?? 0}개)`);
    (d?.study || []).forEach((s, i) => {
      for (const k of ['ko', 'tag', 'logic', 'grammar']) if (!s[k]) errs.push(`study ${i + 1}번: ${k} 없음`);
      for (const w of s.words || []) {
        if (!w.en || !w.ko) errs.push(`study ${i + 1}번: 단어와 뜻을 모두`);
        for (const [en, ko] of [...(w.syn || []), ...(w.ant || [])]) if (!en || !ko) errs.push(`study ${i + 1}번 ${w.en}: 동·반의어마다 뜻을 꼭 (${en || '?'})`);
      }
    });
  }
  if (has('flow')) {
    const seen = (d?.flow || []).flatMap((f) => f.s || []);
    seen.forEach((k) => inRange(k, 'flow'));
    if (seen.length !== n || new Set(seen).size !== n) errs.push('flow: 모든 문장이 한 번씩 들어가야 함');
    for (const k of ['topic', 'gist', 'contrast']) if (!d?.core?.[k]) errs.push(`core.${k} 없음`);
  }
  if (has('basic')) {
    (d?.lv1?.ox || []).forEach(([, a, k], i) => { if (!['O', 'X'].includes(a)) errs.push(`1-B ${i + 1}: 답은 O 또는 X`); inRange(k, `1-B ${i + 1}`); });
    if (newBasic(d)) {
      const S = d.sentences || [];
      const spans = {};
      const place = (s, target, where) => {
        if (!(Number.isInteger(s) && s >= 1 && s <= n)) return errs.push(`${where}: 문장 번호 ${s}가 1~${n} 밖`);
        const at = findIn(S[s - 1], target);
        if (!at) return errs.push(`${where}: "${target}"가 ${s}번 문장에 그대로 없음`);
        const list = (spans[s] ||= []);
        if (list.some(([a, b]) => at[0] < b && a < at[1])) errs.push(`${where}: ${s}번 문장에서 다른 표시와 겹침`);
        list.push(at);
      };
      const refs = d.lv2.refs || [];
      if ((refs.length < (lenient ? 0 : 2)) || refs.length > REF_MARK.length) errs.push(`2-A: 지칭은 2~${REF_MARK.length}개`);
      refs.forEach((r, i) => { place(r.s, r.target, `2-A ${i + 1}`); if (!r.answer) errs.push(`2-A ${i + 1}: answer 없음`); });
      const count = { blank: 0, grammar: 0, write: 0 };
      (d.fmarks || []).forEach((m, i) => {
        if (!(m.kind in count)) return errs.push(`흐름 지도 표시 ${i + 1}: kind는 blank · grammar · write`);
        count[m.kind]++;
        place(m.s, m.target, `흐름 지도 ${FMARK_NAME[m.kind]} 표시`);
        if (m.kind === 'blank') {
          if (!BLANK_TYPES.includes(m.type)) errs.push(`흐름 지도 빈칸 "${m.target}": type은 ${BLANK_TYPES.join(' · ')} 중 하나`);
          if (!m.why) errs.push(`흐름 지도 빈칸 "${m.target}": why(이유) 없음`);
          const k = Number((String(m.why || '').match(/(\d+)\s*번/) || [])[1]);
          if (m.type === '근거' && (!k || k === m.s || k > n)) errs.push(`흐름 지도 빈칸 "${m.target}": 근거는 why에 다른 문장 번호('N번 …')가 있어야 함`);
        }
      });
      for (const [k, [lo, hi]] of Object.entries(FMARK_RANGE)) if ((!lenient && count[k] < lo) || count[k] > hi) errs.push(`흐름 지도: ${FMARK_NAME[k]} 표시는 ${lo}~${hi}개 (지금 ${count[k]}개)`);
      const easyNo = (d.lv2.easy || []).map(([, k]) => k).sort((a, b) => a - b);
      if (easyNo.length !== n || easyNo.some((k, i) => k !== i + 1)) errs.push(`2-B: 쉬운 말(lv2.easy)이 문장 ${n}개마다 하나씩`);
      if (!lenient && !(d.fmarks || []).some((m) => m.kind === 'blank' && m.type === '요지')) errs.push('흐름 지도: 요지 빈칸(□)이 하나는 있어야 함');
      const keys = d.lv3?.keys;
      if (!keys?.lines?.length || keys.lines.length < 4 || keys.lines.length > 6) errs.push('3-A: 핵심어 문장은 4~6개');
      (keys?.lines || []).forEach(([t, a], i) => { if (!/_{3,}/.test(t || '') || !a) errs.push(`3-A ${i + 1}: 빈칸(____)과 답이 있어야 함`); });
      if (!keys?.extra?.length || keys.extra.length > 3) errs.push('3-A: 보기에 섞을 헷갈리는 낱말 1~3개');
      if (((d.lv3?.frame?.text || '').match(/\(\s*\)/g) || []).length < 2) errs.push('3-B: 틀 문장에 ( ) 칸이 2개 이상');
    } else {
      (d?.lv2?.easy || []).forEach(([, k], i) => inRange(k, `2-B ${i + 1}`));
      if ((d?.lv3?.roles || []).length !== n) errs.push(`3-B: 문장 ${n}개마다 역할 하나씩`);
      if ((d?.lv3?.order || []).length !== (d?.lv3?.cards || []).length) errs.push('3-A: 순서와 카드 개수가 다름');
    }
  }
  if (has('exam')) {
    five(d?.lv4?.title, '4-A');
    five(d?.lv4?.blank, '4-B');
    five(d?.lv5?.summary, '5-A');
    const ins = d?.lv4?.insert;
    if (!canInsert(n)) { /* 짧은 지문: 4-C 없음 */ }
    else if (!ins) errs.push('4-C: 없음');
    else {
      inRange(ins.given, '4-C given');
      if (ins.given === 1) errs.push('4-C: 첫 문장은 주어진 문장으로 쓰지 않음 (앞에 끼울 자리가 없음)');
      // 주어진 문장은 바꿔 써서(para) 앞 쪽 원문에서 그대로 찾아 맞히지 못하게 — 자리 단서(연결어·지시어·대명사)는 남김
      const org = d.sentences[ins.given - 1] || '';
      if (ins.para != null && (!String(ins.para).trim() || ins.para.trim() === org.trim())) errs.push('4-C: para는 원문과 다르게 바꿔 쓴 문장');
    }
    (d?.lv5?.para || []).forEach(([, k], i) => inRange(k, `5-D ${i + 1}`));
    if (grammarInPassage(d?.lv5?.grammar) || grammarInPassage(d?.lv5?.vocab)) checkPassageMarks(d, errs);
  }
  if (has('wrap')) {
    if ((d?.wrap?.easy || []).length !== n) errs.push(`쉬운 말로 다시 읽기: 문장 ${n}개마다 하나씩`);
    for (const k of ['topicEn', 'topicKo', 'titleEn', 'titleKo', 'oneLine']) if (!d?.wrap?.[k]) errs.push(`wrap.${k} 없음`);
  }
  return errs;
}

// 5-B 어법 · 5-C 어휘: 지문 전체 한 번에 어법 [ 맞는 것 / 틀린 것 ]¹ · 어휘 〈 맞는 것 / 헷갈리는 것 〉ⓐ 촘촘하게
//   (선생님: '…'로 잘린 문장이 별로, 자리는 적게, 2단 안에) — 2026-10-15
//   grammar = [{ s, target, wrong, point, why }] · vocab = [{ s, target, wrong, why }] (target은 그 문장에 그대로 있는 말)
//   예전 모양 [[문장, 답, 이유]]도 그대로 읽음
export const grammarInPassage = (g) => Array.isArray(g) && g.length > 0 && !Array.isArray(g[0]);
// 개수 범위 · 같은 포인트 허용 수 (촘촘하면 같은 포인트가 더 나올 수밖에 없어 17개부터 3번까지)
export const grammarRange = (n) => [Math.min(25, Math.max(5, Math.round(n * 0.8))), Math.min(40, Math.max(12, Math.round(n * 1.6)))];
const pointLimit = (count) => (count >= 17 ? 3 : 2);
const VOCAB_NO = 'ⓐⓑⓒⓓⓔⓕⓖⓗ';
function checkPassageMarks(d, errs) {
  const S = d.sentences || [];
  const n = S.length;
  const gIn = grammarInPassage(d.lv5?.grammar);
  const g = gIn ? d.lv5.grammar : [];
  const v = grammarInPassage(d.lv5?.vocab) ? d.lv5.vocab : [];
  const [lo, hi] = grammarRange(n);
  if (gIn && ((!d._lenient && g.length < lo) || g.length > hi)) errs.push(`5-B: 어법 고르기는 ${lo}~${hi}개 (지금 ${g.length}개)`);
  if (v.length && ((!d._lenient && v.length < 2) || v.length > 6)) errs.push(`5-C: 어휘 고르기는 2~6개 (지금 ${v.length}개)`);
  const spans = {};
  const points = {};
  [...g.map((m, i) => ['5-B', m, i]), ...v.map((m, i) => ['5-C', m, i])].forEach(([q, m, i]) => {
    const w = `${q} ${i + 1}(${m.target ?? '?'})`;
    if (!(Number.isInteger(m.s) && m.s >= 1 && m.s <= n)) return errs.push(`${w}: 문장 번호 ${m.s}가 1~${n} 밖`);
    const at = findIn(S[m.s - 1], m.target);
    if (!at) return errs.push(`${w}: "${m.target}"가 ${m.s}번 문장에 그대로 없음`);
    const list = (spans[m.s] ||= []);
    if (list.some(([a, b]) => at[0] < b && a < at[1])) errs.push(`${w}: ${m.s}번 문장에서 다른 괄호와 겹침`);
    list.push(at);
    if (!String(m.wrong || '').trim() || String(m.wrong).trim().toLowerCase() === String(m.target).trim().toLowerCase()) errs.push(`${w}: wrong(틀린 것)이 없거나 정답과 같음`);
    if (!m.why) errs.push(`${w}: why(이유) 없음`);
    if (q === '5-C') return;
    const p = String(m.point || '').replace(/\s/g, '').toLowerCase();
    if (!p) errs.push(`${w}: point(어법 포인트) 없음`);
    else if ((points[p] = (points[p] || 0) + 1) === pointLimit(g.length) + 1) errs.push(`5-B: 어법 포인트 "${m.point}"가 ${pointLimit(g.length) + 1}번 이상 — ${pointLimit(g.length)}번까지`);
  });
  const covered = new Set(g.map((m) => m.s)).size;
  if (gIn && !d._lenient && n >= 5 && covered < Math.ceil(n * 0.7)) errs.push(`5-B: 지문 전체에 고르게 — 괄호가 있는 문장이 ${covered}개뿐 (${Math.ceil(n * 0.7)}개 이상)`);
  if (Object.values(spans).some((l) => l.length > 3)) errs.push('5-B: 한 문장에 괄호는 3개까지');
}

// 지문 전체에 괄호 — 번호는 지문 차례대로(어법 1·2·3, 어휘 ⓐⓑⓒ), 앞뒤 순서는 같은 지문이면 늘 같게. 정답 목록도 돌려줌
export function grammarPassage(d) {
  const rnd = seeded(`${d.title}|grammar|${d.sentences.join(' ')}`);
  const marks = [
    ...(grammarInPassage(d.lv5.grammar) ? d.lv5.grammar.map((m) => ({ ...m, v: false })) : []),
    ...(grammarInPassage(d.lv5.vocab) ? d.lv5.vocab.map((m) => ({ ...m, v: true })) : []),
  ];
  const grammar = [];
  const vocab = [];
  const html = d.sentences.map((sent, i) => {
    const items = marks.filter((m) => m.s === i + 1).map((m) => ({ m, at: findIn(sent, m.target) })).sort((x, y) => x.at[0] - y.at[0]);
    let out = '';
    let pos = 0;
    for (const { m, at } of items) {
      const t = sent.slice(at[0], at[1]);
      const [a, b] = rnd() < 0.5 ? [t, m.wrong] : [m.wrong, t];
      out += esc(sent.slice(pos, at[0]));
      if (m.v) { const no = VOCAB_NO[vocab.length]; vocab.push({ ...m, no }); out += `<span class="gv">〈&nbsp;${esc(a)} / ${esc(b)}&nbsp;〉<sup>${no}</sup></span>`; }
      else { const no = grammar.length + 1; grammar.push({ ...m, no }); out += `<span class="gp">[&nbsp;${esc(a)} / ${esc(b)}&nbsp;]<sup>${no}</sup></span>`; }
      pos = at[1];
    }
    return out + esc(sent.slice(pos));
  }).join(' ');
  return { html, grammar, vocab, answers: grammar };
}

// 4-C 문장 넣기: 주어진 문장을 빼고, 남은 문장 사이에 ①~⑤ — 정답 자리가 주어진 문장 원래 자리와 같은지도 봄
export function insertPassage(sentences, given) {
  const rest = sentences.filter((_, i) => i !== given - 1);
  // 자리 후보 = 문장과 문장 사이 (원래 자리가 맨 끝이면 끝자리도). 5개를 넘으면 원래 자리를 품는 5개를 고름
  const at = given - 1; // 원래 자리 = rest의 at번째 문장 앞 (rest.length면 맨 끝)
  const gaps = rest.map((_, i) => i).slice(1);
  if (at === rest.length) gaps.push(at);
  // 원래 자리를 품는 ①~⑤ 창 중 하나를 지문 글자로 고름 → 정답 번호가 늘 ③으로 몰리지 않음 (같은 지문이면 늘 같은 자리)
  const k = gaps.indexOf(at);
  const lo = Math.max(0, k - 4);
  const hi = Math.max(lo, Math.min(k, gaps.length - 5));
  const start = lo + (seeded(sentences.join(' '))() * (hi - lo + 1) | 0);
  const pick = gaps.slice(start, start + 5);
  const slot = (i) => { const k = pick.indexOf(i); return k >= 0 ? ` ( ${CIRCLE[k]} ) ` : (i && i < rest.length ? ' ' : ''); };
  const html = rest.map((s, i) => slot(i) + esc(s)).join('') + slot(rest.length).trimEnd();
  return { html, answer: pick.indexOf(at) + 1 };
}

const n2 = (i) => `<span class="n">${i + 1}</span>`;
const LV = (n, name, note = '') => `<div class="w-lv"><b>Lv${n}</b><span>${name}</span>${note ? `<i>${note}</i>` : ''}</div>`;
const Q = (no, title, guide = '') => `<div class="w-q"><b>${no}</b><b>${title}</b><span>${guide}</span></div>`;
const LIST = (rows, { mark = '', fill = '', nw = false, cls = '' } = {}) => `<ol class="w-list ${nw ? 'nw' : ''} ${cls}">${rows.map((r, i) => `<li>${n2(i)}<span class="x">${r}</span>${fill ? `<span class="w-fill" style="flex:0 0 ${fill}"></span>` : ''}${mark ? `<span class="m">${mark}</span>` : ''}</li>`).join('')}</ol>`;
const FILL = '<span class="w-fill"></span>';
const EN = (t) => `<div class="w-en">${esc(t)}</div>`;
const OPTS = (arr, inline = false) => `<div class="w-opt ${inline ? 'in' : ''}">${arr.map((o, i) => `<span>${CIRCLE[i]} ${esc(o)}</span>`).join('')}</div>`;

// 단어 칸: 영어 · 뜻 두 줄로 세로 맞춤, S(동의어 초록) · A(반의어 빨강) 글자는 첫 줄에만
// 두 번째 동의어부터는 x(덤): 그 문장 칸이 덤 없을 때보다 높아지지 않을 때만 보임 (CONT_SCRIPT가 재서 정함 — 쪽수는 그대로)
const wordRows = (k, list) => list.map(([en, ko], j) => { const x = k === 'syn' && j ? ' x' : ''; return `<span class="lb ${k}${x}">${j ? '' : (k === 'syn' ? 'S' : 'A')}</span><span class="e ${k}${x}">${esc(en)}</span><span class="k${x}">${esc(ko)}</span>`; }).join('');
const wordBlock = (w) => `<div class="wg"><span class="lb"></span><b class="e">${esc(w.en)}</b><span class="k hk">${esc(w.ko)}</span>${wordRows('syn', w.syn || [])}${wordRows('ant', w.ant || [])}</div>`;
const range = (s) => (s.length > 1 ? `${s[0]}~${s[s.length - 1]}` : `${s[0]}`);

// 교과서 소제목 (선생님 2026-11-05: EXAM4YOU 해석지처럼 'A Complex Nervous System' 같은 제목을 그 부분 첫 문장 위에)
//   d.heads = [{ s: 시작 문장 번호, no: '2'(교과서 부분 번호, 없어도 됨), en: 영어 소제목, ko: 한글 소제목 }] — 노션 지문 줄 이름 · 영어 본문 첫 줄에서 그대로 (지어내지 않음, 모의고사는 없음)
const headOf = (d, k) => (d.heads || []).find((h) => h.s === k);
const headRow = (d, k) => { const h = headOf(d, k); return h ? `<tr class="hd"><td class="en">${h.no ? `<span class="hno">${esc(h.no)}</span>` : ''}<b>${esc(h.en)}</b></td><td class="ko" colspan="2"><b>${esc(h.ko || '')}</b></td></tr>` : ''; };
const headLine = (d, k) => { const h = headOf(d, k); return h ? `<div class="fhd">${h.no ? `<span class="hno">${esc(h.no)}</span>` : ''}<b>${esc(h.en)}</b>${h.ko ? `<i>${esc(h.ko)}</i>` : ''}</div>` : ''; };

function studyPage(d) {
  const T = esc(d.title);
  return `
<div class="stage first"><span>STAGE 1</span>문장 뜯어보기<em class="pname">${T}</em></div>
<table class="study"><thead><tr><th>영어 원문</th><th>한글 해석 · 논리 · 문법</th><th>단어 · 동의어 · 반의어</th></tr></thead><tbody>
${d.sentences.map((s, i) => { const t = d.study[i]; return `${headRow(d, i + 1)}<tr data-n="${i + 1}"><td class="en"><span class="n">${i + 1}</span>${esc(s)}</td><td class="ko"><div class="tr">${esc(t.ko)}</div><div class="lgin"><div><span class="tag">${esc(t.tag)}</span>${esc(t.logic)}</div><div><span class="tag g">어법</span>${esc(t.grammar)}</div></div></td><td class="wd">${(t.words || []).map(wordBlock).join('')}</td></tr>`; }).join('\n')}
</tbody></table>`;
}

function flowPage(d) {
  const T = esc(d.title);
  const spans = flowSpans(d);
  const marked1 = (k) => {
    const sent = d.sentences[k - 1];
    const list = (spans[k] || []).sort((a, b) => a.at[0] - b.at[0]);
    let out = '';
    let pos = 0;
    for (const m of list) {
      out += esc(sent.slice(pos, m.at[0]));
      const t = esc(sent.slice(m.at[0], m.at[1]));
      out += m.kind === 'ref' ? `<span class="fm-ref">${m.no}</span>${t}` : `<span class="fm-${m.kind}">${t}</span>`;
      pos = m.at[1];
    }
    return out + esc(sent.slice(pos));
  };
  const legend = Object.keys(spans).length
    ? `<em class="fm-legend"><u class="fm-blank">빈칸</u> <u class="fm-grammar">어법</u> <u class="fm-write">서술형</u> 나올 곳${newBasic(d) ? ' · ㉠ 지칭(2-A)' : ''}</em>`
    : '';
  // 흐름 지도는 통째로: 남은 자리에 다 들어가면 바로 이어 붙이고, 안 들어가면 남은 자리는 비우고 다음 쪽에서 시작
  return `
<div class="flowblock"><div class="stage first"><span>STAGE 2</span>흐름 지도${legend}<em class="pname">${T}</em></div>
<div class="fmap">${d.flow.map((f, i) => `${headLine(d, f.s[0])}<div class="fl" style="border-left-color:${FLOW_COLORS[i % FLOW_COLORS.length]}"><b>${esc(f.label)}</b><i>${range(f.s)}번</i></div><div class="ft">${f.s.map(marked1).join(' ')}</div>`).join('')}</div>
<div class="core"><div><b>주제</b><span>${esc(d.core.topic)}</span></div><div><b>요지</b><span>${esc(d.core.gist)}</span></div><div><b>핵심 대조</b><span>${marked(d.core.contrast)}</span></div></div></div>
`;
}

// 새 Lv2 · Lv3 (흐름 지도 표시와 짝) — 섞는 자리는 같은 지문이면 늘 같게
function newBasicPlan(d) {
  const rnd = seeded(`${d.title}|basic|${d.sentences.join(' ')}`);
  const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (a.length > 1 && a.every((x, i) => x === arr[i])) a.push(a.shift()); return a; };
  const inOrder = [...d.lv2.easy].sort((a, b) => a[1] - b[1]);
  const cards = shuffle(inOrder.map(([t], i) => ({ t, i })));
  const words = shuffle([...d.lv3.keys.lines.map(([, a]) => a), ...d.lv3.keys.extra]);
  return { cards, words };
}
const CHIP = (x) => `<span class="chip">${esc(x)}</span>`;
function newLv23(d) {
  const { lv2, lv3 } = d;
  const P = newBasicPlan(d);
  const slot = '<span class="slot"></span>';
  return `
${LV(2, '정확히 이해하기')}
${Q('2-A', '지칭', '흐름 지도의 ㉠㉡…이 가리키는 것을 우리말로')}
${LIST(lv2.refs.map((r, i) => `${REF_MARK[i]} ${esc(r.target)}`), { fill: '58%', nw: true })}
${Q('2-B', '순서 배열', '모든 문장을 쉬운 말로 섞어 놓았어요. 몇 번째인지 숫자로')}
<div class="w-box ord">${P.cards.map((c) => `<div><span>${esc(c.t)}</span><b>(　　)</b></div>`).join('')}</div>

${LV(3, '흐름 잡기')}
${Q('3-A', '핵심어', '보기에서 골라 쓰기 (2개는 남음)')}
<div class="w-box chips">${P.words.map(CHIP).join('')}</div>
${LIST(lv3.keys.lines.map(([t]) => esc(t)), { cls: 'en' })}
${Q('3-B', '내 말로 한 줄', '빈칸만 채우면 요지 완성')}
<div class="w-frame">${esc(lv3.frame.text).replace(/\(\s*\)/g, slot)}</div>
`;
}

function problemPages(d, has) {
  const { lv1, lv2, lv3, lv4, lv5, wrap } = d;
  const ins = has('exam') && canInsert(d.sentences.length) && insertPassage(d.sentences, lv4.insert.given);
  const gIn = has('exam') && grammarInPassage(lv5.grammar);
  const vIn = has('exam') && grammarInPassage(lv5.vocab);
  const basic = () => `
${LV(1, '읽고 기억하기')}
${Q('1-A', '단어', '뜻을 쓰세요.')}
<div class="w-words">${lv1.words.map(([w], i) => `<span class="w">${n2(i)}${esc(w)}</span>${FILL}`).join('')}</div>
${Q('1-B', '내용 O / X', '맞으면 O, 틀리면 X와 근거 문장 번호')}
${LIST(lv1.ox.map(([t]) => esc(t)), { mark: 'O · X　(　)', nw: true })}

${newBasic(d) ? newLv23(d) : `${LV(2, '정확히 이해하기')}
${Q('2-A', '지칭', '가리키는 것을 우리말로')}
${LIST(lv2.refs.map(([w]) => esc(w)), { fill: '62%' })}
${Q('2-B', '쉬운 말 ↔ 원문', '원문 몇 번 문장인지')}
${LIST(lv2.easy.map(([t]) => esc(t)), { mark: '(　　)', nw: true })}

${LV(3, '흐름 잡기')}
${Q('3-A', '흐름 3계단', '카드 순서 → 핵심어 → 내 말로 한 줄')}
<div class="w-box">${lv3.cards.map(([k, t]) => `<div>(${esc(k)}) ${esc(t)}</div>`).join('')}</div>
<div class="w-sub">① 순서　${lv3.cards.map(() => '(　　)').join(' → ')}</div>
<div class="w-sub keep">② 핵심어 빈칸 <span class="g">첫 글자 힌트</span></div>
${LIST(lv3.steps.map(([h, t]) => `<b>${esc(h)}</b>　${esc(t)}`), { nw: true })}
<div class="w-sub keep">③ 내 말로 한 줄씩</div>
<div class="w-write">${lv3.steps.map(([h]) => `<span>${esc(h.split(' ')[0])}</span>${FILL}`).join('')}</div>
${Q('3-B', '문장별 역할', '같은 보기를 여러 번 써도 됨')}
<div class="w-box c">${esc(lv3.roleChoices)}</div>
<div class="w-sub">${d.sentences.map((_, i) => `${i + 1}번 (　)`).join('　 ')}</div>
${Q('3-C', '연결어 빈칸', '빈칸에 쓰고, 오른쪽에 하는 일')}
${LIST(lv3.conn.map(([t]) => esc(t)), { fill: '40px', nw: true })}`}
`;
  const exam = () => `
${LV(4, '수능형으로 풀기', '지문을 가리고 풀기')}
${Q('4-A', '제목', '가장 적절한 것은?')}
${OPTS(lv4.title.options)}
<div class="w-sub">오답 선지 하나를 골라 틀린 이유와 근거 번호</div><div class="w-write one">${FILL}</div>
${Q('4-B', '빈칸 추론', '가장 적절한 것은?')}
${EN(lv4.blank.sentence)}
${OPTS(lv4.blank.options, true)}
${ins ? `${Q('4-C', '문장 넣기', '주어진 문장이 들어갈 곳은?')}
${EN(lv4.insert.para || d.sentences[lv4.insert.given - 1])}
<div class="w-box en">${ins.html}</div>` : ''}

${LV(5, '변형까지 대비하기', '지문을 가리고 풀기')}
${Q('5-A', '요약문', '(A), (B)에 들어갈 말은?')}
${EN(lv5.summary.sentence)}
${OPTS(lv5.summary.options, true)}
${gIn || vIn ? `${Q(gIn && vIn ? '5-B · 5-C' : gIn ? '5-B' : '5-C', gIn && vIn ? '어법 · 어휘' : gIn ? '어법' : '어휘', `${gIn ? '[ ] 어법상 맞는 것' : ''}${gIn && vIn ? ' · ' : ''}${vIn ? '〈 〉 문맥에 맞는 낱말' : ''}에 ○`)}\n<div class="w-gp">${grammarPassage(d).html}</div>` : ''}
`;
  const examFull = () => `
<div class="w-full">
${gIn ? '' : `${Q('5-B', '어법', '( ) 안에서 맞는 것을 고르고, 오른쪽에 이유')}\n${LIST(lv5.grammar.map(([t]) => esc(t)), { fill: '32%', nw: true, cls: 'en' })}`}
${vIn ? '' : `${Q('5-C', '어휘', '문맥에 맞는 낱말에 ○')}\n${LIST(lv5.vocab.map(([t]) => esc(t)), { nw: true, cls: 'en' })}`}
${Q('5-D', '바뀐 문장 찾기', '원문 번호를 쓰고, 바뀐 말에 밑줄 긋고 위에 원래 말')}
${LIST(lv5.para.map(([t]) => esc(t)), { mark: '(　　)번', nw: true, cls: 'en tall' })}
</div>`;
  const wrapUp = () => `
<div class="w-chk">
<div class="w-q"><b>쉬운 말로 다시 읽기</b><span>문제를 다 푼 뒤, 1번부터 차례로 소리 내어 읽어 보세요.</span></div>
<ol class="easy">${wrap.easy.map(([role, t], i) => `<li><span class="c">${i + 1}</span><span class="t">${esc(t)}</span><span class="x">${esc(role)}</span></li>`).join('')}</ol>
<div class="tt">
<div><b>주제</b><span class="en">${esc(wrap.topicEn)}</span><span class="ko">${esc(wrap.topicKo)}</span></div>
<div><b>제목</b><span class="en">${esc(wrap.titleEn)}</span><span class="ko">${esc(wrap.titleKo)}</span></div>
<div><b>한 줄로</b><span class="ko k1">${marked(wrap.oneLine)}</span></div>
</div></div>`;
  const cols = (has('basic') ? basic() : '') + (has('exam') ? exam() : '');
  return `
<div class="wb">${cols ? `<div class="cols">${cols}</div>` : ''}${has('exam') ? examFull() : ''}${has('wrap') ? wrapUp() : ''}
</div>`;
}

function answerPage(d, has) {
  const { lv1, lv2, lv3, lv4, lv5 } = d;
  const A = (k, v) => `<div class="k">${k}</div><div class="v">${v}</div>`;
  const AL = (arr) => arr.map((v, i) => `<span>${i + 1}) ${v}</span>`).join('');
  const one = (q, opt = false) => `<span><b>${CIRCLE[q.answer - 1]}${opt ? ` ${esc(q.options[q.answer - 1])}` : ''}</b> ${esc(q.why || '')}</span>`;
  const ins = has('exam') && canInsert(d.sentences.length) && insertPassage(d.sentences, lv4.insert.given);
  const P = has('basic') && newBasic(d) && newBasicPlan(d);
  const basicNew = () => `
${A('1-A', AL(lv1.words.map(([, k]) => esc(k))))}
${A('1-B', AL(lv1.ox.map(([, a, n]) => `${a} (${n}번)`)))}
${A('2-A', lv2.refs.map((r, i) => `<span>${REF_MARK[i]} ${esc(r.target)} → <b>${esc(r.answer)}</b></span>`).join(''))}
${A('흐름', (d.fmarks || []).filter((m) => m.kind === 'blank').map((m) => `<span>□ <b>${esc(m.target)}</b> [${esc(m.type)}] ${esc(m.why || '')}</span>`).join(''))}
${A('2-B', `<span>위에서부터 <b>${P.cards.map((c) => c.i + 1).join(' · ')}</b></span>`)}
${A('3-A', AL(lv3.keys.lines.map(([, a]) => `<b>${esc(a)}</b>`)))}
${A('3-B', `<span>예: ${esc(lv3.frame.example || '')}</span>`)}`;
  const basic = () => (P ? basicNew() : `
${A('1-A', AL(lv1.words.map(([, k]) => esc(k))))}
${A('1-B', AL(lv1.ox.map(([, a, n]) => `${a} (${n}번)`)))}
${A('2-A', AL(lv2.refs.map(([, a]) => esc(a))))}
${A('2-B', AL(lv2.easy.map(([, n]) => `${n}번`)))}
${A('3-A', `<span>① ${lv3.order.map((k) => `(${esc(k)})`).join(' → ')}</span><span>② ${lv3.steps.map(([, , a]) => esc(a)).join(' / ')}</span>${lv3.ownWords ? `<span>③ 예: ${esc(lv3.ownWords)}</span>` : ''}`)}
${A('3-B', AL(lv3.roles.map(esc)))}
${A('3-C', AL(lv3.conn.map(([, a, w]) => `<b>${esc(a)}</b> ${esc(w)}`)))}`);
  const exam = () => `
${A('4-A', one(lv4.title))}
${A('4-B', one(lv4.blank, true))}
${ins ? A('4-C', `<span><b>${CIRCLE[ins.answer - 1]}</b> ${esc(lv4.insert.why || '')}</span>`) : ''}
${A('5-A', one(lv5.summary, true))}
${A('5-B', grammarInPassage(lv5.grammar)
    ? AL(grammarPassage(d).grammar.map((m) => `<b>${esc(m.target)}</b> ${esc(m.point)} — ${esc(m.why)}`))
    : AL(lv5.grammar.map(([, a, w]) => `<b>${esc(a)}</b> ${esc(w)}`)))}
${A('5-C', grammarInPassage(lv5.vocab)
    ? grammarPassage(d).vocab.map((m) => `<span>${m.no} <b>${esc(m.target)}</b> ${esc(m.why)}</span>`).join('')
    : AL(lv5.vocab.map(([, a, w]) => `<b>${esc(a)}</b> ${esc(w)}`)))}
${A('5-D', AL(lv5.para.map(([, n, w]) => `<b>${n}번</b> ${esc(w)}`)))}`;
  const rows = (has('basic') ? basic() : '') + (has('exam') ? exam() : '');
  if (!rows) return '';
  return `
<section class="answers-start"><div class="wb">
<div class="w-lv"><span>정답</span><i>${esc(d.title)}</i></div>
<div class="w-ans">${rows}
</div></div></section>`;
}

// 글꼴: 기본은 Google Fonts (Noto Sans KR · Source Serif 4). 인터넷이 막힌 곳은 fontCss로 @font-face를 직접 넣음
export const FONT_LINK = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Source+Serif+4:wght@400;600&display=swap">';

// 워크북 하나 → 앞쪽(문제) html · 정답 쪽 html  (parts: 넣을 구성, 안 주면 원래 4쪽)
function workbookBody(d, parts = BASE_PARTS) {
  const has = (p) => parts.includes(p);
  const errs = checkWorkbook(d, parts);
  if (errs.length) throw new Error(`워크북 내용 확인${d?.title ? ` (${d.title})` : ''}:\n- ${errs.join('\n- ')}`);
  // 문장 뜯어보기 → 흐름 지도 → 문제는 이어서, 정답은 새 쪽에서
  const front = [
    has('study') && studyPage(d),
    has('flow') && flowPage(d),
    (has('basic') || has('exam') || has('wrap')) && problemPages(d, has),
  ].filter(Boolean);
  // 문장 뜯어보기가 한 쪽을 넘으면 넘친 문장 바로 뒤에 흐름 지도가 이어짐 (빈 쪽 없이) — 넘치는 곳에는 'N번부터 다음 쪽 ▶' 표시 (CONT_SCRIPT)
  const frontHtml = front.join('');
  return { front: frontHtml, answers: answerPage(d, has) };
}

const doc = (title, fontCss, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)} 워크북</title>${fontCss ? '' : FONT_LINK}<style>
${fontCss}
${WORKBOOK_CSS}
</style></head><body>
${body}<script>${CONT_SCRIPT}</script></body></html>`;

// 문장 뜯어보기가 첫 쪽을 넘으면, 넘어가는 문장 바로 앞에 'N번부터 다음 쪽 ▶' 줄을 넣음
//   인쇄 쪽(A4 − 위 6mm · 아래 9mm, 너비 192mm)과 같은 너비로 재서 정함. 다 되면 <html data-ready="1"> (PDF 스크립트 · 앱 인쇄가 기다림)
const CONT_SCRIPT = `(async () => {
  try { await document.fonts.ready; } catch (e) {}
  const root = document.documentElement;
  const keep = root.style.width;
  root.style.width = '192mm';
  const PAGE = 282 * 96 / 25.4, MARK = 22, y = (el) => el.getBoundingClientRect().top + window.scrollY;
  const first = document.querySelector('section');
  // 덤 동의어: 모두 숨긴 높이를 재고, 하나씩 켜 보아 줄 높이가 커지면 다시 숨김
  for (const tr of document.querySelectorAll('table.study tbody tr')) {
    const groups = [];
    for (const wg of tr.querySelectorAll('.wg')) { const xs = [...wg.querySelectorAll('.x')]; for (let j = 0; j < xs.length; j += 3) groups.push(xs.slice(j, j + 3)); }
    if (!groups.length) continue;
    groups.flat().forEach((e) => e.classList.add('off'));
    const h0 = tr.getBoundingClientRect().height;
    for (const g of groups) {
      g.forEach((e) => e.classList.remove('off'));
      if (tr.getBoundingClientRect().height > h0 + 0.5) g.forEach((e) => e.classList.add('off'));
    }
  }
  for (const t of document.querySelectorAll('table.study')) {
    const sec = t.closest('section');
    const top = !sec || sec === first ? 0 : y(sec);
    const rows = [...t.tBodies[0].rows];
    const bottom = (r) => r.getBoundingClientRect().bottom + window.scrollY - top;
    // 정말 넘치는 첫 문장(i) 앞에 표시. 표시 줄이 들어갈 자리가 없으면 한 문장 앞으로
    let i = rows.findIndex((r) => bottom(r) > PAGE);
    if (i > 1 && bottom(rows[i - 1]) > PAGE - MARK) i -= 1;
    if (i > 0 && rows[i - 1].classList.contains('hd')) i -= 1; // 소제목은 첫 문장과 같은 쪽에
    if (i > 0) {
      const tr = document.createElement('tr');
      tr.className = 'cont';
      const at = rows.slice(i).find((r) => r.dataset.n);
      tr.innerHTML = '<td colspan="3">' + (at ? at.dataset.n : i + 1) + '번부터 다음 쪽 ▶</td>';
      rows[i].before(tr);
    }
  }
  root.style.width = keep;
  root.dataset.ready = '1';
})();`;

export function workbookHtml(d, { fontCss = '', parts } = {}) {
  const { front, answers } = workbookBody(d, parts);
  return doc(d.title, fontCss, `${front ? `<section>${front}</section>` : ''}${answers}`);
}

// 여러 지문 워크북을 한 문서로 (인쇄 한 번 · PDF 하나) — 지문마다 새 쪽, 정답은 맨 뒤에 지문 차례대로 모음
//   frontPages: 지문마다 문제 쪽 수(api/pdf.js가 하나씩 찍어 셈). 주면 지문 · 정답이 늘 홀수 쪽(앞면)에서 시작하게 빈 쪽을 넣음
//   (선생님 2026-10-27: "지문은 항상 앞 면에 오는 것을 좋아해서" — 양면 인쇄)
export function workbooksHtml(list, { fontCss = '', parts, title = '', frontPages } = {}) {
  const bodies = list.map((d) => workbookBody(d, parts));
  const blank = '<section class="answers-start blank-page"></section>';
  let page = 1;
  const odd = () => (frontPages && page % 2 === 0 ? (page++, blank) : '');
  const fronts = bodies.map((b, i) => {
    if (!b.front) return '';
    const pad = i ? odd() : '';
    page += frontPages?.[i] || 0;
    return `${pad}<section class="${i ? 'answers-start' : ''}">${b.front}</section>`;
  }).join('\n');
  const answers = list.some((d) => d._noAnswers) ? '' : bodies.map((b) => b.answers).join('\n'); // 학생용(정답 없이)
  return doc(title || list[0]?.title || '워크북', fontCss, `${fronts}${answers ? odd() : ''}${answers}`);
}

// 문제 쪽만 (정답 없이) — 쪽 수 세기용
export function frontOnlyHtml(d, { fontCss = '', parts } = {}) {
  const { front } = workbookBody(d, parts);
  return doc(d.title, fontCss, front ? `<section>${front}</section>` : '');
}

export const WORKBOOK_CSS = `
@page { size: a4; margin: 6mm 9mm 9mm; @bottom-center { content: "씨플러스엠 어학원"; font-family: "Noto Sans KR", sans-serif; font-size: 7pt; font-weight: 500; color: #333333; vertical-align: middle; } }
body{font-family:"Noto Sans KR", sans-serif;font-size:8.1pt;color:#111111;line-height:1.32}
table{width:100%;border-collapse:collapse;margin:2px 0px}
.cols{column-count:2;column-gap:7mm;column-rule:1px solid #dddddd}
td{border-bottom:1px solid #dddddd;vertical-align:top;padding:1.5px 4px}
section{break-after:auto}
.answers-start{break-before:page}
.blank-page{height:1px}
.pb{break-after:page}
.stage{padding-bottom:2px;display:flex;align-items:center;gap:8px;font-weight:700;font-size:10.5pt;border-bottom:1.3px solid #333333;padding:4px 0px 6px;margin:4px 0px 0px}
.stage span{display:inline-block;margin-right:6px;border:1.3px solid #222222;font-size:7pt;letter-spacing:2px;padding:1px 7px;margin:0px;font-family:"Liberation Mono", "Courier New", monospace}
table.study tr{break-inside:avoid}
table.study tr.cont{break-after:page}
table.study tr.cont td{border:none;text-align:right;font-size:7.6pt;font-weight:700;color:#222222;padding:4px 4px 0px}
table.study{width:100%;border-collapse:collapse;table-layout:fixed}
table.study th{text-align:left;font-size:6.5pt;color:#5c5c5c;font-weight:500;padding:12px 6px 5px;border-bottom:1.3px solid #222222}
table.study td{vertical-align:top;border-bottom:1px dotted #d6d6d6;padding:8px 5px 6px}
.tr{border-bottom:1px dotted #cfcfcf;padding-bottom:5px;margin-bottom:5px}
.tag{display:inline-block;font-weight:700;border-radius:2px;font-size:6pt !important;padding:1px 4px !important;margin-right:6px !important;color:#a5770a !important;background:#fcefc7 !important}
.tag.g{color:#2a5d8f !important;background:#dcebf6 !important}
.stage.first{margin-top:0px;padding-top:0px}
.stage .pname{margin-left:auto;font-style:normal;font-weight:700;font-size:8.5pt;color:#222222}
.nw{white-space:nowrap}
.wb{font-size:7.6pt;line-height:1.5;color:#1a1a1a}
.wb .cols{column-count:2;column-gap:9mm;column-rule:medium;margin-top:12px}
.wb b{font-weight:700}
.w-lv{display:flex;align-items:baseline;gap:8px;border-bottom:0.8px solid #111111;padding-bottom:3px;margin:15px 0px 5px;break-after:avoid}
.wb .cols > .w-lv:first-child{margin-top:0px}
.w-lv b{font-size:6.4pt;letter-spacing:1px;border:0.8px solid #111111;padding:0px 4px;line-height:1.45}
.w-lv span{font-size:9pt;font-weight:700}
.w-lv i{margin-left:auto;font-style:normal;color:#666666;font-size:6.6pt}
.w-q{display:flex;align-items:baseline;gap:6px;margin:9px 0px 3px;break-after:avoid}
.w-q b{font-size:7.9pt}
.w-q span{color:#5c5c5c;font-size:6.8pt;margin-left:3px}
.w-list{list-style:none;margin:0px;padding:0px}
.w-list li{display:flex;align-items:baseline;gap:6px;padding:1.6px 0px;break-inside:avoid}
.wb .n{color:#777777;font-size:6.3pt;flex:0 0 7px;text-align:right}
.w-list .x{flex:1 1 auto;min-width:0px}
.w-list.nw .x{white-space:nowrap;overflow:hidden;text-overflow:clip}
.w-list .m{flex:0 0 auto;color:#7a7a7a;font-size:6.6pt;margin-left:6px;white-space:nowrap}
.w-list.en .x{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:8pt}
.w-list.tall li{padding:7px 0px 1px}
.w-fill{flex:1 1 auto;border-bottom:0.6px solid #c6c6c6;min-width:24px;align-self:stretch}
.w-words{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:5px 6px;align-items:end}
.w-words .w{display:flex;gap:6px;align-items:baseline}
.w-words .w-fill{height:12px;margin-right:6px}
.w-box{border:0.6px solid #9a9a9a;padding:4px 9px;margin:3px 0px 5px;break-inside:avoid}
.w-box.c{text-align:center;white-space:nowrap}
.w-box.en{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:7.9pt;line-height:1.55;text-align:justify}
.w-sub{margin:5px 0px 2px}
.w-sub .g{color:#5c5c5c;font-size:6.8pt;margin-left:4px}
.keep{break-after:avoid}
.w-write{display:grid;grid-template-columns:auto 1fr;gap:6px 8px;align-items:end;margin:2px 0px 4px}
.w-write span:not(.w-fill){font-weight:700;font-size:7.2pt}
.w-write .w-fill{height:13px}
.w-write.one{grid-template-columns:1fr}
.w-write.one .w-fill{height:16px}
.w-en{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:8.2pt;line-height:1.5;border-left:1.2px solid #111111;padding:1px 0px 1px 8px;margin:3px 0px 4px;break-after:avoid;break-inside:avoid}
.w-opt{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:8pt;line-height:1.55;margin:0px 0px 2px 2px;break-before:avoid;break-inside:avoid}
.w-opt span{display:block}
.w-opt.in span{display:inline-block;margin-right:9px;white-space:nowrap}
.w-full{border-top:0.8px solid #111111;margin-top:12px;padding-top:1px}
.w-full .w-list li{padding:2.6px 0px}
.w-full .w-list.tall li{padding:8px 0px 1px}
.w-full .w-list.nw .x{white-space:nowrap}
.w-gp{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:7.9pt;line-height:1.85;text-align:justify;margin:2px 0px 4px}
.w-gp .gp{font-weight:600}
.w-gp .gv{font-weight:600;color:#2a5d8f}
.w-gp sup{font-family:"Noto Sans KR", sans-serif;font-size:5.4pt;font-weight:400;color:#4d4d4d;margin-left:1px}
.w-chk{border-top:0.8px solid #111111;margin-top:14px;padding-top:1px;break-inside:avoid}
.w-chk ol{list-style:none;padding:0px;margin:3px 0px 0px;column-count:2;column-gap:9mm}
.w-chk li{font-size:7pt;padding:2px 0px;break-inside:avoid;display:flex;gap:6px}
.w-ans{display:grid;grid-template-columns:30px 1fr;row-gap:0px}
.w-ans .k{font-weight:700;font-size:7.6pt;padding:5px 0px;border-bottom:0.5px solid #e4e4e4}
.w-ans .v{padding:5px 0px;border-bottom:0.5px solid #e4e4e4;line-height:1.6}
.w-ans .v span{display:inline-block;margin-right:14px}
.w-ans .v b{font-weight:700}
.fm-blank{border:0.9px solid #222222;padding:0px 2px;border-radius:1px}
.fm-grammar{text-decoration:underline wavy #000000;text-decoration-thickness:1.8px;text-underline-offset:2px;text-decoration-skip-ink:none}
.fm-write{text-decoration:underline solid #222222;text-decoration-thickness:0.9px;text-underline-offset:2.5px}
.fm-ref{font-family:"Noto Sans KR", sans-serif;font-size:7pt;margin-right:1px;vertical-align:1px}
.stage .fm-legend{margin-left:14px;font-style:normal;font-size:7pt;font-weight:400;color:#3a3a3a;letter-spacing:0px}
.fm-legend u{text-decoration-line:none;margin-right:4px}
.fm-legend u.fm-grammar,.fm-legend u.fm-write{text-decoration-line:underline}
.w-box.ord div{display:flex;justify-content:space-between;gap:8px}
.w-box.ord b{font-weight:400;color:#3a3a3a;white-space:nowrap}
.w-box.chips{text-align:center;line-height:1.55;padding:3px 6px;font-size:7.3pt}
.w-box.chips .chip{display:inline-block;white-space:nowrap;margin:0px 6px}
.w-box.chips b{margin-right:4px;font-size:6.8pt}
.w-frame{border:0.6px solid #9a9a9a;padding:6px 9px;margin:3px 0px 5px;line-height:2.1;break-inside:avoid}
.w-frame .slot{display:inline-block;min-width:78px;border-bottom:0.8px solid #444444;margin:0px 3px;height:12px;vertical-align:-2px}
.flowblock{break-inside:avoid}
table.study tr.hd td{border-bottom:none;padding:12px 6px 0px !important;line-height:1.4 !important}
table.study tr.hd td.en b{font-family:"Noto Sans KR", sans-serif;font-size:10pt;font-weight:700;color:#111111}
table.study tr.hd td.ko b{font-size:8pt;font-weight:700;color:#222222}
.hno{display:inline-block;min-width:16px;padding:1px 4px;margin-right:7px;border-radius:3px;background:#dcebd9;color:#3d7a45;font-family:"Noto Sans KR", sans-serif;font-size:7.5pt;font-weight:700;text-align:center;vertical-align:1px}
.fmap .fhd{grid-column:1 / -1;padding:6px 0px 2px;border-bottom:0.5px solid #e6e6e6}
.fmap .fhd b{font-size:8pt;font-weight:700;color:#111111}
.fmap .fhd i{font-style:normal;font-size:7pt;color:#555555;margin-left:8px}
.fmap{display:grid;grid-template-columns:66px 1fr;column-gap:10px;margin:7px 0px}
.fmap .fl b{font-size:7pt;font-weight:700;word-break:keep-all;overflow-wrap:anywhere;line-height:1.25}
.fmap .fl i{font-style:normal;font-size:6pt;color:#666666}
.fmap .ft{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:7.8pt;line-height:1.7;padding:2.5px 0px;border-bottom:0.5px solid #e6e6e6;text-align:justify}
.fmap .ft:nth-last-child(1){border-bottom:none}
.fmap .fl{border-left:2.5px solid;padding:2px 0px 2px 6px;display:flex;flex-direction:column;justify-content:center;line-height:1.25;border-bottom:0.5px solid #e6e6e6}
.fmap .fl:nth-last-child(2){border-bottom:none}
.core{border:1px solid #333333;border-radius:3px;padding:4px 12px;margin-bottom:12px;break-inside:avoid}
.core div{display:grid;grid-template-columns:52px 1fr;align-items:baseline;padding:2px 0px;border-bottom:0.5px solid #e6e6e6}
.core div:last-child{border-bottom:none}
.core b{font-size:7pt;letter-spacing:1px;color:#3a3a3a}
.core span{font-size:8.2pt;font-weight:500}
.core u{text-decoration-thickness:1px;text-underline-offset:3px}
table.study th:nth-child(1){width:53% !important}
table.study th:nth-child(2){width:28% !important}
table.study th:nth-child(3){width:19% !important}
table.study td.en{font-family:"Source Serif 4", "Noto Sans KR", serif;width:auto;padding:5px 12px 4px 6px;color:#111111;line-height:3 !important;font-size:10pt !important}
table.study td.ko{width:auto;color:#3a3a3a;padding-left:5px;padding-right:8px;font-size:6.6pt !important;line-height:1.7 !important}
table.study td.ko .tr{border-bottom:none !important;margin:0px !important;padding:0px !important}
.lgin{margin-top:6px;padding-top:5px;border-top:1px dotted #d6d6d6;font-size:6.5pt;line-height:1.6;color:#333333}
.lgin div{margin-bottom:4px}
.wg{display:grid;grid-template-columns:8px 70px 1fr;gap:0px 3px;line-height:1.38;margin-top:5px;align-items:baseline}
.wg:first-child{margin-top:0px}
.wg .e{font-size:7pt;color:#111111;overflow-wrap:anywhere}
.wg b.e{font-family:"Source Serif 4", "Noto Sans KR", serif;font-weight:600;font-size:7.4pt;color:#111111}
.wg .k{font-size:6.6pt;color:#333333;word-break:keep-all;overflow-wrap:anywhere}
.wg .hk{align-self:baseline}
.wg .lb{font-size:6.2pt;font-weight:700}
.wg .off{display:none}
.wg .lb.syn,.wg .e.syn{color:#1d6b3a}
.wg .lb.ant,.wg .e.ant{color:#b02a1e}
.wg .lb.syn:not(:empty),.wg .lb.ant:not(:empty){padding-top:0px}
table.study td.wd{border-left:1px dotted #e0e0e0;padding:8px 0px 6px 8px !important}
table.study td.en .n{display:inline-block;width:13px;height:13px;line-height:12px;border:1px solid #222222;border-radius:50%;text-align:center;font-family:"Noto Sans KR", sans-serif;font-size:7pt !important;font-weight:700 !important;color:#111111 !important;margin-right:6px !important;vertical-align:1px !important}
ol.easy{list-style:none;padding:0px;margin:4px 0px 0px;column-count:1 !important}
ol.easy li{display:grid;grid-template-columns:16px 1fr 34px;align-items:baseline;padding:3px 0px;border-bottom:0.5px solid #ececec;line-height:1.5;font-size:7.8pt !important}
ol.easy .c{display:inline-block;width:11px;height:11px;line-height:10px;border:0.8px solid #222222;border-radius:50%;text-align:center;font-size:6pt;font-weight:700}
ol.easy .x{text-align:right;color:#666666;font-size:6.4pt}
.tt{margin-top:6px;border:0.6px solid #9a9a9a;padding:3px 10px}
.tt div{display:grid;grid-template-columns:40px auto 1fr;column-gap:12px;align-items:baseline;padding:2.5px 0px;border-bottom:0.5px solid #ececec}
.tt div:last-child{border-bottom:none}
.tt b{font-size:6.6pt;letter-spacing:1px;color:#3a3a3a}
.tt .en{font-family:"Source Serif 4", "Noto Sans KR", serif;font-size:8.6pt;font-weight:600;color:#111111}
.tt .ko{font-size:7pt;color:#4d4d4d}
.tt .k1{grid-column:2 / 4;font-size:7.8pt;color:#222222}
.tt u{text-decoration-thickness:1px;text-underline-offset:3px}
`;
