# Where a CPO switch stands in a real AI data hall (research, 12/15/2026)

Question from Reed: does the CPO rack's place in the data hall make sense, and where would it make the most sense?
Read-only research. Nothing in either repo was edited except this file.

## How to read the labels

- **STATED**: the named source says it.
- **INFERRED**: my reading or arithmetic from stated facts. The reasoning is shown.
- **SPECULATED**: a guess with no source behind it.
- **[opened, exact]**: I read the text myself (PDF text extracted to a scratch folder, or the page itself). Quotes are exact.
- **[fetch summary]**: the page was read by the fetch tool's small model. The quoted strings are what it returned, and I did not re-read the page. Treat the wording as probably exact and check before it goes on the site.
- **[lead]**: seen only in search-result snippets, or I could not open the source. It is not evidence.

Sources I could not open: the Register 11/22/2025 CPO piece and the Next Platform 10/17/2025 piece (both redirect to a pay-per-crawl host, which I did not follow), the ECOC 2025 Meta paper (DOI 10.1109/ECOC66593.2025.11263202; found, abstract not opened), HPCwire's 03/18/2026 GTC roadmap piece (403), the DCD Lambda piece (403), and the HPCwire and SDxCentral Lambda pieces (403). I could not render PDF figures (no poppler `pdftoppm` here), so the rack-layout drawings in NVIDIA's reference architectures (RAs) are unread. That is the biggest gap, see section 4.

---

## 1. Short answer

### Per scenario (what I would put in the model)

| Scenario | CPO in the hall? | Where, in what role | Connected to | In service? |
|---|---|---|---|---|
| H100 (DGX H100, 400G IB, QM9700) | **No.** Remove the CPO rack from this hall. | Nothing. The Q3450 is an 800G XDR product (2025-26) and no source pairs CPO with 400G NDR clusters. Show CPO in the CPO level only. | n/a | n/a |
| GB200 NVL72 | **No** by default. Same removal. | NVIDIA's GB200 SuperPOD RA lists Quantum QM9700 for the compute fabric. I found no GB200 CPO deployment. | n/a | n/a |
| GB300 NVL72 | **Yes, as a real in-service switch rack.** | In the spine row (and, if you want to be faithful to the one named deployment, as the leaf racks too). Dedicated switch rack, not inside a compute rack. | 48 V DC busbar, the liquid loop (UQD04 couplings, rack manifold), MPO fiber through the runways to the leaf/compute side | **In service.** Lambda ran it in production at Quebec (11/16/2026). Label it "early adopter", since NVIDIA's own reference architectures still list pluggables. |
| Vera Rubin | **Yes, as a normal listed option, in service.** | A dedicated network ("Compute E/W switch") rack that holds leaf and spine switches. NVIDIA's RA lists the CPO SN6810-LD next to the pluggable SN6600-LD in that rack. | Busbar, MGX 1.2 liquid-cooled rack on the same liquid-cooling domain, fiber | **In service.** A mixed hall (pluggable liquid-cooled racks plus CPO racks) is the accurate picture. |

### Ranking of the three offered options (for the GB300 and Rubin halls, where a CPO rack belongs)

1. **Option 2, in the spine row and in service.** It matches the evidence: Lambda's 10,000-GPU GB300 deployment and NVIDIA's Rubin RA both put CPO into the production fabric. A "trial spine" is the conservative framing for GB300, an ordinary spine for Rubin.
2. **Option 1, in the spine row, installed but switched off.** It fixes the "orphan rack" problem but invents a state that no source documents (see section 2, Q5). Use it only if Reed wants the hall to keep saying "this scenario does not deploy CPO".
3. **Option 3, staging room outside the hall.** Closest to documented practice for a *new* generation (integrators burn in racks before delivery), but it hides the switch and loses the teaching point (where it stands, how coolant and fiber reach it).

**A better answer than the three:** per scenario, as in the table. Delete the CPO rack from the H100 and GB200 halls. In the GB300 and Rubin halls, put the CPO rack *in the network rack group*, wired and live, and say honestly which operator and date justify it. The H100 and GB200 halls then no longer need a "comparison, not deployed" apology on the hall card.

