import { describe, expect, test } from 'vitest';
import { runMallu } from './helpers';

const outOf = async (src: string) => {
  const r = await runMallu(src);
  if (r.error) throw new Error(r.error);
  return r.out;
};
const errorOf = async (src: string) => (await runMallu(src)).error ?? '';

describe('values and operators', () => {
  test('arithmetic and precedence', async () => {
    expect(await outOf('parayu(2 + 3 * 4, (2 + 3) * 4, 2 ** 3 ** 2, 10 % 4, -5 + 2)')).toEqual(['14 20 512 2 -3']);
  });
  test('booleans and logic words', async () => {
    expect(await outOf('parayu(sheri um thettu, sheri allel thettu, alla sheri, 1 < 2 && 2 < 3)')).toEqual([
      'thettu sheri thettu sheri',
    ]);
  });
  test('== is strict', async () => {
    expect(await outOf('parayu(1 == "1", 1 != "1", onnumilla == ariyilla)')).toEqual(['thettu sheri thettu']);
  });
  test('string concat and templates', async () => {
    expect(await outOf('vekku x = 3\nparayu("x=" + x, `${x} * 2 = ${x * 2}`)')).toEqual(['x=3 3 * 2 = 6']);
  });
  test('compound assignment and ++', async () => {
    expect(await outOf('vekku a = 5\na += 2\na *= 3\na++\n--a\nparayu(a)')).toEqual(['21']);
  });
  test('ternary', async () => {
    expect(await outOf('vekku m = 80\nparayu(m >= 50 ? "pass" : "fail")')).toEqual(['pass']);
  });
  test('semicolons are optional but allowed', async () => {
    expect(await outOf('vekku a = 1; vekku b = 2; parayu(a + b);')).toEqual(['3']);
  });
  test('enkil works as a short form of aanenkil', async () => {
    expect(await outOf('5 > 3 enkil { parayu("athe") }')).toEqual(['athe']);
  });
});

describe('scope and functions', () => {
  test('block scope', async () => {
    expect(await outOf('vekku x = 1\nsheri aanenkil { vekku x = 2\nparayu(x) }\nparayu(x)')).toEqual(['2', '1']);
  });
  test('closures', async () => {
    const src = `
pani counter() {
  vekku n = 0
  thirichu pani () { n++\n thirichu n }
}
vekku c = counter()
c()
c()
parayu(c())`;
    expect(await outOf(src)).toEqual(['3']);
  });
  test('functions are hoisted', async () => {
    expect(await outOf('parayu(double(4))\npani double(x) { thirichu x * 2 }')).toEqual(['8']);
  });
  test('missing args are ariyilla', async () => {
    expect(await outOf('pani f(a, b) { thirichu b }\nparayu(f(1))')).toEqual(['ariyilla']);
  });
});

describe('lists, strings, objects', () => {
  test('list methods', async () => {
    const src = `
vekku l = [3, 1, 2]
l.cherkku(5)
parayu(l.neelam, l.edukku(), l.adukku(), l.evide(2), l.kashanam(1))
parayu(l.adukku(pani (a, b) { thirichu b - a }))`;
    expect(await outOf(src)).toEqual(['4 5 [1, 2, 3] 1 [2, 3]', '[3, 2, 1]']);
  });
  test('string methods and indexing', async () => {
    expect(await outOf('vekku s = " Kerala "\nparayu(s.vrithiyakku().valuthakku(), s[1], "a,b".murikku(","), "ha".aavarthikku(3))')).toEqual([
      'KERALA K ["a", "b"] hahaha',
    ]);
  });
  test('objects, index access, thakkol', async () => {
    expect(await outOf('vekku o = { a: 1 }\no.b = 2\no["c"] = 3\nparayu(o.a + o["b"], thakkol(o))\noro k o il { parayu(k) }')).toEqual([
      '3 ["a", "b", "c"]',
      'a',
      'b',
      'c',
    ]);
  });
  test('builtins', async () => {
    expect(await outOf('parayu(sankhya("42") + 1, vaakku(5) + 1, tharam([]), tharam({}), neelam("abc"), kanakku.max(3, 9))')).toEqual([
      '43 51 list vasthu 3 9',
    ]);
  });
  test('bhagyam stays within range', async () => {
    const out = await outOf('vekku ok = sheri\noro i 1 muthal 200 vare { vekku r = bhagyam(1, 3)\n (r < 1 allel r > 3) aanenkil { ok = thettu } }\nparayu(ok)');
    expect(out).toEqual(['sheri']);
  });
});

describe('Manglish errors', () => {
  test('undefined variable suggests a close name', async () => {
    expect(await errorOf('vekku amount = 5\nparayu(amout)')).toContain('"amount" aano udheshichathu?');
  });
  test('JavaScript keywords get a hint', async () => {
    expect(await errorOf('let x = 5')).toContain('"vekku"');
    expect(await errorOf('if (x > 5) { }')).toContain('aanenkil');
    expect(await errorOf('console.log("hi")')).toContain('"parayu"');
  });
  test('JavaScript method names get a hint', async () => {
    expect(await errorOf('vekku l = []\nl.push(1)')).toContain('".cherkku"');
  });
  test('urappa cannot be changed', async () => {
    expect(await errorOf('urappa PI = 3.14\nPI = 3')).toContain('urappa aanu ishtaa');
  });
  test('division by zero', async () => {
    expect(await errorOf('parayu(1 / 0)')).toContain('Poojyam');
  });
  test('missing closing brace points at the opening line', async () => {
    const e = await errorOf('vekku x = 1\nx > 0 aanenkil {\n  parayu(x)\n');
    expect(e).toContain('Line 2');
    expect(e).toContain('"}" kaananilla');
  });
  test('forgetting aanenkil', async () => {
    expect(await errorOf('vekku x = 1\nx > 0 {\n}')).toContain('"aanenkil"');
  });
  test('aanenkil in the wrong place', async () => {
    expect(await errorOf('aanenkil x > 0 { }')).toContain('SHESHAM');
  });
  test('calling a non-function', async () => {
    expect(await errorOf('vekku x = 5\nx()')).toContain('oru pani alla');
  });
  test('infinite loops are stopped', async () => {
    expect(await errorOf('sheri ullidatholam { }')).toContain('Ee loop nirthunnilla');
  }, 5000);
  test('deep recursion is stopped', async () => {
    expect(await errorOf('pani f(n) { thirichu f(n + 1) }\nf(0)')).toContain('stack niranju');
  });
  test('mathi outside a loop', async () => {
    expect(await errorOf('mathi')).toContain('loop-inte ullil');
  });
  test('uncaught eriyu', async () => {
    expect(await errorOf('eriyu "ayyo"')).toContain('Aarum pidichilla');
  });
  test('errors carry line numbers', async () => {
    expect(await errorOf('parayu(1)\nparayu(2)\nparayu(nope)')).toContain('Line 3');
  });
});
