import { ChildProcess, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const READY_URL = /\bdsh web:\s*(https?:\/\/127\.0\.0\.1:\d+\/?\S*)/i;
const FALLBACK_URL = /\b(https?:\/\/127\.0\.0\.1:\d+\/?\S*)/i;

export interface HostOptions {
  electronExecutable: string;
  runtimeRoot: string;
  timeoutMs?: number;
  extraEnv?: NodeJS.ProcessEnv;
}

export function resolveDshCli(runtimeRoot: string): string {
  const packageJsonPath = resolve(runtimeRoot, 'node_modules/@deepseek-ai/dsh/package.json');
  if (!existsSync(packageJsonPath)) {
    throw new Error(`DeepSeek Harness runtime is missing: ${packageJsonPath}`);
  }
  const manifest = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
    bin?: string | Record<string, string>;
  };
  const bin = typeof manifest.bin === 'string'
    ? manifest.bin
    : manifest.bin?.dsh ?? Object.values(manifest.bin ?? {})[0];
  if (!bin) throw new Error('@deepseek-ai/dsh does not publish a CLI bin entry.');
  return isAbsolute(bin) ? bin : resolve(dirname(packageJsonPath), bin);
}

export class HostSupervisor extends EventEmitter {
  private child?: ChildProcess;
  private stopping = false;

  async start(options: HostOptions): Promise<URL> {
    if (this.child) throw new Error('Harness host is already running.');
    const cli = resolveDshCli(options.runtimeRoot);
    this.stopping = false;
    const child = spawn(options.electronExecutable, [cli, 'web', '--host', '127.0.0.1', '--port', '0'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ...options.extraEnv,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production'
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    });
    this.child = child;

    return await new Promise<URL>((resolveReady, reject) => {
      let settled = false;
      let output = '';
      const finish = (error?: Error, url?: URL) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        error ? reject(error) : resolveReady(url!);
      };
      const inspect = (chunk: Buffer) => {
        const text = chunk.toString();
        output = (output + text).slice(-16_384);
        this.emit('log', text);
        const match = output.match(READY_URL) ?? output.match(FALLBACK_URL);
        if (match) finish(undefined, new URL(match[1]));
      };
      child.stdout?.on('data', inspect);
      child.stderr?.on('data', inspect);
      child.once('error', error => finish(error));
      child.once('exit', (code, signal) => {
        this.child = undefined;
        const message = `Harness host exited (${signal ?? `code ${code}`}).`;
        if (!settled) finish(new Error(`${message}\n${output}`));
        if (!this.stopping) this.emit('unexpected-exit', new Error(message));
      });
      const timer = setTimeout(() => {
        void this.stop();
        finish(new Error(`Harness host did not become ready within ${options.timeoutMs ?? 90_000} ms.\n${output}`));
      }, options.timeoutMs ?? 90_000);
    });
  }

  async stop(): Promise<void> {
    const child = this.child;
    if (!child) return;
    this.stopping = true;
    await new Promise<void>(resolveStopped => {
      const terminate = (force = false) => {
        if (process.platform === 'win32') child.kill();
        else child.kill(force ? 'SIGKILL' : 'SIGTERM');
      };
      const forceTimer = setTimeout(() => terminate(true), 5_000);
      child.once('exit', () => {
        clearTimeout(forceTimer);
        this.child = undefined;
        resolveStopped();
      });
      terminate();
    });
  }
}

export function sourceProjectRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}