Evidence strength: GB300 is the strongest (a named, announced, production deployment). Rubin is supported by NVIDIA's reference architecture listing the CPO model, but I found no named Rubin CPO deployment yet, and NVIDIA's own Rubin SuperPOD text names the pluggable SN6600 and Q3400 as the compute fabric (see Q4).

---

## 2. Evidence per question

### Q1. Which tier do CPO switches serve, and what is shipping

**Quantum-X Photonics Q3450-LD (InfiniBand)**

- STATED, NVIDIA Q32xx/Q34xx XDR user manual, rev 1.5, May 2026 (revision history: "May 2026  1.5  Added Q3450 Co-Packaged Optics Topology in Cable Installation." and "November 2025  1.3  Preliminary version with the Q3401-RD and Q3450-LD systems."), https://docs.nvidia.com/nvidia-q32xx-and-q34xx-xdr-800gb-s-infiniband-switch-systems-user-manual.pdf [opened, exact]. Section 1.1 Ordering information: "NVIDIA Quantum-3 based XDR InfiniBand CPO Switch, Q3450-LD, 4U, 144 XDR Ports over 144 MPOs Connectors, 48VDC, Managed, C2P Liquid-cooled, Rail Kit, ES" with lifecycle phase "Prototype", while the Q3400-RA and Q3401-RD rows read "P-Rel". So as of May 2026 NVIDIA's own manual labels the Q3450-LD a prototype engineering sample.
- STATED, same manual, section 3.10.2.4 "Q3450 Co-Packaged Optics Topology" [opened, exact]. The table lists: "1.6T dual port XDR Transceiver ... Transceiver to be connected to another pluggable XDR switch"; "800G Single port XDR Transceiver ... Transceiver to be connected to a pluggable XDR HCA (compute side)"; "Single-mode MPO12-MPO12 ... Fiber optical cable to be connected between XDR transceivers or CPO switches".
  - INFERRED: a Q3450 can face a compute NIC (through an 800G pluggable at the NIC end), a pluggable switch (through a 1.6T pluggable at that end) or another CPO switch (plain MPO cable). So it can serve leaf, spine or both, and the compute-side modules in the model's trays stay pluggable either way.
