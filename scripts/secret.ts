// npm run secret -- https://<host>
//
// Makes a new long secret for the organiser page, stores it as a Worker secret
// and writes the login link to orga-link.txt. That file is ignored by git.
import { spawnSync } from 'node:child_process';
import { getRandomValues } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const host = process.argv[2]?.replace(/\/$/, '');
if (!host || !/^https:\/\/[^/]+$/.test(host)) {
  console.error('Usage: npm run secret -- https://<host>');
  process.exit(1);
}
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
let secret = '';
while (secret.length < 32) for (const b of getRandomValues(new Uint8Array(64))) if (b < 216 && secret.length < 32) secret += LETTERS[b % 54];

const put = spawnSync('npx', ['wrangler', 'secret', 'put', 'ORGA_SECRET'], { input: secret, stdio: ['pipe', 'inherit', 'inherit'] });
if (put.status !== 0) process.exit(put.status ?? 1);
writeFileSync('orga-link.txt', `${host}/orga#${secret}\n`, { mode: 0o600 });
console.log('The link to your organiser page is in orga-link.txt. All old logins have ended.');
