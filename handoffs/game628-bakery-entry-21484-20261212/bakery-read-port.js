Object.defineProperty(window,"bakeryInteraction",{value:()=>structuredClone({
 owner:"game628-unified-life-host",entityId:"player",modelKey:te.getComponent("player","Model3D").modelKey,
 place:ne.place,room:ne.room,townDay:I.state().townDay,realDate:I.state().realDate,minute:ne.minute(),
 guards:{saving:I.busy(),worldOverlay:!!Y(),pause:document.documentElement.dataset.pauseOverlay==="true",portrait:pe.matches,caseModal:e.open,onBus:!!d,crossing:u?.kind},
 bakery:{open:ne.bakeryDoorOpen(),openedAt:ne.settings().economy.bakery.openedAt,closedAtMinute:qi.pickupClose,door:{...at.door,distance:Ni(q,at.door)},exit:{...at.roomExit,distance:Ni(q,at.roomExit)},shelf:{...at.shelf,distance:Ni(q,at.shelf),reachable:ne.canReachShelf()}},
 actions:ne.actions(),streetPrompts:zt(),confirmation:ne.confirmation,events:ne.snapshot().events,
 receipt:{location:I.state().location,wallet:I.state().wallet,bank:I.state().bank,bag:I.state().bag,stock:I.state().stock,ledger:I.state().ledger,processed:I.state().processed,last:I.state().last}
})});