- STATED, NVIDIA product page "NVIDIA Silicon Photonics", undated, https://www.nvidia.com/en-us/networking/products/silicon-photonics (read as .md) [fetch summary]: "connecting NVIDIA's GB300 racks with OSFP pluggable optical modules demonstrating scale-out topology" and "connecting over 10,000 GPUs in a non-blocking, two-level fat-tree topology"; "Design simplicity and power efficiency drives CoreWeave, Lambda, Meta, Microsoft, and Oracle Cloud Infrastructure as first adopters." Availability for Spectrum-X: "Available in the second half of 2026".
- **STATED, the strongest single source: Lambda deployment.** NVIDIA blog "Lambda Boosts AI Factory Resiliency and Efficiency With NVIDIA Photonics", 11/16/2026, https://blogs.nvidia.com/blog/lambda-photonics/ [fetch summary]: "The cloud provider is using the switches to connect NVIDIA GB300 NVL72 racks with more than 10,000 GPUs"; "NVIDIA Photonics switches, each with 144 ports running at 800Gb/s"; "Each switch has 18 removable external light sources"; "Liquid cooling carries heat away from the switch chip and optical engines."; "Across rack, scalable unit and pod configurations, the network maintains the same throughput"; "up to 5x better power efficiency and up to 15x higher reliability than conventional pluggable optics". Corroborated by GCN 11/18/2026 (https://gcn.com/lambda-nvidia-photonics-switches-gpus/23342/) and Baxtel 11/23/2026 (https://baxtel.com/news/lambda-deploys-nvidia-photonics-switches-across-10-000-gpus-at-qscale-campus), both [fetch summary]: announced "November 16 at the SC26 supercomputing conference in Chicago", at Lambda's Quebec campus (QScale, Levis). None of the three gives a switch count, leaf/spine split or hall position.
- **Which tier did Lambda use?** Lambda's own cluster model: Wccftech 06/11/2026, https://wccftech.com/nvidia-first-co-packaged-optics-switch-lands-at-lambda-cutting-3kw-per-rack/ [fetch summary] (a trade-press copy of Lambda's technical analysis; Lambda's own page was not re-opened): table rows "576 GPUs | 12 CPO switches", "4,608 GPUs | 100", "10,368 GPUs | 216", "41,472 GPUs | 1,440", plus "the back-end fabric now accounts for 86% of their networking power in a three-layer cluster".
  - INFERRED (my arithmetic, not Lambda's words): with 144-port switches, a 576-GPU cluster is 8 leaf (72 ports down, 72 up) + 4 spine = 12. 10,368 GPUs is 144 leaf + 72 spine = 216. 41,472 GPUs is 576 + 576 + 288 = 1,440 (three tiers). So Lambda's count treats **every** back-end switch, leaf and spine (and super-spine), as CPO. The 4,608 row (100) does not fit my arithmetic (96), so that row is unexplained.
  - Caveat: these are a model of cluster sizes ("could free up 658 kW" for 10,368 GPUs, per TechTarget 11/17/2026 [fetch summary]), not the live Quebec count, which no source gives.
- STATED, Lambda blog "Silicon Photonics for AI Clusters", 11/21/2025, https://lambda.com/blog/silicon-photonics-for-ai-clusters-performance [fetch summary]: image caption "Two-layer 1,152 GPU NVIDIA GB300 NVL72 Cluster with Quantum-X800 Photonics switches"; says Lambda is adopting CPO "for its GB300 NVL72 and Vera Rubin NVL144 clusters".
- STATED, Lambda unboxing post, 06/01/2026, https://lambda.com/blog/unbox-one-of-nvidias-first-co-packaged-optics-samples-with-lambda [fetch summary]: "Rear panel: 48V DC busbar power input and UDQ4 liquid cooling quick disconnects."; "The switch is part of the same liquid-cooled, busbar-powered layer."; "Lambda and NVIDIA worked together on rack design, power delivery, cooling, and fiber termination."

**Spectrum-X Photonics (Ethernet)**

- STATED, NVIDIA technical blog, "Scaling Power-Efficient AI Factories with NVIDIA Spectrum-X Ethernet Photonics", 01/06/2026, https://developer.nvidia.com/blog/scaling-power-efficient-ai-factories-with-nvidia-spectrum-x-ethernet-photonics [fetch summary]: "The SN6800 switch delivers 409.6 Tb/s of total bandwidth across 512 ports of 800 Gb/s, or 2,048 ports of 200 Gb/s"; the SN6810 is named in a figure caption; the switch is for "scale-out and scale-across on the NVIDIA Rubin platform". The post does not say leaf or spine.
- STATED, NVIDIA Spectrum-6 SN6000 hardware manual, "Last updated: December 10, 2026", https://networking-docs.nvidia.com/sn6000hw/introduction [fetch summary]: SN6600-LD and SN6600 use OSFP cages; "SN6810-LD uses MMC-16 ports and 'co-packaged optics (CPO)'"; SN6810-LD is a "2RU liquid-cooled design", "MGX v1.2 Rack solution build", "40-60 VDC busbar power". The page does not give a lifecycle phase. SN6800 (512 MMC-16 ports) is the 4-ASIC part.
- STATED, NVIDIA press release 05/31/2026 (already in sources.js as `nvidia-vera-rubin-production-2026`): Spectrum-X Ethernet Photonics "now in production", "with CoreWeave, Lambda and Oracle Cloud Infrastructure among the first ecosystem partners and adopters" (quoted from the local note `cpo-landscape-2026-10-01.md`, item 1, which opened it).
- STATED, SDxCentral 07/21/2026, https://www.sdxcentral.com/news/nvidia-debuts-spectrum-6-switches-to-power-next-gen-ai-networking/ [fetch summary]: CPO form factor "is expected to start shipping later this year"; "Both are liquid-cooled."; operators planning to deploy: Microsoft, CoreWeave, Nebius and SpaceXAI. (Secondary press, vendor-sourced.)
- STATED, TrendForce 07/27/2026 and StorageReview 08/15/2026 (both from the local note, opened there): NVIDIA "has begun shipping its next-generation Spectrum-X CPO switch to select partners"; "Cloud providers, including CoreWeave, Lambda, Oracle Cloud Infrastructure, Microsoft Azure, IBM Cloud, and Nebius, are among the early adopters".
- **Status call:** Quantum-X Photonics Q3450-LD is **in production use** (Lambda, announced 11/16/2026) after an engineering-sample phase in May-June 2026. Spectrum-X Photonics is **in production per NVIDIA (05/31/2026) with small-volume shipments (TrendForce, 07/27/2026)**. I found no named, sized Spectrum-X Photonics cluster deployment and no tier statement for it. INFERRED: its tier in a Rubin hall is whatever NVIDIA's Rubin RA says (next section).

**Broadcom**

- STATED, Broadcom press release 10/08/2025 (local note item 6, opened via a syndicated copy): TH6-Davisson "now shipping" and also "currently sampling the TH6-Davisson BCM78919 device to its early access customers and partners." Treat as sampling.
- STATED, Broadcom 10/01/2025 (local note item 7): "one million cumulative 400G equivalent port device hours of flap-free CPO operation at Meta"; "The absence of link flaps in Meta's high-temperature lab characterization environment". The ECOC 2025 paper behind it is titled "Co-Packaged Optics Technology Evaluation for Hyperscale Data Center Fabric Switches" (Meta authors; DOI 10.1109/ECOC66593.2025.11263202 per Crossref in a search snippet). I did not open its abstract. "Fabric switches" does not say leaf or spine. So the Meta evidence is a **lab** evaluation, and no tier is stated.
- [lead] The Register 11/22/2025 is reported in a search snippet as saying Meta "deployed Broadcom's 51.2 Tbps co-packaged optical switches, codenamed Bailly, in its datacenters". I could not open the article. Do not cite until read.
- STATED, TrendForce 07/27/2026: Bailly "entered volume manufacturing with support from Delta Electronics and Micas Networks" and "has already completed deployment validation with hyperscale operators such as Meta" (local note item 3).
- Not found: any named TH6-Davisson production deployment, or any named Oracle, Microsoft or xAI CPO cluster with tier detail.

**Scale-across:** STATED only as NVIDIA positioning (the 01/06/2026 blog line above). No source I opened describes a scale-across CPO switch standing in a hall, and scale-across means links between sites, so it would not be a rack in a single hall anyway (INFERRED).

### Q2. Where the switches physically sit

- STATED, NVIDIA "Vera Rubin NVL72 AI Factory" reference architecture, network logical architecture page, undated, https://docs.nvidia.com/reference-architectures/vera-rubin-nvl72-ai-factory/network-logical-architecture [fetch summary]: "Dual-plane Compute fabric using 12 SN6600-LD, SN6600-AC, or SN6810-LD switches" (1SU = 3 NVL72 racks); "Eight leaf switches and four spine switches across both planes"; in the sample 1SU layout "the 12 racks include 'Two Compute-fabric switch racks' and 'Two converged scale-in switch racks'"; "Final cable lengths and breakout configurations depend on the physical rack layout and switch placement."
- STATED, same RA, data center design page, https://docs.nvidia.com/reference-architectures/vera-rubin-nvl72-ai-factory/data-center-design [fetch summary]: "The Compute E/W switch racks may use liquid-cooled SN6600-LD/SN6810-LD switches or air-cooled SN6600-AC switches."; "The dedicated switch-rack elevations consolidate up to eight switches per rack."; "The one-SU sample contains three Vera Rubin NVL72 racks with three corresponding MGX Vera C2 racks"; the two-SU sample adds "three Spectrum-X leaf racks"; sample layouts are "not prescriptive floor plans". The page says nothing on end-of-row versus middle-of-row.
  - INFERRED: in NVIDIA's own sample, leaf and spine switches for the compute fabric stand in **dedicated network racks within the SU's rack group**, not inside compute racks. The model's "leaf rack at the end of each compute row plus a spine row" is a plausible arrangement, but NVIDIA's text does not say end-of-row. 12 switches in 2 racks (six each) puts leaf and spine in the same racks in the 1SU sample.
- STATED, NVIDIA DGX SuperPOD GB200 RA, "Last updated on Nov 19, 2025", https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/dgx-superpod-architecture.html [fetch summary] and the PDF [opened, exact]: Figure 2.1 is captioned "Complete Rack Layout in One Row" for one SU of 8 DGX GB200 racks, "Each SU requires a Thermal Design Power (TDP) of 1.2 Megawatts (MW)". Compute fabric (PDF, around line 314): "NVIDIA Quantum QM9700"; "There are 8 leaf switches (one for each compute rack)" per spine-leaf group. The figure itself is an image I could not view, so where the leaf switches stand in that row is unconfirmed.
- STATED, NVIDIA Vera Rubin DGX SuperPOD RA (InfiniBand version), https://docs.nvidia.com/dgx-superpod-reference-architecture-with-dgx-vera-rubin-nvl72.pdf [opened, exact]: "Figure 1 shows the rack layout of a single SU (Scalable Unit). Each SU requires a Thermal Design Power (TDP) of ~2 Megawatts (MW)."; Table 1 "Compute Fabric  NVIDIA Q3400 InfiniBand Switch"; "Thanks to the enhanced port radix if 144 port for Q3400-RD Quantum-X800 switches, we can scale the SuperPOD up to 18 SUs with a two-layer fabric. Each SU contains a total of sixteen leaf switches distributed in 8 rails". (The document is undated in its text; the web edition says "Last updated on May 05, 2026".)
- STATED, Vera Rubin DGX SuperPOD RA (Spectrum-X version), https://docs.nvidia.com/dgx-superpod-spectrum-x-reference-architecture-with-dgx-vera-rubin-nvl72.pdf [opened, exact]: Table 1 "Compute Fabric  NVIDIA Spectrum 6 SN6600 Ethernet Switch"; "SN6600-LD has 128 ports of 800 Gbps speed"; "There are 4 switches per plane at leaf layer representing 4 rails that connect to 3 DGX racks with 54 ports on each rail." Neither SuperPOD RA mentions photonics or CPO anywhere (I searched both extracted texts for "photon", "CPO", "co-packaged": no hits).
- STATED, NVIDIA Q3450 manual section 3.10.2.2: "This co-packaged silicon photonics XDR switch does not include OSFP cages. Users must connect single-mode fiber directly to the MPO connectors on the front panel." The compute racks reach it by fiber, so the CPO switch can stand anywhere fiber reaches (INFERRED), like a pluggable switch.
- Not found: any operator statement of where its CPO switch racks stand (end of row, middle, central). Lambda's posts say only "rack design" and "fiber routing" were worked through.

### Q3. Cooling

- STATED, Q3450 manual section 3.14.1 [opened, exact]: "The Q3450-LD liquid-cooling system features two parallel cooling loops operating concurrently. Liquid enters via two separate inlet ports and exits through two outlet ports." Section 3.14.3 (table text is column-scrambled in extraction, but these rows are unambiguous): "Minimal liquid inlet temperature 17 °C", "Maximal liquid inlet temperature 45 °C", "Maximal liquid return temperature 55 °C", "Target sustained system flow rate 4.3 l/min", "Tray side (male): UQD04", "Rack manifold (female) side: BUQD04", coolant "Recochem OAT PG25". Specifications: "4xUDQ4" liquid connectors; "2x DGX Compliant Bus Bar connectors"; "40V - 60V input voltage". Section 3.14.2: "Failure to fully flood the cooling system with liquid before powering-on may cause significant damage and void the warranty."
  - Practical meaning (INFERRED): it plugs into a **rack manifold** by blind-mate-style quick couplings, like an NVL72 compute tray does. It needs coolant, power and fiber *before* it can be switched on, and flooding first.
- STATED, NVIDIA Vera Rubin NVL72 AI Factory RA data center design page [fetch summary]: "MGX 1.2 rack ... Used for liquid-cooled, DC busbar-powered infrastructure, including Vera Rubin NVL72 and liquid-cooled network equipment."; "The sample uses 640 kW-class CDUs for the liquid-cooled equipment."; the two-SU layout "uses 1,350 kW-class CDUs". The page does not say that compute and switch racks share a CDU. INFERRED: "liquid-cooled equipment" in a single sentence with one CDU class says the sample treats compute and liquid-cooled network racks as one liquid-cooling domain.
- STATED, CoreWeave blog, "Liquid-Cooled Switching Doubles AI Network Bandwidth Per Rack", page metadata date 10/02/2026, https://wf.coreweave.com/blog/liquid-cooled-switching-doubles-ai-network-bandwidth-per-rack [fetch summary]: "Valvey brings the network into the same thermal management loop as Vera Rubin NVL72."; "In a standard 48U rack, 16 SN6600-LD switches can be deployed". About the pluggable liquid-cooled SN6600-LD, not CPO.
- STATED, Lambda 06/01/2026 [fetch summary]: "The switch is part of the same liquid-cooled, busbar-powered layer." This is the closest operator statement for the Q3450 itself: the CPO switch hangs off the same liquid and busbar infrastructure as the NVL72 racks. It does not say whether a dedicated CDU or the compute CDU serves it.
- Not found: a Q3450 rack or CDU installation guide beyond the manual above.

**Important observation for the model:** being liquid-cooled does **not** make a switch CPO. The SN6600-LD is liquid-cooled with 64 OSFP cages (SN6000 manual, above). In the Rubin hall the pluggable switch racks themselves can be liquid-cooled MGX racks.

### Q4. Realistic hall per generation

| Scenario | Evidence | Realistic call |
|---|---|---|
| H100 (2022-23) | Q3450 is XDR 800G, 2025-26. NVIDIA's H100 SuperPOD uses QM9700 (NDR). Not researched further. | No CPO. INFERRED from dates. |
| GB200 NVL72 (2024-25) | GB200 SuperPOD RA, 11/19/2025: QM9700. No CPO deployment found. | No CPO. |
| GB300 NVL72 (late 2025-26) | Lambda, 11/16/2026, >10,000 GPUs, production. NVIDIA product page demo "connecting NVIDIA's GB300 racks". B300 XDR SuperPOD RA lists Q3400 (pluggable) [lead: search snippet, not opened]. | CPO as the fabric at the early adopter; pluggable as NVIDIA's reference default. In service. |
| Vera Rubin (volume ramp late 2026-27) | NVIDIA Rubin RA lists SN6810-LD (CPO) as a compute E/W option; the SuperPOD RAs name Q3400 and SN6600 (pluggable). Spectrum-X Photonics "now in production" (05/31/2026); Lambda said it is adopting CPO for Vera Rubin NVL144 (11/21/2025). | Both. CPO is a listed option, pluggable liquid-cooled is the headline fabric in the SuperPOD docs. A mixed hall, CPO in service. |

NVIDIA now calls the platform "Vera Rubin NVL72" in its RAs (INFERRED from document titles: "DGX Vera Rubin NVL72"). The model says NVL144 "as modeled". See section 3.

### Q5. "Installed and cabled but not in service" as practice (lower priority)

- I found **no** source describing an installed-but-powered-off production switch rack as a standard practice. A search for it returned only adjacent practice [search snippets, not opened]: Supermicro rack integration includes "burn-in and testing" before shipment, Dell checks cabling and connectivity against a rack spec, and CoreWeave's Rubin bring-up post describes nodes entering "a staging environment". These are staging at the integrator or a bring-up queue, which is closer to option 3 than option 1.
- STATED, Lambda 06/01/2026 [fetch summary]: "Engineering samples are a chance to work through rack design, cooling, power delivery, fiber routing, and the installation process with the vendor while the product is still becoming real." The first Q3450s were therefore installed on the floor as engineering samples, in service-like conditions, with the vendor. That is evidence for "real position, early", not for "dark rack".
- INFERRED: Option 1 (landed but switched off) would be believable only as a short commissioning state. It is not a documented steady state, so it reads as filler for a hall card.

---

## 3. What would change in the model's text

These are claims the evidence contradicts or that need rewording. I read the quoted strings in `src/data.js` (lines about 1091 and 1798-1804) only.

1. **"A comparison, not deployed here" / "This scenario's switches use pluggable modules. The CPO switch set apart at the end of the spine row is a comparison"** (`PARTS.hall`, data.js ~1798). True for H100 and GB200 (and then the rack should go). **False for GB300 and Rubin** if the model draws their production halls: Lambda runs CPO in a GB300 NVL72 fabric, and NVIDIA's Rubin RA lists a CPO switch for the compute fabric.
2. **"Every switch actually counted in this hall still takes pluggables, as most fabrics do today."** Contradicted for a GB300 hall built like Lambda's (every back-end switch CPO, by my arithmetic on Lambda's table) and for a Rubin hall that uses SN6810-LD. Keep it only on the H100 and GB200 halls. For GB300 and Rubin say "most fabrics still use pluggables; Lambda's 10,000-GPU GB300 hall (11/16/2026) is the first large CPO fabric", sourced.
3. **Tag "CPO alternative · disconnected" and "connected to nothing"**: remove. Every real rack is fed. Replace with the switch's real connections: 48 V busbar, the liquid manifold (UQD04), fiber (MPO). If the rack stays dark by design (option 1), the tag should say "installed, not yet in service" and cite nothing, because no source documents it.
4. **"stands 0.6 m past the end of the spine row"**: in NVIDIA's RA the switch racks are part of the SU's dedicated network racks, with up to eight switches per rack. A single switch alone in a rack is unusual (a 48U rack takes 16 SN6600-LD per CoreWeave; a 4U Q3450 would allow many). If one rack holds one Q3450, say it is a partial rack or put a few in it.
5. **Counts and figures to recheck** (not wrong, but my sources disagree with each other):
   - 144 MPO ports: the Q3450 manual says "72 MPO connectors, where each connector supports two independent 4-lane XDR ports, for a total of 144 XDR ports" (section 3.10.2.2) but the ordering table says "144 XDR Ports over 144 MPOs Connectors" and the spec table "144 MPO connectors". The ELS paragraph (3.13.1: 18 modules x 8 emitters = 144 lasers, "one dedicated laser per MPO") matches 144. Lambda and the fetched NVIDIA blogs say "144 ports". The manual contradicts itself, so keep "144 ports" and avoid asserting the connector count.
   - About 3.95 kW: the manual's Q3450-LD power row reads "Max power with active cables: 4.3kW", but the spec table text is scrambled across columns in extraction. Wccftech quoted 3.95 kW for NVIDIA's silicon photonics solution. Recheck the manual's table by eye before changing.
   - 4 UDQ4 couplings: matches the manual ("4xUDQ4"; the same manual also writes UQD04). The two loops use two inlets and two outlets.
   - "9 W a port, against 30 W with pluggables" in the hall card: I did not check it in this pass. SemiAnalysis (local note) says about 4-5 W per 800G for the Q3450, and NVIDIA's 01/06/2026 blog says "5x power reduction per 1.6 Tb/s port".
