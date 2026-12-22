import type * as A from './ast';

/**
 * Turns a MalluScript AST into readable JavaScript. This is for the "compiler view"
 * so people can see what their code means — the playground runs the interpreter, not this.
 */

const GLOBAL_JS: Record<string, string> = {
  parayu: 'console.log',
  chodikku: 'prompt',
  sankhya: 'Number',
  vaakku: 'String',
  kanakku: 'Math',
};

const METHOD_JS: Record<string, string> = {
  neelam: 'length',
  cherkku: 'push',
  edukku: 'pop',
  yojippikku: 'join',
  undo: 'includes',
  evide: 'indexOf',
  thirikku: 'reverse',
  kashanam: 'slice',
  maattu: 'map',
  arichedukku: 'filter',
  adukku: 'sort',
  valuthakku: 'toUpperCase',
  cheruthakku: 'toLowerCase',
  murikku: 'split',
  vrithiyakku: 'trim',
  maattiyezhuthu: 'replaceAll',
  aavarthikku: 'repeat',
};

// Helpers emitted only when the program uses them.
const HELPERS: Record<string, string> = {
  neelam: 'const neelam = (x) => (x.length ?? Object.keys(x).length);',
  tharam: 'const tharam = (x) => (Array.isArray(x) ? "list" : typeof x);',
  thakkol: 'const thakkol = Object.keys;',
  bhagyam: 'const bhagyam = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));',
  kaathirikku: 'const kaathirikku = (ms) => new Promise((r) => setTimeout(r, ms));',
  range: 'const range = (a, b) => { const s = a <= b ? 1 : -1, r = []; for (let i = a; s > 0 ? i <= b : i >= b; i += s) r.push(i); return r; };',
};

const PREC: Record<string, number> = {
  '||': 1, '&&': 2, '===': 3, '!==': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6, '**': 7,
};

