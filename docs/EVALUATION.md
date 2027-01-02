# Evaluation

How well Readback's list finds mistakes, how that was measured, and what is not known. Measured on 2 January 2027 with the free version: Firefox's translation models read the translation back, and no paid AI model was used.

## In short

- On five published translations in four languages, kept aside for this test, the list held **52% of the planted mistakes**. The list is about 8% of the places in a book.
- **Text that is missing, added, repeated, moved or left in English is mostly found. Small changes of meaning are mostly missed.** A lost "not", an opposite word, a swapped noun, two names exchanged or a wrong measure of time were each found there in about a quarter of the cases or fewer.
- Machine translations are easier: 68% were found. Here the engine that reads back belongs to the same family as the one that translated, so expect less with the output of another AI.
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
| *Jane Eyre*, French, 1854 | 7,716 | 611 of 1,190 | 51% (49 to 54) | 49% | 24% | 0.32 | 6.7% | 8% |
| *Alice*, French, 1869 | 1,301 | 85 of 170 | 50% (43 to 57) | 50% | 20% | 0.28 | 9.5% | 10% |
| *Alice*, German, 1869 | 1,112 | 88 of 170 | 52% (44 to 59) | 48% | 22% | 0.31 | 8.0% | 9% |
| *Alice*, Italian, 1872 | 1,353 | 89 of 160 | 56% (48 to 63) | 44% | 19% | 0.29 | 8.8% | 12% |
| *Jekyll and Hyde*, Spanish, 1891 | 967 | 100 of 170 | 59% (51 to 66) | 41% | 30% | 0.40 | 6.8% | 8% |
| **All five** | 12,449 | 973 of 1,860 | **52%** (50 to 55) | 48% | 23% | 0.32 | 7.4% | 9% |

Each book was spoiled five times, and the counts are added up. "Lines" are those of the book itself. *Jane Eyre* weighs most in the last row, having the most lines.

### Machine translations

The free engine translated *Alice* into each language, and then read its own translation back.

| Book | Lines | Found | Recall (95% range) | Miss rate | Precision | F1 | False positive rate | Text on the list |
|---|---|---|---|---|---|---|---|---|
| *Alice*, machine French | 1,395 | 127 of 170 | 75% (68 to 81) | 25% | 26% | 0.39 | 6.1% | 13% |
| *Alice*, machine German | 1,310 | 121 of 170 | 71% (64 to 77) | 29% | 28% | 0.40 | 6.0% | 14% |
| *Alice*, machine Italian | 1,395 | 103 of 170 | 61% (53 to 68) | 39% | 21% | 0.31 | 6.5% | 13% |
| *Alice*, machine Spanish | 1,396 | 111 of 170 | 65% (58 to 72) | 35% | 24% | 0.35 | 6.3% | 14% |
| **All four** | 5,496 | 462 of 680 | **68%** (64 to 71) | 32% | 25% | 0.36 | 6.2% | 14% |

### By language

| From English to | Books | Published translations | Machine translations of *Alice* |
|---|---|---|---|
| French | *Jane Eyre*, *Alice* | 696 of 1,360, 51% (49 to 54) | 127 of 170, 75% (68 to 81) |
| German | *Alice* | 88 of 170, 52% (44 to 59) | 121 of 170, 71% (64 to 77) |
| Italian | *Alice* | 89 of 160, 56% (48 to 63) | 103 of 170, 61% (53 to 68) |
| Spanish | *Jekyll and Hyde* | 100 of 170, 59% (51 to 66) | 111 of 170, 65% (58 to 72) |

