import type * as A from './ast';
import {
  GLOBAL_NAMES,
  LIST_METHODS,
  STRING_METHODS,
  createGlobals,
  unknownMember,
  type Runtime,
} from './builtins';
import { ENGLISH_HINTS, MalluError, closest, runtimeError, type Position } from './errors';
import { Env, MalluFunction, MalluObject, NativeFunction, display, isTruthy, typeName, type Value } from './values';

export interface IO {
  print(text: string): void;
  input(prompt: string): Promise<string>;
}

export interface RunOptions {
  /** Stop a program after this much running time (time spent waiting for input or sleeping doesn't count). */
  timeLimitMs?: number;
  maxCallDepth?: number;
  /**
   * Called every few thousand steps; the run waits for the promise it returns.
   * The CLI uses it to give Node a moment to notice Ctrl+C during long loops.
   */
  yieldToHost?: () => Promise<void>;
  /** Checked after each yield: return true to stop the program. */
  shouldStop?: () => boolean;
}

/** The message used when the host stops a program (shouldStop returned true). */
export const STOPPED = 'Nirthi. ✋ (Ctrl+C)';

// Control flow signals. These are not errors the user sees.
class ReturnSignal {
  constructor(public value: Value) {}
}
class BreakSignal {
  constructor(public pos: Position) {}
}
class ContinueSignal {
  constructor(public pos: Position) {}
}

/** A value thrown with "eriyu". */
export class ThrownValue extends MalluError {
  constructor(
    public value: Value,
    pos: Position,
  ) {
    super('runtime', `Aarum pidichilla (nokku/pidi illa): ${display(value, true)}`, pos);
  }
}

export class Interpreter {
  private globals = new Env();
  private steps = 0;
  private depth = 0;
  private startedAt = 0;
  private pausedMs = 0;
  private timeLimitMs: number;
  private maxCallDepth: number;
  private yieldToHost?: () => Promise<void>;
  private shouldStop?: () => boolean;
  private rt: Runtime;
  private replScope: Env | null = null;

  constructor(
    io: IO,
    options: RunOptions = {},
  ) {
    this.timeLimitMs = options.timeLimitMs ?? 10_000;
    this.maxCallDepth = options.maxCallDepth ?? 1_000;
    this.yieldToHost = options.yieldToHost;
    this.shouldStop = options.shouldStop;
    this.rt = {
      print: (t) => io.print(t),
      input: (p) => this.paused(() => io.input(p)),
      sleep: (ms) => this.paused(() => new Promise((r) => setTimeout(r, ms))),
      call: (fn, args, pos, label) => this.callFunction(fn, args, pos, label),
    };
    for (const [name, value] of createGlobals(this.rt)) this.globals.define(name, value, true);
  }

  async run(program: A.Program): Promise<void> {
    this.startedAt = Date.now();
    try {
      await this.execBlock(program.body, this.globals);
    } catch (e) {
      throw this.escapedSignal(e);
    }
  }

  /**
   * Run one REPL entry. Names live in a scope kept between entries, and declaring
   * a name again replaces it (handy when retyping a line). Returns the value of a
   * trailing expression so the REPL can show it.
   */
  async runRepl(program: A.Program): Promise<Value> {
    this.startedAt = Date.now();
    this.pausedMs = 0;
    const scope = (this.replScope ??= new Env(this.globals));
    for (const s of program.body) {
      if (s.type === 'VarDecl' || s.type === 'FuncDecl') scope.forget(s.name);
    }
    const body = program.body;
    const last = body[body.length - 1];
    try {
      if (last?.type === 'ExprStmt') {
        await this.execBlock(body.slice(0, -1), scope);
        return await this.eval(last.expr, scope);
      }
      await this.execBlock(body, scope);
      return undefined;
    } catch (e) {
      throw this.escapedSignal(e);
    }
  }

  // ---------- helpers ----------

  /** Run something that waits on the outside world, without counting it against the time limit. */
  private async paused<T>(f: () => Promise<T>): Promise<T> {
    const t0 = Date.now();
    try {
      return await f();
    } finally {
      this.pausedMs += Date.now() - t0;
    }
  }

  /** Count a step. Returns a promise only when the run should pause for the host (rare). */
  private tick(pos: Position): Promise<void> | undefined {
    if (++this.steps % 2000 !== 0) return;
    if (Date.now() - this.startedAt - this.pausedMs > this.timeLimitMs) {
      throw runtimeError(
        `Ee loop nirthunnilla mwone… ${Math.round(this.timeLimitMs / 1000)} second aayi, njan thanne nirthi. 😮‍💨`,
        pos,
      );
    }
    if (!this.yieldToHost) return;
    return this.yieldToHost().then(() => {
      if (this.shouldStop?.()) throw new MalluError('runtime', STOPPED, pos);
    });
  }