6. **"Vera Rubin (NVL144 as modeled)"**: NVIDIA's current reference architectures say "DGX Vera Rubin NVL72", and the 1SU sample is 3 racks. NVL144 is a counting convention (dies) from 2025 material and Lambda's 11/21/2025 wording. Worth one clarifying line.
7. **Rubin hall pluggable racks**: NVIDIA's Rubin RA lists the pluggable switch as liquid-cooled "SN6600-LD" (64 OSFP cages, 2U) or air-cooled "SN6600-AC", in MGX 1.2 liquid-cooled racks. If the model draws the Rubin pluggable network racks as air-cooled blocks, that is one valid option but not NVIDIA's lead one. I did not check what the model draws.
8. **Manual status line**: the Q3450-LD was labeled "Prototype ... ES" in the May 2026 manual. If the card says "shipping" for the Q3450, tie it to Lambda's 11/16/2026 production announcement, not to the manual.

---

## 4. Open questions I could not settle

1. **Rack-layout figures in NVIDIA's RAs.** GB200 Figure 2.1 ("Complete Rack Layout in One Row"), the Rubin SuperPOD Figure 1 and the Rubin AI Factory sample layouts show where leaf and spine racks stand. I could not render PDFs here. Someone with a PDF viewer should look at them, since the answer to "end of row or middle of row" is in those figures. Text only says dedicated network racks within the SU group.
2. **Leaf versus spine for Lambda's live deployment.** My leaf/spine reading comes from arithmetic on a modeled table. The live switch count and tier split are not public in anything I opened. Lambda's own Business Wire release and NVIDIA's blog are the places to check, and I only reached the NVIDIA blog through a summary.
3. **Whether CPO switch racks share the compute racks' CDUs.** NVIDIA's text and CoreWeave's say "same thermal loop"/"liquid-cooled equipment", but I found no explicit statement for the Q3450.
4. **Meta's Bailly tier.** The paper's title says "Fabric Switches". Abstract unread, and the Register piece unopened.
5. **Spectrum-X Photonics shipping dates and named deployments** after 08/2026. Only "production" and "select partners" statements; no sized cluster.
6. **GB200 and H100 CPO compatibility.** I assumed none from dates and the RAs. The Q3450 spec lists "400, 800Gb/s per port", which suggests it could talk to 400G NICs, but no source describes such a pairing.
7. **The B300 XDR SuperPOD RA** (Q3400-RA as compute fabric) came only from a search snippet. Open it before saying "NVIDIA's own GB300-era RA is pluggable".

