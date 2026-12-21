// Legal notice and privacy policy, generated from src/site.ts.
//
// What must be in them:
// - Legal notice. Germany, § 5 DDG: name, postal address, email and a second fast way of contact;
//   easy to recognise, directly reachable, always available (hence the footer link on every page).
//   § 18 Abs. 2 MStV: a responsible person. Austria, § 25 MedienG (small disclosure): name, object
//   of the site, place of residence; § 5 ECG: name, address, contact incl. email.
// - Privacy policy, Art. 13 GDPR: controller and contact, purposes and legal basis of each
//   processing (with the legitimate interest pursued), recipients, transfers to third countries,
//   storage period, rights of the data subject, right to lodge a complaint. Left out because there
//   is nothing to say: a data protection officer (none is required or appointed), automated
//   decision-making (there is none). Storage on the user's device: § 25 TDDDG (DE),
//   § 165 Abs. 3 TKG 2021 (AT).
// The texts describe what this site actually does; change them when the site changes.
import { formatDateLong } from './core/values';
import type { Lang } from './core/types';
import type { SiteConfig } from './site';

export type Block = { h: string } | { p: string } | { ul: string[] } | { lines: string[] };

const AUTHORITY_AT = { name: 'Österreichische Datenschutzbehörde', url: 'https://www.dsb.gv.at' };

/** Austria, non-commercial: name and place of residence are enough (§ 25 MedienG, small disclosure). */
const needsAddress = (site: SiteConfig) => !(site.country === 'AT' && !site.commercial);

/** Names of the fields in src/site.ts that are still empty. */
export function missingSiteData(site: SiteConfig): string[] {
  const out: string[] = [];
  const need = (value: unknown, name: string) => { if (value === '' || value === undefined) out.push(name); };
  need(site.country, 'country');
  need(site.operator.name, 'operator.name');
  if (needsAddress(site)) { need(site.operator.street, 'operator.street'); need(site.operator.postalCode, 'operator.postalCode'); }
  need(site.operator.city, 'operator.city');
  need(site.operator.email, 'operator.email');
  if (site.country !== 'AT') need(site.operator.phone, 'operator.phone');
  need(site.host.name, 'host.name');
  need(site.host.address, 'host.address');
  // A storage period, or what the host says instead of one.
  if (site.host.logDays === undefined && !(site.host.logNote.de && site.host.logNote.en)) out.push('host.logDays');
  need(site.host.outsideEu, 'host.outsideEu');
  if (site.host.outsideEu && !(site.host.outsideEuBasis.de && site.host.outsideEuBasis.en)) out.push('host.outsideEuBasis');
  if (site.country !== 'AT') { need(site.authority.name, 'authority.name'); need(site.authority.url, 'authority.url'); }
  return out;
}

const T = {
  de: {
    missing: (what: string) => `[${what} fehlt]`,
    country: { DE: 'Deutschland', AT: 'Österreich', '': '[Land fehlt]' },
    days: (n: number | undefined) => (n === undefined ? '[Speicherdauer fehlt]' : n === 1 ? 'einem Tag' : `${n} Tagen`),
  },
  en: {
    missing: (what: string) => `[${what} missing]`,
    country: { DE: 'Germany', AT: 'Austria', '': '[country missing]' },
    days: (n: number | undefined) => (n === undefined ? '[storage period missing]' : n === 1 ? 'one day' : `${n} days`),
  },
};

function operatorLines(site: SiteConfig, lang: Lang): string[] {
  const t = T[lang];
  const o = site.operator;
  const city = o.city || t.missing(lang === 'de' ? 'Ort' : 'city');
  if (!needsAddress(site) && !o.street) return [o.name || t.missing('Name'), `${city}, ${t.country[site.country]}`];
  return [
    o.name || t.missing('Name'),
    o.street || t.missing(lang === 'de' ? 'Straße und Hausnummer' : 'street and number'),
    `${o.postalCode || t.missing(lang === 'de' ? 'PLZ' : 'postal code')} ${city}`,
    t.country[site.country],
  ];
}

/** The statute the legal notice is given under. */
function imprintBasis(lang: Lang, site: SiteConfig): string {
  const de = lang === 'de';
  switch (site.country) {
    case 'DE':
      return de ? 'Angaben gemäß § 5 DDG' : 'Information pursuant to § 5 DDG (German Digital Services Act)';
    case 'AT':
      if (!site.commercial) return de ? 'Offenlegung gemäß § 25 Mediengesetz' : 'Disclosure pursuant to § 25 Media Act (Austria)';
      return de
        ? 'Offenlegung gemäß § 25 Mediengesetz und Angaben gemäß § 5 E-Commerce-Gesetz'
        : 'Disclosure pursuant to § 25 Media Act and information pursuant to § 5 E-Commerce Act (Austria)';
    default:
      return T[lang].missing(de ? 'Land (DE oder AT)' : 'country (DE or AT)');
  }
}

