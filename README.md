# medicalforms

Medical questionnaires to fill in on screen. **Answers never leave the device**:
they are stored in the browser (`localStorage`), the result PDF is generated in
the browser, and the person sends it themselves (share sheet or email).

Live: <https://chumer.github.io/medical-forms/> (built from this repository by GitHub Actions).

Contents: questionnaires used for ME/CFS and Long COVID (MBSQ, FUNCAP, DSQ-PEM, DSQ-SF, PCFS,
PHQ-9, GAD-7, PHQ-15, RAND-36, IPAQ-SF), each taken from its official source and offered only
where the rights holder allows it (see the table below).

## Content policy

1. **Original wording only.** Every text of a language is copied verbatim from that
   language's official edition (original publication or an official/published
   translation). `npm run validate` checks every string against a stored copy of the
   source document (`forms/<id>/sources/`).
2. **No own translations.** A form is offered only in languages that have an official
   edition; otherwise the UI says so and shows the available edition.
3. **Documented rights per edition.** `editions.<lang>.rights.status` is one of
   `open-license`, `free-to-use-statement`, `permission-granted` (publishable) or
   `reported-free`, `unknown` (dev preview only). Image sources additionally need a
   transcription checked by a person (`transcriptionVerifiedBy`).
   Production builds leave out uncleared editions completely (texts and PDFs).

