# Hardware audit fixes: power room, data hall and campus (10/30/2026)

Reed approved fixing the drawings the 10/30/2026 hardware audit found off against public sources ("Yes, let's go ahead
and fix these"). The audit for this area is `if_unreal/Docs/audit/hall_campus.md` (rows H1–H27 for Level 2, C1–C32 for
Level 1). This note records each change made on branch `fix/hw-hall`: the old value, the new value and the source.
It also records what was left representative or open, and why. The last section is a plan for the campus building
scale, which is a model change and is left for Reed to decide. All sources were accessed 10/30/2026. Their register
entries are in `src/sources.js`, and the figures carry the site's usual labels in `src/data.js` and `src/evidence.js`.

Before and after pictures are in `if_unreal/Docs/audit/shots/hall/` (`before_*.png` from `main`, `after_*.png` from
this branch, same names).

## Text against the site's own sources

| Item (audit row) | Old | New | Source |
|---|---|---|---|
| Generator card (C24) | "Cummins’ QSK78 or Caterpillar’s C175-16", while the cited data sheet `cummins-dqkan-genset` is a QSK60-G19 set | "Cummins’ DQKAN (QSK60 engine) or Caterpillar’s C175-16". `cummins-qsk78` (blocked, never read) dropped from the card's source list | Cummins DQKAN data sheet NAD-5919-EN, https://www.globalpwr.com/wp-content/uploads/cut-sheets/gps-cummins-2500-kw-dqkan-data-sheet.pdf, engine line "QSK60-G19" |
| CDU count in the level intro and CDU card (H4) | `floor(1250 / 131 kW)`: "about 9 racks" | Divides by the water share. For GB200: "with 114 of a rack’s 131 kW going to water, one 1.25 MW unit could serve about 10 racks, and the hall gives each eight". Where the result is below eight (Vera Rubin, 186 kW all to water: 6), the text says the density needs the 1.5–2.3 MW class | QCT Qoolrack for GB200 NVL72 (`qct-qoolrack-gb200`): 115 kW liquid, 17 kW air per rack; the model's own liquid share |
| CDU cabinet note (H5, `evidence.js` `hall-cdu-cabinet`) | "Real units are larger" | The 0.8 m slot fits the 1.5 MW class. CoolIT CHx1500 is 750 × 1,200 mm. Vertiv's units are wider (CDU 1350 at 900 mm). The CDU card gains a row for the CoolIT size | StorageReview, https://www.storagereview.com/news/coolit-chx1500-delivers-1500kw-of-precision-liquid-cooling ("750mm wide x 1200mm deep") |
| Substation yard card (C2) | "≈200 × 150 m gravel pad" | "≈210 × 170 m", the fence the level draws (`campus-layout.js`). It cites ComEd's minimum for a 345 kV interconnection substation on one line, about 239 × 144 m | ComEd guidelines on land requirements for interconnection substations, https://www.pjm.com/-/media/DotCom/planning/plan-standards/private-ce/comed-guidelines-on-land-requirements-for-interconnection-substations.pdf |
| Hall unit-substation card (H18) | "a pad-mounted transformer" (Level 2 draws a close-coupled unit substation) | Describes what Level 2 draws: a medium-voltage switch, a liquid-filled transformer and bus duct through the wall. A "Drawn: twelve, one per power block" row is added. The Level 1 card now says "unit-substation transformers" | Representative, as before (`hall-unitsub-detail`) |

## Level 2: the power room and data hall

All of this is drawing. No model figure moved. `src/scenes/hall-slice.js` holds the counts and `hall-slice.test.ts`
checks the built scene against them.

### Power blocks (H13, H15, H16, H17, H26)

- **Old.** One 2.5 MVA unit substation, one 14-section switchgear lineup, 9 UPS cabinets of 1.1 m and 24 battery
  cabinets of 0.6 × 0.8 m feed 192 racks drawing ≈25 MW. One riser and one main busway carry it all.