/** What the operator is called: "Anbieter" in Germany, "Medieninhaber" in Austria. */
function operatorHeading(lang: Lang, site: SiteConfig): string {
  const de = lang === 'de';
  if (site.country !== 'AT') return de ? 'Anbieter' : 'Provider';
  if (needsAddress(site)) return de ? 'Medieninhaber und Herausgeber' : 'Media owner and publisher';
  return de ? 'Medieninhaber, Wohnort' : 'Media owner, place of residence';
}

export function imprint(lang: Lang, site: SiteConfig): Block[] {
  const t = T[lang];
  const o = site.operator;
  const de = lang === 'de';
  const email = o.email || t.missing(de ? 'E-Mail-Adresse' : 'email address');
  const contact = [`${de ? 'E-Mail' : 'Email'}: ${email}`];
  if (o.phone) contact.push(`${de ? 'Telefon' : 'Phone'}: ${o.phone}`);
  else if (site.country !== 'AT') contact.push(`${de ? 'Telefon' : 'Phone'}: ${t.missing(de ? 'Telefonnummer' : 'phone number')}`);
  const blocks: Block[] = [
    { p: imprintBasis(lang, site) },
    { h: operatorHeading(lang, site) },
    { lines: operatorLines(site, lang) },
    { h: de ? 'Kontakt' : 'Contact' },
    { lines: contact },
  ];
  if (site.country === 'AT') {
    blocks.push({ h: de ? 'Gegenstand der Website' : 'Object of the website' },
      { p: site.commercial
        ? (de ? 'Bereitstellung medizinischer Fragebögen zum Ausfüllen am Bildschirm.' : 'Providing medical questionnaires to fill in on screen.')
        : (de ? 'Unentgeltliche Bereitstellung medizinischer Fragebögen für Betroffene zum Ausfüllen am Bildschirm, ohne Gewinnabsicht.'
          : 'Providing medical questionnaires free of charge for people who are ill to fill in on screen, without any intention to make a profit.') });
  } else {
    blocks.push({ h: de ? 'Verantwortlich für den Inhalt' : 'Responsible for the content' },
      { p: de ? `${o.name || t.missing('Name')}, Anschrift wie oben (§ 18 Abs. 2 MStV).` : `${o.name || t.missing('Name')}, address as above (§ 18 (2) MStV).` });
  }
  blocks.push({ h: de ? 'Nutzung' : 'Use' },
    { p: de
      ? 'Diese Website füllt Fragebögen aus und erstellt daraus ein PDF. Sie wertet Antworten nicht aus, berechnet keine Ergebnisse und gibt keine medizinische Einschätzung.'
      : 'This website fills in questionnaires and creates a PDF from them. It does not evaluate answers, calculate results or give a medical assessment.' },
    { p: de
      ? 'Bitte prüfen Sie jedes PDF vor der Weitergabe auf Fehler. Für die Richtigkeit übernehmen wir keine Haftung.'
      : 'Please check every PDF for errors before passing it on. We accept no liability for its correctness.' });
  blocks.push({ h: de ? 'Fragebögen' : 'Questionnaires' },
    { p: de
      ? 'Die Fragebögen stammen von ihren Entwickler:innen und Rechteinhabern. Entwickler, Quelle und Nutzungsrechte stehen auf der Info-Seite jedes Fragebogens.'
      : 'The questionnaires are the work of their developers and rights holders. Developers, source and usage rights are listed on the info page of each questionnaire.' });
  return blocks;
}

/** Who runs the operator's mailbox and whether mail leaves the EU; '' if it is the operator's own server. */
function mailboxSentence(lang: Lang, site: SiteConfig): string {
  const provider = site.operator.mailProvider[lang];
  const outsideEu = site.operator.mailOutsideEu[lang];
  if (!provider) return '';
  if (lang === 'de') {
    const transfer = outsideEu ? ` Dabei können Daten in ein Land außerhalb der EU bzw. des EWR übermittelt werden: ${outsideEu}.` : '';
    return ` Das Postfach wird von ${provider} betrieben.${transfer}`;
  }
  const transfer = outsideEu ? ` Data may be transferred to a country outside the EU or the EEA: ${outsideEu}.` : '';
  return ` The mailbox is run by ${provider}.${transfer}`;
}

