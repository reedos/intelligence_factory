# Hardware audit fixes: co-packaged optics, level 7 (10/30/2026)

Reed approved fixing the drawings the 10/30/2026 hardware audit found off against public sources ("Yes, let's go ahead
and fix these"). This note covers the co-packaged optics level (level 7): the default NVIDIA-style package (micro-rings,
Quantum-X Photonics) and the Broadcom-style alternative (Mach-Zehnder, TH5-Bailly class), plus one caption on the
campus line-terminal cutaway (level 1, data layer) that the audit filed with them. The audit's rows are in
`if_unreal/Docs/audit/cpo_coherent.md` (Table A, B and row D4); the coherent module (Table C) and the line terminal's
pluggables (D5, D6) belong to another pass.

All sources accessed 10/30/2026. Where this note says "read from", the proportion was read from a published image by
eye and by pixel ratios, scaled on the switch die; such readings carry about ±15% from perspective. NVIDIA's and
Broadcom's PDF decks were read as the slide images ServeTheHome publishes from the same decks (the PDFs download
rather than display).

## Sources

| Id | Source | Where |
|---|---|---|
| `nvidia-cpo-industry-collaboration-blog` | NVIDIA, "How Industry Collaboration Fosters NVIDIA Co-Packaged Optics", 08/26/2025, https://developer.nvidia.com/blog/how-industry-collaboration-fosters-nvidia-co-packaged-optics/ (figure 1: https://developer-blogs.nvidia.com/wp-content/uploads/2025/08/CPO-blog-2-png.webp) | Figure 1, "Quantum-X Photonics switch with co-packaged optical sub-assemblies" (photo); Quantum-X section ("socket-based design for modular connectivity"; "Wafer-level integration of micro-lenses"); Spectrum-X section (32 engines, 16 + 16 lanes, 3.2 Tb/s each) |
| `nvidia-cpo-hotchips-2025` | NVIDIA (G. Shainer), Hot Chips 2025, "Co-Packaged Silicon Photonics Switches for Gigawatt AI Factories", https://hc2025.hotchips.org/assets/program/conference/day2/HC25_NVIDIA_Shainer_v4.pdf; slide images: https://www.servethehome.com/nvidia-co-packaged-optics-with-silcion-photonics-for-switching-and-spectrum-xgs-scale-across/ | Slide 13: render of the Quantum-X package. Slide 14: "COUPE uLens with surface coupling", "Optical Sub-Assembly", "External Laser Source Module", "Interposer" |
| `broadcom-hotchips-2024` (new) | Broadcom (M. Mehta), Hot Chips 2024, https://hc2024.hotchips.org/assets/program/conference/day1/61_HC2024.Broadcom.ManishMehta.v2-NO-VIDEO.pdf; slide images: https://www.servethehome.com/broadcom-ai-compute-asic-with-optical-attach-detailed-at-hot-chips-2024/ | Slide 7, "CPO Schematic": package photo; "Pluggable Laser Modules x 16 (field serviceable)". Slide 12: TH5-Bailly system photo. Slide 13, "TH5-Bailly: SiPh PIC + 7nm CMOS EIC + FOWLP": cross-section with TMV. Slide 11: Humboldt (first generation) with TSVs |
| `naddod-elsfp-datasheet` (new) | NADDOD, ELSFP-MT12-8L data sheet (OIF-ELSFP compliant), https://resource.naddod.com/files/2026-09-03/elsfp-mt12-8l-datasheet-018021.pdf | Dimensions figure: 22.58 mm wide, about 100 mm body, as read by the audit (the PDF's pages are images; this pass could not extract its text, so the width and length are the audit's reading). A third-party module: NVIDIA's own ELS dimensions are not published |
| `ciena-6500-rls-datasheet`, `mapyourtech-psd-parity-zr` | Already cited by the line-terminal card | CMD64: "2RU 75GHz ... up to 64 channels"; an 800ZR carrier "sits in a 150 GHz slot" |

