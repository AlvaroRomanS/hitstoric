# Hitstoric / Hitstorico

The game is called **Hitstoric** in English and **Hitstorico** in Spanish (it follows the interface language).

A party game for players in the same room. The host screen plays a short clip of a hit song, and each player places the song in their timeline of earlier cards on their phone. A correct placement keeps the card, a wrong one discards it.

**Play it at https://alvaroromans.github.io/hitstoric/**. Open **Host a game** on the device connected to your speaker, and players scan the QR code with their phones. Phones don't need to be on the same Wi-Fi.

- **Host screen** (`host.html`): plays the music, so open it on the device connected to your speaker. It shows the room code and QR code, the settings and the scoreboard. After each song it shows the answer and a **Round summary**, one line per player, for example "Ana: Card ✔ Artist ✔ Song ✘".
- **Player screen** (`play.html`): each player's phone. Join by scanning the QR code or typing the room code.

Everything is free, with no accounts or keys:
- Song clips are the 30-second previews from Apple's public iTunes Search API.
- Phones and the host exchange small game messages through free public MQTT servers ([EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker), with [HiveMQ](https://www.hivemq.com/mqtt/public-mqtt-broker/) as a backup). This works on any Wi-Fi or mobile network. The host's browser still runs the game, so there's no game server of our own. These are public test servers with no uptime guarantee, and anyone who guessed a room's channel could see its player names and songs.
- The game is plain HTML/CSS/JavaScript with no build step, so any static web host works.

## Game modes

- **Take turns**: each round, one player places the song in their own timeline while everyone else watches. The host chooses where the song plays: on the **host screen** for everyone, or only on the **phone of the player whose turn it is**. On some phones (iPhones especially) that player may need to tap the record to start the music.
- **All at once**: everyone places the same song in their own timeline. The answer is revealed when everyone has locked in, or when the host presses **Reveal now**.
- **Guess the year** (preliminary): everyone picks the year they think the song came out, on a year slider. The exact year scores 10 points, with 1 point less for each year off (0 points at 10 or more years off). The slider covers the lobby's **Release years** range. The host chooses how to win:
  - **First to a score**: the first player to reach the target (10–500 points) wins. If several pass it on the same song, the highest score wins.
  - **Set number of songs**: after that many songs (3–50), the highest score wins.

**Name the song** (optional, any mode): when the host ticks **Bonus for naming the artist and song**, players can also type the artist and the song name before locking in. Suggestions from your song lists appear as they type (no internet lookups). Answers are checked forgivingly: capitals, accents, punctuation, "the", "feat. …" and version tags like "- Remastered" are ignored, and a typo or two is allowed in longer names. For songs by several artists, naming one of them counts. Each correct name is worth **+5 points** in Guess the year, or a **vinyl** (the little record icon) in the timeline modes, whether or not the card was placed right. Vinyls break ties at the end. A wrong name costs nothing.

Everyone starts with one face-up card, which doesn't count towards the score: everyone starts on 0. In **All at once** everyone gets the same starting card (players who join mid-game too); in **Take turns** each player gets their own. The host sets the number of cards needed to win (not counting the starting card), which defaults to 10. Scoring rules are kept in `js/game.js` and `js/host.js` so they're easy to change later.

## Languages

The game has two separate language settings.

**Interface language (Spanish or English).** Pick it with the flags at the top of the home page, or on the host screen. The host's choice is used on everyone's phone:
- The invite link and QR code include it (`&lang=es`), so the join screen is already in the right language.
- If the host changes it during the game, every phone switches straight away.

The choice is remembered on the host's device. All interface text is in `js/i18n.js`.

**Song languages.** In the host lobby, tick **Spanish**, **English** or both. When both are ticked, the **Language mix** slider sets how likely each song is to be in each language, for example 70% Spanish and 30% English. Each song is drawn using those chances. If one language runs out of songs, the other one is used. The counts under the genres and languages show how many songs match the current choice.

## Updating the live site

The site is served by GitHub Pages from the `main` branch of https://github.com/AlvaroRomanS/hitstoric. (The repository used to be called `needle-drop`; the old site address no longer works.) After changing anything (songs included), commit and push. The site updates about a minute later:

```powershell
git add -A
git commit -m "Describe the change"
git push
```

When you change the code, raise `APP_VERSION` in `js/version.js` by one before pushing. Pages show the version next to the logo ("v4"), and a page running an older copy fetches the new files and reloads by itself, so everyone ends up on the same version. Song list changes don't need a new version.

## Running it locally (for testing changes before pushing)

You need Python.

1. In this folder, start the web server:

   ```powershell
   python -m http.server 8000 --bind 0.0.0.0
   ```

   If Windows asks whether to allow Python through the firewall, allow it on **private networks**.

2. On the host computer, open the host page using the computer's **network address**, not `localhost`. That way the invite link and QR code work on phones:

   `http://<this computer's IP>:8000/host.html` (for example `http://10.181.26.12:8000/host.html`)

   To find the address, run `ipconfig` and look for "IPv4 Address" under your Wi-Fi adapter.

3. Players scan the QR code on the host screen. Their phones must be on the same Wi-Fi.

To test alone on one computer, open the host page and some player tabs. Duplicating a player tab works too: the copy notices the original tab and joins as a new player.

The host page must stay open for the whole game, because it holds the game. If it's closed or reloaded, the room ends and players join again with the new code. A player who reloads or whose phone sleeps rejoins automatically.

## Editing the song library

Songs live in the `songs/` folder, with one text file per genre:

```
songs/
  genres.txt        ← list of genres
  pop.txt
  rock.txt
  espanol-pop.txt
  ...
```

**Songs**: one per line, as `Year | Artist | Title | Language`:

```
1975 | Queen | Bohemian Rhapsody | en
2002 | Las Ketchup | Aserejé | es
```

- The year shown in the game is the one you write, so set it to the year you want players to guess.
- **Language** is the language the song is sung in: `es` for Spanish or `en` for English. `español`, `spanish`, `inglés` and `english` also work. A line with a missing or unknown language is skipped, and the browser console lists it.
- Lines starting with `#` are ignored.
- If a song plays the wrong recording, add the iTunes track ID as a 5th column to choose the exact recording: `1975 | Queen | Bohemian Rhapsody | en | 6781024437`. To find the ID, search the song on music.apple.com. The number after `?i=` in the song's link is the track ID.
- A genre file can mix languages. The Latin list, for example, has Spanish songs and English hits by Latin artists.
- Spanish songs are looked up in Apple's Spanish store first, which has many Spanish originals the US store doesn't. Live, acoustic and remix versions are avoided when the original is available, in English or Spanish ("En Directo", "Acústico"…).

The library comes with 1,091 songs in 9 genres: Pop (English), Rock (English), Hip-Hop & R&B, Dance & Disco, Latin, Pop (Español), Rock (Español), Reggaeton and Metal (English). That's 414 songs in Spanish and 677 in English.

**Genres**: add a new `.txt` file in `songs/`, then add a line to `genres.txt`:

```
80s Classics | eighties.txt
```

The host picks which genres to use in the lobby (the **All** and **None** buttons tick or clear them all at once), and the choice is remembered. A song listed in two selected genres only appears once, even if it's spelled a little differently (capitals, accents, punctuation, and "&" / "and" / "y" are ignored: "Fito & Fitipaldis" and "Fito y Fitipaldis" are the same artist). The order of songs in a file doesn't matter, because each game shuffles them.

**Release years**: the two-handle slider in the lobby limits the game to songs released between two years (for example only 1980–1999). It spans the earliest to the latest year in the song lists, so it grows when you add older or newer songs. The genre and language counts follow it. Above the slider, a small bar chart shows how many songs there are from each year in the ticked genres and languages. It updates as you tick boxes or drag the handles, and years outside the chosen range are dimmed.

**From a Spotify playlist**: export the playlist as a CSV (for example with Exportify), then run `python tools/csv-to-songs.py playlist.csv songs/new-genre.txt`. It writes a new song file in the format above (add `--lang en` for English songs). Check the years by hand: Spotify gives the date of the exact recording, so remasters and compilations show later years.

If a song has no preview on iTunes, it's skipped automatically. Skipped songs are listed under **Songs with no preview found** on the host screen so you can fix or remove them.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Home page (host or join, interface language flags) |
| `host.html`, `js/host.js` | Host screen: room, settings, audio, game state, reveal |
| `play.html`, `js/player.js` | Player screen: join, timeline, placing a card |
| `js/drag.js` | Dragging the mystery card along the timeline (cards slide out of the way) |
| `js/ui.js` | Shared screen helpers: cards, timelines, decade colours |
| `js/version.js` | Version number; pages running an older copy refresh themselves. Raise `APP_VERSION` with every update you publish |
| `fonts/Flames.ttf` | The "Flames" logo and number font ([FontSpace](https://www.fontspace.com/flames-font-f25529), freeware) |
| `img/hero-wide.jpg` | Guitarist poster on the home page on wide screens (laptops, TVs) |
| `img/hero.jpg` | Portrait guitarist poster on the home page on phones |
| `img/vinyl-icon.svg` | Vinyl record with a white rim: next to the logo, and the naming-bonus "vinyl" |
| `img/favicon.svg` | Browser tab icon (the H from the logo) |
| `img/swirl2.jpg` | Swirl painting behind the game screens |
| `img/swirl3.jpg` | Blue-green swirl on the mystery song card |
| `img/grain.svg`, `img/specks.svg`, `img/wear.svg` | Film grain and worn-print textures |
| `tools/csv-to-songs.py` | Turns a Spotify playlist CSV into a song file |
| `js/game.js` | Game rules: song piles per language, weighted draw, placement check, card insertion, scores, artist/title matching for the naming bonus |
| `js/library.js` | Reads the `songs/` folder, including each song's language |
| `js/i18n.js` | Interface text in Spanish and English, and the flag language picker |
| `js/preview.js` | Finds iTunes previews (cached in the browser) |
| `js/net.js` | Host/player connections through the MQTT relay servers |
| `css/style.css` | All styling |
