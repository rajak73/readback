# Evaluation

How well Readback's list finds mistakes, how that was measured, and what is not known. Measured on 2 January 2027 with the free version: Firefox's translation models read the translation back, and no paid AI model was used.

## In short

- On five published translations in four languages, kept aside for this test, the list held **52% of the planted mistakes**. The list is about 8% of the places in a book.
- **Text that is missing, added, repeated, moved or left in English is mostly found. Small changes of meaning are mostly missed.** A lost "not", an opposite word, a swapped noun, two names exchanged or a wrong measure of time were each found there in about a quarter of the cases or fewer.
- Machine translations are easier: 65% were found. Here the engine that reads back belongs to the same family as the one that translated, so expect less with the output of another AI.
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
| *Jane Eyre*, French, 1854 | 7,716 | 605 of 1,190 | 51% (48 to 54) | 49% | 24% | 0.32 | 6.7% | 8% |
| *Alice*, French, 1869 | 1,301 | 82 of 170 | 48% (41 to 56) | 52% | 19% | 0.27 | 9.6% | 10% |
| *Alice*, German, 1869 | 1,112 | 87 of 170 | 51% (44 to 59) | 49% | 22% | 0.31 | 8.0% | 10% |
| *Alice*, Italian, 1872 | 1,353 | 88 of 160 | 55% (47 to 63) | 45% | 19% | 0.28 | 8.8% | 11% |
| *Jekyll and Hyde*, Spanish, 1891 | 967 | 99 of 170 | 58% (51 to 65) | 42% | 30% | 0.39 | 6.9% | 7% |
| **All five** | 12,449 | 961 of 1,860 | **52%** (49 to 54) | 48% | 23% | 0.32 | 7.4% | 8% |

Each book was spoiled five times, and the counts are added up. "Lines" are those of the book itself. *Jane Eyre* weighs most in the last row, having the most lines.

### Machine translations

The free engine translated *Alice* into each language, and then read its own translation back.

| Book | Lines | Found | Recall (95% range) | Miss rate | Precision | F1 | False positive rate | Text on the list |
|---|---|---|---|---|---|---|---|---|
| *Alice*, machine French | 1,395 | 123 of 170 | 72% (65 to 79) | 28% | 25% | 0.38 | 6.2% | 13% |
| *Alice*, machine German | 1,310 | 113 of 170 | 66% (59 to 73) | 34% | 26% | 0.37 | 6.2% | 13% |
| *Alice*, machine Italian | 1,395 | 97 of 170 | 57% (50 to 64) | 43% | 20% | 0.30 | 6.6% | 12% |
| *Alice*, machine Spanish | 1,396 | 108 of 170 | 64% (56 to 70) | 36% | 23% | 0.34 | 6.4% | 13% |
| **All four** | 5,496 | 441 of 680 | **65%** (61 to 68) | 35% | 24% | 0.35 | 6.3% | 13% |

### By language

| From English to | Books | Published translations | Machine translations of *Alice* |
|---|---|---|---|
| French | *Jane Eyre*, *Alice* | 687 of 1,360, 51% (48 to 53) | 123 of 170, 72% (65 to 79) |
| German | *Alice* | 87 of 170, 51% (44 to 59) | 113 of 170, 66% (59 to 73) |
| Italian | *Alice* | 88 of 160, 55% (47 to 63) | 97 of 170, 57% (50 to 64) |
| Spanish | *Jekyll and Hyde* | 99 of 170, 58% (51 to 65) | 108 of 170, 64% (56 to 70) |

On published translations the ranges overlap, so these numbers do not show that one language works better than another. On machine translations of the same book French does better than Italian. The weights were fitted on French, but one book is a hint and no proof. Only English originals were tested, and no language outside these four.

### By kind of mistake

The kinds the weights were fitted on, in another book:

| Mistake | Published translations | Machine translations | Development books |
|---|---|---|---|
| left in English | 110 of 110, 100% | 39 of 40, 98% | 40 of 40, 100% |
| paragraph left out | 107 of 110, 97% | 39 of 40, 98% | 39 of 40, 98% |
| sentence left out | 89 of 110, 81% | 39 of 40, 98% | 38 of 40, 95% |
| sentence said twice | 89 of 110, 81% | 36 of 40, 90% | 34 of 40, 85% |
| sentence added | 83 of 110, 75% | 36 of 40, 90% | 38 of 40, 95% |
| whole sentence wrong | 83 of 110, 75% | 39 of 40, 98% | 32 of 40, 80% |
| number changed | 75 of 110, 68% | 34 of 40, 85% | 30 of 40, 75% |
| half a sentence left out | 72 of 110, 65% | 36 of 40, 90% | 28 of 40, 70% |
| name changed | 60 of 110, 55% | 31 of 40, 78% | 27 of 40, 68% |
| opposite word | 28 of 110, 25% | 18 of 40, 45% | 16 of 40, 40% |
| he turned into she | 23 of 110, 21% | 9 of 40, 23% | 19 of 40, 48% |
| "not" lost | 13 of 110, 12% | 19 of 40, 48% | 13 of 40, 33% |
| one noun swapped | 5 of 110, 5% | 13 of 40, 33% | 3 of 40, 8% |

The kinds never used for fitting:

| Mistake | Published translations | Machine translations | Development books |
|---|---|---|---|
| two paragraphs in the wrong order | 101 of 110, 92% | 38 of 40, 95% | 40 of 40, 100% |
| "almost" or "perhaps" lost | 8 of 110, 7% | 2 of 40, 5% | 6 of 40, 15% |
| wrong measure of time | 8 of 110, 7% | 6 of 40, 15% | 3 of 40, 8% |
| two names exchanged | 7 of 100, 7% | 7 of 40, 18% | 2 of 40, 5% |

Found on published translations: 59% of the first group and 29% of the second. The second number misleads on its own, because it comes almost wholly from paragraphs in the wrong order. Without those it is 23 of 320, or 7%.

### The top of the list

The share of places that hold a planted mistake, among those listed first. "n/a" means that the list was shorter in at least one run.

| Book | First 10 | First 25 | First 50 | First 100 |
|---|---|---|---|---|
| *Jane Eyre*, French, 1854 | 62% | 38% | 42% | 45% |
| *Alice*, French, 1869 | 28% | 30% | 24% | 19% |
| *Alice*, German, 1869 | 36% | 28% | 29% | n/a |
| *Alice*, Italian, 1872 | 50% | 40% | 28% | 20% |
| *Jekyll and Hyde*, Spanish, 1891 | 50% | 50% | 37% | n/a |
| *Alice*, machine French | 92% | 86% | 52% | 28% |
| *Alice*, machine German | 86% | 73% | 46% | 27% |
| *Alice*, machine Italian | 70% | 60% | 37% | 22% |
| *Alice*, machine Spanish | 96% | 64% | 40% | 24% |

### Changes that are not mistakes

These lines were changed without changing what they say, in the published and the machine translations. Joining sentences, and joining or parting paragraphs, did not put more of them on the list. Making one sentence into two may put a few more there. The numbers are too small to be sure.

| Change | Lines changed | Listed after it | Listed before it |
|---|---|---|---|
| two sentences joined | 150 | 14 (9%) | 16 (11%) |
| one sentence made into two | 150 | 22 (15%) | 13 (9%) |
| two paragraphs joined | 150 | 13 (9%) | 21 (14%) |
| one paragraph made into two | 150 | 15 (10%) | 17 (11%) |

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
| *The War of the Worlds*, French | 3,043 | 259 of 425 | 61% (56 to 65) | 39% | 26% | 0.36 | 8.0% | 8% |
| *A Christmas Carol*, German | 1,508 | 149 of 255 | 58% (52 to 64) | 42% | 29% | 0.39 | 6.7% | 11% |
| **Both** | 4,551 | 408 of 680 | **60%** (56 to 64) | 40% | 27% | 0.37 | 7.6% | 9% |

They are shown for completeness. Do not quote them as accuracy. On *The War of the Worlds*, the book the weights were fitted on, 70% of the thirteen older kinds are found, against 59% on the held-out books. That gap is why the two are kept apart.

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
| Free, and right | | **5 of 8** |
| Built another way, and right | | **3 of 8** |

The sentences are short and plain, so negations and opposites do better here than in a novel. `npm test` runs these cases and fails when the result gets worse.

## Time and memory

On a MacBook Air M1 with 8 GB, which was also running other programs, so these are upper limits:

