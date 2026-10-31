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
3. **DGX H100 cabinet and PDUs.** NVIDIA requires at least 600 x 1,200 mm (recommends 800 x 1,200 mm); the rack level
   draws the 1,070 mm NVL72 cabinet, which the hall also takes its rack depth from (`RACK`, `hall-rack-face.test.ts`). Plan:
   a per-generation cabinet (`DGX_RACK.cabinet` 0.8 x 1.2 m) in `rack.js buildHGX` and the hall's H100 rows, horizontal
   rPDUs near the top or 0U strips outboard of the chassis in the 800 mm width; with it the closed chassis depth 0.897 m,
   ears at ±0.241 m and the bezel (no face handles, controls on the right ear, vertical logo strip).
4. **Vera Rubin tray items** from the audit: 8 SOCAMM modules per Vera (2 drawn), the BlueField-4 one bay further back.
5. **Hall rack faces.** The hall's NVL72 face rows follow `nvl72-layout.js`; `references/hall-layout.json` was re-exported,
   but `public/models/hall-finish.glb` (the hall's relief) was not rebuilt here (the hall area owns it): after merging,
   rerun `export-native-reference.mjs --hall` and `build-hall-finish.py`.

## Assets regenerated

`tools/blender/references/{rack,tray}-{gb200,gb300,rubin,h100}.glb`, `rack-tray-layout.json`, `hall-layout.json`;
`public/models/compute-{tray,rack}-{gb200,gb300,rubin,h100}.glb` (Blender `build-compute.py -- tray rack`, then
`npm run models:compress`); `public/models/compute-rack-contact-gb200.png` (`bake-contact-shadow.py`, the pulled tray now
sits 22 cm higher). The `.blend` sources were re-saved.
