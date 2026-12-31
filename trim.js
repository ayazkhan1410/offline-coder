// Keeps the newest messages that fit in `budget` tokens, starting on a user turn.
export async function trim(messages, budget, count) {
  const kept = [];
  for (const m of messages.toReversed()) {
    budget -= (await count(m.content)) + 8; // 8 covers the chat template's per-message markers
    if (budget < 0) break;
    kept.unshift(m);
  }
  while (kept[0]?.role === 'assistant') kept.shift();
  return kept;
}
