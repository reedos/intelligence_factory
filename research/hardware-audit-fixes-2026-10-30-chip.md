# Hardware audit fixes: the GPU package (10/30/2026)

Reed approved fixing the hardware drawings where the 10/30/2026 audit found them off against public sources ("Yes,
let's go ahead and fix these"). This note covers the "chip" area: the GPU package at the package level (scene 5) in all
four accelerator scenarios (GB200 default, GB300, Vera Rubin, H100 SXM5), and the same package as the tray level draws
it. The audit table is `C:\Users\reedo\projects\if_unreal\Docs\audit\chip.md`. The superchip board layout (Grace and GPU
placement, Grace's LPDDR5X count) is the compute area's and is not touched here.

Every source below was opened on 10/30/2026 unless marked. "Photo" means I measured or read a published photo myself;
those readings are approximate. Before and after pictures: `C:\Users\reedo\projects\if_unreal\Docs\audit\shots\chip\`
(`before_*` from `main`, `after_*` from this branch, same views: `5.power`, `5.power.dies`, `5.power.hbm`,
`5.heat.tim`, `5.data` and the tray's `4.power.gpu`, for each accelerator).

## Changes

| # | Item | Old | New | Source (where in it) |
|---|---|---|---|---|
| 1 | B200 HBM3E footprint | 10.6 × 10.0 mm, cited to Micron's brief | 10 × 11 mm, the long side away from the die; card row "Stack footprint: 10 × 11 mm, SK hynix" | ServeTheHome, "SK hynix HBM Packaging at Hot Chips 2026" (8/23/2026), https://www.servethehome.com/sk-hynix-hbm-packaging-at-hot-chips-2026/: "Package size grows too, from a 10×11 mm base to a 12.4×11 mm footprint on HBM4" (the slide spans HBM2E to HBM3E, so the base is SK hynix's pre-HBM4 package). SK hynix is B200's supplier: TechInsights, "NVIDIA Blackwell B200: High-Performance Interconnect and Packaging Analysis" (3/5/2025), https://www.techinsights.com/blog/nvidia-blackwell-b200-high-performance-interconnect-and-packaging-analysis (body: eight HBM3E stacks from SK hynix) |
| 2 | B300 HBM3E footprint | 10.6 × 10.0 mm | 11 × 11 mm; card row "11 × 11 mm, Micron" (Spec) | Micron, HBM3E product brief, https://assets.micron.com/adobe/assets/urn:aaid:aem:b710d8f2-7f66-44c1-a234-456e2b986347/original/as/hbm3e-product-brief.pdf (package "11mm x 11mm x 0.72mm"; confirmed through a search of micron.net's copy, the PDF itself is WAF-blocked, as the site's register notes). Micron is on the HGX B300: TechInsights, "High Bandwidth Memory in NVIDIA HGX B300: Examining the Micron HBM3E Package" (8/19/2026), https://techinsights.com/blog/high-bandwidth-memory-package-NVIDIA-HGX-B300 ("12 stacked (12Hi) 24 Gb DRAM dies") |
| 3 | The dies card's size label | "dies 26 × 33 mm, the reticle limit; stacks ≈11 × 10 mm" (one row for every part) | Split: "Die size, as drawn" in the dies card, "Stack footprint" per part in the HBM card | as rows 1, 2, 7 |
| 4 | Blackwell and Rubin die size vs the heat card | Each die 26 × 33 mm (858 mm², the full reticle field): 17.2 cm² drawn against the card's "≈16 cm²" | Each die 25.5 × 32 mm (816 mm²): 16.3 cm² drawn, the card's 16 cm² unchanged, so the heat-flux figures do not move | WCCFTech, NV-HBI deep dive (the card's own source, `wccftech-nv-hbi`): ">1600mm2" for the pair; the reticle field 26 × 33 mm. AnandTech's "over 800mm2" each was seen only via search (the page redirects) and is not cited on the site |
| 5 | Lid evidence (`thermal-stack-layers`) | "No public source found states whether the Blackwell or Rubin packages carry a lid" | Rewritten: HGX B200 lidded, GB200 display board bare in a stiffener frame, Rubin lidded, B300 not found; the heat card's text and its Lid row per part (Reported, with refs) | ServeTheHome, "New Shots of the NVIDIA HGX B200" (11/10/2024), https://www.servethehome.com/new-shots-of-the-nvidia-hgx-b200-astera-labs/ (photo "NVIDIA HGX B200 Baseboard 4x GPUs and NVLink Switches", uploaded 6/2024: a lid with the NVIDIA logo and name on every GPU). ServeTheHome GTC 2024 photo, https://www.servethehome.com/wp-content/uploads/2024/03/NVIDIA-Grace-Blackwell-GB100-GB200.jpg (two B200s bare, each in a stiffener frame). Tom's Hardware, "Nvidia reveals Vera Rubin Superchip for the first time…" (10/29/2025), https://www.tomshardware.com/pc-components/gpus/nvidia-reveals-vera-rubin-superchip-for-the-first-time-incredibly-compact-board-features-88-core-vera-cpu-two-rubin-gpus-and-8-socamm-modules ("two Rubin GPUs covered with two large rectangular aluminum heat spreaders") |
| 6 | Markings | Product name ("B200", "B300", "Rubin", "H100") etched on the substrate margin; "HBM3e", "HBM3", "HBM4" printed on every stack top | Substrate and stack tops bare. H100: "NVIDIA" and "GH100-885K-A1" laser-marked on the die backside, along the die's long side. B200 and Rubin: "NVIDIA" on the lid (shown with the lid, in the heat layer). B300: plain. Dies card row "Marking, as drawn" per part; new evidence `package-marking-drawing` | ServeTheHome GH100 close-up, https://www.servethehome.com/wp-content/uploads/2023/05/NVIDIA-GH100.jpeg (die reads "NVIDIA", "T TW 2312A1", "U1M509.M09", "GH100-885K-A1"; HBM tops bare). HGX B200 photo (row 5). Rubin photo in Tom's Hardware (row 5): each lid shows the NVIDIA logo and name, "T TW 2538" ("packaged in Taiwan on the 38th week of 2025") and a lot line "U9C643.07V". TechInsights, "NVIDIA Blackwell B200 Processor Floorplan Analysis" (5/15/2025), https://www.techinsights.com/blog/nvidia-blackwell-b200-processor-floorplan-analysis ("The GB100-886N-A1 package was removed from a NVIDIA HGX B200 accelerator cluster") |
| 7 | Rubin HBM4 footprint | 10.6 × 10.0 mm (shared with HBM3E) | 11 × 12.4 mm (12.4 mm away from the die); stacks moved out to keep a 1 mm gap | ServeTheHome Hot Chips 2026 (row 1): "12.4×11 mm footprint on HBM4". The same article also gives "a 12.8×11 mm part"; the brief named 12.4 × 11. The long side's direction: NVIDIA's package render (row 9) and its superchip render both show the stacks longer away from the die |
| 8 | Rubin I/O dies | None | Two I/O dies, 8 × 30 mm, 1.2 mm beyond each compute die's outer edge, on their own silicon bridge, with compute-to-I/O lanes in the data layer; the NVLink lanes now start at the I/O dies. Dies card row "I/O dies, as drawn" (Assumed, new evidence `rubin-io-dies`) | NVIDIA, "Inside NVIDIA Rubin GPU Architecture" (7/21/2026), https://developer.nvidia.com/blog/inside-nvidia-rubin-gpu-architecture-powering-the-era-of-agentic-ai/, Figure 2 (chip diagram: NVLink-C2C at one outer die edge, NVLink 6 and PCIe Gen 6 at the other, each behind an NV-HBI block). Tom's Hardware 10/29/2025 (row 5): "one or two I/O chiplets". Conflict: NVIDIA's text counts only "reticle limited compute dies", and WCCFTech (7/21/2026, as the audit read it; not re-opened here) puts the I/O inside the compute dies, so the count, size and position stay "as reported" |
| 9 | Rubin arrangement | Blackwell's, "carried over, assumed" | Kept, now sourced: NVIDIA's package render (the blog's header image, https://developer-blogs.nvidia.com/wp-content/uploads/2026/07/nvidia-rubin-gpu-1024x576.png) shows the two dies side by side with four HBM4 stacks above and four below | NVIDIA blog (row 8) |
| 10 | Rubin lid | Translucent 72 × 70 mm lid, "may ship bare-die" | Rectangular 95 × 81 mm lid, about 8.1 × 9.5 cm (portrait) on the board | Tom's Hardware photo (row 5), https://cdn.mos.cms.futurecdn.net/iW8XU6BHtKpxAmtGpNNbf.jpg, measured against the SOCAMM2 modules beside Vera in the same photo: modules about 185 px long at about 30 px pitch, lids about 167 × 195 px, so about 2.06 px/mm and a lid of about 81 × 95 mm (±5%). The same scale gives Vera's frame about 73 × 75 mm, close to the 75 × 77 mm the tray already draws. Scale bar: Wikipedia, "CAMM (memory module)", https://en.wikipedia.org/wiki/CAMM_(memory_module) (SOCAMM2 "approximately 90mm long, 14mm wide") |
| 11 | Rubin substrate, stiffener, interposer, ball grid | 8.4 × 8.4 cm substrate, 8.2 cm ring, 6.2 × 5.9 cm interposer, 3 mm ball pitch | Substrate 9.8 × 8.4 cm under the lid, ring 9.6 × 8.2 cm, interposer 7.6 × 6.4 cm (the drawn silicon plus about 2.5 mm), ball pitch 3.2 mm so the outer ball row stays outside the interposer and the NVLink lanes still step outward; capacitor clusters and fiducials moved into the wider ring opening | Derived from rows 7, 8, 10; representative. The chip level's view label reads "12 cm view" for Rubin (board = substrate + 2.4 cm) |
| 12 | Rubin on the tray | The package in the same frame as Blackwell's: dies across the board, HBM at front and back | Turned a quarter (`tray.turn` in `gpu-package.js`): dies along the board, HBM4 at its sides, the I/O dies at front and back, the substrate portrait (8.4 × 9.8 cm) under the existing 8.8 × 10 cm cold plates | NVIDIA's superchip render in the Tom's Hardware article (https://cdn.mos.cms.futurecdn.net/uR2ctyhUJbAGKo76rLZdo6.png: dies along the board, four HBM4 stacks on each side) and the photo's portrait lids (row 10) |
| 13 | Stale comment | `engine.ts`: Rubin "stack count not yet published" | "eight 12-high stacks (Wccftech; NVIDIA's package render shows eight)" | WCCFTech, https://wccftech.com/nvidia-rubin-gpu-architecture/ (already the site's `wccftech-rubin-gpu-architecture`); NVIDIA render (row 9) |

New source records in `src/sources.js`: `sth-skhynix-hbm-hc2026`, `techinsights-hgx-b300-hbm`, `techinsights-b200-floorplan`,
`sth-gh100-closeup`, `sth-hgx-b200-shots`, `sth-gb200-board-photo`, `tomshardware-vera-rubin-superchip`,
`wikipedia-camm-socamm2`; `nvidia-rubin-gpu-architecture-blog` re-read (published 7/21/2026 added). New assumptions in
`src/evidence.js`: `rubin-io-dies`, `package-marking-drawing`; rewritten: `thermal-stack-layers`, `gpu-package-geometry`,
`hbm-stack-drawing`.

## Kept, and why

- **B200 and B300 interposer (6.2 × 5.9 cm) and substrate (8.4 cm square).** The audit's two estimates point smaller:
  TSMC's eight-stack CoWoS of 2024 at 3.3 to 3.5 reticles (about 2,830 to 3,000 mm² against 3,658 mm² drawn) and a GTC
  2024 photo ratio putting B200 at 1.32 to 1.37 times H100 (about 73 to 79 mm against 84 mm). Neither measures this part:
  the reticle figure is TSMC's capability for its generation, not NVIDIA's chosen size, and the photo ratio uses an
  uncorrected perspective and the site's own unverified 55 × 58 mm H100. TechInsights' B200 packaging page gives no
  dimension, and searches for a teardown with B200 package or interposer sizes found none. Tom's Hardware calls Rubin's
  lid "about the same size as the heatspreader of Blackwell processors", and the photo scale above puts Rubin's lid near
  81 × 95 mm, which, if Tom's is right, argues against shrinking B200 to 73 mm. So the drawing stays representative and
  says so (`gpu-package-geometry`). With the dies at 25.5 × 32 mm (row 4) the drawn silicon, two dies and eight stacks,
  is about 2,510 mm², so a 3.3 to 3.5 reticle interposer would hold it; if a dimensioned source turns up, the descriptor's
  `interposer` and `substrate` are the only numbers to change (the board, view label and ball grid follow).
- **H100's HBM3 at 10.6 × 10 mm.** Within 4% of SK hynix's 10 × 11 mm base, as the audit found; changing it would move
  the DGX H100 tray's Blender asset for a 0.4 mm difference. The card row now cites SK hynix and states both numbers.
- **Die counts, stack counts, capacities, layer counts, CoWoS-S versus CoWoS-L, H100's 814 mm² die** match the sources
  and are unchanged.
- **The Rubin die size** stays Blackwell's (evidence `rubin-die-area`; Hardware Cooling's "around 800 mm²", as the audit
  read it at https://www.hwcooling.net/en/nvidia-unveils-its-most-powerful-gpu-yet-3nm-rubin-for-ai/, fits it).

## Left representative or open

- **I/O die count, size and position** (row 8): reported, not confirmed by NVIDIA; drawn 8 × 30 mm. NVIDIA's chip
  diagram shows NVLink at one end and NVLink-C2C at the other; the drawing runs NVLink lanes from both I/O dies, half
  each, as it did from both compute dies before.
- **Rubin's lid size** (row 10) is a photo measurement with a scale bar from a different source; ±5%.
- **Date, lot and trace lines** on real parts ("T TW 2312A1", "U1M509.M09", "T TW 2538", "U9C643.07V") belong to one
  unit and are not drawn. The NVIDIA logo is printed as the plain word, the site's no-logo rule.
- **No public photo found** of a B200 die backside (dies plain) or of a B300 lid's marking (plain), and TechInsights does
  not show where "GB100-886N-A1" is marked, so that code is not printed.
- **Tray-level names.** The tray still etches "B200", "B300", "Rubin" and "H100" on each package's substrate margin as a
  reader's label (the tray audit kept them, `tray.md`); `package-marking-drawing` says so. If they should go, the change
  is in `tray.js` and `tray-rubin.js` (the compute area's files).
- **Rubin's lid at tray range** and **Vera's package** (NVIDIA: one monolithic compute die; ServeTheHome, "NVIDIA Vera CPU
  at Hot Chips 2026" (8/24/2026), https://www.servethehome.com/nvidia-vera-cpu-at-hot-chips-2026/: six dies in all, memory
  and I/O on their own chiplets, all on one interposer; NVIDIA's photo shows Vera bare in a stiffener frame, marked
  "NVIDIA" and two code lines). Both are drawn only at the tray level (`tray-rubin.js` draws Vera as a generic lidded
  package printed "VERA"). Plan: draw the Rubin lid over each package at the tray, from `GPU_PACKAGE.rubin.lid` turned like
  the package; draw Vera as a bare square die with its chiplets around it in a stiffener frame, about 75 × 77 mm. Left to
  the compute area, which is changing that file's CPU and memory block.
- **The B200 die-to-die gap** (1.2 mm) and all ball, bump, bridge and capacitor geometry stay representative, as labeled.

## Files and assets

- Descriptor `src/scenes/gpu-package.js` (and `tools/blender/references/gpu-package.json`), `chip.js`, `package-marks.js`,
  `print-kit.js` (a print group may carry userData, so the lid's print shows only with the lid), `tray-rubin.js` (the I/O
  dies at the tray), `tray-pcb.js` (Rubin's NVLink via moves out with the larger package), `data.js`, `evidence.js`,
  `sources.js`, `engine.ts` (comment), `tools/blender/build-compute.py` (I/O dies in the hero and finish passes).
- Regenerated: references `chip-{gb200,gb300,rubin,h100}.glb`, `tray-{gb200,gb300,rubin}.glb`; Blender
  `compute-chip-{gb200,gb300,rubin,h100}` and `compute-tray-{gb200,gb300,rubin}` (`.blend` and `public/models/*.glb`,
  meshopt-compressed). The rack level seats the tray GLB, so it follows. The GB200 and GB300 tray assets will need one more
  rebuild after the compute area's tray layout is merged with these package sizes.
- Tests: `gpu-package.test.ts` (tray records compared in the package frame; new: I/O dies, the quarter turn, HBM footprints
  per supplier, die area against the heat card, Rubin lid), `design-rules.test.ts` (die and interposer sizes read from the
  descriptor; the HBM label checks replaced by "tops bare"), `compute-blender.test.ts` (HBM tops found by "HBM molded top",
  sites from the descriptor).
