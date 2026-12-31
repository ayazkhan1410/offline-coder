const STOP = new Set('a an and are at can did do does for from how in is it me my of on or tell that the this to was were what when where which who why will with you'.split(' '));
const FRESH = /\b(current|currently|incumbent|latest|as of|since)\b/i;

// Decides what is sent to Wikipedia automatically, so it leaves out pasted code and how-to questions.
export function isTimely(text) {
  if (text.length > 200 || /[`{}=;<>\n]|\w\(/.test(text) || /^\s*(how|why|write|fix|create|make|explain|debug|convert)\b|\byou\b|\byour\b/i.test(text)) return false;
  return /\bwho(’s|'s|\s+(is|are|was|were|won|leads|runs|owns))\b|\b(latest|newest|president|prime minister|(?<!\d\s?)pm|ceo|chief minister|army chief)\b/i.test(text);
}

const sentences = text => [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map(s => s.segment.trim()).filter(Boolean);

// Keeps the sentences most related to the question: small models read slowly, so whole articles would take minutes.
export function pick(pages, question, limit = 900) {
  const words = (question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !STOP.has(w));
  const year = new Date().getFullYear();
  const all = pages.flatMap((page, rank) => sentences(page.extract ?? '').map((text, i) => {
    const lower = text.toLowerCase();
    const score = words.filter(w => lower.includes(w)).length + (FRESH.test(text) ? 2 : 0) + (text.includes(year) ? 1 : 0) + (i === 0 ? 2 : 0) - rank;
    return { title: page.title, text, score };
  }));
  const chosen = new Set();
  for (const s of all.toSorted((a, b) => b.score - a.score)) {
    if (s.text.length > limit) continue;
    limit -= s.text.length;
    chosen.add(s);
  }
  const kept = all.filter(s => chosen.has(s));
  const titles = [...new Set(kept.map(s => s.title))];
  return { titles, text: titles.map(t => `${t}: ${kept.filter(s => s.title === t).map(s => s.text).join(' ')}`).join('\n') };
}

// Who holds an office is often only in the article's info box, not in its text.
export function incumbent(title, wikitext = '') {
  const field = name => wikitext.match(new RegExp(`^\\s*\\|\\s*${name}\\s*=(.*)$`, 'mi'))?.[1]
    .replace(/<ref.*|<!--.*?-->|\{\{.*?\}\}|<[^>]+>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim();
  const name = field('incumbent'), since = field('incumbent_?since');
  return name ? `The current ${title} is ${name}${since ? `, since ${since}` : ''}. ` : '';
}

export async function lookup(question, signal) {
  const query = new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'search', gsrsearch: question.slice(0, 300), gsrlimit: 3, prop: 'extracts|revisions', rvprop: 'content', rvslots: 'main', rvsection: 0, exintro: 1, explaintext: 1, exlimit: 'max' });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${query}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) });
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
  const pages = (await res.json()).query?.pages ?? [];
  for (const p of pages) p.extract = incumbent(p.title, p.revisions?.[0].slots.main.content) + (p.extract ?? '');
  return pick(pages.sort((a, b) => a.index - b.index), question);
}
