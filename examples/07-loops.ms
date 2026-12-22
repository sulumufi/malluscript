// While loops, mathi (break) and vittekk (continue)
vekku count = 10
count > 0 ullidatholam {
    count = count - 3
}
parayu("Count:", count)

oro i 1 muthal 10 vare {
    i == 7 aanenkil { mathi }
    i % 2 == 0 aanenkil { vittekk }
    parayu("Odd:", i)
}

// Countdown — "vare" works backwards too
vekku launch = []
oro i 3 muthal 1 vare {
    launch.cherkku(i)
}
parayu(launch.yojippikku("... "), "... 🚀")