  /** Turn a break/continue/return that escaped to the wrong place into a user error. */
  private escapedSignal(e: unknown): unknown {
    if (e instanceof BreakSignal) return runtimeError('"mathi" loop-inte ullil maathrame pattu.', e.pos);
    if (e instanceof ContinueSignal) return runtimeError('"vittekk" loop-inte ullil maathrame pattu.', e.pos);
    if (e instanceof ReturnSignal) return runtimeError('"thirichu" pani-yude ullil maathrame pattu.');
    return e;
  }

  // ---------- statements ----------

  private async execBlock(stmts: A.Stmt[], env: Env): Promise<void> {
    // Functions are hoisted, like JavaScript, so they can be called before they're written.
    for (const s of stmts) {
      if (s.type === 'FuncDecl') env.define(s.name, new MalluFunction(s.name, s.params, s.body, env), false, s.pos);
    }
    for (const s of stmts) await this.exec(s, env);
  }

  private async loopBody(body: A.BlockStmt, env: Env): Promise<'break' | 'continue'> {
    try {
      await this.execBlock(body.body, env);
    } catch (e) {
      if (e instanceof BreakSignal) return 'break';
      if (e instanceof ContinueSignal) return 'continue';
      throw e;
    }
    return 'continue';
  }

  private async exec(s: A.Stmt, env: Env): Promise<void> {
    switch (s.type) {
      case 'VarDecl':
        env.define(s.name, s.init ? await this.eval(s.init, env) : undefined, s.constant, s.pos);
        return;
      case 'FuncDecl':
        return; // hoisted in execBlock
      case 'ExprStmt':
        await this.eval(s.expr, env);
        return;
      case 'BlockStmt':
        return this.execBlock(s.body, new Env(env));
      case 'IfStmt': {
        if (isTruthy(await this.eval(s.test, env))) return this.execBlock(s.then.body, new Env(env));
        if (s.otherwise?.type === 'IfStmt') return this.exec(s.otherwise, env);
        if (s.otherwise) return this.execBlock(s.otherwise.body, new Env(env));
        return;
      }
      case 'WhileStmt':
        while (isTruthy(await this.eval(s.test, env))) {
          const pause = this.tick(s.pos);
          if (pause) await pause;
          if ((await this.loopBody(s.body, new Env(env))) === 'break') break;
        }
        return;
      case 'RangeLoop': {
        const from = await this.eval(s.from, env);
        const to = await this.eval(s.to, env);
        if (typeof from !== 'number' || typeof to !== 'number') {
          throw runtimeError(
            `"muthal ... vare" sankhyakal venam — ${display(from, true)} muthal ${display(to, true)} vare pattilla.`,
            s.pos,
          );
        }
        const step = from <= to ? 1 : -1;
        for (let v = from; step > 0 ? v <= to : v >= to; v += step) {
          const pause = this.tick(s.pos);
          if (pause) await pause;
          const loopEnv = new Env(env);
          loopEnv.define(s.name, v, false);
          if ((await this.loopBody(s.body, loopEnv)) === 'break') break;
        }
        return;
      }
      case 'EachLoop': {
        const iterable = await this.eval(s.iterable, env);
        let items: Value[];
        if (Array.isArray(iterable)) items = iterable;
        else if (typeof iterable === 'string') items = [...iterable];
        else if (iterable instanceof MalluObject) items = [...iterable.props.keys()];
        else throw runtimeError(`"oro ... il" list, vaakku, allenkil vasthu-il maathram — ${typeName(iterable)} pattilla.`, s.pos);
        for (let i = 0; i < items.length; i++) {
          const pause = this.tick(s.pos);
          if (pause) await pause;
          const loopEnv = new Env(env);
          loopEnv.define(s.name, items[i], false);
          if ((await this.loopBody(s.body, loopEnv)) === 'break') break;
        }
        return;
      }
      case 'ReturnStmt':
        throw new ReturnSignal(s.value ? await this.eval(s.value, env) : undefined);
      case 'BreakStmt':
        throw new BreakSignal(s.pos);
      case 'ContinueStmt':
        throw new ContinueSignal(s.pos);
      case 'ThrowStmt':
        throw new ThrownValue(await this.eval(s.value, env), s.pos);
      case 'TryStmt':
        try {
          await this.execBlock(s.block.body, new Env(env));
        } catch (e) {
          if (!(e instanceof MalluError) || e.kind !== 'runtime') throw e;
          const handlerEnv = new Env(env);
          if (s.param) handlerEnv.define(s.param, e instanceof ThrownValue ? e.value : e.message, false);
          await this.execBlock(s.handler.body, handlerEnv);
        }
        return;
    }
  }

