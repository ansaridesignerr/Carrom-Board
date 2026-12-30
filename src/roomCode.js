// A room code is six characters; the database token is the code padded to 32 characters.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => LETTERS[n % LETTERS.length]).join('').padEnd(32, '0');
export const codeOf = (token = '') => (/^[a-z2-9]{6}0{26}$/.test(token) ? token.slice(0, 6).toUpperCase() : '');
export const tokenFrom = (text) => { const v = text.trim().split('/').pop().toLowerCase(); return v.length === 6 ? v.padEnd(32, '0') : v; };