## How NVIDIA's package was read

The photo (blog figure 1, left package) is rotated about 11° and seen slightly from below. De-rotated about the switch
die's center and scaled on the die (drawn 24 mm), the six subassembly lids sit at about (-1.6, -2.4), (1.1, -3.0),
(3.2, -0.7), (2.3, 2.0), (-0.2, 2.8) and (-2.5, 0.5) cm. Averaging each with the half-turn image of its opposite gives
(-1.9, -2.2), (0.6, -2.9) and (2.9, -0.6) and their negatives: a 180° pinwheel. Two opposite sides hold two
subassemblies each, one abutting the chip's substrate and offset toward a corner, the other standing about 0.6 cm
further out, beside it, past the end of the next side's subassembly; the other two sides hold one each, abutting and
offset the other way. Each bracket is about 2.55 × 1.9 cm with its mounting ears, about 1.05 die widths long. The chip's
own (teal) substrate is about 1.1 die widths. The Hot Chips 2025 render agrees: one subassembly on a side offset toward
one corner, the opposite side's toward the other, two on each of the other sides; three near-square engines in each
subassembly's window, each about 0.2 of the die's width, together about 0.65 of it.

The drawn positions (`side-geometry.js` `SUBS`) are that reading snapped so the brackets touch without overlapping:
bracket 2.5 × 1.3 cm, chip substrate 2.7 cm square, four brackets against the substrate (center radius 2.0 cm), two
past the neighbouring bracket's end (center radius 2.53 cm), offsets -1.94, 0.63 and -0.59 cm along their sides. A test
checks the half-turn symmetry, that no bracket is a mirror image of another, that none overlap, that four touch the
substrate, the bracket length (0.95-1.15 die widths) and the engine width (0.15-0.25 die widths).

## Changes

