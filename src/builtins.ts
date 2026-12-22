import { ENGLISH_HINTS, closest, runtimeError, type Position } from './errors';
import { MalluFunction, MalluObject, NativeFunction, display, isTruthy, typeName, type Value } from './values';

/** What the built-ins need from the interpreter. */
export interface Runtime {
  print(text: string): void;
  input(prompt: string): Promise<string>;
  sleep(ms: number): Promise<void>;
  call(fn: Value, args: Value[], pos: Position, label: string): Promise<Value>;
}

const native = (name: string, impl: NativeFunction['impl']) => new NativeFunction(name, impl);

function wantNumber(v: Value, what: string, pos: Position): number {
  if (typeof v !== 'number') throw runtimeError(`${what} oru sankhya aayirikkanam, pakshe ${typeName(v)} aanu kittiyathu.`, pos);
  return v;
}

function wantFunction(v: Value, what: string, pos: Position): Value {
  if (!(v instanceof NativeFunction) && !(v instanceof MalluFunction)) {
    throw runtimeError(`${what}-inu oru pani kodukkanam, pakshe ${typeName(v)} aanu kittiyathu.`, pos);
  }
  return v;
}

export function createGlobals(rt: Runtime): Map<string, Value> {
  const g = new Map<string, Value>();

  g.set(
    'parayu',
    native('parayu', (args) => {
      rt.print(args.map((a) => display(a)).join(' '));
      return undefined;
    }),
  );

  g.set(
    'chodikku',
    native('chodikku', async (args) => rt.input(args.length ? display(args[0]) : '')),
  );

  g.set(
    'sankhya',
    native('sankhya', (args, pos) => {
      const v = args[0];
      if (typeof v === 'number') return v;
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (Number.isNaN(n)) throw runtimeError(`${display(v, true)} sankhya aakkan pattilla ishtaa.`, pos);
      return n;
    }),
  );

  g.set('vaakku', native('vaakku', (args) => display(args[0])));
  g.set('tharam', native('tharam', (args) => typeName(args[0])));

  g.set(
    'neelam',
    native('neelam', (args, pos) => {
      const v = args[0];
      if (typeof v === 'string' || Array.isArray(v)) return v.length;
      if (v instanceof MalluObject) return v.props.size;
      throw runtimeError(`${typeName(v)}-inu neelam illa.`, pos);
    }),
  );

  g.set(
    'thakkol',
    native('thakkol', (args, pos) => {
      const v = args[0];
      if (!(v instanceof MalluObject)) throw runtimeError(`thakkol() vasthu-inu maathram — ${typeName(v)} kittiyathu.`, pos);
      return [...v.props.keys()];
    }),
  );

  g.set(
    'bhagyam',
    native('bhagyam', (args, pos) => {
      if (args.length === 0) return Math.random();
      const lo = Math.ceil(wantNumber(args[0], 'bhagyam()-inte aadyathe value', pos));
      const hi = Math.floor(wantNumber(args[1], 'bhagyam()-inte randamathe value', pos));
      return lo + Math.floor(Math.random() * (hi - lo + 1));
    }),
  );

  g.set(
    'kaathirikku',
    native('kaathirikku', async (args, pos) => {
      await rt.sleep(Math.max(0, wantNumber(args[0], 'kaathirikku()-inte milliseconds', pos)));
      return undefined;
    }),
  );

  const math = (name: string, f: (...n: number[]) => number) =>
    native(name, (args, pos) => f(...args.map((a, i) => wantNumber(a, `kanakku.${name}()-inte ${i + 1}-aam value`, pos))));
  g.set(
    'kanakku',
    new MalluObject([
      ['PI', Math.PI],
      ['floor', math('floor', Math.floor)],
      ['ceil', math('ceil', Math.ceil)],
      ['round', math('round', Math.round)],
      ['abs', math('abs', Math.abs)],
      ['sqrt', math('sqrt', Math.sqrt)],
      ['pow', math('pow', Math.pow)],
      ['max', math('max', Math.max)],
      ['min', math('min', Math.min)],
      ['random', native('random', () => Math.random())],
    ]),
  );

  return g;
}

