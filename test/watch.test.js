// The words watched because a sentence turns around without them: numbers, opposites, he and she, "not", and names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { examine, namesIn } from '../src/checks.js';
import { watch } from '../src/watch.js';

const HORSES = [['four', 'quatre'], ['eight', 'huit'], ['three', 'trois'], ['four', 'quatre'], ['eight', 'huit'], ['three', 'trois'], ['four', 'quatre'], ['eight', 'huit'], ['three', 'trois']];
const SIDES = [['left', 'gauche'], ['right', 'droite'], ['left', 'gauche'], ['right', 'droite'], ['left', 'gauche'], ['right', 'droite'], ['left', 'gauche'], ['right', 'droite']];
const TIMES = [['hour', 'heure'], ['minute', 'minute'], ['day', 'jour'], ['hour', 'heure'], ['minute', 'minute'], ['day', 'jour'], ['hour', 'heure'], ['minute', 'minute'], ['day', 'jour']];
const ANIMAL = [['goats', 'chèvres'], ['ducks', 'canards'], ['sheep', 'moutons'], ['pigs', 'cochons'], ['hens', 'poules']];
const PLACE = [['barn', 'grange'], ['mill', 'moulin'], ['chapel', 'chapelle'], ['forge', 'forge'], ['inn', 'auberge'], ['school', 'école'], ['well', 'puits']];
/** A small book: pairs of a line and its right translation. Its words come often enough to be learned. */
function pairs() {
  const at = (list, i) => list[i % list.length];
  return [
    ...HORSES.map(([a, b], i) => [`The farmer sold ${a} ${at(ANIMAL, i)[0]}.`, `Le fermier vendit ${b} ${at(ANIMAL, i)[1]}.`]),
    ...SIDES.map(([a, b], i) => [`The ${at(PLACE, i)[0]} stood on the ${a}.`, `On voyait ${at(PLACE, i)[1]} à ${b}.`]),
    ...TIMES.map(([a, b], i) => [`The ${at(PLACE, i + 2)[0]} was closed for one ${a}.`, `On ferma ${at(PLACE, i + 2)[1]} pendant une ${b}.`]),
    ...Array.from({ length: 8 }, (_, i) => [`Then Tom met Ruth near the ${at(PLACE, i)[0]}.`, `Alors Tom rencontra Ruth près de ${at(PLACE, i)[1]}.`]),
  ];
}
const rowsOf = (list) => list.map(([a, b, back], i) => ({ a: [a], b: [b], back: back === undefined ? undefined : [back], chapter: 0, para: i }));
const weigh = () => 1;
/** What is found in the last of the lines. Without a reading back unless the lines bring one. */
function last(list) { const rows = rowsOf(list); return watch(rows, { names: namesIn(rows.map((r) => r.a[0]), 'en'), weigh }).get(rows.at(-1)); }
const read = (list) => list.map(([a, b, back]) => [a, b, back ?? a]);

test('a number, an opposite and a time are seen in the translation itself, with words learned from the book', () => {
  assert.deepEqual(last([...pairs(), ['The farmer sold eight hens.', 'Le fermier vendit quatre poules.']]).number, { word: 'eight', rival: 'four', sure: true, as: 'quatre' });
  assert.deepEqual(last([...pairs(), ['The school stood on the left.', 'On voyait école à droite.']]).opposite, { word: 'left', rival: 'right', sure: true, as: 'droite' });
  assert.deepEqual(last([...pairs(), ['The mill was closed for one hour.', 'On ferma moulin pendant une minute.']]).exact, { word: 'hour', rival: 'minute', sure: true, as: 'minute' });
  for (const right of pairs()) assert.deepEqual(last([...pairs(), right]), {}, right[0]);
  for (const long of ['eight hundred', 'a hundred and eight']) assert.equal(last([...pairs(), [`The farmer sold ${long} hens.`, 'Le fermier vendit quatre poules.']]).number, undefined, `${long} is one number, which another language may build from other words`);
});

test('with a reading back, both have to say the other word before it is sure', () => {
  const wrong = ['The farmer sold eight hens.', 'Le fermier vendit quatre poules.'];
  assert.equal(last(read([...pairs(), [...wrong, 'The farmer sold four hens.']])).number.sure, true);
  assert.equal(last(read([...pairs(), ['The farmer sold eight hens.', 'Le fermier vendit huit poules.', 'The farmer sold four hens.']])).number, undefined, 'the translation has the right word, so the reading back is wrong');
  assert.equal(last(read([...pairs(), ['The mill was closed for one week.', 'On ferma moulin durant sept nuits.', 'The mill was closed for one month.']])).exact.sure, false);
});

