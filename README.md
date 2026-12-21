# medicalforms

Medical questionnaires to fill in on screen. **Answers never leave the device**: they are stored
in the browser, the PDF is created in the browser, and the person sends it themselves.

Live: <https://chumer.github.io/medical-forms/>

## Questionnaires

Every text is copied verbatim from an official edition; there are no own translations. A
questionnaire is offered only in the languages, and only where, its rights holder allows it.

| Form | Languages | Source | Rights |
|---|---|---|---|
| DSQ-PEM | en, de | Cotler et al. 2018; Kuczyk et al. 2025 | CC BY 4.0 |
| DSQ-SF | en, de | leonardjason.com, DePaul University; Froehlich et al. 2021 | "All instruments are free to use."; German: CC BY 4.0 |
| FUNCAP27, FUNCAP55 | en, de | funcap.no | CC BY 4.0 |
| GAD-7 | en, de | phqscreeners.com (Pfizer) | "No permission required to reproduce, translate, display or distribute." |
| IPAQ-SF | en, de | IPAQ Group, sites.google.com/view/ipaq | CC BY 4.0 |
| MBSQ | en, de | Peo et al. 2024, supplementary files | CC BY 4.0 |
| PCFS | en, de | osf.io/qgpdv | CC BY 4.0 |
| PHQ-9 | en, de | phqscreeners.com (Pfizer) | as GAD-7 |
| PHQ-15 | en | phqscreeners.com (Pfizer) | as GAD-7 |
| RAND-36 | en | rand.org | RAND terms and conditions |

The texts and PDFs in `forms/` belong to their developers and rights holders. Each edition's
`rights` in `forms/<id>/form.json` quotes the terms and where they were read; the same is shown
on the questionnaire's information page (`/<id>/info`).

## How it works

- **No backend.** A static site: no accounts, no cookies, no analytics, no third-party resources.
- **Forms are data.** `forms/<id>/form.json` holds questions, options, sources and rights per
  edition. `npm run validate` checks every text against the stored official document.
- **PDF.** Answers are drawn onto the official PDF where one exists (`template.<lang>.pdf` with a
  map of positions); otherwise a report is generated. The PDF also carries the answers as an
  embedded JSON file; `/read` shows them to a practice as a table (to copy, or as an Excel file). Nothing is
  scored or evaluated.
- **Practices** can put several questionnaires into one link or QR code (`/compose`). Everything
  is in the part of the link after `#`, which browsers do not send to a server. The PDF goes
  back on the channel the practice provides for health data; the site sends nothing and names
  no channel.

## Nothing leaves the device

That is the promise of the site, and this is what stands behind it:

- A Content Security Policy lets the browser refuse every request to another host.
- The build fails when published code could send data (`scripts/bundle-guard.ts`): network
  interfaces by name, and in libraries any access to the page, its address or its storage.
  Browsers do not apply the policy to WebRTC, DNS look-ups or leaving the page, so these are
  caught there. It is a tripwire, not a proof.
- Five packages are part of the site, and none of them needs the network: `pdf-lib` and
  `@pdf-lib/fontkit` (with `pako`, `tslib`, `@pdf-lib/standard-fonts`, `@pdf-lib/upng`) write
  the PDF, `uqr` draws the QR code, two packages only carry font files. Versions and checksums
  are fixed in `package-lock.json`; packages run no scripts when installed (`.npmrc`).
- The job that builds the site can only read the repository; publishing is a separate job.

An update of a library is a change to review like any other: read what changed, then build.

## Development

```sh
npm install
npm run dev                             # http://localhost:5173/
npm test
npm run build                           # static site in dist/
npm run coverage -- phq-9               # official text that the form does not use
npm run sample-pdf -- phq-9 --debug     # sample PDFs in out/
```

| Path | Purpose |
|---|---|
| `forms/` | Questionnaires: `form.json`, official documents, PDF templates and maps |
| `src/core`, `src/pdf` | Data model, validator, PDF output |
| `src/ui`, `src/main.ts` | Pages and router |
| `src/site.ts`, `src/legal.ts` | Operator and host; legal notice and privacy policy |
| `scripts/`, `tools/` | Validation, completeness check, sample PDFs; PDF layout tools (Python, PyMuPDF) |

[AUTHORING.md](AUTHORING.md) describes how to add a questionnaire.

Every push to `main` is tested, built and deployed to GitHub Pages
(`.github/workflows/pages.yml`). `dist/` runs on any static host; `BASE_PATH=/name/ npm run build`
builds for a site served below a path.
