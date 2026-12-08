```text
/
├── index.html                  # Homepage (Digital Garden hub)
├── style.css                   # Shared stylesheet (extracted from index.html)
├── template.html               # Blank boilerplate for creating new pages fast
├── now/
│   └── index.html              # Clean URL: yourdomain.com/now/
├── hub/                        # /hub/: the hub room, a walkable submarine control room (sub.js)
│   ├── index.html              # Hatches to the arcade and the tavern; ladder back up to /
│   └── sub.js                  # Garden nodes over the plotting table come from the homepage cards
├── games/                      # Playable browser games (one self-contained .html each)
│   ├── index.html              # /games/ hub, pulls game cards from the homepage garden
│   └── lemonade.html
├── media/                      # /media/: walkable 3D Irish pub (pub.js), video on the stage, photos from assets/images
│   ├── index.html              # Change the stage video with STAGE_VIDEO near the bottom
│   └── pub.js
├── notes/                      # Essays, tech guides, music, gear, craft notes
│   ├── vlsm-visual-guide.html
│   ├── linocut-jig.html
│   └── pcc-25yd-zero.html
└── assets/                     # Static media and downloadable files
    ├── images/                 # Photos, diagrams, linocut scans
    │   ├── linocut-toad.webp
    │   └── harbor-walk.webp
    └── files/                  # Downloadable PDFs, lead sheets, Packet Tracer .pkt files
        └── dark-eyes-lead.pdf
```