| # | Audit row | Was | Now | Source |
|---|---|---|---|---|
| 1 | D4 (L1 line terminal) | Caption "64-CH MUX / DEMUX" on a 64-port mux carrying 800ZR waves, while the card says an 800G wave needs about 150 GHz, "so 32 per fiber, not 64" | A 2RU mux with 32 channel ports at 150 GHz, captioned "32 × 150 GHz MUX"; the jumpers land on every fourth port. Card: the CMD64 row is relabeled "Fixed mux for 400G-class waves, e.g. Ciena CMD64" and a row "Mux/demux drawn, for 800G waves" (assumed) is added; the `dwdm-terminal-rack` assumption says so | `ciena-6500-rls-datasheet`, `mapyourtech-psd-parity-zr` (the card's own) |
| 2 | A19 | L7 intro: the six groups of three "following NVIDIA’s published Quantum-X and Spectrum-X Photonics switches" | "in the pinwheel NVIDIA’s Quantum-X Photonics package shows (Spectrum-X Photonics packages its optics differently, as 32 engines of 3.2 Tb/s)"; data intro likewise | `nvidia-cpo-industry-collaboration-blog`, Spectrum-X section |
| 3 | A12 | Mirror-symmetric: pairs at ±1.75 cm on two sides, singles centered on the others | 180° pinwheel as read above (`SUBS`, `osaRect`) | blog figure 1; HC25 slide 13 |
| 4 | A13 | Retainers 1.0 cm (0.42 die widths) from the die edge, all at one radius (3.35 cm) | Four brackets against the chip's 2.7 cm substrate (1.5 mm from the die edge); two stand out past a neighbour's end; engines at 2.0 or 2.53 cm | blog figure 1 |
| 5 | A14 | Bracket 3.5 cm (1.46 die widths); engine 1.35 × 0.95 cm (0.56 × 0.40 of the die), pitch 1.12 cm | Bracket 2.5 cm (1.04 die widths); engine 0.62 × 0.465 cm (0.26 × 0.19 of the die), pitch 0.56 cm. The engine detail keeps its drawn size, so it is now drawn 5.4×, not 2.5× (`RING_DETAIL`) | HC25 slide 13; blog figure 1 |
| 6 | A11 | One 9.0 × 9.0 cm "Shared silicon interposer" under the chip and all 18 engines (8,100 mm² of silicon) | The switch chip on its own 2.7 cm substrate (`Switch ASIC substrate`); a socket interposer under each subassembly (its footprint plus a 1.4 mm margin outward with a row of pads). Data and Power x-ray these instead | HC25 slide 14 ("Interposer" under one subassembly); blog ("socket-based design") |
| 7 | A10 | Edge coupling: a V-groove fiber array epoxied to the photonic die's edge; edge couplers at the die edge | Surface coupling: the electronic die stops short of the fiber end (frame x 470 → 405 of 512), leaving a strip with a grating coupler per fiber, a micro-lens array over them and a clear fiber block on top; fibers leave the block level. In the detail, light turns down through the lens; photodiodes and their TIAs move to frame x 370. Package-edge MT connectors narrowed from 9 to 5 mm to fit the new 5.6 mm engine pitch; fiber pitch in the block 0.24 mm | HC25 slide 14 ("COUPE uLens with surface coupling"); blog ("micro-lenses") |
| 8 | A6, item 5 of the summary | External laser sources as 24 × 10 × 6 mm stubs | Five long pluggables, 100 × 22.58 mm (height 10 mm, representative), laser exit facing the package, body running out to a front-panel bezel, pull tab and label outside it, a host connector under the inner end; 25.5 mm apart. Counts kept: 5 per package, 32 transmit lanes each, 18 per switch | HC25 slide 14 (a long module with a pull tab); `naddod-elsfp-datasheet` for the ELSFP class's width and length |
| 9 | A8 | Detail rings about 10× oversize, not said | Detail caption "rings drawn larger"; the rings card and the level's scope text say they are drawn larger than their true tens of microns | the site's SemiAnalysis row (`semianalysis-cpo-newsletter`) |
| 10 | B5 | Two radial tiles at the middle of each side (t = ±0.65 cm) | Four corner pods of two, past the die's corners (t = ±1.85 and ±2.95 cm), each pod's tiles facing the nearer cable side (±x), electrical end toward the chip | HC24 slide 7 (package photo); slide 12 (cables leave the package's two sides) |
| 11 | B6 | Electronic die on top of the photonic die's electrical end, TSVs through the photonic die; caption "TSVs under the electronic chip" | Photonic die on top, flip-chipped onto a fan-out layer of mold compound that embeds the electronic die; through-mold vias in the mold beside it (detail: two columns of eight). The exploded detail draws the fan-out layer 0.95 cm below the photonic die; the electrical flows enter the electronic die and rise through bumps to the photonic die's underside. Caption "Through-mold vias beside it · representative" | HC24 slide 13; slide 11 for the first generation's TSVs |
| 12 | B4 | Five shared laser modules, "four used", "count illustrative" | Sixteen pluggable laser modules in two rows of eight, one column per tile, one module per laser fiber; finned, with a pull loop. Their size (55 × 13 × 8 mm) is representative | HC24 slide 7 ("Pluggable Laser Modules x 16 (field serviceable)") |

Package traces in the Broadcom-style view now fan from the die's facing edge, near its corner, to each corner tile
(the same tapered bus the ring engines use), because the tiles sit past the die's corners. The 10/02/2026 rule that
the Bailly bus runs straight and perpendicular held only while tiles faced the die; its test is replaced by one that
checks the bus leaves the die edge inside the die and keeps lane order (`side-geometry.test.ts`).

Cards and evidence: `data.js` gains `nvOsaLayout`, `nvSocket`, `nvLens`, `elsForm`, `baillyPods`, `baillyStack` and
`baillyPls` rows; the engine, laser, fiber-out and Broadcom-style cards say what is now drawn; the layout rows read
"arrangement from NVIDIA’s images; sizes representative". `evidence.js` `cpo-package-layout`, `cpo-bailly-layout` and
`dwdm-terminal-rack` are rewritten to match. `sources.js` adds `broadcom-hotchips-2024` and `naddod-elsfp-datasheet`.

## Framing

The overview's hand-placed cameras were framed for the 24 mm laser stubs, and the 100 mm modules ran off the right
edge. The level now fits its views to what they show, at any canvas shape, with the stage's own fitting
(`housing-frame.js`): the overview fits each package's whole drawing (hardware, engine detail, laser modules out to
their pull tabs, the captions in front) through `built.housingBounds`, per package, as the module and link levels do;
the "Package" inspection view, the laser-module pins (`els`, `mzm-laser`) and the landscape cards' whole-package
views (`today`, `next`) are fitted boxes over the package and its modules. Each keeps its old viewing direction.

## What stays representative, and why

- Absolute sizes: NVIDIA and Broadcom publish no dimensioned drawing. The switch die stays 24 mm square; everything in
  the NVIDIA-style package is scaled from it by the proportions above.
- The chip's substrate border (1.1 die widths), the bracket depth (1.3 cm), the socket interposers' pad rows, the open
  retainers (NVIDIA's subassemblies are closed under a metal lid), the lens and fiber-block shapes, the MT-style
  package-edge connectors.
- The ELS height and shell detail; the Broadcom laser modules' size; which laser module feeds which engine.
- Broadcom's pod and tile sizes, the through-mold vias' count, pitch and size, the package traces' fan.

## Left open

| Row | Item | Why | Plan |
|---|---|---|---|
| A15 | Switch die aspect about 1.15 : 1 | Optional in the audit; NVIDIA's die size is not published | Make the die 26 × 22.6 mm if wanted; the taps and the tested 26 × 33 mm field limit allow it |
| A16 | A lid-on state for the subassemblies, three round cables out of one long side | A presentation feature, not a correction | A toggle that shows a closed lid and three cable exits per subassembly |
| A21 | ELS power drawn as 5 W | Not public for NVIDIA; a third-party 8-laser ELSFP lists under 8.5 W | Consider 8 W as an assumption citing `naddod-elsfp-datasheet`; it moves only the level's heat streams |
| B8 | Broadcom's lid with a window over the die | Optional in the audit | A cross-shaped stiffener with a window, its arms between the pods |
| D5, D6 | The line terminal's pluggables: 19 mm wide, blue tabs | Belong with the coherent module's fixes | Use the OSFP section and white tabs, matching level 8 |
| ELSFP | The ELSFP width and length are the audit's reading of the NADDOD PDF | Its pages are images; this pass could not extract them | Re-read the OIF ELSFP implementation agreement's mechanical section when a PDF reader is available |

## Assets and tests

- Regenerated: `tools/blender/link-layout.json` (`node tools/blender/export-cpo-layout.mjs`),
  `public/models/cpo-hardware.glb` and `tools/blender/cpo-hardware.blend` (`build-cpo.py`, then
  `npm run models:compress` on the GLB; cache key `?v=27`).
- Tests changed: `side-geometry.test.ts` (new pinwheel test; the cw fiber's end, the through-mold vias, the corner pods
  and 16 modules, the per-engine entry radius, the fanned Broadcom bus, laser-module distance by `elsZ`);
  `cpo-variants.test.ts` (detail scale from `RING_DETAIL`; socket interposer, chip substrate, micro-lens and mold
  materials; the Broadcom electronic chip's pin below its photonic die; flows over the ring's fiber strip and through
  Broadcom's bumps); `side-hardware-blender.test.ts` (the x-ray now on the chip substrate and socket interposers; the
  shared-interposer test replaced by one for the substrate and six sockets); `site-peer-ribbons.test.ts` (laser fiber
  end at the fiber block).
- Before and after pictures: `if_unreal/Docs/audit/shots/cpo/{before,after}/` (same file names).

## Correction, 12/13/2026: row 10 (B5) was a misreading

Row 10 above moved the Broadcom-style engines into four corner pods. That was wrong. Slide 7's package photo is
taken corner-on, so its four clear covers stand at the corners of the picture, but the lid's mounting holes are the
ones at the package's corners; each cover lies off an edge of the die window, over two engines that face the die.
Slide 12's system photo shows the same thing from above: the covers form a plus round the die.

Reed caught it on 12/13/2026 ("The structure of the light engines oriented around the switch ASIC for MZM style
does not make any sense"), with two Broadcom photos. Drawn since then:

- Eight engines, two off each edge of the switch die, each facing it (`side-geometry.js` `BAILLY`, `baillyTiles`).
  The package traces run straight from the die's facing edge to each tile.
- The package's lid after Broadcom's TH5-Bailly photo: a nickel-plated plate with a window over the die, a mounting
  lobe to each corner and a clear cover over each side's two engines (`BAILLY_LID`, `cpo-mzm-parts.py`). The outline
  is Broadcom's; sizes, screws and finish are representative, and no maker's mark or code is drawn.
- Every engine's fibers go somewhere: one cable from its connector, out through its cover's outer wall, along the
  substrate rim under clamps and over the laser cage to its block of 16 duplex LC ports at the front panel. Its two
  laser fibers ride beside that cable from its two laser modules into the same connector. Before, the ribbons on
  the side away from the front panel ended in mid-air. The routes, clamps and port allocation are representative.
- The NVIDIA-style package got the same treatment on the same day: each engine's ribbons end at a connector on its
  subassembly, and one thin cable runs from there in a flat clamped bundle to two MPO ports under the laser modules,
  which now lie on a deck over the cables (36 of the switch's 144 ports drawn).

Two more fixes the same evening, after Reed looked at the stills:

- "Why are they going to the corners of the die? Makes no sense." Each tile's bus of package traces had been squeezed
  to a third of its width and pulled to a point 0.2 cm from the die's corner, because the taps were still spread for
  tiles that stood past the corners. Each bus now leaves the die edge straight across from its tile, at full width
  (`baillyLayout` sets `tMax` so `tapOn` keeps each tile's own offset; `side-geometry.test.ts` checks it).
- "These covers don't look good at all." The covers were thin milky walls round an all but invisible pane and read as
  plastic tubs. Each is now one block of acrylic hollowed out underneath: frosted walls and a frosted border round a
  clear window in its top plate (`cover_body` in `cpo-mzm-parts.py`), drawn on desktop with a material that passes
  light (three.js transmission), so what stands behind a wall shows blurred through it. Phones keep the flat look.

And two more after that:

- "Can we make the light engines look more like real silicon? The ones that are surrounding the switch. The standalone
  one for closeup we can maintain the look that shows it's constituent components." The eight packaged tiles now show
  the photonic die's bare silicon back (it is flip-chipped face down), with the same values the NVIDIA-style engines
  took earlier that day: polished silicon's reflectance at 650 / 550 / 450 nm, metal 1, roughness 0.3, no picture
  (`side-cpo-blender.js` `DIE_BACKS`). The lifted-out tile keeps its drawn circuits.
- "The fibers coming from the light engines also appear to be directly passing through the metal?" They ran through
  the cover's solid wall. Each cover's outer wall now has a slot for each tile's cable and its two laser fibers, open
  at the bottom with a round top (`BAILLY_LID.cover.slot`, cut in `cpo-mzm-parts.py`); a test checks that the cable
  and fibers clear it. The slots' size is representative. The NVIDIA-style ribbons pass under each lid's thin outer
  bar, as NVIDIA's package photo shows, and were left as they are.

Not drawn: Broadcom's later TH6-Davisson package.
