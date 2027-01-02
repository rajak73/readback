// What a paid AI model is likely to cost. A rough figure, worked out on this computer before anything is sent.

/** Dollars for a million tokens read and written, from platform.claude.com/docs/en/about-claude/pricing on the day below. */
export const PRICED = '2 January 2027';
const PRICES = {
  'claude-opus-5-5': [4, 20], 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-fable-5-2': [8, 40],
};
/** The price of some tokens in dollars, or null if it is not known. Another service may ask another price for a model with the same name. */
export function dollars({ model, host }, [read, written]) {
  const each = host === 'api.anthropic.com' && PRICES[model];
  return each ? (read * each[0] + written * each[1]) / 1e6 : null;
}

// That documentation counts 2.5 million letters to a million tokens. Bytes are counted here, as letters outside English take more.
const BYTES = 2.5;
const size = (book) => Buffer.byteLength(book.chapters.flatMap((c) => [c.title, ...c.paras]).join('\n'));

/**
 * About how many tokens the model reads and writes for a check, or without `target` for a translation and its check.
 * Measured on five novels: instructions and line numbers add 20 to 40 percent, and a translation is 1.1 to 1.4 times as long as the original.
 * It is assumed that the model writes a sentence about one line in ten. What it thinks before it answers cannot be known, and is not counted.
 */
export function estimate(source, target) {
  const a = size(source); const b = target ? size(target) : a * 1.2;
  const read = (a + b) * 1.25 + (target ? 0 : a * 1.3); const written = (a + b) * 0.08 + (target ? 0 : b + a * 0.1);
  return [Math.round(read / BYTES), Math.round(written / BYTES)];
}
