import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = resolve(import.meta.dirname, '../..');
const stageDir = resolve(projectRoot, '.runtime-stage');
const rootPackage = JSON.parse(readFileSync(resolve(projectRoot, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
};
const dependencies = rootPackage.dependencies;
const runtimeDependencies = Object.fromEntries(
  ['@deepseek-ai/dsh', '@deepseek-ai/dsh-web-frontend'].map(name => [name, dependencies[name]])
);

rmSync(stageDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });
writeFileSync(resolve(stageDir, 'package.json'), JSON.stringify({
  name: 'deepseek-harness-embedded-runtime',
  private: true,
  dependencies: runtimeDependencies
}, null, 2));

const result = spawnSync('npm', ['install', '--omit=dev', '--ignore-scripts=false', '--no-audit', '--no-fund'], {
  cwd: stageDir,
  stdio: 'inherit',
  shell: process.platform === 'win32'
});
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`Staged production runtime at ${stageDir}`);
