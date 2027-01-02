# Changelog

## 0.31.0 2027-01-02

New, a small experiment:

- Where you look. Press the size in pixels under a picture, such as 2353 × 2400 px. The picture turns soft, with one clear spot that follows your mouse or finger, a bit like your own eye. Press Show where I looked, and the page keeps clear what you stopped on and marks up to three places you passed by.

Fixed:

- Videos: one that you scrolled past before it had started never played again. Now it plays when you come back.
- Videos in Safari: holding the time bar at its end showed the start of the video.
- Videos: one that can't be loaded now says so, and Play tries again.
- Magnify: a shared link with pinned details now works when its sheet is already open.
- Work: with large text in the browser's settings, the page no longer slides sideways.
- 3D models: the hint no longer runs into the drawing in Plan, Front and Side, no line crosses a size at real size, and Esc leaves no tooltip over the buttons.
- Full size: with very large text on a small phone, Close stays on the screen.

## 0.30.0 2026-12-30

**A new idea to try: see it at its real size.** A screen never tells you how big a thing is. On the five sheets with a 3D model, press the size in the model's title block, such as "10.3 × 13.2 × 7.4 mm". Lay a bank card on the screen and slide until the outline is as wide as the card; now the page knows how big your screen is. The model then lies there as big as the real thing: a mouse's brain is a small spot on your card, and my own brain fills a laptop. Hold your hand or a pencil up to it. On a phone, two fingers are the calipers; with a mouse, drag to measure. Nothing sees the card but you: the page uses no camera and sends nothing. Esc, Close or Back leaves, and the sheet is as it was. If you never press the size, nothing changes.

Fixed, from a check of every page on 30 December:

- **The last series name stays in its frame.** On the work index, "S-500 Studio art" ran past the frame's right edge in windows from about 900 to 1,120 px wide.
- **The hint no longer lies over the brain.** On a phone, "Swipe sideways to turn" was printed across the top of the model on My own brain (M-117).
- **Back works after a reload.** If you reloaded the page with a picture open at full size, the next press of Back seemed to do nothing.
- **1 : 1 follows the window.** In the full-size view, the button kept its old state when you turned the phone or resized the window, so it could be dead when it was needed.

## 0.29.5 2026-12-27

Label errors in five pictures, found by the science fact-check on 26 December, are corrected. The originals are kept as they were.

- **GLP-1 drugs in brain disease (M-123).** In the brain figure, three names in the hypothalamus each pointed at the wrong nucleus: the paraventricular nucleus (PVN) is the front one, the dorsomedial (DMH) sits behind it, and the arcuate (ARC) is on the floor, by the pituitary stalk. The card picture is corrected too, and the sheet says that this differs from the printed figure.
- **Muscles of the neck (M-120).** Splenius capitis and longissimus capitis had each other's names, on the plate and on its card.
- **Reactive astrocytes, acid and Asic1 (M-137).** "Neuronal degradation" is now "Neuronal degeneration".
- **Pathways of neurodegeneration in Parkinson's disease (M-124).** "PH" is now "pH".
- **Take-apart bench (D-211).** The top is 14a long, not 12a, and the front view, which was stretched sideways by 16%, now matches the plan.

## 0.29.4 2026-12-27

- **Meeting details are blurred on the lecture posters (D-206).** Two of the ten posters carried joining details for past online lectures, and those are now hidden, QR codes included. The other eight posters are unchanged.

## 0.29.3 2026-12-27

Four reviews of the whole site (three visitors with real tasks, a developer, a UI and UX designer, and a science fact-check), and the fixes.

- **The menu is free on tablets.** Sound and Flock lay over the menu on tablets and on phones held sideways, so a tap on Contact could start the sound. They now sit in the same ruled column beside the name that phones got in 0.29.1, up to 1024 px wide, and wide touch screens keep the menu clear of them. Desktops look as before.
- **Back closes a full-size picture.** Back used to leave the page. Now it closes the picture first, and a second Back leaves.
- **Sound and Flock stay as you left them when you go back.** A page brought back by the browser's Back button showed the choice made when you left it, not the last one. The F key pressed while a page is still loading also counts now; before, the flock came out and went straight back.
- **Tooltips don't stick on touch screens.** A tap left the tooltip on the screen. They now show only for a mouse, a trackpad or the keyboard.
- **The small floating map keeps off the words.** It used to cover the ends of lines in a sheet's notes. It now fades while a paragraph is under it, as it already did for cards, so on long pages you see it less.
- **3D models don't push the page down.** Their title block grew when the buttons arrived, by up to 180 px on a phone. The room is now held from the start.
- **DOIs are links**, in the credits and in the notes, and a sheet number such as M-107 never breaks over two lines.
- **Printed sheets keep their picture whole.** Three sheets with long introductions split it over two pages.
- **Quieter on the battery.** The sound sleeps after 8 silent seconds and wakes with the next note, a mouse resting on the page is looked at 5 times a second instead of 60, and scrolling no longer restarts a finished drawing on the home page.
- **If the sound or the flock can't load**, the tooltip says so. Before, Sound showed as on and stayed silent.
- **Smaller fixes.** A click on open paper clears selected words again. Every flock you let out plays its opening notes, not only the first. Title blocks on the Tools cards line up, and long words in them break with a hyphen.
- **Facts.** The Tools page has the current versions of Growth Studio (0.20.1), Line Growth (1.7.0) and Voronoi Studio (1.15.0), and M-136's picture description says what the picture shows.

## 0.29.2 2026-12-17

- **Sound stays on from page to page.** Once Sound is on, it stays on until you turn it off. Browsers let a page play sound only after a click on that page; Chrome also counts the click on a link from the page before, so there the next page sounds at once. After a reload, in a new tab, or in Safari, the page waits for your first click, and the Sound button shows it with dim, breathing waves and a tooltip that says so. Before, the first click on Sound on such a page turned it off, so you had to press it twice; now that click (or the S key, or a tap anywhere on a phone) wakes the sound and leaves it on. On phones the first tap often did nothing at all; it now works.

## 0.29.1 2026-12-17

- **Sound and Flock sit properly on phones.** They are now a ruled column beside your name, Sound over Flock, a cell of the title block like the others, with its rules running all the way to the sheet's frame. In 0.29.0 they floated stacked at the top right, ran past the name, covered the end of the rule under it, and at 600 px covered "Contact". At 360 px and under they show their icons alone in fields a finger wide; with very large text they become a row of two fields under the name.
- **The five links fit on one line at 320 px again.** The zone strips are 16 px wide on the narrowest phones, so "Contact" no longer wraps (it did once the zone marks went round all four edges).
- **On bigger screens, Flock's word now ends exactly on the nav's right edge**, in line with "Contact".

## 0.29.0 2026-12-17

- **The site can play.** A new Sound control beside Flock (or the S key) turns on the page's own sound. It is off until you press it. Then a sweep of the mouse across the home page's lines bows them like strings, each line its own note; a click on a line plucks it, lower the longer it is; the works ring like a xylophone as the mouse passes over them; the fish on About and Contact shake like a shaker near your pointer, and the shark hums a low bass. The cursor flock plays a score: the first seven come out on seven rising notes, the flock clicks like mice as it flies, a held chord follows how in step it flies, each cursor rings its place's note as it lands, and the click together strums every note that landed. Every note comes from one five-note scale, so it always sounds well together. The choice lasts the visit, and a hidden tab is silent.
- **The shark lunges, and eats.** Now and then the shark on About and Contact dashes at a fish, about three and a half times its usual speed for half a second, then glides back down. What its mouth touches disappears: fish, and the cursors of the flock. Fish dart away from its mouth, so it catches them mostly in a lunge; a new fish slips in from the sheet's edge for each one eaten, so the school stays full. The cursors it eats don't come back, and if it eats the whole flock the Flock control turns off. With the sound on, each bite chomps.
- **The backgrounds and the cursor flock wait longer still.** The fish and field lines now keep moving for 60 s after your last move, tap, wheel or key (15 s in 0.28.1), and the cursor flock lands after the pointer has rested for 30 s (6 s in 0.28.1). A page nobody touches still goes still within 5 s of opening, as accessibility guidelines ask.
- **Phones show the whole sheet.** The zone marks now run round all four edges on a phone, as they do on bigger screens; before, phones showed only the top and right, as the drawing standard does for small sheets.
- **No tooltip left on screen by a shortcut key.** After clicking Flock (or the new Sound) with the mouse, pressing F or S used to pop that button's tooltip up and leave it there; now a mouse click lets go of the button. From the keyboard, the tooltip still shows while the button has focus.
- **On phones, the title block's controls stack** (Sound over Flock), so "Gil Chen" stays on one line and the tagline keeps its width.

## 0.28.1 2026-12-17

- **The backgrounds stay alive longer.** The fish on About and Contact and the field lines on Journal, Tools and the work pages now keep moving for 15 s after your last mouse move, scroll or key, so they don't stop while you pause to read. They used to go still after 5 s. If nobody touches a page, its motion still stops within 5 s of arriving, as accessibility guidelines ask.
- **The cursor flock waits longer before landing.** It now lands after the pointer has rested for 6 s (7 s on a phone), so it keeps flying through short pauses. It used to land after 1.5 s (2.5 s on a phone).

