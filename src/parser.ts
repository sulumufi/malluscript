import type * as A from './ast';
import { ENGLISH_HINTS, syntaxError, type Position } from './errors';
import { tokenize, type Token } from './lexer';

const BINARY_PRECEDENCE: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '>': 4,
  '<=': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
  '**': 7,
};

const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '%=']);

/** JS statement keywords that deserve a friendly "write it this way" message. */
const ENGLISH_STATEMENT_WORDS = new Set([
  'if', 'else', 'while', 'for', 'let', 'var', 'const', 'function', 'return', 'break', 'continue', 'try', 'catch', 'throw',
]);

export function parse(source: string): A.Program {
  return new Parser(tokenize(source)).parseProgram();
}

export function parseExpressionSource(source: string, start: Position): A.Expr {
  const p = new Parser(tokenize(source, start));
  const expr = p.parseExpression();
  p.expectEnd();
  return expr;
}

function describe(t: Token): string {
  if (t.type === 'eof') return 'file-inte avasanam';
  if (t.type === 'string') return `"${t.value}" enna string`;
  if (t.type === 'template') return 'oru template string';
  return `"${t.value}"`;
}

class Parser {
  private i = 0;

  constructor(private tokens: Token[]) {}

  // ---------- token helpers ----------

  private peek(o = 0): Token {
    return this.tokens[Math.min(this.i + o, this.tokens.length - 1)];
  }
  private next(): Token {
    const t = this.peek();
    if (t.type !== 'eof') this.i++;
    return t;
  }
  private isPunct(value: string, t = this.peek()): boolean {
    return t.type === 'punct' && t.value === value;
  }
  private isKeyword(value: string, t = this.peek()): boolean {
    return t.type === 'keyword' && t.value === value;
  }
  private matchPunct(value: string): boolean {
    if (this.isPunct(value)) {
      this.next();
      return true;
    }
    return false;
  }
  private expectPunct(value: string, hint?: string): Token {
    const t = this.peek();
    if (!this.isPunct(value)) {
      throw syntaxError(hint ?? `Ivide "${value}" venam, pakshe ${describe(t)} aanu kandathu.`, t.pos);
    }
    return this.next();
  }
  private expectKeyword(value: string, hint?: string): Token {
    const t = this.peek();
    if (!this.isKeyword(value)) {
      throw syntaxError(hint ?? `Ivide "${value}" venam, pakshe ${describe(t)} aanu kandathu.`, t.pos);
    }
    return this.next();
  }
  private expectName(what: string): Token {
    const t = this.peek();
    if (t.type === 'ident') return this.next();
    if (t.type === 'keyword') {
      throw syntaxError(`"${t.value}" MalluScript-inte swantham vaakku aanu — ${what} aayi use cheyyan pattilla.`, t.pos);
    }
    throw syntaxError(`Ivide ${what} venam, pakshe ${describe(t)} aanu kandathu.`, t.pos);
  }

  expectEnd(): void {
    const t = this.peek();
    if (t.type !== 'eof') throw syntaxError(`${describe(t)} — ithu ivide enthina?`, t.pos);
  }

  /** A statement must be followed by a newline, ";", "}" or the end of the file. */
  private endStatement(): void {
    if (this.matchPunct(';')) return;
    const t = this.peek();
    if (t.type === 'eof' || t.newlineBefore || this.isPunct('}')) return;
    if (this.isPunct('{')) {
      throw syntaxError('"{" kandu, pakshe athinu munpe "aanenkil" allenkil "ullidatholam" marannoo?', t.pos);
    }
    throw syntaxError(`${describe(t)} — ivide puthiya line venam, allenkil ";" idu.`, t.pos);
  }

  // ---------- statements ----------

  parseProgram(): A.Program {
    const body: A.Stmt[] = [];
    while (this.peek().type !== 'eof') {
      const s = this.parseStatement();
      if (s) body.push(s);
    }
    return { type: 'Program', body };
  }

  private parseBlock(): A.BlockStmt {
    const open = this.expectPunct('{');
    const body: A.Stmt[] = [];
    while (!this.isPunct('}')) {
      if (this.peek().type === 'eof') {
        throw syntaxError(`Line ${open.pos.line}-il thurannu "{", pakshe adakkunna "}" kaananilla ishtaa!`, open.pos);
      }
      const s = this.parseStatement();
      if (s) body.push(s);
    }
    this.next();
    return { type: 'BlockStmt', body, pos: open.pos };
  }

