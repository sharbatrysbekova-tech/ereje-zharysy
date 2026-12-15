import * as kz57 from './questions.mjs';
import * as ru8 from './ru8.mjs';
import * as kz7 from './kz7.mjs';

const pub = (Q) => Q.map(({ l, q, qr, o, or }, i) => ({ i, l, q, qr, o, or }));

export const SETS = {
  kz57: { prefix: '', LEVELS: kz57.LEVELS, QUESTIONS: kz57.QUESTIONS },
  ru8: { prefix: 'ru8:', LEVELS: ru8.LEVELS, QUESTIONS: ru8.QUESTIONS },
  kz7: { prefix: 'kz7:', LEVELS: kz7.LEVELS, QUESTIONS: kz7.QUESTIONS },
};
for (const s of Object.values(SETS)) s.public = pub(s.QUESTIONS);

export const getSet = (name) => SETS[name] || SETS.kz57;
