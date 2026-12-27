# Gil Chen, portfolio

Medical illustration, design, the tools I build and the things I print, laid out like an architect's drawing set. Each work is a numbered sheet, the header and footer are title blocks, and the journal is the revision log. Everything on the site is a plain text file in `content/`, so posting means adding a folder and running one command.

This repository holds the code, under the MIT License. `content/`, with the texts, pictures, 3D models and videos, is a private repository, [gil336699/portfolio-content](https://github.com/gil336699/portfolio-content), brought in as a git submodule: the pictures, models and videos are on the site, but not here.

**Live site:** https://gil336699.github.io

## Run

You need [Node.js](https://nodejs.org) 22.18 or newer. The key plan's park is made with two of Gil's apps and the home page's growth line with a third, which come in as git submodules with the content, so clone with them:

```bash
git clone --recurse-submodules https://github.com/gil336699/gil336699.github.io.git
cd gil336699.github.io
npm ci
npm run dev
```

In a copy cloned without them, run `git submodule update --init` once. The content is private, so only Gil's GitHub account can fetch it; without it there is nothing to build. Without that access the clone stops at `content/` and leaves the three public engines in `vendor/` empty too; `git submodule update --init --force vendor/voronoi-studio vendor/route-map-studio vendor/line-growth` fetches those.

Then open http://localhost:5210. The dev server shows drafts, and answers only on this computer, so drafts never show to others on the same Wi-Fi. It renders each page fresh, so a saved Markdown file shows when you reload the page; the stylesheet updates by itself. The first page takes a few seconds longer while it makes the parks.

## Publish

Every push to `main` builds the site and puts it live through GitHub Pages (`.github/workflows/pages.yml`). It takes about a minute. The build job runs lint and the tests first, with read-only access, so a commit that fails them never goes live; only the separate deploy job can write to Pages. Only the built site is published; the content's files never go into this repository.

A change in `content/` goes live in two pushes, because this repository pins the content's commit: first the content, then the new pin.

```bash
cd content
git add work/<folder>        # name what you add: some drafts stay uncommitted on purpose
git commit -m "Add the <name> sheet"
git push
cd ..
git add content
git commit -m "Post the <name> sheet"
git push
```

The build fetches the content with a read-only deploy key on portfolio-content, whose private half is the `CONTENT_DEPLOY_KEY` secret of this repository. It can read that one repository and nothing else, and it doesn't expire. To replace it:

```bash
dir=$(mktemp -d)   # a temporary folder, so the private key never lands in the repository
ssh-keygen -t ed25519 -N "" -C "pages build" -f "$dir/deploy-key"
gh repo deploy-key add "$dir/deploy-key.pub" --repo gil336699/portfolio-content --title "Pages build (read only)"
gh secret set CONTENT_DEPLOY_KEY --repo gil336699/gil336699.github.io < "$dir/deploy-key"
rm -r "$dir"
```

To check the finished site on your computer first:

```bash
npm run build
npm run preview
```

`npm run preview` answers a missing address with the home page, not the 404 page as GitHub Pages does.

## Layout

| Sheet | Page | Address |
|---|---|---|
| A-000 | Home: the growth behind the page, the lead plate, selected work, four tools, the last three journal entries | `/` |
| A-100 | Work index: the packed plates, then the cards, with filters for each series | `/work/`, `/work/medical/`, `/work/design/`, `/work/fun/`, `/work/studio/` |
| M-, D-, F-, S- | One work: big plate, title block, notes, previous and next sheet | `/work/<folder>/` |
| T-300 | Tools: every app with its version and a link to its code | `/tools/` |
| R | Journal: every entry, newest first | `/journal/`, `/journal/<folder>/` |
| A-800 | About | `/about/` |
| A-900 | Contact | `/contact/` |
| X-404 | Page not found | any other address |

Sheet series: **M-100** medical, **D-200** design, **T-300** tools, **F-400** fun projects, **S-500** studio art (drawings and paintings). Journal entries are numbered R-01, R-02 and so on, oldest first.

Cards (on Home, the work index and Tools) wrap in rows that fill: as many across as fit (two from a tablet up), never more than there are cards, and a last card that would stand alone takes the one before it along, so the last rows read 2 + 2 or 3 + 2. Every card's plate keeps the height of a 4:3 plate at that width, so a wider card shows more mat (0.18.0).

## Help on the site

Every link in the header, every filter and every contact link shows a short tooltip on hover and on keyboard focus, and never after a tap on a touch screen (0.29.3). Press Esc to hide tooltips. The About page has a "How to read this site" legend for the sheet numbers and the zone marks.

Ways to see the work up close (0.13.0, board V-13):

- **Detail callout** (`src/client/detail.ts`, rules in `src/lib/detail.ts`). It is off until a reader turns it on with the Magnify button the script adds to the picture's title block (0.24.0). The choice is kept for other sheets (`localStorage` `gil-details`), an address with pins turns it on for that visit, and the button is left out wherever the picture can't be enlarged on that screen: a file with too few pixels, or a plate under 260 px, as on a phone. Once on, pointing at a sheet's picture shows a round detail, labelled with its enlargement, such as "Detail A ×4", beside a red ring and a leader. The enlargement is the file's pixels over the picture's size on screen, in half steps up to ×4; under ×1.5 the picture gets no detail. It is written ×4, not 4 : 1, because on a drawing 4 : 1 means four times real size (ISO 5455), and a picture on screen has no real size (board V-14). The lens is 0.24 of the picture's shorter side, between 64 and 160 px across, and goes in the first of eight places round the ring that stays on the sheet and clear of the other details. Each detail and its label keep 8 px inside the picture and below the pinned title strip; when the eight places are taken it looks over the whole picture, and when three can't all be clear they all get smaller, down to a 40 px radius (0.18.0). A picture under 260 px has no details. A click pins it, up to three (A, B, C); a fourth takes the oldest's place and letter and the others keep theirs, and the address keeps them, letters included, as `#details=0:0.300,0.360,A;…` (0.18.0). Esc puts the live detail away; a second Esc clears the pins. A touch screen pins one with a tap. The live detail can't be pointed at itself (it follows the pointer), so WCAG 1.4.13's "hoverable" is met by pinning.
- **Full size** (`src/client/fullview.ts`). The title block under a picture gives the file's size and a Full size link to the file; pictures in a work sheet's notes have one too, and are never taller than 78 % of the window (0.18.0). With the script it opens the picture over the window, fitted and never enlarged past its pixels; "1 : 1", a double-click or + shows a file pixel to a CSS pixel, as a browser shows a picture on its own, keeping the point under the cursor in place. A mouse drags it round, a finger scrolls and pinches, and the arrow keys scroll it; - goes back to Fit, and Esc, Close or the browser's Back returns to the link: opening the view adds one step to the history, and closing it takes that step away, so the next Back leaves the page (0.29.3). A Cmd-click or a middle click opens the file in a new tab. There is no scale bar in this view.
- **Zone readout** (`src/client/zonecursor.ts`, `fieldAt` and `zoneName` in `src/lib/zones.ts`). With a mouse, the zone strips light the row and column under the pointer, and a small red tick in each of the four strips marks its exact place, as a drawing program's rulers do (0.20.0; until then dashed hairlines crossed the sheet and a tag named the zone). Touch screens, forced colours and print don't show it.

Packing and growth (0.14.0, board V-15), Gil's own algorithms as part of the page:

- **Packed work index** (`src/client/pack.ts`, rules in `src/lib/pack.ts`). Every sheet is a round plate, packed by series in the legend's order, left to right, or stacked when the frame is under 700 px wide: two series to a row from 520 px (a tablet), with plates a 26th of the frame wide that grow 1.8 times, and one series a row on a phone (0.17.0). The packing is plain arithmetic with no randomness: plates start on a sunflower spiral round their series' centre, then 700 steps push overlapping plates apart (6 px within a series, 36 px between series) and pull each towards its centre, and the frame is fitted to them. So the same plates at the same width always land in the same places, and a filter link can slide the plates to where the next page will draw them before it follows the link. Plates are 80 px across on a wide screen, down to 56 px (36 to 60 px when the series are stacked), and a quarter larger for one series. Pointing at a plate draws it 2.4 times larger where it is, so it stays under the pointer, and packs again from where the plates are: its series makes the room, and the other series' plates give way where they are pushed, each held near its place as if on a spring (under 100 px). If plates would still touch, the plate may give way too, and then its growth is cut by a quarter (×2.4 becomes ×2.05), as on a series page, whose frame is about as tall as a grown plate. It is never taller than the room under its series' name. The plates are `.plate.webp` copies, 256 px square at quality 72, which `npm run build` cuts from each sheet's picture with sharp, so the plates fetch 317 KB, not the 15.7 MB of the full pictures. The cards below use `.card.webp` copies in the same way, the whole picture at most 800 px wide at quality 80, so the whole index fetches 5.8 MB of pictures, not 34.7 MB (0.16.2). The plates are `aria-hidden` and out of the tab order: the cards below are the way in for the keyboard and screen readers. To keep the cards from jumping, the build writes the frame's height at every 10 px of width (280 to 1,600 px, then every 40 px to 2,400) into the page, and a small inline script holds that room, using the higher of the heights at the two widths either side, before the cards are drawn. Without JavaScript the plates stay hidden and aren't fetched: their addresses wait in `data-src` for the page script, because browsers load even lazy pictures at once when scripts are off.
- **Voronoi round the plates** (0.16.0, board V-18; `src/lib/cells.ts`, worker `src/client/cells.worker.ts`). On `/work/` hairlines link each plate to its neighbours in its series: the edges of the Delaunay triangulation of the plates' centres (d3-delaunay) between two plates of one series closer than 1.35 times their radii added together, from picture edge to picture edge. The pictures are drawn at 86 % of their plates so the links show; the links are redrawn on every frame of a move, 0.14 ms for all 74 plates. On a series page fine Voronoi cells surround the pictures: points spread with a density that peaks at each picture's edge (1/14 per px², falling away over 6 px, over a floor of 1/300), only near the plates, then 14 Lloyd steps with each cell's centre weighted by the density squared, as Voronoi Studio relaxes a gradient. A cell is kept when its point lies within 16 px of a picture (12 px stacked), and left out where it would meet the frame's edge or a series' name. At the edge the cells round into bubbles: each run of a cell's walls facing open paper becomes one arc bulging outwards, 0.3 of its length deep (at most a half circle, split in two where the run turns too far), reaching under half way to the open cell's point so bubbles from either side never cross; walls between drawn cells, and those facing the cells hidden under a picture, stay straight. A seeded random gives the same cells for the same plates. They're made in a worker, one layout at a time with only the newest waiting, and kept for the width: 45 to 122 ms for a series on Gil's M1 Max (Medical, 31 plates, is the largest), 0.4 s on a phone with the processor slowed four times. While the plates move the cells fade out, then fade back in round the new places. The links and cells are 1 px and 0.5 px, so they stay lighter than the plates' outlines. The code is its own file (9.1 KB compressed, plus the worker's 8.7 KB), fetched only on the work pages.
- **Growth** (`src/client/growth.ts`, rules in `src/lib/growth.ts`, the hover ease in `src/lib/relax.ts`). [Line Growth](https://github.com/gil336699/line-growth) 1.5.0 is a submodule in `vendor/line-growth`, and the home page runs its engine in its own worker, through its own runner and client, unchanged. Since 0.20.0 every line grows on one canvas: the whole main area, set in so the white margin at the frame is one line gap (8.8 px, measured as the gap between grown lines; the edge itself keeps 10.1 px). The SVG is the first child of `main`, under everything; card labels get paper behind them and text a thin paper outline. The page joins the canvas a section at a time: the hero at once, and each later section the first time it comes 60 px into the window, as its rule (a straight open line, hemmed by rows of small seeds 22 px either side so it crinkles into a seam, not a comb; since 0.20.1 its ends move as freely as its middle, `endDamping` 1, so they slide along the margin) and seeds about 300 px apart on an offset grid, nudged by a fixed hash so it looks the same on every visit. Nodes are 5 px apart, a section brings one node per 36 square px of its band, and the canvas stops at 120,000 nodes. Each line's red is the house red turned up to 16 degrees and a few points lighter or darker (`oklch(from var(--red) …)`; browsers without relative colour draw every line in the house red). Lines are 0.4 px wide (1 px before 0.23.0), written in tenths of a px as whole numbers inside section groups scaled by 0.1 (`PATH_SCALE`, with `vector-effect: non-scaling-stroke` so the width stays in screen px), and a line is redrawn only once a node has moved 0.25 px (`redrawShift`); with the CPU slowed 4x in Chrome, hovering keeps 95 % of frames at 16.8 ms and show at 18 % while they grow (26 % before 0.22.0) and settle to 12 % once a section adds no nodes for 90 frames; rules stay at 50 %. The worker stops once the whole canvas gains fewer than 24 nodes in 300 steps, so a finished page goes quiet within about a minute instead of running on (0.22.0). The growth's paper ends at the foot of the last joined section, so no line reaches a rule before it is laid down. A click or tap on a line (within 5 px) clears the whole loop, and the lines round it grow into its place; the rules stay; a click on text, links, cards or pictures does nothing; on open paper it plants a ring (0.21.0; 0.22.0 cut only a 40 px piece, and 0.22.1 went back to the whole loop at Gil's request). The page keeps the one list of lines, and clicks, joins and the hover ease wait for a safe point (in a frame's draw before its ack, or while nothing runs) to hand it to the worker whole with `client.load`; a frame whose line count differs from the page's is never used. With a mouse (and without reduced motion) the folds within 80 px of the pointer ease toward their neighbours' middle, at most 1.5 px a tick and 30 ticks a second, crowded points (under 0.6 of a segment) drop, and no move or shortcut may cross another line; a pointer that rests within 6 px for 10 seconds stops easing, so the canvas can settle under it (0.22.0); the page eases its own copy and loads it into the worker only between frames. The cursor's field (0.23.0; `src/client/lens.ts`, rules in `src/lib/lens.ts`): with a mouse, the pointer leaves heat on a grid of 12 px cells within 90 px of it, which cools over 0.9 s; a canvas fixed to the window, over the thin lines and under the words, redraws only the line pieces in warm cells, up to 1.8 px wide and 40 % strong, in 32 width steps on a smoothstep curve raised to a power, so the swell stays near the middle and fades out with no rim (`swell`, softness 0.8). Pieces are filed by cell (`segmentGrid`, rebuilt at most every 150 ms while lines move), so a frame costs what the warm patch holds: 60 frames a second in Chrome at 1440 px while sweeping, light and dark. Settings are Gil's pick from a live board (local/qa-2026-12-15/fx: it writes JSON to main's `data-fx`, which the field reads; nothing on the live site sets it). It pauses in a hidden tab; with reduced motion it is drawn once each time it stops. The page script loads it as its own file after the page has drawn, on the home page only. Construction lines (0.24.0), a small easter egg: a loop drawn by hand on open paper (at least 150 px long, going at least 306° round, and round within 40 %; `loopCircle`), or a finger resting 550 ms, picks a circle of 40 to 260 px (110 px for a finger); the Voronoi cells of the lines' own nodes inside it show as thin pencil lines while 14 rounds of Lloyd relaxation, 110 ms apart, move each node 0.6 of the way to its cell's centre (at most 1.2 px a round); the lines show over 350 ms, stay 1.4 s and fade over 1.6 s, and the click the gesture ends in neither plants nor clears (`EGG` in `src/lib/growth.ts`).
- **Field background** (`src/client/field.ts`, rules in `src/lib/field.ts`, pages in `src/lib/fieldpages.ts`, 0.24.0). Journal draws streamlets and Tools wing hairs (About and Contact had them until 0.27.0), on a canvas fixed to the window under the words. The field lives on seeds, not on a grid: each holds a direction and a strength, like the cells of a tissue (planar cell polarity); at rest it follows the curl of Perlin noise, a current that swirls and drifts; the cursor writes its direction into the seeds it passes, each seed turns toward its Delaunay neighbours, and it goes back to the current over its memory time. Lines swell under the cursor with the home page's curve (`swell`), each seed in one of eight reds turned from the house red. It draws 60 frames a second while the cursor stirs it, 20 while only the current moves, 10 on a touch screen, and none in a hidden tab; with reduced motion it is drawn once, still. It goes still when nobody uses the page (`STILL` in `src/lib/current.ts`, Gil's call after the 16 Dec 2026 QA, lengthened twice on 17 Dec 2026): from the last mouse move, scroll or resize the current's clock eases to a stop over the last 1.5 s and is still at 60 s once someone has used the page (a real move, tap, wheel or key, `src/client/used.ts`), or 5 s after arriving if nobody has, because moving content that starts by itself must stop within 5 s (WCAG 2.2.2); the lines settle, and no frame is drawn until the next move or scroll, which starts the clock where it stopped. At rest that measured 0 frames and 0.0 % of the main thread on all four pages, against 4 to 14 % while it drifted, and moving content that starts by itself stops within 5 s (WCAG 2.2.2). With forced colours or more contrast it doesn't start. It loads after the page has drawn, only on those pages. Since 0.27.0 a mono note line under the intro says what it is, and a loop drawn on open paper (or a finger held still) shows the seeds it lives on, each in its own cell.
- **Boids background** (`src/client/boids.ts`, rules in `src/lib/boids.ts`, 0.27.0). About (900 fish) and Contact (800) get a school of fine red dots on the same fixed canvas: each fish follows three rules (keep apart, match direction, stay together) with its 7 nearest neighbours, and one shark, an ink outline with a dash-dot centre line, hunts them. Now and then it lunges (`BOIDS.lunge`, 0.29.0, Gil 17 Dec 2026): 3.6 times its cruise for 0.6 s, about every 7 s, then it glides back down. What its mouth touches is gone; a new fish swims in from just outside the sheet, unseen, so the school keeps its size. A fish right at its mouth darts away at full speed (`BOIDS.startle`, the C-start), faster than the shark cruises but slower than a lunge, so the catches come in the lunges: in a simulated minute of 900 fish, 8 lunges and 47 bites, 37 of them in lunges. The school swims round the words, found line by line, not by their boxes. The cursor pulls round a quiet middle, and a click on open paper (not on words, links or pictures) switches it to push and back; the note line's verb turns red. It goes still like the field (`STILL`: 60 s after the last input, 5 s after arriving untouched) and then draws nothing. On a touch screen a tap scatters them, about 250 fish at most 30 steps a second. The loop egg shows each fish inside the circle and its 7 neighbours. The calm current and the still timer (`src/lib/current.ts`) and the loop egg (`src/lib/egg.ts`) are shared, so these pages skip d3-delaunay: 29 kB of script, not 57. Reduced motion draws one still frame; forced colours, more contrast and print show plain paper.
- **Cursor flock** (`src/client/flockcontrol.ts` and `src/client/cursorflock.ts`, rules in `src/lib/cursorflock.ts`, 0.28.0; storyboard E of the reel boards, Gil's picks 17 Dec 2026). An easter egg on every page: the Flock control at the title block's top right (the script adds it; the word hides under 360 px), or the F key alone, lets a flock of simulated cursors out and calls it back. One cursor per 3,600 px² of window, 60 to 380 (360 at 1440 × 900, 91 on a 390 px phone). Each follows Reynolds's three rules with its 7 nearest neighbours, as the fish do, and your pointer is a neighbour too, five times as heavy, aligned with only while it moves; a cursor more than 260 px from you drifts back. They fly round pictures and cards (not the work index's plates, which they pour over), keep to the window, scatter from the shark on About and Contact, and the ones its mouth touches are gone for good; if it eats them all, the Flock control turns off (`src/client/sharks.ts`). Seven come out first, red, with fine lines to your pointer, then the rest pour out of it. Rest 30 s (`CURSORS.restFor`, Gil, 17 Dec 2026) and they land: one on each work in view (a plate, card or the hero's picture; it turns red), the rest on a jittered grid of open paper where an arrow covers no word or picture; all down, they click once together, a dashed ring opening round each, and nothing more is drawn until you move. The choice lasts the visit: on the next page the flock pours out from where you clicked. Every cursor looks before any moves, so none sees a neighbour that has already moved. The flock is its own file (16.8 KB), fetched on the first press; 60 frames a second in Chrome with 380 cursors on a 2000 × 1300 window, no long tasks. With reduced motion they are drawn already landed; with forced colours or more contrast there is no control; neither prints. Nobody else's cursor and no data: they are simulated.
- **Sound** (`src/client/soundcontrol.ts`, voices in `src/client/sound.ts`, rules in `src/lib/sound.ts`, 0.29.0; Gil's pick 17 Dec 2026, an opt-in Sound switch so the reel's "play me" is true). The Sound control beside Flock, or the S key alone, turns the page's sound on and off; nothing sounds and no audio is set up until it is pressed, and the voices (5.6 KB) and rules (3.7 KB) are fetched on the first press. Every note is from one five-note scale on D (五聲, the gong mode: D E F♯ A B), and the window is a keyboard: further right is higher and heard further right. A sweep across a home-page line bows it (each line its own note, louder the quicker the sweep, gliding from line to line); a click on a line plucks it, as a string, f = c / 2L, so a longer loop sounds lower, moved to the nearest note of the scale; a planted seed drops a bell; the cards and plates ring as marimba bars. The fish shake a shaker for those near the pointer, the shark hums a low bass, louder as it nears you, and chomps when it bites (a pitch drop from 170 to 50 Hz and a snap); a click's pull rings low and its push high. The field pages' lines make wind. The cursor flock is a score (`FlockScore`): the first seven on seven rising notes, mouse clicks as it flies (faster with more cursors flying faster, up to 36 a second, counted without randomness), a held chord for how in step it flies (a D major triad all one way, a beating D E F♯ cluster scattered), a bell for each cursor that lands (an octave up on a work, at most three a frame), and the click together strums every landed note. The voices run on any audio context and take their times, so a recording can render its soundtrack offline through the same code (`window.__soundLog` and `__makeVoices`, set only when a recorder asks). One compressor and a short seeded room keep it gentle: an 11 s session with the flock peaked at 0.58. The choice lasts the visit. On the next page it sounds at once where the browser allows (Chrome, after a link from the site: measured 17 Dec 2026), else the page waits, with dim breathing waves on the button, and the first press anywhere wakes it; a press on Sound or the S key then wakes it and leaves it on instead of turning it off (`src/lib/soundwake.ts`, 0.29.2). A page brought back by Back or Forward follows the last choice, and so does the flock. After 8 silent seconds the audio is suspended, and the next sound wakes it (`src/lib/soundnap.ts`); if the voices or the flock can't load, the tooltip says so and Sound goes off (0.29.3). A hidden tab is silent; the control stays with forced colours or more contrast. On wide screens the two sit in a row at the title block's top right, their words level with the name and Flock's ending on the nav's right edge; up to 64rem wide, phones and tablets alike (tablets since 0.29.3, where the row lay over the menu), they are a ruled column beside the name, Sound over Flock, a cell of the title block (Gil's pick 2 of three, 17 Dec 2026; board in OneDrive_Claude/Portfolio Site mood boards), with icons alone at 360 px and under.

## Zone marks and printing

The zone marks round each sheet follow ISO 5457: 50 mm fields counted out from a centring mark in the middle of each edge, with what is left over added to the corner fields. Numbers run left to right along the top and bottom, and capital letters (without I and O) run top to bottom down both sides; after Z they go AA, AB … AZ, BA, as spreadsheet columns do. Phones show all four edges too, in 20 px strips, 16 px at 360 px and under so the five links keep one line (Gil's call, 17 Dec 2026; ISO 5457 marks only the top and right of an A4 sheet, which the site did before 0.29.0).

- **On screen** the zones use the browser's millimetre (96 px to the inch), which is only roughly right: about 1.00 real mm on a 23 inch 1080p monitor, 1.18 on a 27 inch 4K one at 2× and 0.63 on an iPhone. The footer says so ("50 mm, nominal"). For true size, print the sheet.
- **On paper** every page prints as a true-size A3 landscape sheet: a 20 mm filing margin on the left and 10 mm elsewhere, the 5 mm zone band, centring marks, and a title block (180 mm wide, as in ISO 7200) with the title, sheet, date and address. A work prints as one drawing, plate on the left and notes on the right; the plate gives up height when a long title takes two lines, so the drawing still fits one sheet, and the picture is fitted inside the plate so it never adds height. The notes are lettered at 2.5 mm and their pictures kept to 50 mm tall, and text in a `<span class="screen-only">` (how to turn a 3D model, say) is left off. The lettering uses the ISO 3098 sizes, measured as the height of the capitals: 1.8 mm for labels, 2.5 mm for the zones and the title block, 3.5 mm for the title (2.5 mm for titles over 40 characters) and 5 mm for the sheet number. Printing from a browser in dark mode still gives black ink on white paper. In the print dialog choose A3 and "Actual size" (100%), not "Fit to page".
- **Scale bar.** Under Zones in the footer, a block bar shows one zone, 50 mm in 10 mm blocks, or 20 mm in 5 mm blocks where the cell is narrower. It uses the same millimetre as the zones, so on screen it is nominal too. Each printed sheet has a 100 mm reference bar in 10 mm blocks at the bottom left, to check that the print came out at actual size.
- **Key plan.** Under Sheet in the footer is a small plan of the whole site drawn as a park: a gate and a fountain for Home, and a garden for each part of the site, lettered M, D, S, F, T, R and A, with a lake in the middle and paths between, all in flat tones. The garden you are in is hatched in red, with a red walk to it from the gate. Every garden is a link with a tooltip. The work index hatches all three work gardens, and the missing-page sheet none. The gardens keep their places and letters, but the park itself changes: a new one on each reload or visit, the same one while you browse. Each printed sheet carries the park you saw, boxed, beside the title block.
- **Pinned title strip.** Once the header scrolls away, a slim strip pins to the top of the window, so every point of a long sheet says where you are: the sheet number, the sheet's own title (when the strip is 60rem wide or more), the nav (from 40rem) and, on phones, a small copy of the key plan with your garden hatched. The sheet number goes back to the top, and the small plan jumps to the full key plan in the footer. It is opaque paper over a heavy rule and appears without motion, as NN/g advises for sticky headers. It stays off in windows under 30rem tall and on paper, and the page keeps room for it above anything it scrolls to, so it never hides keyboard focus (WCAG 2.4.11).
- **Corner key plan.** On screens wider than 640 px, the strip's small plan gives way to the footer's own key plan, at the footer's size and with its letters, floating in the bottom-right corner of the window inside the frame, like a locator map in the corner of a printed map. It shows with the strip and hides as soon as the foot of the sheet comes into view (Previous and Next on a work sheet, or else the footer), so it never covers those links and there are never two key plans on the screen. It also hides while a title block with buttons (Full size, the 3D and video controls) passes through the bottom 30% of the window, where it sits (0.17.0), and fades while any card or the home page's plate is under its box, so it never sits on a card's corner or title block; on the work index, which is all cards, it rarely shows (0.22.0). It also fades while a paragraph, heading, list or table row is under it, judged by the words and not the box they sit in (0.29.3). Its gardens are links with the footer's tooltips; the Tab key and screen readers skip it and meet the plan in the footer. The page keeps room for it below anything it scrolls to, so it never hides keyboard focus. Phones keep the strip's small plan.
- **Draft stamp.** In `npm run dev` a draft has a red box stamp, "In preparation" (a document status from ISO 7200), beside its title. Drafts never reach the live site, so neither does the stamp.

## Workflow: posting

Each item is a folder holding an `index.md` file and its pictures. The folder name becomes the web address, so use lowercase letters, numbers and hyphens only (for example `sea-slug-tray`).

### A journal entry

1. Make a folder `content/journal/YYYY-MM-DD-short-name/`.
2. Put the pictures in it, straight from the phone if you like.
3. Add `index.md`:

   ```markdown
   ---
   title: Printing the sea slug tray in four colors
   date: 2026-12-12
   topic: Printing
   summary: One line that shows in the journal list and in link previews.
   ---

   Write here in Markdown. A picture with a caption:

   ![What the picture shows, for people who can't see it](./tray.jpg "The caption under the picture.")
   ```

4. Run `npm run shrink` if the pictures came from a phone (see below).
5. Run `npm run dev` to check it, then commit and push.

### A new work

Make `content/work/<folder>/index.md`:

```markdown
---
sheet: M-107
title: Microglia pruning synapses
field: medical
kind: Figure
image: ./figure.jpg
alt: What the picture shows.
summary: One line under the title.
featured: true
---

Notes on the piece.
```

If a sheet number is wrong or taken, the build stops and tells you the next free one.

To merge sheets, move their pictures into the sheet that keeps them, delete the old folders and list them under `formerly` there (0.19.0).

### A new tool

Make `content/tools/<folder>/index.md` with `sheet` (T-3xx), `title`, `summary`, `url`, `repo`, `version`, `image`, `alt` and, optionally, `featured: true`. Update `version` when you release the app.

### Drafts

Add `draft: true` to any work or journal entry. Drafts show in `npm run dev` only, with a red "In preparation" stamp, never on the live site, and their pictures are not copied into the build: only the pictures, videos and models the published pages use are copied, and a page that points at a draft's file stops the build. A draft work keeps its sheet number reserved. The build also stops when any link or picture address on any page leads nowhere, such as a link to a draft or a misspelt file name.

Drafts are in `content/`, which is private, so they are never public. For anything that must not be on GitHub at all, such as unpublished results, also add its folder to `content/.gitignore` (under "Private drafts") before you commit, so it stays on your computer only. Once you can publish it, take the line out of `content/.gitignore` and remove `draft: true`.

### Pictures and `npm run shrink`

The build refuses a picture that is:

- an iPhone HEIC photo, which most browsers can't show
- not JPEG, PNG, WebP, GIF, AVIF or SVG
- bigger than 0.9 MB
- missing its description (alt text)
- carrying GPS location data, which would show where it was taken: in a JPEG's EXIF or XMP block (Lightroom and Photoshop exports write XMP), in the EXIF or XMP of a PNG or WebP, or as XMP text in any other format

`npm run shrink` fixes all but the description, for JPEG and PNG pictures. It turns HEIC photos into JPEGs and updates the Markdown, removes location and camera data from JPEGs (EXIF and XMP, turning the photo upright first), and makes big JPEG and PNG pictures smaller. Save other formats as JPEG first. Names with spaces are fine. The original HEIC files move to `local/originals/`, which is never committed. It uses the Mac's built-in `sips`, so it runs on macOS only.

### A 3D model and `npm run model`

A work can show a 3D model under its picture. Make the model from the STL you print:

```bash
npm run model -- "path/to/Part.stl" content/work/<folder>/<name>.glb
```

Then add `model: ./<name>.glb` to the work's `index.md`. The command reads the STL in millimetres with Z up, as slicers and CAD apps write it, welds it into one surface, shades it smooth for the Clay look (edges that fold more than 60° stay sharp), simplifies it to about 200,000 triangles (`--triangles 100000` for fewer) and compresses it. The smooth shading is worked out on the full-detail surface first, so it follows the print's real curves. A printable model of 14 to 48 MB comes out at 0.75 to 1.05 MB, and the model's real size goes into the file. The build refuses a model that is not a GLB, bigger than 1.5 MB, or without its size, and says how to fix it.

An OBJ works too, such as a 3D Slicer export of a scan. Its parts keep the colours of the `.mtl` file beside it, each part as its own piece of the model, and the viewer then offers the Colour look. 3D Slicer stores its colours at a third of their strength, so the command brightens them together until the brightest is full. `--skip a,b` leaves out parts by material name (such as ones hidden inside), `--error` lets the simplifier bend the surface further than 0.1 % of its size, and `--crease 180` shades a scan smooth everywhere, so its small voxel steps don't split the shading into seams. `--colours colours.json`, a list of `"material": "#rrggbb"`, gives parts colours of your own instead, and the command names any part it leaves out. `--labels labels.json`, a list of `"Label": ["material", ...]`, names groups of parts, which the viewer labels with leader lines and names under the cursor. `--names names.json`, in the same form, names parts for the cursor alone, such as small areas whose long names would crowd the leader lines. `--layers layers.json`, the same form again, outside first, puts every part in one layer, so visitors can peel the model a layer at a time; the command names any part in no layer or in two. M-117's brain came from a 227 MB OBJ of 2.1 million triangles in 95 parts: with 16 hidden parts skipped, `--triangles 200000 --error 0.005 --crease 180` with its lobe colours and labels made 241,114 triangles in 1.18 MB.

On the page the model is drawn by the viewer (3D viewer boards V-1, V-2 and V-4). Visitors can pick:

- **Lines, Clay or Colour.** Lines inks every fold and outline on the paper, black on white or white on the blueprint. Clay shades it in soft grey under one light, with soft shadows in the folds, on the white picture mat in both modes. Colour, offered only by a model made of coloured parts, shows each part in its own colour, as the model gives it, with the same fold shadows, in David Goodsell's way. On a model with labels, Colour names its groups with leader lines while the model stands still. A model with coloured parts opens in Colour, and one without opens in Lines. The browser remembers the pick from sheet to sheet; on a sheet without Colour, a visitor who picked it sees Lines.
- **Plan, Front, Side or Axonometric.** The flat views have red dimensions in whole millimetres and a block scale bar.
- **A layer**, on a layered model (board V-11, A). M-101's Allen brain has three: Outside, Under the neocortex (the fibre tracts and the cortical subplate) and Deep. Each shows its own parts and every deeper layer's, in the same place in the frame. A layer below the outside belongs to the axonometric, and a flat view shows the whole model again.

On a model with names, the part under the cursor is named beside it, with a leader, while the other names step aside; on a touch screen a tap names a part, and a tap on the paper puts the name away. Round a mouse or pen cursor a thin dashed ring moves the parts of the layer on show aside, the front ones most, so visitors can look one layer down; the parts glide back when the cursor leaves. With reduced motion the ring stays off and the names still show. The lines between parts are as thin as a fold, so the outline is 2.5 times every line inside it (measured 5 px against 2 px on M-101).

The axonometric turns slowly like a turntable, once every 40 seconds, until the visitor drags the model, picks a flat view or presses Pause. Turn starts it again from the angle the visitor dragged to, round the vertical axis; after a flat view it starts from the axonometric. Sizes under 20 mm read in tenths of a millimetre.

The model file is public once the work is live, and anyone can download it.

### A video and `npm run video`

A work can show short silent loops under its picture, two side by side (one under the other on a phone). Make each one from its source video:

```bash
npm run video -- "path/to/Clip.mp4" content/work/<folder>/<name>.mp4 --crop 1080:1080:0:416 --size 960
```

The command crops (`--crop W:H:X:Y`, in the source's pixels, optional), scales the picture to `--size` pixels wide (960 by default), takes the sound and the file's metadata out, and writes H.264 with its index at the front, so the browser can start playing before the file has arrived. It also writes the poster, the frame at `--poster` seconds (0 by default), as `<name>.jpg` beside the video. `--quality` is x264's CRF (24 by default; higher is smaller). It needs ffmpeg (`brew install ffmpeg`). Then list the videos in the work's `index.md`:

```yaml
videos:
  - file: ./<name>.mp4
    poster: ./<name>.jpg
    title: Turntable
    alt: "What the video shows, from start to end, for people who can't see it."
```

The build reads each MP4's length and picture size from the file itself, and refuses a video that is not an MP4, bigger than 2.5 MB, longer than 60 s or with a sound track, or a poster that isn't the video's shape, and says how to fix it.

A sheet with both a 3D model and videos, such as M-117, shows them side by side in one row, smaller, and so does a sheet marked `row: true`, such as M-101, with its picture first; beside the model the picture runs the model's full height, picture and title block. In a row with videos: the `top: true` video first, then the model, then the other videos, all the same height on a desktop, with the model 1.6 times as wide so its labels fit. Their title blocks stretch to one height, the spare room going to the last row, so the rule under the titles and the bottom edges are level across the three. On a tablet the videos share a row with the model under them (a row of two stays side by side), and on a phone they stack; the printed sheet shows the picture in their place.

On the page (video board V-3, option B) a video plays by itself on a loop while it is on screen and stops when it scrolls away. Its title block has Play and Pause, and a time bar drawn like the block scale bar, one block a second, with a red playhead: click or drag the bar, or use the arrow keys on it, to hold the video at any moment. With reduced motion a video waits for Play, and with Save-Data it waits for a "Play video" button that gives the download size. Without JavaScript the browser's own video controls show. The printed sheet leaves videos out.

Add `top: true` to one video to play it at the top of the sheet in the picture's place, as tall as a big picture may be (78% of the window). The sheet's `image` is still its card and link preview unless it has a `card` or `cardLoop` (0.24.0: then the card is the preview too), and the printed sheet shows it there; pick the video's poster as the image to keep the two the same. M-117 plays its coronal cut this way.

## Content fields

| File | Required | Optional |
|---|---|---|
| `content/site.yaml` | `name`, `tagline`, `heroTitle`, `heroText`, `url`, `links` (each with `label` and `url`) | `email` (the Contact page hides it when empty) |
| Work | `sheet`, `title`, `field` (medical, design, fun or studio), `kind`, `image`, `alt`, `summary` | `featured` (true, or 1, 2, 3 … to set the order in Selected work; numbered ones come first), `lead` (the home page plate, one only), `status` (a line such as "Published, Advanced Science 2024" or "Concept, not used", shown as its own row on the card), `formerly` (a list of `slug` and `sheet` for sheets merged into this one; each old address gets a page that sends readers here, kept out of the sitemap, and its sheet number stays taken. A `sheet` with no `slug` keeps the old number of a sheet that moved series but kept its address, 0.26.0), `mat` (white or black, default white), `year`, `credit`, `model` (a GLB made with `npm run model`), `row` (true puts the picture beside the model, in one row), `videos` (a list, each with `file`, `poster`, `title` and `alt`, `top: true` on at most one, and `card: true` on at most one to play it on the card, made with `npm run video`), `card` with `cardAlt` (the card's own picture, often a close 4:3 cut), `cardLoop` with `cardPoster` and `cardAlt` (a loop made for the card only), `draft`. A card shows only one of these; else the card video's poster, else `image` (0.24.0) |
| Tool | `sheet`, `title`, `summary`, `url`, `repo`, `version`, `image`, `alt` | `featured` (first four show on the home page) |
| Journal entry | `title`, `date` (YYYY-MM-DD), `topic`, `summary` | `cover` with `coverAlt`, `draft` |
| `content/pages/about.md`, `contact.md` | `sheet`, `title` | `portrait` with `portraitAlt` (About only: a photo beside the title, framed with a title block; 0.25.0) |

Pictures, models and videos must sit in the same folder as their `index.md`.

## Keyboard

| Key | What it does |
|---|---|
| Tab | Moves through the skip link, the header, the filters and the page links, and part way down a sheet the pinned strip; links with a tooltip show it on focus |
| Enter | Opens the focused link |
| Esc | Hides tooltips until you move the pointer or focus again; puts a picture's live detail away, and a second Esc clears its pinned details; closes the full-size view, as Back does |
| + and - | In the full-size view, 1 : 1 and Fit |
| Left and Right arrows | Turn a 3D model by 15° when it has focus (this stops the turntable); on a video's time bar, step half a second (2 s with Shift) and hold the video there |
| Up and Down arrows | Tilt a 3D model by 10° when it has focus, between 10° and 60° above the horizon |
| Home and End | On a video's time bar, go to the start or the end |

## How it works

The site is written in React and TypeScript, but React runs only at build time. `npm run build` checks the types, renders every page to plain HTML (`src/entry-server.tsx`, `scripts/prerender.mjs`) and writes `dist/`, with a sitemap, `robots.txt` and a 404 page. Visitors download HTML, one small CSS file and the pictures. Every page reads fully without JavaScript. There are two small scripts: three inline lines that let Esc hide tooltips, and `src/client/main.ts` (13.0 KB compressed in 0.16.0, 12.3 KB in 0.14.0 and 9.1 KB in 0.13.0), which draws the screen zone marks to fit the sheet, picks the scale bar's length, swaps in a new park, pins the title strip once the header scrolls away, floats the key plan in the corner, plays a sheet's videos (`src/client/videos.ts`), runs the detail callout, the full-size view and the zone readout, packs the work index and, on a sheet with a 3D model, fetches the viewer. On the home page it fetches the growth line (4.3 KB compressed) and Line Growth's worker (6.3 KB). Without it the zone strips stay blank, the scale bar is hidden, the title strip and the corner plan never show and every page shows the same park, which still works as a map. The zone and scale bar rules live in `src/lib/zones.ts` and the key plan's gardens in `src/lib/keyplan.ts`, shared by the screen and the printed sheet.

### The 3D viewer

The viewer (`src/viewer/viewer.ts`) is three.js, 635 KB (164 KB compressed). It is a file of its own, fetched only on a sheet with a model, when the model is 200 px from coming into view, so the other pages never load it. In Chrome and Edge, visitors with Save-Data on get a "View in 3D" button with the download size instead, and the viewer and model don't download until they press it (Safari and Firefox don't report Save-Data, so there the model loads as it comes into view). With reduced motion the model loads standing still, and the Turn button starts it. Without JavaScript the frame says the model needs JavaScript, under the title block with the size.

Lines are found the way a draughtsman would draw them: a first pass draws each surface's facing and depth, then a shader inks the pixels where the facing folds sharply or the depth jumps, over the model filled with the paper colour, so hidden lines stay hidden. Clay uses the same pass with higher thresholds, so the shading shows the form and only sharp folds and outlines are inked.

The lines have three weights, as in a technical illustration (board V-4, after A. Kulkarni's "Line Rendering: Use of Variable Line Weights", 2017: a 0.35 mm outline against 0.18 mm inside lines). Folds are the thinnest. Steps in depth inside the outline are twice as wide. The outline is 2.5 times the inside lines and is drawn outward onto the paper with round corners; two cheap passes find it, the nearest model pixel along each row and then down each column, about 20 lookups a pixel. On a model made of parts, the lines between parts are as thin as a fold and centred on the boundary, and a fold or a step under 3 mm inside one part is left out, so the parts read clearly. In Clay and Colour, surface nearer the eye round a point shades it, as in a crevice: 64 samples within 6 mm, after Goodsell's Illustrate. These lessons came from Molecule Studio, which draws molecules the same way. The viewer draws 2 pixels for every CSS pixel, so lines are smooth on a plain monitor too, fewer only where the buffers would pass the GPU's largest texture or 16 million pixels. If the browser drops the drawing context (a GPU reset), the model is drawn again when it comes back. A screen reader hears the model's name and size, then the layer and the names of the parts on show, read again when a layer button or a tap changes them. In headless Chrome on Gil's Mac, M-117's brain turns at 60 frames a second in all three looks at 1440 by 900. The flat views are fitted to leave room for the dimensions and the scale bar (`src/viewer/drawing.ts`, with the rules that can be tested on their own). The turning view's frame comes from every point of the model, so it never leaves the frame at any turn, and dragging can tilt it only between 10° and 60° above the horizon for the same reason. Turning stops while the model is scrolled out of sight.

Labels (`src/viewer/labels.ts`, board V-6) follow technical drawing rules. ISO 128-2 ends a leader that lands on a surface with a dot five times the line's width, and Elsevier's artwork rules put a wider white rule behind a leader over complex line work, so here a 0.75 px ink line runs over a 3.75 px halo in the paper's colour, with a 3.75 px dot. The viewer finds each dot itself: it draws the parts' numbers at a quarter of the size, reads them back, and puts the dot at the point of each group's visible area farthest from its edge (a chamfer distance), at least 16 px inside; a group that shows only as a sliver gets no label. The names go in a column on the side their dot is on, spread evenly down the model, and two names whose leaders would cross swap places. They show only in Colour and only while the model stands still, so nothing moves under them. The turning view keeps room at each side for the widest name, shrinking the model only when it would reach into it; a frame where that room would leave the model less than half the width, such as a phone's, shows no names. When fewer than half of the names fit (0.13.0, board V-13), each part gets a numbered balloon instead, as ISO 6433 item references are drawn: a 9 px circle in the paper's colour with a hairline, on the label's dot, the largest areas first and none touching another or the frame's edge. A key under the title block lists the parts by number, in the model's own order, so a part keeps its number as the model turns; it lists the parts of the layer on show, a part with no balloon in grey with a dashed ring.

### The park key plan

`src/park/` makes the park from a seed. The eight gardens keep their places, and the seed changes the rest:

- **Gardens.** Voronoi cells from [Voronoi Studio](https://github.com/gil336699/voronoi-studio), grouped by the nearest letter, then pulled in from the paths and rounded into lawns.
- **Paths.** Every path is one width, the walk along the wall too. The wall is drawn wholly outside the park's edge (`WALL` in `src/park/svg.ts`), so its line doesn't narrow that walk.
- **Lake.** A wobbly lake in the middle, kept clear of the letters and the same path's width from every lawn, with a walk round its shore.
- **Nothing else.** No trees, boat or ripples: at 152 px they read as noise.
- **Walks.** The red walks from the gate are routed along the paths with [Route Map Studio](https://github.com/gil336699/route-map-studio)'s path graph. A step along the wall walk counts three times and ending on it costs extra (`WALL_WALK_COST` and `WALL_END_COST` in `src/park/park.ts`), so the walks wind between the gardens and end beside theirs: over the 24 parks, 2.6 % of the walking runs along the wall and 1 of 144 walks ends there, against 56 % and 72 by the shortest way.

Both apps are git submodules in `vendor/`, pinned to a commit, so a fix in either reaches the park with a submodule update, not a copy. They are checked as their own TypeScript project (`tsconfig.park.json`) with their own settings, and they run only at build time; visitors get the drawings, not the code.

Each seed is checked, and a park is left out if:
- a letter isn't on its own lawn;
- a lawn is thinner than 3.2 units;
- the lake splits a garden;
- a walk crosses a lawn or the water;
- a garden's link can't hold a 24 px square.

`npm run build` keeps the first 24 seeds that pass (seeds 1 to 40, about 5 seconds) and writes each as `/park/<n>.svg`, 9.8 to 11 KB, or 3.3 to 3.6 KB compressed. Every page inlines the first one. The page script keeps the park it picked for the tab in session storage: going from page to page keeps it, while a reload or a new tab fetches another, never the one just shown. The saved park carries a fingerprint of the build's parks (`poolId` in `src/park/pool.ts`), so a tab left open across a release drops the old drawing, and the files are fetched with that fingerprint so no cache hands back an old one. One SVG serves every page and both modes, because `site.css` sets every colour and line weight and the page marks its own garden.

The parks come out the same, bit for bit, on every computer, so a build on a Mac matches the live site file for file. That takes care: `Math.sin`, `Math.cos` and `Math.atan2` are compiled C, and they differ in the last bit between an Apple silicon Mac and the Linux x64 machine that builds the site, for about 1 in 200 inputs. That was enough to move a red walk in 2 of the 24 parks by 0.1 px, and it changed the fingerprint on every page. So `makePark` swaps in plain JavaScript versions of the three (`src/park/steady-math.ts`, ported from musl and fdlibm) while it runs. Every `+` and `×` in JavaScript rounds the same way on every chip, and they stay within one unit in the last place of the browser's own, which covers the engines and the geometry libraries too. A test pins the pool's fingerprint, so a build that drifts on either machine fails.

Each garden's link is bigger than its lawn. It covers the garden's whole share of the park, with half of every path round it, plus a square of about 25 px round its letter, so every link holds the 24 px square that WCAG 2.2 asks for (SC 2.5.8) and a tap anywhere on the plan lands on a garden.

The build reads `content/` (`src/lib/content.ts`), checks every header field and sheet number, reads each picture's size so pages don't jump while loading, and stops with a message naming the file and the fix when something is wrong.

The look follows the drawing-set boards: white paper on light grey, black ink, one red for marks, a 12-column grid, ISO zone marks, square corners and 1 px lines. Reduced motion, more contrast and forced colors are respected.

- **Logo.** Gil's two marks, both drawn in a square frame. Logo 3, GiL with arched openings and the C cut as a slot (`src/components/logo.tsx`), sits in the header at 44 px, where its 2.2 px walls match the drawing lines. It is one path, coloured by the `--logo` token: the site's red on white paper, and white on the blueprint, like the lines on a real blueprint. Its viewBox is cropped from Gil's 30 mm artboard to the 20 mm mark so it fills its box. Logo 2, a bold G in a square ring, is the tab icon: `public/favicon.svg`, redrawn on a 16 px grid so every edge lands on a whole pixel at 16 and 32 px, with a white tile in light mode and a blueprint tile in dark. `favicon.ico` (32 px) is for browsers without SVG icons, and `apple-touch-icon.png` (180 px) for phones' home screens.
- **Dark mode is a blueprint**, chosen on Dark mode board 1: white lines on blue (#1B4A86), as on a cyanotype print, with light-blue secondary text and the red lightened to #FFA597 so it still passes 4.5:1. It follows the system setting. Picture mats stay white (and black where a picture was made on black), so the artwork's colors don't change.
- **Type.** System fonts only, nothing downloaded: San Francisco on Apple devices (Arial on Windows, Roboto on Android) and SF Mono or Menlo for labels. Every size is a token at the top of `site.css`, in rem, so it follows the reader's own text size: one fluid scale for body text and headings (16 px on a 1.2 ratio on a phone up to 18 px on 1.333 on a wide screen), a 14 to 15 px size for controls and title blocks, and 11 px for the marks drawn on the sheet, which stays in px because the zone bands and key plan around it are drawn in px. The 3D model's part names and the home page's growth credit are read, not marks, so they use the 13 px step (0.18.0). Two weights, 400 and 600.
- `src/styles/tokens.test.ts` checks every colour pair in both modes against WCAG contrast, that no font size is set outside the tokens, and that the printed lettering uses ISO 3098 sizes.

**Limits:** posting needs a computer with Node and Git; there is no web editor. The journal has no tags, search or RSS feed yet. Pictures are served at one size, so a phone downloads the same file as a desktop.

## Known limits, measured

- Anything the site shows, a visitor can save: the pictures at web size, the 3D models at 200,000 triangles and the videos at web size. Keeping `content/` private keeps the folder, its drafts and its history off GitHub, not the published files. Full-size originals and print files never go into `content/`.
- 48 pages, 24 parks and 61 pictures, videos and models in 0.12.0; the build takes about 8 seconds, 5 of them making the parks. In 0.14.0 it is 50 pages, 71 files and 37 plates, and about 15 seconds: the pack's height tables take 6.6 of them (4.7 for the 37 plates of `/work/`). In 0.15.0 it is 65 pages, 93 files and 51 plates, 422 KB of plates for the whole index.
- Home page: 28 KB of HTML, 30 KB of CSS and a 10 KB script (7.7, 6.7 and 4.3 KB compressed, in 0.7.0). The inline park is about a third of the HTML. The icons add 4 KB.
- The largest picture is 0.85 MB (the scalpel comic, in 0.7.1), and the limit is 0.9 MB.
- 3D models (0.6.0): the sea slug tray 0.75 MB (0.52 MB compressed), the lily pad tray 1.05 MB (0.83 MB) and the mushroom penholder 0.78 MB (0.57 MB), each 200,000 triangles; the limit is 1.5 MB. The viewer file is 158 KB compressed. Checked in Chrome from 320 to 1280 px, light and dark, touch and mouse, with Save-Data, reduced motion and no JavaScript: no sideways scrolling, buttons 28 px tall (44 px on touch), and the view buttons on their own rows below 44rem. Safari, Firefox and real phones are not checked yet. The model doesn't print: the printed sheet shows the picture only.
- Videos (0.7.0): the M-117 turntable 1.76 MB (960 × 960, 16.6 s) and coronal cut 0.48 MB (720 × 720, 13.2 s); the limit is 2.5 MB. They are fetched only when they come within 200 px of the screen. Checked in Chrome at 390, 768 and 1440 px, light and dark, with reduced motion, Save-Data and no JavaScript: they play on screen and pause off it, Pause holds them, a click or drag on the time bar holds the coronal cut within 0.1 s of the point, and the keys step it; no sideways scrolling. Safari, Firefox and real phones are not checked yet.
- Checked at widths of 320, 390, 768, 1024, 1280, 1440 and 1600 px, light and dark, with no sideways scrolling, links at least 24 px tall and no text under 11 px. With the browser's text size at 200%, and with WCAG's text-spacing override (1.4.12), every page fits from 320 px up with no sideways scrolling (0.7.2, checked at 320, 390 and 768 px). Below 20rem, which a phone reaches only with its text made large, the rows that sit side by side stack.
- Text contrast is at least 7:1 for body text and 4.5:1 for everything else in both modes (blueprint: white 8.9:1, light blue 6.2:1, red 4.7:1). The red logo on white is 6.5:1, over the 3:1 a graphic needs.
- Printed from Chromium, every page is A3 and the zone labels sit within 0.1 mm of where ISO 5457 puts them. Measured capitals on the sheet are 1.8, 2.5, 3.5 and 5.0 mm. Every work, the series pages, the journal list, About and Contact took one sheet when this was measured; in 0.15.1 a work with one picture still does, but works with more pictures (S-507, S-512 and F-410 among them) and the Design, Fun and Studio pages take two, and Medical three. In 0.16.3 the 73 works took 143 pages, 21 of them one page; in 0.17.0 and 0.18.0 they take 95, 54 of them one page, and the rest are works with several pictures in the text. Home, the work index, Tools and the journal entry take two. The printed scale bar's 0 and 100 marks measure 100.0 mm apart, and its blocks and the key plan's hatch print even with "Background graphics" off. Safari and Firefox printing are not checked yet.
- The pinned strip, checked in Chrome on all 48 pages at eight window sizes from 320 to 1920 px, and with Chrome's text size at 200% in three windows: it lines up with the frame, nothing in it runs past its edge or off the window, and every title fits one line where it shows. It is 52 px tall, 61 px on touch screens (44 px targets) and 104 px at 200% text. It stays off in windows under 30rem tall: 480 px at normal text and 960 px at 200%, so it takes at most about an eighth of the window. Shift+Tab from the foot of a sheet runs through it in order, and nothing focused is hidden under it. Safari 27 shows it the same on one sheet; Firefox is not checked yet.
- The corner plan (0.9.0), checked in Chrome on all 48 pages at ten window sizes from 320 to 1920 px, and with Chrome's text size at 200% in three windows, each page scrolled from top to bottom in 16 steps (10,278 scroll positions): it shows exactly when the strip does on screens wider than 640 px, sits in its place inside the frame to within 0.6 px, shows the same park as the footer, never shares the screen with the footer's plan or with Previous and Next, and the page never scrolls sideways. The panel is 180 by 91 px, about 1.3% of a 1440 by 900 window (204 by 115 px at 200% text), and the plan in it 154 by 65 px. At the foot of a sheet there are 60 to 280 px of scrolling where it has hidden and the footer's plan is not yet in view; the strip still names the sheet there. The Tab key runs 20 stops down a long sheet with none in the corner and none under it. Safari 27 puts it in the same place and hides it at the foot on one sheet; Firefox, real phones and tablets and Windows high contrast are not checked yet.
- The key plan is full size (154 px wide, 3.4 px a unit) at every window width from 320 to 2400 px, with text at 100% and 150%: below 74rem (1184 px) the footer is two rows of three, and above that the Sheet cell never gets narrower than the plan. So every garden's link holds a 24 px square, the WCAG 2.2 minimum, in all 24 parks. In 63 of the 168 gardens a small corner of the lawn, at most 18 px², belongs to a neighbour's link, where that neighbour's 24 px square couldn't give it back; pointing there outlines the neighbour's lawn.
- The ways to see up close (0.13.0), checked in Chrome at 390, 768, 1024, 1280 and 1440 px, light and dark: the detail's enlargement follows each file (×4 on the Voronoi variations, ×3.5 on the dandelion seeds, ×3 on the neck plate, ×2.5 on the cochlear implant and M-101, ×1.5 on the eye line series, Super-fruit and the pathway); pinned details never overlap; a shared address opens with its details; the full-size view fits, shows 1 400 file pixels as 1 400 CSS pixels at 1 : 1, keeps the point under a double-click within 0.01 of the picture, drags 150 px for a 150 px drag and hands the focus back on Esc; the picture's title block is level with the model's to the pixel at 700, 1024 and 1440 px. M-101 shows 3 balloons at 390 and 768 px and 7 at 1024 px, its names at 1440 px; M-117 shows 3 balloons at 390 px and its names from 768 px. Safari, Firefox and real phones are not checked yet.
- A sheet's big picture holds its room before its file arrives (0.15.1): on a first visit over a slow connection (400 KB/s, 150 ms), the layout shift is 0.000 on seven sheets at 320, 390, 1024 and 1440 px, where it was 0.13 to 0.19 on a desktop before, and every picture lands at the same size and place to the pixel. The filters on the work index slide the plates for all four series, Studio included.
- Pointing at plates (0.16.2), checked in Chrome on `/work/` at 760, 1024 and 1270 px and on the Medical, Design and Fun pages at 1150 to 1440 px, every plate pointed at in turn: no two plates touch (before, up to 31 px of overlap in a 1270 px window), and every plate pointed at grows under the pointer (before, 10 to 15 plates at each width slid away and another grew). With the site's 74 plates, from 300 to 1,920 px, on the main index and each series page: no plate touches another or a series' name, and plates of different series keep at least 35 px apart; on the main index every plate but one grows in full, on a series page at least 2.05 times on a wide screen and 1.59 times on a phone. A hover packs in about 50 ms on the main index, 45 ms before. Safari, Firefox and real phones are not checked yet.
- Review of every page (0.16.2), in Chrome: 90 pages at 320, 390, 768, 1024 and 1440 px and in dark mode at 390 and 1440 px, 630 loads with axe (WCAG 2.2 A and AA): no axe problems, no sideways scrolling, failed requests, broken pictures or targets under 24 px. All 828 tooltips at 320, 390 and 768 px stay inside the window (81 ran off before), and the full-size view fits on every sheet at 320 and 390 px (16 ran off before). The work index fetches 5.8 MB of pictures, 34.7 MB before. 4,577 links checked, none broken. Safari, Firefox and real phones are not checked yet.
- Voronoi round the plates (0.16.0), checked in Chrome at 390 and 1440 px, light and dark, with reduced motion and a resize: `/work/` draws 151 links at 1440 px and keeps them on the plates through a hover and a filter's slide; a series page's cells come back 0.33 s after a hover starts, and 0.4 s after a tap on a phone with the processor slowed four times; with reduced motion they change at once; a resize draws them again for the new width; no console errors. On a phone, a tapped plate never reaches a series' name at 278, 388 and 600 px (before, up to 57 px over its own and 31 px into the next). Safari, Firefox and real phones are not checked yet.
- Packing and growth (0.14.0), checked in Chrome, light and dark, with more contrast, reduced motion and no JavaScript. `/work/` doesn't shift as it loads at 333, 390, 768, 1024, 1440, 1920 and 2560 px, and the three series pages don't at 390 and 1440 (layout shift 0, from 0.22 on a phone before the room was held); a filter's slide ends on exactly the places the next page draws; a tap then a tap opens a sheet (390 px); Back shows the whole pack; nothing in the pack takes the focus; without JavaScript no plate is fetched. The growth line's nodes never fall in the headline, the words, the plate or the credit, or off the paper or the rule's band, at 390, 768, 1024 and 1440 px; a seed is finished in about 3 seconds (684 steps) on Gil's M1 Max; the rule grows from both ends at every width from 320 to 768 px; scrolled away it pauses and ends on the same step; with reduced motion it is drawn in 0.4 seconds; neither prints. Safari 27 runs Line Growth's worker and packs `/work/`, one page each; Firefox, real phones and slow machines are not checked yet.
- The cursor flock (0.28.0), checked in Chrome at 320, 390, 1280, 1440 and 2000 px, light and dark, with reduced motion and the keyboard: on the work index at 1440 × 900 each of the 47 plates in view gets one cursor and the rest land between them; it comes along from the home page to Work to About; no errors; 12 tests, and undoing any of 10 rules fails one. Safari, Firefox and real phones are not checked yet.
- The four reviews of 26 Dec 2026 (0.29.3). In Chrome: 92 pages at 320, 768, 1024 and 1440 px in light mode and 390 and 1440 px in dark mode, 552 loads with axe (WCAG 2.2 A and AA), with no axe problems, script errors, failed files, broken pictures or sideways scrolling. Sound and Flock clear the menu at 63 widths from 320 to 1560 px with a mouse and with touch (before, they lay over it at 6 and 46 of them). A 3D model's title block keeps its height as the buttons arrive (149 and 212 px at 390 px, where it grew from 32), and none of the 78 sheets splits its picture in print (3 did). In WebKit 27.2, Safari's engine: the header at 41 widths, Back on a full-size picture, the 3D title block, Sound and Flock from page to page and after Back, and 33 page loads. Not checked: Safari itself, Firefox, a real phone or tablet, and how anything sounds.
- The park was checked in Chrome (light, blueprint, print, forced colours and more contrast, 320 to 2400 px) and Safari 27. Firefox is not checked yet.

## Development

```bash
npm run lint     # ESLint
npm test         # Vitest: content rules, sheet numbers, picture checks, the parks, and every page of the real site
npm run build    # type check, render every page, write dist/
npm run shrink   # fix phone pictures (macOS)
npm run model -- <file.stl> content/work/<folder>/<name>.glb   # make a 3D model for a work
npm run video -- <file> content/work/<folder>/<name>.mp4         # make a silent loop and its poster for a work
```

```
content/          everything on the site: site.yaml, work/, tools/, journal/, pages/ (private submodule)
src/lib/          reading content: headers, sheet numbers, pictures and their location data, Markdown, dates; publish.ts for what the build copies and the link check; zones.ts for the zone marks
src/client/       the page scripts: main.ts (screen zone marks, the scale bar's length, the park swap, the title strip and the corner plan), videos.ts (the video loops), cardvideos.ts (the cards' loops), field.ts (the field background), boids.ts (the school on About and Contact), pack.ts (the packed work index), cells.worker.ts (its fine cells) and growth.ts (the home page's growth line)
src/viewer/       the 3D viewer: viewer.ts (three.js, loaded only on sheets with a model) and drawing.ts, its rules
src/park/         the park key plan: park.ts makes one from a seed, svg.ts draws it, pool.ts keeps the 24 the site shows, steady-math.ts keeps them the same on every computer
src/components/   the title blocks and shared parts (tooltips, cards, plates)
src/pages/        one function per kind of page
src/styles/       site.css, with the design tokens at the top, and tokens.test.ts, which checks them
public/           the tab and home-screen icons (logo 2)
src/routes.tsx    every address on the site
scripts/          dev server, prerender (pages, parks, the copy step and the link check), shrink, model (STL to a small GLB), video (silent loops)
vendor/           git submodules: Voronoi Studio and Route Map Studio, the park's engines, and Line Growth, the home page's (MIT, Gil Chen); tsconfig.park.json and tsconfig.growth.json check them with their own settings
local/            your own files, never committed (screenshots, original photos)
```

## License

The code is under the MIT License. The artwork, pictures and writing in `content/` are © Gil Chen, all rights reserved. See [LICENSE](LICENSE).
