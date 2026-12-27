/**
 * The two limits. Change them here and nowhere else, the messages follow.
 * Guests only hear about them when they try to go over one.
 */
export const LIMITS = {
  /** Items per person. */
  items: 2,
  /** Cents per person, extras included. Exactly this much is still fine. */
  total: 2000,
};

const WORDS = ['null', 'eine Sache', 'zwei', 'drei', 'vier', 'fünf', 'sechs'];

export const tooManyItems = (): string =>
  LIMITS.items === 1
    ? 'Mehr als eine Sache geht leider nicht.'
    : `Mehr als ${WORDS[LIMITS.items] ?? LIMITS.items} Sachen gehen leider nicht.`;

export const tooExpensive = (): string => {
  const euro = LIMITS.total / 100;
  return `Damit wärst du über ${Number.isInteger(euro) ? euro : euro.toFixed(2).replace('.', ',')} €. Nimm lieber was Kleineres.`;
};
