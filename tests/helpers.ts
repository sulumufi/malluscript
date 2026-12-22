import { run } from '../src';

export async function runMallu(source: string, inputs: string[] = []) {
  const out: string[] = [];
  const error = await run(
    source,
    {
      print: (t) => out.push(t),
      input: async () => inputs.shift() ?? '',
    },
    { timeLimitMs: 2000 },
  );
  return { out, error: error?.format() ?? null, raw: error };
}
