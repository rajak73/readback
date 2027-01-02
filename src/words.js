// Splits text into sentences and words, and reads numbers written as words in English.
const ABBREVIATION = /(?:^|[\s("“‘«'’—-])(?:Mr|Mrs|Ms|Dr|St|Mt|Prof|Rev|Hon|Capt|Col|Gen|Lt|Sgt|Maj|Sr|Jr|vs|etc|cf|No|Nos|Vol|pp|M|MM|Mme|Mlle|Mgr|Me|Hr|Fr|Frl|Sra|Srta|Sig|Dott|Dña|D|\p{Lu})\.$/u;
const TERMINATOR = /((?<![.!?…])[.!?…]+[\s\u00a0\u202f]?[»]|(?<![.!?…])[.!?…]+["”’')\]]*|(?:(?<![.!?…])[.!?…]+|(?<![.!?…。！？]))[。！？]+[」』”]*)(\s+)(?=(?:[—–-]\s?)?["“‘«¿¡'(\[„‚*_]*\s?[\p{Lu}\d])/gu;

export function sentences(paragraph) {
  const out = [];
  let from = 0;
  for (const m of paragraph.matchAll(TERMINATOR)) {
    const upto = m.index + m[1].length;
    // The longest abbreviation has five letters, so the end of the sentence is enough to look at.
    if (m[1] === '.' && ABBREVIATION.test(paragraph.slice(Math.max(from, upto - 12), upto))) continue;
    out.push(paragraph.slice(from, upto).trim());
    from = upto;
  }
  const rest = paragraph.slice(from).trim();
  if (rest) out.push(rest);
  return out;
}

/** Keeps what was worked out for a word, since a book uses the same words again and again. Longer texts are not kept. */
function remembered(work) {
  const known = new Map();
  return (w) => {
    if (w.length > 30) return work(w);
    let out = known.get(w);
    if (out === undefined) { if (known.size >= 2e5) known.clear(); known.set(w, out = work(w)); }
    return out;
  };
}

export const fold = remembered((w) => w.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss'));

const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** Words with their place in the text: [{ w, at, cap, first }]. `first` marks the first word of a sentence. */
export function words(text) {
  const out = [];
  let first = true; let last = 0;
  const add = (w, at) => {
    if (/[.!?…:“"«»—]/.test(text.slice(last, at))) first = true;
    out.push({ w, at, cap: /^\p{Lu}/u.test(w), first });
    first = false; last = at + w.length;
  };
  if (SPACELESS.test(text)) { for (const s of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) if (s.isWordLike) add(s.segment, s.index); return out; }
  for (const m of text.matchAll(/\d+(?:[.,\s\u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,:]\d+)*|\p{L}[\p{L}\p{M}]*(?:[-‐]\p{L}[\p{L}\p{M}]*)*(?:['’]\p{L}[\p{L}\p{M}]*)*/gu)) {
    const w = m[0];
    if (/^\d/.test(w)) { add(w, m.index); continue; }
    // French and Italian l', d', qu' and English 's, 'll: the apostrophe parts two words. English n't stays whole.
    const cut = w.match(/^(.*?)(['’])(.+)$/);
    if (!cut || /n['’]t$/i.test(w)) { add(w, m.index); continue; }
    if (/^(s|ll|d|ve|re|m)$/i.test(cut[3])) add(cut[1], m.index);
    else { add(cut[1] + cut[2], m.index); for (const x of words(cut[3])) { add(x.w, m.index + cut[1].length + 1 + x.at); } }
  }
  return out;
}

// The tables have no prototype, so that "constructor" is a word like any other in them.
const IRREGULAR = { __proto__: null, ...Object.fromEntries('saw seen seeing>see|went gone goes going>go|came coming>come|said saying says>say|told tells telling>tell|took taken taking>take|gave given giving>give|made making>make|got gotten getting>get|knew known knowing>know|thought>think|found>find|felt>feel|left leaving>leave|heard>hear|held>hold|kept>keep|stood>stand|sat sitting>sit|ran running>run|fell fallen>fall|brought>bring|bought>buy|caught>catch|sought>seek|taught>teach|fought>fight|spoke spoken>speak|broke broken>break|woke woken>wake|wrote written writing>write|rode ridden riding>ride|drove driven driving>drive|rose risen rising>rise|began begun beginning>begin|drank drunk>drink|sang sung>sing|swam swum>swim|threw thrown>throw|grew grown>grow|blew blown>blow|flew flown>fly|drew drawn>draw|shook shaken shaking>shake|wore worn>wear|tore torn>tear|bore borne>bear|swore sworn>swear|chose chosen choosing>choose|froze frozen>freeze|stole stolen>steal|lay lain lying laid>lie|slept>sleep|crept>creep|wept>weep|swept>sweep|met meeting>meet|led>lead|read>read|fed>feed|bled>bleed|fled>flee|sent>send|spent>spend|bent>bend|lent>lend|built>build|lost losing>lose|shot>shoot|won winning>win|hung>hang|struck striking>strike|stuck>stick|dug>dig|ate eaten eating>eat|forgot forgotten>forget|hid hidden hiding>hide|bit bitten>bite|paid>pay|sold>sell|meant>mean|dreamt>dream|burnt>burn|learnt>learn|men>man|women>woman|children>child|feet>foot|teeth>tooth|mice>mouse|lives>life|wives>wife|knives>knife|leaves>leaf|eyes>eye|dying died dead death dies>die|better best>good|worse worst>bad|towards>toward|grey>gray|upon>on|till>until'.split('|').flatMap((g) => { const [forms, base] = g.split('>'); return forms.split(' ').map((f) => [f, base]); })) };

/** A rough root, so that "walked", "walks" and "walking" count as the same word. */
export const root = remembered((word) => {
  let w = fold(word).replace(/['’]s$/, '');
  if (/^\d/.test(w)) return w.replace(/[^\d]/g, '');
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length > 4) w = w.replace(/(?:ingly|edly|ings?|ied|ies|ed|ly|es|s)$/, '');
  return w.replace(/(.)\1$/, '$1').slice(0, 6).replace(/[eiy]$/, '');
});

const UNIT = { __proto__: null, zero: 0, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { __proto__: null, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, fourscore: 80 };
const BIG = { __proto__: null, hundred: 100, thousand: 1000, million: 1e6, millions: 1e6, hundreds: 100, thousands: 1000 };

/** Numbers in a text, as plain numbers. Word numbers are read in English only; "one" is skipped, being mostly not a count. */
export function numbers(text, english = true) {
  const out = [];
  let total = 0; let part = 0; let open = false;
  const flush = () => { if (open && total + part > 1) out.push(total + part); total = 0; part = 0; open = false; };
  // "19th" and "XIXe" name a place in a row, and languages write them too differently to compare.
  const parts = text.toLowerCase().replace(/\d+(?:st|nd|rd|th|e|è|ème|eme|er|re)(?!\p{L})/gu, ' ').matchAll(/\d+(?:[.,\s\u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.:,]\d+)?|\p{L}+|[^\s\p{L}\d]/gu);
  let before = '';
  for (const [p] of parts) {
    const last = before; before = p;
    if (/^\d/.test(p)) {
      const n = Number(p.replace(/[.,\s\u00a0\u202f](?=\d{3}(?!\d))/g, '').replace(/[:,]/, '.'));
      flush(); part = n; open = true;
    } else if (!english) flush();
    else if (p in UNIT) { if (open && (part % 10 || part === 10 || !TENS[Object.keys(TENS).find((k) => TENS[k] === part % 100)] && part % 100)) flush(); part += UNIT[p]; open = true; }
    else if (p === 'one' && open && part >= 20 && part % 10 === 0) part += 1;
    else if (p in TENS) { if (open && part % 100) flush(); part += TENS[p]; open = true; }
    else if (p === 'dozen') { part = (part || 1) * 12; open = true; }
    else if (BIG[p] && (open || last === 'a' || last === 'one')) { if (p === 'hundred') part = (part || 1) * 100; else { total += (part || 1) * BIG[p]; part = 0; } open = true; }
    else if (p === '-' || ((p === 'and' || p === 'of') && open && (part % 100 === 0) && part + total > 0)) continue;
    else flush();
  }
  flush();
  return out;
}
