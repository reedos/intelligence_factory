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

- **The copper heads are still QSFP112 plugs.** Redrawing them as NVIDIA's twin-port OSFP LACC (and twin-port OSFP DACs
  and AECs) is a redesign: a 22.58 mm shell, a 60-contact card (the OSFP pinout the module already carries), 16 pairs
  each way, two cable exits per twin-port head, the black OSFP copper tab (MSA Table 3-3), and new pair routing and
  Blender clamshells. Plan: (1) give `side-geometry.js` an OSFP head (card 18.77 mm at the contacts, 16 pairs on two
  banks at the module's lane pitch); (2) reuse the module's contact layout for the card edge; (3) author the shell in
  `build-links.py` from the module's base and a flat top, finned for the switch end; (4) move every reach, power and
  gauge row to the twin-port parts they quote (NVIDIA MCA4J80 LACC, MCP4Y10 DAC, Credo HiWire O-O AEC); (5) re-export
  and rebuild as above. Until then the cards say which class each row belongs to.
- **2–3 m DACs use 26 AWG**, which the drawing does not show: a 26 AWG pair is about 2.4 mm wide, wider than the cards'
  1.5 mm pair pitch, so drawing it means terminating pairs on both card faces. The DAC is named a 1 m cable instead.
- **The forward-stop position** on the module (MSA: 9.62 mm from the back; NVIDIA's drawings agree) is not moved: the
  base's full-height walls still end 7.0 mm ahead of the card end. The audit did not check it; it is a short follow-up
  in `reshape-module-shell.py`.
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
