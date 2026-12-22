import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { EXAMPLES, compile } from '../src';
import { runMallu } from './helpers';

const read = (f: string) => readFileSync(`examples/${f}`, 'utf8');

const EXPECTED: Record<string, string[]> = {
  '01-hello.mallu': ['Namaskaram, Lokam! 🙏', 'Ente peru Unni, vayassu 25.', 'Adutha kollam: 26'],
  '02-chaya-kada.mallu': ['Total: ₹58.8', 'Kollalo, nalla kachavadam!'],
  '03-gunanapattika.mallu': Array.from({ length: 10 }, (_, i) => `${i + 1} x 7 = ${(i + 1) * 7}`),
  '04-fizzbuzz.mallu': ['1', '2', 'Kidu', '4', 'Polichu', 'Kidu', '7', '8', 'Kidu', 'Polichu', '11', 'Kidu', '13', '14', 'Kidu Polichu!'],
  '05-onam-sadya.mallu': [
    'Ilayil 6 vibhavangal:',
    ' • choru', ' • sambar', ' • avial', ' • thoran', ' • pappadam', ' • payasam',
    'CHORU, SAMBAR, AVIAL, THORAN, PAPPADAM, PAYASAM',
    'Neelamulla perukal: ["pappadam", "payasam"]',
    '{ peru: "Ammachi", payasamGlass: 4 }',
    'Payasam undu, sadya complete! 🎉',
  ],
  '06-recursion.mallu': ['5! = 120', 'Fibonacci: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55]'],
  '07-loops.mallu': ['Count: -2', 'Odd: 1', 'Odd: 3', 'Odd: 5', '3... 2... 1 ... 🚀'],
  '08-pishaku.mallu': [
    '5',
    'Pidichu: Poojyam kondu harikkalle!',
    'Ithum pidichu: "undefinedVariable" aara? Ivane njan ariyilla. Aadyam "vekku" cheyyu.',
  ],
};

describe('examples', () => {
  for (const [file, expected] of Object.entries(EXPECTED)) {
    test(file, async () => {
      const { out, error } = await runMallu(read(file));
      expect(error).toBeNull();
      expect(out).toEqual(expected);
    });
  }

  test('guess game finishes with the right number of tries', async () => {
    const guesses = Array.from({ length: 20 }, (_, i) => String(i + 1));
    const { out, error } = await runMallu(read('09-guess-game.mallu'), guesses);
    expect(error).toBeNull();
    expect(out.at(-1)).toMatch(/^Kidu! \d+ sramathil kandupidichu!/);
  });

  test('every example compiles to JavaScript that parses', () => {
    for (const file of [...Object.keys(EXPECTED), '09-guess-game.mallu']) {
      const { js, error } = compile(read(file));
      expect(error).toBeNull();
      expect(() => new Function(js!)).not.toThrow();
    }
  });
});

test('EXAMPLES lists every file in examples/ with a title', () => {
  expect(EXAMPLES.map((e) => e.id)).toEqual(Object.keys(EXPECTED).map((f) => f.replace('.mallu', '')).concat('09-guess-game'));
  for (const e of EXAMPLES) {
    expect(e.title).not.toBe(e.id);
    expect(e.code).toBe(read(`${e.id}.mallu`));
  }
});