  private parseStatement(): A.Stmt | null {
    const t = this.peek();

    if (this.matchPunct(';')) return null;
    if (this.isPunct('{')) return this.parseBlock();

    if (t.type === 'ident' && ENGLISH_STATEMENT_WORDS.has(t.value)) {
      const nextTok = this.peek(1);
      const looksLikeStatement =
        nextTok.type === 'ident' || this.isPunct('(', nextTok) || this.isPunct('{', nextTok);
      if (looksLikeStatement) {
        throw syntaxError(
          `"${t.value}" JavaScript aanu, gadi! MalluScript-il "${ENGLISH_HINTS[t.value]}" ennu ezhuthu.`,
          t.pos,
        );
      }
    }

    if (t.type === 'keyword') {
      switch (t.value) {
        case 'vekku':
        case 'vekk':
        case 'urappa':
          return this.parseVarDecl();
        case 'pani':
          if (this.peek(1).type === 'ident') return this.parseFuncDecl();
          break;
        case 'oro':
          return this.parseLoop();
        case 'thirichu': {
          this.next();
          const nt = this.peek();
          const bare = nt.type === 'eof' || nt.newlineBefore || this.isPunct('}') || this.isPunct(';');
          const value = bare ? null : this.parseExpression();
          this.endStatement();
          return { type: 'ReturnStmt', value, pos: t.pos };
        }
        case 'mathi':
          this.next();
          this.endStatement();
          return { type: 'BreakStmt', pos: t.pos };
        case 'vittekk':
          this.next();
          this.endStatement();
          return { type: 'ContinueStmt', pos: t.pos };
        case 'nokku':
          return this.parseTry();
        case 'eriyu': {
          this.next();
          const value = this.parseExpression();
          this.endStatement();
          return { type: 'ThrowStmt', value, pos: t.pos };
        }
        case 'aanenkil':
        case 'enkil':
          throw syntaxError(
            `"${t.value}" condition-inu SHESHAM aanu varendathu: "x > 5 ${t.value} { ... }"`,
            t.pos,
          );
        case 'ullidatholam':
          throw syntaxError('"ullidatholam" condition-inu SHESHAM aanu: "x < 10 ullidatholam { ... }"', t.pos);
        case 'allenkil':
          throw syntaxError('Ee "allenkil" aarudethaa? Athinu munpe oru "aanenkil { }" venam.', t.pos);
      }
    }

    // Everything else starts with an expression — which may turn out to be
    // the condition of an "aanenkil" or "ullidatholam".
    const expr = this.parseExpression();
    if (this.isKeyword('aanenkil') || this.isKeyword('enkil')) {
      this.next();
      return this.parseIfRest(expr);
    }
    if (this.isKeyword('ullidatholam')) {
      this.next();
      const body = this.parseBlock();
      return { type: 'WhileStmt', test: expr, body, pos: expr.pos };
    }
    this.endStatement();
    return { type: 'ExprStmt', expr, pos: expr.pos };
  }

  private parseIfRest(test: A.Expr): A.IfStmt {
    const then = this.parseBlock();
    let otherwise: A.IfStmt['otherwise'] = null;
    if (this.isKeyword('allenkil')) {
      this.next();
      if (this.isPunct('{')) {
        otherwise = this.parseBlock();
      } else {
        const elseTest = this.parseExpression();
        if (!this.isKeyword('aanenkil') && !this.isKeyword('enkil')) {
          throw syntaxError('"allenkil" kazhinju "{" allenkil "<condition> aanenkil {" venam.', this.peek().pos);
        }
        this.next();
        otherwise = this.parseIfRest(elseTest);
      }
    }
    return { type: 'IfStmt', test, then, otherwise, pos: test.pos };
  }

  private parseVarDecl(): A.VarDecl {
    const kw = this.next();
    const constant = kw.value === 'urappa';
    const name = this.expectName('variable-inte peru').value;
    let init: A.Expr | null = null;
    if (this.matchPunct('=')) {
      init = this.parseExpression();
    } else if (constant) {
      throw syntaxError(`"urappa ${name}" — urappa aanenkil value ippo thanne kodukkanam: urappa ${name} = ...`, kw.pos);
    }
    this.endStatement();
    return { type: 'VarDecl', constant, name, init, pos: kw.pos };
  }

  private parseParams(): string[] {
    this.expectPunct('(');
    const params: string[] = [];
    while (!this.isPunct(')')) {
      params.push(this.expectName('parameter-inte peru').value);
      if (!this.matchPunct(',')) break;
    }
    this.expectPunct(')', `Parameters kazhinju ")" venam, pakshe ${describe(this.peek())} kandu.`);
    return params;
  }