On published translations the ranges overlap, so these numbers do not show that one language works better than another. On machine translations of the same book French does better than Italian, but one book is a hint and no proof. All of these are English originals, and no language outside these four was tested.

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
| sentence left out | 91 of 110, 83% | 39 of 40, 98% | 140 of 145, 97% |
| sentence said twice | 90 of 110, 82% | 37 of 40, 93% | 133 of 145, 92% |
| sentence added | 85 of 110, 77% | 36 of 40, 90% | 132 of 145, 91% |
| whole sentence wrong | 80 of 110, 73% | 39 of 40, 98% | 126 of 145, 87% |
| number changed | 76 of 110, 69% | 37 of 40, 93% | 122 of 145, 84% |
| half a sentence left out | 74 of 110, 67% | 38 of 40, 95% | 116 of 145, 80% |
| name changed | 59 of 110, 54% | 30 of 40, 75% | 103 of 145, 71% |
| opposite word | 30 of 110, 27% | 19 of 40, 48% | 74 of 145, 51% |
| he turned into she | 23 of 110, 21% | 11 of 40, 28% | 75 of 145, 52% |
| "not" lost | 15 of 110, 14% | 19 of 40, 48% | 56 of 145, 39% |
| one noun swapped | 6 of 110, 5% | 20 of 40, 50% | 13 of 145, 9% |

The kinds never used for fitting:

| Mistake | Published translations | Machine translations | Development books |
|---|---|---|---|
| two paragraphs in the wrong order | 101 of 110, 92% | 38 of 40, 95% | 143 of 145, 99% |
| wrong measure of time | 11 of 110, 10% | 11 of 40, 28% | 23 of 145, 16% |
| "almost" or "perhaps" lost | 8 of 110, 7% | 2 of 40, 5% | 19 of 145, 13% |
| two names exchanged | 7 of 100, 7% | 7 of 40, 18% | 12 of 145, 8% |

Found on published translations: 59% of the first group and 30% of the second. The second number misleads on its own, because it comes almost wholly from paragraphs in the wrong order. Without those it is 26 of 320, or 8%.

### The top of the list

The share of places that hold a planted mistake, among those listed first. "n/a" means that the list was shorter in at least one run.

| Book | First 10 | First 25 | First 50 | First 100 |
|---|---|---|---|---|
| *Jane Eyre*, French, 1854 | 100% | 88% | 70% | 51% |
| *Alice*, French, 1869 | 56% | 38% | 28% | 20% |
| *Alice*, German, 1869 | 44% | 36% | 32% | n/a |
| *Alice*, Italian, 1872 | 56% | 44% | 30% | 20% |
| *Jekyll and Hyde*, Spanish, 1891 | 68% | 48% | 42% | n/a |
| *Alice*, machine French | 98% | 82% | 50% | 29% |
| *Alice*, machine German | 98% | 72% | 49% | 29% |
| *Alice*, machine Italian | 66% | 62% | 33% | 23% |
| *Alice*, machine Spanish | 86% | 62% | 34% | 26% |

### How strong the sign is

The report gives each place on its list a strong, a moderate or a weak sign. A sign is strong when the score is above 0.6, and moderate above 0.3 (`GRADES` in `src/run.js`). What an AI model reports and what breaks your own word list is always strong. These are the places of each grade that hold a planted mistake:

| Sign | Published translations | Machine translations | Published translations, not read back | Development books |
|---|---|---|---|---|
| Strong | 939 of 2,629, 36% | 415 of 903, 46% | 829 of 1,903, 44% | 1,338 of 2,539, 53% |
| Moderate | 196 of 2,246, 9% | 68 of 601, 11% | 222 of 2,037, 11% | 348 of 1,783, 20% |
| Weak | 4 of 56, 7% | 60 of 694, 9% | 60 of 994, 6% | 190 of 2,125, 9% |

**Only the strong sign stands apart.** The limits were chosen on the development books, where a moderate sign held a mistake about twice as often as a weak one. In the held-out translations it is hardly better than a weak one. There the free wording of the old translators fills the list with strong and moderate signs, and few weak ones get on it. The limits were left as they were, since the held-out books are not for choosing them. **The shares say which places to read first. They are not the chance that a line of your book is wrong:** they depend on how many mistakes are planted, and real mistakes are less plain.

### Changes that are not mistakes

