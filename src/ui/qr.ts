// The QR code of a link on the page and as a picture file.
import { qrPath, qrSize, QUIET_ZONE, type QrModules } from '../core/qr';

const SVG = 'http://www.w3.org/2000/svg';

/** The code as a drawing; `label` says what it leads to, for people who cannot see it. */
export function qrSvg(modules: QrModules, label: string): SVGSVGElement {
  const size = qrSize(modules);
  const el = document.createElementNS(SVG, 'svg');
  el.setAttribute('viewBox', `0 0 ${size} ${size}`);
  el.setAttribute('class', 'qr-code');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  // Crisp squares at any size; black on white whatever the colours of the page are.
  el.setAttribute('shape-rendering', 'crispEdges');
  const paper = document.createElementNS(SVG, 'rect');
  paper.setAttribute('width', String(size));
  paper.setAttribute('height', String(size));
  paper.setAttribute('fill', '#fff');
  const ink = document.createElementNS(SVG, 'path');
  ink.setAttribute('d', qrPath(modules));
  ink.setAttribute('fill', '#000');
  el.append(paper, ink);
  return el;
}

/** The code as a PNG of about `pixels` in width, every module a whole number of pixels. */
export function qrPng(modules: QrModules, name: string, pixels = 1200): Promise<File> {
  const scale = Math.max(1, Math.floor(pixels / qrSize(modules)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = qrSize(modules) * scale;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#000';
  modules.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) pen.fillRect((x + QUIET_ZONE) * scale, (y + QUIET_ZONE) * scale, scale, scale);
  }));
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => (blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error('no picture'))), 'image/png'));
}
