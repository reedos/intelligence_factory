# Hardware audit fixes: compute tray and rack (10/30/2026)

Reed approved fixing the hardware drawings where the 10/30/2026 accuracy audit found them off against public sources
("Yes, let's go ahead and fix these"). This note covers the compute area: the compute tray (level 4) and the rack
(level 3), in every accelerator scenario (GB200 default, GB300, Vera Rubin, DGX H100). The audit tables are in the Unreal
repo (`Docs/audit/tray.md`, `rack.md`, `chip.md` item 1). Every source below was accessed 10/30/2026 unless marked.

Main sources, by key:

| Key | Source |
|---|---|
| DGXGB | NVIDIA, DGX GB Rack Scale Systems User Guide, Hardware, https://docs.nvidia.com/dgx/dgxgb200-user-guide/hardware.html (`nvidia-dgx-gb200-hardware`): text, and the figures "DGX GB200/GB300 Compute Tray - Top view" (`_images/hardware-compute-tray-top.png`), "- Front view" (`hardware-compute-tray-front.png`, `-front-gb300.png`) and "DGX GB200 Rack Configuration - Front view" (`hardware-rack-configuration.png`), re-read 10/30/2026 |
| LEN | Lenovo Press LP2357, Lenovo NVIDIA GB300 NVL72 Rack Scale AI product guide, https://lenovopress.lenovo.com/lp2357.pdf (`lenovo-gb300-guide`) |
| SA | SemiAnalysis, GB200 Hardware Architecture (07/17/2024), https://newsletter.semianalysis.com/p/gb200-hardware-architecture-and-component (`semianalysis-gb200-hw`) |
| RA | NVIDIA, NVL72 AI Factory reference architecture, System Hardware & Components (`nvidia-nvl72-reference-arch`) |
| SMC | Supermicro SRS-GB200-NVL72 product page, https://supermicro.com/en/products/system/gpu/48u/srs-gb200-nvl72 (`supermicro-srs-gb200-nvl72`, added) |
| OCP | OCP Marketplace, Cheval Open Rack V3 NVIDIA MGX Rack (`ocp-cheval-mgx-rack`, added) |
| CISCO, GIGA | Cisco AI Rack for Vera Rubin NVL72 data sheet; GIGABYTE AI DLC Rack, Vera Rubin NVL72 (`cisco-vera-rubin-nvl72-ds`, `gigabyte-vera-rubin-nvl72`) |
| VRPOD | NVIDIA, Vera Rubin POD blog (`nvidia-vera-rubin-pod-blog`) |
| H100UG | NVIDIA DGX H100/H200 User Guide, Introduction (`nvidia-dgxh100-user-guide`), rear and motherboard-tray figures |

## Changes

| # | Item | Old | New | Source (where in it) |
|---|---|---|---|---|
| 1 | Management RJ45 per compute tray | 1 jack, "count not published" (`evidence.js` mgmt-tray-leads) | GB200: 3 jacks drawn on every tray face (the tray BMC's in the center bay, one per BlueField-3 in its bay); GB300: 2 (one BlueField-3). The tray BMC's jack is cabled as before; card row "Management ports per compute tray" | DGXGB text: "1x 1GbE x RJ45 from the compute tray BMC module", "2x 1GbE x RJ45 from the BlueField-3 BMC interface"; front views place them |
| 1 | GB300 E1.S print | "7.68 TB" | "3.84 TB" on each fitted sled (both generations) | DGXGB: "4x 3.84TB E1.S NVMe per compute tray" |
| 1 | Management switches' power | bus bar stopped at the top shelf | bus bar and clips run up to the two SN2201s (rows 35-36), with a short DC lead from each switch's rear | RA: in-rack SN2201s "use DC power since they are connected to the DC busbar" |
| 1 | Vera Rubin NIC module print | "OSFP 1.6T" on all eight modules (3.2 Tb/s per GPU) | "OSFP 800G" (eight per tray, 1.6 Tb/s per GPU, the model's 2 x 800G); the module level's Rubin NIC side is now an 800G single-port module of unpublished type | VR blog: 1.6 Tb/s per GPU; `engine.ts`, `rack-optics.js` capacity 800 |
| 2 | GB200/GB300 tray layout | Each board a column: Grace at the front, two GPUs in line behind it (2 x 2 GPU grid) | Four GPUs in one row at the rear wall (x ±5.8 and ±14.6 cm, 8.2 cm from the rear), each Grace centered ahead of its pair (≈26% of the depth), the four NICs ahead of the Graces, then the manifold, the fan row, the power distribution board and the front I/O. GPU regulators in a row across each package's front edge; NVLink straight back into a connector behind each GPU; C2C one diagonal from Grace through an open regulator slot | DGXGB top views (GB200 and GB300), measured in pixels (±5%); SA ("2 Bianca boards"); the site's Rubin tray pattern |
| 2 | Grace LPDDR5X | 8 packages per Grace | 16, two columns of four on each side | chip audit row "Grace LPDDR5X" (GTC 2024 production-board photo); ServeTheHome on GH200: "sixteen per CPU" |
| 3 | Tray front (all 18 trays, tray and rack) | E1.S at the left edge, DPU cages center-left, four OSFP on the right half; graphite face | Two identical I/O bays (±15 cm): two OSFP cages in the bottom row; a BlueField-3 (FHHL card, BMC RJ45 and two QSFP112 above) in both bays on GB200 and in the right bay on GB300; the in-band 10GbE RJ45 in the left bay. Center: an 8-bay E1.S cage (bays 0, 2, 4, 6 fitted), BMC RJ45 over USB, DisplayPort, console, pull tab. Champagne perforated face and curved end handles. The rack's closed trays paint and seat the same front | DGXGB front views (GB200, GB300); LEN ("up to 8x EDSFF E1.S ... 8 internal drive bays", bays 0/2/4/6) |
| 4 | Tray depth and height | 900 x 42 mm | 766 x 43.6 mm (`NVL_TRAY`); the rack's GB trays 766 mm, switch trays 770 mm, power shelves 718.5 mm; the rack's rear interface (bus bar front, cartridge fronts, connector housings, rear rails, nozzles) moves to the trays' rear and the NVLink cartridges deepen to fill the freed 134 mm; the bus bar keeps its rear face flush with the cartridges (its "deeper profile") | LEN: "438 mm", "43.6 mm", "766 mm"; switch tray 770 mm, shelf 718.5 mm (LEN); OCP blog (`nvidia-gb200-ocp`): "deeper profile" |
| 5 | Quick disconnects | 4 (a supply and return per board) | 2, cold inlet at the left rear corner and hot outlet at the right; tubes along the side walls to an in-tray manifold (a block at each wall joined by two cross tubes) that feeds every plate on both boards | DGXGB top view ("Cold water inlet", "Hot water outlet", "Manifold"); LEN ("Quick Disconnect (QD) ports") |
| 5 | Fans | 6 single fans, 38 x 36 x 30 mm, 19.5 cm behind the front | 8 dual-rotor 40 x 40 x 56 mm modules in one row at mid-depth (z +2 cm, 53% of the depth), in three groups with cable channels between them; 16 rotors | LEN: "Eight 1U Dual Rotor 40x56 Fans"; SA: "8 fans in each tray"; DGXGB top view |
| 5 | Bus converters | 2 at the rear beside the clip, 12 V copper bars along the boards | 2 finned converters on a power distribution board at the front center; two heavy DC cables from the rear clip down the center; 12 V cables back to RapidLock lugs at each board's front edge | DGXGB top view ("Power connector", "Power Distribution Board"); SA (the PDB "takes 48V DC from the rack level busbar and steps it down to 12V"; RapidLock 12 V lugs) |
| 5 | NIC cooling | finned aluminum sinks at the front (Blender "NIC precision fin") | NICs on mezzanines (GB200) or two CX-8 IO boards (GB300) ahead of Grace, each chip under a cold plate on the board loop; cables from each NIC through the fan channels to its OSFP cage | SA ("the same cold plate to cool both the CPUs, GPUs, and ConnectX-7/8"); LEN ("cold plates for the CPUs, GPUs, CX-8 NICs") |
| 5 | M.2 boot drive | not drawn | one 2242 M.2 on the right board beside the NICs | DGXGB: "1x 1.92TB M.2 NVMe"; top view label |
| 6 | Rack front colors | power shelves lightest, compute blue-gray, switch darkest; blanking lifted light | GB200/GB300: champagne compute and NVLink switch trays inside one champagne bezel frame, the two management switches in a frame of their own, black power shelves (BMC board with RJ45 at the left, six supplies with square-mesh grilles and two green LEDs each), dark blanking | DGXGB rack figures (GB200, GB300) |
| 6 | Elevation | 46U drawn, trays from 0.12 m, 9U blank band on top, rail labels 1-44 one unit off | 48U from 70 mm (U1-U48); seismic bracing in U1-U5; shelves U6-U9; one free unit; compute and switch trays U11-U37; one free unit; shelves U39-U42; one free unit; management switches U44-U45; brush-strip manager U46; blanking U47-U48. Rail labels 1-48 at each unit's middle; three EIA holes per unit | SMC ("48U"), OCP ("48 RU"); DGXGB rack figure for the order and the free units (no RU table published: read from the figure) |
| 6 | Vera Rubin power shelves | 8 x 1U GB200-style | 4 x 3RU (two under, two over the tray block), black, six supplies each; Rubin's bracing is 3U and its management switches sit in U45-U46 | CISCO ("4x 110 kW power shelves"), GIGA ("4 x 3RU 110 kW power shelves") |
| 6 | Vera Rubin bus bar | air-cooled GB200 bar | a supply and a return coolant tube bonded along the bar's rear, card row "liquid-cooled, up to 5,000 A" | VRPOD: "liquid cooled busbars supporting up to 5,000 A" |
| 6 | Opened NVLink switch tray | 0.9 m deep, chips 41% from the rear | 770 mm deep, the two NVSwitch chips 0.2 m from the rear (about a quarter of the depth) | DGXGB switch-tray top view; LEN (770 mm) |
| 7 | DGX H100 rear | riser slots 1/3 and USB/VGA/BMC/LAN on the server's left (mirrored) | slots 1 and 3 (storage CX-7, 100 GbE) and the USB/VGA/BMC/LAN cluster on the server's right (+x); the rack's server rears follow (`DGX.storageX`) | H100UG rear and motherboard-tray figures |

Tests that pinned the old design were updated: `tray-pcb.test.ts` (the checker fixtures moved to the new board; fill density
now per square unit of board), `rack-tray-match.test.ts` (ten plates, the drive size from `NVL_FRONT`, rack floors from
`nvl72-layout.js`), `compute-blender.test.ts` (fan modules and DPU sinks, NVLink connector depth, switch-tray frame),
`design-rules-rack-hall-site.test.ts` (Rubin's four shelves; shelf whips end at the 718.5 mm shelves' rear),
`rack-mgmt-plan.test.ts` (the jack is the tray BMC's), `lid-labels.test.ts` and `side-module-blender.test.ts` (Rubin NIC
modules print 800G).

## Left representative, and why

- **GPU pitch.** NVIDIA's top view puts the GPU centers at about ±6.4 and ±13.8 cm; two 84 mm packages (the site's B200
  substrate, `gpu-package.js`) cannot sit 7.4 cm apart, so the outer pair is drawn at ±14.6 cm. If the chip agent shrinks
  the substrate (chip audit item 4), the outer pair can move in.
- **Regulators.** NVIDIA's figure shows cold plates, not the regulators under them; one row of seven phases across each
  package's front edge is representative (the rear edge holds the NVLink connector).
- **Manifold, tubes, cables.** The manifold blocks, cross tubes, DC and 12 V cable paths, the NIC-to-cage cables through
  the fan channels, and the PDB's size are drawn after the figure, not a vendor drawing (`tray-mechanical-detail`,
  `tray-nic-cage-cabling`).
