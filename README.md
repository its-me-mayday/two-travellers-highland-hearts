# Two Travellers: Highland Hearts

A co-op adventure for two across Scotland, in the spirit of *It Takes Two*.
Luca (the software engineer) and Nicole (the travel agent) follow their real
road trip, from Edinburgh to the Isle of Skye and back, to break the spell of
the Cailleach, the winter witch who froze every heart in the Highlands.

The PC is the screen, the phones are the controllers: open the game on the PC,
scan the QR code with two phones, pick Luca or Nicole, and go.

**Play:** https://its-me-mayday.github.io/two-travellers-highland-hearts/

## How it works

- **Screen** (`index.html`): hosts a room, runs the game (Three.js + Rapier),
  vertical split-screen, one half per traveller.
- **Controller** (`play.html`): floating joystick on the left; on the right,
  drag to look around and tap to put the camera back behind you; buttons for
  jump, action and the chapter's ability. The layout will change with every chapter.
- **Camera:** third person, always drifting back behind the traveller. After you
  look around it waits a moment, then comes back on its own. Walking sideways or
  towards the camera doesn't drag it round, so the stick never flips.
- **Network:** WebRTC data channels via PeerJS (the broker is only used for the
  handshake). Phones and PC should be on the same Wi-Fi.
- Co-op is required: if a phone drops, the game pauses until it's back.

### Development

```sh
npm install
npm run dev     # http://localhost:5173
npm test
npm run build
```

- `?net=local` uses a `BroadcastChannel` instead of WebRTC: open the
  controller in other tabs of the same browser.
- `?keys=1` lets the keyboard play both travellers on one PC
  (Luca: WASD, Q/E/Z/X look, C camera behind, Space jump, F action, R ability;
  Nicole: IJKL, U/O/N/M look, B camera behind, Enter jump, H action, Y ability).

## Chapter 1: Edinburgh

Up the Royal Mile from Holyrood Park to the Castle:

- **The frozen gate:** a crowd of tourists blocks the control box. Nicole raises
  her guide flag (hold *Ability*) and leads them away; Luca hacks the box
  (hold *Ability* next to it).
- **Midges:** swat the swarms with Luca's camera flash or Nicole's umbrella (*Action*).
- **Frozen sheep** in Parliament Square charge at you: a couple of hits and they're
  soft again, and they'll follow Nicole's flag.
- **The livestock scale** on the Esplanade needs three sheep to break the ice on the
  drawbridge winch. Then Luca hacks it, the bridge comes down, and the Cailleach
  shows up to complain.
- **Boss: MacGelo**, the Cailleach's frozen piper, in Crown Square. His ice shield
  is fed by two standing stones: Luca has to hack both while Nicole keeps him busy.
  Then he gets cocky and starts parading around the square, so Nicole lures him with
  her flag into the line of the One O'Clock Gun and Luca fires it. His frost armour
  only melts with the couple move. Watch out for frost rings (jump them) and
  ice shards (hit them).
- **Bond meter:** acting together (hits close to each other, guiding, hacking) fills
  the heart in the middle of the HUD. When it's full, press *Ability* together
  and you get the *Abbraccio caloroso*: a heat wave that clears midges, calms sheep
  and melts MacGelo's armour.
- **Highland Games:** a caber toss near the Royal Mile, with a power bar and a release
  angle. Each player's record is saved.
- **Finale:** MacGelo shatters, the sun comes back, fireworks over the castle, then an
  end card with your time, postcards and records (saved in the browser).

Nine postcards are hidden around the city, each with a curiosity about the place
where you find it (Arthur's Seat, the Heart of Midlothian, the One O'Clock Gun…).
A few easter eggs from our real road trip are in there too: the hire car parked
by the palace, some shops, and Ciuffo's advice about fuel in Kilchoan.

Nobody tells you how to solve things: the objective says what, not how. If you
stay stuck for a while, Ciuffo drops a hint, vague first and plain at the end.
The chapter opens with a short film, and every big success gets its own cutscene.

Three hearts each; run out and you're back at the last checkpoint. Ciuffo the
Highland cow comments on everything.

## Roadmap

1. ✅ Platform: room, QR, phone controllers (network layer from Love Racing)
2. ✅ Two travellers in split-screen, third-person camera, look-around
3. ✅ Chapter 1, Edinburgh: hack and guide flag, crowd puzzle, midges, sheep, scale and drawbridge, Ciuffo
4. ✅ Bond meter and couple combo, caber toss, saves, boss MacGelo, closing film
5. Chapters 2–7: Pitlochry, Aberdeen, Loch Ness, Skye, Mull, Stirling
6. Music, sound, ending

## Credits

Chibi characters from [Love Racing](https://github.com/mayday-gaming/love-racing).

## License

[MIT](LICENSE)
