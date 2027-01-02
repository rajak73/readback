# Readback: Phase Zero audit

Audited 2 January 2027 at commit `39e6004` on `main`. Sections 1 to 8 describe that commit. Section 9 lists what has been fixed since.

Each finding is marked by how it was established:

- **Reproduced**: triggered with a small test input on this commit.
- **Read**: seen in the code, not triggered.

## Summary

The core is sound. It is about 1,200 lines of plain JavaScript with no packages to install, its alignment and scoring need no dictionary, and its README is unusually honest about limits. All 36 tests pass on Node 20, 22 and 24.

It is not ready to be sold. Six defects can make a report look more complete than it is, which is the one thing this product promises not to do:

1. Word files with tracked deletions can lose whole paragraphs without a message.
2. Problems found by the paid AI model are dropped once the list is full, and the report does not say so.
3. Word-list violations are detected, but on their own they do not get onto the list.
4. When the reading back fails for some lines, the report does not say so.
5. Books whose chapter counts match by chance can be paired chapter by chapter with the wrong chapters.
6. If a translation worker stops, the job hangs forever.

These should be fixed before any interface work, because a better interface would only present the wrong results more convincingly.

## 1. Current architecture

```
web/app.js  (page and report) ──┐
                                ├─ src/run.js ── src/align.js ── src/lexicon.js
src/cli.js  (CLI, local server)─┘      │              └───────── src/words.js
   │                                   └─ src/checks.js ── src/weights.js
   ├─ src/book.js ── src/zip.js        reads .docx .odt .epub .txt .md, writes .epub
   ├─ src/engine-local.js              Bergamot and Mozilla models, in worker threads
   ├─ src/engine-llm.js                Anthropic, or any chat/completions service
   └─ src/page.js                      bundles web/ and src/ into one HTML file
```

How a check runs: read both files, split into chapters, paragraphs and sentences, read the translation back (optional), align, collect signs for each line, turn them into a score, and list the top lines.

Three ways to run it share the same comparison code:

| Mode | Reads the translation back | Where the manuscript goes |
|---|---|---|
| Static page (`dist/readback.html`, GitHub Pages) | No | Stays in the browser |
| CLI or local page, free engine | Yes, English pairs only | Stays on the computer |
| CLI with `--provider` | Yes, and can judge each line | To the provider, after `--yes` |

Design choices worth keeping: no dependencies, one comparison path for all modes, provider objects behind one interface, a strict content security policy, host and origin checks on the local server, and a pinned SHA-256 for the engine download.

## 2. Existing functionality

