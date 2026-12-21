# Authoring a form (AI-assisted)

A form is pure data. An AI (or a person) turns official documents into
`form.json` plus an optional template map, and deterministic tools check the
result. Each step can be handed to an AI with the listed inputs.

## Rules

- **Only official sources.** Each language is an *edition* with its own official
  source: the original publication, or a translation published by the authors or
  an institution. Download it, store a copy in `forms/<id>/sources/`, record URL
  and download date.
- **Verbatim wording.** Every text of an edition (title, instructions, questions,
  option labels/descriptions) is copied exactly from its source. The validator
  rejects any string that does not occur in the source (whitespace-insensitive,
  everything else significant).
- **No own translations, no own terminology.** If a language has no official
  edition, the form is not offered in that language. Do not add explanatory texts,
  descriptions or score interpretations that are not in the source.
- **Rights first.** Fill `rights` honestly; only `open-license`,
  `free-to-use-statement` (with verbatim quote + URL) and `permission-granted`
  (with evidence) are published. Secondary sources ("reported to be free") are not
  enough.
- **Deviations are documented** in `editions.<lang>.notes` (e.g. an omitted
  study-specific question, a format conversion).

```mermaid
flowchart TD
  A[Official documents<br/>per language] --> B[sources/ + tools/pdf_layout.py]
  B --> C[AI writes form.json<br/>schema/form.schema.json]
  C --> D[npm run validate<br/>verbatim + rights]
  D --> E{Official form PDF?}
  E -- yes --> F[tools/automap.py + AI<br/>template map]
  F --> G[npm run sample-pdf -- id --debug]
  G --> H{Marks in place?}
  H -- no --> F
  E -- no --> I[generated report]
  H -- yes --> J[PR review: wording, rights, render]
  I --> J
```

## 1. Collect the editions