- **Rack units.** The bracing height, the free units and the top gap are read from NVIDIA's rack figure; no RU table is
  published (`rack-elevation-fill`).
- **Vera Rubin tray.** Its dimensions are not published; it stays 0.9 m deep, so the Rubin rack keeps the old rear zone.

## Open: planned, not done (redesigns beyond a drawing fix)

1. **BlueField-3 BMC leads and the switch trays' COMe ports.** All jacks are drawn; only the tray BMC's is cabled. Cabling
   the rest (about 81 leads) needs both SN2201s and a second dressing route down the left post; plan: split the leads by
   switch (lower switch for the BlueField-3 BMCs), a second harness inside the left-hand post, update
   `rack-mgmt-plan.js` and its no-touch test.
2. **DGX H100 GPU pitch** (NVIDIA's GPU-tray figure: about 84 mm, sinks about 74 mm, against 108 and 96 mm drawn). The HGX
   baseboard's NVLink routes run in the gaps between the SXM modules (`tray-pcb.js h100Layout`, `dgxNvlRoute`); at an 84 mm
   pitch those gaps close, so the routing must move to inner layers under the modules, and the regulator columns, heat-sink
   fins and heat pipes, the midplane connectors (`connX`, `sigX`) and the dgx-h100-rules tests change with it.
3. ~~**DGX H100 cabinet and PDUs.** NVIDIA requires at least 600 x 1,200 mm (recommends 800 x 1,200 mm); the rack level
   draws the 1,070 mm NVL72 cabinet, which the hall also takes its rack depth from (`RACK`, `hall-rack-face.test.ts`). Plan:
   a per-generation cabinet (`DGX_RACK.cabinet` 0.8 x 1.2 m) in `rack.js buildHGX` and the hall's H100 rows, horizontal
   rPDUs near the top or 0U strips outboard of the chassis in the 800 mm width; with it the closed chassis depth 0.897 m,
   ears at ±0.241 m and the bezel (no face handles, controls on the right ear, vertical logo strip).~~
   Done 10/31/2026; see "DGX H100 cabinet and in-row cooling (10/31/2026)" below.
4. ~~**Vera Rubin tray items** from the audit: 8 SOCAMM modules per Vera (2 drawn), the BlueField-4 one bay further back.~~
   Done 10/31/2026; see "Vera Rubin tray (10/31/2026)" below.
5. **Hall rack faces.** The hall's NVL72 face rows follow `nvl72-layout.js`; `references/hall-layout.json` was re-exported,
   but `public/models/hall-finish.glb` (the hall's relief) was not rebuilt here (the hall area owns it): after merging,
   rerun `export-native-reference.mjs --hall` and `build-hall-finish.py`.

## Assets regenerated

`tools/blender/references/{rack,tray}-{gb200,gb300,rubin,h100}.glb`, `rack-tray-layout.json`, `hall-layout.json`;
`public/models/compute-{tray,rack}-{gb200,gb300,rubin,h100}.glb` (Blender `build-compute.py -- tray rack`, then
`npm run models:compress`); `public/models/compute-rack-contact-gb200.png` (`bake-contact-shadow.py`, the pulled tray now
sits 22 cm higher). The `.blend` sources were re-saved.

## Front half fill (10/31/2026)

Reed, looking at the tray level: "What is with all of the empty space in the tray?" He was right. NVIDIA's top views
(DGXGB, figures "DGX GB200 Compute Tray - Top view" and "DGX GB300 Compute Tray - Top view", re-read 10/31/2026 at
2729 x 1211 and 1583 x 808 px) show the front half packed wall to wall, where the drawing had bare tray floor from the fans
to the I/O bays (about 17 cm deep on both sides; looking straight down, 48% of the front half was bare floor on GB200 and
56% on GB300). Positions below were measured in the figures' pixels as fractions of the tray depth from the rear wall
(about ±3%; the figures print no dimensions) and are given in the drawing's own units (z from the rear wall at -3.83 to the
front at +3.83, 10 cm per unit). Every change is in `nvl-tray-layout.js` (`NVL_PDB`, `NVL_BMC`, `NVL_FRONT`), built by
`tray.js`, painted by `tray-pcb.js` and handed to Blender through `references/rack-tray-layout.json`. Looking straight down
on the front half, 4% is now bare floor in both generations (`tray-front-fill.test.ts`).

| Item | Old | New | Source (where in it) |
|---|---|---|---|
| I/O modules | none: two shallow bays at the front (cage board 6 cm deep, the BlueField-3 card over it), bare floor behind | an open-top sheet-metal module at each side, centered ±15 cm, 12.6 cm wide, from 1.4 cm ahead of the fans (z 0.62) to the front: floor pan, inner wall full height under the cover (37.6 mm) and lower behind it (20 mm), outer wall (27 mm), a low rear wall the cables cross (12 mm), folded lips, pan screws | DGXGB top views: "BlueField 3 and OSFP Transceivers" in a sheet-metal box at each front corner, from just ahead of the "Fan modules" (about 0.61 of the depth) to the front, about 12 cm wide |
| BlueField-3 | card at z 2.12 to 3.80, black, a graphite sink at its middle | the same 111 x 168 mm card position, now green with a bright aluminum sink on the card's rear half (z 2.16 to 2.71), ahead of the cover; GB200 in both modules, GB300 in the right one | DGXGB top views: a green card with a light finned sink ahead of the cover in each GB200 module and in GB300's right module |
| OSFP cage board | 120 x 62 mm under the cages | 120 x 163 mm, from z 2.15 to the front | DGXGB GB300 top view (the board shows ahead of the cover in the left module); LEN ("Two PCIe Gen5 x16 Slot (OSFP Boards)") |
| GB200 riser | none | in each GB200 module, an 80 x 46 mm board on a sheet-metal bracket (z 0.86 to 1.54) with two cable connectors on its rear edge and a flyover connector on its front edge; the bay's two NIC cables land on it and flat flyovers run on, under the BlueField-3, into the cages | DGXGB GB200 top view: the board, its bracket and the two rear connectors with cables plugged in; the function is not labeled (assumption `tray-front-fill`) |
| Module floor | bare | a black insulator sheet behind the cage board; GB300's modules read mostly empty and black | DGXGB GB300 top view |
| Power distribution board | 130 x 100 mm at z 1.25 to 2.25 (66 to 79% of the depth); two 50 x 45 mm converters; the DC cables ended at its rear edge | 128 x 114 mm at z 0.74 to 1.88, 2.6 cm ahead of the fan row's center channel and a little right of center; two 30 x 66 mm finned converters (fins along the depth) at x -3.0 and +5.2 cm, z 0.87 to 1.53; the two 48 V cables run on between them into a black input block at z 1.61 to 1.87; the 12 V cables leave from connectors on its rear edge; fan headers, bulk capacitors | DGXGB top views: "Power Distribution Board" right ahead of the fans' center channel; the finned converters (about 67 x 29 mm) at 0.61 to 0.69 of the depth either side of the orange cables, which end in a black block at 0.71 to 0.75 |
| BMC | only the small board behind the front ports | the tray BMC board along the PDB's left side (x -8.2 to -5.4 cm, z 0.78 to 1.88), a module card standing in a slot along it, its SoC, cable headers at both ends; the small front board behind the BMC RJ45, USB and DisplayPort is now called the console board | DGXGB top views: "BMC", a long narrow board with a light slot strip along the PDB's left side |
| E1.S cage rear | the backplane only, bare floor in front of it | a grey housing over the backplane's rear (z 2.43 to 2.63) with four drive cable connectors on its rear face, a light plug in each; a small board to its right (x 4.7 to 7.3 cm, z 1.93 to 2.41) | DGXGB top views: the grey housing behind the cage with four connectors and light plugs; the small board (unlabeled) |
| Front cover | none | a 41.6 cm wide sheet-metal cover from the E1.S housing (z 2.64) to the front bezel, resting on the modules' inner walls and the cage; a sparse grid of holes and slots, captive screws, two formed beads (Blender) | DGXGB top views: a light cover across the whole width from about 0.84 of the depth to the front bezel, with small holes and slots |
| Center floor | bare | a black insulator sheet under the PDB and BMC, up to the E1.S housing | DGXGB top views: dark around the PDB and BMC |
| Cables | 2 DC, 4 x 12 V, 4 NIC cables | the same, plus 4 GB200 flyovers, 8 fan leads to the PDB, two 12 V feeds to the modules, 3 BMC cables (to the console board and to each superchip board) and 4 E1.S drive cables back through the fan row's center channel to connectors at the superchip boards' front edges (three per board with the BMC's, added to the board atlas); the NIC cables now turn out in the 1.4 cm gap ahead of the fans and cross the module's rear wall | DGXGB top views: dense black cabling through the front half (routes drawn after the figures; assumption `tray-front-fill`) |

Flows and views moved with the parts: the 48 V power path ends at the PDB's input block and runs across the board to each
converter (its `audit` boxes follow); the 12 V path starts at the converters' new positions; each NIC's Ethernet path rides
its cable into the riser and along the flyover (GB200) or through the OSFP board's connector and inner layers (GB300), with
`audit` boxes for the connector and board it passes through; the BlueField-3 path, its power-glow tile and the `dpu`
hotspot follow the sink; the optical-modules pin sits above the cover's front edge. Text: the busbar-clip and
bus-converter cards now place the PDB just ahead of the fans; the NICs card gains an "I/O modules" row (DGXGB top views)
and a "Front half, as drawn" row (the new assumption `tray-front-fill` in `evidence.js`).

Left representative, and why:

- **Dimensions.** NVIDIA's top views print none. Every position above is measured from them (about ±3% of the depth); the
  sizes of the modules, walls, boards and connectors are drawn to match the figures, not taken from a drawing.
- **The cover is drawn in place**, as NVIDIA draws it, not lifted: the level points at no part under it (the drives were
  already under the E1.S cage's top sheet), the OSFP modules and the BlueField-3 ports stay visible on the front face, and
  the BlueField-3 sink sits ahead of it. From above it hides the cages' bodies and the cards' front halves.
- **The GB200 riser's function.** NVIDIA's figure shows the board, its bracket and two cable connectors in each module but
  does not label it; it is drawn as where the bay's two NIC cables land (consistent with `tray-nic-cage-cabling`).
- **The small board beside the E1.S housing** and **the BMC module's slot** follow the figure's shapes; their parts are not
  identified.
- **Cable routes and counts** (fan leads, 12 V feeds, BMC and drive cables, and the connectors they end in at the superchip
  boards) are typical server practice drawn after the figures, not a cabling plan.
- **Wall heights, the insulator sheets, the cover's hole pattern and its screws** are representative sheet-metal practice.

Tests: `tray-front-fill.test.ts` (new: the modules, PDB and BMC start within 3 cm of the fan row's front face and close the
width; the cover runs from the E1.S housing to the front; seen from straight above, under 10% of the front half is bare
floor and no bare 3 x 3 cm patch remains; GB200 two BlueField-3 and two risers, GB300 one BlueField-3 at the right and
none); `compute-blender.test.ts` (the Ethernet-route clearance takes the BlueField-3 sink from `dpuSink`).

Assets regenerated: `tools/blender/references/tray-gb200.glb`, `tray-gb300.glb`, `rack-tray-layout.json`;
`public/models/compute-tray-gb200.glb`, `compute-tray-gb300.glb` (Blender `build-compute.py -- tray gb200 gb300`, then
`npm run models:compress`); the `.blend` sources `compute-tray-gb200.blend` and `compute-tray-gb300.blend` were re-saved. The
rack, H100 and Rubin references came out byte-identical, so those models were not rebuilt (the rack's pulled tray is the
tray GLB, seated at runtime), and the chip level does not draw the tray. The compute models' cache key moved to
`?v=r7front`.

### Drive and host links, after the block diagrams (10/31/2026)

Reed asked whether cables should carry data inside the tray. They should, and NVIDIA says what they join: the hardware
page's figures "DGX GB200 Compute Tray - Block diagram" and "DGX GB300 Compute Tray - Block diagram" (DGXGB,
`_images/hardware-compute-tray-block-diagram.png`, `-gb300.png`, read 10/31/2026 at 1579 x 1117 and 1185 x 912 px). GB200:
each Grace has two ConnectX-7 on PCIe, a BlueField-3 on PCIe and, beside the BlueField-3, E1.S drives (two drawn) on PCIe to
it; the M.2 hangs off CPU 1; the GPUs reach the CPUs over C2C. GB300: each Grace has two ConnectX-8 on PCIe and an E1.S drive
on PCIe to each ConnectX-8 (the CX-8 carries a PCIe switch); the one BlueField-3 and the M.2 hang off CPU 1. The front half
fill above had run the four drive cables to connectors at the superchip boards' front edges, which no block diagram shows.

| Item | Was (0c10394) | Now | Source |
|---|---|---|---|
| E1.S drive cables | from the backplane housing back through the fan row's center channel to connectors at the superchip boards' front edges | GB200: from the housing out over each I/O module's low inner wall to two connectors on the rear edge of that side's BlueField-3 card (drives 0 and 1 on the left card, 2 and 3 on the right). GB300: back over the PDB and through the center channel, as before, to a connector on the CX8 IO board beside each ConnectX-8 (drive k on CX-8 k) | DGXGB block diagrams (endpoints); routes drawn (`tray-front-fill`) |
| BlueField-3 host link | not drawn: the cards had no host connection | a cable from a connector on each card's outer rear corner, back along the module's outer side, over its rear wall and through the fan row's side channel above the NIC cables, to a connector at its superchip board's front edge (GB300: the right card, on CPU 1) | DGXGB block diagrams (BlueField-3 on PCIe to its CPU); route drawn |
| Board-edge connectors | three per board (two drives, the BMC) | the BMC's on each board and one per BlueField-3 host (`NVL_FRONT.edgeConn`); the board atlas follows | as above |
| Data layer | no storage path; the BlueField-3 path only from its chip to its QSFP112 cages | a PCIe path per drive out of the drive, through the backplane and housing connector, along its cable to the BlueField-3 (GB200) or ConnectX-8 (GB300) chip, and a PCIe path per BlueField-3 from Grace's front edge (inner layer) through the board-edge connector and the host cable to the card's chip, each with `audit` boxes for the connectors and boards it passes through; the NVL tray's data legend now lists PCIe | DGXGB block diagrams |
| Card standoffs | under the card's rear edge (z 2.23); cage-board holes at z 2.20 | z 2.62 and 2.42, clear of the new connectors on the card's rear edge | drawing fix |
| ConnectX card (data layer) | "allowing communication with other racks without passing through the CPU" | each NIC's PCIe link lands on a Grace, two per CPU, and the GPUs reach that CPU over NVLink-C2C; GPUDirect RDMA moves data between GPU memory and the network without staging it in CPU memory. New rows: "Host link" (PCIe to Grace, two NICs per CPU) and on GB300 "Behind each ConnectX-8" (one E1.S drive) | DGXGB block diagrams |
| BlueField DPU card (data layer), NICs card (tray) | no attachment rows | "Links in the tray" (GB200: PCIe to its Grace, two drives behind each; GB300: PCIe to CPU 1, the drives behind the ConnectX-8s) and "E1.S drives attach to" | DGXGB block diagrams |

Checked, unchanged: the drawing's NIC host links (`NVL_NIC_LINK`, out of each Grace's front edge to a board-to-board
connector behind the NIC's mezzanine or IO board) and their data flows (Grace to NIC) already match the block diagrams, two
NICs per CPU, on both generations. Left representative: the cable routes, the connectors' positions on the cards and IO
boards (NVIDIA's diagrams give the links, not where the connectors sit), and which of a side's two drives takes which
connector. Tests: `tray-front-fill.test.ts` adds that each drive's cable and storage flow end at a BlueField-3 (GB200, two
per card) or a ConnectX-8 (GB300, one each), that every board-edge connector is the BMC's or a BlueField-3 host's, and that
each BlueField-3 host link and each NIC's PCIe start at a Grace on its side. Assets: the tray references and
`rack-tray-layout.json`, `compute-tray-gb200/gb300.blend` and `public/models/compute-tray-gb200/gb300.glb` regenerated as
above.

## Vera Rubin tray (10/31/2026)

The two Vera Rubin rows the audit left open (`Docs/audit/tray.md` section 3, "CPU memory (SOCAMM)" and "BlueField-4
position"; item 4 in the open list above). Sources, read 10/31/2026 with the figures enlarged at their native size:

| Key | Source |
|---|---|
| VR | NVIDIA, "Inside the NVIDIA Vera Rubin Platform: Six New Chips, One AI Supercomputer" (01/05/2026), https://developer.nvidia.com/blog/inside-the-nvidia-rubin-platform-six-new-chips-one-ai-supercomputer/ (`nvidia-vera-rubin-system-blog`): Figure 17 "Vera Rubin superchip" (`image9.png`, 1232 x 726 px), Figure 18 "Vera Rubin NVL72 compute tray" (`Figure-18.png`, 1630 x 780 px), Figure 19 "ConnectX-9 and BlueField-4 modules" |
| THW | Tom's Hardware, "Nvidia reveals Vera Rubin Superchip for the first time ... and 8 SOCAMM modules" (10/29/2025) (`tomshardware-vera-rubin-superchip`) |
| CAMM | Wikipedia, "CAMM (memory module)": SOCAMM2 "approximately 90mm long, 14mm wide" (`wikipedia-camm-socamm2`), a scale bar only |

Positions are in the drawing's own units (10 cm per unit; z from the rear at -4.5 to the front at +4.5, x across).

| Item | Old | New | Source (where in it) |
|---|---|---|---|
| SOCAMM modules | 2 per Vera: one wide module each side, 30 x 105 mm, 4 packages, 3 screws | 8 per Vera: 4 narrow modules side by side on each side, each 13 x 90 mm running along the board at a 14 mm pitch, 2.5 mm from Vera's package; 4 packages along each module | VR Fig. 17, label "LPDDR5X SOCAMM": four strips on each side of Vera, each four packages long; THW headline "8 SOCAMM modules"; CAMM for the size |
| SOCAMM fasteners | 2 screws at one end, 1 at the other | a captive screw at each end on Vera's side and one at mid-length (between the second and third package) on the far side, a small part beside each | VR Fig. 17 enlarged: screw rings at both ends and at mid-length on alternating sides of each strip |
| LPDDR5X power glow | 8 tiles per Vera | 32 tiles per Vera, one per package at 2 W (`PART_W.superchip.lpddr`); Vera's own tile is the CPU figure less those 64 W | follows the drawing |
| BlueField-4 | front-row center at z 2.85, on an 85 x 215 mm board between the ConnectX-9 boards; 66 x 75 mm package, 76 x 165 mm plate | mid-tray center, one bay behind the front row: its own 85 x 93 mm module at z 1.40-2.33, just ahead of the midplane's connector housings (z 1.31); 64 x 64 mm package, 76 x 80 mm plate; the `dpu` data pin, its power-glow tile and its heat streams moved with it | VR Fig. 18, "BlueField-4 DPU" at mid-tray center, behind the front row |
| Front-row center | the BlueField-4 module | a plain module, 85 x 150 mm at z 2.42-3.92, under an aluminum cover plate (66 x 100 mm) on four standoffs, with a connector on its front edge; nothing drawn under the cover, and no coolant, heat or data of its own | VR Fig. 18: a plate-covered module between the two ConnectX-9 modules, not labeled |
| Front-group coolant | NIC row supply at z 1.75, crossing where the BlueField-4 now sits | the two NIC plates and the BlueField-4 share a supply just ahead of the midplane (z 1.38) and the return along the front (z 3.95); the BlueField-4's return branch runs forward over the front module | drawing fix |
| BlueField-4 flows | 12 V from the midplane to z 2.85; a SerDes path in the air at 28 mm from z 3.3 to the front | 12 V from the midplane to its new place; its SerDes path leaves the package's front edge, runs on its board and on the front module's board beside the cover, and ends in a front service socket (an `audit` box for the socket) | route representative |
| Cards | LPDDR5X: "SOCAMM memory modules", no count; BlueField DPU: count, speed and role | LPDDR5X body "eight per CPU, four on each side"; rows "Modules per CPU: 8 SOCAMM, 4 on each side of Vera" (spec, VR Fig. 17 and THW) and "Module size, as drawn" (assumption `tray-mechanical-detail`, CAMM). BlueField DPU (data layer): "Where, as drawn: mid-tray center, one bay behind the front row" (VR Fig. 18). NICs card (tray): "Front row", "BlueField-4" (VR Fig. 18) and "Front-center module, as drawn" (assumption) | as listed |
| Evidence | `rubin-c2c-lpddr`: "exact module placement" representative | module count and placement follow VR Fig. 17; capacity per module, package and screw layout and exact size representative | VR Fig. 17 |

Left representative, and why:

- **Module width.** SOCAMM2 is about 14 mm wide, and NVIDIA's photo puts the strips at about 15 mm pitch. They are drawn
  13 mm wide at a 14 mm pitch because the drawn superchip board is 202 mm wide around a 75 mm Vera package; at full size
  the outer strips would reach the board's edge rails. The figure's own proportions suggest a board about 215 mm wide.
- **Package size, screw positions and the small parts** follow the figure's appearance, not a drawing.
- **The ConnectX-9 boards** keep their audited place and size (x ±1.35, z 1.78 to 3.93), so they reach back alongside
  the BlueField-4's bay. Figure 18 shows the ConnectX-9 chips in the front row and the mid bay's two side halves holding
  unlabeled boards; Figure 19 shows the SuperNIC as one long board, which is how the drawing reads it. Moving the
  ConnectX-9 packages forward would move their audited data paths; not done here.
- **What is under the front-center module's cover** is not named by NVIDIA; it is drawn as a plain cover.
- **The front-center I/O** stays the four service sockets (audit row "Front center I/O", representative).

Board atlas (`tray-pcb.js rubinLayout`): the sixteen SOCAMM footprints are module keep-outs, the BlueField-4 package and
board moved, the front module's board added, and the edge mounting hole beside Vera moved from z -0.2 to 0.1 to clear the
outer strip's end. The layout's plain numbers now live in `src/scenes/rubin-tray-layout.js` (like `nvl-tray-layout.js`),
read by `tray-rubin.js`, `tray-pcb.js` and, through `rack-tray-layout.json` (`rubin.bays` added), by `build-compute.py`,
whose Rubin bay rails, latches and plate bosses now come from that file instead of typed positions.

Tests: `compute-blender.test.ts` adds "Vera carries eight SOCAMM modules, four on each side, four packages each, in the
shipped tray" (8 per CPU, 4 a side at the pitch, inside the board and clear of Vera, a package top in the shipped GLB under
each of the 64 packages, 64 power tiles) and "the BlueField-4 sits at mid-tray center, one bay behind the front row" (bay
order against the front module and the midplane, its package and the front module's cover in the shipped GLB, nothing left
at the old spot, the power tile, data pin, coolant branches, 12 V feed and its lanes into a service socket);
`rack-tray-match.test.ts` checks the `rubin.bays` hand-off and that `build-compute.py` reads it and the plates. The flow
gate (`tools/flows.mjs`, tray, Rubin) finds 0 defects in 224 flows.

Assets regenerated: `tools/blender/references/tray-rubin.glb` and `rack-tray-layout.json`;
`public/models/compute-tray-rubin.glb` (Blender `build-compute.py -- tray rubin`, then `npm run models:compress`);
`compute-tray-rubin.blend` re-saved. The rack references came out byte-identical, so the rack models were not rebuilt (the
rack's pulled tray is the tray GLB). The compute models' cache key moved to `?v=r9rubin`.

## Cables redrawn (10/31/2026)

Reed questioned the in-tray cabling ("if we can confirm that flyover MCIO cables are for sure in use then let's do that").
The research note `research/tray-internal-cables-2026-10-31.md` (committed `33bb705`) settled it: the NIC lanes do run on
flyover cables, but they are Amphenol **DensiLink OverPass** cables (round, black, braided), not MCIO; **MCIO and SlimSAS**
carry PCIe. This section redraws the GB200/GB300 tray's internal cables to that note's "Drawing spec" and clears its
"Contradictions with the current drawing". Source keys are the note's (S1-S30). Positions are in the drawing's units (10 cm
per unit; z from the rear at -3.83 to the front at +3.83, x across, y up).

| Item | Old | New | Source |
|---|---|---|---|
| NIC to cage, GB200 | one 4.8 mm tube per NIC to a connector on a riser board at the rear of each I/O module, then a second 4.0 mm flyover to the cage (two more connectors and a board in the 100G lanes) | two Amphenol DensiLink OverPass cables per NIC, continuous from the mezzanine to the cage: round, 8.6 mm across, black braided sleeve, a black heat-shrink boot at each end; the plug enters its header vertically from above, with a polypropylene pull tab | S1 (DensiLink to the cages), S2/S4 (one DensiLink connector per ConnectX at the mezzanine's front edge), S3 (four braided cables per mezzanine, vertical heat-shrunk heads, through the fan gaps), S8/S9 (snakeskin jacket, pull tab, stainless frame) |
| NIC to cage, GB300 | one tube per NIC to a connector on the OSFP board's rear edge; the 200G lanes then ran 11-13 cm on that board to the cage | the same DensiLink cables, cable-terminated into the cage's rear (an OverPass termination block behind each cage). The OSFP board stays, carrying the cages' power, sideband and LEDs | the note's "Cage end" (its lean: cable-terminated; S8, S16, the SemiAnalysis parts snippet); Lenovo's "OSFP Boards" (S15) kept as the cage board |
| GB200 riser | an 80 x 46 mm board on a bracket at the rear of each I/O module | removed (`NVL_FRONT.riser` is null for both generations) | no source shows one carrying the NIC lanes (see "Left representative") |
| Route | through the fan row's side channels, one thin tube each | each side's four cables as a 2 x 2 bundle through the 20 mm side channel between the outer fan group and the inner fan (the side's inner NIC's pair in the lower row, its outer NIC's in the upper), out ahead of the fans, in through a new notch at the I/O module's rear inner corner (34 x 45 mm), down to the module floor and forward, under the BlueField-3 card, to the cage | S3 (through the gaps in the fan row), S5 (round black cables through the fan gaps into both front bays) |
| Cable heads | a low horizontal box with a flat tab at the NIC board's front edge | per NIC two DensiLink headers on the mezzanine's front edge (14 x 12 mm, a light housing in a stainless frame, 3.5 mm tall), the plug down in each, a matte heat-shrink boot over the plug end, straight up for 10 mm before the bend (10.6 mm across, 30 mm long) | S3 (tall, straight heat-shrunk heads), S9, S18 (white housings); sizes representative |
| NIC mezzanine | GB200 one board per NIC (four), GB300 one per Grace; 4.5 mm over the board with nothing under it; the host link's board-to-board connector behind it | one black mezzanine per Grace on both generations (130 x 46 mm), two ConnectX each, standing on Molex Mirror Mezz at a 5.00 mm stack: a Mirror Mezz pair under each chip (24 x 8 mm), standoffs at the corners. The NIC chips moved 4 mm rearward (z -1.03 to -1.07, their cold plates with them) so the header row fits ahead of them | S1 (Mirror Mezz), S2/S3/S4/S13 (one mezzanine per Grace, two ConnectX each), S11 (5.00, 8.00, 11.00 mm stacks) |
| PCIe on the superchip boards | one "BlueField-3 host" box connector at each board's front edge | vertical receptacles in each board's inner strip beside the mezzanine: black, a latch window either side of each long face, 26 x 7.7 x 9 mm (8X). GB200: one MCIO x16 drawn as two 8X (the BlueField-3 host, plugged, each plug with a stainless latch) and two SlimSAS x8 (empty). GB300: two MCIO x16 per superchip board as four 8X; on CPU 1's board the rear pair carries the BlueField-3 host, the rest are empty | S2 (one MCIO x16, two SlimSAS x8 per Bianca board), S4 (two MCIO x16 per GB300 superchip), S19-S21 (dimensions, black housing, metal latch); S3 (one plugged receptacle beside two empty ones) |
| BlueField-3 host cable | a 3.6 mm tube from the card's outer rear corner back along the module's outer side and the side channel to the board edge | one round braided x16 cable (two x8 under one 11.3 mm sleeve, loose black weave with the coloured conductors faintly through it), split at each end under a heat-shrink boot into two 8 mm legs, one per 8X plug. From the board's inner strip (the rear leg passing beside the front plug) forward and in, through the fan row's center channel over the DC and 12 V cables (the side channels carry only the DensiLink bundles, as the photo shows the gaps), out ahead of the fans and outward behind the bus converter, never over its fins, over the NIC bundle where it turns into the module, and over the NIC cables to two right-angle MCIO 8X receptacles on the card's rear edge | the block diagrams (endpoints), S2/S4 (MCIO x16), S22 (85 ohm, 30 AWG, 24 pairs per x8), S3 (the plugged board receptacle's cable: a round bundle in a loose black braid, coloured conductors visible); card end representative |
| E1.S drive cables | 3.2 mm tubes | 6 mm round braided MCIO x4 cables from the backplane housing's plugs. GB200: back, over the module's low inner wall and forward into right-angle MCIO 4X receptacles on the card's rear edge. GB300: over the PDB beside its converters (the left outer one over the PDB's left edge), side by side through the fan row's center channel above the host cable, back between the superchip boards, out over the board receptacles and behind the DensiLink heads to a vertical MCIO 4X receptacle on the mezzanine beside each ConnectX-8 (the outer NIC's passing in front of the inner NIC's receptacle) | the block diagrams (endpoints); S3 (form); the note's drawing spec, items 2-3; routes representative |
| Cable ties | none | nylon ties, each a band with its locking head: one round each side's DensiLink bundle just behind the fan row, one round each NIC's pair on the module floor before its cage | S3 (ties on the bundles at the fan gap); positions representative |
| BlueField-3 heat sink | 55 mm deep, its rear edge 4 mm from the card's rear edge | 45 mm deep, its front edge unchanged (z 2.255 to 2.705), so the card's rear-edge receptacles fit behind it | drawing fix, within the ±3% the top views were measured to |
| 12 V cables | to the lugs diagonally under the NIC fan-out; to each I/O module over its rear wall and the riser | to the lugs straight back between the boards, then out along the boards' front strip under the NIC cables; to each module from a connector on the PDB's side edge, in over the module's low inner wall and along its floor | routes representative (`tray-front-fill`) |
| BMC cables | from the BMC board's outer rear corner, across the side channel's exit | from its inner rear corner, high through the fan row's center channel and over the host cables, to the same connectors at x ±0.46 on the boards' front edges | routes representative |
| BlueField-3 port flow | out through the front face between the two QSFP112 cages | into the first cage, ending behind its mouth (the flow gate caught it crossing the face plate once the sink moved) | drawing fix |

**Connector mapping.** SemiAnalysis draws each GB200 Bianca board with one "MCIO x16" and two "SlimSAS PCIe x8", and each
GB300 superchip with two "MCIO x16". The drawing takes each MCIO x16 as two MCIO 8X (74-position) receptacles side by side,
each with its own x8 leg of the x16 cable: Supermicro's tray guide lists 74-pin MCIO x8 (S23), and the drawing spec allows "MCIO x16
(124-position class), or two MCIO x8". The two SlimSAS x8 are drawn the same size (both 0.60 mm pitch, 74 positions), with end
ears to tell them apart. What each carries: NVIDIA's block diagrams need one x16 per BlueField-3 (GB200: each board's x16 to
that side's BlueField-3; GB300: CPU 1's rear pair to the one BlueField-3). The drives do not land on the superchip boards
(GB200: on the BlueField-3; GB300: on the ConnectX-8, at a receptacle beside it on the mezzanine, where NVIDIA's GB300 board
render shows narrow vertical connectors), so the GB200 SlimSAS pair and the GB300's other three x16 are drawn empty, as the
HighYield photo shows two empty narrow receptacles beside a plugged one. The drives' links are x4, drawn as MCIO 4X (15.2 mm).

**Drawn lengths**, connector to connector (the drawn cable plus its plug bodies; for DensiLink, the plug over its header and
the termination into the cage), as `tray-cables.test.ts` measures them:

| Cable | Count | Drawn | The research note's estimate |
|---|---|---|---|
| DensiLink, NIC to cage | 8 (2 per NIC) | 0.453-0.534 m (NIC 0: 0.527 and 0.534; NIC 1: 0.471, 0.472; NIC 2: 0.453, 0.455; NIC 3: 0.506, 0.513) | 0.45-0.6 m (none crosses to the far bay) |
| MCIO x8, BlueField-3 host (each x8 of the x16 cable, plug to plug) | 2 per BlueField-3 (GB200 4, GB300 2) | 0.436 m (front board plug to the farther card plug) and 0.446 m (rear board plug to the nearer) | 0.4-0.45 m |
| MCIO x4, GB200 E1.S to BlueField-3 | 4 | 0.171-0.270 m | 0.15-0.3 m |
| MCIO x4, GB300 E1.S to ConnectX-8 | 4 | 0.413-0.462 m | 0.4-0.47 m |

**Why cables, not traces**: a new row on the data layer's "Optical modules" card, a vendor claim against routing on PCB:
Amphenol's reach figure (S10: a 16 dB host channel at 29 GHz reaches 1456 mm on 32 AWG twinax, against 160-320 mm on PCB)
and the cost of each connector the cable adds (Palkert, S25: about 1 dB per side).

**Cards and sources.** NICs card (tray, power layer): rows "NIC mounting" (one mezzanine per Grace on Mirror Mezz), "Mirror
Mezz stack, as drawn", "NIC to cage" (DensiLink OverPass, through the fan row), "DensiLink cable" (round twinax in a braided
sleeve; Amphenol's datasheet), "PCIe cables" (MCIO and SlimSAS per SemiAnalysis' diagrams), "PCIe cable form" (round twinax
bundles in a loose black braid, after the HighYield photo), "MCIO connector" (SFF-TA-1016,
Amphenol G97, TE 2366780) and two "as drawn" rows; they replace GB300's "NIC board to cage board" and GB200's "To the front
cages" and "Cable path and cage board". Optical modules card (data layer): "Lanes to the cages" (DensiLink), "Why cables, not
board traces", "Cable route and cage end". BlueField DPU card: "Its cables, as drawn". New sources (`sources.js`, accessed
10/31/2026): `amphenol-densilink-overpass`, `amphenol-densilink-datasheet`, `amphenol-overpass-presentation`,
`molex-mirror-mezz`, `snia-sff-ta-1016`, `amphenol-g97-mcio`, `te-mcio-2366780`, `ieee-palkert-100gel`,
`naddod-gb300-reference-board`. Assumptions: `tray-nic-cage-cabling` rewritten (DensiLink as sourced; routes, counts, cage
end, header size, stack height and tie positions representative), `tray-pcie-cabling` new (the round braided form sourced
to the photo), `tray-front-fill` no longer describes a riser.