These lines were changed without changing what they say, in the published and the machine translations. Joining sentences, and joining or parting paragraphs, did not put more of them on the list. Making one sentence into two did: it put twice as many there.

| Change | Lines changed | Listed after it | Listed before it |
|---|---|---|---|
| two sentences joined | 150 | 12 (8%) | 18 (12%) |
| one sentence made into two | 150 | 29 (19%) | 14 (9%) |
| two paragraphs joined | 150 | 13 (9%) | 18 (12%) |
| one paragraph made into two | 150 | 17 (11%) | 21 (14%) |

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
| *The War of the Worlds*, French | 3,043 | 253 of 425 | 60% (55 to 64) | 40% | 26% | 0.36 | 8.0% | 8% |
| *A Christmas Carol*, German | 1,508 | 157 of 255 | 62% (55 to 67) | 38% | 31% | 0.41 | 6.6% | 10% |
| *Treasure Island*, Spanish | 3,423 | 267 of 510 | 52% (48 to 57) | 48% | 23% | 0.32 | 7.2% | 8% |
| *Dorian Gray*, chapters 1 to 10, German | 3,404 | 356 of 510 | 70% (66 to 74) | 30% | 32% | 0.44 | 5.7% | 11% |
| *The Call of the Wild*, Italian | 1,562 | 169 of 255 | 66% (60 to 72) | 34% | 33% | 0.44 | 6.0% | 9% |
| *A Christmas Carol*, machine French | 1,756 | 183 of 255 | 72% (66 to 77) | 28% | 30% | 0.43 | 5.8% | 15% |
| *The Call of the Wild*, machine Spanish | 1,671 | 190 of 255 | 75% (69 to 79) | 25% | 34% | 0.46 | 5.6% | 11% |
| **All seven** | 16,367 | 1,575 of 2,465 | **64%** (62 to 66) | 36% | 29% | 0.40 | 6.6% | 10% |

They are shown for completeness. Do not quote them as accuracy. The weights were fitted on these seven books. 73% of the thirteen fitted kinds are found in them, against 59% in the published translations kept aside.

## How the weights were chosen

The weights in `src/weights.js` say how much each sign counts, and so in which order places come on the list. Until 2 January 2027 they came from one book, *The War of the Worlds* in two French versions. They were fitted again on the seven development books, in four languages:

- `node scripts/evaluate.js --fit` plants mistakes in the seven books and fits the weights by logistic regression. Only the thirteen older kinds are used. Lines with one of the other four kinds are left out.
- For a fair comparison each work was measured with weights fitted on the other works only.
- The command compares with the weights that are in `src/weights.js`. For the "old" columns below, put back that file as it was in commit `f7a5fb7`.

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

**Better weights will not find many more.** The small mistakes that are missed mostly leave no sign at all. In the seven books, "he" turned into "she" gave a sign in 68 of 145 cases, and all 68 were on the list. Of the 77 without a sign, 7 were. (Counted once with the new weights. The script for it is not in this repository.) More would need new signs, or a model that reads each line.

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
- Checking a book once it was read back took 1 to 4 s for *Alice* and 24 s for *Jane Eyre* in these runs, two books at a time. Alone on the machine *Jane Eyre* takes 7 to 11 s.
- Memory use peaked between 1,084 and 1,476 MB, depending on the book.

How long a person waits, by the length of the book. Measured on 2 January 2027 on the same computer with nothing else heavy running, each time once, with the English text and the French translation of *Jane Eyre* cut to its first 9, 21 and 32 chapters. A page is taken as 300 words.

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

The mistakes are of two groups. Thirteen kinds are the ones the weights were fitted on, although in other books. Four kinds were written later and never used for fitting: two names exchanged, "almost" or "perhaps" lost, a wrong measure of time, and two paragraphs in the wrong order.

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

- Weights: as `--fit` gave them on 2 January 2027. List: 8% of the places (`LIST.share` in `src/run.js`).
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
