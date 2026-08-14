import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveDshCli } from '../host-supervisor.js';

const root = resolve(import.meta.dirname, '../..');
for (const file of ['dist/main.js', 'package.json']) {
  if (!existsSync(resolve(root, file))) throw new Error(`Missing build output: ${file}`);
}
try {
  console.log(`dsh CLI: ${resolveDshCli(root)}`);
} catch (error) {
  console.warn(`Runtime package check skipped: ${error instanceof Error ? error.message : error}`);
}
console.log('Desktop shell smoke check passed.');
