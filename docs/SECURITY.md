# Security

## Report a problem

Use **Report a vulnerability** on the repository's [Security tab](https://github.com/rajak73/readback/security). The report stays private. Please do not attach a manuscript; a small made-up file that shows the problem is better.

## What Readback protects

An unpublished manuscript, and the key to a paid AI model. It reads files that may be damaged or made to cause harm, and it runs on the computer of someone who is not a security expert.

| Risk | What is done | Test |
|---|---|---|
| A small file that unpacks to a huge one | Everything read from one file counts towards a single limit of 200 MB | `security.test.js` |
| A file made to keep the reader busy | Tags are read in one pass, also when they are never closed | `security.test.js` |
| A text too big to compare | At most 20 million letters in a book. A chapter that would need too much memory is refused | `security.test.js` |
| A path inside an archive that points elsewhere | Files inside a book are never written to disk | By design |
| Text from a book running as code in a report | The text is stored as data and shown as text. The page's security policy blocks outside scripts and connections | `readback.test.js` |
| A spreadsheet formula in the reviewer's sheet | Every text is stored as text, and the cells to fill in are set to text too. The workbook holds no formula | `sheet.test.js` |
| A filled-in sheet that is damaged or made to cause harm | Only the text of its cells is read, no formula, macro or link. It is compared with the report and shown as text in the note fields. The limit of 200 MB holds here too, with at most 5 million cells. A sheet that does not fit the report is refused | `sheet.test.js` |
| Another website using the local page | The server listens on this computer only, and checks the host and origin of each request | `readback.test.js` |
| Other accounts on the computer reading results | Files are created for the owner only (mode 0600) | `security.test.js` |
| The book or key sent without encryption | `http://` addresses are refused, except on this computer | `security.test.js` |
| A provider passing the request on to another address | Redirects are not followed | `security.test.js` |
| A key shown in an error message | It is replaced before the message is cut to length and shown | `security.test.js`, `provider.test.js` |
| A provider that never answers, or answers nonsense | A request ends after 290 seconds, and its lines are asked for once more, in two halves. An unreadable answer is asked for only once more, because it may be billed | `provider.test.js` |
| Paying on after something went wrong | After a failure no new request is sent. What came back is kept and not sent again | `provider.test.js` |
| A changed engine download | The engine must match a SHA-256 in the code | By design |
| A dead translation thread | The job ends with an error, and is never reported as finished | `engine-local.test.js` |

## Known limits

- **Model files are only partly verified.** Mozilla publishes a SHA-256 for each main model file, and Readback checks it. It publishes none for the smaller files beside it, and the hashes come from the same server as the files. These rest on the encrypted connection.
- **The engine is old.** Readback uses `bergamot-translator` 0.4.9. The last push to its repository was in May 2024.
- **Other programs on your computer can use the local page** while it runs. It has no password.
- **`--url` is trusted.** Your key and your text go to the address you give.
- **Results are not encrypted.** See [PRIVACY.md](PRIVACY.md).
- **A long book takes long.** A large file within the limits can still keep one processor busy for many minutes. Cancel, closing the tab, or Ctrl+C stops it.
- Readback has not had an outside security review.
