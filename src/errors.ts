export interface Position {
  line: number;
  col: number;
}

export type ErrorKind = 'syntax' | 'runtime';

/** Any error that should be shown to the user, with a Manglish message. */
export class MalluError extends Error {
  constructor(
    public kind: ErrorKind,
    message: string,
    public pos?: Position,
  ) {
    super(message);
  }

  format(): string {
    const where = this.pos ? `Line ${this.pos.line}: ` : '';
    const label = this.kind === 'syntax' ? 'Ezhuthil pishaku' : 'Odumbol pishaku';
    return `${label} — ${where}${this.message}`;
  }
}

export const syntaxError = (msg: string, pos?: Position) => new MalluError('syntax', msg, pos);
export const runtimeError = (msg: string, pos?: Position) => new MalluError('runtime', msg, pos);

/** Words people coming from JavaScript will reach for, and what to write instead. */
export const ENGLISH_HINTS: Record<string, string> = {
  let: 'vekku',
  var: 'vekku',
  const: 'urappa',
  if: 'aanenkil (condition-inu shesham)',
  else: 'allenkil',
  while: 'ullidatholam (condition-inu shesham)',
  for: 'oro',
  break: 'mathi',
  continue: 'vittekk',
  function: 'pani',
  return: 'thirichu',
  true: 'sheri',
  false: 'thettu',
  null: 'onnumilla',
  undefined: 'ariyilla',
  try: 'nokku',
  catch: 'pidi',
  throw: 'eriyu',
  console: 'parayu',
  print: 'parayu',
  log: 'parayu',
  prompt: 'chodikku',
  input: 'chodikku',
  Math: 'kanakku',
  length: 'neelam',
  push: 'cherkku',
  pop: 'edukku',
  join: 'yojippikku',
  includes: 'undo',
  map: 'maattu',
  filter: 'arichedukku',
  reverse: 'thirikku',
  split: 'murikku',
  toUpperCase: 'valuthakku',
  toLowerCase: 'cheruthakku',
  and: 'um',
  or: 'allel',
  not: 'alla',
};

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Closest name within a small edit distance, for "did you mean" hints. */
export function closest(name: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestDist = Math.max(1, Math.floor(name.length / 3));
  for (const c of candidates) {
    if (c === name) continue;
    const d = levenshtein(name.toLowerCase(), c.toLowerCase());
    if (d <= bestDist) {
      best = c;
      bestDist = d;
    }
  }
  return best;
}