/** Who delivers the pages, and in which role. */
function hostSentence(lang: Lang, site: SiteConfig): string {
  const t = T[lang];
  const de = lang === 'de';
  const name = site.host.name || t.missing(de ? 'Name des Hosters' : 'name of the host');
  const address = site.host.address || t.missing(de ? 'Anschrift des Hosters' : 'address of the host');
  if (site.host.processor) {
    return de
      ? `Die Website wird von ${name}, ${address}, als Auftragsverarbeiter (Art. 28 DSGVO) ausgeliefert.`
      : `The website is delivered by ${name}, ${address}, as a processor (Art. 28 GDPR).`;
  }
  return de
    ? `Die Website wird von ${name}, ${address}, ausgeliefert. Der Hoster verarbeitet die Verbindungsdaten in eigener Verantwortung.`
    : `The website is delivered by ${name}, ${address}. The host processes the connection data as a controller of its own.`;
}

/** How long the host keeps its log files, or what it says instead. */
function logSentence(lang: Lang, site: SiteConfig): string {
  const { logDays, logNote } = site.host;
  if (logDays === undefined && logNote[lang]) return logNote[lang];
  return lang === 'de' ? `Die Protokolldaten werden nach ${T.de.days(logDays)} gelöscht.` : `The log data is deleted after ${T.en.days(logDays)}.`;
}

/** Whether the web host processes data outside the EU/EEA. */
function hostTransferSentence(lang: Lang, site: SiteConfig): string {
  const t = T[lang];
  const de = lang === 'de';
  const outsideEu = site.host.outsideEu;
  const outsideEuBasis = site.host.outsideEuBasis[lang];
  if (outsideEu === undefined) return t.missing(de ? 'Angabe zur Übermittlung in Drittländer' : 'statement on transfers to third countries');
  if (!outsideEu) {
    return de ? 'Eine Übermittlung in Länder außerhalb der EU bzw. des EWR findet nicht statt.' : 'Data is not transferred to countries outside the EU or the EEA.';
  }
  return de
    ? `Der Hoster verarbeitet Daten auch außerhalb der EU bzw. des EWR: ${outsideEuBasis || t.missing('Land und Grundlage')}.`
    : `The host also processes data outside the EU or the EEA: ${outsideEuBasis || t.missing('country and basis')}.`;
}

