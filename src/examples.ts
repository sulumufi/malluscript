// The example programs in examples/, bundled in so the library can hand them out
// (the web playground lists them in its examples menu).

const files = import.meta.glob('../examples/*.mallu', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

const TITLES: Record<string, string> = {
  '01-hello': 'Namaskaram, Lokam',
  '02-chaya-kada': 'Chaya kada bill ☕',
  '03-gunanapattika': 'Gunanapattika (tables)',
  '04-fizzbuzz': 'Mallu FizzBuzz',
  '05-onam-sadya': 'Onam sadya (lists & objects)',
  '06-recursion': 'Recursion',
  '07-loops': 'Loops, mathi & vittekk',
  '08-pishaku': 'nokku / pidi (errors)',
  '09-guess-game': 'Number guess game (input)',
};

export interface Example {
  /** File name without .mallu, like "04-fizzbuzz". */
  id: string;
  title: string;
  code: string;
}

export const EXAMPLES: Example[] = Object.entries(files)
  .map(([path, code]) => {
    const id = path.split('/').pop()!.replace('.mallu', '');
    return { id, title: TITLES[id] ?? id, code };
  })
  .sort((a, b) => a.id.localeCompare(b.id));
