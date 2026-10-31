# NVL72 compute tray internal cables: what they are, what they look like, how long they run

Research note, 10/31/2026. Scope: the high-speed cables inside the GB200 NVL72 and GB300 NVL72 1U compute tray (NIC to
front OSFP cages, PCIe to the BlueField-3 and the E1.S drives) and their board connectors, for the 3D tray drawing
(`src/scenes/tray.js`, `src/scenes/nvl-tray-layout.js`). It answers Reed's questions: what the source for "flyover/MCIO"
is, what the board connectors look like, how long the cables run, and whether the signals can really ride those cables at
these data rates.

**How to read this note.** Confidence labels: **vendor** (NVIDIA, Amphenol, Molex, Lenovo, Supermicro, TE or another maker
states it), **spec** (SNIA SFF, IEEE 802.3, OIF, PCI-SIG), **secondary** (an analyst or the press reports it),
**seen** (visible in a vendor render or a photo, but not stated in words), **inferred** or **estimate** (mine). To keep
within quoting limits, statements are given as close paraphrases with an exact locator (section, table row, slide or
figure callout). Figure labels, part numbers and datasheet values are reproduced as data. There is one verbatim quote.
"Read here" means I opened the source in this session; "research pass" means a helper agent in this session read it and
reported the locator, and I did not re-open it; "snippet" means only a search-result excerpt was seen, so it is
unverified.

---

## Short answers

1. **The source for "flyover" is SemiAnalysis, and it is right, but the cable is not MCIO.** SemiAnalysis (7/17/2024) says
   the ConnectX-7/8 chips sit on a mezzanine board on the Bianca board through Molex Mirror Mezz connectors, and that their
   lanes run to the front OSFP cages over **DensiLink** cables. **DensiLink is an Amphenol product** (DensiLink(R)
   OverPass(R) Assemblies): a 16-differential-pair near-chip board connector and twinax cable system, rated for 56G and
   112G with 224G in development. NVIDIA's own DGX H100 and DGX B200 guides also use DensiLink cables from ConnectX-7 to
   the OSFP cages. **MCIO (SFF-TA-1016) is a different connector**, used in these trays for PCIe (SemiAnalysis' Bianca
   diagram: one "MCIO x16" and two "SlimSAS PCIe x8" per board; GB300 diagram: two "MCIO x16" per superchip). SemiAnalysis
   says outright that NVIDIA did not use the typical MCIO x16 connectors for the NICs.
2. **What they look like.** Real photos of an early GB200 tray show the NIC cables as **round black cables, about 10 mm
   across, in black braided ("snakeskin") sleeving with black heat-shrink at the ends**, four per NIC mezzanine, plugging
   down into the mezzanine's front edge and passing **through the gaps in the fan row**. Amphenol's DensiLink datasheet
   matches: the cable is bundled by wraps or a snakeskin jacket, the plug has a polypropylene pull tab, the board connector
   has a stainless-steel frame. NVIDIA's top-view renders show the same thing simplified: many round black cables from the
   NIC area through the fan gaps into both front bays. Nothing shows flat ribbons on these routes.
3. **Length.** No vendor publishes a length or part number for any internal cable in these trays. From the tray geometry
   and the routes in the photos, a NIC-to-cage cable runs **about 0.45 to 0.6 m** (estimate; up to about 0.7 m for one
   that crosses to the far bay). The BlueField-3 host cable on GB200 runs about 0.4 to 0.45 m, and the GB300 E1.S cables
   (drive to ConnectX-8 on the mezzanine) about 0.4 to 0.47 m.
4. **Can the signals ride those cables? Yes; the cables are why they can.** At 100G per lane (Nyquist 26.6 GHz) and 200G
   per lane (53.1 GHz) a 45 to 60 cm route on even the best PCB laminate costs about 20 to 43 dB, far past the
   chip-to-module budgets, while twinax loses roughly 5 to 10 times less per unit length. Amphenol's own slide puts the
   reach of a 16 dB host channel at 29 GHz at 1456 mm on 32 AWG twinax versus 160 to 320 mm on PCB. Counting the extra
   connector transitions Reed raised (about 0.5 to 1 dB each, with a few more reflection points), the cabled channel
   still comes out around 7 to 11 dB at 26.6 GHz and 8 to 15 dB at 53 GHz, against 19 to 43 dB for all-PCB.

---

## Sources

Accessed 10/31/2026 unless noted. Dates are publication or revision dates as the source shows them.

