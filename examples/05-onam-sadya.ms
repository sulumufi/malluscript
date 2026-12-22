// Onam sadya 🍌 — lists and objects
vekku vibhavangal = ["choru", "sambar", "avial", "thoran", "pappadam"]
vibhavangal.cherkku("payasam")

parayu("Ilayil", vibhavangal.neelam, "vibhavangal:")
oro item vibhavangal il {
    parayu(" •", item)
}

vekku valuthu = vibhavangal.maattu(pani (x) { thirichu x.valuthakku() })
parayu(valuthu.yojippikku(", "))

vekku neelamullath = vibhavangal.arichedukku(pani (x) { thirichu x.neelam > 6 })
parayu("Neelamulla perukal:", neelamullath)

vekku guest = { peru: "Ammachi", payasamGlass: 3 }
guest.payasamGlass += 1
parayu(guest)

vibhavangal.undo("payasam") aanenkil {
    parayu("Payasam undu, sadya complete! 🎉")
}
