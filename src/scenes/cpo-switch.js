// The Quantum-X Photonics Q3450 switch as a whole, counted once: four switch packages of 18 optical engines, two 800G
// ports (two MPO connectors) per engine, 18 removable external light sources and four UDQ4 liquid connections
// (lambda-q3450-unboxing; nvidia-cpo-industry-collaboration-blog). The hall draws the switch's front panel from these
// (hall.js cpoFace), the CPO level draws one package of enginesPerPackage engines (side-geometry.js engineLayout), and the
// CPO cards in data.js quote them, so the three cannot disagree. cpo-switch.test.ts checks the three against each other.
export const CPO_SWITCH = { packages: 4, enginesPerPackage: 18, portsPerEngine: 2, els: 18, udq4: 4, mpoCols: 18 };
CPO_SWITCH.mpo = CPO_SWITCH.packages * CPO_SWITCH.enginesPerPackage * CPO_SWITCH.portsPerEngine;   // 144
CPO_SWITCH.mpoRows = CPO_SWITCH.mpo / CPO_SWITCH.mpoCols;                                          // 8

// Which halls hold CPO switches (12/16/2026, Reed; research/cpo-hall-placement-2026-12-15.md). GB300 NVL72: Lambda runs
// NVIDIA's CPO switches in a GB300 NVL72 fabric of more than 10,000 GPUs (nvidia-lambda-photonics-2026). Vera Rubin: NVIDIA's
// own Vera Rubin NVL72 design lists a CPO switch for the compute fabric (nvidia-rubin-ai-factory-network). No source pairs
// CPO with the H100's or GB200's 400G fabrics, so those halls run pluggable optics only, and the CPO level, which shows the
// package of a switch in the hall, opens on CPO_FALLBACK when it is entered from one of them (app/stage.js).
export const CPO_HALLS = ['gb300', 'rubin'];
export const CPO_FALLBACK = 'gb300';
export const cpoInHall = accelId => CPO_HALLS.includes(accelId);
// The hall's CPO rack: one spine rack of the ten, two switches in it, as each pluggable spine rack beside it holds two
// Quantum-X800 Q3400s with the same 144 ports of 800G, so they swap switch for switch (hall.js, the spine row). Its index
// puts it across the aisle from a coolant unit of the front row, whose rack loop it shares.
export const CPO_RACK = { spineIndex: 7, switches: 2, switchW: 3950 };   // 3.95 kW a switch, NVIDIA's figure (data.js q3450W)
