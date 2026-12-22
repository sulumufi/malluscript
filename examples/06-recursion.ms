// Recursion: factorial and Fibonacci
pani factorial(n) {
    n <= 1 aanenkil { thirichu 1 }
    thirichu n * factorial(n - 1)
}

pani fib(n) {
    n < 2 aanenkil { thirichu n }
    thirichu fib(n - 1) + fib(n - 2)
}

parayu("5! =", factorial(5))

vekku fibs = []
oro i 0 muthal 10 vare {
    fibs.cherkku(fib(i))
}
parayu("Fibonacci:", fibs)
