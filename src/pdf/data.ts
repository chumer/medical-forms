// The answers as a file inside the PDF (like the invoice data inside an e-invoice): pages look
// the same, and a practice can read the answers without typing them off.
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString } from 'pdf-lib';
import { EXPORT_FILE, parseExport, type AnswerExport } from '../core/export';

/** Embeds `data` into a finished PDF. Do this last: copying pages into another document drops attachments. */
export async function attachAnswers(pdf: Uint8Array, data: AnswerExport): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf);
  await doc.attach(new TextEncoder().encode(JSON.stringify(data)), EXPORT_FILE, {
    mimeType: 'application/json',
    description: 'Answers of this document as data (medicalforms)',
  });
  return doc.save();
}

/**
 * The answers embedded by attachAnswers; undefined for any other file: a PDF that was printed
 * and scanned or comes from elsewhere, one that cannot be opened, something that is no PDF.
 */
export async function readAnswers(pdf: Uint8Array): Promise<AnswerExport | undefined> {
  try {
    return await embeddedAnswers(pdf);
  } catch {
    return undefined;
  }
}

async function embeddedAnswers(pdf: Uint8Array): Promise<AnswerExport | undefined> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const tree = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict)?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  for (const [name, spec] of tree ? embeddedFiles(tree) : []) {
    if (name !== EXPORT_FILE) continue;
    const stream = spec.lookupMaybe(PDFName.of('EF'), PDFDict)?.lookup(PDFName.of('F'));
    if (!(stream instanceof PDFRawStream)) continue;
    const found = parseExport(new TextDecoder().decode(decodePDFRawStream(stream).decode()));
    if (found) return found;
  }
  return undefined;
}

/** Walks the name tree of embedded files: leaves list [name, file specification, …], nodes list kids. */
function embeddedFiles(node: PDFDict, depth = 0): [string, PDFDict][] {
  const out: [string, PDFDict][] = [];
  const names = node.lookupMaybe(PDFName.of('Names'), PDFArray);
  for (let i = 0; names && i + 1 < names.size(); i += 2) {
    const name = names.lookup(i);
    const spec = names.lookup(i + 1);
    if ((name instanceof PDFString || name instanceof PDFHexString) && spec instanceof PDFDict) out.push([name.decodeText(), spec]);
  }
  const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
  for (let i = 0; kids && depth < 8 && i < kids.size(); i++) {
    const kid = kids.lookup(i);
    if (kid instanceof PDFDict) out.push(...embeddedFiles(kid, depth + 1));
  }
  return out;
}
