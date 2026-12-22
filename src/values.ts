import type { BlockStmt } from './ast';
import { runtimeError, type Position } from './errors';

export class MalluObject {
  props = new Map<string, Value>();
  constructor(entries?: Iterable<[string, Value]>) {
    if (entries) for (const [k, v] of entries) this.props.set(k, v);
  }
}

export class MalluFunction {
  constructor(
    public name: string,
    public params: string[],
    public body: BlockStmt,
    public closure: Env,
  ) {}
}

export type NativeImpl = (args: Value[], pos: Position) => Value | Promise<Value>;

export class NativeFunction {
  constructor(
    public name: string,
    public impl: NativeImpl,
  ) {}
}

export type Value =
  | number
  | string
  | boolean
  | null
  | undefined
  | Value[]
  | MalluObject
  | MalluFunction
  | NativeFunction;

export function typeName(v: Value): string {
  if (v === null) return 'onnumilla';
  if (v === undefined) return 'ariyilla';
  if (typeof v === 'number') return 'sankhya';
  if (typeof v === 'string') return 'vaakku';
  if (typeof v === 'boolean') return 'sheri/thettu';
  if (Array.isArray(v)) return 'list';
  if (v instanceof MalluObject) return 'vasthu';
  return 'pani';
}

export function isTruthy(v: Value): boolean {
  if (v === null || v === undefined || v === false || v === '' || v === 0) return false;
  if (typeof v === 'number' && Number.isNaN(v)) return false;
  return true;
}

export function display(v: Value, nested = false, seen = new Set<unknown>()): string {
  if (v === null) return 'onnumilla';
  if (v === undefined) return 'ariyilla';
  if (v === true) return 'sheri';
  if (v === false) return 'thettu';
  if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v);
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v;
  if (v instanceof MalluFunction || v instanceof NativeFunction) return `[pani ${v.name || '(perillatha)'}]`;
  if (seen.has(v)) return Array.isArray(v) ? '[...]' : '{...}';
  seen.add(v);
  let out: string;
  if (Array.isArray(v)) {
    out = `[${v.map((x) => display(x, true, seen)).join(', ')}]`;
  } else {
    const entries = [...v.props].map(([k, x]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${display(x, true, seen)}`);
    out = entries.length ? `{ ${entries.join(', ')} }` : '{}';
  }
  seen.delete(v);
  return out;
}

interface Binding {
  value: Value;
  constant: boolean;
}

export class Env {
  private vars = new Map<string, Binding>();
  constructor(public parent: Env | null = null) {}

  define(name: string, value: Value, constant: boolean, pos?: Position): void {
    if (this.vars.has(name)) {
      throw runtimeError(`"${name}" ee block-il munpe thanne undu. Puthiya peru kodukku, allenkil "vekku" illathe "${name} = ..." ennu ezhuthu.`, pos);
    }
    this.vars.set(name, { value, constant });
  }

  /** Drop a name from this scope only. The REPL uses it so a line can be re-run. */
  forget(name: string): void {
    this.vars.delete(name);
  }

  private find(name: string): Binding | undefined {
    let env: Env | null = this;
    while (env) {
      const b = env.vars.get(name);
      if (b) return b;
      env = env.parent;
    }
    return undefined;
  }

  has(name: string): boolean {
    return this.find(name) !== undefined;
  }

  get(name: string): Binding | undefined {
    return this.find(name);
  }

  assign(name: string, value: Value, pos: Position): boolean {
    const b = this.find(name);
    if (!b) return false;
    if (b.constant) throw runtimeError(`"${name}" urappa aanu ishtaa, maattan pattilla!`, pos);
    b.value = value;
    return true;
  }

  *names(): Generator<string> {
    let env: Env | null = this;
    while (env) {
      yield* env.vars.keys();
      env = env.parent;
    }
  }
}
