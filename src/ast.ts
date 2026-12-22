import type { Position } from './errors';

interface Base {
  pos: Position;
}

export interface Program {
  type: 'Program';
  body: Stmt[];
}

export type Stmt =
  | VarDecl
  | FuncDecl
  | IfStmt
  | WhileStmt
  | RangeLoop
  | EachLoop
  | ReturnStmt
  | BreakStmt
  | ContinueStmt
  | TryStmt
  | ThrowStmt
  | BlockStmt
  | ExprStmt;

export interface VarDecl extends Base {
  type: 'VarDecl';
  constant: boolean;
  name: string;
  init: Expr | null;
}
export interface FuncDecl extends Base {
  type: 'FuncDecl';
  name: string;
  params: string[];
  body: BlockStmt;
}
export interface IfStmt extends Base {
  type: 'IfStmt';
  test: Expr;
  then: BlockStmt;
  otherwise: BlockStmt | IfStmt | null;
}
export interface WhileStmt extends Base {
  type: 'WhileStmt';
  test: Expr;
  body: BlockStmt;
}
/** oro i 1 muthal 10 vare { } — inclusive, counts down when start > end. */
export interface RangeLoop extends Base {
  type: 'RangeLoop';
  name: string;
  from: Expr;
  to: Expr;
  body: BlockStmt;
}
/** oro x list il { } */
export interface EachLoop extends Base {
  type: 'EachLoop';
  name: string;
  iterable: Expr;
  body: BlockStmt;
}
export interface ReturnStmt extends Base {
  type: 'ReturnStmt';
  value: Expr | null;
}
export interface BreakStmt extends Base {
  type: 'BreakStmt';
}
export interface ContinueStmt extends Base {
  type: 'ContinueStmt';
}
export interface TryStmt extends Base {
  type: 'TryStmt';
  block: BlockStmt;
  param: string | null;
  handler: BlockStmt;
}
export interface ThrowStmt extends Base {
  type: 'ThrowStmt';
  value: Expr;
}
export interface BlockStmt extends Base {
  type: 'BlockStmt';
  body: Stmt[];
}
export interface ExprStmt extends Base {
  type: 'ExprStmt';
  expr: Expr;
}

export type Expr =
  | NumberLit
  | StringLit
  | TemplateLit
  | BoolLit
  | NullLit
  | UndefinedLit
  | Ident
  | ArrayLit
  | ObjectLit
  | FuncExpr
  | Unary
  | Binary
  | Logical
  | Conditional
  | Assign
  | Update
  | Call
  | Member
  | Index;

export interface NumberLit extends Base {
  type: 'NumberLit';
  value: number;
}
export interface StringLit extends Base {
  type: 'StringLit';
  value: string;
}
export interface TemplateLit extends Base {
  type: 'TemplateLit';
  /** Alternating literal strings and expressions. */
  parts: (string | Expr)[];
}
export interface BoolLit extends Base {
  type: 'BoolLit';
  value: boolean;
}
export interface NullLit extends Base {
  type: 'NullLit';
}
export interface UndefinedLit extends Base {
  type: 'UndefinedLit';
}
export interface Ident extends Base {
  type: 'Ident';
  name: string;
}
export interface ArrayLit extends Base {
  type: 'ArrayLit';
  items: Expr[];
}
export interface ObjectLit extends Base {
  type: 'ObjectLit';
  props: { key: string; value: Expr }[];
}
export interface FuncExpr extends Base {
  type: 'FuncExpr';
  name: string | null;
  params: string[];
  body: BlockStmt;
}
export interface Unary extends Base {
  type: 'Unary';
  op: '-' | '+' | '!';
  arg: Expr;
}
export interface Binary extends Base {
  type: 'Binary';
  op: '+' | '-' | '*' | '/' | '%' | '**' | '==' | '!=' | '<' | '>' | '<=' | '>=';
  left: Expr;
  right: Expr;
}
export interface Logical extends Base {
  type: 'Logical';
  op: '&&' | '||';
  left: Expr;
  right: Expr;
}
export interface Conditional extends Base {
  type: 'Conditional';
  test: Expr;
  then: Expr;
  otherwise: Expr;
}
export type AssignTarget = Ident | Member | Index;
export interface Assign extends Base {
  type: 'Assign';
  op: '=' | '+=' | '-=' | '*=' | '/=' | '%=';
  target: AssignTarget;
  value: Expr;
}
export interface Update extends Base {
  type: 'Update';
  op: '++' | '--';
  prefix: boolean;
  target: AssignTarget;
}
export interface Call extends Base {
  type: 'Call';
  callee: Expr;
  args: Expr[];
}
export interface Member extends Base {
  type: 'Member';
  object: Expr;
  name: string;
}
export interface Index extends Base {
  type: 'Index';
  object: Expr;
  index: Expr;
}