| Form | Edition | Source | Rights | Published |
|---|---|---|---|---|
| dsq-pem | en | Cotler et al. 2018, Appendix A | CC BY 4.0 | yes |
| dsq-pem | de | Kuczyk et al. 2025, Supplementary File 1 | CC BY 4.0 (licence of the article) | yes |
| funcap27 | en, de | funcap.no (author-approved versions) | CC BY 4.0 (funcap.no) | yes |
| pcfs | en | PCFS self-report v2 (July 2020), Table 2, osf.io/qgpdv | CC BY 4.0 (OSF project licence) | yes |
| pcfs | de | PCFS self-report German (April 2020), Tabelle 2, osf.io/qgpdv | CC BY 4.0 (OSF project licence) | yes |
| phq-9 | en, de (Germany) | phqscreeners.com (Pfizer) | statement "No permission required to reproduce, translate, display or distribute." | yes |
| gad-7 | en, de (Austria) | phqscreeners.com (Pfizer) | same statement; no "German for Germany" GAD-7 exists there | yes |
| mbsq | de, en | Peo et al. 2024 (Eur J Pediatr), supplementary files 1–2 (TUM / Charité) | CC BY 4.0 (licence of the article) | yes |
| funcap55 | en, de | funcap.no (author-approved versions) | CC BY 4.0 (funcap.no) | yes |
| phq-15 | en | phqscreeners.com (Pfizer); no German PHQ-15 form there | statement "No permission required …" | yes |
| rand-36 | en | rand.org, RAND 36-Item Health Survey 1.0 (official PDF) | RAND terms: "RAND hereby grants permission to use … No further written permission is needed" (credit line, changes marked, user indemnifies RAND) | yes |
| ipaq-sf | en | IPAQ website (sites.google.com/view/ipaq), short last 7 days self-administered format, August 2002 | CC BY 4.0 (IPAQ website, FAQ) | yes |
| dsq-sf | en | leonardjason.com (author's site), DSQ-SF hard copy; same form as Data Sheet 3 of Jason & Sunnquist 2018 (CC BY) | DePaul statement "All instruments are free to use." | yes |

The texts and PDFs in `forms/` belong to their developers and rights holders and are reproduced
under the terms named above; each edition's `rights` in `form.json` quotes them with the address
they were read at. Copies of those web pages are not part of the repository.

Checked and not added:

| Instrument | Reason |
|---|---|
| WHO-5 | The WHO licence (CC BY-NC-SA 3.0 IGO) forbids using the WHO logo, which is on the official form, and allows non-commercial use only; the German translation has no licence |
| FSS (Fatigue Severity Scale) | Only secondary sources report it as free for non-profit use; no statement of the rights holder found, none for the German version |
| FAS (Fatigue Assessment Scale) | ild care foundation: integration into digital platforms needs prior written permission, also non-commercial |
| C19-YRS | Licence from the University of Leeds required |
| COMPASS-31 | Copyright Mayo Clinic, licence required |
| Menopause Rating Scale, AMS (ZEG Berlin) | "Must not be published to freely accessible websites"; written approval required |
| PROMIS | "Single use" for own research or practice only; no redistribution |
| DSQ-COVID, DSQ-PEM-2, DPEMQ (DePaul) | Rights fine ("All instruments are free to use"), but hardly used so far (Europe PMC, 2025–26: 0, 3 and 10 papers) |
| POEM, KOOS, CAT, EPDS, Long COVID Symptom/Impact Tool, Deutscher Schmerzfragebogen | Registration, licence or permission required |
| MEA-CAT (TIMES, PASS …; ME Association) | Free to download, no licence stated, app licensed to clinics. English only |
| SSS-8, SSD-12, German PHQ-4 (UKE Hamburg) | Downloadable, no free-use statement |

```mermaid
flowchart TD
  S[forms/id/form.json<br/>official editions] --> UI[Web form]
  UI --> LS[(localStorage)]
  UI --> P{PDF}
  M[template.de.map.json<br/>where answers go] --> P
  T[template.de.pdf<br/>original] --> P
  P --> O[Share / download / mailto]
```

## Commands

```sh
npm install
npm run dev                 # http://localhost:5173/ (all editions, uncleared ones marked)
npm test                    # validation, wording, rights gate, PDF generation
npm run validate            # validate forms, wording, rights, maps, bundles
npm run coverage -- dsq-pem # completeness: source text that the form does not use
npm run sample-pdf -- dsq-pem --debug   # out/dsq-pem.<lang>.{template,debug,report}.pdf
npm run build               # validate + typecheck + static site in dist/ (cleared editions only)
BASE_PATH=/medical-forms/ npm run build   # for a site served below a path (GitHub Pages)
VITE_SHOW_UNCLEARED=1 npm run build   # internal preview build including uncleared editions
REVIEW_FORMS=phq-9,gad-7 npm run build   # review build in dist-review/ (see below)
LOCAL_FORMS=0 npm run build # ignore local/forms and local/bundles (see below)
```

**Publishing.** Every push to `main` runs `.github/workflows/pages.yml`: tests, build with
`BASE_PATH=/<repository>/`, deployment to GitHub Pages. `dist/` is a plain static site and can be put
on any other host as well; `scripts/postbuild.ts` writes one `index.html` per route so that deep
links work without server rules. For a domain of its own, enter it in the repository's Pages
settings; the workflow takes the base path from there.

**Forms outside the repository.** A form that may not be published yet (permission asked for, rights
unclear) can be kept in `local/forms/<id>/`, a bundle in `local/bundles/`; `local/` is ignored by
git. Development, tests, validation and local builds include them (a form or bundle of the same
name replaces the one in the repository); the published site is built from the repository alone.

**Review build.** To ask a rights holder for permission, their forms are implemented first (rights
`unknown`, so they never reach a production build) and shown to them in a review build: it contains
only the forms named in `REVIEW_FORMS`, marks them as a preview, and tells search engines not to
index it. Put `dist-review/` on any static host under an unlisted address, or look at it locally with
`python3 -m http.server 4174 -d dist-review`. After written permission: set the edition's `rights`
to `permission-granted` (the operator holds the permission and is responsible for it), and the normal
build ships it.

Python tools need PyMuPDF (`pip install pymupdf`).

## Layout

| Path | Purpose |
|---|---|
| `forms/<id>/form.json` | Form content: questions, options, texts per official edition, sources, rights |
| `forms/<id>/sources/` | Copies of the official documents (wording reference) |
| `forms/<id>/template.<lang>.pdf` | Official PDF to draw answers on (optional; otherwise a generated report) |
| `forms/<id>/template.<lang>.map.json` | Where each answer is drawn on the PDF |
| `bundles/<id>.json` | A ready-made set of forms with its own address (`/<id>`), listed on the start page and offered as a preset to practices. None at present |
| `local/` | Not in git: forms and bundles kept out of the repository (`local/forms`, `local/bundles`), working material |
| `schema/*.schema.json` | JSON Schemas for the three file types |
| `src/core` | Data model (`types.ts`), reading a form (`model.ts`), validator, printed values, practice links; no DOM, shared by app, scripts and tests |
| `src/pdf` | Drawing answers on the original PDF (`fill.ts`), generated report, cover page of a combined PDF |
| `src/main.ts`, `src/paths.ts`, `src/base.ts` | Router, header and footer; the paths of the app's own pages; the path the site is served under |
| `src/ui/pages/` | One module per page: home, questionnaire, bundle/collection, my details, info, compose, about, legal |
| `src/ui/` | Shared pieces: DOM helper, inputs and dialogs, question rendering (`form-view.ts`), list rows (`forms.ts`), sending (`send.ts`) |
| `src/i18n.ts`, `src/legal.ts`, `src/site.ts` | App texts (DE/EN), legal texts, operator data |
| `src/storage.ts`, `src/output.ts` | Local storage; creating, sharing and downloading PDFs |
| `tools/` | PDF layout extraction, auto-mapping, rendering (Python) |
| `scripts/` | Validator, completeness check, sample PDFs, post-build route files (Node) |
| `.github/workflows/pages.yml` | Test, build and deploy to GitHub Pages |

See [AUTHORING.md](AUTHORING.md) for how to add a form (designed for AI-assisted authoring).

## Links and personal details

- Every questionnaire has a permanent link: `/dsq-pem` ("Link kopieren" on its page).
- Personal details (name, date of birth, practice email) are entered once under `/me` and reused for every form and PDF; stored only in `localStorage`.
- Link parameters in the URL fragment (never sent to a server): `/dsq-pem#to=praxis@example.org` presets the practice email, `#lang=de` the language.
- **Combined PDFs** (collections, or several questionnaires filled in on one's own) start with a cover page listing the questionnaires and how many questions were answered; files are named `Nachname_Vorname_Datum_Titel.pdf`. Each questionnaire has a reset button in the lists.
- **Practice collections** (`/compose`): a practice ticks questionnaires, enters a title, its email and optionally the patients' language, and sends one link: `/c#t=Vor%20Ihrem%20Termin&f=pcfs,funcap27&to=praxis@example.org&lang=de`. Everything is in the fragment; nothing is stored on a server. When a patient opens it, the collection is saved in their browser (`/c/<id>`, listed on the start page under "Von Ihrer Praxis") and the PDF goes to the practice address of that collection. Patients are guided: "Starten" asks for their details once, then leads from one questionnaire to the next ("Weiter: …", "Fragebogen 2 von 3") and back to the overview, where one PDF with all questionnaires is sent (a single questionnaire can still be sent on its own). Questionnaires the site does not (or no longer) offer are listed as unavailable. See `src/core/collections.ts`.

## URLs and names

A questionnaire is called by its short name (`instrument.name`, e.g. `PHQ-9`) everywhere and in every language. Its full title as printed in the source (`editions.<lang>.title`), the developers, the original publication, the source of the edition and the rights are shown on its information page `/<id>/info`. `/about` describes the site.

Forms and bundles share **one** top-level namespace: `/phq-9`, `/<bundle>`,
`/<bundle>/phq-9`. The validator enforces:

- ids are lowercase slugs (`a-z0-9` and `-`), equal to the directory / file name;
- an id is used at most once across forms **and** bundles;
- reserved app paths (`about`, `privacy`, `de`, `en`, `assets`, …) are not allowed (`RESERVED_IDS` in `src/core/validate.ts`).

Naming convention to avoid conflicts:

- **Standard instruments** use their established short name: `phq-9`, `gad-7`, `dsq-pem`, `funcap27`.
- **Publisher-specific forms** (protocols, anamnesis sheets) get a publisher prefix: `tum-stehtest`.
- **Language versions** of one instrument are editions of the same form, not separate ids.
- A different instrument variant (e.g. DSQ-PEM 2-week version) gets its own id: `dsq-pem-2w`.
- Breaking content changes (answer paths, option values) bump `version`; local answers are stored per `id@version`.

## Languages and input

The app language (DE/EN switch) decides every text the app shows; nothing is left to the browser's language:

- **Validation** is done by the app (`novalidate`, own messages below the field). The browser's bubbles ("Please fill in this field"), `<input type="date">`, `<input type="number">`, `confirm()` and `prompt()` are not used. See `src/ui/inputs.ts`.
- **Dates** are typed as day, month, year in three labelled fields and stored as ISO dates; on screen they read "2. März 1975" / "2 March 1975".
- **Numbers** accept a decimal comma or point.
- **Names and answers** may use Latin (incl. Polish, Turkish, Hungarian …), Greek and Cyrillic letters: if a text needs more than the built-in PDF font knows, DejaVu Sans is loaded and embedded (`src/pdf/fonts.ts`). Characters it cannot write either (Chinese, Japanese, Korean, Arabic, Hebrew …) are printed as "?" and the app says which ones.
- The message a practice sends to patients is written in the patients' language if one is chosen.
- `tests`: both languages must have the same set of app texts.

## PDF output

- PHQ-9, GAD-7, PHQ-15, PCFS, FUNCAP, MBSQ, IPAQ-SF and DSQ-SF are filled in on the official PDFs (PCFS, MBSQ, IPAQ-SF and DSQ-SF: only the questionnaire pages, via `keepPages`). The German DSQ-PEM template is a LibreOffice rendering of the official DOCX.
- The English DSQ-PEM has no official form PDF, and the RAND PDF is protected against modification and carries the RAND logo: for these a report with all questions and answers is generated.
- Questions can depend on earlier answers (`when`) or be optional; hidden questions are left out of the PDF.

## Legal pages and scoring

- **Legal notice** (`/impressum`) and **privacy policy** (`/datenschutz`) are generated from `src/site.ts` by `src/legal.ts` and linked in the footer of every page. `src/site.ts` names the operator and the host (currently GitHub Pages: no processing agreement, no storage period published by the host – the privacy policy says so). **Check `src/site.ts` when the host or the operator changes**; missing fields are shown on the pages, reported by the build and fail a test. The texts describe what the site does – update them when that changes. They are not a substitute for legal advice.
- **Scores are not calculated** (`SCORING = false` in `src/core/model.ts`): software that computes values for the diagnosis or monitoring of individual patients may count as a medical device. The forms keep their scoring rules and the rules stay tested; the practice adds up the values as on paper.

## Privacy model

- No backend, no cookies, no analytics, no third-party resources.
- Production build sets a Content Security Policy: `connect-src 'self'` (only our own template PDFs can be fetched), `form-action 'none'`, `default-src 'none'`.
- Answers and the person's name/birth date (printed on the PDF) live in `localStorage` under `mf:v1:*`; "delete all" and a JSON backup/restore exist on the start page.
- Email cannot attach files automatically: the app uses the Web Share API (mobile, Safari) to hand the PDF to the mail app, otherwise download + prepared `mailto:`.
- The static host still sees normal page requests (IP, URL), like any website.
