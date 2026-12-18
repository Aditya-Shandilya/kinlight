# Kinlight

An online island game for 2 to 6 friends. Everyone washes up on a different shore, then builds trails, trades goods and finds their way back to each other.

Works in any modern browser, on phones and computers. No accounts.

## Start it

You need Node.js 18 or newer.

```powershell
npm install
npm start
```

Open http://localhost:3000. Friends on the same Wi-Fi can use the "On your network" address it prints.

## Play with friends who are far away

Friends connect straight to your browser, peer to peer. No tunnel, no router settings.

1. Run `npm start` and open http://localhost:3000 on this computer.
2. Start an island and press **Copy invite link**. Send it to your friends.
3. Keep that tab and the terminal open while you play. The game runs on your computer, so if you close them everyone has to wait until you are back.

What the link relies on:

- The page itself loads from GitHub Pages. It holds only the files in `public/`, and no game data.
- PeerJS's free service introduces the browsers to each other, and a public STUN server tells each browser its own address. Game moves and chat go directly between you and your friends.
- As with any direct connection, you and each friend can see each other's IP address. Share the link only with people you trust.

Some networks, mostly offices, schools and a few mobile carriers, block direct connections. If a friend can't get in, have them try another network, such as Wi-Fi instead of mobile data.

After changing anything in `public/`, publish it again so friends get the same version. The page address is at the top of `public/net.js`.

You can also host the whole game on a server instead: `render.yaml` has settings for Render.

## Good to know

- **The 3D island:** drag to turn it, scroll or pinch to zoom, and drag with the right button or two fingers to move. **Fit** puts it back. The **3D on** button switches to a flat map for slow devices.
- **Dropped out?** Open the same link on the same device and browser to get your seat back. A bot covers for you after a minute.
- **Late friend?** They can watch, or take over a bot's seat.
- **Server restarted on your computer?** Games are saved in `data/` and carry on.

## For tinkering

| File | What it does |
| --- | --- |
| `engine.js` | All the rules, the islands and the bots |
| `server.js` | Rooms, seats, reconnects, clocks, saving |
| `public/` | The page: `app.js`, `net.js` (peer to peer), `board3d.js` (the 3D island), `art.js`, `sound.js`, `style.css` |

Run the checks with `npm test`. Costs, limits and goals are at the top and bottom of `engine.js`.

Settings (environment variables): `PORT`, `KINLIGHT_DATA` (save folder), `AWAY_MS`, `BOT_MS`, `OFFER_MS`.

## Contributing

There are two branches: `source` is the whole project, and `main` is only the published page. Work on `source`.

1. Fork the repository, then clone your fork.
2. Run `npm install`, then `npm start`, and open http://localhost:3000. Add bots to try things on your own.
3. Make your change on a new branch and run `npm test`.
4. Open a pull request into `source`.

Found a bug or have an idea? Open an issue.

### Publishing the page

Merging does not change what players see. The owner publishes `public/` from an up-to-date `source` branch:

```powershell
git push origin "$(git subtree split --prefix public source):main"
```

## Licence

MIT, see [LICENSE](LICENSE). Three.js and PeerJS are also MIT, under their own copyright: see `public/three-LICENSE.txt` and `public/peerjs-LICENSE.txt`.
