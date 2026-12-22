// Chaya kada bill ☕
vekku chaya = 12
vekku vada = 10
urappa GST = 0.05

pani bill(chayaCount, vadaCount) {
    vekku total = chayaCount * chaya + vadaCount * vada
    thirichu total + total * GST
}

vekku amount = bill(3, 2)
parayu("Total: ₹" + amount)

amount > 50 aanenkil {
    parayu("Kollalo, nalla kachavadam!")
} allenkil amount > 30 aanenkil {
    parayu("Kuzhappamilla.")
} allenkil {
    parayu("Saaramilla ishtaa, naale nokkam.")
}
