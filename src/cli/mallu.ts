// The `mallu` command: run .mallu files, open a REPL, or show the JavaScript version.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { createInterface, type Interface } from 'node:readline';
import { Interpreter, MalluError, display, generateJS, parse, toMalluError, type IO } from '../index';
import { tokenize } from '../lexer';
import { STOPPED } from '../interpreter';

declare const __MALLU_VERSION__: string;
const VERSION = typeof __MALLU_VERSION__ === 'string' ? __MALLU_VERSION__ : 'dev';

// ---------- colours ----------

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = paint('31');
const gold = paint('33');
const green = paint('32');
const dim = paint('2');
const bold = paint('1');

// ---------- reading lines (for chodikku and the REPL) ----------

/**
 * One line source for the whole process. Lines that arrive before anyone asks
 * for them (piped input) are queued, so none get lost.
 */
class LineReader {
  private rl: Interface | null = null;
  private queue: string[] = [];
  private waiting: ((line: string | null) => void) | null = null;
  private closed = false;
  /** What Ctrl+C does while this reader owns the terminal. Default: quit. */
  onInterrupt: () => void = () => {
    process.stdout.write('\n');
    process.exit(130);
  };

  constructor(private terminal: boolean) {}

  private open(): Interface {
    if (this.rl) return this.rl;
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: this.terminal });
    rl.on('line', (line) => {
      if (this.waiting) this.settle(line);
      else this.queue.push(line);
    });
    rl.on('close', () => {
      this.closed = true;
      this.settle(null);
    });
    rl.on('SIGINT', () => this.onInterrupt());
    this.rl = rl;
    return rl;
  }

  private settle(line: string | null): void {
    const w = this.waiting;
    this.waiting = null;
    w?.(line);
  }

  get isWaiting(): boolean {
    return this.waiting !== null;
  }

  /** Give up on the line being waited for (it resolves null). */
  cancel(): void {
    this.settle(null);
  }

  /** Show the current prompt again, on a fresh line. */
  reprompt(prompt: string): void {
    if (!this.rl || !this.terminal) return;
    (this.rl as unknown as { line: string }).line = ''; // drop what was half-typed
    this.rl.setPrompt(prompt);
    this.rl.prompt();
  }

  /** Show a prompt and wait for one line. Resolves null at end of input. */
  next(prompt: string): Promise<string | null> {
    const rl = this.open();
    if (this.queue.length) {
      if (!this.terminal) process.stdout.write(prompt);
      return Promise.resolve(this.queue.shift()!);
    }
    if (this.closed) return Promise.resolve(null);
    if (this.terminal) {
      rl.setPrompt(prompt);
      rl.prompt();
    } else process.stdout.write(prompt);
    return new Promise((resolve) => {
      this.waiting = resolve;
    });
  }

  close(): void {
    this.rl?.close();
  }
}

/** Lets Ctrl+C stop a running program: it asks for it, the interpreter notices at its next pause. */
class StopSwitch {
  requested = false;
  options = {
    // No time limit on your own machine: Ctrl+C stops a runaway loop instead.
    timeLimitMs: Infinity,
    yieldToHost: () => new Promise<void>((r) => setImmediate(r)),
    shouldStop: () => this.requested,
  };
}

function makeIO(lines: LineReader, stop: StopSwitch): IO {
  return {
    print: (text) => process.stdout.write(text + '\n'),
    input: async (prompt) => {
      const line = await lines.next(prompt);
      if (stop.requested) throw new MalluError('runtime', STOPPED);
      if (line === null) throw new MalluError('runtime', 'chodikku() — input onnum kittiyilla (input theernnu poyi).');
      return line;
    },
  };
}

// ---------- error display ----------

function showError(err: MalluError, source: string, file: string): void {
  if (err.message === STOPPED) {
    process.stdout.write(gold('\nNirthi. ✋') + '\n');
    return;
  }
  const label = err.kind === 'syntax' ? 'Ezhuthil pishaku' : 'Odumbol pishaku';
  const where = err.pos ? `${file}:${err.pos.line}:${err.pos.col}` : file;
  const out: string[] = [`${red(bold(label))} ${dim('—')} ${where}`];
  if (err.pos) {
    const lineText = source.split('\n')[err.pos.line - 1];
    if (lineText !== undefined) {
      const num = String(err.pos.line);
      const pad = ' '.repeat(num.length);
      out.push(`${dim(` ${num} |`)} ${lineText}`);
      out.push(`${dim(` ${pad} |`)} ${' '.repeat(Math.max(0, err.pos.col - 1))}${red('^')}`);
    }
  }
  out.push(`  ${err.message}`);
  process.stderr.write(out.join('\n') + '\n');
}

// ---------- commands ----------

const HELP = `${gold(bold('🥥 MalluScript'))} ${dim('v' + VERSION)} — code ezhuthu, Malayalathil.

${bold('Upayogam (usage):')}
  mallu                     REPL thurakkum (type cheythu odikkam)
  mallu <file.mallu>        file odikkum
  mallu js <file.mallu>     JavaScript version kaanikkum
  mallu -e "<code>"         oru line code odikkum
  mallu --version           version
  mallu --help              ee sahayam

${bold('Udaharanam (example):')}
  ${dim('// hello.mallu')}
  vekku peru = "Unni"
  parayu(\`Namaskaram, \${peru}!\`)

  $ mallu hello.mallu
  Namaskaram, Unni!`;

