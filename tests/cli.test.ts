// Tests the built `mallu` command the way people will use it: as a separate process.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';
import { Interpreter, parse } from '../src';

const CLI = 'dist/mallu.js';

function mallu(args: string[], input = '') {
  const r = spawnSync('node', [CLI, ...args], { input, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { out: r.stdout, err: r.stderr, code: r.status };
}

beforeAll(() => {
  execFileSync('npx', ['vite', 'build', '--config', 'vite.cli.config.ts', '--logLevel', 'error']);
}, 60_000);

describe('mallu command', () => {
  test('runs a file', () => {
    const r = mallu(['examples/04-fizzbuzz.mallu']);
    expect(r.code).toBe(0);
    expect(r.out.split('\n').slice(0, 5)).toEqual(['1', '2', 'Kidu', '4', 'Polichu']);
  });

  test('reads chodikku() answers from piped input', () => {
    const r = mallu(['-e', 'vekku a = chodikku("A? ")\nvekku b = chodikku("B? ")\nparayu(sankhya(a) + sankhya(b))'], '4\n5\n');
    expect(r.out).toBe('A? B? 9\n');
  });

  test('errors go to stderr with the line and a caret, and exit 1', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mallu-'));
    const file = join(dir, 'bad.mallu');
    writeFileSync(file, 'vekku amount = 5\nparayu(amout)\n');
    const r = mallu([file]);
    expect(r.code).toBe(1);
    expect(r.out).toBe('');
    expect(r.err).toContain('Odumbol pishaku — bad.mallu:2:8');
    expect(r.err).toContain(' 2 | parayu(amout)');
    expect(r.err).toContain('|        ^');
    expect(r.err).toContain('amount');
  });

  test('syntax errors are reported before anything runs', () => {
    const r = mallu(['-e', 'parayu("first")\nlet x = 1']);
    expect(r.code).toBe(1);
    expect(r.out).toBe('');
    expect(r.err).toContain('Ezhuthil pishaku');
  });

  test('no time limit on your own machine', () => {
    // 12 million steps would trip the playground's 10 second limit on a slow machine; here it must just finish.
    const r = mallu(['-e', 'vekku n = 0\noro i 1 muthal 300000 vare { n += i }\nparayu(n)']);
    expect(r.code).toBe(0);
    expect(r.out).toBe('45000150000\n');
  });

  test('js shows the JavaScript version', () => {
    const r = mallu(['js', 'examples/01-hello.mallu']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('console.log("Namaskaram, Lokam! 🙏");');
  });

  test('missing file and unknown option', () => {
    expect(mallu(['nope.mallu']).err).toContain('"nope.mallu" enna file kandilla');
    expect(mallu(['--nope']).code).toBe(1);
  });

  test('--version and --help', () => {
    expect(mallu(['--version']).out.trim()).toMatch(/^\d+\.\d+\.\d+$/);
    expect(mallu(['--help']).out).toContain('mallu <file.mallu>');
  });

  test('REPL keeps variables, shows values, and handles multi-line blocks', () => {
    const r = mallu([], 'vekku x = 5\nx * 2\npani koottu(a, b) {\n  thirichu a + b\n}\nkoottu(x, 3)\nvekku x = 10\nx\nparayu("hai")\nfoo\n[1, "a"]\n');
    expect(r.out).toBe('10\n8\n10\nhai\n[1, "a"]\n');
    expect(r.err).toContain('"foo" aara?');
  });
});

describe('host hooks', () => {
  test('shouldStop ends a loop that never finishes', async () => {
    let yields = 0;
    const interp = new Interpreter(
      { print: () => {}, input: async () => '' },
      { timeLimitMs: Infinity, yieldToHost: async () => void yields++, shouldStop: () => yields >= 3 },
    );
    await expect(interp.run(parse('1 ullidatholam { }'))).rejects.toThrow('Nirthi');
    expect(yields).toBe(3);
  });
});
