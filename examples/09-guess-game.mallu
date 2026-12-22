// Number guess game — uses chodikku (input)
vekku rahasyam = bhagyam(1, 20)
vekku sramam = 0

parayu("Njan 1 muthal 20 vare oru number orthittundu. Guess cheyyu!")

sheri ullidatholam {
    vekku guess = sankhya(chodikku("Ninte guess?"))
    sramam++

    guess == rahasyam aanenkil {
        parayu(`Kidu! ${sramam} sramathil kandupidichu! 🎉`)
        mathi
    } allenkil guess < rahasyam aanenkil {
        parayu("Kurachu koodi valuthu ⬆️")
    } allenkil {
        parayu("Kurachu cheruthu ⬇️")
    }
}
