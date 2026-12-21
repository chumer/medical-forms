// Legal notice and privacy policy generated from src/site.ts.
import { describe, expect, it } from 'vitest';
import { imprint, missingSiteData, privacy } from '../src/legal';
import { SITE, type SiteConfig } from '../src/site';

describe('legal notice and privacy policy', () => {
  const complete = (country: 'DE' | 'AT', commercial = true): SiteConfig => ({
    country, commercial,
    operator: {
      name: 'Erika Mustermann', street: commercial ? 'Musterweg 1' : '', postalCode: commercial ? '12345' : '', city: 'Musterstadt',
      email: 'kontakt@example.org', phone: country === 'DE' ? '+49 30 1234567' : '', mailProvider: { de: '', en: '' }, mailOutsideEu: { de: '', en: '' },
    },
    dataProtectionOfficer: '',
    host: { name: 'Beispiel Hosting GmbH', address: 'Serverstraße 2, 54321 Rechenstadt, Deutschland', processor: true, logDays: 7, logNote: { de: '', en: '' }, outsideEu: false, outsideEuBasis: { de: '', en: '' } },
    authority: country === 'DE' ? { name: 'Landesbeauftragte für Datenschutz', url: 'https://example.org' } : { name: '', url: '' },
    updated: '2026-12-20',
  });
  const text = (blocks: ReturnType<typeof imprint>) => JSON.stringify(blocks);

  it('lists what is still missing in src/site.ts', () => {
    const empty: SiteConfig = { ...complete('DE'), country: '', operator: { name: '', street: '', postalCode: '', city: '', email: '', phone: '', mailProvider: { de: '', en: '' }, mailOutsideEu: { de: '', en: '' } } };
    expect(missingSiteData(empty)).toEqual(['country', 'operator.name', 'operator.street', 'operator.postalCode', 'operator.city', 'operator.email', 'operator.phone']);
    expect(text(imprint('de', empty))).toMatch(/\[Name fehlt\]/);
  });

  it('has no gaps once the data is complete, in both languages and for both countries', () => {
    for (const country of ['DE', 'AT'] as const) {
      const site = complete(country);
      expect(missingSiteData(site)).toEqual([]);
      for (const lang of ['de', 'en'] as const) {
        expect(text(imprint(lang, site)) + text(privacy(lang, site))).not.toMatch(/fehlt\]|missing\]/);
      }
      expect(imprint('en', site).length).toBe(imprint('de', site).length);
      expect(privacy('en', site).length).toBe(privacy('de', site).length);
    }
  });

  it('needs only name and place of residence for a non-commercial Austrian site', () => {
    const site = complete('AT', false);
    expect(missingSiteData(site)).toEqual([]);
    const page = text(imprint('de', site));
    expect(page).toMatch(/Offenlegung gemäß § 25 Mediengesetz"/);
    expect(page).not.toMatch(/E-Commerce|fehlt\]/);
    expect(page).toMatch(/Erika Mustermann","Musterstadt, Österreich/);
    expect(page).toMatch(/ohne Gewinnabsicht/);
    expect(text(privacy('de', site))).not.toMatch(/fehlt\]/);
    // A German site, or a commercial one, needs the full postal address.
    expect(missingSiteData({ ...site, country: 'DE' })).toEqual(expect.arrayContaining(['operator.street', 'operator.postalCode', 'operator.phone']));
    expect(missingSiteData({ ...site, commercial: true })).toEqual(['operator.street', 'operator.postalCode']);
  });

  it('names the provider, both contact channels and the statutes of the chosen country', () => {
    const de = text(imprint('de', complete('DE')));
    expect(de).toMatch(/§ 5 DDG/);
    expect(de).toMatch(/Erika Mustermann.*Musterweg 1.*12345 Musterstadt.*Deutschland/);
    expect(de).toMatch(/kontakt@example\.org/);
    expect(de).toMatch(/\+49 30 1234567/);
    const at = text(imprint('de', complete('AT')));
    expect(at).toMatch(/§ 25 Mediengesetz/);
    expect(at).toMatch(/Gegenstand der Website/);
  });

  it('covers what Art. 13 GDPR asks for', () => {
    const p = text(privacy('de', complete('AT')));
    for (const needle of [
      'Verantwortlicher', 'Art. 6 Abs. 1 lit. f', 'berechtigtes Interesse', 'Auftragsverarbeiter', 'außerhalb der EU', 'nach 7 Tagen gelöscht',
      'Auskunft', 'Berichtigung', 'Löschung', 'Einschränkung', 'Datenübertragbarkeit', 'widersprechen', 'Art. 77 DSGVO, § 24 DSG', 'Österreichische Datenschutzbehörde',
      '§ 165 Abs. 3 TKG 2021',
    ]) expect(p).toContain(needle);
    expect(text(privacy('de', complete('DE')))).toContain('§ 25 Abs. 2 Nr. 2 TDDDG');
    // Nothing is said about what does not exist: no data protection officer, no automated decisions.
    expect(p).not.toMatch(/Datenschutzbeauftragte|automatisiert/);
    expect(text(privacy('de', { ...complete('AT'), dataProtectionOfficer: 'Dr. Muster' }))).toContain('Datenschutzbeauftragter: Dr. Muster');
    // An Austrian site names no German statutes.
    expect(p + text(imprint('de', complete('AT', false)))).not.toMatch(/TDDDG|DDG|MStV/);
    // A mailbox at a provider is named, with the transfer outside the EU.
    const gmail = complete('AT', false);
    gmail.operator.mailProvider = { de: 'Beispiel Mail Ltd, Dublin', en: 'Example Mail Ltd, Dublin' };
    gmail.operator.mailOutsideEu = { de: 'USA (Angemessenheitsbeschluss)', en: 'USA (adequacy decision)' };
    expect(text(privacy('en', gmail))).toMatch(/mailbox is run by Example Mail Ltd, Dublin\..*USA \(adequacy decision\)/);
    expect(text(privacy('de', gmail))).toMatch(/Postfach wird von Beispiel Mail Ltd, Dublin betrieben\..*außerhalb der EU.*USA \(Angemessenheitsbeschluss\)/);
  });

  it('does not claim a processing agreement or a storage period the host does not give', () => {
    const site = complete('AT', false);
    site.host = {
      ...site.host, processor: false, logDays: undefined, outsideEu: true,
      logNote: { de: 'Der Hoster nennt keine Speicherdauer.', en: 'The host names no storage period.' },
      outsideEuBasis: { de: 'USA (Angemessenheitsbeschluss)', en: 'USA (adequacy decision)' },
    };
    expect(missingSiteData(site)).toEqual([]);
    const de = text(privacy('de', site));
    expect(de).not.toMatch(/Auftragsverarbeiter|gelöscht\. Der Hoster|fehlt\]/);
    expect(de).toMatch(/in eigener Verantwortung.*Der Hoster nennt keine Speicherdauer\. Der Hoster verarbeitet Daten auch außerhalb der EU.*USA \(Angemessenheitsbeschluss\)/);
    const en = text(privacy('en', site));
    expect(en).not.toMatch(/as a processor|missing\]/);
    expect(en).toMatch(/controller of its own.*The host names no storage period\..*USA \(adequacy decision\)/);
    // Neither a period nor a note: the gap is reported.
    expect(missingSiteData({ ...site, host: { ...site.host, logNote: { de: '', en: '' } } })).toEqual(['host.logDays']);
  });

  it('is complete for the site as configured', () => {
    expect(missingSiteData(SITE)).toEqual([]);
    for (const lang of ['de', 'en'] as const) expect(text(imprint(lang, SITE)) + text(privacy(lang, SITE))).not.toMatch(/fehlt\]|missing\]/);
  });
});