- **New.** The room holds twelve power blocks. Each block feeds the A busway runs of 16 racks, about 2.1 MW at 131 kW.
  - Outside the west wall: a 2.5 MVA unit substation, twelve in two offset columns. Each one's bus duct rises outside
    the wall and crosses the room's west aisle at 2.65 m.
  - Inside, one lineup per block: a four-section 480 V switchboard, eight battery cabinets, two UPS modules, a
    480 → 415 V transformer and a 415 V panel.
  - Totals: 12 unit substations, 48 switchgear sections, 96 battery cabinets and 24 UPS modules. That is the count
    the audit derives for ≈25 MW at N: about 12 unit substations and 21 UPS modules at 1.25 MW. Each lineup is
    plated "POWER BLOCK A1" to "A12".
  - The lineups face front, 2.96 m apart. That leaves 1.46 m aisles in front of the 1.5 m-deep sections; NEC 110.26
    asks 0.9–1.2 m of working space at 480 V.
  - On 800 V DC (Vera Rubin) the UPS slots hold two solid-state transformers per block (size not public, unchanged),
    the batteries sit on the DC bus and there is no 480 → 415 V transformer.
- **The B side.** The busways are 2N (an A and a B run over every group), so 2N needs 24 blocks. At the true sizes below,
  24 lineups need about 1.4 times the room (≈1,150 m² of lineup and aisle against 828 m²). Twelve fit.
  - The room is the A side. The B runs' feeders enter through a sleeve in the back wall, signed "B SIDE FEEDERS, FROM
    THE B POWER ROOM, NOT DRAWN".
  - The level intro, the unit-substation, switchgear, UPS/SST and battery cards, and `evidence.js`
    `hall-power-blocks` say so.
  - Drawing the B room means growing the level. See "Left open" below.
- **Section sizes.**
  - Switchgear: Eaton Magnum DS sections are 18–60 in wide, 54–90 in deep and 92 in tall. The drawn 0.9 × 1.5 × 2.3 m
    section sits inside those ranges and is unchanged. Source: Eaton DG019004EN,
    https://eatonarabia.com/wp-content/uploads/2022/01/eaton-rear-access-low-voltage-switchgear-design-guide-dg019004en-1.pdf
  - Battery cabinets (H16): 0.6 × 0.8 × 2.0 m → 0.6 × 1.1 × 2.0 m, the Vertiv HPL P1 size.
    https://www.vertiv.com/49fbc2/globalassets/shared/vertiv-hpl-p1-lithium-ion-battery-energy-storage-system-data-sheet-en-mka4l0ukhplp1lib.pdf
  - Battery count: eight per block is 5 minutes at the block's ≈2.1 MW, at 263 kW per rack for 5 minutes (Samsung SDI
    U8A1, https://news.samsungsdi.com/global/articleView?seq=270). The calc is `hall-block-batteries`.

### UPS module size (H12)

- **Old.** 1.1 × 1.0 × 2.0 m per 1.25 MW module.
- **New.** 2.654 × 0.914 × 2.009 m, three louvred leaves. This is Vertiv's 1,000/1,100/1,200 kVA Liebert EXL S1 frame
  without options.
- **Source.** Site planning data SL-26092, Dimensions and Weights table, the row "104.5 x 36.0 x 79.1 in (2654 x 914 x
  2009 mm)". https://www.vertiv.com/globalassets/products/critical-power/uninterruptible-power-supplies-ups/liebert-exl-s1-site-planning-data-1000-1200kva-sl-26092.pdf
- **Not used.** Eaton's 9395XR 1,500 kVA frame (1,600 × 1,100 × 2,069 mm) appears only in a search snippet of Eaton's
  Australian page, which timed out again, so it is not used.

### The 480 → 415 V transformer (H11)

- **Old.** Not drawn. The level intro and busway card describe it, and the ledger counts its loss.
- **New.** One ventilated dry-type cabinet per block, between the UPS modules and the 415 V panel: 2.4 × 1.5 × 2.3 m.
- **Representative.** No manufacturer dimension sheet for a ≈2.5 MVA 480 V delta to 415Y/240 V unit was found; the
  search found only surplus listings without sizes. The cabinet is labelled representative (`hall-lv-transformer-drawing`).
  Its loss stays in the busway's ledger row and does not glow.

### Busway, feeders and whips (H9, H10)

- **Old.**
  - One 0.22 × 0.18 m busway per row side, carrying the whole row's ≈6,150 A.
  - One tap-off and one drop per side per rack, 2 per rack.
  - One riser from the UPS lineup and two cross buses fed every row.
