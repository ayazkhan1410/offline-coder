import assert from 'node:assert';
import { pick, incumbent } from './lookup.js';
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
console.log('ok');
