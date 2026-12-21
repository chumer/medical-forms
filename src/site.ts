// Who runs this site. Shown in the legal notice (/impressum) and the privacy policy (/datenschutz).
// Empty fields appear as "[… fehlt]" on those pages; the pages show a warning, the build prints
// one and a test fails.

export interface SiteConfig {
  /** Law the legal notice follows: 'DE' (§ 5 DDG, § 18 MStV) or 'AT' (§ 25 MedienG, § 5 ECG). */
  country: 'DE' | 'AT' | '';
  /**
   * Does the site pursue commercial purposes (incl. advertising or sponsoring)? Austria: a
   * non-commercial site only has the "small" disclosure duty of § 25 MedienG (name, object of the
   * site, place of residence); the full postal address of § 5 ECG is required for commercial sites.
   */
  commercial: boolean;
  /** The person or organisation responsible for the site (also the controller under the GDPR). */
  operator: {
    name: string;
    /** Street and number; a P.O. box is not enough. Not needed for a non-commercial Austrian site. */
    street: string;
    /** Not needed for a non-commercial Austrian site. */
    postalCode: string;
    city: string;
    email: string;
    /**
     * Who runs the mailbox, if it is not the operator's own server: name and address of the mail
     * provider and, if it processes data outside the EU/EEA, where and on which basis. '' = own server.
     */
    mailProvider: { de: string; en: string };
    mailOutsideEu: { de: string; en: string };
    /** Germany: a second fast way of contact besides email is required; a phone number is the safe choice. */
    phone: string;
  };
  /** Contact of the data protection officer, if one is appointed ('' = none). */
  dataProtectionOfficer: string;
  /**
   * The web host that delivers the pages.
   * Check with the host which connection data it logs; the privacy policy lists the usual set.
   */
  host: {
    name: string;
    /** Postal address incl. country. */
    address: string;
    /**
     * Is there a data processing agreement with the host (Art. 28 GDPR)? Paid hosting usually comes
     * with one; a free service such as GitHub Pages does not, and the host then processes the
     * connection data as a controller of its own.
     */
    processor: boolean;
    /** How long the host keeps server log files, in days; undefined if the host does not say. */
    logDays: number | undefined;
    /** If the host names no period: what it does say about the log data, as a full sentence. */
    logNote: { de: string; en: string };
    /** Does the host process data outside the EU/EEA? */
    outsideEu: boolean | undefined;
    /** If so: where, and on which basis, e.g. "USA (EU-U.S. Data Privacy Framework)". */
    outsideEuBasis: { de: string; en: string };
  };
  /** Data protection authority competent for the operator. Austria: filled in automatically. */
  authority: { name: string; url: string };
  /** Date of the last change to the legal texts (ISO). */
  updated: string;
}

export const SITE: SiteConfig = {
  country: 'AT',
  commercial: false,
  operator: {
    name: 'Christian Humer', street: '', postalCode: '', city: 'Linz', email: 'christian.humer@gmail.com', phone: '',
    mailProvider: {
      de: 'Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland (Gmail)',
      en: 'Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland (Gmail)',
    },
    mailOutsideEu: {
      de: 'USA (Google LLC; Angemessenheitsbeschluss der EU-Kommission, EU-U.S. Data Privacy Framework)',
      en: 'USA (Google LLC; adequacy decision of the EU Commission, EU-U.S. Data Privacy Framework)',
    },
  },
  dataProtectionOfficer: '',
  // GitHub Pages, see https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection
  host: {
    name: 'GitHub, Inc. (GitHub Pages)',
    address: '88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA',
    processor: false,
    logDays: undefined,
    logNote: {
      de: 'GitHub speichert nach eigenen Angaben die IP-Adresse der Besucher:innen zu Sicherheitszwecken und nennt dafür keine Speicherdauer (Datenschutzerklärung von GitHub: https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). Wir selbst erhalten keine Protokolldaten.',
      en: 'GitHub states that it logs and stores the visitor\'s IP address for security purposes and names no storage period (GitHub Privacy Statement: https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). We ourselves receive no log data.',
    },
    outsideEu: true,
    outsideEuBasis: {
      de: 'USA (GitHub, Inc.; Angemessenheitsbeschluss der EU-Kommission, EU-U.S. Data Privacy Framework)',
      en: 'USA (GitHub, Inc.; adequacy decision of the EU Commission, EU-U.S. Data Privacy Framework)',
    },
  },
  authority: { name: '', url: '' },
  updated: '2026-12-21',
};