## 0.28.0 2026-12-17

- **A flock of cursors, an easter egg on every page.** Press F, or the small Flock control at the top right of the title block, and a flock of simulated cursors flies over the page. Each follows its 7 nearest neighbours, and your pointer counts as one of them, so they go where you go with nobody leading. They fly round pictures and cards, and on About and Contact they scatter from the shark. Rest, and they land: one on each work in view, which turns red, and the rest on open paper, off the words; then they all click once together. The flock comes along to the next page until you call it back with F or the control. They are simulated, and nothing is sent anywhere.

## 0.27.1 2026-12-16

- **The first journal post now says "art, science and technology", as the home page does.** The 5 Dec post explaining why the site is a drawing set used to say "art, science and engineering".

## 0.27.0 2026-12-16

- **About and Contact get a school of fish behind the page.** The cursor pulls them, a click on open paper switches it to push, one shark hunts, and it all goes still 5 s after you stop. On a phone a tap on open paper scatters them.
- **Journal and Tools keep their field and gain a note line saying what it is:** flow lining up cells on Journal, wing hairs on Tools.
- **On every background, drawing a loop on open paper shows what the simulation runs on:** the line's cells on the home page, the seeds and their cells on the field pages, and each fish's 7 neighbours on About and Contact.
- The boids pages load only what they need (29 kB of script instead of 57 kB), and every background costs nothing once still.

## 0.26.0 2026-12-16

