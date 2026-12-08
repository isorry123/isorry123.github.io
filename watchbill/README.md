# Watchbill Maker

A browser-based tool for building and rotating a watch, quarter & station bill. Manage your roster, track qualifications and under-instruction status, auto-rotate a fair multi-day watch schedule, swap out sick or incapacitated personnel, and print/save the bill as a PDF.

Live at **https://isorry123.github.io/watchbill/**. The app opens on a short **How It Works** page, and **Try it with an example crew** fills in a made-up roster so you can see it work before typing anything.

## How it works

1. **Roster** — add each person, then mark every station as *Qualified*, *Under Instruction* (trainee), *Exempt*, or blank.
2. **Watch Stations** — the spots that need a person every watch. Tick "Allow UI seat" where a trainee can sit in.
3. **Watchbill** — pick how many days the bill covers (1–14) and the minimum rest between watches (default 4 hours). The standard Navy watches are preloaded and can be edited.
4. **Auto-Rotate** fills every watch. For each seat it picks someone who:
   - is Available and qualified on that station (Exempt, Limited and Sick people are skipped, and the app lists them),
   - isn't already on an overlapping watch,
   - still gets the minimum rest before and after, across midnight and across days,
   - has stood the fewest night watches (anything touching 0000–0400), so the mid rotates,
   - has stood the fewest **hours** so far (a 2-hour dog watch counts as 2 hours).

   If there aren't enough rested people, the main seat is still filled and flagged amber ("short rest"). Trainee seats are left empty rather than cut into anyone's rest. The **Watch load** table shows hours, watches, night watches and short-rest counts per person.
5. **Swap / Sick** — marking someone Sick or Limited hands their watches to the best available replacement. Marking them Available again leaves the bill alone; press **Fill Empty Watches** to give them open slots.

Exempt and Limited people can always be hand-picked from a seat's dropdown.

**Leave / liberty and can't-stand times:** press **Set** in a person's roster row to add whole days they're away, and times of day they can't stand (one click for "No mid watch" or "No nights", or any custom window). Auto-Rotate and sick-call backfill skip them for those dates and hours, the dropdowns grey them out, and if leave is added after a bill is built, the affected seats turn red so you know to re-fill them.

### Monthly duty and shift bills (in port, shore duty)

Use **Bill → + New bill…** at the top to start another bill that shares the same roster:

- **24-hour duty, whole month** — e.g. Command Duty Officer, 0800 to 0800, with 48 hours' rest between duties by default.
- **8-hour shifts, whole month** — Day / Swing / Night.
- **Standard watches** — the 4-hour + dog watch rotation.

Everything is adjustable: **Quick setup** splits the day into 24, 12, 8, 6 or 4-hour shifts from any start time, the **whole month** picker sets the dates, and the periods can be edited by hand. Bills with only a few seats a day show as a one-page month calendar (weekends highlighted) that prints on a single sheet. Weekend shifts are rotated so the same people don't get every Saturday. Switch bills from the same dropdown; set each person's quals for a bill's stations on the Roster tab while that bill is selected.

## Your data never leaves your device

This app has no server, no database, and no login. Everything you type — names, qualifications, the watchbill itself — is saved using your browser's built-in **local storage**, a small storage space every website has that only that website, in that specific browser, can read.

Concretely, that means:

- **Nothing is transmitted anywhere.** The app makes zero network requests once the page has loaded — not to us, not to any analytics service, not to any third party. You can disconnect from the internet entirely and the app keeps working.
- **Even hosted on GitHub Pages, this holds true.** GitHub Pages is just serving static files (the same HTML/CSS/JS you could run from your own computer) — it has no backend that could receive or store your roster data. GitHub's servers see the same thing any web host sees for any page load (basic access logs like your IP address and the fact that you requested the page), but they never see your crew names, qualifications, or watchbill contents, because that data is never sent in a request in the first place.
- **Your data stays on this device, in this browser.** It won't show up if you open the app on your phone, on a different computer, or even in a different browser on the same computer (Chrome and Safari, for example, don't share storage). It's tied to one browser profile on one device.
- **Clearing your browser data will erase it.** If you clear your browsing data/cookies/site data for this page, or use a private/incognito window, your watchbill and roster will be wiped or won't persist. Use the **Export Backup (JSON)** button in the sidebar regularly if you've built out a roster you care about — see below.

## Backing up and restoring your data

Since your data lives only in this one browser, it's worth backing it up:

- **Export Backup (JSON)** (in the sidebar) downloads a single `.json` file containing your entire roster, stations, watch periods, and current watchbill assignments. Keep this file somewhere safe — email it to yourself, save it to a cloud drive, whatever you'd normally do with an important file.
- **Import Backup (JSON)** loads a previously exported file back into the app. This **replaces everything currently in the app**, so use it to restore a backup or to move your data to a different browser/device, not to merge two rosters together.

This export file is also the way to move your data between the GitHub Pages version and your own offline copy (see below) — they don't share storage, so export from one and import into the other.

## Getting your own offline copy

Yes — this is a plain HTML/CSS/JS app with no build step and no dependencies, so downloading your own copy is genuinely simple:

1. On the GitHub repo page, click the green **Code** button, then **Download ZIP**.
2. Unzip it anywhere on your computer.
3. Open `index.html` by double-clicking it. It opens in your default browser and just works — no server, no install, no internet connection required.

That local copy is completely independent from the GitHub Pages version — they don't share data (different browser storage, tied to the file's location), so think of the GitHub Pages link as the "always up to date, share with anyone" version, and your downloaded copy as your own private, fully offline instance.

## What this means for shared or public computers

Because the data lives in browser storage tied to that machine, anyone who uses the same browser profile on the same computer after you could open the page and see what you entered. If you're using this on a shared or public computer, use a private/incognito window (which won't save anything after you close it) or clear site data when you're done.