## 5. Source list (all accessed 12/15/2026)

- NVIDIA Q32xx/Q34xx XDR switch manual, rev 1.5 (May 2026), PDF: https://docs.nvidia.com/nvidia-q32xx-and-q34xx-xdr-800gb-s-infiniband-switch-systems-user-manual.pdf (opened, exact)
- NVIDIA DGX SuperPOD, Vera Rubin NVL72, InfiniBand: https://docs.nvidia.com/dgx-superpod-reference-architecture-with-dgx-vera-rubin-nvl72.pdf (opened, exact)
- NVIDIA DGX SuperPOD, Vera Rubin NVL72, Spectrum-X: https://docs.nvidia.com/dgx-superpod-spectrum-x-reference-architecture-with-dgx-vera-rubin-nvl72.pdf (opened, exact)
- NVIDIA DGX SuperPOD GB200 RA (11/19/2025): https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/_downloads/238ab33ee345a7241fc2f15eedc2ff6c/RA11338001-DSPGB200-ReferenceArch.pdf (opened, exact)
- NVIDIA Vera Rubin NVL72 AI Factory RA: https://docs.nvidia.com/reference-architectures/vera-rubin-nvl72-ai-factory/data-center-design and .../network-logical-architecture (fetch summary)
- NVIDIA Spectrum-6 SN6000 manual (12/10/2026): https://networking-docs.nvidia.com/sn6000hw/introduction (fetch summary)
- NVIDIA blog on Lambda, 11/16/2026: https://blogs.nvidia.com/blog/lambda-photonics/ (fetch summary)
- NVIDIA technical blog on Spectrum-X Photonics, 01/06/2026 (fetch summary); NVIDIA silicon photonics page (fetch summary)
- Lambda 06/01/2026 and 11/21/2025 blogs (fetch summary); Wccftech 06/11/2026, GCN 11/18/2026, Baxtel 11/23/2026, TechTarget 11/17/2026, ITDigest 11/23/2026, SDxCentral 07/21/2026, CoreWeave blog 10/02/2026 (fetch summary; trade press or vendor marketing)
- Local: `research/cpo-landscape-2026-10-01.md` (Broadcom, TrendForce, StorageReview, NVIDIA press release items, opened in that pass)
