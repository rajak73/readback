// Puts known mistakes, and known harmless changes, into a translation, to measure what the checks find. For testing only.

export function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const both = (list) => Object.fromEntries(list.split(' ').flatMap((p) => { const [a, b] = p.split('/'); return [[a, b], [b, a]]; }));
const turn = (list) => Object.fromEntries(list.split(' ').map((p) => p.split('/')));
const any = (list) => list.split(' ').map((w) => w.replace('_', ' ')).join('|');
const say = (pattern) => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'u');

const dropNicht = (s) => s.replace(/(?<=[\p{L},]) nicht(?! (?:nur|wahr|bloß|allein))(?!\p{L})/u, '');
const dropKein = (s) => s.replace(/(?<!\p{L})([Kk])ein(?=(?:e|en|em|er|es)?(?!\p{L}))/u, (m, k) => (k === 'K' ? 'Ein' : 'ein'));
// What a mistake looks like in each language. Without an entry here, only the mistakes that need no words of the language are made.
const LANGUAGE = {
  fr: {
    number: turn('deux/cinq trois/sept quatre/neuf cinq/deux six/onze sept/trois huit/quatre neuf/six dix/quinze onze/huit douze/dix quinze/vingt vingt/trente trente/quarante quarante/soixante cinquante/vingt soixante/trente cent/mille mille/cent'),
    flip: both('gauche/droite haut/bas jour/nuit noir/blanc noire/blanche chaud/froid chaude/froide matin/soir premier/dernier première/dernière grand/petit grande/petite grands/petits grandes/petites jeune/vieux avant/après plus/moins toujours/jamais mort/vie nord/sud est/ouest ouvrit/ferma ouverte/fermée ouvert/fermé entra/sortit heureux/malheureux heureuse/malheureuse bon/mauvais bonne/mauvaise frère/sœur père/mère homme/femme hommes/femmes garçon/fille près/loin début/fin fort/faible forte/faible riche/pauvre beau/laid belle/laide vite/lentement tout/rien ami/ennemi amis/ennemis'),
    not: (s) => (/(?<!\p{L})(?:ne |n['’])\p{L}+ (?:pas|jamais|plus)(?!\p{L})/u.test(s) ? s.replace(/(?<!\p{L})ne (\p{L}+) (?:pas|jamais|plus)(?!\p{L})/u, '$1').replace(/(?<!\p{L})n['’](\p{L}+) (?:pas|jamais|plus)(?!\p{L})/u, '$1') : null),
    person: (s) => s.replace(/(?<!\p{L})[Ii]l(?=\s\p{L})(?! y | faisait| pleuvait| faut| fallait| était (?:im)?possible| semblait)/u, (m) => (m === 'Il' ? 'Elle' : 'elle')),
    nouns: 'table porte maison cheval route fenêtre main tête lumière chapeau rivière arbre jardin voiture montagne livre lettre pierre robe chaise feu pain bras visage chambre ville champ mur bouche épaule',
    hedge: say(any('presque peut-être à_peine environ sans_doute')),
    time: turn('minute/heure minutes/heures heure/minute heures/minutes jours/semaines semaine/année semaines/mois années/semaines ans/mois'),
  },
  de: {
    number: turn('zwei/fünf drei/sieben vier/neun fünf/zwei sechs/elf sieben/drei acht/vier neun/sechs zehn/fünfzehn elf/acht zwölf/zehn fünfzehn/zwanzig zwanzig/dreißig dreißig/vierzig vierzig/sechzig fünfzig/zwanzig sechzig/dreißig hundert/tausend tausend/hundert'),
    flip: both('links/rechts oben/unten Tag/Nacht schwarz/weiß schwarze/weiße schwarzen/weißen warm/kalt warme/kalte Morgen/Abend erste/letzte ersten/letzten groß/klein große/kleine großen/kleinen großer/kleiner großes/kleines jung/alt junge/alte jungen/alten vor/nach mehr/weniger immer/nie Leben/Tod Norden/Süden Osten/Westen öffnete/schloß glücklich/unglücklich gut/schlecht gute/schlechte guten/schlechten Bruder/Schwester Vater/Mutter Mann/Frau Männer/Frauen Knabe/Mädchen Anfang/Ende stark/schwach reich/arm schön/häßlich schnell/langsam alles/nichts Freund/Feind Freunde/Feinde laut/leise'),
    not: (s) => (dropNicht(s) === s ? dropKein(s) : dropNicht(s)),
    person: (s) => s.replace(/(?<!\p{L})[Ee]r(?!\p{L})/u, (m) => (m === 'Er' ? 'Sie' : 'sie')),
    nouns: 'Tisch Tür Haus Pferd Weg Fenster Hand Kopf Licht Hut Fluß Baum Garten Wagen Berg Buch Brief Stein Kleid Stuhl Feuer Brot Arm Gesicht Zimmer Stadt Feld Wand Mund Schulter',
    hedge: say(any('fast beinahe vielleicht wahrscheinlich ungefähr')),
    time: turn('Minute/Stunde Minuten/Stunden Stunde/Minute Stunden/Minuten Tage/Wochen Tagen/Wochen Woche/Stunde Wochen/Jahre Jahre/Tage Jahren/Tagen Monate/Tage'),
  },
  es: {
    number: turn('dos/cinco tres/siete cuatro/nueve cinco/dos seis/once siete/tres ocho/cuatro nueve/seis diez/quince once/ocho doce/diez quince/veinte veinte/treinta treinta/cuarenta cuarenta/sesenta cincuenta/veinte sesenta/treinta cien/mil mil/cien'),
    flip: both('izquierda/derecha arriba/abajo día/noche negro/blanco negra/blanca caliente/frío primero/último primera/última grandes/pequeños joven/viejo antes/después más/menos siempre/nunca vida/muerte norte/sur abrió/cerró abierta/cerrada abierto/cerrado entró/salió feliz/infeliz bueno/malo buena/mala buen/mal hermano/hermana padre/madre hombre/mujer hombres/mujeres niño/niña cerca/lejos principio/fin fuerte/débil rico/pobre hermoso/feo todo/nada amigo/enemigo amigos/enemigos rápidamente/lentamente'),
    not: (s) => s.replace(/(?<!\p{L})([Nn])o (?=\p{L})(?!s[oó]lo|solamente|obstante)(\p{L})/u, (m, n, next) => (n === 'N' ? next.toUpperCase() : next)),
    person: (s) => s.replace(/(?<!\p{L})[Éé]l(?!\p{L})/u, (m) => (m === 'Él' ? 'Ella' : 'ella')),
    nouns: 'mesa puerta casa caballo camino ventana mano cabeza luz sombrero río árbol jardín coche montaña libro carta piedra vestido silla fuego pan brazo rostro cuarto ciudad campo pared boca hombro',
    hedge: say(any('casi quizás quizá tal_vez acaso')),
    time: turn('minuto/día minutos/horas hora/semana horas/minutos días/semanas semana/hora semanas/meses meses/años años/días'),
  },
  it: {
    number: turn('due/cinque tre/sette quattro/nove cinque/due sette/tre otto/quattro nove/sei dieci/quindici undici/otto dodici/dieci quindici/venti venti/trenta trenta/quaranta quaranta/sessanta cinquanta/venti sessanta/trenta cento/mille mille/cento'),
    flip: both('sinistra/destra giorno/notte nero/bianco nera/bianca caldo/freddo calda/fredda mattina/sera primo/ultimo prima/dopo grande/piccolo grandi/piccoli giovane/vecchio più/meno sempre/mai vita/morte aprì/chiuse aperta/chiusa aperto/chiuso entrò/uscì felice/infelice buono/cattivo buona/cattiva fratello/sorella padre/madre uomo/donna uomini/donne ragazzo/ragazza vicino/lontano principio/fine forte/debole ricco/povero bello/brutto bella/brutta tutto/niente amico/nemico amici/nemici alto/basso alta/bassa presto/tardi'),
    not: (s) => s.replace(/(?<!\p{L})([Nn])on (?=\p{L})(?!solo|soltanto|solamente)(\p{L})/u, (m, n, next) => (n === 'N' ? next.toUpperCase() : next)),
    person: (s) => s.replace(/(?<!\p{L})(?:[Ee]gli|lui)(?!\p{L})/u, (m) => ({ Egli: 'Ella', egli: 'ella', lui: 'lei' })[m]),
    nouns: 'tavola porta casa cavallo strada finestra mano testa luce cappello fiume albero giardino carrozza montagna libro lettera pietra vestito sedia fuoco pane braccio viso camera città campo muro bocca spalla',
    hedge: say(any('quasi forse circa probabilmente')),
    time: turn('minuto/giorno minuti/ore ore/minuti giorni/settimane settimana/ora settimane/mesi mesi/anni anni/giorni'),
  },
};
export const LANGUAGES = Object.keys(LANGUAGE);

