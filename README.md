# isorry123.github.io

The homepage is an empty Irish pub. It's a plain page with one fixed picture of the room and a few close-ups, so
nothing moves except the fire. There's no build step.

```text
/
├── index.html      # The homepage: the room, the games list, about, and the close-ups
├── pub.css         # Its styles
├── 404.html        # Not found. Also forwards links from the old site to /archive/
├── images/         # The pictures of the pub, and photos
├── fonts/          # Goudy Bookletter 1911 and Alegreya Sans (SIL Open Font License)
├── render/         # The three.js scene the pub pictures are rendered from
└── archive/        # The whole old site: the submarine, arcade, Nihon, library, island, games and essays
```

## Adding a game

1. In `index.html`, copy the `<article>` under **Games** and change the picture, text and links.
2. To put its box on the shelf, add it to the shelf in `render/pub.js` next to Kugishi and render the pictures again
   (see `render/README.md`).

## The accordion playlist

The stage close-up plays a YouTube playlist, muted until someone turns the sound on. To change it, edit
`data-playlist` in `index.html`.

## The old site

It still runs at `/archive/`, but nothing on the homepage links to it. Links to old pages, such as
`/games/lemonade.html`, are forwarded there by `404.html`. How it works is described in `archive/README.md`.