  // ---------- functions ----------

  async callFunction(fn: Value, args: Value[], pos: Position, label: string): Promise<Value> {
    if (fn instanceof NativeFunction) return fn.impl(args, pos);
    if (!(fn instanceof MalluFunction)) {
      throw runtimeError(`${label} oru pani alla, verum ${typeName(fn)} aanu — athine vilikkan pattilla.`, pos);
    }
    if (this.depth >= this.maxCallDepth) {
      throw runtimeError(
        `Pani-kkullil pani-kkullil pani… ${this.maxCallDepth} thavana aayi, stack niranju ishtaa! Recursion nirthaan oru condition vekku.`,
        pos,
      );
    }
    const pause = this.tick(pos);
    if (pause) await pause;
    const env = new Env(fn.closure);
    fn.params.forEach((p, i) => env.define(p, args[i], false));
    this.depth++;
    try {
      await this.execBlock(fn.body.body, env);
      return undefined;
    } catch (e) {
      if (e instanceof ReturnSignal) return e.value;
      throw this.escapedSignal(e);
    } finally {
      this.depth--;
    }
  }

  // ---------- expressions ----------

  private async eval(e: A.Expr, env: Env): Promise<Value> {
    switch (e.type) {
      case 'NumberLit':
      case 'StringLit':
      case 'BoolLit':
        return e.value;
      case 'NullLit':
        return null;
      case 'UndefinedLit':
        return undefined;
      case 'TemplateLit': {
        let out = '';
        for (const p of e.parts) out += typeof p === 'string' ? p : display(await this.eval(p, env));
        return out;
      }
      case 'Ident':
        return this.lookup(e.name, env, e.pos);
      case 'ArrayLit': {
        const items: Value[] = [];
        for (const item of e.items) items.push(await this.eval(item, env));
        return items;
      }
      case 'ObjectLit': {
        const obj = new MalluObject();
        for (const p of e.props) obj.props.set(p.key, await this.eval(p.value, env));
        return obj;
      }
      case 'FuncExpr': {
        if (!e.name) return new MalluFunction('', e.params, e.body, env);
        const selfEnv = new Env(env);
        const fn = new MalluFunction(e.name, e.params, e.body, selfEnv);
        selfEnv.define(e.name, fn, true);
        return fn;
      }
      case 'Unary': {
        const v = await this.eval(e.arg, env);
        if (e.op === '!') return !isTruthy(v);
        if (typeof v !== 'number') throw runtimeError(`"${e.op}" sankhya-kku maathram — ${typeName(v)} kittiyathu.`, e.pos);
        return e.op === '-' ? -v : v;
      }
      case 'Binary':
        return this.binary(e.op, await this.eval(e.left, env), await this.eval(e.right, env), e.pos);
      case 'Logical': {
        const left = await this.eval(e.left, env);
        if (e.op === '&&') return isTruthy(left) ? this.eval(e.right, env) : left;
        return isTruthy(left) ? left : this.eval(e.right, env);
      }
      case 'Conditional':
        return isTruthy(await this.eval(e.test, env)) ? this.eval(e.then, env) : this.eval(e.otherwise, env);
      case 'Assign': {
        let value = await this.eval(e.value, env);
        if (e.op !== '=') {
          const current = await this.eval(e.target, env);
          value = this.binary(e.op.slice(0, -1) as A.Binary['op'], current, value, e.pos);
        }
        await this.store(e.target, value, env);
        return value;
      }
      case 'Update': {
        const current = await this.eval(e.target, env);
        if (typeof current !== 'number') {
          throw runtimeError(`"${e.op}" sankhya-kku maathram — ${typeName(current)} kittiyathu.`, e.pos);
        }
        const next = e.op === '++' ? current + 1 : current - 1;
        await this.store(e.target, next, env);
        return e.prefix ? next : current;
      }
      case 'Call': {
        const callee = await this.eval(e.callee, env);
        const args: Value[] = [];
        for (const a of e.args) args.push(await this.eval(a, env));
        return this.callFunction(callee, args, e.pos, calleeLabel(e.callee));
      }
      case 'Member':
        return this.getMember(await this.eval(e.object, env), e.name, e.pos);
      case 'Index':
        return this.getIndex(await this.eval(e.object, env), await this.eval(e.index, env), e.pos);
    }
  }

  private lookup(name: string, env: Env, pos: Position): Value {
    const b = env.get(name);
    if (b) return b.value;
    const english = ENGLISH_HINTS[name];
    if (english) throw runtimeError(`"${name}" JavaScript aanu, gadi! MalluScript-il "${english}" upayogikku.`, pos);
    const guess = closest(name, new Set([...env.names(), ...GLOBAL_NAMES]));
    const hint = guess ? ` "${guess}" aano udheshichathu?` : ' Aadyam "vekku" cheyyu.';
    throw runtimeError(`"${name}" aara? Ivane njan ariyilla.${hint}`, pos);
  }