  private parseFuncDecl(): A.FuncDecl {
    const kw = this.next();
    const name = this.expectName('pani-yude peru').value;
    const params = this.parseParams();
    const body = this.parseBlock();
    return { type: 'FuncDecl', name, params, body, pos: kw.pos };
  }

  private parseLoop(): A.RangeLoop | A.EachLoop {
    const kw = this.next();
    const name = this.expectName('loop variable-inte peru').value;
    const first = this.parseExpression();
    if (this.isKeyword('muthal')) {
      this.next();
      const to = this.parseExpression();
      this.expectKeyword('vare', `"muthal" kazhinju "... vare" venam: oro ${name} 1 muthal 10 vare { }`);
      const body = this.parseBlock();
      return { type: 'RangeLoop', name, from: first, to, body, pos: kw.pos };
    }
    if (this.isKeyword('il')) {
      this.next();
      const body = this.parseBlock();
      return { type: 'EachLoop', name, iterable: first, body, pos: kw.pos };
    }
    throw syntaxError(
      `"oro" loop ingane aanu: "oro ${name} 1 muthal 10 vare { }" allenkil "oro ${name} list il { }"`,
      this.peek().pos,
    );
  }

  private parseTry(): A.TryStmt {
    const kw = this.next();
    const block = this.parseBlock();
    this.expectKeyword('pidi', '"nokku { }" kazhinju "pidi (e) { }" venam.');
    let param: string | null = null;
    if (this.matchPunct('(')) {
      param = this.expectName('error-inte peru').value;
      this.expectPunct(')');
    }
    const handler = this.parseBlock();
    return { type: 'TryStmt', block, param, handler, pos: kw.pos };
  }

  // ---------- expressions ----------

  parseExpression(): A.Expr {
    return this.parseAssignment();
  }

  private parseAssignment(): A.Expr {
    const left = this.parseConditional();
    const t = this.peek();
    if (t.type === 'punct' && ASSIGN_OPS.has(t.value)) {
      this.next();
      const target = this.toTarget(left, t);
      const value = this.parseAssignment();
      return { type: 'Assign', op: t.value as A.Assign['op'], target, value, pos: left.pos };
    }
    return left;
  }

  private toTarget(e: A.Expr, opTok: Token): A.AssignTarget {
    if (e.type === 'Ident' || e.type === 'Member' || e.type === 'Index') return e;
    throw syntaxError(`"${opTok.value}" inte idathu bhaagathu oru variable venam.`, opTok.pos);
  }

  private parseConditional(): A.Expr {
    const test = this.parseBinary(1);
    if (this.matchPunct('?')) {
      const then = this.parseAssignment();
      this.expectPunct(':', '"? :" il ":" kaananilla.');
      const otherwise = this.parseAssignment();
      return { type: 'Conditional', test, then, otherwise, pos: test.pos };
    }
    return test;
  }

  private binaryOp(): string | null {
    const t = this.peek();
    if (t.type === 'punct' && t.value in BINARY_PRECEDENCE) return t.value;
    if (this.isKeyword('um')) return '&&';
    if (this.isKeyword('allel')) return '||';
    return null;
  }

  private parseBinary(minPrec: number): A.Expr {
    let left = this.parseUnary();
    while (true) {
      const op = this.binaryOp();
      if (!op) break;
      const prec = BINARY_PRECEDENCE[op];
      if (prec < minPrec) break;
      this.next();
      const right = this.parseBinary(op === '**' ? prec : prec + 1);
      left =
        op === '&&' || op === '||'
          ? { type: 'Logical', op, left, right, pos: left.pos }
          : { type: 'Binary', op: op as A.Binary['op'], left, right, pos: left.pos };
    }
    return left;
  }

