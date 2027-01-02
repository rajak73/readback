# Evaluation

How well Readback's list finds mistakes, how that was measured, and what is not known. Measured on 2 January 2027 with the free version: Firefox's translation models read the translation back, and no paid AI model was used.

## In short

- On five published translations in four languages, kept aside for this test, the list held **59% of the planted mistakes**. The list is about 8% of the places in a book.
- **Text that is missing, added, repeated, moved or left in English is mostly found. Small changes of meaning are found less often.** A changed number, two names exchanged or a wrong measure of time were found there in about two thirds of the cases, and an opposite word in about one third. A lost "not", he turned into she, a swapped noun or a lost "almost" were mostly missed.
- Machine translations are easier: 81% were found. Here the engine that reads back belongs to the same family as the one that translated, so expect less with the output of another AI.
- **Books that are not written in English do worse.** In two of them, kept aside like the others, the list held 25% and 41% of the planted mistakes. See [Originals that are not in English](#originals-that-are-not-in-english).
- Most places on the list have no planted mistake. Free translations are often listed although nothing is wrong with them: 8 of 16 in the [hand-written cases](#hand-written-cases).
- **How many real mistakes it finds, and how much time it saves a reader, has not been measured.**

## The two questions

**How many mistakes that we planted are found?** `scripts/evaluate.js` answers this. It puts known mistakes into a translation, runs the same `review()` the program runs, and counts which of them are on the list. This can be repeated by anyone, and it is the only kind of result there is so far.

**How many real mistakes are found?** Only a person who reads both languages can answer this. `scripts/human.js` prepares the work for that person and counts the answers. **Nobody has done it yet, so there is no number for it, and none should be quoted.**

The two are never added together. A planted mistake is cruder than most real ones.

## Results on the held-out books

### Published translations

| Book | Lines | Found | Recall (95% range) | Miss rate | Precision | F1 | False positive rate | Text on the list |
|---|---|---|---|---|---|---|---|---|
| *Jane Eyre*, French, 1854 | 7,715 | 687 of 1,190 | 58% (55 to 61) | 42% | 26% | 0.36 | 6.5% | 9% |
| *Alice*, French, 1869 | 1,301 | 99 of 170 | 58% (51 to 65) | 42% | 22% | 0.32 | 9.3% | 10% |
| *Alice*, German, 1869 | 1,112 | 97 of 170 | 57% (50 to 64) | 43% | 24% | 0.34 | 7.8% | 10% |
| *Alice*, Italian, 1872 | 1,353 | 104 of 160 | 65% (57 to 72) | 35% | 23% | 0.34 | 8.5% | 9% |
| *Jekyll and Hyde*, Spanish, 1891 | 967 | 114 of 170 | 67% (60 to 74) | 33% | 34% | 0.45 | 6.5% | 9% |
| **All five** | 12,448 | 1,101 of 1,860 | **59%** (57 to 61) | 41% | 26% | 0.36 | 7.1% | 9% |

Each book was spoiled five times, and the counts are added up. "Lines" are those of the book itself. *Jane Eyre* weighs most in the last row, having the most lines.

### Machine translations

The free engine translated *Alice* into each language, and then read its own translation back.

| Book | Lines | Found | Recall (95% range) | Miss rate | Precision | F1 | False positive rate | Text on the list |
|---|---|---|---|---|---|---|---|---|
| *Alice*, machine French | 1,395 | 137 of 170 | 81% (74 to 86) | 19% | 28% | 0.42 | 6.0% | 13% |
| *Alice*, machine German | 1,310 | 138 of 170 | 81% (75 to 86) | 19% | 31% | 0.45 | 5.8% | 14% |
| *Alice*, machine Italian | 1,395 | 137 of 170 | 81% (74 to 86) | 19% | 28% | 0.41 | 6.0% | 14% |
| *Alice*, machine Spanish | 1,396 | 137 of 170 | 81% (74 to 86) | 19% | 28% | 0.42 | 5.9% | 14% |
| **All four** | 5,496 | 549 of 680 | **81%** (78 to 84) | 19% | 29% | 0.42 | 5.9% | 14% |

### By language

| From English to | Books | Published translations | Machine translations of *Alice* |
|---|---|---|---|
| French | *Jane Eyre*, *Alice* | 786 of 1,360, 58% (55 to 60) | 137 of 170, 81% (74 to 86) |
| German | *Alice* | 97 of 170, 57% (50 to 64) | 138 of 170, 81% (75 to 86) |
| Italian | *Alice* | 104 of 160, 65% (57 to 72) | 137 of 170, 81% (74 to 86) |
| Spanish | *Jekyll and Hyde* | 114 of 170, 67% (60 to 74) | 137 of 170, 81% (74 to 86) |

On published translations the ranges mostly overlap, and the books are not the same, so these numbers do not show that one language works better than another. On machine translations of the same book all four do equally well. All of these are English originals, and no language outside these four was tested.

### Originals that are not in English

Two books that were translated straight from one language into the other, without English between them. The free engine has no model for such a pair, so it reads the translation back through English.

| Book | Lines | Found, read back | Found, not read back | Places with a strong sign that held one | Other lines listed |
|---|---|---|---|---|---|
| Goethe, *Die Wahlverwandtschaften*, first part, German into French by Aloïse de Carlowitz | 1,716 | 63 of 255, 25% (20 to 30) | 57 of 255, 22% (18 to 28) | 66 of 637, 10% | 11% |
| Voltaire, *Candide*, French into Spanish | 1,310 | 69 of 170, 41% (33 to 48) | 74 of 170, 44% (36 to 51) | 91 of 368, 25% | 29% |
| **Both** | 3,026 | 132 of 425, **31%** | 131 of 425, **31%** | 157 of 1,005, 16% | 19% |

- **The reading back through English did not find more of the planted mistakes.** It takes most of the time. What it gives is that you can read what the translation says in your own language.
- **Small changes are missed almost completely here.** For a lost "not", he turned into she, an opposite, a swapped noun and a wrong measure of time it was 0 of 125 with the reading back and 3 of 125 without it. The first three are checked only for books in English.
- On Goethe nothing but strong signs got onto the list. The translator wrote freely, and the list has room for 8% of the places, so lines that are only worded in another way fill it.
- In *Candide*, without planted mistakes, 178 of the 382 listed lines have nothing in the Spanish text. 37 of those begin a note by the editor of the French edition, which the Spanish one does not have. They are rightly listed, but count as false alarms here.
- Two books are few, and both are old. Going from English to another language was measured on other books, so the difference may come from these translations and not from the languages.

On two development books, *Dorian Gray* and *A Christmas Carol* from German into French, 224 of 459 were found with the reading back and 215 without it, 49% and 47%. Both sides of these are translations from English, and the rule that tells German nouns from names was made with them, so do not quote this as accuracy.

### By kind of mistake

The kinds the weights were fitted on, in other books:

| Mistake | Published translations | Machine translations | Development books |
|---|---|---|---|
| left in English | 110 of 110, 100% | 39 of 40, 98% | 144 of 145, 99% |
| paragraph left out | 107 of 110, 97% | 40 of 40, 100% | 144 of 145, 99% |
| sentence said twice | 91 of 110, 83% | 37 of 40, 93% | 133 of 145, 92% |
| sentence left out | 90 of 110, 82% | 39 of 40, 98% | 140 of 145, 97% |
| sentence added | 84 of 110, 76% | 39 of 40, 98% | 132 of 145, 91% |
| whole sentence wrong | 78 of 110, 71% | 39 of 40, 98% | 124 of 145, 86% |
| number changed | 78 of 110, 71% | 39 of 40, 98% | 121 of 145, 83% |
| half a sentence left out | 72 of 110, 65% | 40 of 40, 100% | 115 of 145, 79% |
| name changed | 59 of 110, 54% | 37 of 40, 93% | 100 of 145, 69% |
| opposite word | 40 of 110, 36% | 28 of 40, 70% | 78 of 145, 54% |
| he turned into she | 20 of 110, 18% | 12 of 40, 30% | 75 of 145, 52% |
| "not" lost | 19 of 110, 17% | 30 of 40, 75% | 66 of 145, 46% |
| one noun swapped | 7 of 110, 6% | 24 of 40, 60% | 12 of 145, 8% |

The kinds never used for fitting:

| Mistake | Published translations | Machine translations | Development books |
|---|---|---|---|
| two paragraphs in the wrong order | 102 of 110, 93% | 39 of 40, 98% | 143 of 145, 99% |
| wrong measure of time | 71 of 110, 65% | 28 of 40, 70% | 86 of 145, 59% |
| two names exchanged | 64 of 100, 64% | 37 of 40, 93% | 121 of 145, 83% |
| "almost" or "perhaps" lost | 9 of 110, 8% | 2 of 40, 5% | 19 of 145, 13% |

Found on published translations: 60% of the first group and 57% of the second. **The second group is not a test of unknown kinds any more.** Signs for two names exchanged and for a wrong measure of time were written on 2 January 2027, see [New signs for small mistakes](#new-signs-for-small-mistakes). Before that it was 59% and 30%. No sign was written for "almost" and "perhaps", and there it is 8%.

### The top of the list

The share of places that hold a planted mistake, among those listed first. "n/a" means that the list was shorter in at least one run.

| Book | First 10 | First 25 | First 50 | First 100 |
|---|---|---|---|---|
| *Jane Eyre*, French, 1854 | 100% | 78% | 69% | 43% |
| *Alice*, French, 1869 | 62% | 39% | 29% | 23% |
| *Alice*, German, 1869 | 44% | 38% | 35% | n/a |
| *Alice*, Italian, 1872 | 52% | 42% | 37% | 24% |
| *Jekyll and Hyde*, Spanish, 1891 | 68% | 46% | 44% | n/a |
| *Alice*, machine French | 98% | 84% | 57% | 31% |
| *Alice*, machine German | 98% | 74% | 56% | 32% |
| *Alice*, machine Italian | 98% | 89% | 56% | 30% |
| *Alice*, machine Spanish | 94% | 78% | 58% | 31% |

### How strong the sign is

The report gives each place on its list a strong, a moderate or a weak sign. A sign is strong when the score is above 0.6, and moderate above 0.3 (`GRADES` in `src/run.js`). What an AI model reports and what breaks your own word list is always strong. These are the places of each grade that hold a planted mistake:

| Sign | Published translations | Machine translations | Published translations, not read back | Development books |
|---|---|---|---|---|
| Strong | 1,036 of 2,995, 35% | 448 of 542, 83% | 891 of 2,227, 40% | 1,476 of 2,812, 52% |
| Moderate | 222 of 1,786, 12% | 101 of 277, 36% | 329 of 2,300, 14% | 446 of 1,872, 24% |
| Weak | 13 of 150, 9% | 82 of 1,379, 6% | 23 of 407, 6% | 131 of 1,763, 7% |

**The strong sign stands apart.** The limits were chosen on the development books. In the published translations a moderate sign held a mistake 12 times in 100 and a weak one 9 times, which is hardly a difference. There the free wording of the old translators fills the list with strong and moderate signs, and few weak ones get on it. In machine translations, which have little free wording, a strong sign is right much more often. The limits were left as they were, since the held-out books are not for choosing them. **The shares say which places to read first. They are not the chance that a line of your book is wrong:** they depend on how many mistakes are planted, and real mistakes are less plain.

### Changes that are not mistakes

These lines were changed without changing what they say, in the published and the machine translations. Joining sentences, and joining or parting paragraphs, did not put more of them on the list. Making one sentence into two did: 24 against 15.

| Change | Lines changed | Listed after it | Listed before it |
|---|---|---|---|
| two sentences joined | 150 | 13 (9%) | 17 (11%) |
| one sentence made into two | 150 | 24 (16%) | 15 (10%) |
| two paragraphs joined | 150 | 17 (11%) | 22 (15%) |
| one paragraph made into two | 150 | 21 (14%) | 27 (18%) |

### Chapters that do not fit

| Break | Lines matched as before, lowest to highest of the 9 | Broken lines that are listed |
|---|---|---|
| a preface added | 99% to 100% | 217 of 217 |
| a chapter left out | 99% to 100% | 1,455 of 1,455 |
| a chapter made into two | 100% | none broken |
| two chapters in the wrong order | 89% to 97% | 1,253 of 1,258 |

The program matches forwards only. When two chapters change places, one of them is left without a match and listed line by line.

## Results on the development books

| Book | Lines | Found | Recall (95% range) | Miss rate | Precision | F1 | False positive rate | Text on the list |
|---|---|---|---|---|---|---|---|---|
| *The War of the Worlds*, French | 3,043 | 290 of 425 | 68% (64 to 72) | 32% | 29% | 0.40 | 7.7% | 9% |
| *A Christmas Carol*, German | 1,508 | 173 of 255 | 68% (62 to 73) | 32% | 34% | 0.45 | 6.4% | 10% |
| *Treasure Island*, Spanish | 3,423 | 292 of 510 | 57% (53 to 61) | 43% | 25% | 0.35 | 7.0% | 8% |
| *Dorian Gray*, chapters 1 to 10, German | 3,404 | 399 of 510 | 78% (74 to 82) | 22% | 36% | 0.49 | 5.5% | 11% |
| *The Call of the Wild*, Italian | 1,562 | 189 of 255 | 74% (68 to 79) | 26% | 36% | 0.49 | 5.8% | 9% |
| *A Christmas Carol*, machine French | 1,756 | 202 of 255 | 79% (74 to 84) | 21% | 33% | 0.47 | 5.6% | 14% |
| *The Call of the Wild*, machine Spanish | 1,671 | 208 of 255 | 82% (76 to 86) | 18% | 36% | 0.50 | 5.4% | 11% |
| **All seven** | 16,367 | 1,753 of 2,465 | **71%** (69 to 73) | 29% | 32% | 0.44 | 6.3% | 10% |

They are shown for completeness. Do not quote them as accuracy. The weights were fitted on these seven books. 73% of the thirteen fitted kinds are found in them, against 60% in the published translations kept aside.

## How the weights were chosen

The weights in `src/weights.js` say how much each sign counts, and so in which order places come on the list. This part tells how they were fitted, with the signs there were then. Later on the same day signs were added for small mistakes, and [their part](#new-signs-for-small-mistakes) has the numbers since. Until 2 January 2027 they came from one book, *The War of the Worlds* in two French versions. They were fitted again on the seven development books, in four languages:

- `node scripts/evaluate.js --fit` plants mistakes in the seven books and fits the weights by logistic regression. Only the thirteen older kinds are used. Lines with one of the other four kinds are left out.
- For a fair comparison each work was measured with weights fitted on the other works only.
- The command compares with the weights that are in `src/weights.js`. The numbers below were made with the program as it was in commit `b92d951`. For the "old" columns, put back the weights of commit `f7a5fb7`.

| Seven development books | Read back, old | Read back, new | Not read back, old | Not read back, new |
|---|---|---|---|---|
| Found, kinds used for fitting | 1,354 of 1,885, 72% | 1,369 of 1,885, 73% | 1,115 of 1,885, 59% | 1,136 of 1,885, 60% |
| Found, other kinds | 197 of 580, 34% | 198 of 580, 34% | 208 of 580, 36% | 198 of 580, 34% |
| Right among the first 10 | 63% | 85% | 69% | 94% |
| Right among the first 25 | 65% | 72% | 71% | 77% |
| Right among the first 50 | 59% | 61% | 57% | 62% |
| Right among the first 100 | 42% | 43% | 38% | 39% |

**The new weights hardly find more mistakes, but they put the right places first.** With the reading back, the difference in mistakes found could be chance (p = 0.13). Without it, the gain in the fitted kinds (p = 0.04) is balanced by a loss in the others.

The rule for accepting new weights was written down before they were tried, and it was changed once. At first it asked only for more mistakes found. A second way of fitting, which aims at the edge of the list, passed that: 1,385 of 1,885 against 1,354. But of the first ten places fewer were right, 59% against 63%, and a reader starts there. So that way was dropped. The plain fit was then put to a second rule, written before any held-out book was run with it: at most one point fewer mistakes found, and more right among the first 10 and the first 25. The held-out books were run once:

| Nine held-out books | Old weights | New weights |
|---|---|---|
| Found in published translations | 961 of 1,860, 52% | 973 of 1,860, 52% |
| Found in machine translations | 441 of 680, 65% | 462 of 680, 68% |
| Right among the first 10 | 63% | 75% |
| Right among the first 25 | 52% | 59% |
| Right among the first 50 | 37% | 41% |
| Right among the first 100 | 26% | 28% |
| Precision of the whole list | 23% | 24% |
| Changes that are not mistakes, listed | 64 of 600 | 71 of 600 |

"Right among the first 100" leaves out the runs whose list was shorter. Each of the nine books gained between 1 and 8 mistakes. Three things got worse:

- One of the [hand-written cases](#hand-written-cases) was no longer found: "Nobody had seen the boy leave" turned into its opposite. These cases stand between the lines of the example in the page. When that example was made again with the new weights, the case was found again, so it lies just at the edge of the list.
- A good sentence that was made into two is listed more often, 29 times in 150 against 22 with the old weights.
- In two of the machine translations of *Alice* fewer of the first 10 places are right: 66% against 70% in Italian, and 86% against 96% in Spanish.

These runs are all without a paid AI model. With one, the list has a higher bar for what the model has read and found good. A short sentence that is left out scores lower than before, and would have fallen under that bar, although the model never sees a line that has no translation. Such lines are now kept to the lower bar. With a model that finds nothing, 135 of 145 sentences left out of the development books are on the list. It was 134 before, and would have been 126. (Counted with a script that is not in this repository.)

**Better weights will not find many more.** The small mistakes that were missed mostly left no sign at all. In the seven books, "he" turned into "she" gave a sign in 68 of 145 cases, and all 68 were on the list. Of the 77 without a sign, 7 were. (Counted once with the new weights. The script for it is not in this repository.) So the next step was to add signs.

## New signs for small mistakes

Since 2 January 2027 `src/watch.js` watches words that turn a sentence around when they are lost or exchanged. It has no dictionary. It learns from the book itself which word of the translation stands for "eight" or "left", so a word has to come several times before it can be watched. The original has to be in English.

| Sign | With the reading back | Without it |
|---|---|---|
| A number has turned into another one | there before | new |
| An hour has turned into a day, red into green, Monday into Friday, a brother into an uncle, and the like | new | new |
| A word has turned into its opposite | there before. It counts more when the translation itself has the opposite too | new |
| Two names stand in the other order | new | new |
| A word has lost its "not" | counts more than before when the word is there and nothing says no | none |
| "He" has turned into "she" | there before | none |

An exchange that comes often in a book is taken for the way it is worded, and gives no sign. That took away many false alarms. Italian and Spanish often leave out "she", and the reading back then says "he". In the machine translations of *Alice* into these two languages, 95 and 82 lines without a mistake had such a sign before, and 0 and 2 have it now.

### How they were accepted

The rule was written before any result was seen: more mistakes found with and without the reading back, and not more than 3 points lost among the first 10 and the first 25, all on the development books with weights from the other works. The held-out books were run after that, for the numbers only.

- **First way: all weights fitted again. It failed.** Without the reading back more was found, but among the first 10 places 89% were right, against 94% for the old weights measured the same way.
- **Second way, tried after that on the same books: the old weights stay, and only the new signs get one. It passed, and was kept.** `node scripts/evaluate.js --fit --keep` does this. To repeat it, put back `src/weights.js` as it was in commit `0e4b9e1`. Two more signs were tried on the way and dropped. One for a "not" with nothing for it in the translation was wrong nearly every time, and one for changed nouns too.

| Seven development books | Read back, before | Read back, now | Not read back, before | Not read back, now |
|---|---|---|---|---|
| Found | 1,575 of 2,465, 64% | 1,754 of 2,465, 71% | 1,340 of 2,465, 54% | 1,553 of 2,465, 63% |
| Right among the first 10 | 90% | 91% | 96% | 96% |
| Right among the first 25 | 73% | 72% | 80% | 78% |
| Right among the first 50 | 64% | 66% | 63% | 66% |
| Right among the first 100 | 43% | 46% | 40% | 44% |

"Now" is with the weights of the new signs fitted on the other works. The older weights are the same in all columns.

### On the held-out books

| | Before | Now |
|---|---|---|
| Found in published translations | 973 of 1,860, 52% | 1,101 of 1,860, 59% |
| The same, not read back | 904 of 1,860, 49% | 1,044 of 1,860, 56% |
| Found in machine translations | 462 of 680, 68% | 549 of 680, 81% |
| Right among the first 10 | 75% | 79% |
| Right among the first 25 | 59% | 63% |
| Right among the first 50 | 41% | 49% |
| Precision of the whole list | 24% | 27% |
| Changes that are not mistakes, listed | 71 of 600 | 75 of 600 |

The small kinds in the five published translations:

| Mistake | Read back, before | Read back, now | Not read back, before | Not read back, now |
|---|---|---|---|---|
| number changed | 76 of 110 | 78 of 110 | 14 of 110 | 52 of 110 |
| wrong measure of time | 11 of 110 | 71 of 110 | 4 of 110 | 49 of 110 |
| two names exchanged | 7 of 100 | 64 of 100 | 12 of 100 | 68 of 100 |
| opposite word | 30 of 110 | 40 of 110 | 4 of 110 | 32 of 110 |
| "not" lost | 15 of 110 | 19 of 110 | 5 of 110 | 4 of 110 |
| he turned into she | 23 of 110 | 20 of 110 | 4 of 110 | 5 of 110 |
| one noun swapped | 6 of 110 | 7 of 110 | 12 of 110 | 9 of 110 |
| "almost" or "perhaps" lost | 8 of 110 | 9 of 110 | 8 of 110 | 6 of 110 |

**What got worse:**

- The list has the same length as before, so the small mistakes take places from others. Without the reading back a whole sentence that is wrong was found 82 times in 110, against 88, and a changed name 76 times against 82. With it these losses are 2 and 0.
- Without the reading back a strong sign held a mistake 40 times in 100, against 44 before, and among the first 10 places 72% were right, against 75%.
- In *Jane Eyre* 78% of the first 25 places were right, against 88% before, and in the Italian *Alice* 52% of the first 10, against 56%.
- A check takes longer once the book is read back: 4 to 5 s for a book of 3,400 lines, against 2 to 4 s.

**How far to trust these numbers:**

- **The signs were written by someone who knew which mistakes are planted.** An hour turned into a day is planted, and an hour turned into a day is watched. To see what happens with other words, 118 colours, days of the week, directions and relatives were exchanged in the five published development books. Without the reading back 21 of them got a sign. Most of these words come too seldom in a book to be learned. (The script is not in this repository.)
- **Real differences were found too, but few.** In the same five translations 17 lines without a planted mistake have a number, a time or a colour exchanged both in the translation and in the reading back. An AI model read them, and no native reader. Five say something else: "green smoke" became "fumée noire", "five or six" became "cuatro ó cinco", "four or five" became "cinco ó seis" in one place and "tres ó cuatro" in another, and "sixty strong" became "cinquanta". Four are feet and miles turned into metres and kilometres. The other eight are right in other words, such as "half-past eleven" and "halb zwölf".

## Hand-written cases

`test/fixtures/evaluation/cases.json` holds 53 short English passages with a right French translation. For 37 of them there is also a wrong one. They stand between the lines of the example in the web page. **The English and the French were written by an AI model and no native reader has checked them.** They show what the planted mistakes cannot: changes of meaning in good French, and good translations that use other words.

| Case | Wrong ones listed | Right ones listed |
|---|---|---|
| Passage left out, added or repeated | 9 of 9 | 0 of 9 |
| Wrong name or number | 6 of 6 | 0 of 6 |
| Negation changed | 3 of 4 | 0 of 4 |
| Opposite meaning | 3 of 4 | 0 of 4 |
| Pronoun changed | 1 of 4 | 0 of 4 |
| Small change of meaning, such as "nearly fell" turned into "fell" | **0 of 10** | 0 of 10 |
| Free, and right | | **6 of 8** |
| Built another way, and right | | **2 of 8** |

The sentences are short and plain, so negations and opposites do better here than in a novel. `npm test` runs these cases and fails when the result gets worse.

## Time and memory

On a MacBook Air M1 with 8 GB, which was also running other programs, so these are upper limits:

- Reading back took 179 ms a line on average, over 16,606 lines.
- Checking a book once it was read back took 1 to 3 s for *Alice* and 21 s for *Jane Eyre* in these runs, two books at a time. Alone on the machine *Jane Eyre* took 7 to 11 s before the [new signs](#new-signs-for-small-mistakes). It was not timed alone since.
- Memory use peaked between 1,084 and 1,476 MB, depending on the book.

How long a person waits, by the length of the book. Measured on 2 January 2027, before the new signs, on the same computer with nothing else heavy running, each time once, with the English text and the French translation of *Jane Eyre* cut to its first 9, 21 and 32 chapters. A page is taken as 300 words.

| | 100 pages | 300 pages | 500 pages |
|---|---|---|---|
| Words in the original | 31,338 | 96,098 | 152,988 |
| `readback check`, the first time | 2 min 15 s | 6 min 27 s | 10 min 19 s |
| The same command again | 3 s | 6 s | 9 s |
| Most memory used, the first time | 1.3 GB | 1.6 GB | 1.5 GB |
| Basic check on the web page, in Chrome | 1.1 s | 4.3 s | 9.5 s |
| Opening the finished report | 0.1 s | 0.2 s | 0.3 s |
| Size of the report | 0.9 MB | 2.4 MB | 3.7 MB |

- Nearly all of the first run is the reading back, by four workers at once, which is the most the program uses. A computer with fewer cores, or a busy one, takes longer. macOS counts up to 1.9 GB when memory it has compressed is included.
- The first use also downloads the engine and the models, 40 MB on disk for French into English. That is not in these times.
- Between two languages that are not English a line takes about twice as long, 0.20 s on the two books kept aside, so count on twenty minutes or more for 500 pages. It took up to 2.4 GB of memory.
- `readback translate` followed by the reading back took 4.9 GB for a German book into French, as macOS counts it, because every worker kept four models. Models that are no longer needed are now let go, and it takes 3.0 GB.
- Times on Windows were not measured.

## Not established

| Question | Why there is no answer |
|---|---|
| Accuracy on real mistakes | No person has reviewed a sample. See [Have a person check it](#have-a-person-check-it) |
| Time a reader saves | No reader has been timed. The list holds 9% of the text, but a reader needs the lines around it too, and the mistakes outside the list stay unfound |
| Accuracy with a paid AI model | These runs did not use one. The README has one small result from an earlier test |
| Originals in other languages than English, German and French, and translations into others than the four here | Not tested |
| Modern novels, and translations by today's large AI models | The books are from the 19th century, and the machine translations are the free engine's own |
| The score as a probability | It is not one. It only puts the lines in order |

## Known limitations

- Planted mistakes are cruder than most real ones. Some also break the grammar, such as "der Bruder" turned into "der Schwester", which may make them easier to notice.
- The old translations hold mistakes of their own. They count as false alarms here.
- The Firefox models may have been trained on these very books, which are part of well-known public collections of translations. They may read an unpublished novel less well.
- *Jane Eyre* had been used to measure earlier versions, and its results were seen while bugs were fixed. It is less untouched than the other held-out books.
- The signs for small mistakes were written knowing which kinds of mistakes are planted, see [How far to trust these numbers](#on-the-held-out-books).
- The held-out books decided once whether the new weights were kept. No weight was chosen by them, but the numbers after that run are a little less independent than before it.
- *Alice* appears in three published and four machine versions, so the held-out set has three works, not nine.
- Headings are marked by hand in three texts, the English *Christmas Carol* and both of *Jekyll and Hyde*. In a text file the program does not know "STAVE I", or a title with no number, as the start of a chapter.

## Books

The texts come from [Project Gutenberg](https://www.gutenberg.org), which gives them as free of copyright in the USA. Other countries have other rules, so check yours before you use them for anything else. They are downloaded on first use and are not part of this repository. `test/fixtures/evaluation/books.json` holds the number, the translator and the SHA-256 of each text, and the script stops when a text has changed.

| Book | Use | Translation | Gutenberg numbers |
|---|---|---|---|
| *The War of the Worlds* | development | French, Henry-D. Davray | 36, 60656 |
| *A Christmas Carol* | development | German, Julius Seybt | 46, 22465 |
| *Treasure Island* | development | Spanish, Manuel Caballero, 1886 | 120, 45438 |
| *The Picture of Dorian Gray*, chapters 1 to 10 | development | German, Richard Zoozmann | 174, 44238 |
| *The Call of the Wild* | development | Italian, Gian Dàuli | 215, 71490 |
| *A Christmas Carol* and *The Call of the Wild* | development | French and Spanish by the free engine | 46, 215 |
| *Jane Eyre* | held-out | French, Madame Lesbazeilles-Souvestre, 1854 | 1260, 16235 |
| *Alice's Adventures in Wonderland* | held-out | French, Henri Bué, 1869 | 11, 55456 |
| | held-out | German, Antonie Zimmermann, 1869 | 11, 19778 |
| | held-out | Italian, Teodorico Pietrocòla-Rossetti, 1872 | 11, 28371 |
| | held-out | French, German, Italian and Spanish by the free engine | 11 |
| *The Strange Case of Dr. Jekyll and Mr. Hyde* | held-out | Spanish, Emilio Augusto Soulère, 1891 | 43, 62627 |

## Development and held-out

- **Development books** may be looked at line by line, and weights may be fitted on them. The weights in `src/weights.js` were fitted on all seven.
- **Held-out books** are for the published numbers only. Do not look at their single misses to decide on a change, and do not run them to choose between two versions of a check. The script uses them only with `--held-out`.
- A work belongs to one side as a whole, in every language. A test fails when a work is on both.
- The hand-written cases are development material.

## Method

1. Both texts are read by the program's own reader. What stands before the first chapter, and chapters of three paragraphs or fewer, such as lists of contents, are left out. For three texts `books.json` says how a chapter heading looks.
2. The free engine reads the translation back into English.
3. Mistakes are planted at random places, about 3 for every 100 lines, the same share in every book. No two are in neighbouring paragraphs. Each of the kinds gets the same number, as far as the book has places for it.
4. `review()` runs on the spoiled book. Its list holds at most 8% of the places in the book, or 20 if that is more.
5. A mistake counts as found when a listed place holds the changed text. For something left out, it counts when a listed place holds the line of the original that lost its translation.
6. This is done five times for each book, each time with other places.

The mistakes are of two groups. Thirteen kinds are the ones the weights were fitted on, although in other books. Four kinds were written later and never used for fitting: two names exchanged, "almost" or "perhaps" lost, a wrong measure of time, and two paragraphs in the wrong order. Signs for the first and the third were added later still.

### What the numbers mean

| Number | Meaning |
|---|---|
| Recall | Planted mistakes that are on the list, out of all that were planted. The range after it is the 95% Wilson interval. The five runs on a book share its untouched lines, so the true range is somewhat wider. |
| Miss rate | 1 minus recall. |
| Precision | Places on the list that hold a planted mistake, out of all places on the list. **This is a lower limit:** the old translators made mistakes of their own, and those count against it. It also depends on how many mistakes are planted, so it does not carry over to a real book. |
| F1 | The harmonic mean of precision and recall. It carries the same warning as precision. |
| False positive rate | Lines without a planted mistake that are on the list, out of all such lines. This is an upper limit, for the same reason. It can hardly be far from 8%, because the list always fills up to about 8% of the book. |
| Right among the first 10, 25, 50, 100 | Precision at the top of the list, which is what a reader sees first. |
| Share of the text on the list | How much a reader has to read, compared with the whole book in both languages. |

## Repeat it

```
node scripts/evaluate.js --cases                     # the hand-written cases, offline, under a minute
node scripts/evaluate.js                             # the development books
node scripts/evaluate.js --fit                       # fits the weights on the development books, and changes no file
node scripts/evaluate.js --fit --keep                # the same, but only for signs that have no weight yet
node scripts/evaluate.js --held-out --out counts.json   # the held-out books
node scripts/evaluate.js --held-out --only alice-fr  # one of them
node scripts/evaluate.js book.txt traduction.txt --to fr   # your own pair, from English
```

For a pair of your own, all kinds of mistakes are made in French, German, Spanish and Italian. In other languages only those that need no word list are made, and the output shows which.

`--seeds 5` is how many times each book is spoiled anew, and `--plain` leaves the reading back out. The engine, the models and the Gutenberg texts are kept in `~/.cache/readback`, or in the folder `READBACK_CACHE` names. Nothing of your own pair is written to disk.

The same seed plants the same mistakes. The numbers can still change when Mozilla replaces a model. The models used here are named under [Conditions](#conditions).

## Have a person check it

```
node scripts/human.js sheet book.txt translation.txt --to fr --out folder
```

This writes the Excel workbook `sheet.xlsx` with up to 100 lines from the list and 100 others, mixed. The reader answers yes or no for each line and is not told which lines were listed. That is in `key.json`, which you keep. If the reader sends back a CSV file, put it in the folder as `sheet.csv`. Then that one is counted. The reader should be able to read both languages well and should not have seen Readback's report.

```
node scripts/human.js count folder
```

This gives the share of listed lines that are really wrong, the share of the other lines that are wrong, and from both an estimate of how many of all wrong lines the list holds. Each comes with a range. Note who read it, when, and which book, and have part of the sheet read by a second person to see how far two readers agree.

To learn how much time the list saves, time the reader on the listed lines and on a few whole chapters of the same book.

## Conditions

- Weights: as `--fit` gave them on 2 January 2027, and for the signs added after that as `--fit --keep` gave them on the same day. List: 8% of the places (`LIST.share` in `src/run.js`).
- Engine: Bergamot 0.4.9, with these [Mozilla models](https://github.com/mozilla/translations):
  - de-en: `retrain_hr2_WZOW24i4QJmIib61LeHfwg`
  - en-de: `retrain_hr_fix_names_SCgGhxUPQ2WAECHLRtzrMg`
  - en-es: `retrain_hr_fix_names_CUAEXUHoQum_cFqh-ZAryw`
  - en-fr: `retrain_hr_NLIxDbE1TBGyOTI-zwZagw`
  - en-it: `retrain_hr_fix_names_GPSr_u8PSmC9fOx1ZDCHoA`
  - es-en: `retrain_hr_HbNjJ60BTwmVTbhfFxuduA`
  - fr-en: `retrain_hr_EFgIftH_RrCyzl5gjemVNg`
  - it-en: `retrain_hr_d1nPDwVeSD6t-HdtWA4xNg`
- Node 22.23.1 on macOS.
- The counts behind every table are in `test/fixtures/evaluation/results.json`.

## When the held-out books were used

Add a line each time. The more often they are used, the less the numbers mean.

| Date | Why | Changed afterwards because of it |
|---|---|---|
| 24 December 2026 to 2 January 2027 | *Jane Eyre* only: first measurement, audit and bug fixes | Bugs in chapter pairing and in listing. No weights |
| 2 January 2027 | First run of all held-out books, for this page, and a try of the commands on two chapters of *Jekyll and Hyde* | Nothing in the program |
| 2 January 2027 | All held-out books, once, to decide whether the new weights are kept. The rule was written first | The new weights were kept. Nothing was adjusted after the run |
| 2 January 2027 | All held-out books once with the reading back, and the five published translations once without it, to count how often each grade holds a mistake | Nothing. The limits between the grades were fixed before |
| 2 January 2027 | *Jane Eyre*, cut to three lengths, to measure time and memory only. No mistakes were planted, and only the number of listed places was seen | Nothing |
| 2 January 2027 | First use of *Die Wahlverwandtschaften* and *Candide*, once with the reading back and once without it, for the numbers on originals that are not in English | Nothing |
| 2 January 2027 | All held-out books in English, once with the reading back, and the five published translations once without it, for the numbers of the signs for small mistakes. They had been accepted before, on the development books | Nothing in the program |
| 2 January 2027 | The version before those signs, on the same readings, to compare: the nine books without *Jane Eyre* with the reading back, and the five published ones without it. The signs on lines without a mistake were counted in three machine translations of *Alice*. No line was looked at | Nothing |
| 2 January 2027 | *Die Wahlverwandtschaften* and *Candide*, to see that nothing changed for books that are not in English. Every count is the same | Nothing |