| Capability | State |
|---|---|
| Read .docx, .odt, .epub, .txt, .md | Works, with the gaps in section 3 |
| Chapter, paragraph and sentence alignment | Works; see finding 5 |
| Missing, added, repeated, untranslated lines | Works, strongest area |
| Names, numbers, "not", opposites, he/she | Works; the last three need an English original and a reading back |
| Word list (`--words`) | Detected, but not listed; finding 3 |
| Report with marks, names table, side-by-side view | Works |
| Sheet for a native reader (CSV) | Works, but leaves out the reading back and has no import |
| Resume after a stop | Works for translation and reading back, not for the AI judge |
| Cancel | Closing the tab stops a local-server check. There is no Cancel button |
| Progress | Works in all modes |
| Non-English pairs with the free engine | Not supported (issue #8) |

## 3. Critical defects

### Results that mislead

| # | Finding | Evidence | Where |
|---|---|---|---|
| 1 | **Tracked deletions in Word remove kept text.** When a deleted paragraph mark is stored as a self-closing `<w:del/>`, everything up to the next `</w:del>` is removed. | Reproduced: a file with four kept paragraphs was read as one. | `src/book.js:111` |
| 2 | **AI findings are cut off.** The list holds 8% of the lines, or 20 if that is more. Problems beyond that are dropped without a message. | Reproduced: the judge reported 60 problems, the list showed 20. | `src/run.js:75` |
| 3 | **Word-list violations are not listed.** The `term` sign has no weight, so the score stays under the floor. `leftover`, `numberLost` and `partAdded` have no weight either. | Reproduced: 8 violations found, 0 listed. | `src/checks.js:156`, `src/weights.js` |
| 4 | **Failed reading back is hidden.** A line with an empty reading back is scored as if the translation said nothing. | Reproduced: 90 of 180 lines failed. The report gave no count, and one failed line was explained as a lost "not". | `src/run.js:29` |
| 5 | **Chapters are paired by position when the counts are equal.** An added preface plus a missing last chapter shifts every pair. Without a reading back, unequal counts also go wrong, because two chapters of one novel share so many words. | Reproduced on *Jane Eyre*: 0 of 38 chapters paired correctly. More cases in section 9. | `src/align.js:131` |
| 6 | **A tracked move is read twice**, at its old and its new place. | Reproduced. | `src/book.js:111` |
| 7 | **Text inside a text box cuts off the rest of its paragraph.** | Reproduced: "After box." was lost. | `src/book.js:111` |
| 8 | **UTF-16 text files are read as noise** instead of being refused or decoded. | Reproduced. | `src/book.js:130` |

### Jobs that fail badly

| # | Finding | Evidence | Where |
|---|---|---|---|
| 9 | **A worker that exits hangs the job.** Only `error` is handled, not `exit`. | Reproduced: still waiting when stopped after 10 seconds. An earlier run waited over 90. | `src/engine-local.js:79` |
| 10 | **The local server does not recover from a dead worker.** It keeps the broken engine. | Reproduced: the first check reported the error, the second never answered. | `src/cli.js:127` |
| 11 | **The AI judge is not resumable.** | Reproduced: running one job twice sent all 180 pairs twice. The user pays again. | `src/run.js:54` |
| 12 | **Provider calls have no timeout and cannot be cancelled.** | Reproduced: no abort signal is passed. | `src/engine-llm.js:8` |
| 13 | **Malformed provider answers surface as code errors**, such as `Cannot read properties of undefined (reading 'filter')`. | Reproduced. | `src/engine-llm.js:10` |
| 14 | **A port already in use prints a stack trace.** | Reproduced. | `src/cli.js:134` |

## 4. Security and privacy risks

| Risk | Severity | Evidence |
|---|---|---|
| **A small crafted file can freeze the reader.** Unclosed tags make the text patterns take quadratic time. An EPUB page of 160 KB took 37 seconds; one of 320 KB took 109 seconds. Word and ODT files are affected too. | High for any hosted version, medium locally | Reproduced: `src/book.js:76`, `:111`, `:122` |
| **The unpacking limit is per entry, not per file.** A 19 KB EPUB that lists one page 15 times was accepted and became 300 MB of text. | High for any hosted version, medium locally | Reproduced: `src/zip.js:4`, `src/book.js:99` |
| **The manuscript stays on disk.** `work.jsonl` keeps every translated and read-back line in plain text, and `report.html` holds the whole book. Both are created with open read permission, and nothing removes them or mentions it. | Medium | Reproduced: file mode 0644 |
| **The browser keeps pieces of the manuscript.** Each mark is stored under a key with the first 40 characters of the line, plus the book title. On GitHub Pages every other project page under the same address can read them. | Medium | Read: `web/app.js:26`, `:40` |
| **`--url` with `http://` sends the key and the book unencrypted**, and `--provider anthropic --url` sends the Anthropic key to any address given. | Medium | Reproduced: `src/engine-llm.js:57` |
| **Model files have no pinned hash.** The expected hash comes from the same server as the file, and is skipped if absent. | Low | Read: `src/engine-local.js:55` |
| **Provider error text is shown unfiltered.** A server that repeats the key would have it printed. | Low | Reproduced |
| **Document text running as code in reports** | No issue found | Existing test passes |
| **Path traversal** | No issue found | Archive entries are never written to disk |
| **Other websites calling the local server** | No issue found | Host and origin are checked, and tested |

Repository settings: `main` has no branch protection, and GitHub Actions are pinned to version tags, not commits. Workflow permissions are read-only by default, and secret scanning is on.

Licences: GitHub reports MPL-2.0 for the engine and for Mozilla's translations repository. Today the user's computer downloads both, and Readback changes one line of the engine's worker file after the download. Shipping them inside a commercial package would mean distributing a modified MPL file, so this needs a proper licence review first. The last push to the engine repository was in May 2024, and Mozilla's older models repository is archived.

## 5. Product limitations

**What an author meets today**

- The full version needs Node and a terminal. Most authors will only ever use the static page, which cannot read the translation back.
- The start page explains what is checked and that files stay in the browser. It does not explain how long results are kept, and the modes are described in one paragraph of small text.
- There is no Cancel button, and no stated size limit.
- Borders of inputs and buttons have a contrast of 1.4 to 1 (1.5 in dark mode). The accessibility guideline for controls is 3 to 1. Text contrast passes, from 5.5 to 1 upward.

**What a reviewer meets**

- The marks are "fine" and "needs fixing". There are no comments or suggested wording in the report, and a filled-in sheet cannot be loaded back.
- Findings are not graded. The report only counts lines with "a strong sign of a mistake" (score above 0.6).
- Headings are recognised by Word's built-in styles in five languages. A book that uses its own style, such as "ChapterTitle", becomes one long chapter unless the titles themselves look like "Chapter 1".

**Languages**

- The page offers six languages. Accuracy has been measured on English to French only.

## 6. Benchmark limitations

The README's second row was repeated on this commit: the whole of *Jane Eyre* against its published French translation of 1854, with 20 planted mistakes of each of 13 kinds.

| | README | This audit |
|---|---|---|
| Planted mistakes on the list | 139 of 260 | 142 of 260 (55%) |
| Lines on the list with no planted mistake | 429 of 623 | 423 of 622 |

The README's claim holds. By kind:

| Found well | Found partly | Hardly found |
|---|---|---|
| Paragraph left out, 19 of 20 | Number changed, 13 | "Not" lost, 1 |
| Left in English, 19 | Whole sentence wrong, 13 | One noun swapped, 1 |
| Sentence left out, 17 | Name changed, 10 | |
| Sentence said twice, 15 | Half a sentence left out, 8 | |
| Sentence added, 14 | He turned into she, 6 | |
| | Opposite word, 6 | |

**The score is a risk score, not a probability.** It ranks lines in the right order, but its value is too high for this book:

| Score | Lines | With a planted mistake |
|---|---|---|
| 0.01 to 0.1 | 6,392 | 99 (2%) |
| 0.1 to 0.3 | 708 | 42 (6%) |
| 0.3 to 0.6 | 296 | 53 (18%) |
| 0.6 to 0.9 | 242 | 74 (31%) |
| 0.9 to 1 | 141 | 77 (55%) |

With no mistakes planted, 233 of 7,716 lines in this published translation still score above 0.6, which the report calls "a strong sign of a mistake". Some may be real mistakes or free translation. Nobody has checked them, so the true rate of false alarms is not known.

Why these numbers cannot carry a public accuracy claim yet:

1. **The same script planted the mistakes for tuning and for testing.** *Jane Eyre* was not used for tuning, but the kinds of mistakes and the way they are made are identical.
2. **Only one language pair and one direction** were tested. `measure.js` has French to English built in.
3. **Only one of the four README rows can be repeated from public files.** The two AI rows used a translation that is not included. The first row needs a machine translation the reader must make, and the steps are not written down.
4. **The weights cannot be reproduced.** The script that fitted them is not in the repository.
5. **The last README row did not use the product's own path.** A model followed the instructions on text files. The README says so.
6. **No real mistakes marked by a person** have been used. Real-world precision, recall and reviewer time saved are not established.

## 7. Prioritized recommendations

The order differs from the roadmap in one way: the defects that mislead come before the interface.

**Step 1. Make every report truthful** (small fixes, one test each)

1. Read tracked deletions, moves and text boxes correctly (1, 6, 7), and decode UTF-16 (8).
2. Never drop an AI finding or a word-list violation silently (2, 3).
3. Report how many lines had no reading back, and do not score them as wrong (4).
4. Always align chapters by content (5). Check with the benchmark that nothing else changes.
5. End a job with an error when a worker exits, and start a new engine for the next check (9, 10).

**Step 2. Make it safe for an unpublished manuscript**

1. Put a total limit on unpacked size, and replace the quadratic patterns.
2. Store marks without manuscript text.
3. Create private files (mode 0600), say what is kept, and add a command that removes it.
4. Refuse `http://` providers, except on this computer.
5. Write `docs/SECURITY.md` and `docs/PRIVACY.md` from the tested behaviour.

**Step 3. Evaluation before tuning**

1. Build `scripts/evaluate.js` with separate development and held-out sets, precision, recall, F1 and top-K, for each kind of mistake and language pair.
2. Add mistakes that `plant.js` does not make, and legitimate paraphrases.
3. Only then adjust weights, and grade findings as strong, moderate or low.

**Step 4. Author and reviewer experience**: clear modes, Cancel, size limits, visible controls, graded findings, comments and suggested wording, and a sheet that can be loaded back.

**Step 5. Provider work**: timeouts, cancellation, a resumable judge, clear errors, a cost estimate, and a check of the default model name against current documentation.

**Step 6. Reach**: pivoting through English (issue #8), measured performance at 100, 300 and 500 pages, CI on Windows and on Node 20 and 24, and branch protection.

**Needs people, not code**: native readers to mark real translations, interviews with authors, publishers and agencies, and paid pilots. Until then, demand, price and real-world accuracy are hypotheses.

## 8. Baseline test results

Measured on a MacBook Air M1 with 8 GB of memory that was also running other programs, so treat times as upper bounds.

| Check | Result |
|---|---|
| `npm test`, Node 20.20.2 | 36 passed, 0 failed |
| `npm test`, Node 22.23.1 | 36 passed, 0 failed, 12.5 s |
| `npm test`, Node 24.11.1 | 36 passed, 0 failed |
| `npm run build` | Output identical to the committed `dist/readback.html` (405 KB) |
| CI on `main` at this commit | Passed (Ubuntu, Node 22 only) |
| Free engine, first use | 41 MB on disk; translated two test sentences correctly |
| Whole novel, free engine: 188,000 words, 8,762 lines read back | 21 minutes to read back, with other heavy work running. The README's "roughly ten minutes" was not tested on an idle machine |
| Matching and checking the same novel | About 2 minutes, same conditions |
| Peak memory for that run, 4 workers | 1.1 GB |

Not covered by the current tests: the CLI as a whole, the local server's `/check` route, the real translation engine, the page in a browser, damaged documents beyond one case, and worker failure.

Not checked in this phase: a live call to a paid provider (no key was used), Windows, Firefox and Safari, and screen readers.

## 9. Fixed since the audit

### Reports that mislead, and jobs that hang

The six defects in the summary are fixed, each with a test that failed before the change. Nothing about the weights or the scoring of ordinary lines was changed.

| Defect | What happens now |
|---|---|
| Tracked deletions (1) | A self-closing deletion mark removes no text |
| AI findings cut off (2) | Every problem the model reports is listed. The 8% limit applies only to Readback's own guesses, so missing paragraphs are not pushed out either |
| Word list (3) | Every line that breaks the word list is listed, with its reason. `leftover`, `numberLost` and `partAdded` still have no weight; they wait for the evaluation in step 3 |
| Reading back failed (4) | The report and the command line say how many lines failed. Those lines are checked by names, figures and length only, and are not called wrong for having no reading back |
| Chapter pairing (5) | Chapters keep their places only if each is most like the one in its own place. Otherwise they are matched by content |
| Worker stops (6), with findings 9 and 10 | The job ends with an error, all threads are closed, and the local page starts a new engine for the next check |

Chapter pairing was measured on the whole of *Jane Eyre* (38 chapters) and its French translation of 1854, without a reading back, on the first pass:

| Case | Before | After |
|---|---|---|
| As published | 38 of 38 | 38 of 38 |
| Preface added, last chapter missing | 0 of 38 | 38 of 38 |
| Preface added, 10th missing | 28 of 38 | 36 of 38 |
| Preface added | 37 of 39 | 39 of 39 |
| 10th missing | 33 of 37 | 35 of 37 |
| 10th and 20th missing | 36 of 36 | 36 of 36 |
| 5th missing, 30th split in two | 13 of 38 | 38 of 38 |

This is one book in one language pair.

The benchmark in section 6 was run again on the fixed code with the same planted mistakes and the same reading back. Every number is the same: 142 of 260 found, 423 of 622 listed lines without a planted mistake, and the same count in every score band. The fixes did not change how ordinary lines are judged.

### Security and privacy

Every risk in section 4 that was reproduced is fixed, each with a test.

| Risk | What happens now |
|---|---|
| Small files that freeze the reader | Tags are read in one pass. Before, fourteen kinds of hostile input took about four times as long when doubled. One of them, a long run of dots, was in sentence splitting and had been missed by the audit. An EPUB page with 200,000 open comments, more than twice the largest in section 4, is read in well under a second |
| Unpacking limit per entry | One limit of 200 MB for everything read from a file, and 20 million letters of text in a book |
| Results readable by others | Files are created for the owner only, and files from earlier runs are closed on the next run. `clean` removes the work file, and only if Readback made it |
| Manuscript text in the browser | Marks are kept under a code. Marks from before are moved over and their text removed |
| Unencrypted providers | `http://` is refused, except on this computer. Redirects are not followed |
| Keys in error messages | Replaced before the message is shown |
| Model files without a pinned hash | Not fixed. Mozilla publishes a hash for 112 main model files and for none of the 228 smaller files beside them. `docs/SECURITY.md` says so |

The new reader was compared with the old one on two EPUB and two text editions of *Jane Eyre*, the same books as Word and ODT files, 150,000 random lines and 16,000 random documents. The results were the same in every case, so the accuracy numbers above still hold.

### Evaluation

Step 3 of section 7 is done. [EVALUATION.md](EVALUATION.md) has the method and the results.

| Gap in section 6 | What there is now |
|---|---|
| The same script made the mistakes for tuning and testing (1) | Development and held-out books, kept apart by a test. Four kinds of mistake and 53 hand-written cases that were never used for tuning. Apart from paragraphs in the wrong order, the new kinds are hardly found: 26 of 320 |
| One language pair (2) | English to French, German, Italian and Spanish. Other originals are still not tested |
| Rows that cannot be repeated (3) | Every number in the README's table can be repeated from public texts. The earlier test with an AI model, which the README tells of below the table, still cannot |
| Fitting script missing (4) | `node scripts/evaluate.js --fit`. The weights were fitted again on seven development books and `leftover` and `numberLost` have a weight now. They put more right places at the top of the list and find about as many mistakes as before. EVALUATION.md has the rule they had to pass and what got worse |
| No mistakes marked by a person (6) | `scripts/human.js` prepares a blind sheet and counts it. Nobody has filled one in, so real accuracy and time saved are still not established |

`scripts/evaluate.js` replaces `scripts/measure.js`. With the same mistakes on *Jane Eyre* it counts 143 of 260, where the old script counted 142. It uses the program's own list and the exact place of each mistake, and the old script matched texts.

The evaluation also showed two things to fix:

- **Chapter headings in text files.** *Fixed on 2 January 2027.* "Erstes Kapitel" was not seen as a heading, so a German book became one chapter. A numbered title that ends in a question mark was missed too, and so was a number with its title on the next line. "IL" in capitals at the start of a French line, and initials such as "L. Uhland.", were taken for Roman numerals. The numbers are below.
- **Matching is slow.** *Fixed on 2 January 2027.* On an 8 GB MacBook Air M1, *Jane Eyre* took 197 s to check once it had been read back. Most of it was the matching, and the table of names split the whole book into words again for every name. The numbers are at the end of this section.

**Chapter headings, before and after the fix.** A text file does not mark its headings, so the program has to recognise them. This was tried on 66 novels picked at random from Project Gutenberg, in the six languages of the page. The headings marked in the web version of each book were taken as the right answer. The rules were written with 33 of the books. These are the other 33:

| | Before | After |
|---|---|---|
| Headings found | 681 of 862, 79% | 731 of 862, 85% |
| In the German books alone | 17 of 111 | 67 of 111 |
| Other lines taken for headings | 11 | 6 |

After a first count on these 33 books one rule was narrowed, because it took "CHAPTER PAGE", at the head of a list of contents, for a heading. Of the 131 headings still missed, 61 are short sections marked "(I)" and so on in one novel, and 69 have no number at all. A title with no number is only found where the file marks it, as .epub, .docx, .odt and Markdown files do.

A missed heading costs far more than a title. This is the offline check of two whole books, before and after:

| Two text files | Lines with no partner before | After |
|---|---|---|
| *Treasure Island*, English and Spanish (Gutenberg 120 and 45438) | 5,797 of 6,603 | 376 of 3,643 |
| *The Picture of Dorian Gray*, English and German (174 and 44238) | 11,684 of 11,910 | 33 of 5,801 |

The published results on the held-out books are the same as before. *The War of the Worlds*, a development book, was measured again, since a printer's notice that began with "IL" no longer counts as one of its chapters. The script that compared the headings is not part of this repository.

**Matching, before and after the fix.** The time of the whole check once the text has been read back, or without reading back where it says offline. One book at a time on the same machine:

| Book | Before | After |
|---|---|---|
| *Jane Eyre*, French, 7,716 lines | 104 s | 7 and 11 s, run twice |
| *The Picture of Dorian Gray*, German, 5,801 lines, offline | 75.5 s | 6.3 s |
| *Alice*, German, 1,112 lines | 8.6 s | 1.7 s |
| *Alice*, Italian, offline, the first 600 paragraphs as one chapter, matching only | 19.5 s | 2.2 s |

The result is the same to the last digit. Nine pairs of books were checked with the old and the new code, seven with their saved readings and eight offline, and the complete output was compared by its SHA-256: 15 checks, no difference. The saving comes from looking up once which words two passages share, where it was done up to twenty times, and from dropping a way of matching as soon as it cannot win.

**A crash found on the way, and fixed.** The offline check stopped with "r.slice is not a function" when a book had the word "constructor" in it, which is an ordinary word in English, Spanish and Portuguese. JavaScript keeps a function under that name in every plain table.

### Author and reviewer experience

Step 4 of section 7. The page was good enough to build on, so it was extended and not written again.

| Gap in section 5 | What there is now |
|---|---|
| Modes that are easy to confuse | The start page names the check it makes, what that finds, what it misses, and where the files go. A report of the basic check says so in its first line. An AI model is still started on the command line only, where the program asks before it sends the book |
| No Cancel button | Cancel stops the work in the browser, and on the local page also in the program behind it. A browser that cannot start a worker shows no button, because the page is busy then and could not hear it |
| No stated size limit | A file of the wrong type, an empty one, or more than 100 MB together is refused when it is chosen, with a reason and what to do |
| Borders of controls at 1.4 to 1 | At least 3.5 to 1, light and dark |
| No grades | Strong, moderate or weak for each place. [EVALUATION.md](EVALUATION.md#how-strong-the-sign-is) says how often each held a mistake |
| No comments or better wording | Both can be written for each place. The browser does not keep them, because they can quote the book. The page asks before it is closed with notes that are not saved |
| The sheet left out the reading back, and could not be loaded again | It has the reading back and the grade, and the filled-in sheet is loaded into the report. Semicolons, tabs, UTF-16 and the old code pages of Windows and the Mac are read too. One from another book is refused |
| Finding one kind of mistake | The list can be narrowed to one kind of sign and to one chapter, and each line can be seen where it stands in the book |

Cancel on the local page had a second half. The program behind it still finishes the lines it has begun, which took about 7 seconds in a try, and until then it turned a new check away as if another book were being checked. Now the new check waits for that.

`test/page.test.js` tries the page in a real Chrome, on a screen for a computer and one for a phone. It also checks that every control has a name and that nothing is wider than a phone.

Not established: no author and no native reader has worked with the page yet, and it was not tried with a screen reader, in Firefox or in Safari. The sheets were tested with files made for the test, and not with Excel itself. An Excel set to French or German can open a file with commas in a single column. So the sheet is a real workbook now, see [below](#the-readers-sheet-as-an-excel-workbook).

### Paid AI models

Findings 11 to 14 are fixed. Looking at them showed four more problems, which are fixed too.

| Before | Now |
|---|---|
| A second run sent every pair to the judge again (11) | Each answer is kept as it comes in. Only pairs without an answer are sent |
| A paid translation that stopped was paid for again in full. The model made a new word list, often a little different, and the finished paragraphs belonged to the old one. In a try, 800 of 1,201 paragraphs were done and the second run sent all 1,201 | The word list is kept too. The second run sent the other 401 |
| After one failed request the rest of the step was still sent, and the answers were thrown away. In a try, 26 more requests followed the failure | Nothing new is sent after a failure. What was under way is kept |
| No time limit and no way to cancel (12) | 290 seconds for a request. What took longer is asked for once more, in two halves. Ctrl+C ends requests and waits at once. Work that came back is kept, with the free engine too |
| Code errors for odd answers (13) | Plain messages, with what the service itself said. An odd answer is asked for only once more, since it may be billed |
| A note from the judge that could not be read counted as "nothing wrong" | The lines are asked again, and then shown as not answered |
| A stack trace for a port in use (14) | One line that says what to do. A port that is not a number is named too |
| The size shown before a check was about a third too low, and no price was given | Within 7% of what was sent for five novels, and a price for Claude models |

**The size and the price.** The size is that of the text and the instructions. It is turned into tokens with the figure in the provider's documentation, 2.5 million letters to a million tokens. That step could not be checked without a key. The model's thinking is billed and is not in the estimate. The prices are written in `src/cost.js` with the day they were looked up, so they have to be looked up again from time to time.

**The default model.** `claude-opus-5-5` was checked against the documentation on 2 January 2027. It is still offered. The newest model of that kind, `claude-opus-5-6`, has the same price, and is refused for organisations that have agreed that nothing is kept. The default was left as it is, because there is no measurement that speaks for a change. Both can be chosen with `--model`.

Not established: no request has been made to a real paid service, as no key was used. The tests use a stand-in on the same computer. How long a real answer takes, and how much a model thinks for a novel, is not known.

### Word, OpenDocument and text files

Findings 6 to 8 are fixed. Trying real files showed seven more problems, which are fixed too.

| Before | Now |
|---|---|
| A tracked move was read at its old and its new place (6) | Only at the new one |
| A text box cut off the rest of its paragraph, and its text was read twice (7). In `.odt` files it cut off the rest too | The paragraph is whole. What is in the box comes after it, once |
| UTF-16 text was read as noise (8) | It is read, with or without a mark at its start. A file that is no text is refused |
| The place of a floating picture was read as part of the book, as in "1882747-10460900Lorem ipsum" | Only the text of a Word file is read |
| The name and description of a picture in `.odt` were read as part of the sentence around it | Left out |
| A tracked deletion from one paragraph into the next left two pieces, "He went" and "away." | They are joined, as in Word once the change is accepted |
| A paragraph whose heading style was taken away in a tracked change still began a chapter | It does not |
| Line breaks between the elements of a Word file put spaces inside words, as in "Cons ectet ur" | No spaces are added |
| `--words` read only UTF-8. From Excel on Windows, "château" became noise, and every line with it was listed | The same encodings are read as for a book |

**Tried on real files.** 226 Word files and 241 OpenDocument files from the public tests of Pandoc, Apache POI and LibreOffice were read, and every letter and digit was compared with what a separate XML reader finds. Empty files count as right when nothing is found.

| | Files compared | Every letter right before | Now |
|---|---|---|---|
| Word | 209 | 187 | 198 |
| OpenDocument | 239 | 229 | 235 |

No file got worse, and no Word or OpenDocument file has a letter too many now. In the files that are not right, a heading or a number alone has no text after it, and is left out as before. The 18 novels of the evaluation are read exactly as before. So are the numbers in [EVALUATION.md](EVALUATION.md), which come from plain text files.

A document with parts missing is now refused with a message. Before, it was read in part without one.

Not established: no manuscript of a real author with tracked changes was tried. A Word file that stores its text under other names than `w:`, which Word itself does not do, is reported as having no text.

All 14 findings of section 3 are now closed.

### Reach: Windows, other versions of Node, and long books

| Before | Now |
|---|---|
| CI ran on Linux with Node 22 only | Every pull request runs all tests on Linux and Windows with Node 20, 22 and 24, the browser tests too. The result is one check, `test` |
| On Windows, Git changed the line endings of the files the page is built from, so the page came out different from the committed one | `.gitattributes` keeps them as they are |
| Tests named the program and Chrome by paths that do not fit Windows | They find both |
| After a check the program showed `readback clean My Novel-fr`. That failed twice over: the README starts the program with `node src/cli.js`, and a name with a space needs quotes | It shows the command as it has to be typed. A test runs what was shown, on Linux and on Windows |
| How long a book takes was known only roughly | Measured at 100, 300 and 500 pages, see [Time and memory](EVALUATION.md#time-and-memory). 500 pages take 10 min 19 s, as the README said. Nothing had to be made faster |

**Tried once by hand, and not part of CI:** the real free engine on Windows Server, with Node 20 and 24, in a folder with spaces and accents in its name. It was downloaded, read three lines back, listed the one that had lost its "not", went on from its work file, translated, and cleaned up. CI itself uses a stand-in, so that a test does not depend on a download.

One test is left out on Windows: stopping a paid check with Ctrl+C, because a test cannot send that signal there. Nobody has tried Ctrl+C by hand on Windows.

### Pairs without English

| Before | Now |
|---|---|
| The free engine and the local page refused every pair without English (issue #8) | They read back through English. All of Mozilla's 108 models start or end in English, and 50 languages have one in each direction |
| A language without a model was noticed after the first downloads | All models of a pair are looked up before anything is downloaded, and the message names the one that is missing |
| Every worker kept each model it had used. Translating a German book into French and reading it back took 4.9 GB | Models that are no longer needed are let go: 3.0 GB. This helps books from English too |
| In a German book every noun was taken for a name, because German writes them with a capital. Of 250 places listed in *Dorian Gray*, 155 had a name sign, such as “The name “Tränen” is not in the translation” | A word counts as a name when there is hardly ever an article or the like before it. 86 places have a name sign, and the table of names holds names. A strong sign held a planted mistake in 57% of the cases on the development books, and in 50% before |

A paid model used to read such pairs back itself. Now the free engine does it first, as it always did for pairs with English, and the paid model only where Mozilla has no model.

The counts on the five published English development books, without the reading back, are the same before and after this change, every one of them.

**It does not work as well as for books in English.** See [Originals that are not in English](EVALUATION.md#originals-that-are-not-in-english): 25% and 41% of the planted mistakes on two books kept aside, and no more with the reading back than without it.

With this all of step 6 is done.

### Small mistakes

The weights were no longer the limit: most small mistakes that were missed had left no sign. So signs were added, in `src/watch.js`. It learns from the book itself which words of the translation stand for a number, an hour, a colour or a side, and it compares the order of names.

| Before | Now |
|---|---|
| A number, an opposite, an hour or a colour was compared only in the reading back, if at all | The translation itself is compared too, so the basic check in the browser finds them. The report names the word: “Your line says “eight”. The translation has “quatre”, which stands for “four” elsewhere in the book.” |
| Two names that changed places left no sign | They do |
| A wrong word and the free wording of a translator looked the same | An exchange that comes often in a book gives no sign. In Italian and Spanish, which often leave out "she", this removed almost all false alarms about "he" and "she" |
| `--fit` could only fit all weights again | `--fit --keep` fits only the signs that have none yet |

On the books kept aside 59% of the planted mistakes are found in published translations, and 52% before. Without the reading back it is 56% and 49%, and in machine translations 81% and 68%. What got worse, and why these numbers flatter the new signs a little, is under [New signs for small mistakes](EVALUATION.md#new-signs-for-small-mistakes). Nothing changed for books that are not in English.

Still mostly missed: a lost "not" in a published translation, "he" turned into "she", a wrong noun, and a lost "almost" or "perhaps". These need a reader, or a model that reads each line.

### The reader's sheet as an Excel workbook

| Before | Now |
|---|---|
| The sheet was a CSV file. An Excel set to French or German could show it all in one column, and the page explained a way around that | It is an .xlsx workbook, which has real columns whatever the language of Excel. The columns have widths, the headings stay in view, and the answer has a list with yes and no |
| A line that starts with "-" or "=" got an apostrophe in front, which the reader saw | The line is shown as it is. All cells with text are stored as text, so none is a formula |
| A reader's sheet could be loaded as CSV only | It is loaded as .xlsx or .csv, also with a title above the headings or with a sheet of the reader's own in front. Sheets saved before this change can still be loaded |
| `scripts/human.js` wrote `sheet.csv` | It writes `sheet.xlsx`, and counts either |

"Save my review" gives a workbook too. Nobody can save a CSV file from the page any more, but every spreadsheet program can make one from the workbook.

The code for it is `src/workbook.js`. No package was added, and .xlsx files are zip files, which Readback could already read and write.

What was tried:

- Microsoft's Open XML SDK found no error in two workbooks written here, for Office 2010, 2019 and 365.
- LibreOffice and openpyxl showed every text as it was written. A sheet filled in and saved with each of them, in LibreOffice also in its other .xlsx format and as CSV with commas, semicolons and tabs, came back with all 47 answers.
- 722 workbooks from the tests of Apache POI and LibreOffice were read, some of them damaged on purpose. In the 676 that openpyxl reads in full too, 139,643 cells were compared and none differed. At most 5,000 cells of a sheet were compared. 23 were refused: 12 are locked with a password or are no whole zip files, 8 are damaged in another way, and 3 have "\\" where the names in a zip file should have "/".
- LibreOffice showed only the first line of each long text, because it does not set the height of the rows itself. So the heights are written into the file. With a font as wide as Calibri nothing was cut in 655 rows of real English and French. The rows are about 45% higher than they need to be. In Chinese, 3 of 60 rows were lower than LibreOffice would make them, by 3 points.
- Files made to keep the reader busy took less than half a second each.

Not established: **Excel itself, Numbers and Google Sheets were not tried.** Neither Excel nor Numbers is on the computer used here. No native reader has filled in a sheet yet.
