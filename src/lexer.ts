import { syntaxError, type Position } from './errors';

export const KEYWORDS = [
  'vekku',
  'vekk',
  'urappa',
  'aanenkil',
  'enkil',
  'allenkil',
  'ullidatholam',
  'oro',
  'muthal',
  'vare',
  'il',
  'mathi',
  'vittekk',
  'pani',
  'thirichu',
  'sheri',
  'thettu',
  'onnumilla',
  'ariyilla',
  'um',
  'allel',
  'alla',
  'nokku',
  'pidi',
  'eriyu',
] as const;

export type Keyword = (typeof KEYWORDS)[number];
const KEYWORD_SET = new Set<string>(KEYWORDS);

export type TokenType = 'number' | 'string' | 'template' | 'ident' | 'keyword' | 'punct' | 'eof';

/** A piece of a backtick string: either literal text or the source of a `${...}` expression. */
export type TemplatePart = { kind: 'text'; value: string } | { kind: 'expr'; source: string; pos: Position };

export interface Token {
  type: TokenType;
  value: string;
  pos: Position;
  /** True when a line break came between the previous token and this one. */
  newlineBefore: boolean;
  parts?: TemplatePart[];
}

// Longest first, so "**=" style operators win over their prefixes.
const PUNCTUATORS = [
  '===', '!==', '**',
  '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '++', '--',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '(', ')', '{', '}', '[', ']', ',', '.', ':', ';', '?',
];

const isDigit = (c: string) => c >= '0' && c <= '9';
const isIdentStart = (c: string) => /[A-Za-z_$]/.test(c);
const isIdentPart = (c: string) => /[A-Za-z0-9_$]/.test(c);

export function tokenize(source: string, start: Position = { line: 1, col: 1 }): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = start.line;
  let col = start.col;
  let newlineBefore = true;

  const peek = (o = 0) => source[i + o] ?? '';
  const advance = () => {
    const c = source[i++];
    if (c === '\n') {
      line++;
      col = 1;
    } else {
      col++;
    }
    return c;
  };
  const push = (type: TokenType, value: string, pos: Position, extra: Partial<Token> = {}) => {
    tokens.push({ type, value, pos, newlineBefore, ...extra });
    newlineBefore = false;
  };

  while (i < source.length) {
    const c = peek();

    if (c === '\n') {
      newlineBefore = true;
      advance();
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      advance();
      continue;
    }
    if (c === '/' && peek(1) === '/') {
      while (i < source.length && peek() !== '\n') advance();
      continue;
    }
    if (c === '/' && peek(1) === '*') {
      const pos = { line, col };
      advance();
      advance();
      while (i < source.length && !(peek() === '*' && peek(1) === '/')) {
        if (peek() === '\n') newlineBefore = true;
        advance();
      }
      if (i >= source.length) throw syntaxError('Ee /* comment */ adachittilla ishtaa. "*/" evide?', pos);
      advance();
      advance();
      continue;
    }

    const pos = { line, col };

    if (isDigit(c) || (c === '.' && isDigit(peek(1)))) {
      let num = '';
      while (isDigit(peek()) || peek() === '_') {
        const d = advance();
        if (d !== '_') num += d;
      }
      if (peek() === '.' && isDigit(peek(1))) {
        num += advance();
        while (isDigit(peek())) num += advance();
      }
      if (isIdentStart(peek())) {
        throw syntaxError(`"${num}${peek()}…" — number-inte koode letters pattilla.`, pos);
      }
      push('number', num, pos);
      continue;
    }

    if (isIdentStart(c)) {
      let word = '';
      while (isIdentPart(peek())) word += advance();
      push(KEYWORD_SET.has(word) ? 'keyword' : 'ident', word, pos);
      continue;
    }

    if (c === '"' || c === "'") {
      const quote = advance();
      let str = '';
      while (peek() !== quote) {
        if (i >= source.length || peek() === '\n') {
          throw syntaxError(`Ee string adachittilla ishtaa. Avasanam oru ${quote} venam.`, pos);
        }
        str += readChar();
      }
      advance();
      push('string', str, pos);
      continue;
    }

    if (c === '`') {
      advance();
      const parts: TemplatePart[] = [];
      let text = '';
      while (peek() !== '`') {
        if (i >= source.length) throw syntaxError('Ee `template string` adachittilla ishtaa.', pos);
        if (peek() === '$' && peek(1) === '{') {
          if (text) parts.push({ kind: 'text', value: text });
          text = '';
          advance();
          advance();
          const exprPos = { line, col };
          let depth = 1;
          let src = '';
          while (true) {
            if (i >= source.length) throw syntaxError('"${" thurannu, pakshe "}" kaananilla.', exprPos);
            const ch = peek();
            if (ch === '{') depth++;
            if (ch === '}' && --depth === 0) break;
            src += advance();
          }
          advance();
          parts.push({ kind: 'expr', source: src, pos: exprPos });
          continue;
        }
        text += readChar();
      }
      advance();
      if (text) parts.push({ kind: 'text', value: text });
      push('template', '', pos, { parts });
      continue;
    }

    const punct = PUNCTUATORS.find((p) => source.startsWith(p, i));
    if (punct) {
      for (let k = 0; k < punct.length; k++) advance();
      // === and !== are accepted for JS habits, but mean the same as == and !=.
      push('punct', punct === '===' ? '==' : punct === '!==' ? '!=' : punct, pos);
      continue;
    }

    throw syntaxError(`"${c}" enna aksharam enikku manassilayilla.`, pos);
  }

  tokens.push({ type: 'eof', value: '', pos: { line, col }, newlineBefore: true });
  return tokens;

  function readChar(): string {
    const ch = advance();
    if (ch !== '\\') return ch;
    const esc = advance();
    switch (esc) {
      case 'n':
        return '\n';
      case 't':
        return '\t';
      case 'r':
        return '\r';
      case '0':
        return '\0';
      default:
        return esc ?? '';
    }
  }
}
