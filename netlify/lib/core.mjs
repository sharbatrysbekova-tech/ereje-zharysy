import { getSet } from './sets.mjs';

const MAX_PLAYERS = 300;
const ROOM_RE = /^[A-Z0-9]{2,12}$/;

const json = (status, body) => ({ status, body });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rid = (n) => {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  const buf = crypto.getRandomValues(new Uint8Array(n));
  for (const b of buf) s += abc[b % abc.length];
  return s;
};

export function cleanRoom(r) {
  const v = String(r || 'SYNYP').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ROOM_RE.test(v) ? v : null;
}

function cleanName(n) {
  return String(n || '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

function board(room, TOTAL, byCorrect) {
  const list = Object.values(room?.players || {}).map((p) => ({
    id: p.pub,
    name: p.name,
    score: p.score,
    correct: p.correct,
    progress: p.progress,
    finished: p.progress >= TOTAL,
    t: p.lastAt || p.joined,
  }));
  list.sort((a, b) => (byCorrect ? b.correct - a.correct : 0) || b.score - a.score || b.correct - a.correct || a.t - b.t);
  list.forEach((p, i) => (p.rank = i + 1));
  return list;
}

// Бір бөлменің деректерін жарыссыз (etag арқылы) өзгерту
async function mutate(store, key, fn) {
  for (let i = 0; i < 16; i++) {
    const cur = await store.getWithMetadata(key, { type: 'json' });
    const data = cur?.data || { created: Date.now(), players: {} };
    const res = fn(data);
    if (!res.write) return res.out;
    const opts = cur?.etag ? { onlyIfMatch: cur.etag } : { onlyIfNew: true };
    const w = await store.setJSON(key, data, opts);
    if (w?.modified !== false) return res.out;
    await sleep(40 + Math.random() * 80 * Math.min(i + 1, 6));
  }
  return json(503, { error: 'Сервер бос емес, қайталап көріңіз.' });
}

export async function handle(store, method, path, query, body) {
  const S = getSet(body?.set ?? query.set);
  const { LEVELS, QUESTIONS } = S;
  const TOTAL = QUESTIONS.length;
  if (method === 'GET' && path === 'questions') {
    return json(200, { levels: LEVELS, questions: S.public });
  }

  const room0 = cleanRoom(body?.room ?? query.room);
  if (!room0) return json(400, { error: 'Бөлме коды қате.' });
  const room = S.prefix + room0;

  if (method === 'GET' && path === 'board') {
    const data = await store.get(room, { type: 'json' });
    return json(200, { room: room0, total: TOTAL, players: board(data, TOTAL, S.byCorrect) });
  }

  if (method === 'POST' && path === 'join') {
    const name = cleanName(body.name);
    if (name.length < 2) return json(400, { error: 'Атыңызды толық жазыңыз.' });
    // Бұрын кірген құрылғы — сол ойыншыны қайтару
    if (body.pid) {
      const data = await store.get(room, { type: 'json' });
      const p = data?.players?.[body.pid];
      if (p) return json(200, { pid: body.pid, pub: p.pub, name: p.name, progress: p.progress, score: p.score });
    }
    return mutate(store, room, (data) => {
      const players = Object.values(data.players);
      if (players.length >= MAX_PLAYERS) return { write: false, out: json(403, { error: 'Бөлме толы.' }) };
      let final = name;
      const taken = new Set(players.map((p) => p.name.toLowerCase()));
      for (let k = 2; taken.has(final.toLowerCase()); k++) final = `${name} (${k})`;
      const pid = rid(16);
      const pub = rid(6);
      const now = Date.now();
      data.players[pid] = { pub, name: final, score: 0, correct: 0, progress: 0, joined: now, lastAt: now };
      return { write: true, out: json(200, { pid, pub, name: final, progress: 0, score: 0 }) };
    });
  }

  if (method === 'POST' && path === 'answer') {
    const qi = Number(body.q);
    const q = QUESTIONS[qi];
    if (!q) return json(400, { error: 'Сұрақ табылмады.' });
    const lvl = LEVELS[q.l];
    const choice = Number.isInteger(body.choice) ? body.choice : -1;
    const left = Math.max(0, Math.min(lvl.time, Number(body.timeLeft) || 0));
    return mutate(store, room, (data) => {
      const p = data.players[body.pid];
      if (!p) return { write: false, out: json(404, { error: 'Ойыншы табылмады. Қайта кіріңіз.' }) };
      if (p.progress !== qi) {
        return { write: false, out: json(409, { error: 'already', progress: p.progress, score: p.score }) };
      }
      const correct = choice === q.a;
      const points = correct ? lvl.base + Math.round((lvl.base / 2) * (left / lvl.time)) : 0;
      p.progress += 1;
      p.score += points;
      if (correct) p.correct += 1;
      p.lastAt = Date.now();
      return {
        write: true,
        out: json(200, { correct, answer: q.a, rule: q.rule, ruleRu: q.ruleRu, points, score: p.score, progress: p.progress }),
      };
    });
  }

  return json(404, { error: 'Not found' });
}
