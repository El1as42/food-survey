/** The message each person gets. The names of the parts stay in one place, so the tests can check them. */
export const inviteText = (name: string, host: string, code: string): string =>
  `Hi ${name}, hier kannst du dir dein Essen aussuchen:\n${host}/#${code}\nFalls der Link nicht geht, gib auf der Seite den Code ${code} ein.`;

/** The # has to become %23 here, otherwise WhatsApp cuts the code off. */
export const whatsappLink = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;
