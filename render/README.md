# The pub scene

`pub.js` builds the room in three.js and `render.js` lights it slowly and carefully, which is why the site ships
finished pictures instead of running this in the browser.

```sh
cd render
npm install && npx playwright install chromium
node shoot.js --draft shelf   # a quick small one, saved in render/draft/
node shoot.js                 # every picture, saved over the ones in /images (several minutes)
```

To put another game on the shelf, copy the `game(A.kug, ...)` call in `pub.js`, with its own entry beside `kug`.
Its cover art comes from a picture in `/images`, so add that name to the `pics` list too.
