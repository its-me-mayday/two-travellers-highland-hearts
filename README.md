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

## Roadmap

1. ✅ Platform: room, QR, phone controllers (network layer from Love Racing)
2. ✅ Two travellers walking and jumping in split-screen (test meadow in Holyrood Park)
3. Chapter 1, Edinburgh: hack and guide flag, first co-op puzzle, midges and sheep, first boss, Hamish
4. Bond meter and couple combos, checkpoints and saves, first Highland Games mini-game
5. Chapters 2–7: Pitlochry, Aberdeen, Loch Ness, Skye, Mull, Stirling
6. Music, animations, ending

## Credits

Chibi characters from [Love Racing](https://github.com/mayday-gaming/love-racing).

## License

[MIT](LICENSE)
