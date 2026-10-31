# Hardware audit fixes: the pluggable module, the coherent module and the copper cables (10/30/2026)

Reed approved fixing the hardware drawings the 10/30/2026 accuracy audit found off against public sources ("Yes, let's go
ahead and fix these"). This note covers the optics area: the pluggable module (level 6, both sides, every scenario), the
coherent 800ZR module's shell and length (level 8) and the copper cables (level 9). The audit's tables are
`module_copper.md` and `cpo_coherent.md` (Table C) in the Unreal repo's `Docs/audit/`. Every source below was read on
10/30/2026. Before and after pictures: `C:\Users\reedo\projects\if_unreal\Docs\audit\shots\optics\` (`before-*` from
`main` at 3ef8bef, `after-*` from branch `fix/hw-optics`, same file names).

What did not change: the module's electrical interface (60 contacts, 0.60 mm pad pitch, pad widths, the mating stagger,
the 1.00 mm card), the twin MPO-12 ports at 10.0 mm pitch with the MSA's mirrored channel map, the coherent module's card
edge, label field and LC duplex, and every count the audit found right.

## Sources

- **OSFP MSA**, *OSFP Module Specification Rev 5.22*, 08/09/2025:
  https://www.osfpmsa.org/assets/pdf/OSFP_Module_Specification_Rev5_22.pdf. Read from the PDF's embedded drawings this
  time (the site's earlier reading went through a text mirror). Fig. 3-2 (overall dimensions: "100.40 MAX."),
  Fig. 3-3 and sec. 3.1 (Type 1, 2 and 3 fronts: Type 2 and 3 "116.40 MAX."; "A Type 2 OSFP module provides a maximum
  of 16mm of additional length in the front"), Figs. 3-8 to 3-11 (back of the module), sec. 3.4 and Figs. 3-18 to 3-20
  (open-top heat sink), sec. 12 (riding-heat-sink module, OSFP-RHS). Source id `osfp-msa`.
- **NVIDIA MMS4X00-NM specifications**, mechanical drawings of the finned-top and flat-top twin-port:
  https://networking-docs.nvidia.com/mms4x00nm800g500m/specifications (redirected from docs.nvidia.com). New source id
  `nvidia-mms4x00-nm-specs`. Finned-top, Option 2: 115.11 mm long, 12.95 ± 0.15 mm tall, 22.58 ± 0.10 mm wide, the
  forward stop 9.62 ± 0.10 mm from the back, 149.14 mm with the pull tab. Flat-top, Option 1: (107.80) mm long,
  9.50 +0.10/−0.20 mm tall, a raised nose 12.77 mm tall, 22.58 mm wide, (149.20) mm with the tab.
- **NVIDIA MMS4A00 datasheet** (PDF, drawings pp. 15–18), as read by the audit:
  https://docs.nvidia.com/networking/display/nvidia-mms4a00-1600gbps-2xdr4-twin-port-osfp-2xmpo-1310nm-single-mode-transceiver-up-to-500m.pdf
  Body 116.0 ± 0.3 mm (Options 2 and 3), 118.00 mm (Option 1). Source id `nvidia-mms4a00-datasheet`.
- **NVIDIA MMA4Z00-NS400 datasheet**, p. 15 (single-port flat-top 107.75 × 22.58 × 9.50 mm), as read by the audit:
  https://docs.nvidia.com/mma4z00-ns400-400gb-s-single-port-osfp-400gb-s-multimode-sr4-50m-transceiver.pdf
  Source id `nvidia-mma4z00-ns400-datasheet`.
- **NVIDIA MMS4X00-NS overview**: https://networking-docs.nvidia.com/800gmms4x00ns/overview (the 100 m part; "A
  500-meter version (-NM) is also available"). Source id `nvidia-mms4x00-ns`; the -NM datasheet's sec. 4.6.1 gives the
  label colors (`nvidia-800g-dr8-datasheet`).
- **Juniper/HPE JCO800-QDD-ZR-M-HP parameters**:
  https://www.juniper.net/documentation/ke-apps/hct/optStdParams/stdHtml/JCO800-QDD-ZR-M-HP.html (redirects to
  networkingdocs.hpe.com). OIF 800ZR mode: "Typical Power consumption (W)" 28W, "Maximum Power consumption (W)" 30W;
  800G ZR+ 29 W and 31 W; a QSFP-DD Type 2b module. Source id `juniper-jco800-zr-hp`, already cited by the site.
- **NVIDIA, Copper DAC and LACC Cables Overview**:
  https://docs.nvidia.com/networking/display/400g100gpam4ovdev/copper-dac-and-lacc-cables-overview. DACs: "Thin 30AWG
  wire is used for short lengths up to 1-meter for 800G-to-800G cables", "Thicker 26AWG wire ... for 2- to 3-meters and
  splitters". LACCs: 30 AWG at 3 and 4 m, 26 AWG for 5 m splitters; "Offered in twin-port OSFP for 800G-to-800G
  switch-to-switch links at 3, 4, 5-meter lengths." Source id `nvidia-copper-dac-lacc-overview`.
- **Credo HiWire 800G AEC**, OCP Marketplace: https://www.opencompute.org/products/522/credos-hiwire-800g-aec-cables-straight
  ("32 AWG, 6.8mmOD", 0.5–2.75 m). Source id `credo-hiwire-800g-aec` (secondary, so its row is labeled Reported).

## Changes

| # | What | Old | New | Source and where | Files |
|---|---|---|---|---|---|
| 1 | 800G twin-port lid reach (H100, GB200 switch; H100 NIC) | "1310 nm · 500 m" | "1310 nm · 100 m" | MMS4X00-NS overview: the -NS is the 100 m part, -NM the 500 m one; the level's own reach row already said 100 m | `lid-labels.js` (`moduleReach`), `module-art-direction.js`, evidence `module-lid-labels` |
| 2 | Vera Rubin lid | "OSFP 1.6T / 1310 nm · 500 m" | "OSFP 1.6T", no reach | Module type unpublished; the rate line already names no optics | same |
| 3 | 1.6T (MMS4A00), NS400 and 800G single-port lids | 500 m | unchanged, 500 m | MMS4A00, MMS4X00-NS400, Quantum-X800 transceiver list | — |
| 4 | Fin field | 16 fins, 0.5 mm at 1.3 mm pitch, no side walls above the plate; comment and evidence "pitch not published" | 6 fins 1.00 mm thick at 2.90 mm pitch (outer fins 7.25 mm off the centerline), 1.64 mm side walls, all 13.0 mm tall, slots 3.80 mm deep | OSFP MSA sec. 3.4, Fig. 3-20 ("Heat sink fin pitch"); the cage's EMI fingers follow this pitch (Fig. 5-8) | `tools/blender/reshape-module-shell.py`, `osfp-module-runtime.glb`; comment in `convert-module-twin.py`; evidence `module-exterior-detail`; native `side-module.js` |
| 5 | Twin-port length | 107.8 mm card end to nose; 100.8 mm housing; the card bare 7 mm behind it | 116.0 mm card end to nose; the heat sink runs back over the card as a top guard with a 2.0 mm lead-in slope, the floor as a thin sled, the side walls end at the same forward stop as before | NVIDIA MMS4A00 116.0 ± 0.3 mm; MMS4X00-NM 115.11 mm; MSA Type 2 ≤ 116.40 mm (Fig. 3-3); back of module: MSA Figs. 3-8, 3-9, 3-18 | same GLB; `data.js` 'OSFP body' row; level kicker "11.6 cm long" |
| 6 | Saddle and nose | saddle 9.2 mm long, 4.0 mm deep; nose 18.8 mm | saddle 12.5 mm, 3.6 mm deep; nose 22.0 mm | Scaled from NVIDIA's side views (not dimensioned, so still representative) | same |
| 7 | NIC-side shell (H100, GB200, GB300; Rubin drawn the same way) | the finned 13 mm switch shell | flat top, 107.8 × 22.58 × 9.5 mm, raised nose 12.77 mm; the front stretch is taken back out at runtime | NVIDIA flat-top twin-port drawing (MMS4X00-NM specifications); single-port flat-top 107.75 × 9.50 mm (MMA4Z00-NS400 p. 15); MSA sec. 12, OSFP-RHS 9.5 mm; the site's own data.js already said flat-top for the DGX H100 | `04_COVER_FLAT` in the GLB; `module-shell.js`; `side-module-blender.js`; `data.js` NIC rows and shell card; evidence `module-follows-scenario` |
| 8 | 'OSFP body' row | "107.8 × 22.58 × 13.0 mm", Reported, AscentOptics | finned twin-port "116.0 × 22.58 × 13.0 mm" (Spec: MMS4A00, MMS4X00-NM, MSA); NIC flat top "107.8 × 22.58 × 9.5 mm; nose 12.8 mm" (Spec: MMS4X00-NM flat-top, MMA4Z00-NS400, MSA); new fins row (Spec: MSA Fig. 3-20) | as above | `data.js`, `sources.js` (PART_SOURCES), `osfp-size.js` comment |
| 9 | Coherent body | 107.8 mm lower case under a 100.8 mm cover, 7 mm overhang; 122 mm with the tab against a cited 116 mm bound | 100.4 mm, the MSA's Type 1 maximum, cover and case the same length; about 115 mm with the tab | OSFP MSA Fig. 3-2 ("100.40 MAX."); Cisco OSFP 800G data sheet Table 6 (116 mm with tab, already cited) | `side-coherent.js`, `build-links.py`, `osfp_parts.py` (`length=`), `coherent-hardware.glb`, `side-links-blender.js`; `data.js` "Body length, MSA Type 1" row; evidence `coherent-pull-tab`, `coherent-module-layout` |
| 10 | Coherent board, to fit 100.4 mm | card-edge pads 5.5 mm long; DSP package 17 mm; optical dies 9 mm; laser boot 5 mm | pads about 2.35 mm (the MSA's are about 2 mm); DSP 15 mm; dies 8 mm; boot 4 mm; every fiber keeps its bends (≥ 3 mm, design rules) | Representative parts (not public); the pads follow MSA Fig. 3-21 better than before | same |
| 11 | 800ZR module power | 24–25 W (FiberMall) | 28 W typical, 30 W max (Juniper, OIF 800ZR mode); FiberMall's 24–25 W kept as a second row; heat model total 28 W, DSP 19.75 W | Juniper/HPE parameters page, already cited by the site for reach | `data.js` (`zrPower`), `heat.js`, `links-media.js` (23–28 W at 800ZR) |
| 12 | Copper wire gauge | one 30 AWG-class cable for DAC, ACC and AEC | AEC drawn at 32 AWG in a 6.8 mm cable (insulation, foil, drain and jacket scaled); DAC and ACC 30 AWG; captions read "· 30 AWG" / "· 32 AWG"; gauge rows on each card | Credo HiWire 800G AEC (32 AWG, 6.8 mm OD); NVIDIA: 30 AWG DACs up to 1 m, 26 AWG at 2–3 m; LACCs 30 AWG at 3–4 m | `side-geometry.js` (`COPPER_TWINAX`), `side-copper.js`, `build-links.py`, `copper-hardware.glb`; evidence `copper-head-layout` |
| 13 | Copper plug class | cards quoted NVIDIA's LACC and 800G-class / 200G-per-lane figures beside a 4-lane QSFP112 drawing, without saying so | rows "NVIDIA’s LACC, form factor: twin-port OSFP only; the plug drawn here is a 4-lane QSFP112" and "Plug as drawn: QSFP112 ... the reach and power rows are for 800G-class and 200G-per-lane cables" | NVIDIA DAC/LACC overview | `data.js`; evidence `copper-head-layout` |

Assets regenerated (the Unreal app re-exports these levels): `public/models/osfp-module-runtime.glb` (uncompressed, as
shipped; `tools/blender/osfp-module-complete.blend`), `public/models/coherent-hardware.glb` (with
`tools/blender/references/coherent-internals.glb` and `coherent-hardware.blend`), `public/models/copper-hardware.glb`
(with `references/copper-internals.glb` and `copper-hardware.blend`). Cache keys: module `audit1030`, coherent `v=21`,
copper `v=22`.

How the module asset was made: `tools/blender/reshape-module-shell.py` runs once on the GLB that `add-lane-cells.py`
exported (main at 3ef8bef) and refuses to run twice. It maps every board, base, gap-pad and pull-tab vertex, and every
route, anchor and contact in the `ifx` metadata, through one length map (identity behind x = 39.6 mm, +8.2 mm ahead of
42.9 mm, linear between, a zone only the fiber bundle, the board laminate and the base's long rails cross), rebuilds the
finned cover and nose, adds the flat cover, and records the map in `metadata.shell.lengthMap`. The NIC side applies its
inverse at runtime (`module-shell.js`), so the switch and NIC sides share one board and one set of conductors. The
Blender round trip keeps every mesh's triangles; some meshes' vertex splits changed, and the lane, glow and engine tests
pass on the new asset.

## Left representative or open, and why

- **The copper heads are still QSFP112 plugs.** Done 10/31/2026: see "Copper heads as twin-port OSFP (10/31/2026)"
  below. (The plan was: (1) give `side-geometry.js` an OSFP head (card 18.77 mm at the contacts, 16 pairs on two
  banks at the module's lane pitch); (2) reuse the module's contact layout for the card edge; (3) author the shell in
  `build-links.py` from the module's base and a flat top, finned for the switch end; (4) move every reach, power and
  gauge row to the twin-port parts they quote (NVIDIA MCA4J80 LACC, MCP4Y10 DAC, Credo HiWire O-O AEC); (5) re-export
  and rebuild as above.)
- **2–3 m DACs use 26 AWG**, which the drawing does not show: a 26 AWG pair is about 2.4 mm wide, wider than the cards'
  1.5 mm pair pitch, so drawing it means terminating pairs on both card faces. The DAC is named a 1 m cable instead.
  Rechecked 10/31/2026 on the OSFP card: the pairs now do terminate on both faces, but at the module's 1.8 mm lane pitch
  a 2.4 mm pair still does not fit; the DAC and ACC are drawn at their 30 AWG lengths (MCP4Y10 0.5–1.5 m, MCA4J80 3–4 m).
- **The forward-stop position** on the module (MSA: 9.62 mm from the back; NVIDIA's drawings agree) is not moved: the
  base's full-height walls still end 7.0 mm ahead of the card end. The audit did not check it; it is a short follow-up
  in `reshape-module-shell.py`. Done 10/31/2026: see the same section.
- **Fin slot depth** follows the MSA's (3.80) mm reference; the MSA lets a maker change heat-sink height and length.
  NVIDIA's side views do not dimension it.
- **The flat top's ramp and nose length** are scaled from NVIDIA's flat-top side view, not dimensioned.
- **Vera Rubin's NIC module** is drawn flat-top like every published NVIDIA NIC-side module; its type is unpublished.
- **The coherent pluggable keeps the module's finned cover** (Reed's call, 10/02/2026) though the one 800ZR OSFP found by
  photo is flat-topped; its 100.4 mm Type 1 length is the MSA's maximum, not a vendor drawing (no 800ZR OSFP drawing was
  found). The MSA's Fig. 3-2 note says its 100.40 mm applies to Type 1 and Type 2 modules, while Fig. 3-3 and sec. 3.1
  give Type 2 16 mm more; this note follows Fig. 3-3 and the text, as NVIDIA's 115–118 mm twin-ports do.
- **Coherent layout**: the DSP, die, pad and boot sizes changed to fit the shorter body are representative, as before.
- **Not touched from the audit's smaller rows**: the module's pull-tab shape (Reed's documented choice), the card-edge
  width and neck (18.77 mm with a 16.25 mm neck), the MPO's male pins and 8° APC face, the QSFP112 top-face power pads
  and RX lane order, and the copper plug's reference length.

## Copper heads as twin-port OSFP (10/31/2026)

The copper level's three heads were 4-lane QSFP112 plugs while their cards quoted 800G-class twin-port cables. Each head
is now drawn as the OSFP plug of the part its card quotes, and every reach, power and gauge row quotes that part. The
same pass moved the pluggable module's forward stop. Branch `fix/hw-copper-osfp` (from `fix/hardware-audit-2026-10-30`
at 33bb705). Before and after pictures: `C:\Users\reedo\projects\if_unreal\Docs\audit\shots\copper\`
(`after2-before-L9-*` from 33bb705, `after2-L9-*` from this branch, same view names).

### Sources (read 10/31/2026)

- **NVIDIA MCP4Y10-Nxxx** (passive DAC, 2x400G twin-port OSFP to twin-port OSFP), overview:
  https://networking-docs.nvidia.com/mcp4y10nxxx2x400pub ("0.5, 1, 1.5, and 2-meter lengths"; "Based on 8-channels of
  100G-PAM4 modulation"; last updated 08/31/2026). Source id `nvidia-mcp4y10`.
- **NVIDIA MCP4Y10-Nxxx specifications**: https://networking-docs.nvidia.com/mcp4y10nxxx2x400pub/specifications. Power
  consumption 0.1 W max; Minimum Bend Radius table: 0.5–1.5 m 30AWG, 2x8 pairs, 7.2 mm cable; 2.0 m 26AWG, 2x8 pairs,
  8.9 mm; mechanical drawings, Option 1 finned top (13.00 +0.10/−0.20 mm tall, 22.58 ± 0.10 mm wide, 100.0 mm metal
  body, (10.6) mm from the back to the forward stop, 138.40 mm to the end of the backshell, (155.00) mm overall, 22.80 mm
  over the two cable exits), Option 2 flat top (9.50 +0.10/−0.20 mm tall, 100.0 mm, 84.40 mm to its raised front),
  Option 3 finned (two cables, a black pull loop marked 800G on the backshell). Source id `nvidia-mcp4y10-specs`.
- **NVIDIA MCP4Y10-Nxxx ordering information**: https://networking-docs.nvidia.com/mcp4y10nxxx2x400pub/ordering-information
  (-N00A, -N001, -N01A, -N002 and the -FLT "flat top" versions; last updated 10/01/2025). Source id `nvidia-mcp4y10-ordering`.
- **NVIDIA MCA4J80-Nxxx** (linear active copper cable, LACC), overview, re-read:
  https://networking-docs.nvidia.com/mca4j80nxxx800pub ("800Gbps Twin-port 2x400Gbps OSFP to 2x400Gbps OSFP InfiniBand
  LACC"; "1.5 Watts max per end"; "to 3, 4, and 5 meters"; "For lengths less than 3 meters, use passive DAC cables.";
  "Thin 30AWG is used for 4m lengths and thicker 26AWG for 5m."). Source id `nvidia-mca4j80n-datasheet`.
- **NVIDIA MCA4J80-Nxxx specifications**: https://networking-docs.nvidia.com/mca4j80nxxx800pub/specifications (power
  1.5 W max; MCA4J80-N003 and -N004 "30AWG, 2x8pairs", 7.2 mm; -N005 "26AWG, 2x8pairs", 8.9 mm). Source id
  `nvidia-mca4j80n-specs`.
- **NVIDIA MCA4J80-Nxxx ordering information**: https://networking-docs.nvidia.com/mca4j80nxxx800pub/ordering-information
  (-N003/-N004/-N005, -N003-FLT "flat top", -N003-FTF "flat to finned"). Source id `nvidia-mca4j80n-ordering`.
- **Credo HiWire CLOS AEC, 800G OSFP to 800G OSFP (CAC8XX321A1A-B0-HW), product brief**, REV 012623, read from a
  distributor's copy: https://stordis.com/wp-content/uploads/2024/03/credo-hiwire-clos-aec-800g-cac8xx321a1a-b0-product-brief-1.pdf
  (Credo's own copy, credosemi.com/documents/Credo-HiWire-CLOS-AEC-800G-CAC8XX321A1A-B0-Product-Brief.pdf, returned 404).
  "800G OSFP PAM4 to 800G OSFP PAM4"; "8 lanes of 106G-PAM4 signal in each direction"; "Typ. 10W power dissipation each
  end"; "Recognizable, purple LSZH jacket"; lengths 0.5–2.5 m, all 32 AWG; cable type "16P 32AWG", 6.8 mm; its drawing
  shows a 100 mm OSFP body 13.0 mm tall and one cable. Source id `credo-clos-aec-800g-brief`. The OCP listing already
  cited (`credo-hiwire-800g-aec`) gives the same 32 AWG, 6.8 mm cable as "HiWire 800G O-O".
- **OSFP MSA rev 5.22**, re-read from the PDF (`osfp-msa`): Fig. 3-8 (forward stop, datum B, 9.62 ± 0.10 mm from the
  back of the sled; the top guard 10.61 mm and the card (9.80) mm behind it; the guard's underside 8.20 +0/−1.00 mm above
  the bottom; the card's mid-plane 3.90 mm above it), Fig. 3-9 (the connector keep-out, 6.60 mm min. above a 1.20 mm max.
  sled, starting 5.00 mm max. behind B), Fig. 3-10 ("the left and right vertical side walls of the bottom case"), Figs.
  3-11 and 3-24 (card 18.77 mm at the contacts, 16.25 mm neck), Fig. 3-14 (pads 1–30 on the bottom face, 31–60 on top),
  sec. 12.2 and Fig. 12-6 (OSFP-RHS: "the location of the datum B (forward stop of the module) is shifted 5.7mm"),
  Table 3-3 ("OSFP copper cables ... Black"), Table 15-3 (2x400G: lanes 1–4 port 1, 5–8 port 2).
- **NVIDIA MMS4X00-NM specifications**, re-read (`nvidia-mms4x00-nm-specs`): the finned top view dimensions the forward
  stop 9.62 ± 0.10 mm from the back; the side views give 44.59 ± 0.08 mm from it to the latch feature (finned) and 50.29
  ± 0.08 mm on the flat top, which puts the flat top's stop 5.7 mm nearer the back, 3.92 mm, as the MSA's RHS rule says.
- **NVIDIA Copper DAC and LACC Cables Overview**, re-read (`nvidia-copper-dac-lacc-overview`): every quote the cards use
  is still on the page (last updated 11/18/2025).

### Changes

| # | What | Old | New | Source | Files |
|---|---|---|---|---|---|
| 1 | Which part each head is | three generic QSFP112 plugs | DAC end: NVIDIA MCP4Y10 twin-port, flat-top version (-FLT, the NIC end NVIDIA makes for the DGX H100's cages); ACC end: MCA4J80 LACC at a switch, finned; AEC end: Credo's 800G OSFP CLOS AEC, finned | MCP4Y10 and MCA4J80 ordering pages; MMA4Z00-NS ("flat-top transceivers, ACCs, and DACs in the DGX H100"); Credo brief | `side-geometry.js` (`COPPER_HEAD_KIND`), `side-copper.js`, `build-links.py` (`TOPS`) |
| 2 | Shell | 18.4 × 8.5 mm two-piece clamshell | OSFP: 22.58 mm wide; 13.0 mm finned with the MSA's open-top fin field (six 1.00 mm fins at 2.90 mm between 1.64 mm walls, 3.80 mm slots, 2.0 mm rear lead-in), 9.5 mm flat with a raised front; bottom case walls end at the forward stop, 9.62 mm from the back (flat top, an OSFP-RHS: 3.92 mm); behind it only the 1.0 mm sled and the guard, its underside 8.2 mm up | MSA Figs. 3-8, 3-10, 3-20, 12-6; MCP4Y10 Options 1 and 2 | `build-links.py` (`osfp_lower_case`, `osfp_cover`), `side-copper.js` (native stand-in) |
| 3 | Length | 60 mm clamshell "shortened for the diagram" | still shortened: a 60 mm metal body (NVIDIA: 100.0 mm) and an 11.5 mm black backshell (NVIDIA: to 138.40 mm), 22.80 mm wide over the cables | MCP4Y10 drawings | same |
| 4 | Card edge | 38 contacts, 19 a face at a representative 0.8 mm | the OSFP pin list (60 contacts, 58 pads with the power pairs joined) on the pluggable module's own contact layout: 30 a face at 0.60 mm, 0.38 mm wide, grounds 2.25 mm long, power 1.95 mm, signal 1.40 mm; 18.77 mm card with a 16.25 mm neck, 1.00 mm thick; a test checks every pad against the module asset's contacts | MSA Figs. 3-11, 3-14, 3-22 to 3-24; module metadata | `side-geometry.js` (`OSFP_PADS`, `PAD_SPAN`, `COPPER_CARD`) |
| 5 | Lanes and routing | 4 pairs each way, all terminating on the top face, bottom-face pads reaching it through vias | 8 each way on two banks, the card's two faces, at the module's 1.8 mm lane pitch; transmit on the right half seen from the host (the pin list's orientation: it was drawn on the left), receive on the left; each pair runs straight from its pads to its rear termination on its own face; a bottom-face pair that reaches a top-side chip jogs half a pitch outward past the neck, climbs a via, crosses the chip and comes back down | MSA pin list; routing representative | `side-geometry.js` (`COPPER_LANES`, `COPPER_Z`), `side-copper.js` |
| 6 | Chips | ACC redriver over the receive half (4 lanes); AEC retimer 15 mm wide | ACC: one leaded QFN redriver over all 8 receive lanes ("an additional IC in each end"); AEC: one lidded BGA retimer 18.4 mm wide across all 16 | NVIDIA LACC overview; sizes representative | `side-geometry.js` (`copperChip`), `build-links.py` |
| 7 | Cable exits | one 8-pair cable per head | twin-port heads: two cables of 8 pairs, 7.2 mm, one per 400G port (lanes 1–4, 5–8), 10.4 mm apart; port 1's transmit pairs cross over (top face) or under (bottom face) the other port's to reach their cable. AEC: one cable of 16 pairs, 6.8 mm, in Credo's purple jacket | MCP4Y10 and MCA4J80 "2x8pairs"; MSA Table 15-3; Credo "16P 32AWG", "purple LSZH jacket" | `side-geometry.js` (`copperCables`, `copperPackSlots`, `copperPairRoute`), `build-links.py` (`TWINAX`, `cable_cutaway`, `cable_end_section`) |
| 8 | Pull tab | dark grey flat tab under the boot | black (MSA Table 3-3), a flat strap with a grip on top of the backshell, as NVIDIA's drawings put the release | MSA Table 3-3; MCP4Y10 drawings | `build-links.py` (`copper_pull`, `osfp_backshell`) |
| 9 | Power rows | DAC ≈0.1 W per end (NVIDIA overview); ACC "a couple of watts per end, ≈3 m at 200G/lane" (Vik's Newsletter); AEC "≈20 W per end at 200G/lane; 2.5–3.5 W" | DAC 0.1 W max per end (MCP4Y10); ACC 1.5 W max per end (MCA4J80); AEC typically 10 W each end (Credo). Heat model: ACC 2 → 1.5 W; AEC stays 10 W, now sourced | as listed | `data.js`, `heat.js` (`PART_W.copper`) |
| 10 | Reach rows | DAC "0.5–2 m (1–2 m typical)" (Flexoptix, NVIDIA overview) | DAC 0.5, 1, 1.5 and 2 m (MCP4Y10); ACC 3, 4 and 5 m (MCA4J80); AEC 0.5–2.5 m (Credo; OCP listing to 2.75 m) | as listed | `data.js` |
| 11 | Gauge rows | NVIDIA's family rules (30 AWG to 1 m; 26 AWG 2–3 m) | per part: MCP4Y10 30 AWG at 0.5–1.5 m, 26 AWG at 2 m; MCA4J80 30 AWG at 3–4 m, 26 AWG at 5 m; Credo 32 AWG, one 16-pair 6.8 mm cable | as listed | `data.js` |
| 12 | Plug rows | "Plug as drawn: QSFP112 ... the reach and power rows are for 800G-class and 200G-per-lane cables" (assumed); "NVIDIA's LACC, form factor: twin-port OSFP only; the plug drawn here is a 4-lane QSFP112" | one "Plug as drawn" row per card, Spec, naming the part, top and ports | as listed | `data.js`, `evidence.js` (`copper-head-layout`), `sources.js` |
| 13 | Module forward stop | the bottom case's walls ended 7.0 mm ahead of the card end, the cover's skirt band and 6.3 mm underside ran back to it | walls end 9.62 mm from the back (switch, finned); the skirt ends there too and the guard's underside behind it is 8.2 mm; the NIC side's flat top (OSFP-RHS) has its stop 3.92 mm from the back, its skirt and guard to match | MSA Figs. 3-8, 3-9, 3-10, 12-6; NVIDIA MMS4X00-NM drawings | `reshape-module-shell.py` (metadata `shell.forwardStop`), `module-shell.js`, `osfp-module-runtime.glb`, `osfp-module-complete.blend`; evidence `module-exterior-detail` |

Assets regenerated: `public/models/osfp-module-runtime.glb` (from the GLB at 3ef8bef, through the amended
`reshape-module-shell.py`; uncompressed as shipped) and `tools/blender/osfp-module-complete.blend`; then
`public/models/coherent-hardware.glb` and `tools/blender/coherent-hardware.blend` (its cover is imported from the
module, so it picks up the trimmed skirt and the raised guard; nothing else of it changed); then
`tools/blender/references/copper-internals.glb` (`node tools/blender/export-copper-reference.mjs`),
`public/models/copper-hardware.glb` and `tools/blender/copper-hardware.blend`
(`blender -b --factory-startup --python tools/blender/build-links.py`), then `npm run models:compress`. Cache keys:
module `audit1031`, coherent `v=22`, copper `v=23`.

Checks: 1,798 tests pass (1,792 before; new: the copper shell's width, forward stop and guard; its cover heights and
fin slots; two cable exits and the black pull; every card-edge pad against the module asset's contacts; the module's
forward stop on both sides), typecheck clean, `npx tsx tools/claims.mjs` 0 problems, and the browser flow gate for the
level (`ONLY_SCENE=9 QUICK=1 node tools/flows.mjs`) 100 flows, 0 defects.

### What stays representative or open

- **Length.** The heads are to scale across and up, not along: the body is drawn 60 mm (100.0 mm) and the backshell
  11.5 mm (38.4 mm), so the card and cable transition fit the level's frame.
- **Inside the head.** No teardown of these cables is public: the chips' packages, sizes and places, the card's routing
  (the half-pitch jog and vias for bottom-face pairs, the termination, the drain-wire pads), which ring slot each pair
  takes in its cable, the crossover of port 1's transmit pairs and the strain reliefs are drawn as typical.
- **The flat top's raised front** is scaled from NVIDIA's MCP4Y10 flat-top side view (84.40 mm to it), not dimensioned;
  the finned head's flat front plate with two screws follows Option 3's top view.
- **The AEC is not a twin-port.** Credo's 800G OSFP AEC is one 800G port with one 16-pair cable, so its head has one cable
  exit; only NVIDIA's twin-port DAC and LACC have two.
- **26 AWG** (the 2 m MCP4Y10, the 5 m MCA4J80) is still not drawn: a 26 AWG pair, about 2.4 mm wide, does not fit the
  1.8 mm lane pitch on a face, so the DAC and ACC are drawn at their 30 AWG lengths.
- **Found, not moved: the module's card height.** MSA Fig. 3-8 and NVIDIA's side view put the paddle card's mid-plane
  3.90 mm above the module's bottom; the module asset draws it 2.2 mm up. Moving it means moving the board, every route
  and anchor; left for a later pass. (The copper heads draw their card lifted clear of the shell, exploded, so they do not
  show it either way.) The module's signal pads also start 7.93 mm behind its new forward stop, where Fig. 3-14 gives
  8.40 ± 0.18 mm from B to the pads' leading edge: within half a millimeter, left.
- **The coherent module's own lower case** still runs its walls to the card end, with a representative "forward stop
  wall"; only its imported cover changed here.