  private parseUnary(): A.Expr {
    const t = this.peek();
    if (this.isPunct('-') || this.isPunct('+') || this.isPunct('!')) {
      this.next();
      return { type: 'Unary', op: t.value as A.Unary['op'], arg: this.parseUnary(), pos: t.pos };
    }
    if (this.isKeyword('alla')) {
      this.next();
      return { type: 'Unary', op: '!', arg: this.parseUnary(), pos: t.pos };
    }
    if (this.isPunct('++') || this.isPunct('--')) {
      this.next();
      const target = this.toTarget(this.parseUnary(), t);
      return { type: 'Update', op: t.value as A.Update['op'], prefix: true, target, pos: t.pos };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): A.Expr {
    let expr = this.parsePrimary();
    while (true) {
      const t = this.peek();
      if (this.isPunct('(') && !t.newlineBefore) {
        this.next();
        const args: A.Expr[] = [];
        while (!this.isPunct(')')) {
          args.push(this.parseExpression());
          if (!this.matchPunct(',')) break;
        }
        this.expectPunct(')', `Function call-il ")" kaananilla — ${describe(this.peek())} kandu.`);
        expr = { type: 'Call', callee: expr, args, pos: expr.pos };
      } else if (this.isPunct('.')) {
        this.next();
        const nameTok = this.peek();
        if (nameTok.type !== 'ident' && nameTok.type !== 'keyword') {
          throw syntaxError(`"." kazhinju oru peru venam.`, nameTok.pos);
        }
        this.next();
        expr = { type: 'Member', object: expr, name: nameTok.value, pos: nameTok.pos };
      } else if (this.isPunct('[') && !t.newlineBefore) {
        this.next();
        const index = this.parseExpression();
        this.expectPunct(']');
        expr = { type: 'Index', object: expr, index, pos: expr.pos };
      } else if ((this.isPunct('++') || this.isPunct('--')) && !t.newlineBefore) {
        this.next();
        const target = this.toTarget(expr, t);
        expr = { type: 'Update', op: t.value as A.Update['op'], prefix: false, target, pos: expr.pos };
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): A.Expr {
    const t = this.peek();
    const pos = t.pos;

    switch (t.type) {
      case 'number':
        this.next();
        return { type: 'NumberLit', value: Number(t.value), pos };
      case 'string':
        this.next();
        return { type: 'StringLit', value: t.value, pos };
      case 'template': {
        this.next();
        const parts = (t.parts ?? []).map((p) =>
          p.kind === 'text' ? p.value : parseExpressionSource(p.source, p.pos),
        );
        return { type: 'TemplateLit', parts, pos };
      }
      case 'ident':
        this.next();
        return { type: 'Ident', name: t.value, pos };
      case 'keyword':
        switch (t.value) {
          case 'sheri':
            this.next();
            return { type: 'BoolLit', value: true, pos };
          case 'thettu':
            this.next();
            return { type: 'BoolLit', value: false, pos };
          case 'onnumilla':
            this.next();
            return { type: 'NullLit', pos };
          case 'ariyilla':
            this.next();
            return { type: 'UndefinedLit', pos };
          case 'pani': {
            this.next();
            const name = this.peek().type === 'ident' ? this.next().value : null;
            const params = this.parseParams();
            const body = this.parseBlock();
            return { type: 'FuncExpr', name, params, body, pos };
          }
        }
        break;
      case 'punct':
        if (t.value === '(') {
          this.next();
          const e = this.parseExpression();
          this.expectPunct(')', `"(" thurannu, pakshe ")" kaananilla — ${describe(this.peek())} kandu.`);
          return e;
        }
        if (t.value === '[') return this.parseArray();
        if (t.value === '{') return this.parseObject();
        break;
    }

    throw syntaxError(`Ivide oru value pratheekshichu, pakshe ${describe(t)} aanu kandathu.`, pos);
  }

  private parseArray(): A.ArrayLit {
    const open = this.next();
    const items: A.Expr[] = [];
    while (!this.isPunct(']')) {
      items.push(this.parseExpression());
      if (!this.matchPunct(',')) break;
    }
    this.expectPunct(']', `List-il "]" kaananilla — ${describe(this.peek())} kandu.`);
    return { type: 'ArrayLit', items, pos: open.pos };
  }

  private parseObject(): A.ObjectLit {
    const open = this.next();
    const props: A.ObjectLit['props'] = [];
    while (!this.isPunct('}')) {
      const k = this.next();
      if (!['ident', 'keyword', 'string', 'number'].includes(k.type)) {
        throw syntaxError(`Object-il key venam, pakshe ${describe(k)} kandu.`, k.pos);
      }
      if (k.type === 'ident' && (this.isPunct(',') || this.isPunct('}'))) {
        props.push({ key: k.value, value: { type: 'Ident', name: k.value, pos: k.pos } });
      } else {
        this.expectPunct(':', `Object-il "${k.value}" kazhinju ":" venam.`);
        props.push({ key: k.value, value: this.parseExpression() });
      }
      if (!this.matchPunct(',')) break;
    }
    this.expectPunct('}', `Object-il "}" kaananilla — ${describe(this.peek())} kandu.`);
    return { type: 'ObjectLit', props, pos: open.pos };
  }
}