| # | Title | Publisher | URL | Date | What it shows | How read |
|---|---|---|---|---|---|---|
| S1 | GB200 Hardware Architecture - Component Supply Chain & BOM | SemiAnalysis (Patel, Chu, Tseng et al.) | https://newsletter.semianalysis.com/p/gb200-hardware-architecture-and-component | 7/17/2024 | NIC mezzanine on Mirror Mezz; DensiLink cables to the front OSFP cages; MCIO only for custom-NIC adapter boards; OverPass flyovers in the NVSwitch tray; 5,184 NVLink copper cables | read here (free part) |
| S2 | "GB200 Bianca Board" diagram, in S1 | SemiAnalysis | https://substack-post-media.s3.amazonaws.com/public/images/878d17ca-bec2-426d-aaa6-55d2ddcf1414_1018x830.png | 7/17/2024 | Labels: mezzanine board with two CX-7; one "DensiLink connector" at the mezzanine's front edge per CX-7; "MCIO x16"; two "SlimSAS PCIe x8"; "8x connector"; "Grace-Grace C2C Connector"; "NVLink5 Connector"; BMC | read here |
| S3 | Photo credited "Source: HighYieldYT", in S1 (Backend Networking section) | SemiAnalysis / HighYield | https://substack-post-media.s3.amazonaws.com/public/images/ac7b70d0-3203-4ef8-b096-d845aed55c16_2048x1536.jpeg | 7/17/2024 | Real GB200 tray, bare boards: black NVIDIA mezzanine in front of each Grace, four braided cables per mezzanine through the fan gaps | read here |
| S4 | "GB300 Reference Board" diagram (SemiAnalysis watermark), reproduced by Naddod | SemiAnalysis via Naddod | https://resource.naddod.com/images/blog/2025-03-28/gb300-reference-board-011080.png | 3/28/2025 (image path) | Labels: CX-8 pair on a mezzanine per Grace; one "DensiLink connector" per CX-8 at the front edge; two "MCIO x16" per superchip; HMC; "NVLink5 Connector"; "SXM7 Puck" | read here; original SemiAnalysis article not identified |
| S5 | DGX GB Rack Scale Systems User Guide, Hardware | NVIDIA | https://docs.nvidia.com/dgx/dgxgb200-user-guide/hardware.html ; figures `_images/hardware-compute-tray-top.png`, `-top-gb300.png`, `-block-diagram.png`, `-block-diagram-gb300.png` | page updated 9/17/2026 (research pass) | Top-view renders: "4 x ConnectX-7 network cards", "Fan modules", "BlueField 3 and OSFP Transceivers"; black round cables NIC area to front bays | read here (images) |
| S6 | DGX H100/H200 User Guide, Introduction (Network Modules) | NVIDIA | https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html ; figure `_images/network-modules-2.png` | n/a | DensiLink cables run from the ConnectX-7 cards straight to the OSFP connectors; each cable carries two ports, one per ConnectX-7; figure callout "2 ports per DensiLink cable" | read here |
| S7 | DGX B200 User Guide, Introduction | NVIDIA | https://docs.nvidia.com/dgx/dgxb200-user-guide/introduction-to-dgxb200.html | n/a | Internal DensiLink cables join the dual-port OSFP interface to the individual ConnectX-7 cards | read here |
| S8 | DensiLink(R) OverPass(R) Assemblies (product page) | Amphenol CS | https://www.amphenol-cs.com/product-series/densilink-overpass.html | n/a | Double-ended cabling interconnect from chip site to external port; eight channels; 16 DP, 32 DP in development; 56G/112G, 224G anticipated; pairs with QSFP-DD or QSFP OverPass interfaces; removes need for retimers and low-loss PCB | read here (browser) |
| S9 | DensiLink OverPass datasheet (doc code HSIOCNDLKOPAMBY033022A4) | Amphenol CS | https://cdn.amphenol-cs.com/media/wysiwyg/files/documentation/datasheet/inputoutput/hsio_densilink_overpass.pdf | code suggests 3/30/2022 (inferred) | Materials (stainless board-connector frame, polypropylene pull tab, thermoplastic housings, silver/tin-plated copper, aluminized Mylar shields, fluoropolymer insulation); 93 ohm; 25 mating cycles; snakeskin jacket or wraps; part numbers V59-Y1021, V59-YD001, V59-DAZ01, V59-DAZ11, V59-DAZ18 | read here (text extracted in the browser) |
| S10 | Amphenol OverPass (slide deck, V. Chandrasekar) | Amphenol CS | https://cdn.amphenol-cs.com/media/wysiwyg/files/documentation/datasheet/inputoutput/overpass_presentation.pdf | January 2022 (slide footer) | PCB reach limited at 56G and up; reach of a 16 dB host channel at 29 GHz: 1456 mm on SpectraStrip EXD 32 AWG 95 ohm twinax vs 320/200/160 mm on ultra-low/low/medium-loss PCB; near-chip connector families (MCIO, Flash, micro-LinkOVER, DensiLink); DensiLink 112G, 16 DP, fits under a heat sink | read here |
| S11 | Mirror Mezz Connectors (product page) and datasheet 987652-0673 Rev. 3 | Molex | https://www.molex.com/en-us/products/connectors/board-to-board-connectors/mirror-mezz-mirror-mezz-pro-connectors ; https://www.molex.com/content/dam/molex/molex-dot-com/en_us/pdf/datasheets/987652-0673.pdf | 9/2024 (datasheet) | Hermaphroditic BGA mezzanine; 2.50 or 5.50 mm halves, 5.00/8.00/11.00 mm stacks; 4.00 mm pair pitch, 1.50 mm row pitch; up to 270 DP; 107-115 DP per square inch; LCP housing; 90 ohm; 112G (224G Enhanced) | read here |
| S12 | Inside NVIDIA Blackwell Ultra (Figure 7, "NVIDIA Grace Blackwell Ultra Superchip with ConnectX-8 SuperNICs") | NVIDIA Technical Blog | https://developer.nvidia.com/blog/inside-nvidia-blackwell-ultra-the-chip-powering-the-ai-factory-era/ ; image https://developer-blogs.nvidia.com/wp-content/uploads/2025/08/ConnectX-8-SuperNICs.png | 8/22/2025 | Same render as Reed's image 1, with labels; CX-8 pair on a raised mezzanine at the board's front edge | read here (image) |
| S13 | NVL72 AI Factory reference architecture, Networking hardware | NVIDIA | https://docs.nvidia.com/enterprise-reference-architectures/nvl72-ai-factory/latest/networking-hardware.html | n/a | GB300 tray: two Mezzanine Network Boards, two ConnectX-8 devices on each; one B3240 DPU | read here |
| S14 | ConnectX-8 SuperNIC hardware manual, Channel insertion loss | NVIDIA | https://networking-docs.nvidia.com/connectx8hw/channel-insertion-loss | n/a | PCIe Gen5 at 16 GHz, measured: MCIO harness including connectors 3.5 dB; card 9.5 dB; add 0.5 dB margin | read here |
| S15 | Lenovo NVIDIA GB300 NVL72 Rack Scale AI product guide (LP2357), Figure 5 internal view | Lenovo Press | https://lenovopress.lenovo.com/lp2357 ; image https://lenovopress.lenovo.com/assets/images/LP2357/Lenovo%20NVIDIA%20GB300%20Compute%20tray%20internal%20view.png | updated 8/30/2026 (research pass) | Callouts "2x CX8 Board" (in front of the Graces), "Bottom 2x OSFP Boards", "BF3", "PCIe Riser", "Fan Bay"; BOM feature codes only (e.g. "GB300 PCIe Riser Cable"), no lengths | read here (image); BOM by research pass |
| S16 | Lenovo ThinkSystem SC777 V4 (GB200 NVL4), OSFP module cable routing | Lenovo | https://pubs.lenovo.com/sc777-v4/osfp_routing ; image https://pubs.lenovo.com/sc777-v4/sc777v4-312-cable-550.png | n/a | Each OSFP module: two cables to "Ultra-pass fly over connector" positions on the CX8 mezzanine module, plus sideband and riser power | read here |
| S17 | ServeTheHome GTC 2024 photo "NVIDIA DGX GB200 NVL72 Compute Nodes Internal" | ServeTheHome | https://www.servethehome.com/wp-content/uploads/2024/03/NVIDIA-DGX-GB200-NVL72-Compute-Nodes-Internal.jpeg | 3/2024 | Two open demo trays: braided black bundles from the board area over the fan row into the front section | read here (image) |
| S18 | Inside the NVIDIA Cedar module (DGX H100 network module) | ServeTheHome | https://www.servethehome.com/inside-the-nvidia-cedar-module-with-1-6tbps-of-networking-capacity-connectx-7/ ; image https://www.servethehome.com/wp-content/uploads/2025/07/NVIDIA-Cedar-Ports-Top-800x450.jpg | 7/22/2025 | The module's two cable headers (DensiLink board connectors by S6's callout): white housings, rows of gold contacts | read here (image) |
| S19 | SFF-TA-1016 Rev 1.3 (MCIO) | SNIA SFF | https://members.snia.org/document/dl/33768 | 11/15/2024 | 0.60 mm pitch; 38/74/124/148 positions; vertical and right-angle receptacles; plug dimensions; mated-pair IL and RL limits (Table 9-1) | research pass |
| S20 | Amphenol G97 MCIO vertical (G97VXXXXXHR rev C) and right-angle (G97RXXXXXXHR rev D) drawings | Amphenol, mirrored by LCSC | https://atta.szlcsc.com/upload/public/pdf/source/20250306/AD6E20381D688CC06834B322E4EEE6A4.pdf ; https://atta.szlcsc.com/upload/public/pdf/source/20251029/23284B76FD08E3929CC8D8D4588BC7A0.pdf | 11/04/2024; 5/26/2025 | Receptacle widths, heights, depths, keep-outs; black housing, stainless shell | research pass |
| S21 | Molex MCIO vertical 8x receptacle 2170822022 product sheet | Molex via onlinecomponents | https://media.onlinecomponents.com/productfiles/mf-mol/mol-2170822022-61381445.pdf | n/a | 74 circuits, black, SMT, 2.96 g | research pass |
| S22 | TE MCIO x8 cable 2366780 (product page and drawing) | TE Connectivity | https://www.te.com/en/product-2366780-1.html | n/a | 74 positions, 24 pairs, 30 AWG, 85 ohm, 0.5 m and 1.0 m, bend radius 5x bundle OD | research pass |
| S23 | Supermicro ARS-121GL-NBO-LCC quick reference (QRG-2846) | Supermicro | https://www.supermicro.com/QuickRefs/superserver/1U/QRG-2846.pdf | 4/9/2026 (research pass) | Board labels: two "74-pin M-XIO MCIO x8", "38-pin MXIO MCIO x1/x4", "124-pin MCIO x12", "Mirra Mezz" (sic) Gen6 x16; no cable part numbers | research pass |
| S24 | Case Study: NVIDIA GB200/300 (Hot Chips 2025 tutorial, J. Norton) | Hot Chips | https://hc2025.hotchips.org/assets/program/tutorials/HC2025.T1DCRacks.S5.Norton.pdf | 8/24/2025 | PCIe topology: each Grace x16 to each of two CX-7 and to the BlueField-3, which feeds the E1.S drives; front cable volume | research pass |
| S25 | IEEE 802.3ck / 802.3dj / 100GEL contributions (Palkert/Molex, DiMinico, Li/Intel, Mellitz/Samtec, Kareti/Cisco, Tracy et al., Shanbhag/TE) | IEEE 802.3 | https://www.ieee802.org/3/100GEL/public/18_03/palkert_100GEL_01a_0318.pdf ; https://grouper.ieee.org/groups/802/3/ck/public/19_03/li_3ck_02b_0319.pdf ; https://grouper.ieee.org/groups/802/3/ck/public/19_07/diminico_3ck_02a_0719.pdf ; https://ieee802.org/3/ck/public/19_07/diminico_3ck_01a_0719.pdf ; https://ieee802.org/3/dj/public/24_09/kareti_3dj_02_2409.pdf ; https://www.ieee802.org/3/dj/public/23_03/mellitz_3dj_01_2303.pdf ; https://www.ieee802.org/3/dj/public/23_11/tracy_3dj_01a_2311.pdf ; https://www.ieee802.org/3/dj/public/23_05/shanbhag_3dj_03a_2305.pdf ; https://www.ieee802.org/3/dj/public/23_05/li_3dj_03a_2305.pdf | 2018-2024 | Channel budgets, cable and PCB loss per length, via and connector losses, cabled-host channel results | research pass |
| S26 | PCI Express 5.0 channel insertion loss budget | Astera Labs | https://www.asteralabs.com/insights/pci-express-5-0-architecture-channel-insertion-loss-budget/ | n/a | 36 dB bump to bump at 16 GHz; split CPU 9, add-in card 9.5, connector 1.5, base board 16 without a retimer | research pass |
| S27 | ConnectX-7 hardware manual, Introduction; ConnectX-8 hardware manual, Introduction | NVIDIA | https://networking-docs.nvidia.com/connectx7hw/introduction ; https://networking-docs.nvidia.com/connectx8hw/Introduction | n/a | NDR 4x port 425 Gb/s PAM4 (106.25 Gb/s per lane); XDR 1x port 212.5 Gb/s (200G-class lanes) | research pass |
| S28 | GB300 liquid-cooling article, tray photo | Naddod | https://resource.naddod.com/images/blog/2025-07-09/gb300-compute-tray-011763.webp | 7/9/2025 | Same fanless GB300 tray design as Reed's image 3, different photo | read here (image) |
| S29 | 1RU Chassis for NVIDIA GB300 NVL72 | Interplex | https://interplex.com/interplex-on-nvidia-mgx-ecosystem/1ru-chassis-for-nvidia-gb300-nvl72/ | n/a | 766 x 438 x 44 mm; side bay holds a PCIe card, two OSFP, RJ45; renders in the same style as Reed's image 2 | research pass |
| S30 | GB200 NVL72 delivers trillion-parameter LLM training and real-time inference | NVIDIA Technical Blog | https://developer.nvidia.com/blog/nvidia-gb200-nvl72-delivers-trillion-parameter-llm-training-and-real-time-inference/ | 3/2024 | NVLink 1.8 TB/s per GPU over a copper cable cartridge | research pass |

