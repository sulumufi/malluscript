import type { Program } from './ast';
import { generateJS } from './codegen';
import { MalluError } from './errors';
import { Interpreter, type IO, type RunOptions } from './interpreter';
import { tokenize, type Token } from './lexer';
import { parse } from './parser';

export { MalluError } from './errors';
export { LIST_METHODS, STRING_METHODS } from './builtins';
export { STOPPED } from './interpreter';
export { EXAMPLES, type Example } from './examples';
export { Interpreter } from './interpreter';
export { parse } from './parser';
export { generateJS } from './codegen';
export { display } from './values';
export { KEYWORDS } from './lexer';
export type { IO, RunOptions } from './interpreter';
export type { Token } from './lexer';
export type { Program } from './ast';

export interface CompileResult {
  tokens: Token[] | null;
  ast: Program | null;
  js: string | null;
  error: MalluError | null;
}

/** Runs each compiler stage (tokens, syntax tree, JavaScript), stopping at the first error. */
export function compile(source: string): CompileResult {
  const result: CompileResult = { tokens: null, ast: null, js: null, error: null };
  try {
    result.tokens = tokenize(source);
    result.ast = parse(source);
    result.js = generateJS(result.ast);
  } catch (e) {
    result.error = toMalluError(e);
  }
  return result;
}

/** Parses and runs a program. Resolves with the error (if any) instead of throwing. */
export async function run(source: string, io: IO, options?: RunOptions): Promise<MalluError | null> {
  try {
    const program = parse(source);
    await new Interpreter(io, options).run(program);
    return null;
  } catch (e) {
    return toMalluError(e);
  }
}

export function toMalluError(e: unknown): MalluError {
  if (e instanceof MalluError) return e;
  if (e instanceof RangeError) {
    return new MalluError('runtime', 'Stack niranju ishtaa! Recursion valare koodi poyi.');
  }
  // A bug in MalluScript itself, not in the user's program.
  return new MalluError('runtime', `MalluScript-inu thanne oru pishaku pattiyathaa: ${String(e)}`);
}