- Reading back took 180 ms a line on average, over 18,647 lines.
- Checking a book once it was read back took 13 to 24 s for *Alice* and 197 s for *Jane Eyre* in these runs, two books at a time. The matching has been made faster since, with the same results: alone on the machine it is now about 2 s for the German *Alice* and 7 to 11 s for *Jane Eyre*.
- Memory use peaked between 897 and 1,476 MB, depending on the book.

## Not established

| Question | Why there is no answer |
|---|---|
| Accuracy on real mistakes | No person has reviewed a sample. See [Have a person check it](#have-a-person-check-it) |
| Time a reader saves | No reader has been timed. The list holds 8% of the text, but a reader needs the lines around it too, and the mistakes outside the list stay unfound |
| Accuracy with a paid AI model | These runs did not use one. The README has one small result from an earlier test |
| Originals that are not in English, and other languages | Not tested |
| Modern novels, and translations by today's large AI models | The books are from the 19th century, and the machine translations are the free engine's own |
| The score as a probability | It is not one. It only puts the lines in order |

## Known limitations

- Planted mistakes are cruder than most real ones. Some also break the grammar, such as "der Bruder" turned into "der Schwester", which may make them easier to notice.
- The old translations hold mistakes of their own. They count as false alarms here.
- The Firefox models may have been trained on these very books, which are part of well-known public collections of translations. They may read an unpublished novel less well.
- *Jane Eyre* had been used to measure earlier versions, and its results were seen while bugs were fixed. The weights were not changed after that, but it is less untouched than the other held-out books.
- *Alice* appears in three published and four machine versions, so the held-out set has three works, not nine.
- Headings are marked by hand in three texts, the English *Christmas Carol* and both of *Jekyll and Hyde*. In a text file the program does not know "STAVE I", or a title with no number, as the start of a chapter.

## Books

The texts come from [Project Gutenberg](https://www.gutenberg.org), which gives them as free of copyright in the USA. Other countries have other rules, so check yours before you use them for anything else. They are downloaded on first use and are not part of this repository. `test/fixtures/evaluation/books.json` holds the number, the translator and the SHA-256 of each text, and the script stops when a text has changed.

| Book | Use | Translation | Gutenberg numbers |
|---|---|---|---|
| *The War of the Worlds* | development | French, Henry-D. Davray | 36, 60656 |
| *A Christmas Carol* | development | German, Julius Seybt | 46, 22465 |
| *Jane Eyre* | held-out | French, Madame Lesbazeilles-Souvestre, 1854 | 1260, 16235 |
| *Alice's Adventures in Wonderland* | held-out | French, Henri Bué, 1869 | 11, 55456 |
| | held-out | German, Antonie Zimmermann, 1869 | 11, 19778 |
| | held-out | Italian, Teodorico Pietrocòla-Rossetti, 1872 | 11, 28371 |
| | held-out | French, German, Italian and Spanish by the free engine | 11 |
| *The Strange Case of Dr. Jekyll and Mr. Hyde* | held-out | Spanish, Emilio Augusto Soulère, 1891 | 43, 62627 |

## Development and held-out

- **Development books** may be looked at line by line, and weights may be fitted on them. *The War of the Worlds* is one because the weights in `src/weights.js` were fitted on it.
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

The mistakes are of two groups. Thirteen kinds are the ones the weights were fitted on, although in another book. Four kinds were written later and never used for fitting: two names exchanged, "almost" or "perhaps" lost, a wrong measure of time, and two paragraphs in the wrong order.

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

This writes `sheet.csv` with up to 100 lines from the list and 100 others, mixed. The reader answers yes or no for each line and is not told which lines were listed. That is in `key.json`, which you keep. The reader should be able to read both languages well and should not have seen Readback's report.

```
node scripts/human.js count folder
```

This gives the share of listed lines that are really wrong, the share of the other lines that are wrong, and from both an estimate of how many of all wrong lines the list holds. Each comes with a range. Note who read it, when, and which book, and have part of the sheet read by a second person to see how far two readers agree.

To learn how much time the list saves, time the reader on the listed lines and on a few whole chapters of the same book.

## Conditions

- Weights: as in `src/weights.js` since the first version. List: 8% of the places (`LIST.share` in `src/run.js`).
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