const W = '\\p{L}';
const wordsOf = (s) => [...s.matchAll(new RegExp(`(?<![${W}'’-])[${W}]+(?![${W}-])`, 'gu'))];
const swapWord = (s, table, r) => {
  const hits = wordsOf(s).filter((m) => Object.hasOwn(table, m[0]));
  if (!hits.length) return null;
  const m = hits[Math.floor(r() * hits.length)];
  return s.slice(0, m.index) + table[m[0]] + s.slice(m.index + m[0].length);
};
const capital = (s) => s.replace(/^([^\p{L}]*)(\p{L})/u, (m, before, x) => before + x.toUpperCase());

/** The mistakes the weights in src/weights.js were fitted on. Their order decides which lines are hit, so it must not change. */
export const FITTED = {
  'sentence left out': 'drop', 'paragraph left out': 'dropPara', 'half a sentence left out': 'cut', 'sentence added': 'add', 'sentence said twice': 'twice', 'whole sentence wrong': 'wrong', 'left in English': 'stay',
  'number changed': 'number', 'name changed': 'name', '"not" lost': 'not', 'he turned into she': 'person', 'opposite word': 'flip', 'one noun swapped': 'noun',
};
/** Mistakes that were written later and were never used for fitting. */
export const UNSEEN = { 'two names exchanged': 'names', '"almost" or "perhaps" lost': 'hedge', 'wrong measure of time': 'time', 'two paragraphs in the wrong order': 'order' };
/** Changes a good translator makes. Nothing is wrong with them, so none should be listed. */
export const HARMLESS = { 'two sentences joined': 'join', 'one sentence made into two': 'part', 'two paragraphs joined': 'joinParas', 'one paragraph made into two': 'partPara' };

