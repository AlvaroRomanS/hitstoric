"""Turns a Spotify playlist export (CSV) into a song list file for the game.

Usage:
    python tools/csv-to-songs.py songs/playlist.csv                  -> writes songs/playlist.txt
    python tools/csv-to-songs.py songs/playlist.csv songs/mine.txt   -> writes songs/mine.txt
    python tools/csv-to-songs.py songs/playlist.csv --lang en        -> marks the songs as English

The CSV needs the columns "Track Name", "Artist Name(s)" and "Release Date",
as in exports made with Exportify. Every song gets the same language (Spanish
unless --lang says otherwise). The output is not checked: review it by hand.
The new file isn't added to songs/genres.txt; add a line there to use it in the game.
"""

import argparse
import csv
from pathlib import Path

HEADER = """# One song per line:   Year | Artist | Title | Language
# Language: en (English) or es (Spanish).
# Optional 5th column: an Apple Music/iTunes track ID, to force a specific recording.
# Lines starting with # are ignored.
# Made from {source} with tools/csv-to-songs.py.

"""


def clean(text):
    # "|" separates the columns, so it can't appear inside a value.
    return " ".join(text.replace("|", "/").split())


def main():
    parser = argparse.ArgumentParser(description="Convert a Spotify playlist CSV into a song list.")
    parser.add_argument("csv", type=Path, help="the playlist CSV")
    parser.add_argument("output", type=Path, nargs="?", help="the .txt file to write (default: next to the CSV)")
    parser.add_argument("--lang", default="es", choices=["es", "en"], help="language of the songs (default: es)")
    args = parser.parse_args()

    output = args.output or args.csv.with_suffix(".txt")
    if output.exists():
        parser.error(f"{output} already exists; pick another name so it isn't overwritten")

    lines = []
    # utf-8-sig drops the invisible marker some exports put at the start of the file.
    with args.csv.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            year = (row.get("Release Date") or "")[:4]
            # Several artists come separated by ";": "Willie Colón;Rubén Blades" -> "Willie Colón & Rubén Blades"
            artist = " & ".join(clean(name) for name in (row.get("Artist Name(s)") or "").split(";") if name.strip())
            title = clean(row.get("Track Name") or "")
            if not (year and artist and title):
                print(f"Skipped a row with missing data: {title or '?'} / {artist or '?'}")
                continue
            lines.append(f"{year} | {artist} | {title} | {args.lang}")

    lines.sort(key=lambda line: line.lower())  # by year, then artist
    output.write_text(HEADER.format(source=args.csv.name) + "\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {len(lines)} songs to {output}")


if __name__ == "__main__":
    main()
