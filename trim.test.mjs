import assert from 'node:assert';
import { trim } from './trim.js';
const count = async s => s.length;
const u = n => ({ role: 'user', content: 'x'.repeat(n) });
const a = n => ({ role: 'assistant', content: 'x'.repeat(n) });
const all = [u(10), a(10), u(10)];
assert.deepEqual(await trim(all, 100, count), all);
assert.deepEqual(await trim(all, 40, count), [u(10)]); // never starts on an answer
assert.deepEqual(await trim([u(200)], 100, count), []); // newest message too long
console.log('ok');
