# Privacy

What happens to your manuscript depends on how you run Readback. This page describes version 0.1.0 as tested on 2 January 2027.

| How you run it | Who receives your text | What stays behind |
|---|---|---|
| The web page | Nobody. The comparison runs in your browser | Your marks, without any words of the book, and the sheets you save |
| The local page (`node src/cli.js`) | Nobody | Your marks, as above. Nothing of your book is written to your disk |
| The command line, free engine | Nobody | A folder with the results, next to your book |
| The command line with a paid AI model | The provider you name | The same folder, and whatever the provider keeps |

Readback has no account, no analytics and no server of its own.

## The web page

Your files are read by the page in your browser and are not uploaded. GitHub hosts the page, so GitHub can see that your computer opened it.

When you mark a line as fine or to fix, the browser remembers the mark under the chapter and paragraph number and a short code. The code is calculated from the line, and the line itself is not stored. Marks stay until you clear this site's data in your browser. What you write about a line, a better wording or a comment, can quote the book. So the browser does not keep it, and the page asks before you close it with notes that are not saved. Marks made before 2 January 2027 were stored with the book's title and the first words of each line. They are replaced the next time you open that book's report on the new page.

The sheets you save hold the lines on the list, with the translation and your notes, as an Excel workbook without a password in your downloads folder. They stay there until you delete them. A filled-in sheet that you load is read in the browser and not uploaded.

## The free engine

The first time, Readback downloads the translation engine from npm and the language models from Mozilla's storage at Google. Those services see your internet address and which languages you chose. They do not see your text. After that, the free engine needs no connection.

## The results folder

| File | What it holds |
|---|---|
| `report.html` | The whole book and its translation, side by side |
| `work.jsonl` | Lines already translated or read back, and what a paid model said about each line, so that a stopped job can go on |
| `translation.epub`, `translation.txt`, `words.csv` | Only when Readback made the translation |

- These files are plain text, not encrypted. On macOS and Linux only your own account, and an administrator, can open them. On Windows they follow the rules of the folder they are in.
- **Nothing is deleted automatically**, also when a job is stopped halfway.
- `readback clean folder` removes `work.jsonl`. Delete the folder yourself when you no longer need the results.
- Deleting a file does not wipe the disk. Backups and synced folders may keep copies.
- Anyone you send `report.html` to has the whole book.

## The test scripts

- `scripts/evaluate.js` on a pair of your own writes nothing of your book to disk. With `--out` it writes counts only.
- `scripts/human.js sheet` writes up to 200 lines of your book with their translation into `sheet.xlsx`, for the reader you choose. That file and `key.json` can be opened only by you, and stay until you delete them.

## Paid AI models

Nothing is sent unless you name a provider with `--provider` and confirm with `--yes`. Without `--yes`, Readback only shows the address, roughly how much text it would send, and for Claude models about what that costs. This is worked out on your computer.

| Command | What is sent |
|---|---|
| `translate` | The whole book, its names, your style note, then each line with its translation |
| `check --judge` | Each line of the book with its translation |
| `check` without `--judge` | Nothing, unless the free engine lacks the language pair. Then the whole translation is sent to be read back |

What the provider does with your text, and for how long it keeps it, is set by the provider's terms. Read them before you send an unpublished book. For Anthropic, [its help page](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) said on 2 January 2027 that text sent this way is deleted within 30 days, with exceptions that it lists. An organisation that has agreed with Anthropic that nothing is kept can use the default model, `claude-opus-5-5`. The newer `claude-opus-5-6` may refuse its requests, because that model requires the text to be kept for 30 days.

If you stop a job with Ctrl+C, nothing more is sent. Up to four requests may be under way at that moment. The provider has their text, and may bill them.

Your key is read from the environment, sent only to the address you chose, and never written to a file.