function readSource(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    process.stderr.write(`${red('Ayyo!')} "${file}" enna file kandilla.\n`);
    process.exit(1);
  }
}

async function runSource(source: string, file: string): Promise<number> {
  const lines = new LineReader(false);
  const stop = new StopSwitch();
  process.on('SIGINT', () => {
    process.stdout.write('\n');
    process.exit(130);
  });
  let error: MalluError | null = null;
  try {
    const program = parse(source);
    await new Interpreter(makeIO(lines, stop), stop.options).run(program);
  } catch (e) {
    error = toMalluError(e);
  }
  lines.close();
  if (error) {
    showError(error, source, file);
    return 1;
  }
  return 0;
}

function showJS(file: string): number {
  const source = readSource(file);
  try {
    process.stdout.write(generateJS(parse(source)) + '\n');
    return 0;
  } catch (e) {
    showError(toMalluError(e), source, basename(file));
    return 1;
  }
}

/** True when the code so far has unclosed brackets or strings, so the REPL should keep reading. */
function needsMore(code: string): boolean {
  try {
    let depth = 0;
    for (const t of tokenize(code)) {
      if (t.type !== 'punct') continue;
      if (t.value === '{' || t.value === '(' || t.value === '[') depth++;
      else if (t.value === '}' || t.value === ')' || t.value === ']') depth--;
    }
    return depth > 0;
  } catch (e) {
    // An unfinished string or template literal: wait for the rest.
    return e instanceof MalluError && /template string|comment \*\/|kaananilla/.test(e.message);
  }
}

async function repl(): Promise<number> {
  const terminal = !!process.stdin.isTTY;
  const lines = new LineReader(terminal);
  const stop = new StopSwitch();
  const interp = new Interpreter(makeIO(lines, stop), stop.options);
  let running = false;
  let buffer = '';
  const mainPrompt = () => (buffer ? dim('  ...> ') : gold('mallu> '));

  // Ctrl+C: stop the running program, or throw away the half-typed entry. Never quits (Ctrl+D does).
  lines.onInterrupt = () => {
    if (running) {
      stop.requested = true;
      if (lines.isWaiting) lines.cancel(); // it was waiting on chodikku()
      return;
    }
    process.stdout.write(buffer ? '\n' : dim('\n(purathu pokaan .purathu allenkil Ctrl+D)\n'));
    buffer = '';
    lines.reprompt(mainPrompt());
  };

  if (terminal) {
    process.stdout.write(
      `${gold(bold('🥥 MalluScript'))} ${dim('v' + VERSION)}\n` +
        dim('Code type cheythu Enter adikku. ".sahayam" for help, ".purathu" (or Ctrl+D) to exit.\n'),
    );
  }

  for (;;) {
    const prompt = terminal ? mainPrompt() : '';
    const line = await lines.next(prompt);
    if (line === null) break;

    if (!buffer) {
      const cmd = line.trim();
      if (cmd === '.purathu' || cmd === '.exit') break;
      if (cmd === '.sahayam' || cmd === '.help') {
        process.stdout.write(
          '  .purathu   purathu pokaan (exit)\n  .maykku    screen clear cheyyaan\n  .sahayam   ee list\n' +
            dim('  Multi-line code: "{" thurannal close cheyyunnathu vare type cheyyam.\n'),
        );
        continue;
      }
      if (cmd === '.maykku' || cmd === '.clear') {
        process.stdout.write('\x1b[2J\x1b[H');
        continue;
      }
      if (!cmd) continue;
    }

    buffer += (buffer ? '\n' : '') + line;
    if (needsMore(buffer)) continue;
    const source = buffer;
    buffer = '';

    running = true;
    stop.requested = false;
    try {
      const value = await interp.runRepl(parse(source));
      if (value !== undefined) process.stdout.write(green(display(value, true)) + '\n');
    } catch (e) {
      showError(toMalluError(e), source, 'repl');
    } finally {
      running = false;
    }
  }
  lines.close();
  if (terminal) process.stdout.write(dim('Pinne kaanam! 👋\n'));
  return 0;
}

// ---------- main ----------

async function main(argv: string[]): Promise<number> {
  const [first, second] = argv;
  if (first === undefined) return repl();
  if (first === '--help' || first === '-h' || first === 'help') {
    process.stdout.write(HELP + '\n');
    return 0;
  }
  if (first === '--version' || first === '-v') {
    process.stdout.write(VERSION + '\n');
    return 0;
  }
  if (first === 'js' || first === '--js') {
    if (!second) {
      process.stderr.write(`${red('Ayyo!')} Etha file? Udaharanam: mallu js hello.mallu\n`);
      return 1;
    }
    return showJS(second);
  }
  if (first === '-e' || first === '--eval') {
    if (second === undefined) {
      process.stderr.write(`${red('Ayyo!')} -e kazhinju code venam. Udaharanam: mallu -e 'parayu("hai")'\n`);
      return 1;
    }
    return runSource(second, '-e');
  }
  if (first.startsWith('-')) {
    process.stderr.write(`${red('Ayyo!')} "${first}" enna option ariyilla. mallu --help nokku.\n`);
    return 1;
  }
  return runSource(readSource(first), basename(first));
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e) => {
    process.stderr.write(`MalluScript-inu thanne oru pishaku pattiyathaa: ${String(e)}\n`);
    process.exit(70);
  },
);