Left representative, and why:

- **Routes.** The photo and NVIDIA's top views fix where the NIC cables leave the mezzanine and that they pass through the fan
  gaps; the 2 x 2 bundle, the module notch (sheet-metal practice) and the run along the module floor are drawn.
- **Counts beyond the photo.** Two DensiLink cables per NIC follows the HighYield photo's four per mezzanine. Whether all four
  carry lanes (a 16-pair DensiLink carries eight lanes, two OSFP ports' worth) or some are sideband is not stated.
- **The cage end.** Cable-terminated into the cage's rear, the note's lean; a double-ended DensiLink onto a small board just
  behind the cages is the alternative (Amphenol's catalog parts are double-ended; Lenovo names "OSFP Boards").
- **Header, plug and boot sizes** (none published), the **Mirror Mezz stack** (5 mm, Molex's lowest) and footprint, and
  where the receptacles sit on the cards and the mezzanine.
- **The x16 cable's split** (two x8 under one sleeve, a leg per plug) and the bundle diameters, sized by pair count; the tie
  positions. The card end is drawn as right-angle MCIO receptacles. Lenovo shows a "PCIe Riser" in
  the GB300 bay, and NVIDIA's GB200 top view shows an unlabeled small board in a bracket at the rear of each I/O module with two
  cable connectors on its rear edge, which may be such a riser for the BlueField-3. It is not drawn: it had been drawn as where
  the NIC cables landed, which no source supports. If a source names it, it would take the host cables, not the NIC lanes.

Board atlas (`tray-pcb.js`): one mezzanine per board (a terminal for the NIC host buses, whose Mirror Mezz connectors are
hidden under it), the board receptacles and the card receptacles as parts, the riser gone, the BMC's rear header at the
board's inner corner.

Blender (`tools/blender/build-compute.py`): `braided_sweeps` deletes the reference's plain sleeves (DensiLink and MCIO) and
sweeps each braided run again along its polyline (`references/rack-tray-layout.json`, which now carries the DensiLink cables',
the host cables' shared runs and legs and the drive cables' polylines and radii) with UVs along it: 18 sides (14 on the 6 mm
drive cables), a ring wherever the run turns more than 2.5 degrees or every 14 mm, under a braided-sleeve material made by
`braid_images`: a generated 256 px twill tile (2-over-2 strands at ±45 degrees, three each way, with filament streaks and open
gaps between the strands) as base color and normal map, a whole number of tiles round each sleeve. DensiLink: a shiny,
neutral black weave (roughness 0.4) over near-black gaps. MCIO: a looser weave (roughness 0.5) with faint blue, red, orange and
grey conductor bands showing in the gaps. The boots, plugs, headers, receptacles, terminations and ties come from the
reference as drawn; `refine_reference` leaves the cable sweeps unbeveled. `compute-hero-detail.py`: the I/O module's pressed
wall rib starts behind the new notch. Tray GLBs after meshopt: GB200 116k to 145k triangles and 1.67 to 2.30 MB; GB300
1.64 to 2.28 MB (the four braid textures add about 260 kB).

Tests: `tray-cables.test.ts` (new): each NIC's two DensiLink cables leave its mezzanine's front edge vertically, pass the fan
row in their side's channel clear of the fans, and end at their own cage's rear with no board between; every cable's drawn
length is within the note's estimate; the Mirror Mezz stack is one Molex lists, each connector under the mezzanine;
SemiAnalysis' connector counts and the block diagrams' endpoints for the MCIO cables; the host cable passes the fan row in its
center channel, and no MCIO cable runs over a bus converter; the ties sit round their bundles; no cable runs through the
tray's hardware or through another cable. `tray-front-fill.test.ts`: no riser.
`rack-tray-match.test.ts`: the hand-off's front is `nvlFrontForBlender()` (the front less the cables Blender takes as drawn).

Flows moved with the cables: each NIC's Ethernet path runs out of its chip into its header, along its cable (at the side
channel's middle, over the bundle) and through the OverPass termination into the cage; the NIC host path
dives under the mezzanine into its Mirror Mezz connector; the BlueField-3 host path starts at Grace, runs on an inner layer to
the board's MCIO receptacle and along one x8 leg and the x16 cable to the card; the drive paths follow their cables into the card's or
the mezzanine's receptacle. Each has `audit` boxes for the connectors and boards it passes through. The flow gate (`tools/flows.mjs`, tray, GB200 and GB300, every power and
cooling option and the size presets: 10 scenarios) finds 0 defects in 472 flows.

Assets regenerated: `tools/blender/references/tray-gb200.glb`, `tray-gb300.glb`, `rack-tray-layout.json`;
`public/models/compute-tray-gb200.glb`, `compute-tray-gb300.glb` (Blender `build-compute.py -- tray gb200 gb300`, then
`npm run models:compress`); `compute-tray-gb200.blend` and `compute-tray-gb300.blend` re-saved. The rack, H100 and Rubin
references came out byte-identical, so their models were not rebuilt (the rack's pulled tray is the tray GLB). The compute
models' cache key moved to `?v=r10cables`, then `?v=r11braid`. Screenshots: `if_unreal/Docs/audit/shots/compute/after4-tray-*.png`
(first pass) and `after5-tray-*.png` (after the review below).

**Review pass (10/31/2026).** Against the HighYield photos, the first pass (`3e95681`) drew the PCIe cables as flat grey
twinax ribbons that dominated the front half and draped over the bus converters, its DensiLink boots short and glossy and its
braid tight and brownish, with no ties. This pass: the MCIO cables are round braided bundles as the photo shows the board
receptacle's (the x16 host cable split into a leg per plug under heat-shrink boots), routed behind and beside the converters
rather than over them; the DensiLink boots run straight up 10 mm before the bend and are matte; the DensiLink braid is a looser,
shinier, neutral black weave; ties hold each DensiLink bundle at the fan gap and each NIC's pair before its cage; the MCIO plug
latches are narrow stainless levers.

## DGX H100 cabinet and in-row cooling (10/31/2026)

Open item 3 above, done on branch `fix/hw-h100-cabinet`. The audit rows are in `if_unreal/Docs/audit/rack.md` (DGX H100
rack: cabinet, PDUs, chassis depth, width with ears, server stacking, bezel and controls, printed name). The hall's side of
the change (H100 rows in 800 mm cabinets, in-row coolers, audit row H23) is in `hardware-audit-fixes-2026-10-30-hall.md`
under the same heading. Sources, read 10/31/2026:

| Key | Source |
|---|---|
| WS | NVIDIA, DGX SuperPOD: Data Center Design Featuring NVIDIA DGX H100 Systems, White Space Infrastructure, https://docs.nvidia.com/dgx-superpod/design-guides/dgx-superpod-data-center-design-h100/latest/infrastructure.html (`nvidia-superpod-h100-whitespace`, added; page footer "Last updated on Nov 19, 2025"): Rack Standards and Requirements, Racking Servers, Options When Ordering Cabinets, Figures 12, 13 and 16 |
| PL | Same guide, Planning, https://docs.nvidia.com/dgx-superpod/design-guides/dgx-superpod-data-center-design-h100/latest/planning.html (`nvidia-superpod-h100-planning`, added): Table 2 |
| H100UG | NVIDIA DGX H100/H200 User Guide, Introduction (`nvidia-dgxh100-user-guide`): Mechanical Specifications, Power Cord Specification, and the "With a Bezel" figure (`_images/dgx-h100-with-bezel.png`, 2700 x 1226 px), measured in its pixels at 3.34 px/mm (the chassis spans 1,609 px for 482.3 mm), about ±3 mm |

What NVIDIA publishes, in the words used:

- WS: "Cabinets must be at least 24” x 48” (600 mm x 1,200 mm) in size, and at least 48U tall." NVIDIA recommends 32” x 48”
  (800 mm x 1,200 mm) racks "for proper cable management, rPDU placement, airflow management, and service clearance to the
  rear of the systems". "Horizontal rPDUs are typically placed near the top of the rack." Servers go near the bottom, from
  the lowest position the server lift can reach, usually RU 3; a typical high-density rack has two servers at the bottom, a
  3 RU gap in the middle for airflow and two above (Figure 16, also Figure 12). Rail holes 465.1 mm apart (EIA-310); rail
  kits with a 28-32 inch extension range; blanking panels "in each unused RU position". Figure 13: a row of 30 in cabinets
  is a quarter longer than the same row of 24 in cabinets.
- PL, Table 2: four DGX H100 systems per rack, 40.8 kW; a 32-system scalable unit takes 8 racks.
- H100UG: 8U, 356 mm high, 482.3 mm wide max, 897.1 mm deep max; six C19/C20 locking cords, 1,200 mm long.

| Item | Old | New | Source (where in it) |
|---|---|---|---|
| Cabinet | the NVL72 cabinet, 600 x 1,070 mm (`RACK`) | its own, `DGX_RACK.cabinet` 800 x 1,200 mm, 48U, built by `rack.js buildHGX` and drawn by the hall's H100 rows; the 19-inch mounting rails stay at the EIA spacing inside it (front rails 70 mm behind the cabinet front, rear rails 762 mm (30 in) behind them), so the extra width is a side channel either side of the chassis; the neighbor rack, feet, U-number labels and EIA holes follow the cabinet; Blender's stiles, base, cap and side cover read it from `references/rack-tray-layout.json` (`rack.cabinet`) | WS, Rack Standards and Requirements (600 x 1,200 minimum, 800 x 1,200 recommended), Server Mounting Requirements (465.1 mm), Racking Servers (28-32 in rail kits) |
| Elevation | four chassis stacked from 0.16 m with 4 mm gaps (off the U grid by up to 12 mm) | on the U grid: U3-U10, U11-U18, a 3U gap (U19-U21), U22-U29, U30-U37; the management switch in U38; blanking panels in U1-U2, U19-U21 and U39-U48 (a brush-strip manager in U39) | WS, Racking Servers ("usually RU 3"; two at the bottom, a 3 RU gap, two above; Figure 16) and Options When Ordering Cabinets (blanking) |
| Power strips | two 0U vertical strips at x ±0.22 m, 25 mm behind the server rears and inside the chassis width | two 2U horizontal strips on the rear rails near the top, A in U43-U44 and B in U45-U46, twelve C19 outlets each facing the rear; A takes the three supplies on each server's left half, B the right; the busway taps drop their feeds through the roof to each strip's input grip | WS, Racking Servers: "Horizontal rPDUs are typically placed near the top of the rack." Chosen over 0U strips outboard of the chassis because that is the placement NVIDIA's text names |
| Cords | 24 sagging cords from the vertical strips straight to the supplies | each cord leaves its supply's inlet, turns out behind the chassis to the side channel on its strip's side, rises in a lane of its own (lower servers nearer the strips, so no cord crosses another) and runs in behind its strip to its outlet; the pulled server's six are unplugged and not drawn | H100UG (C19/C20); routing representative |
| Chassis depth | 0.84 m (closed servers) | 0.897 m (`DGX_RACK.chassisD`); the closed servers' rear, the rear cages (`rack-optics.js`), the supply handles and the power glow follow it | H100UG: 897.1 mm max |
| Width with ears | 0.44 m body, 30 mm galvanized ears to ±0.26 m (520 mm) | 28 mm ears painted the bezel's tan, out to ±0.241 m (482 mm); the foam bezel 424 mm between them | H100UG: 482.3 mm max; the figure (ears 28 mm, bezel between them) |
| Bezel and controls | two carry handles on the face; a control panel on the foam at x 0.155 m; four ear screws | no handles on the face; three screws per ear on the EIA hole column at 139 mm above, at and 139 mm below center; the power button (status LED), UID button (blue LED) and fault LED on the right ear, 103, 83 and 62 mm above center; the server's LEDs moved there | H100UG figure: "Power button / Status LED", "Unit Identification (UID) button / LED", "Fault LED indicator", "6 x Rack attachment screws" |
| Printed name | "DGX H100" printed horizontally at the upper left | a smooth tan strip 70 x 321 mm, centered 169 mm left of the chassis center, with the NVIDIA wordmark printed up it vertically (reading top to bottom) | H100UG figure: the NVIDIA mark and wordmark up a smooth strip at the left |
| Pulled server | at 0.879 m, 1.015 m out | at U22 (floor 1.003 m), 1.08 m; the tray-level GLB seated there is unchanged (0.9 m deep, within 3 mm of 897.1 mm) | follows the elevation |

Cards: the rack level's "Rack power strips" card gains "Where: horizontal, near the top of the rack" (WS); "DGX H100
servers" gains "Width and depth", "In the rack", "Cabinet" (spec rows) and the front row now names the controls on the right
ear and the logo strip (the "with handles" wording is gone); "Power cords" gains "Lengths as drawn"; the management switch's
"Free units" row cites WS. The hall's "DGX H100 racks" card gains "Cabinet" and "Group of eight racks" rows. Evidence:
`dgx-h100-bezel-rear` and `h100-pdu-cords` rewritten, `dgx-h100-rack-mounting` added.

Left representative, and why:

- **Strip models, unit positions and outlet count.** NVIDIA says horizontal and near the top, nothing more: the 2U size,
  U43-U46, twelve outlets, banks, breakers and meter are representative.
- **Cord lengths.** Routed this way the cords run about 1.3 m (the top server) to 2.5 m (the lowest), longer than the 1.2 m
  cords NVIDIA ships, so a site that puts its strips at the top supplies longer cords; the card says so.
- **Rails and side channels.** Where in the 1.2 m depth the front rails stand (70 mm behind the cabinet front), the rail
  section, and the use of the side channels for the cords and the fiber risers are representative; the rail spacing (30 in)
  sits inside NVIDIA's 28-32 in rail-kit range.
- **Management switch** in U38, right above the servers (NVIDIA's figures show switches at the top of the rack; the site's
  one 1U switch stays representative).
- **The front's details.** Positions are measured from NVIDIA's figure (±3 mm); the foam cells, the wordmark's size and ink
  (the eye mark above it is not drawn), button sizes and the tan are representative.
- **The pulled server** is the server level's tray (0.9 m), 3 mm deeper than the closed chassis; the tray model was not
  rebuilt.

Tests: `hall-rack-face.test.ts` adds "the DGX H100 rack follows NVIDIA's cabinet, elevation and front" (cabinet 0.8 x 1.2 m,
chassis 0.897 m, ears to ±0.241 m, three screws per ear, controls on the right ear, logo strip at the left, no handles; servers
in U3/U11/U22/U30 with the 3U gap and every one of the 48 units a server, the switch or a blank; two 2U horizontal strips above
the switch on the rear rails, each sampled cord outboard of the rails inside the cabinet) and reads the new H100 face record;
`compute-blender.test.ts` (the adjacent-rack check and the contact shadow's samples take each cabinet's own half width);
`compute-framing.js` frames the pulled server's part views from `scene.userData.pulledTray` instead of the old stacking.

Assets regenerated (H100 only): `tools/blender/references/rack-h100.glb` and `rack-tray-layout.json` (`IFX_ONLY=rack-h100
IFX_COMPUTE_SCENES=rack node tools/blender/export-native-reference.mjs --compute`: the JSON changed only in its H100 records
and the new `rack.cabinet`); `public/models/compute-rack-h100.glb` (Blender `build-compute.py -- rack h100`, then
`node tools/compress-models.mjs public/models/compute-rack-h100.glb`); `compute-rack-h100.blend` re-saved;
`public/models/compute-rack-contact-h100.png` re-baked (`bake-contact-shadow.py -- --accel h100`, the new footprint and the
pulled server's new frame). The H100 tray, chip and every GB200, GB300 and Rubin model were not rebuilt. Cache keys:
compute models `?v=r10h100`, contact shadows `?v=cs2`. Blender scripts changed: `build-compute.py` (the H100 cabinet's stiles,
base and cap), `compute-hero-detail.py` (the H100 side cover sized to the cabinet; the old "HGX service perimeter" frame,
which would have covered the right ear's controls, replaced by a thin rim along each bezel's top and bottom),
`bake-contact-shadow.py` (`PULLED['h100']`), `export-native-reference.mjs` (the records above). `rack-inspection-detail.py`
is unchanged.