Other pages a research pass read that gave nothing on cables (no lengths or part numbers): Dell PowerEdge XE9712
Installation and Service Manual (https://www.dell.com/support/manuals/en-us/poweredge-xe9712/xe9712_ism/inside-the-system),
Gigabyte DLB2-CB1 datasheet (https://download.gigabyte.com/FileList/DataSheet/DLB2-CB1_datasheet.pdf), NVIDIA DGX GB200
Service Manual (https://docs.nvidia.com/dgx/dgxgb200-service-manual/introduction.html; no cable is a field-replaceable
part), HPE QuickSpecs for GB200/GB300 NVL72 (timed out; snippets only), the OCP MGX rack and trays specification (PDF too
large to fetch).

---

## Q1. DensiLink: what it is and what it looks like

**What it is (vendor, confirmed).** DensiLink is an Amphenol Communications Solutions product line, sold as "DensiLink(R)
OverPass(R) Assemblies" (S8). It is not an NVIDIA name and not a generic connector family:
- S8 describes it as a double-ended, high-performance cable interconnect that takes high-speed signaling off the PCB,
  supports 56G and 112G with 224G anticipated, and makes an eight-channel low-loss link from the chip site to the
  external port (S8, Description).
- 16-differential-pair configuration, 32 pairs in development; it pairs with QSFP-DD or QSFP OverPass interfaces for the
  external port; it is claimed to remove the need for retimers and costly low-loss laminate (S8, Features table).
- It is one of Amphenol's "near chip" connectors in the OverPass building blocks, beside MCIO, Flash and micro-LinkOVER;
  the slide lists it at 112G, 16 DP, able to fit under a heat sink (S10, "Near chip connectors" slides).
- Part numbers (S9): V59-Y1021, a double-ended 16DP cable assembly with one end up and one end down; V59-YD001, both ends
  down; V59-DAZ01 and V59-DAZ11, the 16DP board connector in SMT and SMT-plus-through-hole-leg versions; V59-DAZ18, a
  loopback. So the standard catalog part has a DensiLink plug at both ends.

**NVIDIA's use (vendor).** In the DGX H100, DensiLink cables run from the ConnectX-7 cards directly to the OSFP connectors,
and each cable carries two ports, one from each of two ConnectX-7 cards (S6, Network Modules; figure callout "2 ports per
DensiLink cable"). DGX B200 says the same (S7). Sixteen pairs is eight lanes, which is two 4-lane 400G ports: that fits
"two ports per cable" (inferred).

**In the GB200/GB300 compute tray (secondary).** The one verbatim quote in this note, from S1, section "Compute Tray
Diagrams & Cabling":

> "The electrical lanes are routed to the OSFP cages at the front of the chassis with DensiLink connectors"

S1 also says this is like DensiLink on the DGX H100, that most of the tray's internal cable and connector cost is in the
Mirror Mezz connectors and the DensiLink cables from the ConnectX-7/8 to the front OSFP cages, and that NVIDIA used a
mezzanine on Mirror Mezz instead of the typical MCIO PCIe x16 connector to a PCIe-card NIC. S2 and S4 (SemiAnalysis
diagrams) place one "DensiLink connector" at the front edge of the NIC mezzanine per ConnectX chip, on both GB200 and
GB300. A search snippet of SemiAnalysis' paywalled parts model lists "NV DensiLink OverPass to OSFP Cage" with quantity 4,
"Mezz Board to OSFP" (snippet only, unverified; the per-tray count is not confirmed). NVIDIA's GB200/GB300 documents do not
name the cable.

**Appearance (vendor plus seen).**
- Cable (S9, vendor): silver- and tin-plated copper conductors, aluminized Mylar shields, fluoropolymer insulation, 93 ohm;
  the cable is bundled by a series of cable wraps or a snakeskin (braided) jacket. So in the tray it reads as a **round
  bundle, not a flat ribbon**.
- Plug (S9, vendor): thermoplastic housing with a **polypropylene pull tab**; guided cable mating; 25 mating cycles.
- Board connector (S9, vendor): **stainless-steel frame**, pick-and-place SMT, optional through-hole hold-down legs. No
  dimensions are published on S8/S9.
- DGX H100 Cedar module (S18, seen): the DensiLink board connectors at the module's edge are open-top headers with a
  **white (natural) plastic housing** standing proud of the board edge and a field of gold contacts in four rows. By
  proportion to the module, roughly 12-16 mm wide and 15-20 mm deep (estimate; no scale in the photo). S6's figure shows
  the same connectors along the module's top edge.
- GB200 tray (S3, seen; real photo, bare boards, show unit): four cables leave each NIC mezzanine at its front edge. Each is
  about 10 mm across in **black braided sleeving**; the heads are covered by **black heat-shrink boots** about 12 mm across
  and 25-30 mm long, and they plug **vertically down** into the mezzanine, then bend toward the front. The bundles run
  forward and pass **through the gaps between fan modules** (S3, fan row: groups of 3, 1, gap, 1, 3). S17 shows the same
  braided bundles on GTC 2024 demo trays. Whether all four per mezzanine are DensiLink, or some are sideband/power, is
  not stated (open question).
- NVIDIA renders (S5, seen): many **round black cables** from the four "ConnectX-7 network cards" (GB300: ConnectX-8) out
  of the cards' front edges, through the fan gaps and along the center channel, into both front bays. At the render's scale
  (a 40 mm fan module as the ruler) they draw about 4-5 mm across each (estimate); the grey coolant hoses are about 10 mm.
  The GB300 render reuses the same cable layout.

## Q2. MCIO (SFF-TA-1016): connector appearance and dimensions

MCIO is used here for PCIe, not the NIC network lanes (see Q4). Values below are from S19-S22 via a research pass.

| Item | 8X (74 positions) | 4X (38 positions) | Basis |
|---|---|---|---|
| Contact pitch | 0.60 mm, two rows | 0.60 mm | spec (S19) |
| Variants | 38 / 74 / 124 / 148 positions; industry calls them 4X / 8X / 16X / 20X | | spec / vendor |
| Vertical receptacle, width | 26.00 max (Amphenol 25.80) | 15.20 max (Amphenol 15.00) | spec / vendor (S20) |
| Vertical receptacle, height | 8.95 overall, mating face 7.40 | same | spec |
| Vertical receptacle, depth | about 7.6-7.8 | same | vendor drawing (S20), label inferred |
| Right-angle receptacle | width 25.80; depth 10.07 spec, 11.55 Amphenol; height about 7.3-7.4; card centerline 3.05 above board | width 15.0 | spec / vendor |
| Right-angle board keep-out with mated plug | 30.0 wide x 29.0 deep (Amphenol REF) | | vendor (S20) |
| Housing / shell | black LCP or high-temperature thermoplastic; stainless or nickel-plated shell | | vendor (S20, S21) |
| Straight plug | paddle 22.40 x 1.57; length 17.35 REF; sticks out 12.75 past the mating face; rear width 25.95 (31.60 with side flanges); body 6.86 thick | paddle 11.60; rear width 15.15 | spec |
| Latch / release | metal latch into two windows in the receptacle shroud; release by pull tab, thumb release or push | | spec / vendor |
| Cable | 85 ohm twinax, mostly 30 AWG (29-32 AWG offered); TE x8 has 24 pairs; bend radius 5x bundle OD; flat-cable pull test in the spec | about half the pairs | spec / vendor (S22) |
| Cable form and width | Usually flat ribbon pairs, often bundled in sleeving. No source gives an x8 ribbon width; 3M twinax ribbon is about 0.75-0.9 mm thick, so an x8 is likely two layers about 16-22 mm wide | about 9-12 mm wide | estimate |
| Mated height | vertical: about 20 mm to the top of the plug body, plus the cable bend; right angle: about 7.4 mm | | estimate from spec dimensions |
| Catalog lengths | 0.15-2.0 m; common 0.25, 0.5, 0.75, 1.0 m; Supermicro sells 13-70 cm (length in cm in the last two digits of CBL-MCIO-12xx) | | vendor listings |

## Q3. Mirror Mezz (Molex), briefly

Vendor (S11): a hermaphroditic (self-mating) BGA mezzanine connector. Each half is 2.50 or 5.50 mm tall, giving 5.00, 8.00
or 11.00 mm board-to-board stacks. The pair pitch is 4.00 mm and the row pitch 1.50 mm, with up to 270 differential pairs
at about 107-115 pairs per square inch, so a 270-pair part covers about 15-16 cm^2 (derived). LCP housing (color not
stated; Molex photos show black, seen), 90 ohm, 112G (Mirror Mezz, Mirror Mezz Pro) or 224G (Mirror Mezz Enhanced), OCP
"15x11" footprint. S1 says the NIC mezzanine sits on the Bianca board through Mirror Mezz connectors. Supermicro's tray
quick reference labels the site "Mirra Mezz" at Gen6 x16 (S23, research pass). Drawing consequence: the NIC mezzanine
floats **about 5-11 mm above the main board** on a shrouded black block hidden under it. No source gives the GB200/GB300
stack height.

## Q4. What real GB200/GB300 trays show

| Image | What it is | What is visible | Confidence |
|---|---|---|---|
| S3 HighYield photo, GB200 (2048 x 1536) | Real tray, show unit, no cold plates | Four braided black cables per NIC mezzanine (8 per tray), vertical heat-shrunk heads at the mezzanine front edge, bundles through the fan gaps. Also: a black plug in a vertical receptacle on the main board right of the left mezzanine, with a cable whose braid shows blue, red and orange inner wires; two empty narrow vertical receptacles beside it with latch windows (MCIO- or SlimSAS-like). Black corrugated coolant hoses along both side walls. | seen |
| S17 STH, GTC 2024 | Two demo trays from the front | Braided black bundles from the boards over the fan row into the front section; red power leads down the center | seen |
| S5 NVIDIA top views | Renders | Round black cables, NIC area to both front bays through the fan gaps; finned OSFP-cage heat sinks in the front bays; BlueField-3 cards in the side bays (GB300: right bay only) | seen |
| S12 NVIDIA GB300 board (Reed's image 1) | Render, labeled | CX-8 pair on a raised mezzanine at the board's front edge, with narrow vertical black connectors flanking each CX-8 and a long low black part along the mezzanine's front edge; tall vertical receptacles with latch windows along the right edge; a long vertical segmented connector on the left edge | seen |
| S4 SemiAnalysis GB300 diagram | Labeled diagram | "DensiLink connector" at the front edge of each CX-8; two "MCIO x16" per superchip near the board's inner edge; "HMC" along the outer edge; "NVLink5 Connector" at the rear edge | secondary |
| S15 Lenovo GB300 Figure 5 | Labeled render | "2x CX8 Board" just ahead of the Graces; "Bottom 2x OSFP Boards" low in both side bays; "BF3" lower-left bay; "PCIe Riser"; black cables from the CX8 boards through the fan bay | vendor (labels) |
| S16 Lenovo SC777 V4 (GB200 NVL4, related tray) | Cable routing diagram | Each OSFP module has two cables ending at "Ultra-pass fly over connector" positions on the CX8 mezzanine, plus a sideband cable and riser power; the cables stay on the OSFP module | vendor |
| S18 STH Cedar (DGX H100) | Real photo | DensiLink board headers: white housings, gold contacts | seen |

**Reed's three GB300 images.**
1. `eb6b7620-image.png`: **found.** It is NVIDIA's render, Figure 7 of "Inside NVIDIA Blackwell Ultra" (S12, 8/22/2025;
   NVIDIA's copy carries green callouts for the two GPUs, the Grace CPU and "ConnectX-8 SuperNICs").
   - The two large connectors on the top (rear) edge are what S4 labels "NVLink5 Connector": the backplane connectors to the
     NVLink cable cartridges. S1 names the GPU-side connector Amphenol Paladin HD (secondary).
   - The tall black vertical connectors at the lower right match S4's two "MCIO x16" (PCIe out to the front bays) by
     position (inferred).
   - The long segmented vertical connector on the left edge matches S4's "HMC" (the management module's connector) by
     position (inferred).
   - The connectors on the CX-8 mezzanine match S4's "DensiLink connector" by position (inferred). The render does not
     resolve which part is the DensiLink header.
2. `fd78c46b-image.png`: **not found online.** The closest style match is Interplex's renders of its GB300 MGX 1RU chassis
   (S29), which use the same black lever handles, white studio look and front-left three-quarter view, but with the lid on.
   - What is visible: in the front-left bay, two **flat copper-colored blocks** lie over the two OSFP cages, with black round
     cables coming into the bay from mid-tray.
   - The blocks have the same copper color as the render's cold plates (center module, right-bay card), so I read them as
     **cage cold plates or heat spreaders, not cable** (inferred). Twinax is not normally copper-colored outside.
   - No flat ribbons are visible elsewhere.
3. `8f325683-image.jpg`: **not found online.** Naddod's 7/9/2025 photo (S28) shows the same fanless GB300 tray design on a
   black background, a different photo. Reed's photo is 800 px wide, ServeTheHome's usual in-article size (weak hint
   only).
   - What is visible in the front-left bay: three or four **round black braided cables** come down from the QD manifold area
     past an empty card frame with blue latches. They end on a **small board at the front of the bay** that carries
     orange-tabbed connectors.
   - There is **no fan row**. This is a different (fully liquid-cooled) vendor design from NVIDIA's reference render, which
     has fans.

Search budget note: the session's web-search quota ran out before images 2 and 3 could be traced further; a reverse-image
search would settle them.

## Q5. Lengths

**Published lengths or part numbers for these trays: none found** (vendor documents checked: NVIDIA S5/S13 and the DGX GB200
Service Manual, Lenovo S15/S16, Supermicro S23, Dell, Gigabyte, HPE snippets). Lenovo's GB300 bill of materials has
feature codes only (e.g. a "GB300 PCIe Riser Cable", quantity 1), and NVIDIA lists no cable as a field-replaceable part.

**Catalog lengths of the cable classes (vendor):**
- DensiLink: S8/S9 publish no lengths.
- MCIO: 0.15 to 2.0 m, commonly 0.25 / 0.5 / 0.75 / 1.0 m (TE 0.5 and 1.0 m; JPC 250/500/750/1000 mm; 3M 0.5/0.75/1.0 m;
  Molex 150/300/2000 mm and 500 mm in snippets; Supermicro 13-70 cm).

**Route estimate (estimate).** Tray frame: 766 mm deep, NIC mezzanine centers about 28 cm from the rear wall, the fan row
at about 48-59 % of the depth, OSFP cages at the front face, cage rear about 90-100 mm behind it.
- Depth run from the mezzanine front edge (about 30 cm from the rear) to a cable-terminated cage rear (about 67 cm from the
  rear) is about 370 mm.
- The routes in S3/S5 jog sideways to the fan gaps and back out to the cages: 50-120 mm each way.
- Add a rise off the mezzanine and a drop into the cage (about 20-40 mm) and bend allowance at 5x bundle diameter.
- I measured the site's own drawn routes (which already follow the fan gaps; see below) and extended them to the cage
  rear: 421, 454, 505 and 538 mm for the four NICs. Adding 5-10 % slack gives **about 0.45-0.6 m per NIC cable**, or up to
  about 0.7 m for a cable that crosses the center to the opposite bay (S17 shows bundles crossing).
- A 0.5 m or 0.6 m catalog-length assembly fits.
- Other classes, estimated the same way:
  - GB200 BlueField-3 host (Bianca MCIO x16 near the front edge to the card's rear edge): about 0.4-0.45 m.
  - GB200 E1.S to BlueField-3 (center cage to side bay): about 0.15-0.3 m.
  - GB300 E1.S to CX-8 on the mezzanine: about 0.4-0.47 m.

**What the site draws now** (computed from `nvl-tray-layout.js` and the `tray.js` paths with three.js `CatmullRomCurve3`,
1 unit = 10 cm; script in the session scratchpad, not in the repo):

| Cable | GB200 drawn | GB300 drawn | Drawn as |
|---|---|---|---|
| NIC 0..3 to front | 343 / 259 / 226 / 310 mm to a "riser" board at the rear of the I/O module, **plus** a 189 mm second flyover from the riser to the cage: totals 532 / 448 / 415 / 499 mm | 463 / 379 / 346 / 430 mm to a connector on the OSFP board's rear edge, 168 mm behind the front face; the lanes then run on the board to the cage | round tube 4.8 mm across (second flyover 4.0 mm), color 0x24282e, one cable per NIC |
| E1.S drives | 50 / 95 / 144 / 97 mm to the BlueField-3 cards | 463 / 398 / 404 / 423 mm to the CX-8 boards | 3.2 mm tube |
| BlueField-3 host | 427 mm each | 427 mm | 3.6 mm tube |

The overall lengths are in the right range. The topology and the cable bulk differ from the sources; see "Contradictions".

## Q6 (added). Can 100G/200G lanes and PCIe really ride a 0.5 m cable?

Reed's doubt: "It seems unlikely that the signals follow those long cables at this data rate." The sources say the
opposite: at these rates a long PCB route is what fails, and cable is the industry's fix.

**(a) Lane rates.**
- ConnectX-7 400G OSFP port: 4 x 100G PAM4, 106.25 Gb/s per lane (S27, NDR 4x port 425 Gb/s), so 53.125 GBd and a
  Nyquist of 26.56 GHz (vendor plus arithmetic).
- ConnectX-8 800G port: XDR, 212.5 Gb/s per lane (S27), so 106.25 GBd and a Nyquist of 53.125 GHz (vendor plus
  arithmetic).
- PCIe Gen5: 32 GT/s NRZ, 16 GHz. PCIe Gen6: 64 GT/s PAM4, also 16 GHz (spec plus arithmetic). Supermicro labels the NIC
  mezzanine link Gen6 x16 (S23, research pass).

**(b) Budgets.**

| Budget | Value | Source / label |
|---|---|---|
| 100G chip-to-module (802.3ck C2M) | 16 dB at 26.56 GHz: host up to 11.5, connector 2.0, module 2.5 | Li, 3ck_02b_0319 slide 6 (spec baseline) |
| 100G passive copper (802.3ck CR) | 28.5 dB at 26.56 GHz, host PCB plus vias 6.875 dB per side | DiMinico, 3ck_02a_0719 slide 4 (spec baseline) |
| OIF CEI-112G | VSR 12-16 dB, MR 20, LR 28-30 at 28 GHz | OIF ECOC 2024 interop deck (spec body; research pass) |
| 200G chip-to-module (802.3dj C2M) | about 34 dB bump to bump at 53.125 GHz | Kareti, 3dj_02_2409 slide 8 (spec proposal) |
| 200G C2M host allowance (802.3dj) | nominal host about 11.5 dB, including about 5 dB of package | Tracy et al., 3dj_01a_2311 (adopted baseline per research pass) |
| 200G backplane (802.3dj) | 40 dB die to die at 53.125 GHz | 802.3dj objectives (spec) |
| PCIe Gen5 | 36 dB bump to bump at 16 GHz; without a retimer the base board gets about 16 dB | Astera Labs (vendor, S26) |
| PCIe Gen6 | about 32 dB | Signal Integrity Journal (secondary) |

**(c) Loss per unit length.**

| Frequency | Twinax | PCB (low-loss laminates) | Source / label |
|---|---|---|---|
| 16 GHz | 0.15-0.20 dB/in | Megtron 6 about 0.34 dB/in (calculated, ideal); typical mid-loss up to 1.4 dB/in | TI SNLA426 (vendor); SI Journal (secondary) |
| 26.6 GHz | 30 / 32 / 34 AWG: 6.95 / 9.80 / 12.0 dB/m | Megtron 6 1.75 dB/in; Tachyon 0.90 dB/in; Megtron 7N 1.26 dB/in measured | Palkert (Molex) slide 6; DiMinico slide 15 (vendor) |
| 29 GHz | 32 AWG SpectraStrip EXD: 0.01 dB/mm (0.25 dB/in) | ultra-low / low / medium loss: 0.05 / 0.08 / 0.1 dB/mm (1.3 / 2.0 / 2.5 dB/in) | Amphenol S10 (vendor, citing CEI-112G-VSR) |
| 53-56 GHz | Samtec Eye Speed Air 14 dB/m at 56 GHz; about 13 dB/m (33 AWG) derived from Samtec's channel table | 1.4-1.7 dB/in | Samtec blog (vendor); Mellitz 3dj_01_2303 (vendor; derivation is estimate); Kareti, Tracy (vendor) |

**(d) Connector transitions and vias (Reed's point).**

| Item | 16 GHz | 26.56 GHz | 53 GHz | Source / label |
|---|---|---|---|---|
| MCIO mated pair, insertion loss | 1.0 dB max | 1.5 dB max (16-28 GHz) | not defined | SFF-TA-1016 Table 9-1 (spec; research pass) |
| MCIO mated pair, return-loss limit | 0.5f-18 dB, about -10 dB | about -4.7 dB at 26.5 GHz | | same |
| NVIDIA MCIO harness including connectors | 3.5 dB, measured, length not stated | | | S14 (vendor) |
| Near-ASIC connector, added per side | | about +1 dB (3.0 dB per side without it, 4.0 with) | 1 dB allowance | Palkert slide 6; Tracy 3dj_01a_2311 (vendor) |
| BGA footprint via | | 0.73 dB | 0.5-0.95 dB | DiMinico 3ck_01a_0719 slide 15; Li 2305; Tracy (vendor) |
| Connector footprint via | | 0.61 dB | about 0.95 dB | same |
| OSFP front connector | | 1.6 dB with variation | 1.5-2.2 dB | DiMinico; Li 2305; Akinwale (vendor) |
| Via stub | | | an 8 mil stub resonates near 65 GHz; keep under 6 mil; breakout RL under -15 dB to 56 GHz | Li 3df_01a_220316 (vendor) |

**Cage end: cable-direct or a second connector?**
- For cable-direct (no second board connector at the cage):
  - Amphenol pairs DensiLink with QSFP-DD/QSFP OverPass ports, which are cable-terminated cages (S8, vendor).
  - SemiAnalysis' parts model names the part "DensiLink OverPass to OSFP Cage" (snippet only).
  - On the related Lenovo SC777 V4, each OSFP module keeps its two "Ultra-pass" cables, which unplug only at the CX8
    mezzanine (S16, vendor).
- Against it:
  - Amphenol's catalog DensiLink assemblies are double-ended, with DensiLink plugs at both ends (S9).
  - Lenovo names "OSFP Boards" in the GB300 bays (S15).
  - Reed's image 3 shows cables ending on a small board at the front of the bay.
- **Verdict: probably cable-direct to the cage, not settled (inferred).** A double-ended DensiLink landing on a small cage
  board just behind the cages is the main alternative.

**Whole channel, chip to cage (estimate; packages excluded; the OSFP mating interface, about 1.6 dB, is common to every
option and left out).**

| Path | 26.56 GHz (CX-7) | 53.125 GHz (CX-8) | 16 GHz (PCIe Gen5) |
|---|---|---|---|
| A. All PCB, 20-24 in, BGA via + trace + cage footprint via | 19-31 dB | 27-43 dB | 17-24 dB (plus CPU package about 9 and card 9.5 against 36) |
| B1. 1-2 in breakout + near-chip connector + 0.5 m twinax + cable-direct cage | 6.7-11 dB | 8-15 dB | MCIO path about 6.7-9 dB |
| B2. As B1 plus a second connector and 0.5-1 in of board to the cage | about 11 dB | about 16 dB | n/a |
| Reflection points (vias, connectors, terminations) | A: 3; B1: 6; B2: 9 | | |
| Cross-checks | TE measured a 53 GHz cabled host (BGA escape, near-chip connector, 10 in of 30 AWG, cage connector) at 7.85 dB, scaling to about 11 dB at 0.5 m; Samtec/Synopsys ran 224G over a 20 in Si-Fly HD cable at about 40 dB die to die (snippet); Amphenol cites 40-42 dB total for a 224G system | | |

Reed is right that each cable adds connectors and vias: about 2.5-3.5 dB more transition loss than path A at 53 GHz,
and three extra reflection points (six more if a second connector is used). But it removes roughly 20-30 dB of trace
loss.
- **100G (CX-7):** path A needs retimers. Palkert (Molex) rates the PCB route feasible only with retimers.
- **200G (CX-8):** path A can exceed the whole 34 dB C2M budget before the module is counted.
- **PCIe Gen5 at 16 GHz:** path A fits the 36 dB total only with premium laminate and little margin. About 17 in at
  1.0 dB/in already exceeds the 16 dB base-board share without a retimer. The MCIO cable keeps the margin.
- **Industry statements:**
  - Amphenol (S10): PCB reach is limited at 56G and up, and cable loses much less per unit length (vendor).
  - Molex (Palkert): the traditional PCB channel is broken at 28 GHz, and BiPass removes retimers (vendor).
  - IEEE 802.3dj (Kareti): every failing 200G C2M case had a 13-14 in PCB host, and no cabled host failed (vendor).
  - SemiAnalysis S1 makes the same PCB-versus-flyover point for the NVSwitch tray (secondary). That sentence is about the
    switch tray, not the compute tray.

**Scale check.** NVL72 already sends NVLink 5 over copper cables across the rack. SemiAnalysis counts 5,184 NVLink cables
(single differential pair each) at 200G per lane (S1, secondary). NVIDIA describes 1.8 TB/s per GPU over a copper cable
cartridge (S30, vendor). 900 GB/s per direction over 36 lanes is 200 Gb/s per lane (arithmetic). Those cables run 1 m and
more at the same 53 GHz Nyquist. An in-tray 0.5 m flyover is the easy case.

**Retimers.** No source says whether GB200/GB300 trays carry PCIe retimers on the BlueField-3 or E1.S links (open). NVIDIA's
ConnectX-8 Gen5 budget (S14) includes an MCIO harness with no retimer listed.

---

## Drawing spec

Cable classes for the 3D tray. Each item is **[sourced]** (a source states or shows it) or **[representative]** (a
plausible stand-in where sources are silent).

### 1. NIC to OSFP cage (GB200: ConnectX-7; GB300: ConnectX-8)

- **Board end** [sourced: S2, S4, S3]: at the NIC mezzanine's **front edge**, one DensiLink header per ConnectX chip (4 per
  tray).
  - Shape [representative, from S18 and S9]: a low rectangular header with a stainless frame, about 14 x 18 mm footprint
    and about 5 mm tall, black or natural-white housing.
  - Plug [sourced, S3, S9]: enters **vertically from above**, under a black heat-shrink boot about 12 mm across and 25-30 mm
    tall, with a small polypropylene pull tab.
- **Mezzanine** [sourced: S1, S11]: a black PCB carrying the NIC packages under the shared cold plate, raised 5-11 mm on
  Mirror Mezz [representative height]. GB300: one mezzanine per Grace with two CX-8 (S13). GB200: S2 also shows one
  mezzanine per Grace with two CX-7.
- **Cable** [sourced: S3, S9; size from photo, representative]:
  - Round, not flat. Black braided snakeskin sleeve over the twinax, about **8-10 mm** across per cable.
  - Matte black sleeve with a visible braid weave; black heat-shrink at both ends.
  - **Count:** at least one per NIC (4). The S3 show unit shows 4 per mezzanine (8 per tray), so drawing 2 per NIC is
    defensible [representative].
- **Route** [sourced: S3, S5]:
  - Forward out of the mezzanine.
  - Bundled per side through the **gaps between fan modules**. Not over the fans: a 40 mm fan fills a 1U tray's height.
  - Then fanning out low into the side bay to the cages' rear.
- **Cage end** [inferred, unsettled]: **cable-terminated straight into the rear of the OSFP cage** (no board hop), with a
  small cage board carrying only power, sideband and LEDs. The alternative is a DensiLink header on a small cage board
  directly behind the cages, if Reed prefers the double-ended catalog part. **Do not** route the 100G/200G lanes over more
  than about 2 cm of PCB at the front.
- **Length** [estimate]: 0.45-0.6 m per cable along the route.

### 2. PCIe to the BlueField-3 (GB200 both bays; GB300 right bay only)

- **Board end** [sourced: S2, S4, S23]: MCIO x16 (124-position class), or two MCIO x8 (74-position), as **vertical
  receptacles** near the superchip board's front edge.
  - S2 also shows two SlimSAS x8 per GB200 board; S23 lists 74-pin x8, 38-pin x4 and 124-pin MCIO.
  - Receptacle [sourced: S19-S21]: black, about 26 mm (x8) or 42 mm (16X) wide x 7.7 mm deep x 9 mm tall. The plug stands
    about 20 mm above the board, with the cable leaving upward then bending forward.
- **Card end** [representative]: a right-angle MCIO receptacle on the card's rear edge, or a riser. Lenovo shows a "PCIe
  Riser" in the bay (S15) and lists one "GB300 PCIe Riser Cable".
- **Cable** [representative, sourced for gauge/impedance]: 85 ohm, 30 AWG twinax. Draw as one or two flat ribbons about
  18-20 mm wide and about 2 mm thick (two layers) per x8, folded at the bends, or as a black sleeved round bundle about
  8 mm across. Grey/silver ribbon or black sleeve.
- **Route** [representative]: along the fan row's side channel or the center channel, above the NIC bundles, into the bay.
- **Length** [estimate]: 0.4-0.45 m.

### 3. PCIe to the E1.S drives

- **GB200** [sourced: S5 block diagram, S24]: the drives hang off the BlueField-3s. Cables run from the E1.S backplane's
  rear connectors to the BlueField-3 card or riser in the side bay. MCIO x4 or x8 [representative]. Length about
  0.15-0.3 m [estimate].
- **GB300** [sourced: S5 GB300 block diagram; Lenovo LP2357 notes drives on the CX-8]: one drive per CX-8. Cables run from
  the backplane back through the center channel to the CX-8 mezzanine. The connector on the mezzanine is a vertical
  receptacle beside each CX-8 [representative; S12 shows narrow vertical connectors there]. Length about 0.4-0.47 m
  [estimate]. Form as in item 2, x4 width (about 10 mm ribbon or 6 mm round bundle) [representative].

### 4. Others (lower priority)

- **Busbar to PDB DC cables and 12 V cables** [sourced: S5]: the thick orange/red cables down the center. Already drawn.
- **Sideband harnesses** [seen: S3]: thin multi-colored wires in grey or black braid across the center.
- **Fan leads** [seen: S3]: four-wire color leads at each fan.
- **HMC/BMC cables** [representative].
- **Coolant hoses** [seen]: GB200 black corrugated or grey; GB300 (S28 and Reed's image 3) black braided, with
  blue/red-ringed right-angle quick disconnects on a manifold mid-tray.

---

## Contradictions with the current drawing

1. **GB200: the "riser" board hop.** The drawing sends each NIC cable (226-343 mm) into a connector on a riser board at the
   rear of each I/O module, then a second 189 mm flyover from the riser to the cage. That adds two separable connectors and
   a board for the 100G lanes (path B2 or worse). No source shows such a riser: the code's own comment says NVIDIA does not
   label it. S2/S3/S5 show cables running from the mezzanine straight to the cages. Recommend one continuous cable.
2. **GB300: 200G lanes on the OSFP board.** The drawing lands each NIC cable on the OSFP board's rear edge, 168 mm behind
   the front face, and runs the lanes about 11-13 cm on that board to the drawn cage rear (at 331 mm in the tray frame).
   At 53 GHz that is about 6-9 dB of PCB (1.4-1.7 dB/in), plus a second connector and two footprint vias (about 2.5-4 dB).
   Together they eat most of the roughly 11.5 dB nominal 200G host allowance, which is what the flyover exists to avoid.
   Recommend terminating the cable at the cage rear (or at most a header directly behind the cage).
3. **Cable bulk and count.** Drawn as one 4.8 mm tube per NIC. The S3 photo shows about 10 mm braided cables, four per
   mezzanine. Recommend 8-10 mm braided black cables, and consider two per NIC.
4. **Head shape.** The drawing's cable head is a low horizontal box with a flat pull tab. Photos show the plug entering
   **vertically** under a tall heat-shrink boot. The DensiLink "one end up" variant (S9) supports either, but the S3 photo
   is vertical.
5. **Flat ribbon function.** `tray.js` has a flat twinax `ribbon()` for flyovers (used for DGX H100). Nothing in the sources
   shows flat ribbons on the NVL72 NIC routes; keep the NVL72 NIC cables round. (Flat or sleeved ribbon is fine for the
   MCIO PCIe cables.)
6. **Naming.** If any label or caption calls the NIC cables "MCIO", it is wrong: the NIC cables are DensiLink (Amphenol
   OverPass family); MCIO and SlimSAS carry PCIe.
7. **Fans.** Not a contradiction for NVIDIA's reference tray, which has fans (S5). But Reed's image 3 and S28 show a
   fanless GB300 vendor design. If the site claims fans for every GB300 tray, qualify it.

Consistent with sources: routes through the fan gaps; black jackets; GB200 drives to the BlueField-3s, GB300 drives to the
CX-8s; BlueField-3 host cables from the board's front edge; overall lengths of 0.4-0.55 m.

## Open questions public sources can't settle

- The exact cage end on NVL72: OverPass cable-terminated OSFP cage, or a double-ended DensiLink onto a small cage board.
- How many DensiLink assemblies per tray (4 by SemiAnalysis' parts snippet; 8 cables visible in the S3 show unit), and
  whether they are 16 DP (two ports' worth) or another size.
- DensiLink connector and plug dimensions (S8/S9 publish none; drawing V59-DAZ01 was not available).
- The Mirror Mezz stack height and pair count used on the NIC mezzanine.
- Retimers on the PCIe links to the BlueField-3 and E1.S drives.
- Exact cable lengths and part numbers. No vendor publishes them; Lenovo and Dell hide FRU numbers behind serial-number
  lookups.
- The sources of Reed's images 2 and 3. Not found before the search quota ran out; a reverse-image search would settle
  them.
- Whether the colored-wire braided cable on the GB200 board (S3) is PCIe twinax or sideband.