test('colours, days and relatives are not to be exchanged either, and a family name is no colour', () => {
  const coat = [['red', 'rouge'], ['green', 'verte'], ['blue', 'bleue']].flatMap(([a, b]) => Array.from({ length: 4 }, (_, i) => [`He bought a ${a} coat by the ${PLACE[i][0]}.`, `Il acheta une veste ${b} devant ${PLACE[i][1]}.`]));
  const gray = Array.from({ length: 4 }, (_, i) => [`Then old Gray left the ${PLACE[i][0]}.`, `Alors le vieux Gray quitta ${PLACE[i][1]}.`]);
  const found = (line) => last([...pairs(), ...coat, ...gray, line]).exact;
  assert.deepEqual(found(['He bought a green coat by the well.', 'Il acheta une veste rouge devant puits.']), { word: 'green', rival: 'red', sure: true, as: 'rouge' });
  assert.equal(found(['Then old Gray bought a coat.', 'Alors le vieux acheta une veste rouge.']), undefined);
  assert.equal(last(read([...pairs(), ['She came on a Tuesday.', 'Elle vint un mardi.', 'She came on a Thursday.']])).exact.rival, 'thursday');
});

test('an exchange that comes often in a book is the way it is worded, and no sign', () => {
  const loose = Array.from({ length: 4 }, (_, i) => [`The ${PLACE[i][0]} stood on the left.`, `On voyait ${PLACE[i][1]} à droite.`]);
  assert.equal(last([...pairs(), ...loose]).opposite, undefined);
});

test('two names that change places are seen, and names side by side in the same order are not', () => {
  assert.deepEqual(last([...pairs(), ['Then Tom met Ruth near the well.', 'Alors Ruth rencontra Tom près de puits.']]).turned, ['Tom', 'Ruth']);
  assert.equal(last([...pairs(), ['Then Ruth met Tom near the well.', 'Alors Ruth rencontra Tom près de puits.']]).turned, undefined);
  assert.equal(last([...pairs(), ['Then Tom met Ruth, and Tom smiled.', 'Alors Ruth rencontra Tom, et Tom sourit.']]).turned, undefined, 'a name that comes twice tells no order');
  const miss = Array.from({ length: 5 }, (_, i) => [`In the ${PLACE[i][0]} I saw Bessie and Miss Abbot.`, `Je vis, ${PLACE[i][1]}, Bessie et miss Abbot${i ? '' : ', mais je partis'}.`]);
  assert.equal(last([...pairs(), ...miss]).turned, undefined, 'a word at the start of a sentence is no name, though it always stands where the name does');
});

test('he and she are compared in the reading back, and not without one', () => {
  const met = ['He', 'She', 'He', 'She', 'He', 'She', 'He', 'She'].map((who, i) => [`${who} slept in the ${PLACE[i % 7][0]}.`, `${who === 'He' ? 'Il' : 'Elle'} dormit dans ${PLACE[i % 7][1]}.`]); const wrong = ['He slept in the school.', 'Elle dormit dans école.', 'She slept in the school.'];
  assert.equal(last(read([...pairs(), ...met, wrong])).person.word, 'he');
  assert.equal(last([...pairs(), ...met, wrong.slice(0, 2)]).person, undefined);
});

test('a word that lost its "not" is seen in the reading back, and other ways to say no are not taken for it', () => {
  const free = (a, back) => last([...read(pairs()), [a, 'x', back]]).free;
  assert.equal(free("I haven't missed it.", 'I missed him.'), 'missed');
  assert.equal(free('Nobody believed the old sailor.', 'They believed the old sailor.'), 'believed');
  for (const [a, back] of [
    ["I haven't missed it.", 'I have not missed it.'], ['He could not remember the song.', 'It was impossible for him to remember the song.'], ["I didn't answer.", 'I left without an answer.'],
    ["Can't you see them?", 'You see them?'], ['No doubt he laughed.', 'Certainly he laughed.'], ['It stood not fifty yards away.', 'It stood fifty meters away.'], ['Not only dogs came.', 'Dogs came, and more.'],
  ]) assert.equal(free(a, back), undefined, a);
});

test('the signs are told in plain words, and only for a book in English', () => {
  const tell = (list, options) => { const rows = rowsOf(list); const names = new Map(); examine({ rows, links: names, backLinks: names, weigh, weighTarget: weigh }, options); return rows.at(-1).reasons.map((x) => x.say).join(' '); };
  const wrong = [...pairs(), ['The farmer sold eight hens.', 'Le fermier vendit quatre poules.']];
  assert.match(tell(wrong), /Your line says “eight”\. The translation has “quatre”, which stands for “four” elsewhere in the book\./);
  assert.match(tell([...pairs(), ['Then Tom met Ruth near the well.', 'Alors Ruth rencontra Tom près de puits.']]), /“Tom” and “Ruth” stand the other way round/);
  assert.match(tell([...read(pairs()), ["I haven't missed it.", 'x', 'I missed him.']]), /“not” with “missed”/);
  assert.doesNotMatch(tell(wrong, { from: 'de' }), /elsewhere in the book/);
});