export function privacy(lang: Lang, site: SiteConfig): Block[] {
  const t = T[lang];
  const o = site.operator;
  const host = hostSentence(lang, site);
  const log = logSentence(lang, site);
  const authority = site.country === 'AT' ? AUTHORITY_AT : site.authority;
  const storageLaw = site.country === 'AT' ? '§ 165 Abs. 3 TKG 2021' : '§ 25 Abs. 2 Nr. 2 TDDDG';
  const updated = formatDateLong(site.updated, lang);
  // Austria: the complaint to the Datenschutzbehörde is governed by § 24 of the Datenschutzgesetz (DSG).
  const complaintLaw = site.country === 'AT'
    ? { de: 'Art. 77 DSGVO, § 24 DSG', en: 'Art. 77 GDPR, § 24 Austrian Data Protection Act' }
    : { de: 'Art. 77 DSGVO', en: 'Art. 77 GDPR' };
  const mail = mailboxSentence(lang, site);
  const transfer = hostTransferSentence(lang, site);
  const dpo = site.dataProtectionOfficer;
  if (lang === 'de') {
    return [
      { h: 'Kurz gesagt' },
      { ul: [
        'Ihre Antworten und Angaben werden nur in Ihrem Browser gespeichert. Wir erhalten sie nicht.',
        'Das PDF entsteht auf Ihrem Gerät. Sie geben es selbst weiter.',
        'Die Seite setzt keine Cookies, wertet Ihre Nutzung nicht aus und bindet keine Dienste Dritter ein.',
        'Beim Aufruf der Seiten verarbeitet der Webserver technisch notwendige Verbindungsdaten.',
      ] },
      { h: 'Verantwortlicher' },
      { lines: [...operatorLines(site, lang), `E-Mail: ${o.email || t.missing('E-Mail-Adresse')}`, ...(dpo ? [`Datenschutzbeauftragter: ${dpo}`] : [])] },
      { h: 'Ihre Antworten und Angaben' },
      { p: 'Ihre Antworten mit dem Zeitpunkt der Eingabe, Name, Geburtsdatum, die Angabe, ob Ihnen jemand beim Ausfüllen hilft, die gewählte Sprache und Zusammenstellungen Ihrer Praxis liegen nur im Speicher Ihres Browsers auf Ihrem Gerät. Wir erhalten diese Daten nicht und können sie weder einsehen noch löschen.' },
      { p: `Diese Speicherung ist nötig, damit die Seite funktioniert, und braucht deshalb keine Einwilligung (${storageLaw}). Sie löschen die Daten unter „Meine Angaben“ → „Daten verwalten“ → „Alle Daten löschen“ oder in den Einstellungen Ihres Browsers.` },
      { h: 'PDF' },
      { p: 'Das PDF entsteht in Ihrem Browser. Es enthält die Antworten zusätzlich als eingebettete Datei, damit Ihre Praxis sie ohne Abtippen übernehmen kann. Sie geben das PDF selbst weiter; wir erhalten es nicht. Nutzen Sie dafür bitte den Weg, den Ihre Praxis für Gesundheitsdaten vorsieht. Unverschlüsselte E-Mails sind dafür in der Regel nicht geeignet.' },
      { p: 'Auch „PDF auslesen“ arbeitet nur in Ihrem Browser. Ein Link Ihrer Praxis trägt Titel, Auswahl der Fragebögen und gegebenenfalls einen Hinweis der Praxis im Teil nach dem Zeichen „#“; diesen Teil senden Browser nicht an den Webserver.' },
      { h: 'Aufruf der Website' },
      { p: `${host} Beim Aufruf verarbeitet der Webserver die technisch nötigen Verbindungsdaten, insbesondere IP-Adresse, Zeitpunkt, aufgerufene Adresse sowie Browser und Betriebssystem. Das dient der Auslieferung und dem sicheren Betrieb der Website; darin liegt unser berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).` },
      { p: `${log} ${transfer}` },
      { p: 'Die Website setzt keine Cookies, nutzt keine Analyse- oder Werbedienste und lädt nichts von fremden Servern.' },
      { h: 'E-Mail an uns' },
      { p: 'Wenn Sie uns schreiben, verwenden wir Ihre Nachricht nur, um sie zu beantworten (Art. 6 Abs. 1 lit. f DSGVO), und löschen sie, sobald das Anliegen erledigt ist.' + mail },
      { h: 'Ihre Rechte' },
      { p: `Für Daten, die wir von Ihnen verarbeiten (Verbindungsdaten, E-Mails), haben Sie das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit; der Verarbeitung können Sie widersprechen (Art. 15 bis 21 DSGVO). Eine E-Mail an die Adresse oben genügt.` },
      { p: `Sie können sich außerdem bei einer Datenschutzbehörde beschweren (${complaintLaw.de}), zum Beispiel bei: ${authority.name || t.missing('Aufsichtsbehörde')}, ${authority.url || t.missing('Internetadresse der Aufsichtsbehörde')}.` },
      { p: `Stand: ${updated}` },
    ];
  }
  return [
    { h: 'In short' },
    { ul: [
      'Your answers and details are stored only in your browser. We do not receive them.',
      'The PDF is created on your device. You pass it on yourself.',
      'The site sets no cookies, does not analyse how you use it and includes no third-party services.',
      'When you open the pages, the web server processes the connection data that is technically necessary.',
    ] },
    { h: 'Controller' },
    { lines: [...operatorLines(site, lang), `Email: ${o.email || t.missing('email address')}`, ...(dpo ? [`Data protection officer: ${dpo}`] : [])] },
    { h: 'Your answers and details' },
    { p: "Your answers with the time they were entered, name, date of birth, whether someone helps you fill in the forms, the chosen language and collections from your practice are kept only in your browser's storage on your device. We do not receive this data and can neither see nor delete it." },
    { p: `This storage is needed for the site to work and therefore requires no consent (${storageLaw}). You delete the data under "My details" → "Manage data" → "Delete all data" or in your browser settings.` },
    { h: 'PDF' },
    { p: 'The PDF is created in your browser. It also holds the answers as an embedded file, so that your practice can use them without retyping. You pass the PDF on yourself; we do not receive it. Please use the channel your practice provides for health data. Unencrypted email is usually not suitable for this.' },
    { p: '"Read a PDF" works only in your browser, too. A link from your practice carries the title, the selected questionnaires and, if given, a note from the practice in the part after the "#" sign; browsers do not send this part to the web server.' },
    { h: 'Visiting the website' },
    { p: `${host} When you open a page, the web server processes the connection data that is technically necessary, in particular IP address, time, requested address, browser and operating system. This serves to deliver the website and to run it securely; that is our legitimate interest (Art. 6(1)(f) GDPR).` },
    { p: `${log} ${transfer}` },
    { p: 'The website sets no cookies, uses no analytics or advertising services and loads nothing from other servers.' },
    { h: 'Email to us' },
    { p: 'If you write to us, we use your message only to answer it (Art. 6(1)(f) GDPR) and delete it once the matter is settled.' + mail },
    { h: 'Your rights' },
    { p: 'For data we process about you (connection data, emails) you have the right of access, to rectification, erasure, restriction of processing and data portability; you may object to the processing (Art. 15 to 21 GDPR). An email to the address above is sufficient.' },
    { p: `You may also lodge a complaint with a data protection authority (${complaintLaw.en}), for example: ${authority.name || t.missing('supervisory authority')}, ${authority.url || t.missing('web address of the supervisory authority')}.` },
    { p: `Last updated: ${updated}` },
  ];
}