export function generateJS(program: A.Program): string {
  const used = new Set<string>();
  const lines: string[] = [];
  let indent = 0;
  const emit = (s: string) => lines.push('  '.repeat(indent) + s);

  const block = (b: A.BlockStmt) => {
    indent++;
    b.body.forEach(stmt);
    indent--;
  };

  function stmt(s: A.Stmt): void {
    switch (s.type) {
      case 'VarDecl':
        emit(`${s.constant ? 'const' : 'let'} ${s.name}${s.init ? ` = ${expr(s.init)}` : ''};`);
        return;
      case 'FuncDecl':
        emit(`function ${s.name}(${s.params.join(', ')}) {`);
        block(s.body);
        emit('}');
        return;
      case 'IfStmt': {
        emit(`if (${expr(s.test)}) {`);
        block(s.then);
        let other = s.otherwise;
        while (other?.type === 'IfStmt') {
          emit(`} else if (${expr(other.test)}) {`);
          block(other.then);
          other = other.otherwise;
        }
        if (other) {
          emit('} else {');
          block(other);
        }
        emit('}');
        return;
      }
      case 'WhileStmt':
        emit(`while (${expr(s.test)}) {`);
        block(s.body);
        emit('}');
        return;
      case 'RangeLoop': {
        const isNum = (e: A.Expr) => e.type === 'NumberLit' || (e.type === 'Unary' && e.op === '-' && e.arg.type === 'NumberLit');
        const val = (e: A.Expr) => (e.type === 'NumberLit' ? e.value : e.type === 'Unary' && e.arg.type === 'NumberLit' ? -e.arg.value : 0);
        if (isNum(s.from) && isNum(s.to)) {
          const up = val(s.from) <= val(s.to);
          emit(`for (let ${s.name} = ${expr(s.from)}; ${s.name} ${up ? '<=' : '>='} ${expr(s.to)}; ${s.name}${up ? '++' : '--'}) {`);
        } else {
          used.add('range');
          emit(`for (const ${s.name} of range(${expr(s.from)}, ${expr(s.to)})) {`);
        }
        block(s.body);
        emit('}');
        return;
      }
      case 'EachLoop':
        emit(`for (const ${s.name} of ${expr(s.iterable)}) {`);
        block(s.body);
        emit('}');
        return;
      case 'ReturnStmt':
        emit(s.value ? `return ${expr(s.value)};` : 'return;');
        return;
      case 'BreakStmt':
        emit('break;');
        return;
      case 'ContinueStmt':
        emit('continue;');
        return;
      case 'ThrowStmt':
        emit(`throw ${expr(s.value)};`);
        return;
      case 'TryStmt':
        emit('try {');
        block(s.block);
        emit(s.param ? `} catch (${s.param}) {` : '} catch {');
        block(s.handler);
        emit('}');
        return;
      case 'BlockStmt':
        emit('{');
        block(s);
        emit('}');
        return;
      case 'ExprStmt':
        emit(`${expr(s.expr)};`);
        return;
    }
  }

  function expr(e: A.Expr, parentPrec = 0): string {
    switch (e.type) {
      case 'NumberLit':
        return String(e.value);
      case 'StringLit':
        return JSON.stringify(e.value);
      case 'TemplateLit':
        return '`' + e.parts.map((p) => (typeof p === 'string' ? p.replace(/[`\\]|\$\{/g, (m) => '\\' + m) : '${' + expr(p) + '}')).join('') + '`';
      case 'BoolLit':
        return String(e.value);
      case 'NullLit':
        return 'null';
      case 'UndefinedLit':
        return 'undefined';
      case 'Ident':
        if (GLOBAL_JS[e.name]) return GLOBAL_JS[e.name];
        if (HELPERS[e.name]) used.add(e.name);
        return e.name;
      case 'ArrayLit':
        return `[${e.items.map((x) => expr(x)).join(', ')}]`;
      case 'ObjectLit':
        return e.props.length
          ? `{ ${e.props.map((p) => `${/^[A-Za-z_$][\w$]*$/.test(p.key) ? p.key : JSON.stringify(p.key)}: ${expr(p.value)}`).join(', ')} }`
          : '{}';
      case 'FuncExpr':
        return `function${e.name ? ' ' + e.name : ''}(${e.params.join(', ')}) ${inlineBlock(e.body)}`;
      case 'Unary':
        return `${e.op}${expr(e.arg, 8)}`;
      case 'Binary':
      case 'Logical': {
        const op = e.op === '==' ? '===' : e.op === '!=' ? '!==' : e.op;
        const p = PREC[op];
        const s = `${expr(e.left, p)} ${op} ${expr(e.right, p + 1)}`;
        return p < parentPrec ? `(${s})` : s;
      }
      case 'Conditional': {
        const s = `${expr(e.test, 1)} ? ${expr(e.then)} : ${expr(e.otherwise)}`;
        return parentPrec > 0 ? `(${s})` : s;
      }
      case 'Assign': {
        const s = `${expr(e.target)} ${e.op} ${expr(e.value)}`;
        return parentPrec > 0 ? `(${s})` : s;
      }
      case 'Update':
        return e.prefix ? `${e.op}${expr(e.target, 9)}` : `${expr(e.target, 9)}${e.op}`;
      case 'Call':
        return `${expr(e.callee, 9)}(${e.args.map((a) => expr(a)).join(', ')})`;
      case 'Member':
        return `${expr(e.object, 9)}.${METHOD_JS[e.name] ?? e.name}`;
      case 'Index':
        return `${expr(e.object, 9)}[${expr(e.index)}]`;
    }
  }

  function inlineBlock(b: A.BlockStmt): string {
    const saved = lines.length;
    indent++;
    b.body.forEach(stmt);
    indent--;
    const inner = lines.splice(saved);
    return inner.length ? `{\n${inner.join('\n')}\n${'  '.repeat(indent)}}` : '{}';
  }

  program.body.forEach(stmt);
  const helpers = [...used].map((h) => HELPERS[h]);
  return [...helpers, ...(helpers.length ? [''] : []), ...lines].join('\n') + '\n';
}