export const GLOBAL_NAMES = [
  'parayu', 'chodikku', 'sankhya', 'vaakku', 'tharam', 'neelam', 'thakkol', 'bhagyam', 'kaathirikku', 'kanakku',
];

// ---------- methods on lists and strings ----------

type MethodTable = Record<string, (self: any, args: Value[], pos: Position, rt: Runtime) => Value | Promise<Value>>;

function compareForSort(a: Value, b: Value): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = display(a);
  const y = display(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export const LIST_METHODS: MethodTable = {
  cherkku: (self: Value[], args) => self.push(...args),
  edukku: (self: Value[]) => self.pop(),
  yojippikku: (self: Value[], args) => self.map((x) => display(x)).join(args.length ? display(args[0]) : ','),
  undo: (self: Value[], args) => self.some((x) => x === args[0] || (Number.isNaN(x) && Number.isNaN(args[0]))),
  evide: (self: Value[], args) => self.indexOf(args[0]),
  thirikku: (self: Value[]) => self.reverse(),
  kashanam: (self: Value[], args) => self.slice(args[0] as number | undefined, args[1] as number | undefined),
  maattu: async (self: Value[], args, pos, rt) => {
    const f = wantFunction(args[0], 'maattu()', pos);
    const out: Value[] = [];
    for (let i = 0; i < self.length; i++) out.push(await rt.call(f, [self[i], i], pos, 'maattu()-inte pani'));
    return out;
  },
  arichedukku: async (self: Value[], args, pos, rt) => {
    const f = wantFunction(args[0], 'arichedukku()', pos);
    const out: Value[] = [];
    for (let i = 0; i < self.length; i++) {
      if (isTruthy(await rt.call(f, [self[i], i], pos, 'arichedukku()-inte pani'))) out.push(self[i]);
    }
    return out;
  },
  adukku: async (self: Value[], args, pos, rt) => {
    if (args.length === 0) return self.sort(compareForSort);
    const f = wantFunction(args[0], 'adukku()', pos);
    // Insertion sort, because the comparator may be async (it's user code).
    for (let i = 1; i < self.length; i++) {
      const item = self[i];
      let j = i - 1;
      while (j >= 0) {
        const r = await rt.call(f, [self[j], item], pos, 'adukku()-inte pani');
        if (typeof r !== 'number' || r <= 0) break;
        self[j + 1] = self[j];
        j--;
      }
      self[j + 1] = item;
    }
    return self;
  },
};

export const STRING_METHODS: MethodTable = {
  valuthakku: (self: string) => self.toUpperCase(),
  cheruthakku: (self: string) => self.toLowerCase(),
  undo: (self: string, args) => self.includes(display(args[0])),
  evide: (self: string, args) => self.indexOf(display(args[0])),
  murikku: (self: string, args) => (args.length ? self.split(display(args[0])) : [self]),
  kashanam: (self: string, args) => self.slice(args[0] as number | undefined, args[1] as number | undefined),
  vrithiyakku: (self: string) => self.trim(),
  maattiyezhuthu: (self: string, args) => self.split(display(args[0])).join(display(args[1])),
  aavarthikku: (self: string, args, pos) => self.repeat(Math.max(0, wantNumber(args[0], 'aavarthikku()-inte ennam', pos))),
};

/** Error for an unknown method/property, with a hint if it looks like a JS name or a typo. */
export function unknownMember(name: string, on: string, known: string[], pos: Position): Error {
  const english = ENGLISH_HINTS[name];
  if (english) return runtimeError(`".${name}" JavaScript aanu — MalluScript-il ".${english}" ennu ezhuthu.`, pos);
  const guess = closest(name, known);
  const hint = guess ? ` ".${guess}" aano udheshichathu?` : '';
  return runtimeError(`${on}-il ".${name}" enna sadhanam illa.${hint}`, pos);
}
