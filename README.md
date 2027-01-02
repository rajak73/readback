# Readback

Shows a novelist what the translation of their book really says, in their own language, and ranks the lines a native reader should check first.

> **It shows where to look. It does not prove that the rest is right.** Have a person who reads the language check the list before you publish.

Status: first version, 24 December 2026. Tested on old novels translated from English into French, German, Italian and Spanish, with mistakes that were put in on purpose.

## Use it

Open [the live page](https://rajak73.github.io/readback/), or `dist/readback.html` from a clone, in a browser and press **Show me an example**. That page alone finds lines that are missing, added, repeated or left untranslated, and wrong names. Your files stay in the browser.

The full version also reads the translation back into your language. It needs [Node 20 or newer](https://nodejs.org), and nothing else:

```
node src/cli.js                                  # the same page, with the reading back
node src/cli.js check book.docx translation.epub # makes report.html
node src/cli.js translate book.docx --to fr      # translates first, then checks
```

It reads .docx, .odt, .epub, .txt and .md. A Word file with tracked changes is read as if all of them were accepted. Comments and footnotes are left out. Results go into a folder next to your book, and a stopped job goes on where it was. `node src/cli.js clean folder` removes the work file it leaves there. A 500-page novel takes about ten minutes on a MacBook Air M1 and up to 2 GB of memory ([times](docs/EVALUATION.md#time-and-memory)).

### With a paid AI model

A good AI model finds far more of the small mistakes, and writes a much better translation than the free engine. Use your own key:

```
export ANTHROPIC_API_KEY=...
node src/cli.js check book.docx translation.epub --provider anthropic --judge
node src/cli.js translate book.docx --to fr --provider anthropic
```

In PowerShell on Windows the first line is `$env:ANTHROPIC_API_KEY = "..."`.

Other services that speak the common `chat/completions` form work with `--provider compatible --url ... --model ...` and `READBACK_API_KEY`. The address must start with `https://`, unless it is on your own computer. The provider bills you, and the text of your book goes to them.

The tool first shows how much text it would send and, for Claude models, about what that costs. It starts only with `--yes`. For *The War of the Worlds*, a novel of 60,000 words, it says about $2 for a check, and about $6 for a translation with its check. What the model uses to think comes on top and cannot be known beforehand. At the end you see what was really used.

Ctrl+C stops a job. If you stop it, or the connection or your credit ends, give the same command again: it goes on where it was, and lines that were answered are not sent and paid for twice.

## What you get

- **Lines to check:** the most doubtful first, each with your line, what the translation says in your language, and why it is on the list. Each carries a strong, a moderate or a weak sign. You mark it as fine or to fix, and can write a better wording and a comment. Everything an AI model reports and every break of your own word list is on it, however long that makes the list. If some lines could not be read back, the report says how many.
- **A sheet for a native reader:** only the doubtful lines, so a paid reader does not have to read the whole book. It is an Excel workbook. The reader answers in Excel or another spreadsheet program, and you load the filled-in sheet back into the report, as .xlsx or .csv.
- **Names:** every form each name takes in the translation.
- **The whole book:** side by side. Each line on the list can be seen where it stands.
- **The translation** as .epub and .txt, when it was made here, and a word list you can edit and use again with `--words`.

## How well it works

We put known mistakes into translations and counted how many were on the list of lines to check, which is about 8% of the lines. Nothing was tuned on the books below. [EVALUATION.md](docs/EVALUATION.md) has the method, all the counts, and what is not known.

| Mistake, free version | Published translations of 1854 to 1891 | *Alice* translated by the free engine |
|---|---|---|
| Passage missing, added, repeated, moved, wrong or left in English | 734 of 880 (83%) | 312 of 320 (98%) |
| Number or name changed | 137 of 220 (62%) | 76 of 80 (95%) |
| One small word changed, such as "not", an opposite, he or she, a noun or a measure of time, or two names exchanged | 230 of 760 (30%) | 161 of 280 (57%) |
| **All** | **1,101 of 1,860 (59%)** | **549 of 680 (81%)** |

- The published translations are *Jane Eyre*, *Alice* and *Jekyll and Hyde*, from English into French, German, Italian or Spanish.
- **Books not written in English do worse.** In a German novel put into French it found 63 of 255 (25%), and in a French one put into Spanish 69 of 170 (41%).
- **The free version misses most small changes of meaning.** It compares words, and does not understand the sentence. It does best with an exchanged name, number, hour or opposite, and worst with a lost "not" and a wrong noun.
- A free, literary translation gives many false alarms, because it says things in other words.
- **No person has checked the list against real mistakes yet.** Planted mistakes are cruder than many real ones, so expect fewer real mistakes to be found.
- A good AI model that reads every line finds more. In an earlier test on four chapters of *Jane Eyre*, put into French by an AI model, it found 78 of 78 planted mistakes and listed 3 other lines. The free version found 111 of 156 there in twice as many rounds, and listed 52 others. For that test a Claude model followed this tool's own instructions on text files. The connection to the paid service itself has been tested only against a stand-in server.
- The free engine's French is a draft, not a book. Of 60 lines taken at random from outside the list, an AI reader said 42 needed a fix.

`node scripts/evaluate.js book.txt traduction.txt --to fr` runs the test on a book of yours and its translation. Add `--from de` if it is not written in English.

## What it does not do

- It does not judge style, rhythm or jokes.
- French, Spanish, German and Italian have two words for "you". A reading back into English hides a wrong one.
- Bold, italics, pictures and footnotes are lost in the translation it makes.
- The checks for "not", opposites, "he" and "she", numbers in words, hours and days, colours, and names in another order need a book written in English.
- Between two languages that are not English, such as German and French, the free engine reads back through English. That takes twice as long and up to 3 GB of memory, adds mistakes of its own, and mixes up the two words for "you". In our test it found no more mistakes than the basic check, but you can read what the translation says.

## Your manuscript

The web page and the free engine send your text to nobody. A paid model gets it only after you name the provider and add `--yes`. [PRIVACY.md](docs/PRIVACY.md) says what is kept, where, and how to remove it. [SECURITY.md](docs/SECURITY.md) says what is protected, what is not, and how to report a problem.

## Rights

Use it only for a book whose translation rights are yours. A publisher or an earlier translator may hold them. Shops can have rules too: [Amazon KDP](https://kdp.amazon.com/en_US/help/topic/G200672390) counts a translation made by an AI tool as AI-generated content and asks you to say so.

## Work on it

`npm test` runs the tests. Four of them open the page in Chrome, and are left out if there is none. On Windows `npm test` needs Node 22 or newer. CI runs the tests on Linux and Windows with Node 20, 22 and 24. `npm run build` makes the page again. There are no packages to install. After a change to the checks, `node scripts/example.js` makes the example in the page again.

The page bundles `web/` and the files named at the top of `src/page.js`. After changing any of them, run `npm run build` and commit `dist/readback.html` with your change: CI checks that it matches the code.

The free engine is [Bergamot](https://github.com/browsermt/bergamot-translator) (MPL-2.0) with [Mozilla's translation models](https://github.com/mozilla/translations). Both are downloaded on first use from npm and Mozilla's storage, and are not part of this folder. A public service should host its own copy.