  private binary(op: A.Binary['op'], a: Value, b: Value, pos: Position): Value {
    switch (op) {
      case '==':
        return a === b;
      case '!=':
        return a !== b;
      case '+':
        if (typeof a === 'number' && typeof b === 'number') return a + b;
        if (typeof a === 'string' || typeof b === 'string') return display(a) + display(b);
        throw runtimeError(`${typeName(a)}-um ${typeName(b)}-um koottan (+) pattilla.`, pos);
      case '<':
      case '>':
      case '<=':
      case '>=': {
        const ok = (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string');
        if (!ok) throw runtimeError(`${typeName(a)}-um ${typeName(b)}-um "${op}" vechu compare cheyyan pattilla.`, pos);
        const x = a as number | string;
        const y = b as number | string;
        return op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y;
      }
    }
    if (typeof a !== 'number' || typeof b !== 'number') {
      throw runtimeError(`"${op}" sankhyakalkku maathram — ${typeName(a)}-um ${typeName(b)}-um kittiyathu.`, pos);
    }
    switch (op) {
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '**':
        return a ** b;
      case '/':
        if (b === 0) throw runtimeError('Poojyam (0) kondu harikkan pattilla mwone. Kanakku maash vazhakku parayum!', pos);
        return a / b;
      case '%':
        if (b === 0) throw runtimeError('Poojyam (0) kondu % edukkan pattilla mwone.', pos);
        return a % b;
    }
  }

  private getMember(obj: Value, name: string, pos: Position): Value {
    if (obj === null || obj === undefined) {
      throw runtimeError(`${display(obj)}-il ninnu ".${name}" edukkan pattilla — avide onnum illa ishtaa.`, pos);
    }
    if (obj instanceof MalluObject) {
      if (obj.props.has(name)) return obj.props.get(name);
      return undefined;
    }
    if (Array.isArray(obj) || typeof obj === 'string') {
      if (name === 'neelam') return obj.length;
      const table = Array.isArray(obj) ? LIST_METHODS : STRING_METHODS;
      const method = Object.hasOwn(table, name) ? table[name] : undefined;
      if (!method) throw unknownMember(name, typeName(obj), ['neelam', ...Object.keys(table)], pos);
      return new NativeFunction(name, (args, p) => method(obj, args, p, this.rt));
    }
    throw runtimeError(`${typeName(obj)}-il ".${name}" enna sadhanam illa.`, pos);
  }

  private getIndex(obj: Value, index: Value, pos: Position): Value {
    if (Array.isArray(obj) || typeof obj === 'string') {
      if (typeof index !== 'number' || !Number.isInteger(index)) {
        throw runtimeError(`${typeName(obj)}-inte index oru poorna sankhya aayirikkanam — ${display(index, true)} pattilla.`, pos);
      }
      return obj[index];
    }
    if (obj instanceof MalluObject) return obj.props.get(display(index));
    throw runtimeError(`${typeName(obj)}-il [ ] vechu edukkan pattilla.`, pos);
  }

  private async store(target: A.AssignTarget, value: Value, env: Env): Promise<void> {
    if (target.type === 'Ident') {
      if (!env.assign(target.name, value, target.pos)) {
        throw runtimeError(`"${target.name}" ithuvare vekku cheythittilla. Aadyam "vekku ${target.name} = ..." ennu ezhuthu.`, target.pos);
      }
      return;
    }
    const obj = await this.eval(target.object, env);
    if (target.type === 'Member') {
      if (!(obj instanceof MalluObject)) throw runtimeError(`${typeName(obj)}-il ".${target.name}" maattan pattilla.`, target.pos);
      obj.props.set(target.name, value);
      return;
    }
    const index = await this.eval(target.index, env);
    if (Array.isArray(obj)) {
      if (typeof index !== 'number' || !Number.isInteger(index) || index < 0) {
        throw runtimeError(`List-inte index 0 allenkil athil kooduthal ulla poorna sankhya aayirikkanam.`, target.pos);
      }
      if (index > 100_000_000) throw runtimeError('Ithrem valya list venda ishtaa.', target.pos);
      obj[index] = value;
      return;
    }
    if (obj instanceof MalluObject) {
      obj.props.set(display(index), value);
      return;
    }
    throw runtimeError(`${typeName(obj)}-il [ ] vechu maattan pattilla.`, target.pos);
  }
}

function calleeLabel(e: A.Expr): string {
  if (e.type === 'Ident') return `"${e.name}"`;
  if (e.type === 'Member') return `".${e.name}"`;
  return 'Ithu';
}