| Source type | `source.file` | Wording check |
|---|---|---|
| PDF | `sources/<lang>.<name>.pdf` | text extracted with pdf.js |
| HTML (e.g. open-access article) | `sources/<lang>.<name>.html` | visible text |
| DOCX | convert with `soffice --headless --convert-to pdf`, keep both | text of the PDF |
| PDF with a broken text layer (ligatures like `ac)vi)es`) | use the official DOCX: `soffice --headless --convert-to "txt:Text (encoded):UTF8"`, keep both; the official PDF stays the template | text of the export |
| Rights evidence (licence page, statement page) | not in the repository (somebody else's web page): quote the statement in `rights` with its address and the date; keep a copy for yourself, e.g. in `local/evidence/<id>/` | – |
| Image (figure in a paper) | image + `source.transcription` (`.txt`) | against the transcription; a person must verify it and set `transcriptionVerifiedBy` |

## 2. Write `form.json`

Give the AI: the source texts, `schema/form.schema.json`, `src/core/types.ts`, and an
existing form as example (`forms/dsq-pem/form.json`: groups, option sets, two
editions, a question that only one edition has).

- `instrument`: `name` (short name used everywhere, same in every language, e.g. `PHQ-9`), `developers` and `year` (as named in the original publication – look them up, do not guess first names), `citation`, `url` (DOI link).
- `editions.<lang>.title`: the full title as printed in that edition's source; shown on the information page. A heading set in capitals in the source may be written in normal case; nothing else may differ. `translators` for translations, if the source names them.
- `editions.<lang>`: `kind`, verbatim `title`, `citation`, `url`, `retrieved`, `source`, `rights`, `attribution` (printed on every PDF; for CC BY include the licence and the changes).
- Items: `info`, `choice` (`layout: row` for scales, `list` for long options), `text`, `number`, `date`, `table`, `group`. Answer paths are ids joined by dots (`q1.frequency`). Ids and option `value`s are permanent once published.
- Text values are objects with one entry per edition language, e.g. `{"en": "...", "de": "..."}`. Plain strings (e.g. `"1"`) must occur in every edition's source.
- `info` and `help` texts may exist in only some editions (they are shown only there). All other texts are required for every edition.
- Item numbering is part of the text only where the source has it.
- Words hyphenated at a line break in the source (`Über-⏎haupt`) may be written joined (`Überhaupt`); the check accepts both. Real hyphens stay (`Post-COVID`).
- Long numeric scales whose legend the source prints once (FUNCAP: `0: I cannot do this` …): put the legend as labelled `info` items (label `0`, text `I cannot do this`) and use `layout: scale` (number tiles; the chosen description is shown below).
- Conditions only where the source states them ("If fatigue is present …", severity of a symptom that is not present): `when: {"field": "s1.q1.frequency", "in": ["1","2","3","4"]}` or `{"any": [...]}`. Hidden questions are not counted and not printed. `optional: true` for free-text lines and items like "women only".
- A blank with a box as its alternative (IPAQ: `_____ days per week` / `☐ No walking → Skip to question 7`): a group with a `number` whose label is the printed unit and a `choice` with one option for the box (`optional: true`). The number gets `when: {"field": "q5.none", "notIn": ["none"]}` – the only case where a condition may name a later field (same group) – and the skipped question gets the same condition.
- If two editions phrase a question with opposite polarity (MBSQ item 4), give the option values a meaning (`exertion` / `not-exertion`) instead of `yes` / `no`.
- Scores only as defined by the source (`sum`, `value`, optional `factor`). Score labels are verbatim too. Scoring is currently switched off in the app (`SCORING` in `src/core/model.ts`); the rules are kept and tested.

## 3. Map answers onto an official PDF (optional)

```sh
python3 tools/pdf_layout.py forms/<id>/template.de.pdf          # lines, boxes (glyphs and drawn squares), numbers, slots, table cells
python3 tools/automap.py forms/<id>/form.json forms/<id>/template.de.pdf --lang de > forms/<id>/template.de.map.json
```

`automap.py` assigns checkboxes to choice options in reading order and checks
adjacent labels (`ja……` → `ja`). Grid boxes without labels are assigned by
position. Add the rest by hand / AI:

| Key | Target |
|---|---|
| text/number/date/table cell path | `{"kind": "text", "page": 0, "rect": [x0, y0, x1, y1], "fontSize": 9}` |
| choice marked by circling a number | `{"kind": "choice", "mark": "circle", "options": {"<value>": {"page": 0, "rect": [...]}}}` |
| `meta.firstName`, `meta.lastName`, `meta.name`, `meta.birthdate`, `meta.date` | text target on the form's own fields |
| `meta.stamp` | name, birth date, date as a block (forms without own fields) |
| `keepPages` (top level) | 0-based pages that form the questionnaire; cover/licence/manual pages are dropped from the filled PDF |

Coordinates: PDF points, origin top-left of the visible page (crop box), as reported by PyMuPDF.

## 4. Verify

```sh
npm run validate                            # schema, ids, verbatim wording, rights fields, maps
npm run coverage -- <id>                    # completeness: text of the source that the form does not use
npm run sample-pdf -- <id> --debug          # out/<id>.<lang>.template.pdf / .debug.pdf / .report.pdf
python3 tools/render_pdf.py out/<id>.de.debug.pdf   # PNGs to inspect (also by an AI with vision)
npm test
```

**Completeness.** `npm run coverage` prints every line of the official document that no form
text covers (for PDFs: the pages kept by `keepPages`; for articles: the part named by
`source.section`). Go through the list: each line must be page furniture, a clinician's field,
a header field filled from the personal details, or a scoring note. A leftover question,
answer option, instruction or patient field means the form is incomplete – add it. The test
suite fails if a leftover line contains a question mark. Where a source prints the edition next
to another language (a translation in a two-column table), list the other column verbatim in
`source.otherText`; it is then set aside, and the validator checks that the source still has it.

- A question that only one edition has (DSQ-PEM, German form): `"only": ["de"]`.
- Instructions for marking on paper ("Use ✔ to indicate your answer") are part of the form and are kept.
- Everything the person needs for filling in must be on the web form, not only on the PDF: a legend box is copied completely into its `info` text (`"… circle a number from:\n0 = none of the time\n1 = …"`; line breaks are kept on screen), abbreviations explained in the head of the sheet become an `info` item. The form page shows the edition's full title below the short name, so a title that says who the form is for ("Erwachsene (≥18 Jahre)") is visible. Left out on purpose: page furniture, fields and notes for the clinician, scoring and evaluation notes.

## 5. Publish

Open a pull request. Reviewers check the sources and rights evidence, the rendered sample PDF, and
set `transcriptionVerifiedBy` for image sources. `npm run build` ships only cleared editions.

- **Ids** are lowercase slugs equal to the directory name and become the address (`/phq-9`). Use the
  instrument's established short name; language versions are editions of one form, a different
  variant of an instrument gets its own id. Names of the app's own pages are reserved
  (`RESERVED_IDS` in `src/core/validate.ts`). A change of answer paths or option values needs a new
  `version`: answers are stored per `id@version`.
- **Review build.** `REVIEW_FORMS=<id>,<id> npm run build` writes a preview of the named forms to
  `dist-review/`, cleared or not, marked as a preview and hidden from search engines: something to
  show a rights holder who is asked for permission.
- **Forms outside the repository.** A form that may not be published can be kept in
  `local/forms/<id>/` (`local/` is ignored by git). The dev server, tests and local builds include
  it; `LOCAL_FORMS=0` leaves it out.
