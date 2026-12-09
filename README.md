The site is a set of rooms. The front door (`/`) is a submarine control room on
the ocean floor; hatches lead to the arcade and the pub, and a ladder goes up to `/now`.

**To plant a new note, game or tool, add an entry to `garden.json`.** The submarine's
wall chart and captain's log, the plain list (Chart button / screen readers / no-WebGL),
and the arcade cabinets (anything tagged `game`) all read from it.

```text
/
├── index.html                  # Front door: the submarine (sub.js) + the chart, a plain list of everything
├── sub.js                      # The submarine control room (three.js)
├── garden.json                 # The one list of notes, games and tools, plus /now (text + the book's items)
├── style.css                   # Shared stylesheet
├── template.html               # Blank boilerplate for creating new pages fast
├── hub/index.html              # Old /hub/ link: redirects to /
├── now/
│   ├── index.html              # /now/: what I'm up to (top of the sub's ladder)
│   └── island.js               # The desert island: dock, sub, beach, and a book with the /now words
├── games/                      # /games/: walkable 3D arcade (arcade.js), one cabinet per game in garden.json
│   ├── index.html
│   └── lemonade.html ...       # One self-contained .html per game
├── media/                      # /media/: walkable 3D Irish pub (pub.js), video on the stage, photos from assets/images
│   ├── index.html              # Change the stage video with STAGE_PLAYLIST / STAGE_VIDEO near the bottom
│   └── pub.js
├── notes/                      # Essays, tech guides, music, gear, craft notes
└── assets/                     # Static media, shared scripts (pointer-look.js) and downloadable files
    ├── images/                 # Photos (the pub hangs three of these at random)
    └── files/
```

**The captain's video:** paste its YouTube id into `GAZETTE_VIDEO` near the bottom of `index.html`.
It plays in the newspaper on the captain's table (and in the chart), and never autoplays.

Old homepage links still work: `/?tag=linocut`, `/?q=…`, `/#garden` and `/#workbench`
open the chart, filtered where it makes sense.
