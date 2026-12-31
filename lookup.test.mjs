import assert from 'node:assert';
import { pick, incumbent, isTimely } from './lookup.js';
const pages = [
  { title: 'PM', extract: 'The prime minister leads the government. ' + 'The office has a long and storied past. '.repeat(40) + 'The current prime minister is Jane Doe.' },
  { title: 'Other', extract: 'Something else entirely.' },
  { title: 'Empty' },
];
const { titles, text } = pick(pages, 'who is the prime minister', 200);
assert(text.includes('Jane Doe'));
assert(text.length < 260);
assert.equal(titles[0], 'PM');
assert.deepEqual(pick([], 'x'), { titles: [], text: '' });
assert.equal(incumbent('Mayor of X', '| post = Mayor\n| incumbent = [[Jane Doe (mayor)|Jane Doe]]<ref name="a">b</ref>\n| incumbentsince = 4 March 2024\n'), 'The current Mayor of X is Jane Doe, since 4 March 2024. ');
assert.equal(incumbent('Python', 'no box'), '');
for (const q of ['who is PM of pakistan', 'Who won the 2026 world cup?', 'latest python version', 'president of usa', "who's the CEO of Google"]) assert(isTimely(q), q);
for (const q of ['how do I get the latest commit in git', 'reverse a list in python', 'who are you', 'print(latest)', 'president = "x"', 'meeting at 5 PM in cron', 'Write a class for a president', 'who is\nx']) assert(!isTimely(q), q);
console.log('ok');
