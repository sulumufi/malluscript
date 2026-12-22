# 🥥 MalluScript

**Code ezhuthu, Malayalathil.** A small, fun programming language that works like JavaScript, with keywords in Malayalam written in English letters (Manglish).

```
vekku chaya = 12
vekku pazhampori = 2

pani total(c, p) {
    thirichu c + p * 8
}

total(chaya, pazhampori) > 25 aanenkil {
    parayu("Kollalo, nalla kachavadam!")
} allenkil {
    parayu("Ithu kondu entha aavan?")
}
```

Conditions and loops follow Malayalam word order: the condition comes first, then the word. `mazha aanenkil { … }` means "if it rains".

## Install

You need [Node.js](https://nodejs.org) 18 or newer.

```sh
npm install -g malluscript
```

## Use

MalluScript files end in `.ms`.

```sh
mallu hello.ms           # run a file
mallu                    # open the REPL
mallu js hello.ms        # show the JavaScript version
mallu -e 'parayu("hai")' # run code without a file
mallu --help
```

In the REPL, variables stay between lines and expression values are printed. An open `{` keeps it reading until you close it. Leave with `.purathu` or Ctrl+D.

On your computer there is no time limit. Press Ctrl+C to stop a loop that never ends. Errors show the line, a `^` under the problem and a message in Manglish, and `mallu` exits with code 1.

## A few words

| MalluScript | JavaScript |
| --- | --- |
| `vekku` | `let` |
| `urappa` | `const` |
| `parayu(…)` | `console.log(…)` |
| `chodikku(…)` | `prompt(…)` |
| `x aanenkil { } allenkil { }` | `if (x) { } else { }` |
| `x ullidatholam { }` | `while (x) { }` |
| `oro i 1 muthal 10 vare { }` | `for (let i = 1; i <= 10; i++) { }` |
| `oro x list il { }` | `for (const x of list) { }` |
| `pani` / `thirichu` | `function` / `return` |
| `sheri` / `thettu` | `true` / `false` |
| `nokku { } pidi (e) { }` | `try { } catch (e) { }` |

Example programs are in [`examples/`](examples). The full guide is on the docs page of the MalluScript web playground.

## Use it from JavaScript

The package is also a library, used by the web playground:

```js
import { run, compile, EXAMPLES } from 'malluscript';

const error = await run('parayu("hai")', {
  print: (text) => console.log(text),
  input: async (question) => 'Unni',
});
if (error) console.error(error.format());

compile('vekku x = 5').js; // "let x = 5;"
```

## Develop

```sh
npm install
npm test           # all tests
npm run build      # library, mallu command and types into dist/
node dist/mallu.js examples/04-fizzbuzz.ms
npm link           # use your local build as the global `mallu`
```

The language (lexer, parser, interpreter, JavaScript generator) is in `src/` and has no dependencies. The command is `src/cli/mallu.ts`.
