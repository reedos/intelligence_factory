// Fiber cannot fold at a point. The route contract (side-geometry.js) stays a
// reviewed polyline; the drawn fiber and its moving light follow the same path
// with each interior corner rounded by a quadratic arc of up to 5 mm (4 mm for the thinner laser fibers), a gentle
// representative bend rather than a kink (design rule 5). build-cpo.py applies the identical rounding.
export const CW_BEND = .4;
export function roundCorners(pts, keep = () => false, radius = .5, steps = 6) {
  const out = [pts[0]];
  for (let k = 1; k < pts.length - 1; k++) {
    const p = pts[k], a = pts[k - 1], b = pts[k + 1];
    if (keep(k, pts.length)) { out.push(p); continue; }
    const la = Math.hypot(...a.map((v, j) => v - p[j])), lb = Math.hypot(...b.map((v, j) => v - p[j]));
    const d = Math.min(radius, la * .45, lb * .45);
    const p1 = p.map((v, j) => v + (a[j] - v) / la * d), p2 = p.map((v, j) => v + (b[j] - v) / lb * d);
    for (let s = 0; s <= steps; s++) { const t = s / steps, u = 1 - t; out.push(p.map((v, j) => u * u * p1[j] + 2 * u * t * v + t * t * p2[j])); }
  }
  out.push(pts.at(-1));
  return out;
}
// A fiber cable carries light both ways, and its jacket hides its middle: the moving light of each direction rides
// the top of the jacket, a little to one side (d, in plan; lift, the jacket's radius plus a hair).
export function alongCable(points, d, lift) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    return [p[0] - dz / l * d, p[1] + lift, p[2] + dx / l * d];
  });
}
// Laser feeds once kept a sharp drop from the module aperture and a sharp final lift onto the engine; every corner is
// now rounded (design rule 5). Kept as a hook for routes that must keep a corner.
export const keepCwCorner = () => false;

// Declared pass-throughs for the flow audit (tools/flow-audit.mjs): solids a CPO route enters on purpose, each with
// the reason. Everything else a route crosses is still a finding.
export const CPO_AUDIT = {
  // Both packages are drawn solid on every view (Broadcom-style 12/12/2026, NVIDIA-style 12/25/2026), so a supply
  // path's rise from under the board runs inside the board and the package's layers on purpose; on the Power view the
  // level draws that run again through the package, dimmed (side-cpo-blender.js seeThrough, closed-flows.js xrayFlows).
  // NVIDIA-style: the board, the package's seating recess and substrate, the raised land, then the chip's substrate or
  // a subassembly's socket interposer and its carrier.
  upStack: { through: /Anodized[ _]recess|CPO_BOARD__Midnight[ _]laminate|Package[ _]ceramic|Package[ _]land|Socket[ _]interposer|Switch[ _]ASIC[ _]substrate/i, why: 'vertical power up through the board, the package seat and substrate, the raised land and the chip’s substrate or the socket interposer, shown through them' },
  upSolidStack: { through: /Anodized[ _]recess|CPO_BOARD__Midnight[ _]laminate|Package[ _]ceramic|Organic[ _]build-up[ _]layers/i, why: 'vertical power up through the board, the package substrate and the build-up layers, shown through them' },
  // the same rise under a Broadcom-style engine tile ends up through the tile's fan-out layer: the mold compound beside
  // its electronic die, where the through-mold vias carry power to the redistribution layer (Hot Chips 2024, slide 13)
  upIntoTile: { through: /Anodized[ _]recess|CPO_BOARD__Midnight[ _]laminate|Package[ _]ceramic|Organic[ _]build-up[ _]layers|Fan-out[ _]mold[ _]compound/i, why: 'vertical power up through the board, the package substrate and the build-up layers, then up the tile’s fan-out layer, where its through-mold vias run' },
  // the electrical lanes rise from the substrate into the engine inside its socket retainer
  intoEngine: { through: /RETAINERS/, why: 'up into the engine through its socket retainer' },
  // fiber leaves (and the laser feed arrives) through the engine's own fiber connector
  throughConnector: { through: /CPO_INTERFACES__Connector|Connector molding|strain relief|Fiber[ _]connector[ _]body|Fiber[ _]cable[ _]jacket|Fiber[ _]cable[ _]clamp|Fiber[ _]port[ _]adapter|Engine[ _]cover[ _]frosted[ _]rim/i, why: 'through the engine fiber connector it is plugged into, out through the wall of the clear cover over a Broadcom-style engine, along its fiber cable (under the clamps that hold it) and into the front-panel port the cable ends in' },
  // laser power arrives through the laser module's own connector: it rises from the board under the module's inner end,
  // through the berth's connector and the shelf the module lies on (12/13/2026, when the board and the shelf were drawn),
  // enters the module's body from below and ends at the connector inside it. The body is declared with the connector
  // (12/04/2026): the flow gate had read the 0.2 to 0.6 cm inside the body as 117 findings on 13 routes, on the audit base too.
  intoEls: { through: /CPO_ELS__Connector|Connector molding|Laser[ _]module[ _]anodized[ _]body|Laser[ _]cage[ _]frame/i, why: 'up from the board through its riser, the deck and the berth connector into the laser module, to the power connector inside its inner end' },
  // Broadcom-style laser modules (12/12/2026): power rises from the board under their cage through the berth's
  // connector and the cage shelf the module lies on, into the module's body, and ends at the connector inside it
  intoPls: { through: /Connector molding|Laser[ _]module[ _]anodized[ _]body|Laser[ _]cage[ _]frame/i, why: 'up from the board through the cage shelf and the berth connector into the laser module, to the power connector inside its inner end' },
  // detail: electrical lanes cross the bond pads and the EIC-to-PIC hybrid bond, inside the electronic die they belong to
  throughBond: { through: /Gold[ _]bond[ _]pads|electronic[ _]die[ _]face|hybrid-bond[ _]face/i, why: 'down through the EIC and its hybrid bond to the photonic die' },
  // detail: light enters and leaves the photonic die through its glass fiber-attach blocks
  throughGlass: { through: /(Transmit|Receive|Laser)[ _]glass/i, why: 'through the glass fiber-attach block on the photonic die' },
  // Broadcom-style tile: the electronic die sits in a fan-out layer under the photonic die (Hot Chips 2024 slide 13), so
  // lanes from the substrate rise through the fan-out layer's redistribution into the embedded electronic die
  intoStack: { through: /MZM[ _](photonic|electronic)[ _]die[ _]face|Fan-out mold compound/i, why: 'up through the fan-out layer, beside its through-mold vias, into the embedded electronic die' },
  // the per-lane bus flows (cpo-bailly.js, side-cpo.js): every sampled point rides the same three points
  // (asic tap, entry, landing cell) the wide package-trace bus itself is drawn from, end to end, including the
  // tap on the switch chip's own edge and the landing cell on the engine's die
  onBus: { through: true, why: "the whole run rides the drawn package-trace bus end to end: the ASIC tap, the trace to the engine's own inner edge, then straight into its landing cell" },
};