- **New: runs.**
  - One run per side over every group of eight racks, 48 runs in all. Each carries 8 × 131 kW ≈ 1,540 A at 415 V,
    pf 0.95 (calc `hall-busway-run-current`).
  - Each run is drawn 0.17 × 0.15 m. That is Square D's copper I-Line II size at 1,600 A: 6.7 × 5.9 in, Table 1.1 of
    HCAI OSP-0094, https://hcai.ca.gov/document/OSP-0094. The 2,000 A model is 7.8 × 5.9 in and the 5,000 A model
    25.1 × 5.9 in.
  - GB300's ≈140 kW racks put ≈1,640 A on a run; the card then says the 2,000 A size is needed.
- **New: feeders.**
  - Each run is end-fed over its coolant unit from a feeder cable in a ladder tray over the busway. The tray sits
    0.32 m below the fiber runway (BICSI's 0.3 m).
  - The A trays come from the blocks: a riser off each 415 V panel, then a trunk in the room's east aisle, then
    over the partition to each row.
  - The B trays come from the back-wall sleeve.
  - The spine racks' busway is end-fed from the A trunk. Each row's last A run reaches over its leaf rack.
- **New: whips.**
  - Each rack takes a multi-circuit tap-off on each side, with one whip per power shelf. A GB200/GB300 rack gets four
    a side, 8 per rack.
  - Source: BizLink's GB-NVL72 60 A AC whip, "415Vac/480Vac", "60A", one per 33 kW power shelf
    (https://www.bizlinktech.com/products/gb-nvl72-60a-ac-whip-copy). NVIDIA's DGX GB200 user guide gives eight power
    shelves.
  - Vera Rubin gets two a side (four 110 kW shelves) and a DGX H100 rack one cord a side.
  - The number of separate tap-off units real NVL72 rows use per rack is not published. The four-circuit tap-off is
    representative (`hall-busway-hardware`).
- **New assets.** `TAPOFF2` and `TAPOFF4` in `hall-finish.glb`.

### Rack-loop headers (H21)

- **Old.** Ø70 mm supply and return 0.1 m apart. At ≈16 L/s that is ≈4–5.5 m/s.
- **New.** NPS 5 (Ø141 mm) from the CDU over the first four racks of each group, a reducer, then NPS 4 (Ø114 mm) over
  the last four. That is ≈1.2 m/s and ≈1 m/s.
  - Supply and return move to 0.37 and 0.52 m behind the row centre, 0.15 m apart, clear of each other and of the A
    whips. They sit at 2.52 m.
  - The CDU roof ports are scaled to match.
- **Sources.** 8 racks × ≈2 L/s, at up to 130 L/min per rack (`qct-qoolrack-gb200`). Velocity guidance ≈1–1.25 m/s at
  these sizes (Engineering ToolBox, https://www.engineeringtoolbox.com/pump-delivery-flow-velocity-water-d_232.html).
  CDU secondary connections are 4–6 in (CoolIT CHx2000, Vertiv CDU 2300).
- **Representative.** The step down halfway and the fittings (`hall-rack-loop-headers`).

### Tests changed

- `hall-slice.test.ts`: 9 → 24 UPS and 14 → 48 sections. Adds unit substations 12, batteries, 48 runs and whips per
  rack.
- `design-rules-rack-hall-site.test.ts`: the runway clearance uses the busway's own half height. The supply/return
  separation uses the new header radius.
- `campus-blender.test.ts`: the rack-loop header height comes from the hall plan instead of a pinned 2.45 m.

## Level 1: the yard

| Item (audit row) | Old | New | Source |
|---|---|---|---|
| Generator enclosure (C22) | 12.2 × 3.0 × 2.9 m enclosure on a 0.7 m sub-base, 13 × 3.8 m foundation | 14.0 × 3.6 × 4.1 m enclosure on a 10.8 m × 0.9 m sub-base tank (with a steel stand under the radiator end), 15.0 × 4.2 m foundation; 4.4 m between sets at the same 8 m row pitch | Surplus Record listing of an enclosed DQKAN (QSK60-G19): enclosure and genset 142 W × 552 L × 163 H in, tank 138 × 426 × 36 in (https://surplusrecord.com/listing/2500-kw-cummins-dqkan-diesel-generator-set-277-480-volts-3640-hp-1800-rpm-qsk60-g19-nr2-engine-epa-tier-2-sound-attenuated-enclosure-3750-gal-sub-base-fuel-tank-2026-new-1105453/); C3000D6EB (QSK78-G39) 14.0 × 3.66 × 4.11 m (https://surplusrecord.com/listing/3000-kw-cummins-c3000d6eb-diesel-generator-set-277-480-volts-4441-hp-1800-rpm-qsk78-g39-engine-epa-tier-2-sound-attenuated-enclosure-2028-new-10-available-1105454/). Both are reseller listings (labelled reported) |
| Generator step-up transformer (C23) | 1.2 × 1.8 × 1.6 m box in the GENSET asset | The campus's own 2.5 MVA pad-mount (`UNITSUB`) beside each set, 9.6 m west of its centre | The site's own pad-mount, same class |
| Fuel tank size (C26) | Ø4.4 m × ≈13.8 m (≈54,000 gal), 6 tanks | Ø3.66 m × ≈18.3 m, ≈50,000 gal (189 m³). At 100 MW, 7 tanks for 1.25 ML, four to a row, 7 m apart | UL 142 (1968), Table II, the 35,001–50,000 gal row: maximum diameter 144 in (https://law.resource.org/pub/us/cfr/ibr/006/ul.142.1968.html). The current edition was not checked |
| Fuel tanks in variants (C27) | 6 at every size | The count the 48 hours need, up to eight drawn. The card says "≈66, 8 drawn" at 1 GW and "≈1" at 10 MW (calc `campus-fuel-tank-count`) | As above |
| Battery containers (C28) | 20 boxes at 2 MWh for 40 MWh | 20 ft containers at ≈6.25 MWh: 7 at 100 MW, 1 at 10 MW, up to twenty drawn ("≈64, 20 drawn" at 1 GW) | CATL TENER 6.25 MWh in 20 ft (pv magazine, https://pv-magazine-usa.com/2024/04/15/catl-unveils-first-mass-producible-battery-storage-with-zero-degradation/); Sungrow PowerTitan 3.0 6.9 MWh (Solar Power World, https://www.solarpowerworldonline.com/2025/09/sungrow-powertitan-3-0-bess-reaches-6-9-mwh-in-20-ft-container/) |
| Main transformers drawn (C7) | Always 3; the 10 MW card says 2 | The card’s count up to three (two at 10 MW: the middle and east bays, one per e-house) | The site's own card |

`campus-layout.js` now holds these counts and positions (`yardCounts`, `gensetSlots`, `fuelTankSlots`). Both the campus
level and the across level's campus miniature read them.

## Asset files regenerated

- `public/models/campus-catalog.glb` and `tools/blender/campus-catalog.blend`, from `build-campus-catalog.py`.
  `HALL_UPS`, `HALL_BATT` and the new `HALL_LV_XFMR`. `GENSET` without its transformer. `FUEL_TANK` and
  `FUEL_TANK_ACCESS`.
- `public/models/hall-finish.glb` and `tools/blender/hall-finish.blend`, from `build-hall-finish.py`. `HALL_UNITSUB`
  without the duct supports and wall sleeve, which `hall.js` now draws per unit. The new `TAPOFF2` and `TAPOFF4`.
- Both are meshopt-compressed with `tools/compress-models.mjs`; the loaders' `?v=` went to 22 and 19.

## Left representative or open

- **The B power room.** Drawing 2N in full needs a second room the size of this one. Two ways:
  - Grow the level west by about 30 m: a room of ≈1,180 m² holds 24 lineups two to a row, plus a 24-unit substation
    yard. The level widens from 60 to about 95 m, so the cameras and the Unreal L2 export change.
  - Add a B room beyond the back wall, with the camera kept as is.

  Either is a layout redesign, so it is left for Reed.
- **Floor area per MW (H26).** Unchanged at ≈86 m² per IT MW. The room is now full, not larger. Abilene runs ≈433 m²/MW
  for the whole building. Growing the room as above, plus mechanical space, is the fix.
- **Redundancy, Level 1 vs Level 2 (C10).** The model counts unit substations and UPS modules at N: 45 × 2.2 MW is the
  whole meter. The hall now draws the A side at N and says the B side exists. Counting 2N (≈90 unit substations at
  100 MW) or block-redundant (≈60) moves the campus cards' figures. That is a model change, so it is planned, not done.
  - One clean scheme for the slice: four systems of four blocks in a "4-make-3" distributed-redundant arrangement.
    That is 16 blocks.
  - The six rows map one-to-one onto the six pairs of systems.
  - Each system normally carries 6.3 MW and 8.4 MW after a failure, against 8.8 MW of capacity.
- **Unit substation form (H18, C11).** Level 2 draws a close-coupled unit and Level 1 a pad-mount. No manufacturer
  dimension table was found for either. Both stay representative, and the cards now describe what each level draws.
- **Rack height (H1).** The hall draws 2.30 m against 2.236 m published (+3%). The audit rates this a match. Changing
  it moves the containment roof, rack drops and several pinned test heights, so it was left.
- **Rack level feed.** `rack.js` (another area) draws one cord per side through the roof, splitting to the shelves
  inside. The hall now drops four whips a side. The rack level could match by bringing four whips through its roof.
- ~~**H100 in-row coolers (H23).** 24 units for 7.4 MW is ≈310 kW each, against the card's 60–100 kW. The fix (one unit
  per one or two racks, or rear-door coils) changes the H100 hall layout and is left.~~ Done 10/31/2026; see "DGX H100
  cabinet and in-row cooling (10/31/2026)" below.
- **Cooling towers (C18), dry coolers (C17), chiller shed (C20), main transformers above 400 MW (C6), 10 MW on a
  345 kV yard (C32), one office per hall (C15).**
  - Each is a model rating or a layout change.
  - Towers: cap the cell at ≈10 MW (EVAPCO AT, 1,484–2,386 tons per cell), then draw `L.towers`.
  - Main transformers above 400 MW: use ≤150–180 MVA or dual-secondary units, or a 345/138 kV step.
  - Dry coolers: a fourth roof row, or 0.9 MW units.
  - These belong with the campus-scale plan below.
- **Generator listings.** The DQKAN and C3000D6EB sizes come from reseller listings, not Cummins drawings. Cummins'
  own pages were blocked again.

## Plan for Reed: campus building scale (C12, C13, C14)

**Where it stands.** The model sizes halls at 45 MW of IT each (`engine.ts` `layout.halls = ceil(IT_MW / 45)`), drawn as
260 × 90 × 22 m shells. That gives 2 halls at 100 MW, 20 at 1 GW and 98 at 5 GW.

**What real AI buildings are.**

| Campus | Per building | Buildings | Form | Source |
|---|---|---|---|---|
| Stargate Abilene | ≈103 MW IT (≈150 MW) | 8 for 1.2 GW | single-story, ≈479,700 sq ft each, ≈4,700 sq ft per IT MW | Crusoe, https://crusoe.ai/newsroom/crusoe-expands-ai-data-center-campus-in-abilene-to-1-2-gigawatts ; Texas TDLR TABS2024023596 ("1 story Data Hall"), https://www.tdlr.texas.gov/TABS/Search/Print/TABS2024023596 ; Epoch AI (`epoch-dc-abilene`) |
| Microsoft Fairwater Wisconsin | 1.2 M sq ft for ≈369 MW IT, ≈3,250 sq ft per IT MW | n/a | two-story | Microsoft, https://blogs.microsoft.com/blog/2025/09/18/inside-the-worlds-most-powerful-ai-datacenter/ ; Epoch AI (`epoch-dc-fairwater-wi`) |
| Meta Hyperion | "just under 500 MW" | 11 for ≈5 GW | n/a | IEEE Spectrum (`ieee-spectrum-hyperion`) |
| Fairwater Atlanta | ≈3,500 sq ft per IT MW; 158–268 MW per building (snippet) | n/a | n/a | Microsoft, https://blogs.microsoft.com/blog/2025/11/12/infinite-scale-the-architecture-behind-the-azure-ai-superfactory/ |

Heights:
- Zoning caps of 45 ft (13.7 m): https://abc57.com/news/height-variance-approved-for-planned-la-porte-data-center
- AWS Hilliard raised to 63 ft (19.2 m): https://baxtel.com/news/2332
- A two-story pair at 52 ft (15.8 m): https://www.connectcre.com/stories/two-data-centers-proposed-near-luke-afb/
- The site's 22 m is above all of them, and the Level 2 hall inside is 7.5 m clear.

**Options.** All change `engine.ts` `layout.halls`, so every hall-count figure moves:
- the campus intro and the "Data halls" card ("about 45 MW each", the hall count);
- every "per hall" count on the hall cards (`perCampus`);
- the tour's "N racks in M halls";
- the campus and across layouts;
- the baked flows;
- the Unreal campus variants (L1 default, mw10, mw1000, mw5000, liquid100).

| Option | Halls at 10 MW / 100 MW / 1 GW / 5 GW (IT 8.8 / 87.6 / 876 / 4,380 MW) | Building | Notes |
|---|---|---|---|
| A. 100 MW single-story halls | 1 / 1 / 9 / 44 | ≈340 × 130 m (≈433 m²/MW, Abilene's density), ≈14–15 m tall | Matches Abilene; 5 GW still has 4× Hyperion's building count |
| B. 200 MW two-story halls | 1 / 1 / 5 / 22 | ≈260 × 115 m footprint, two floors (≈300 m²/MW, Fairwater's density), ≈16–19 m tall | Keeps today's 260 m length, so the campus layout changes least; matches Fairwater's form |
| C. Tiered: ≈100 MW halls to 1 GW, ≈450 MW buildings above | 1 / 1 / 9 / 10 | 100 MW as A; above 1 GW, ≈450 MW two-story buildings (≈500 × 140 m) | Matches both Abilene and Hyperion; two building kinds to draw |

**Recommendation.**
- Option B is the smallest change that fixes the count and the density. It keeps the 260 m shell length, the
  two-detailed-halls layout and the expansion grid; the shells get deeper (115 m) and two floors at about 17 m.
- Option C is the most faithful at 5 GW, but it needs a second building kind and a new expansion layout.
- With any option, set the shell height with the hall size: about 14 m single-story or 16–19 m two-story.
- Fix C10 (count 2N or block-redundant) in the same change, because the unit substations along each hall are
  re-placed anyway.
- C6 also belongs here: at 5 GW the main transformers must stop at about 150–180 MVA per 34.5 kV secondary.

**Touch points for whichever option.**
- `src/model/engine.ts`: `layout.halls`, and `unitSubs` / `upsModules` for C10.
- `src/scenes/campus-layout.js` (`hallLen`, `hallA`/`hallB`, the expansion grid).
- `src/scenes/campus.js`: H = 22, Hh = 22, roof plant at H + 0.6, unit substations at 11 m along each side, the power
  draw at 22.2 m, and the hall hotspots.
- `src/scenes/campus-architecture.js`: `roofY` 23.4, `shellHeight` 22.
- `tools/blender/build-campus-architecture.py`: the 260 × 22 × 90 envelope and the portals drawn to 23.25 m.
- The across miniature.
- `src/data.js`: the "about 45 MW each" text.
- `campus-blender.test.ts`: the bound `max.y < 23.41`.
- The Unreal campus re-exports.

**Building height alone.** The brief allowed lowering the 22 m shell as a drawing fix. It was left for this decision,
because the right height depends on the option: about 14 m single-story or 16–19 m two-story.

## DGX H100 cabinet and in-row cooling (10/31/2026)

Audit row H23 ("In-row coolers (H100 air variant)") and the hall's share of the DGX H100 cabinet fix (the rack level's side,
with NVIDIA's cabinet, elevation, power strips and front, is in `hardware-audit-fixes-2026-10-30-compute.md` under the same
heading). Branch `fix/hw-h100-cabinet`. Sources, read 10/31/2026:

| Key | Source |
|---|---|
| DELTA | Delta Electronics, In-Row Cooling, Chilled Water, RowCool 29/43/70/95 kW, specifications, https://www.deltapowersolutions.com/en/mcis/data-center-rowcool-cw-cooling-specifications.php (`delta-rowcool-cw`, added) |
| WS | NVIDIA, DGX SuperPOD: Data Center Design Featuring NVIDIA DGX H100 Systems, White Space Infrastructure, https://docs.nvidia.com/dgx-superpod/design-guides/dgx-superpod-data-center-design-h100/latest/infrastructure.html (`nvidia-superpod-h100-whitespace`, added) |
| PL | Same guide, Planning, https://docs.nvidia.com/dgx-superpod/design-guides/dgx-superpod-data-center-design-h100/latest/planning.html (`nvidia-superpod-h100-planning`, added) |
| CO | Same guide, Cooling, https://docs.nvidia.com/dgx-superpod/design-guides/dgx-superpod-data-center-design-h100/latest/cooling.html (already cited in `scenario-sources.md`): "the cold aisle be a minimum of 48 inches wide" |

**Why in-row coolers and not rear-door coils.** Neither NVIDIA page names a cooling product (the guide covers aisle
orientation, containment and oversubscription only). A manufacturer's sheet supports an in-row unit sized for two DGX H100
racks: Delta's RowCool CW-95 gives 79.4 kW sensible "at 40.6°C dry bulb, 21.6°C wet bulb (17.8% RH), with 12°C inlet and
21°C outlet water" (note 4), which is this design's own operating point (`engine.ts`: 12 °C chilled-water supply, 10 K rise,
22 °C cold aisle plus 18 K through the servers = a 40 °C hot aisle), and 91.6 kW with 7 °C water (note 1); the unit is
"600 x 1090 x 2000 mm". Two racks at the model's ≈38 kW are ≈77 kW. Rear-door coils would also have changed the rack
level (a door over the rear the rack level opens to show the strips, cords and optics), the heat path (no hot aisle) and the
hall's containment, so the in-row unit is the smaller and better-sourced change; it also keeps the hall's air-cooled rules.

| Item (audit row) | Old | New | Source |
|---|---|---|---|
| In-row coolers (H23) | 24, one 0.8 m unit at each group's head, for 192 racks × 38 kW = 7.4 MW: ≈310 kW each against the card's "≈60–100 kW each" (assumed) | 78: a 0.6 m unit ahead of every pair of racks and one at each row's end, 13 a row; each is Delta's CW-95 at 79.4 kW. A row's 24 racks draw ≈919 kW at the model's 38.3 kW; twelve units give 952.8 kW, so the thirteenth is the row's spare (N+1). At NVIDIA's 40.8 kW maximum the two rows of a contained aisle draw ≈1,958 kW against 26 × 79.4 ≈ 2,064 kW | DELTA (capacity at 12 °C water, size); PL (40.8 kW for four systems); calc `hall-inrow-count`, assumption `inrow-redundancy` |
| In-row cabinet (H5) | the CDU's 0.8 m cabinet in dark paint, 2.3 m tall | `HALL_INROW` at 600 x 1,090 x 2,000 mm: perforated front and rear doors, a touchscreen, a plinth, and a filler panel from its 2.0 m top to the racks' 2.3 m that closes the contained aisle and takes the chilled-water ports | DELTA (dimensions); door, display and filler representative (`hall-cdu-cabinet`) |
| Capacity card | "≈60–100 kW each" (assumed, `inrow-capacity`) | "79.4 kW each, at 12 °C water in" (spec); "In the hall drawn: 13 a row: 12 carry its 24 racks, one spare (N+1)" (calc); the heat layer's card gains the same capacity row | DELTA |
| Campus count | `ceil(IT MW / 0.1)` (100 kW units, no spare), ≈659 at 100 MW | `engine.ts inrowUnits`: N = ceil(air MW / 79.4 kW), plus one spare per twelve (N + ceil(N / 12)), ≈900 at 100 MW; `INROW` holds the unit; `claim-audit.test.ts` reconstructs it | DELTA; `inrow-redundancy` |
| H100 racks in the hall | the NVL72 cabinet, 600 x 1,070 mm, four groups of eight a row: 192 | the rack level's DGX H100 cabinet, 800 x 1,200 mm, three groups of eight a row: 144 (`hall-slice.js H100_SLICE`, picked by `hallSliceFor`). Eight racks are one DGX SuperPOD H100 scalable unit (32 systems at four a rack) | WS (800 x 1,200 mm recommended); PL, Table 2 (8 racks per 32-system unit) |
| Rack faces | painted and relieved for the 0.52 m face of the NVL72 cabinet, with face handles and a control panel | `paintH100Face` on the 0.72 m face of the 800 mm cabinet (`FACE_H100`): side channels and rails, the painted ears, foam bezels, logo strip and right-ear controls, blanking in every free unit; `H100_FACE` relief (ears, bezel lips, logo strip) at true size, no longer stretched with the cabinet | the rack level's record (`dgx-h100-layout.js`) |

What moved in the H100 hall, following the hall's rules (same rows, pods, row pitch and power room; groups of eight with a
cooling unit at the head; busway runs one per group a side; facility water drops one per cooling unit from a column main):

- **Row length.** Three groups of eight 0.8 m racks with their coolers, plus the spare: 28.2 m, against the NVL72 rows'
  24.2 m. Four groups would have been 37 m and run into the fan wall (rows end 1.65 m short of its face: `rowX1` 21.0 m,
  the leaf rack to 21.75 m, the fan wall's face at 23.36 m). The H100 hall draws 144 racks, not 192.
- **Aisles.** The row centers stay; the 1.2 m racks narrow the cold aisles from 2.53 to 2.40 m (NVIDIA asks at least 48 in,
  1.22 m, CO) and the hot aisles from 1.93 to 1.80 m. The containment roof and doors follow the rack depth.
- **Busway.** 36 runs (an A and a B over each of the 18 groups), each end-fed over its group's first cooler; the twelve power
  blocks now take the groups in order, one or two each (`hall.js`, the NVL72 halls unchanged at two each).
- **Chilled water.** Every cooler takes its own supply and return drop; the coolers stand at the same x in all six rows, so
  13 columns of mains run from the back-wall headers (26 mains, against the NVL72 halls' 8). A row header with short drops
  would read cleaner but is a new pipework rule; not done here.
- **Text.** The level intro says the H100 hall shows 144 racks and why ("NVIDIA's DGX H100 cabinet is 800 mm wide, a third
  wider than an NVL72's, so each row holds three groups of eight") and that chilled water runs to in-row coolers, one between
  every two racks.

Left representative, and why:

- **Spares.** One per twelve (N+1 a row) is the model's choice (`inrow-redundancy`); no cited source sets the redundancy of a
  DGX H100 hall's coolers.
- **The cooler's details.** Doors, perforation, touchscreen, filler and port positions (`hall-cdu-cabinet`).
- **The H100 slice size.** 144 racks is what fits the hall's fixed rows; the model's campus counts do not depend on it.
- **Pipework.** Column mains to every cooler, as the hall's existing rule; the fittings stay representative
  (`hall-pipework-detail`).

Tests: `hall-slice.test.ts` (the slice per accelerator: 144 racks, 78 coolers, 36 runs for the H100 hall; a new block "the
DGX H100 hall: 800 mm cabinets and in-row coolers that carry the load" checks the cabinet, 13 coolers a row, the row's clearance
from the fan wall, the aisle widths, that twelve units carry a row and thirteen give the spare, that an aisle's 26 cover
NVIDIA's 40.8 kW racks, the card's rows and the campus count); `hall-rack-face.test.ts` (the 0.72 m face, the new
`ifxFace`, the `inrow` record); `design-rules-rack-hall-site.test.ts` and `campus-blender.test.ts` (144 H100 risers and
fiber flows); `claim-audit.test.ts` (the in-row count).

Assets regenerated: `tools/blender/references/hall-layout.json` (`export-native-reference.mjs --hall`: the NVL72 records
unchanged; the H100 record gains the cabinet, units, power strips, rails, screws, controls, logo strip, face and blanks; `inrow`
added); `public/models/hall-finish.glb` and `tools/blender/hall-finish.blend` (Blender `build-hall-finish.py`, then
`node tools/compress-models.mjs public/models/hall-finish.glb`); the loader's key went to `?v=20`. Blender script changed:
`build-hall-finish.py` (`HALL_INROW` authored by a new `inrow()` at Delta's size with its filler; `H100_FACE` without handles
or panel, with painted ears, bezel lips and the logo strip; `HL` loaded once, before the cooler).