- **Fifteen new sheets from review R-1 (Round B).** Medical: M-136 Endoscopic pituitary surgery, step by step (the nine steps Gil drew for Surgical Illustration 2 in 2022, led by the painted plate of steps 7 and 8), M-137 Reactive astrocytes, acid and Asic1 (a graphical abstract for a manuscript in preparation), M-138 PAR-binding protein screen (the graphical abstract published in Nucleic Acids Research in 2025, with an earlier workflow option) and M-139 Plum blossom cover concept (noting that part of it was made with Adobe Firefly). Design: D-213 INSANE comic pages (Gil's 2025 and 2026 pages for a comic book by medical illustrators sold at the AMI annual meeting), D-214 Science stickers, D-215 GiL tag and D-216 Bioreactor room. Fun: F-421 Reaction-diffusion eye, F-422 iPad paintings, F-423 Skid-steer loader, F-424 Dendrites on purple, F-425 Edge-wave dish (with its 3D model), F-426 Tangles and F-427 Dual-network scaffold (crediting DoubleMesh).
- **More cards move.** Gil asked for video previews wherever a piece has motion, so nine more cards play a loop, eleven in all: the skull base surgery step by step, an INSANE page going from bare grey tones to finished panels, the eye's three stages, the loader drawn step by step, the dish turning, M-132's four instruments in turn, a mitochondrion splitting and joining on M-134, and F-402's orbit and F-414's flowing stripes in place of their stills.
- **M-134 Mitochondrial dynamics now leads with Gil's 3D animation** from graduate school (2022): 56 silent seconds from inside the cell, through fission and fusion, to a sheet of cells, with the 2023 paintings below.
- **The neuron and mitochondrion line studies move to Fun as F-428**, with the mitochondrion on the card. The address stays the same, M-128 stays retired so it never names another sheet, and M-129's old address still forwards (its page now marks Fun in the key plan).
- **M-131 Organ line drawings comes down** (hidden, not deleted).
- **Contact lists Gil's Instagram**, @gilsartzone.
- **The home page's line now ends "where art, science and technology meet"**, Gil's wording, in place of "engineering".
- **Spelling fixed in new copies of Gil's files.** "Spenopalatine", "spenoid", "Acitvated", "Extracelluar", "Actyltransferase", "Effcacy" and "kindney" are corrected in new versions, using his own type and lettering; the originals are untouched.
- F-408 Flame figures links to the skid-steer loader, which wears the same flames.

## 0.25.0 2026-12-16

- **New pictures from Gil's iPad and Claude's work folder.** Gil marked a printed review (R-1) on his iPad, and these went up: F-401 shows the render of the holder he actually printed, the reprint that came out whole, the overhang test coupon and the concept sketch; F-402 adds an orbit render, the shadow photo and the "How it was grown" explainer; F-403 its sea-slug-colour renders; F-410 the Voronoi Lab colour disc, the lacewing wing before and after, and a cell grid; F-414 two flow fields from 2025; F-415 the same growth on a glass ring, a comparison with a real brain from MRI and the ring's key frames; D-204 the first candle sketch; D-206 the 3D render made for the Conn Lectureship; F-418 two weaving patterns, four marks and a short Cinema 4D loop.
- **Two sheets grow.** F-417 is now Rat and mouse studies, led by a white rat, with a signed ink sketch and three side views. F-411 is now Reaction-diffusion studies, with two rosettes from the same week and a green maze from 2026.
- **Fewer, stronger sheets.** D-208, D-209, D-201 and M-116 are taken down. M-129, the mitochondrion line study, now sits on M-128 (Neuron and mitochondrion line studies), and F-416's test coupon on F-401; both old addresses send readers to the sheet they joined.
- **D-206's card has no AI art.** It shows the top of the Haifan Lin poster; the Goedert poster, whose portrait is AI-made, stays on the sheet with its note.
- **D-211 is a bench.** It leads with the dimensioned BenchDesign drawing, rendered sharp, and the old drawing with a stray box in its end view is gone.
- **Gil's portrait on About.** The About title has his studio portrait beside it, framed with a title block like a sheet's picture, and set under the title on a phone. A page's `portrait` must come with a description in `portraitAlt`, or the build stops.

## 0.24.0 2026-12-16

- **Cards show one piece, close up.** 38 cards that showed a grid, a collage, a poster full of text or a whole small sheet now show one piece or a close 4:3 cut of the best picture: for example M-107's blue paper-cut head, M-114's mouse brains, D-206's Goedert poster, F-410 inside the gold vein panel and S-507's drawing "Hiding". Each card has its own description for screen readers. The packed plates on the work index use the same pictures. Gil approved the picks from a printed pick sheet.
- **Shared links show the card.** A sheet shared in a message or a post now shows its card picture, not the whole sheet (M-107's link showed the four-frame grid). The build makes a 1,200 px JPEG on white for every page's preview, so a transparent picture no longer shows black, and the Tools page's preview, which pointed at a picture the site never published, works.
- **Brighter photos and renders.** The cards of seven photos and 3D renders (F-401 to F-404, F-409, F-416, M-134) and the new M-132 cut are finished like a gallery print: levels from the picture's own darkest and lightest points, a clean white, a gentle S curve and a little more colour. Drawings and paintings keep their own paper.
- **Two cards play a loop.** F-415 plays the jelly brain growing and unfolding, cut 4:3 so it fills the card, and M-117 plays the coronal cut through Gil's brain, finished so its grey background turns a clean light grey. A loop starts when half the card is in view and pauses when it leaves; the Pause button on the card stops every card loop on the site until you press Play. With reduced motion or Save-Data the card stays a still picture and nothing is fetched.
- **The magnifier is off until you want it.** A sheet's picture no longer opens a round detail as soon as the pointer crosses it. A Magnify button in its title block turns the detail on, and the site remembers the choice on other sheets. A shared address with pinned details turns it on for that visit. Where a picture can't be enlarged on that screen (a small file, or a phone, where the picture is under 260 px), the button doesn't show.
- **Construction lines, a small easter egg.** On the home page, draw a loop on open paper with the mouse, or rest a finger there, and the Voronoi cells of the growth's own nodes appear inside it as thin pencil lines. A few rounds of Lloyd relaxation even the nodes out, the cells fade, and the growth carries on.
- **A field behind the pages without art.** About and Journal show a faint field of red streamlets, and Tools and Contact one of short wing hairs, each pointing along a slow current that drifts. The cursor stirs the field as it passes, and the field settles back. It goes still when nobody is using the page: 5 seconds after the last mouse move or scroll the current has eased to a stop, and it draws nothing until you move or scroll again, so a page left open costs nothing (before, it kept drawing and used up to 14 % of the processor). It stops in a hidden tab, and with reduced motion it is drawn once and stays still. With forced colours or more contrast the paper stays plain, sheet numbers keep a paper halo where a line crosses them, and printed pages leave the halo out, so they are about a third the size.

## 0.23.0 2026-12-15

- **The lines answer the pointer.** On the home page every growth line is now drawn at 0.4 px, and where the mouse passes they swell to 1.8 px and darken, then thin out again over about a second. The field fades out softly at its edge, so the warm patch has no rim you can see. Gil picked the settings on a live board. It needs a mouse, and it is off with reduced motion.
- **Smoother hovering.** The page redraws a line only once it has moved a quarter of a pixel, writes its path in whole tenths of a pixel (about four times faster to write, and shorter to read), and no longer rewrites every line twice a second or reads the layout on every pointer move. With the CPU slowed four times, hovering went from 21 slow frames in 4 seconds to 1.
- **A click clears the whole loop again.** A click or tap on a line deletes that whole loop, and the lines round it grow into its place, as in 0.21.0. 0.22.0 cut out only a 40 px piece. The section seams still stay, and the hint says "Click a line to clear it."

## 0.22.0 2026-12-15

Fixes from a three-reviewer QA of the home page (user, developer and UI/UX tests, and a fact-check), and four choices Gil made from it.

- **A click cuts a piece of a line, not the whole line.** A click or tap on a line now takes out only the part within about 40 px of it, and the two free ends grow back into the gap in about 5 seconds. Before, one click cleared a whole coral, which on a phone was half the hero. The hint now says "Click a line to cut it."
- **Clicks on words do nothing.** Clicking or selecting text in the headline, a paragraph, a list or a table no longer cuts the line behind it.
- **The growth goes quiet when it's done.** It stops once the page barely changes (a finished page settles in about a minute) instead of running on for two more minutes. A mouse resting on the paper eases the lines for 10 seconds, then lets them settle; before, it kept the growth running for as long as it rested.
- **Quieter growing lines.** Lines show at 18 % while they grow, down from 26 %, so the headline stays the first thing you see.
- **The corner key plan steps aside for cards.** It fades while a card or the home page's plate is under it and comes back over open paper.
- **A sixth card in Selected work.** F-401 Scaffold penholders joins the row, so the cards come out in even rows (three and three, or two, two and two).
- **Tablets keep the hero's two columns.** Between 640 and 1024 px the headline and the M-101 plate now sit side by side, so the first cards start on the first screen at 768 px. The line "Grown by Line Growth…" no longer sits on the plate's title block on small screens.
- **The M-101 title opens its sheet,** as a card's title does.
- **Revised** in every title block is now the date the content last changed, not the date of the newest journal post.
- **Readable over the lines.** The journal table has paper behind it, and the cards' title blocks line up across a row.
- **Wording.** F-403's summary now says its rim ruffles by the same kind of buckling as a sea slug's mantle edge (not "the same geometry"); F-415 calls the cortex growing faster than the tissue under it the leading explanation of folding; M-101's picture description names the striatum.
- Reported paused growth as paused, not settled, and the growth recovers cleanly if its worker fails.

## 0.21.1 2026-12-14

- **F-415 Brain folding leads with its Blender video.** The sheet now opens with a silent loop of the jelly brain rendered in Blender with Cycles: a smoothed MRI brain grows 420 steps of folds, then unfolds again. The cards on the home page and the work index show its folded frame, and the text credits the brain model it starts from (Nevit Dilmen, NIH 3D, CC BY 4.0). The four grey renders that led before now sit in the text as "Before and after", with "Four ways" under them. The video is cut square from the Instagram reel, below its captions, so no text shows; the site plays videos silent, so the reel's music isn't on it.

## 0.21.0 2026-12-14

- **Click a line to clear it.** On the home page, a click or tap on a line makes it fade away, and the lines round it grow into its place, in about 30 seconds at 1440 px. The section rules stay. A click on open paper still plants a seed. After a click the hover ease waits until the pointer moves away, so the gap can fill.
- **Seams no longer vanish, and rings no longer sit on other lines.** Easing the lines under the pointer could hand the growth an out-of-date list of lines while a section was joining. The growth lost that section's rule and rings, the page kept drawing them still, and other lines grew through them; later lines then took over the rule's drawing. Now the page keeps the one list and hands it over whole, only when no frame is on its way.
- **No line reaches a section before it joins.** The growth's paper now ends at the last section that has joined, so a section's rule is never laid across lines that grew down from above. Jumping to the foot of the page joins every section above it, in order.

## 0.20.1 2026-12-14

- **The seams' ends move.** Each section's rule used to start and end pinned 20 px in from the sides, so every seam ran dead level. Now its two ends move as freely as the rest of the line: they slide out to the margin and up or down where the corals push them (up to about 60 px at 1440 px), so each seam wanders like a real suture. This uses Line Growth 1.5.0's new `endDamping` setting.
- **Line Growth's card on Tools says v1.5.0.**

## 0.20.0 2026-12-14

A calmer cursor, and the home page's growth as the whole page's background, with Gil's picks from a live board.

- **The cursor marks its place on the rulers.** With a mouse, a small red tick in each of the four zone strips now marks the pointer's exact place, as the rulers of a drawing program do, and the zone's column and row still light up. Before, dashed lines crossed the whole sheet and a tag rode next to the pointer, which was distracting.
- **The growth fills the home page, behind everything.** All lines now grow on one canvas under the hero, Selected work, Tools and the Journal. Words, cards and pictures sit on top: card labels have paper behind them and text a thin paper outline, as names on a map do over contour lines. Before, one coral grew in the hero, kept off the words, and stopped at six seeds.
- **Sections join as they come into view.** The first time a section scrolls in, its rule joins as a straight red line and seeds spread over the section join as small rings. The corals above and below press each rule into a wavy seam, like a suture between two plates of bone.
- **Each line has its own red**, a few degrees warmer or cooler and a little lighter or darker than the house red. A section's lines show a little while they grow, then settle into a faint ground; the rules stay as its dividers.
- **The margin at the frame is one line gap** (8.8 px), so the edge reads as the next gap in the pattern.
- **Rest the pointer to ease the lines.** With a mouse, the folds under the pointer straighten while it rests or moves, crowded points drop, and the lines grow back once it moves on. Nothing is drawn round the pointer, and links, cards and pictures don't trigger it. A click on the paper still plants a seed, and on a touch screen a tap does. With reduced motion there is no easing, and the growth is drawn once each time it stops.

## 0.19.0 2026-12-14

The first changes from the three-reviewer critique (a gallery curator, an art director and a designer), with Gil's picks.

- **Selected work leads with the strongest pieces.** Under the M-101 plate the home page now shows M-112 (the LAG3 cover), M-114 (air pollution and Lewy body dementia), M-108 (the cochlear implant), F-403 (the sea slug tray) and F-415 (brain folding), in that order. Before, it showed only M-113, F-401 and F-402. A work's `featured` can now be a number that sets its place.
- **Cards say what became of a piece.** Published work carries a line such as "Published, Advanced Science 2024" or "Published, Nature Neuroscience 2026", and unused ideas say "Concept, not used" or "Concept, mockup cover". The line is its own row under the title, so titles keep their room.
- **About starts with who I am:** a medical and scientific illustrator in the Dawson lab at Johns Hopkins, and a short paragraph on drawing and growing things by the rules that build them.
- **The GLP-1 review is one sheet.** M-105, M-115 and M-122 were each one picture from the same review in Neurotherapeutics. They are now part of M-123, which shows Figs. 1 to 3 and the large strip of Fig. 3 under their own headings. The old addresses still work: each shows a short "moved" note and goes on to M-123. The site has 70 sheets, down from 73.

## 0.18.0 2026-12-12

The rest of the page reviews' findings, with Gil's picks, and the newest Parkinson's pathway.

- **Rows of cards that fill.** On the home page at 1,024 px the cards stood 2 + 1 and 3 + 1, /tools/ ended with one card alone, and at 1,920 px the home rows filled only 60 to 66 % of the width. Now every row is full: as many across as fit, never more than there are cards, and a last card that would stand alone takes the one before it along, so the last rows read 2 + 2 or 3 + 2. A wider card shows more mat round its picture, not a bigger picture.
- **Pictures in a sheet's text get a title block.** The 62 pictures in the notes of 23 sheets now have the main picture's "Picture, size, Full size" block, and none is taller than 78 % of the window (29 were taller than a 1440 × 900 window, and Small studies ran to 9,608 px).
- **Pinned details keep their letters.** A fourth pin used to drop the oldest and re-letter the rest, so a shared link to Detail B could point somewhere else. Now the new pin takes the oldest's letter, and the others keep theirs, in shared links too.
- **Details stay clear.** A detail and its label keep inside the picture, off its frame line and below the pinned title strip, and three details pinned close together no longer cover each other or each other's labels: each looks over the whole picture for room, and all three get smaller if they must. A picture under 260 px (beside the 3D model on a tablet) has no details; Full size shows it bigger.
- **Zone letters after Z** go AA, AB … AZ, BA, as spreadsheet columns do, so a long post's zones stay two letters wide (they ran AAA to LLL).
- **M-124, the Parkinson's pathway, is the May 2026 version**: it adds the NOD2 and RIPK2 step, reactive astrocytes lowering the pH to switch on ASIC1, and their inhibitors.
- **About** has a grey lead like the other pages, and a short part on my training and work.
- **The home page leads with the M-113 cover concept** in place of M-105, and the Fun filter's tooltip says what's there: prints, drawings, posters and videos. R-04 links to the penholder sheet, F-401.
- **On a phone.** At 320 px the series filters wrap three and two (Studio stood alone), and at 390 px they reach the frame's edge. Previous and Next stack, instead of a 111 px column four lines tall. The MakerWorld address on Contact breaks before the "@", not in the middle of its number. R-04's diagrams no longer touch their frames or bars, and "leans in" stays on one line.
- **Smaller fixes.** The heavy frame line is 2 px (1.5 px drew as 1 px on most screens). The home page's growth credit and the 3D model's part names are 13 px, up from 11. The footer key plan's tooltips no longer cover the sheet number. In dark mode the key plan's red hatch is 4.6:1 against its ground, up from 2.6:1.

## 0.17.0 2026-12-12

The layout proposals from the page reviews, picked by Gil.

- **The work index on a tablet.** At 768 px the four series stood in one column, a 1,605 px field of plates with a 41,906 px page under it. Now two series share a row, the field is 798 px tall and the cards go two across, so the page is 13,257 px. The plates are a little smaller there and grow 1.8 times, so the plates beside a grown one stay apart.
- **The corner key plan steps aside.** It sat over the Full size button at some point while scrolling on 68 of 74 sheets on a wide screen, and over the 3D and video buttons. Now it hides while a title block with buttons passes under it, as it already did for Previous and Next.
- **Tidy title blocks on a phone.** Under a picture, Full size wrapped onto a row with no rule above it and a divider ending in mid-air, on 64 of 71 sheets. Now the block is two clean rows: what it is and its size, then Full size under a rule.
- **3D buttons wrap as groups.** On a phone, "Pause" and "Deep" hung alone, and Deep sat out of line with the layer buttons. Now each group wraps whole, Pause goes with the views (on a wide screen they share a row), and a row that has to wrap fills the width.
- **Printing a sheet.** Most sheets printed on two to four A3 pages, some with a blank second page: a tall picture ran over the lead and off the page, because the screen's limit on its height was taller than the printed plate. Now the picture fits inside its plate, the notes are lettered at the sheet's 2.5 mm, pictures in the text are kept short, and lines about using the 3D model are left off the print. 54 of 73 sheets print on one page (21 before), 95 pages in all (143).
- **An email on Contact.** The Contact sheet and the footer now give an email address, as well as GitHub and MakerWorld.

## 0.16.3 2026-12-11

The open questions from the fact-check, answered by Gil.

- **Names that fit.** The folding table is now the "Take-apart trestle table": nothing on it folds, its rail and wedges come apart. The woven penholders are now "Scaffold penholders", as R-04 and MakerWorld call them. Both keep their page addresses, so old links still work.
- **The penholder sheet says what was printed.** The green holder is only in the render. The red photo is the first print, in PLA Marble, that snapped a strut, and the sheet now links to R-04 for the story.
- **Corrections to the art, on the page.** The skewer bar menu should read "Tequila" and $150, the candle's "Paraffin" chain is nonane, and the water monitor's eggs take 182 to 316 days. Each page says so in a line, and the pictures stay as they were made.
- **Two medical sheets are more exact.** The GLP-1 receptor map notes that the review's printed legend ranks the sites differently from the figure. The NudI sheet says its 5 Å loop shift comes from unpublished structures shared in the course.
- **R-04's overhang rule matches the coupon sheet:** a bridge of 15° or less, no longer than 7.5 mm and held up at both ends.
- **The protein complex turntable (M-135) is off the site.**

## 0.16.2 2026-12-11

Pointing at a plate on the work index, fixed, and the fixes from a user, developer and UI/UX review of every page, with a fact-check of the text.

- **A plate pointed at no longer covers its neighbours.** The other series used to hold still, so a plate growing at the edge of its series, Design's especially, covered the plates next to it, by up to 37 px on a wide screen. Now they give way where they are pushed, and stay near their places.
- **It grows under the pointer.** Before, on the main index, the growing plate often slid away from the pointer, and the plate that slid under it grew instead, then the next: the move began running backwards when working out the new layout delayed its first frame. Now the move always runs forwards, and the plate grows where it is.
- **On a series page it fits.** A series page's frame is about as tall as a grown plate, so plates could overlap there too, by up to 22 px on Medical at 1150 px, and on a phone a grown plate could reach over the series' name. Now a plate grows less where there isn't room, and never over a name: with the sheets as they are, at least twice its size on a wide screen and about 1.6 times on a phone.
- **The work index loads about six times less.** Its cards showed the full pictures, up to 2,400 px wide: 34.7 MB for the page. Now each card shows a copy at most 800 px wide that the build makes, 5.8 MB for the page, and Full size on a sheet still opens the original.
- **The full-size view fits a phone.** On 16 sheets with long titles the bar ran wider than the screen and Close was off its edge. Now the bar is the screen's width and a long title ends in "…".
- **Tooltips stay on the screen.** On a phone, the tips under the header's links, the Every sheet links and the filters ran up to 176 px off the left edge. Now each slides back inside the window as it shows.
- **A tapped plate's name shows on a phone.** Its title block sat under the pack, often below the screen. Now it stays at the bottom of the screen while the pack is in view.
- **Easier to read on the black mat.** The detail callout's grey and red were 2.8:1 on black, and are now 8.7:1 and 10:1. The zoom cursor shows only on pictures large enough to have a detail.
- **Small screens tidied.** The picture's mat is narrower on a phone. At 320 px the header's five links fit on one line, a card's title has twice the width (its field goes to a row of its own), and a long journal topic wraps instead of running into the date. The header's tagline no longer touches its divider at 641 to 1,024 px, and Tools sits in line with the rest of the legend.
- **Link previews.** 14 pages shared with no picture: the series pages, the indexes, About and Contact. Every page now has one, and the axonometric button's spoken name now matches the word it shows.
- **The text, fact-checked.** The first journal entry's design boards now show placeholders where three figures were that aren't published yet. The skewer bar menu says its drinks drawing is my fan drawing of Rick Sanchez. The mouse in a hand is a hamster, the woman from behind is in red chalk (sanguine), the flames are in Ben-Day dots, and the sea slug tray shares a sea slug's geometry, not its growth. R-03 counts nine apps on the Tools sheets and says the jewelry tree only tried to enter the contest (the sea slug tray got in). About lists the Work index among the A sheets, and three sentences on R-02, the cochlear implant and the skull base thesis read more exactly.

## 0.16.1 2026-12-10

- Publishes 0.16.0. Its checks timed out on GitHub's slower machines, so 0.16.0 was never put on the site: two new tests that pack every plate pointed at, or draw thousands of cells, now have the time they need. Nothing changes for visitors.

## 0.16.0 2026-12-10

Voronoi on the work index (board V-18). Gil picked Delaunay links for the main index and fine cells for each series page.

- **Links on the main work index.** Hairlines join each plate to its neighbours in its series, along the Delaunay triangulation of their centres, so a series reads as one connected drawing. The pictures are drawn a little smaller inside their plates so the links show, and the links follow the plates on every frame as a plate grows and its neighbours make room. Before, the plates sat on empty paper.
- **Fine cells on each series page.** Voronoi cells pack tight round each picture and grow larger away from it, as in Voronoi Studio's density gradient, and at each series' edge the cells round into bubbles, gathered like a raft of soap bubbles. While the plates move the cells fade, then come back drawn round the new places. They're drawn off the page's thread, in 45 to 120 ms on a laptop and 0.4 s on a phone-speed processor, so pointing stays smooth. With reduced motion they change at once.
- **A tapped plate no longer covers a series' name on a phone.** Before, its series could be pushed up over its own name or down into the next one.
- The lines' code is its own file, fetched only on the work pages; the script every page loads grew by 0.7 KB.

## 0.15.4 2026-12-10

23 new sheets and a tool page from a search of Gil's computer for work not yet shown. Gil asked to include it all: design experiments grouped on shared sheets, strong pieces on their own, and every picture touched up to gallery grade.

- **Medical, M-125 to M-135:** a hip bone in carbon dust, the editorial cover "Let your heart rest", a baby skull painting, two neuron line studies, a mitochondrion line study, the brain in midline section, organ line drawings, four surgical instruments in 3D, the MS2 virus capsid from Molecule Studio, three mitochondria scenes, and a protein complex turning on a turntable.
- **Design, D-211 and D-212:** a folding table in plan, elevation and exploded views, and two one-page explainers on reaction-diffusion and Voronoi diagrams.
- **Fun projects, F-411 to F-420:** reaction-diffusion mitochondria in four colourways, the banknote poster Neuron 01, veins and rings, Turing and particle studies with two videos, brain folding grown in tests of Growth Studio's physics, the overhang test coupon and its grades, a rat sketch, six small studies, Milo, and a halftone self-portrait.
- **Tools, T-309:** Molecule Studio gets its own page. Remesh Studio's page shows 1.14.0, where it said 1.12.0.
- **More on live sheets:** the printed red scaffold penholder on F-401, four more pattern variations on F-405, two vector flames from December 2024 on F-408 (now 2023–2024), the two sketches before the MIF cover on M-113, and three material tests on M-111.
- Every caption and alt text was checked against its picture and sources by a second reader. The credits for PDB 2MS2, the 2022 PNAS sleep study and Tallinen et al. 2016 were checked against the papers.
- A site test now counts a sheet whose only video plays at the top. Before, it counted only videos under the picture, and failed on the protein turntable.

## 0.15.3 2026-12-10

- R-04 links to the Scaffold Penholder's own page on MakerWorld, now that MakerWorld has approved it. Before, it linked to Gil's MakerWorld profile.

## 0.15.2 2026-12-10

A new journal entry, R-04. Gil asked for a post on the scaffold penholder, from its design to the print that came out whole.

- R-04 "The penholder that snapped": how a Fusion profile became a scaffold of round struts in Remesh Studio, the 45° rule for what the A1 mini can print, why one strut of the first print curled about 72 mm up and the nozzle snapped it, what changed in the slicer (cooler, full fan, slower overhangs, a higher Z hop and tree supports inside the cup), why a 20 h 54 min preset gave way to one of 14 h 46 min, and the second print. It links to the model and its print profile on MakerWorld.
- Its four diagrams are drawn in the site's own style: the 45° rule as a fan of angles, a half section of the egg from the model's measured profile, a strut curling over air, and the three print times. Five photos of the two prints, with their location data removed.

## 0.15.1 2026-12-10

Fixes from three QAs of 0.15.0 (a visitor test, a developer review and a fact-check of every description against its picture).

- **Sheets no longer jump as they load.** On a first visit, a sheet's big picture took no room until its file arrived, so the title block and text dropped by the picture's height (a layout shift of 0.13 to 0.19 on a desktop). Now its room is held from the first paint; the pictures show at the same size as before.
- **The Studio filter slides the plates** to the next page's layout, as the other filters do. Before, it jumped straight to the page.
- **Studio art described as the pictures show it.** Poses, objects and colours corrected on nine sheets (two feet in the foot study, the woman in red charcoal seen from behind, the spoon at the grandmother's lips, and others). The logo sheet quotes the Chinese name exactly and no longer reads as client work. Hand and foot studies are called drawings.
- **Light on a man** loses a grey scanner ring at its top-right corner and sits on the black mat.
- Sheet numbers of every series, S included, become links in a sheet's text. About lists the S-500 series. On a narrow phone, wrapped filter buttons line up.

## 0.15.0 2026-12-10

Studio art, a new series. Gil asked for the drawings and paintings he made for his graduate school application portfolio to go on the site.

- **S-500 Studio art.** Twelve new sheets, S-501 to S-512: ten pieces on sheets of their own (figure, hand and foot studies, a portrait, and four paintings), six figure studies together on one sheet, and a chicken and a mouse on another. Each says it was made before graduate school, for the application portfolio, with no year.
- **Two early design pieces.** A menu for a skewer bar (D-209) and four logo designs (D-210) join the design series.
- **Touched up for the web.** The scans were trimmed of scanner edges; white papers were evened to white with every mark's tone kept, toned papers keep their colour with only loose dust taken off, and the black paper lost its banding, glare and blue cast. The paintings were brightened with their colours unchanged.
- **A fifth filter and garden.** The work index has a Studio filter and an S-500 group in the packed plates, and the key plan has an S garden on the top row beside Design. On a phone the five filters fit one row from 360 px wide and share two even rows at 320. Before, there were four series.

## 0.14.0 2026-12-10

Packing and growth, the second of three playground releases (board V-15). Gil picked the packed index above the cards, seeds with the rule on phones, and red ink.

- **Packed work index.** Above the cards on the work index, every sheet is a round plate, gathered by series under the series' names. Point at a plate and it grows while its neighbours make room, and a leader names it in a title block with its sheet number and series. On a touch screen a first tap does that and a second opens the sheet. A series filter slides the plates to where the next page draws them, then goes there. The cards stay below for reading, the keyboard and screen readers. The plates are 256 px copies made by the build, 317 KB for all 37, where the full pictures come to 15.7 MB. The page holds the room the plates need before they arrive, so the cards don't jump down, and without JavaScript the plates aren't fetched. Before, the work index was cards only.
- **Growth line.** On the home page, Line Growth's own engine grows a red coral on the hero's empty paper, keeping off the headline, the words under it and the plate, and stops when the line has its length, in about 3 seconds. A click on empty paper plants another seed, up to six. While a coral grows the pointer is a hole too, drawn as a dashed ring, and the line bends away from it. A phone's hero has no empty paper, so there the rule under it grows instead, starting from both ends. It runs in Line Growth's own worker, so scrolling stays smooth, and it pauses when scrolled out of sight. With reduced motion the line appears finished, without the growing, and without JavaScript the page is as before. A credit under the hero links to Line Growth. Before, the hero was still.
- **Journal numbers.** Two posts from the same day are now numbered by their folder name, so their R numbers are the same on every computer. Before, the numbering relied on the folders being read in name order. Today's numbers, R-01 to R-03, don't change.

## 0.13.2 2026-12-10

A new journal entry, R-03. Gil asked for a post on the standard he and Claude build web apps to.

- R-03 "How Claude and I build web apps": the six steps of every round, the choices that stay with Gil, the two looks, the engine and the page, testing like a visitor, wedges, the rules with a story behind them, and shipping. A fact-check recounted its numbers, such as nine apps and 185 releases, against GitHub.
- Its five diagrams are drawn in the site's own style: a loop of the six steps, Molecule Studio and Growth Studio with numbered balloons and a key, the page and the worker taking turns, and a wedge of nine molecule drawings with the share of ink under each.

## 0.13.1 2026-12-10

R-02's diagrams, redrawn in the site's own drawing style. Gil said they didn't match the way the site draws things.

- The five diagrams in R-02 now use the site's lines, type and callouts: hairline leaders that end in a dot beside what they point at, thin numbered balloons, mono labels and 1 px rules. Before, they had thick black balloons, big bold labels and red boxes.
- Filled black now means Gil and outlined means Claude. Red is kept for redlines, revision clouds and the CONFIDENTIAL stamp, as on the rest of the site.
- The small diagrams show at 420 or 560 px wide on a desktop instead of filling the column, and their lettering still grows on a phone.

## 0.13.0 2026-12-09

See better, the first of three playground releases (board V-13, Gil's pick C, in stages). Gil asked for the site to feel like a playful playground, with ways to see the work up close.

- **Detail callout.** Point at a sheet's picture and a round detail shows that spot enlarged, beside a red ring on the picture and a leader, as a detail is called out on a drawing. It is labelled with how much it enlarges the picture as shown, such as "Detail A ×4" (up to ×4, never past the file's own pixels). A click pins it, up to three, lettered A, B and C, and the address keeps them, so a link opens the sheet with the same details. Esc puts the live detail away; a second Esc clears the pins. On a touch screen a tap pins one. Pictures whose files are no bigger than they show get no detail.
- **Full size.** Under each sheet's picture a title block names it, gives the file's size in pixels and has a Full size link. It opens the picture over the whole window, fitted. "1 : 1" (or a double-click, or +) shows the file's own pixels and keeps the point under the cursor in place; drag, the arrow keys or a finger move round it, and Esc or Close goes back. Without JavaScript, or with a Cmd-click, the link opens the file itself. Beside a 3D model the picture's title block is laid out as the model's, and as tall, so their rules stay level.
- **Zone readout.** With a mouse, the zone strips round the sheet light up the row and column under the pointer, and a small tag beside it names the zone, such as "C4", as you would read a zone off a drawing. Faint hairlines run to the edges, but not over the pictures and models. Touch screens don't get it.
- **Numbered parts on narrow screens.** When fewer than half of a 3D model's names fit beside it (a phone, or the Allen brain in a narrow column), each part gets a numbered balloon instead, and a key under the title block lists them by number. Before, a phone showed none or one of the names. The key lists the parts of the layer on show; a part turned away is listed in grey.

## 0.12.2 2026-12-09

A new journal entry, R-02. Gil asked for a post on how he and Claude made a molecular figure for a grant, showing the parts and the progress but not the finished figure, which is still confidential.

- R-02 "Making a molecular figure with Claude": who did what, the kit of parts, how the parts become an Illustrator file, the mistakes each side caught, and five versions in one afternoon. The finished figure is not shown, and the post names no one.
- Its five diagrams are SVGs drawn like the site's sheets, with redline clouds, numbered balloons and a CONFIDENTIAL stamp. Their lettering grows when a picture is shown small, so labels stay about 15 px on a phone and about 28 px on a desktop.

## 0.12.1 2026-12-09

Fixes from three QA rounds on the 3D viewer (visitor, code review and UI/UX), with a fact-check of the model sheets. Gil asked for the QA, with the audience in mind.

- A click or a tap that doesn't move a model leaves it turning. Before, any press on it stopped the turntable and left the drawing view.
- After Plan, dragging a model or pressing an arrow key turns it upright, tipped toward the front. Before, the model rolled about sideways and the arrow keys seemed to do nothing.
- Up and Down tilt a model from the keyboard, as a drag does.
- A tapped part's name goes away when the model turns again or the sheet changes size. Before, it stayed and pointed at whatever had moved under it.
- The cursor's ring goes away when a drag lets go off the model, when the pointer leaves the window, or when the window loses focus. Before, it could stay stuck open.
- After a tab has been hidden, the turntable picks up where it was. Before, it jumped round by the time it had been away.
- A screen reader hears the layer on show and the names of its parts, again when a layer button or a tap changes them, and the model's label says the arrow keys turn and tilt it.
- With Save-Data on, pressing "View in 3D" hands the keyboard focus to the model. Before, the focus was lost.
- With reduced motion the hint says "hover to name", since the ring is off. Before, it said "hover to look inside".
- If the browser drops the drawing context, the model is drawn again. Before, it stayed blank.
- Moving the mouse over a model with one part, such as the trays, draws nothing new (before, 9 to 13 frames a second for nothing), and the part under a still cursor is looked up about 10 times a second, not 60.
- Very large windows draw fewer pixels per CSS pixel rather than run out of GPU memory.
- `npm run model` refuses a model of more than 255 parts, the most the viewer can tell apart, and marks a model for the Colour look only when it has two or more coloured parts.
- M-101's text names every part of its Deep layer, and says leader lines show when you press Pause, where the sheet has room. M-117's model is described as its parts, segmented from the scan, not only its surface. The sea slug and lily pad sheets mention their 3D models, and the lily pad's Murray's law is described as the rule for blood vessels, used here as a design rule.

## 0.12.0 2026-12-08

The 3D brains can be explored and learned from: M-101's model is now the whole Allen mouse brain, peeled a layer at a time, and the part under the cursor or a finger is named. Gil asked for the Allen model, then for a way in, and picked A on board V-11.

- M-101's 3D model is the whole brain from the Allen CCFv3 (2017) meshes: 43 isocortical areas and the regions under and around them, 52 parts, 10.3 × 13.2 × 7.4 mm. Before, it was the cutaway of the picture beside it.
- A Layer row (Outside, Under the neocortex, Deep) peels M-101 from the outside in: first the neocortex goes, showing the fibre tracts and the cortical subplate, then those, showing the cerebral nuclei, the interbrain and the hippocampal formation. Every layer keeps its leader lines.
- Hover over a coloured model (M-101 or M-117), or tap it on a phone, and the part under the cursor or finger is named beside it. While one part is named the other names step aside, and they come back when the cursor leaves.
- Round the cursor, a thin dashed ring moves the parts of the layer on show aside, so you can look one layer down; the parts glide back when it moves on. It stays off on touch screens and with reduced motion.
- The lines between a model's parts are as thin as a fold, so the outline is 2.5 times every line inside it. Before, they were 1.6 times a fold and read nearly as heavy as the outline.
- When a model's names don't all fit beside it, the smallest areas' names go first. Before, all of them went.
- `npm run model` takes `--layers` and `--names` files.

## 0.11.0 2026-12-08

M-101 "Mouse brain atlas model" gets its 3D model, beside its picture, and Turn keeps the angle you dragged to. Gil asked for both.

- M-101 shows the cutaway render and the same cutaway as a 3D model side by side, the model opening in Colour: the outer tissue in soft pinks, a shade apart for each region, the fiber tracts nearly white, the striatum in purple and the ventricles in pale blue. While it stands still, leader lines name the regions that show. The model is built from the Allen CCFv3 region meshes of the render's Blender scene, with the same cut, and it starts looking into the cut, as the render does.
- After you drag a model to look at it, Turn turns it on from that angle, round its vertical axis. Before, Turn first jumped back to the starting view. After a flat view (Plan, Front or Side), Turn still starts from the axonometric.
- Sizes under 20 mm read in tenths of a millimetre, so M-101's brain is 10.4 × 13.2 × 7.4 mm. Before, every size was rounded to whole millimetres, which made it 10 × 13 × 7.
- A sheet can ask for its picture and 3D model side by side with `row: true`. On a tablet a row of two stays side by side.

## 0.10.2 2026-12-08

M-117's row lines up exactly, as Gil asked.

- On a desktop the three title blocks under the coronal cut, the 3D model and the turntable now end on one line, and the rule under their titles is level too, at every width from 1025 to 2560 px. Before, the model's title block ended a few pixels higher than the videos', and its first row was shorter.

## 0.10.1 2026-12-08

M-117 "My own brain" is easier to read: its two videos and its 3D model sit side by side in one row, smaller, instead of filling the sheet one under another. Gil asked for both changes.

- On a desktop the coronal cut, the 3D model and the turntable share one row, all the same height, with the model wider so its labels fit beside it. On a tablet the videos sit side by side with the model under them, and on a phone they stack. The text and title block now start right under the row.
- A 3D model opens in the Colour look when it has coloured parts, as M-117's brain does. Before, every model opened in Lines. A look a visitor picked is still remembered from sheet to sheet, and models without coloured parts still open in Lines.
- On a model with labels, the turning view keeps room at each side for the names, so they show in a smaller frame too. Before, the names were hidden whenever they would have run off the frame.

## 0.10.0 2026-12-08

The 3D viewer draws with line weights, as a technical illustrator does, and M-117 "My own brain" gets its 3D model, coloured by lobe and labelled with leader lines. Gil picked the weights, the new Colour look and fold shadows in Clay from board V-4, the lobe colours from board V-5 and the labels from board V-6.

- The outline round a model is now 2.5 times as heavy as the inside lines and drawn outward with round corners, and steps in depth inside it are a middle weight. Before, every line had the same weight.
- A model made of coloured parts draws the lines between its parts at a middle weight and leaves out the small folds inside each part, so the parts read clearly.
- A new Colour look shows each part in its own colour, as the model gives it, with shadows in the folds, after David Goodsell. It is offered only on models made of coloured parts.
- Clay shades the folds too, so fine relief such as the lily pad's veins reads without a strong light.
- Lines are drawn at 2 pixels a CSS pixel on every screen, so they are smooth on a plain monitor too.
- M-117: the coronal cut plays at the top of the sheet where the still was, then the 3D model of the brain's surface, then the turntable video. The card and link preview show the coronal cut's first frame, the whole brain, and the printed sheet shows it in the video's place.
- M-117's Colour look codes the cortex by lobe: frontal blue, parietal gold, temporal green and occipital coral, with the cingulate gyrus and the insula as groups of their own. Inside a lobe, regions differ in lightness and drift a little in hue, so neighbours tell apart.
- In the Colour look, when the model stands still (a flat view, paused, or after a drag), leader lines name each lobe that shows, as on a technical drawing: a thin ink line over a wider halo in the paper's colour, a dot on the surface and the name level in a column beside the model. The names are spread down the model so the leaders slant and never cross. A sheet too narrow for the names, such as a phone's, shows none.
- `npm run model` reads OBJ files with their colours, such as a 3D Slicer export, and can leave out hidden parts. `--colours` gives parts colours of your own, and `--labels` names groups of parts for the leader lines.

## 0.9.0 2026-12-07

The key plan floats in the corner of the window at full size, so you can read it anywhere on a long sheet. Before, the pinned strip carried a 66 by 28 px copy, too small to read. Gil picked the full size, no corner plan on phones, and showing it with the strip, from a mood board.

- On wide screens, once the header scrolls away, the footer's key plan floats in the bottom-right corner of the window, inside the frame, at the footer's size (154 by 65 px) and with its letters. The strip drops its small plan.
- Its gardens are links with the same tooltips as the footer's. The Tab key and screen readers meet the plan once, in the footer.
- It hides as soon as the foot of the sheet comes into view (Previous and Next on a work sheet, or else the footer), so it never covers those links and there are never two key plans on the screen.
- The page keeps room for it below anything it scrolls to, so it never hides keyboard focus.
- Phones (windows 640 px wide or less) keep the strip's small plan. Like the strip, the corner plan stays off in windows under 30rem tall and on paper.

## 0.8.0 2026-12-07

A pinned title strip, so every point of a long sheet says where you are. Before, the sheet number and key plan were only at the top and the foot of the page. Gil picked design A, always shown on phones, from a mood board.

- Once the header scrolls away, a slim strip pins to the top of the window: the sheet number, a small key plan with your garden hatched, the nav, and on wide screens the sheet's title.
- The sheet number goes back to the top of the sheet, and the small plan jumps to the full key plan in the footer.
- Phones show the sheet number and the small plan. On a touch screen the strip is 61 px tall so its links keep 44 px targets.
- It is opaque paper over a heavy rule and appears without motion. It stays off in windows under 30rem tall and on the printed sheet.
- The page keeps room for the strip above anything it scrolls to, so it never hides a link's target or keyboard focus, and Shift+Tab runs through it in order.

## 0.7.4 2026-12-07

- M-110: the dandelion's "Working with physics" paragraph now ends "This unique airflow stays stable and adds drag, so the seed falls slowly and steadily." Before, it said the ring steadies the seed "by reducing turbulence", which the study that named the separated vortex ring doesn't say. Set in the site's web copy, in the art's own type, after Gil approved a before-and-after board. The original art file is unchanged.

## 0.7.3 2026-12-07

Art slips fixed in the site's web copies, each in the piece's own lettering, after Gil approved a before-and-after board. The original art files are unchanged.

- M-122: the spinal cord section's "ventral" and "dorsal" were swapped. The journal's version has the same slip.
- D-204: "Wax-deficient zone" is now "Wax-vapor zone", colour temperature runs "usually from 1,000 to 10,000", and CnH2n+2 has subscripts. The sheet credits Encyclopaedia Britannica and Wikipedia for the two lines the art quotes.
- D-206: the Henikoff poster (October 2024) says Fred Hutchinson Cancer Center, its name since April 2022, in both places.
- D-208: "Ensure temp reaches the set value".
- M-109: one space after "of", "(Varanus mertensi)" and "0 months". M-111: no comma before "preferentially", and "compared with". M-113: a hyphen in "Inflammation-induced". M-115: "Pre- & Postsynaptic Modulation". M-120: "The paravertebral" and one space after "spine.". M-124: "Cell-to-Cell" and "IL-1β".
- F-410: "Most tiles start from the same round 200 mm panel", and the Hex tile's points sit on a triangular grid, not a honeycomb.
- M-111 adds a one-line correction: the enzyme makes geranyl phosphate and phosphate, not geraniol and pyrophosphate as drawn. M-101 says "Data: Allen Institute".
- D-201, F-401, F-402 and F-403 show the year 2026. Before, they had none.
- T-308 has a new screenshot of Route Map Studio 0.3.0. Before, it showed 0.2.1.

## 0.7.2 2026-12-07

Fixes from three QA rounds (a user test, a developer test and a UI/UX test) and two content-expert fact-checks.

- "On sheet M-123" and the like are now links to those sheets, on all 12 sheets that name another. Before, the numbers were plain text.
- With the browser's text size at 200%, or WCAG's text-spacing override, every page fits a phone from 320 px up. Before, most pages were 3 to 112 px wider than a 320 px phone at 200%, and three sheets at 390 px. Below 20rem, which a phone reaches only with its text made large, side-by-side rows stack and big titles hyphenate.
- Corrected sheet texts, checked against their sources:
  - M-122 says what the figure marks rather than stating its levels as fact.
  - M-113 says the study is in a mouse model of MS.
  - M-124 says "variants in the GBA1 gene".
  - M-112 and M-108 alt texts match the art.
  - D-202 explains that 1,981 litres is a water footprint (rain, irrigation and dilution).
  - F-404 says the ribs are on top of the floor and the tray is designed to print flat.
  - F-410 credits the lacewing veins to Hoffmann et al., PNAS 2018.
  - F-405 and D-203 are more exact.
  - Remesh Studio is at 1.12.0 and Vessel Studio 3D at 1.23.4, and Line Growth's sheet says it reads SVG and writes SVG or DXF.
  - Contact says "you can find me here".
  - About lists the A series.
- The sea slug tray and the jewelry tree link to their MakerWorld pages.
- The build is safer:
  - It copies only the pictures, videos and models the published pages use, and stops if a page points at a draft's file. Before, any content path in a page was copied, Markdown files included.
  - It checks that every link and picture address on every page leads to a file.
  - It refuses GPS location data in XMP and in PNG and WebP pictures, not only in a JPEG's EXIF.
  - A picture name with spaces works.
  - A YAML mistake names its file and line.
  - A date that doesn't exist, such as 2026-02-30, is refused instead of becoming 2 March.
- `npm run dev` answers only on this computer, so drafts don't show to others on the same network. `npm run shrink` also strips XMP.
- The Pages workflow runs lint and the tests before it deploys, and only its deploy job can write to Pages. CI has read-only access. Vitest 4 clears the three dev-tool audit warnings. The 404 page stays out of search results.

## 0.7.1 2026-12-07

- Six more works. Medical: the deep muscles of the neck (M-120), spinal cord stroke and vertebral body ischemia (M-121), and three figures for neuroscience reviews: GLP-1 receptors in the brain (M-122), GLP-1 receptor agonists in Alzheimer's, Parkinson's and MS (M-123), and the pathways of neurodegeneration in Parkinson's disease (M-124). Design: the Super-fruit avocado infographic (D-202), which was a draft.
- The skull base surgery thesis (M-107) also shows its visual abstract.
- Sheets from the same paper now point to each other: M-105, M-115, M-122 and M-123 from the GLP-1 review, and M-119 and M-124 from the Parkinson's review.
- Typos are fixed in the site's copies of the art, in each piece's own lettering: Longissimus and "crucial for stabilizing" on the neck plate; dorsospinal and "R. intersegmental artery" on the spinal cord; Hippocampus and "SPNs" without a stray period on the GLP-1 receptor map; Caspase-3, density and Neuroinflammation on the GLP-1 agonist figure; and "Sample animations", "65-frame storyboard" and "AI-assisted creative workflow" on the visual abstract. The printed and source files are unchanged.
- Super-fruit's numbers now match their sources. Mexico shipped 58% of the world's avocado exports in 2019 (FAO's February 2020 snapshot), not 68%, and the pie is redrawn to match. About a fifth of the deforestation in Michoacán is linked to avocado orchards (Cho et al., 2021), not a third of Mexico's. The art's reference list names those two sources instead of Statista, and "2.6 million hectares" of tree cover lost from 2010 to 2020 is checked against Global Forest Watch.
- A work's credit line now wraps on a phone. Before, a DOI with no hyphen, such as the GLP-1 review's, pushed the page 35 px sideways at 320 px on M-105 and M-115.

## 0.7.0 2026-12-06

A work can show videos.

- Short silent loops sit under a work's picture, two side by side, or one under the other on a phone (video board V-3, option B, layout L1). A video plays by itself while it is on screen and stops when it scrolls away. Its title block has Play and Pause, and a time bar drawn like the block scale bar, one block a second, with a red playhead: click or drag it, or use the arrow keys, to hold the video at any moment.
- With reduced motion a video waits for Play. With Save-Data it waits for a "Play video" button that gives its size. A video is fetched only when it comes near the screen. Without JavaScript the browser's own video controls show.
- My own brain (M-117) has two: a turntable with each region of the cortex in its own colour, and a coronal cut that moves through the brain from front to back, then back to the front.
- `npm run video` turns a video into a loop for a sheet: it crops and shrinks it, takes the sound and the file's metadata out, and writes its poster frame. The turntable came out at 1.76 MB and the coronal cut at 0.48 MB. The build reads each video's length and size from the file, and refuses one over 2.5 MB, over 60 s, with sound, or with a poster of another shape, and says how to fix it.
- The site script is 4.3 KB compressed, up from 3.6 KB, because it now plays the videos.

## 0.6.4 2026-12-06

- The lecture posters sheet (D-206) now says that Michel Goedert's illustrated portrait on the 2026 Helis poster is AI-generated, in the text and in the poster's caption. Before, it said only that the speaker photographs were not my work.

## 0.6.3 2026-12-06

- Three more works, so the Work index goes from 31 sheets to 34: the lecture posters for the Institute for Cell Engineering (D-206), the Science of Candles (D-204) and the NUDI GPP infographic (M-111). They were drafts.
- Typos are fixed in the site's copies of the art, in each piece's own lettering: INSTITUTE on the 2026 Helis poster, Speaker on the Nusse poster, Mountcastle on the Lin and Reinberg posters, Memorial Sloan on the Studer poster, flame, kelvins and Fluorescent on the candles, and LSCC (the lateral semicircular canal, before TSCC) on the cochlear implant drawing. The printed and source files are unchanged. NUDI GPP is shown as it was made in 2022.

## 0.6.2 2026-12-06

- 22 more works, so the Work index goes from 9 sheets to 31. Medical: the skull base surgery thesis animation, cochlear implant surgery, the Mertens' water monitor, dandelion seeds, the LAG3 back cover of Advanced Science, a Nature Neuroscience cover concept, five figures for neuroscience papers, reviews and a talk, and an MRI render of my own brain. Design: the FS Run Club shirt, the scalpel comic, the Dawson lab holiday cards and an ultracentrifuge checklist. Fun: eye line drawings, flame figures, a brain slice render, the Voronoi Studio variations, and the lily pad tray and pattern studies, which were drafts.
- The lily pad tray shows its 3D model, so two sheets now have one. A test now checks that the viewer loads on exactly the sheets whose text names a model, instead of on the sea slug tray alone.

## 0.6.1 2026-12-06

- The footer parks now come out the same, bit for bit, on a Mac and on the machine that builds the live site. Before, the sine, cosine and arctangent behind them could differ in the last digit between the two kinds of chip. That moved a red walk in two parks by 0.1 px, and every page then looked changed, so a check of the live site against a Mac build couldn't tell a real difference from noise.
- Five parks have red walks that moved by at most 0.08 px in the footer, too little to see. The lawns, lake, wall and fountain are unchanged, and the same 24 parks pass every check.

## 0.6.0 2026-12-06

A work can show its 3D model.

- A 3D model under a work's picture, drawn like a set of drawings (3D viewer boards V-1 and V-2):
  - **Lines or Clay.** Lines inks the folds and outlines on the paper, black on white or white on the blueprint. Clay shades the form in soft grey on the white mat. The pick follows you from sheet to sheet.
  - Clay shades smooth, like Shade Smooth with Smooth by Angle in Blender: curves shade as one surface, and edges that fold more than 60°, such as a tray's bed edge, stay crisp. The shading is worked out on the full-detail print before it is simplified, so it follows the print's real curves without blotches.
  - **Plan, Front, Side or Axonometric.** The flat views have red dimensions in millimetres and a block scale bar.
  - The axonometric turns slowly like a turntable, once every 40 seconds. Dragging, a flat view or Pause stops it, and the Left and Right arrow keys turn it 15° at a time.
- The model loads only as it comes into view, from its own file, so pages without a model are unchanged. With Save-Data on it waits for a "View in 3D" button. With reduced motion it stands still until you press Turn.
- The sea slug tray has its model. The lily pad tray (still a draft) has one too, and a new draft, the mushroom penholder (F-406), shows a third.
- `npm run model` turns a printable STL into a small model for the site: 14 to 48 MB STL files come out at 0.75 to 1.05 MB. The build refuses a model over 1.5 MB, or one without its size in millimetres, and says how to fix it.
- The site script is 3.6 KB compressed, up from 1.9 KB, because it now loads the viewer.
- The texts, pictures and models now live in a private repository, brought in as a submodule, so the public repository holds only the code. The build reads the content with a read-only deploy key. The live site looks the same.

## 0.5.3 2026-12-05

- The red walk to your garden now winds along the paths between the gardens and ends beside yours. It used to take the shortest way, which for Tools, the Journal and About meant running the whole bottom wall like a red underline and stopping at the wall below the garden. Over the 24 parks, the share of walking along the wall went from 56 % to 2.6 %, and walks ending on the wall from 72 of 144 to 1.
- Park files are a little bigger with the longer walks (3.3 to 3.6 KB compressed), and the home page is 8.0 KB compressed.

## 0.5.2 2026-12-05

- The key plan's wall now stands wholly outside the park. Its line used to sit on the park's edge, half of it over the path along the wall, which made that path look narrower than the paths between lawns. Now every path looks the same width. The plan is 154 px wide instead of 152 px, to hold the whole wall.

## 0.5.1 2026-12-05

- The key plan's park is calmer: lawns, the lake and the fountain in flat tones. The trees, boat, island, ripples and the lake's deeper middle are gone, because at 152 px they read as noise. The lawns lost their outlines and the wall is thinner.
- The key plan stays full size at every window width. Between about 1025 and 1700 px wide the footer used to squeeze it to 78 to 147 px, and its links fell below 24 px. The footer now keeps two rows of three cells up to 1184 px, and above that the Sheet cell is never narrower than the plan.
- Fixed: in 0.5.0 some outlines were written wrong (0 .24 came out as 0.24), so browsers drew some lawns, the lake and some invisible link areas cut short, and logged errors.
- A tab left open across a release now drops the park it saved and shows one from the new release. Before, it kept drawing the old park under the new styles.
- Each page is about 1.5 KB smaller compressed than in 0.5.0 (home 9.1 to 7.6 KB), and a build takes about 4 seconds less.

## 0.5.0 2026-12-05

The key plan is a park.

- The key plan in the footer is now a small park instead of a floor plan:
  - a gate and a fountain for Home;
  - a lettered garden for Medical, Design, Fun projects, Tools, the Journal and About;
  - a lake in the middle with an island and a boat;
  - trees, and paths of one width.
- The garden you are in is hatched in red, with a red walk to it from the gate. It used to be a hatched room.
- Every reload or visit shows a different park, and it stays the same while you browse. The gardens keep their places and letters, so it still works as a map. Without JavaScript every page shows the same park.
- Every garden is a link with a tooltip, as the rooms were. Each link reaches past its lawn, over half the paths round it and a square about 25 px round its letter, so in the full-size footer every link holds a 24 px square (WCAG 2.2) and a tap anywhere on the plan goes somewhere.
- The printed sheet shows the park you saw, in millimetres, without links.
- The park is made at build time with two of Gil's apps, Voronoi Studio (the cells) and Route Map Studio (the walks), as git submodules. Clone with `--recurse-submodules`. A build takes about 8 seconds longer. Each page carries the park, so it is about 4.6 KB bigger compressed: the home page goes from 4.5 to 9.1 KB.

## 0.4.3 2026-12-05

- The Calibrate button and its bank-card dialog are gone from the footer. The zones and the scale bar on screen use the browser's millimetre, which the footer already calls nominal; printed sheets are true size as before. A calibration saved by an earlier version is ignored.
- The page script is 1.3 KB compressed, down from 2.1 KB.

## 0.4.2 2026-12-05

- The logo in the header is red on white paper, the site's one accent colour, like the draft stamp. On the blueprint it stays white, like the lines on a real blueprint. It used to be black on white.

## 0.4.1 2026-12-05

- The header shows logo 3, Gil's redrawn GiL with arched openings and the C cut as a slot into the right-hand column. It is one colour, black on white and white on the blueprint. It replaces logo 1, whose C sat on a red panel. The tab icon is still logo 2.

## 0.4.0 2026-12-05

Gil's logo, a blueprint dark mode and one tidy set of type sizes.

- The header carries Gil's logo, GiL with a red C, beside the name. It used to be the name alone.
- The browser tab shows logo 2, the bold G in a square ring, redrawn on whole pixels so it stays sharp at 16 px. It replaces the old circle-and-line icon. Phones get a home-screen icon too.
- Dark mode is now a blueprint: white lines on blue, with the red lightened so it stays readable. It used to be near-black grey. Pictures keep their white mats, so the art's colors don't change.
- Every font size is now one of seven named sizes. Small text that was fixed in px (tooltips, the stamp, the section numbers) now grows with your browser's text size, and controls share one size instead of 14 px here and 15 px there.
- The printed sheet's lettering uses the ISO 3098 drafting sizes, measured as capital height, so labels, zones, the title and the sheet number are 1.8, 2.5, 3.5 and 5 mm. Labels no longer run into their values, and long titles drop to 2.5 mm to stay on one line.
- Fixed: a work with a two-line title printed onto a second, almost empty sheet. The plate now shrinks to fit.
- Fixed: between about 1100 and 1500 px wide, the footer's key plan ran past the sheet's frame. It now shrinks to its cell.
- Fixed: with large browser text, the title strips under the cards pushed the home page wider than a phone screen.

## 0.3.0 2026-12-05

Three annotations from real drawing sets: a scale bar, a key plan and a draft stamp.

- A block scale bar under Zones in the footer shows one 50 mm zone in 10 mm blocks, or 20 mm on narrow screens. Calibrate makes it true size. Printed sheets carry a 100 mm reference bar, to check a print came out at actual size.
- A key plan under Sheet in the footer draws the whole site as a small floor plan, with the room you are in hatched in red. Each room links to its section and has a tooltip. Printed sheets carry it beside the title block.
- Drafts carry a red "In preparation" box stamp while writing. The live site never shows it.
- The bar's blocks and the hatch print even with "Background graphics" off, and follow dark mode and forced colors.
- The About legend explains the scale bar and the key plan.

## 0.2.0 2026-12-05

Zone marks in real millimetres, on all four edges, as on an ISO 5457 drawing sheet.

- The zone marks are now 50 mm fields counted out from a centring mark in the middle of each edge, numbered along the top and bottom and lettered down both sides. Phones show the top and right edges only.
- Calibrate, in the footer title block, makes the zones true 50 mm on your screen with a bank card, or a ruler on a narrow screen. It is saved for that screen and zoom level.
- Printing gives a true-size A3 landscape sheet with a frame, zone band, centring marks and a title block on every page. A work prints as one drawing, the plate beside its notes; journal pictures sit in a row.
- One small script (1.9 KB compressed) draws the screen zones and runs the dialog. Pages still read fully without it.
- The About legend explains the zone marks and Calibrate.

## 0.1.0 2026-12-05

First version of the site, laid out as a drawing set.

- Eight works on numbered sheets (M-100 medical, D-200 design, F-400 fun), each with a big plate, a title block and notes.
- A Tools sheet with eight apps, their versions and links to their code.
- A journal numbered as a revision log, with the first entry on how the site was designed.
- About and Contact pages, and a page for addresses that don't exist.
- Light and dark mode, tooltips on every header link, filter and contact link, and Esc to hide them.
- Works at any width from 320 px phones to wide screens, with no JavaScript needed.
- Posting is one folder with a text file and pictures. Drafts show only while writing.
- The build refuses pictures that are too big, have no description, are HEIC or carry GPS location. `npm run shrink` fixes phone photos.
