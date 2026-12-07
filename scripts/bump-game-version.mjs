// Run once while preparing a new approved production release, not on preview builds.
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../game/version.json', import.meta.url);
const { major, minor } = JSON.parse(await readFile(file, 'utf8'));
if (!Number.isSafeInteger(major) || major < 0 ||
    !Number.isSafeInteger(minor) || minor < 0 || minor >= Number.MAX_SAFE_INTEGER) {
  throw new Error('Invalid game version');
}
const next = { major, minor: minor + 1 };
if (!process.argv.includes('--dry-run')) {
  await writeFile(file, JSON.stringify(next, null, 2) + '\n');
}
console.log(`V${major}.${minor} → V${next.major}.${next.minor}`);