// With these something is missing, so the line of the original counts as the place of the mistake too.
const LEAVES_A_GAP = new Set(['drop', 'dropPara', 'cut', 'order']);
const LONG = 60; // letters a paragraph needs to be dropped or moved, so that the change can be noticed at all

/**
 * target: split() shape. kinds: FITTED, UNSEEN or HARMLESS, or several together. sourceOf(chapter, para, sentence): the original of a line, or null.
 * Returns { book, planted: [{ kind, was, now, gap, at: [place] }] }. A place is "chapter.para.sentence" in `target`.
 * book: [{ title, paras: [[{ text, place }]] }], the changed translation. What was left out is not in it.
 */
export function plant(target, { seed = 1, per = 12, kinds = FITTED, to = 'fr', names = [], sourceOf = () => null, outside = [] }) {
  const r = random(seed); const book = structuredClone(target); const planted = []; const joined = new Set(); const parted = new Map();
  const places = target.flatMap((c, i) => c.paras.flatMap((p, j) => p.map((s, k) => [i, j, k]))).filter(([i, j, k]) => target[i].paras[j][k].length > 25);
  for (let i = places.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [places[i], places[j]] = [places[j], places[i]]; }
  const taken = new Set(); // one mistake to a paragraph and none next door, so each is judged alone
  const free = (i, j) => ![-1, 0, 1].some((d) => taken.has(`${i}.${j + d}`));
  const other = (list, w) => { for (;;) { const x = list[Math.floor(r() * list.length)]; if (x !== w) return x; } };
  const language = LANGUAGE[to] ?? {}; const nouns = language.nouns?.split(' ') ?? [];
  const known = new Set(target.flatMap((c) => c.paras.flat(2)).flatMap((s) => wordsOf(s).map((m) => m[0])));
  const lower = (s) => { const first = s.match(/^\p{Lu}[\p{L}]*/u)?.[0]; return first && known.has(first.toLowerCase()) ? first[0].toLowerCase() + s.slice(1) : null; };
  const swapIn = (list) => (s) => (list.length > 1 ? swapWord(s, Object.fromEntries(list.map((n) => [n, other(list, n)])), r) : null);
  // Each gives the sentence as it will stand, or nothing when it cannot be done here.
  const make = {
    drop: (s, p) => (p.length > 1 ? '' : null),
    cut: (s) => { const at = [...s.matchAll(/[,;] /g)].map((m) => m.index).filter((x) => x > s.length * 0.3 && x < s.length * 0.7); return s.length > 90 && at.length ? `${s.slice(0, at[0])}.` : null; },
    add: (s) => (outside.length ? `${s} ${outside[Math.floor(r() * outside.length)]}` : null),
    twice: (s) => (s.length > 40 ? `${s} ${s}` : null),
    wrong: (s) => { const [i, j, k] = places[Math.floor(r() * places.length)]; const t = target[i].paras[j][k]; return t !== s && t.length > 40 ? t : null; },
    stay: (s, p, at) => sourceOf(...at) || null,
    number: (s) => swapWord(s, language.number ?? {}, r) ?? (/\d\d/.test(s) ? s.replace(/\d(?=\d)/, (d) => (Number(d) + 3) % 9 + 1) : null),
    name: swapIn(names),
    not: (s) => language.not?.(s),
    person: (s) => language.person?.(s),
    flip: (s) => swapWord(s, language.flip ?? {}, r),
    noun: swapIn(nouns),
    names: (s) => {
      const [x, ...rest] = wordsOf(s).filter((m) => names.includes(m[0]));
      // With nothing but a space between them they are the two names of one person.
      const y = rest.find((m) => m[0] !== x[0] && /\p{L}/u.test(s.slice(x.index + x[0].length, m.index)));
      return y ? s.slice(0, x.index) + y[0] + s.slice(x.index + x[0].length, y.index) + x[0] + s.slice(y.index + y[0].length) : null;
    },
    hedge: (s) => { const m = language.hedge?.exec(s); return m && !/^ ?(?:qu|dass|daß|que|che)/.test(s.slice(m.index + m[0].length)) ? capital((s.slice(0, m.index) + s.slice(m.index + m[0].length).replace(/^,? /, '')).replace(/ ([.,;!?])/g, '$1')) : null; },
    time: (s) => swapWord(s, language.time ?? {}, r),
    part: (s) => { const m = /(?<=.{25})(?:;| —) (?=\p{L}.{25})/u.exec(s); return m ? `${s.slice(0, m.index)}. ${capital(s.slice(m.index + m[0].length))}` : null; },
  };
  // These move more than one sentence. They change the book themselves and give the places that were touched, or nothing.
  const sameBook = (i, j) => target[i].paras[j + 1] && free(i, j + 1);
  const long = (p) => p.join(' ').length >= LONG;
  const all = (i, j) => target[i].paras[j].map((s, k) => [i, j, k]);
  const move = {
    dropPara: (i, j) => { if (j === 0 || !long(target[i].paras[j])) return null; book[i].paras[j] = target[i].paras[j].map(() => ''); return all(i, j); },
    order: (i, j) => {
      if (!sameBook(i, j)) return null;
      const [p, q] = [target[i].paras[j], target[i].paras[j + 1]]; if (!long(p) || !long(q)) return null;
      // Each text goes into the first place of the other paragraph, so that the places keep their numbers.
      book[i].paras[j] = p.map((s, k) => (k ? '' : q.join(' '))); book[i].paras[j + 1] = q.map((s, k) => (k ? '' : p.join(' ')));
      return [...all(i, j), ...all(i, j + 1)];
    },
    join: (i, j, k) => {
      const [s, next] = [target[i].paras[j][k], target[i].paras[j][k + 1]]; const low = next && lower(next);
      if (!low || !/\p{L}\.$/u.test(s)) return null;
      book[i].paras[j][k] = `${s.slice(0, -1)}; ${low}`; book[i].paras[j][k + 1] = ''; return [[i, j, k], [i, j, k + 1]];
    },
    joinParas: (i, j) => {
      const p = target[i].paras[j]; if (!sameBook(i, j) || /^[\s]*[—–\-«»"“„]/.test(target[i].paras[j + 1][0])) return null;
      joined.add(`${i}.${j + 1}`); return [[i, j, p.length - 1], [i, j + 1, 0]];
    },
    partPara: (i, j) => { const p = target[i].paras[j]; if (p.length < 4) return null; const k = Math.floor(p.length / 2); parted.set(`${i}.${j}`, k); return [[i, j, k - 1], [i, j, k]]; },
  };
  for (const [kind, how] of Object.entries(kinds)) {
    let left = per;
    for (const [i, j, k] of places) {
      if (!left) break;
      if (!free(i, j)) continue;
      const p = target[i].paras[j]; let at; let now;
      if (move[how]) { at = move[how](i, j, k); if (!at) continue; } else { now = make[how](p[k], p, [i, j, k]); if (now == null || now === p[k]) continue; book[i].paras[j][k] = now; at = [[i, j, k]]; }
      const read = (from) => at.map(([x, y, z]) => from[x].paras[y][z]).filter(Boolean).join(' ');
      planted.push({ kind, gap: LEAVES_A_GAP.has(how), at: at.map((x) => x.join('.')), was: read(target), now: read(book) });
      for (const [x, y] of at) taken.add(`${x}.${y}`);
      left--;
    }
  }
  return { book: book.map((c, i) => ({ title: c.title, paras: layOut(c.paras, i) })), planted };

  function layOut(paras, i) {
    const out = [];
    for (const [j, p] of paras.entries()) {
      const texts = p.map((text, k) => ({ text, place: `${i}.${j}.${k}` })); const at = parted.get(`${i}.${j}`) ?? 0;
      if (joined.has(`${i}.${j}`)) out.at(-1).push(...texts); else out.push(...(at ? [texts.slice(0, at), texts.slice(at)] : [texts]));
    }
    return out.map((p) => p.filter((x) => x.text)).filter((p) => p.length);
  }
}
