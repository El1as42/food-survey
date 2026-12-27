/** No 0 O, 1 I L, 2 Z, 5 S, 6 G, 8 B, U V. G and V stay, their twins are gone. */
export const ALPHABET = 'ACDEFGHJKMNPQRTVWXY3479';
export const CODE_LENGTH = 6;

/** Random code from a cryptographic source. Leftover values are thrown away so every character is equally likely. */
export function newCode(): string {
  const top = Math.floor(256 / ALPHABET.length) * ALPHABET.length;
  let code = '';
  while (code.length < CODE_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < top && code.length < CODE_LENGTH) code += ALPHABET[b % ALPHABET.length];
    }
  }
  return code;
}

/** " k7m 4tq " becomes "K7M4TQ". */
export const cleanCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
