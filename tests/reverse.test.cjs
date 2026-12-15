const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

// LEDs de montaje inverso: la lente va metida en un agujero de la placa (no basta la ventana de FR4)
module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    const fp = await page.evaluate(() => [LED_PKGS.inv1206.fp, LED_PKGS.inv1206.hole, RGB_PKGS.sk6812e.hole, RGB_PKGS.sk6812e.pads[0]]);
    t.eq(fp[0], 'LED_SMD:LED_1206_3216Metric_ReverseMount_Hole1.8x2.4mm', 'inv_fp: huella de KiCad con el agujero ovalado de 1,8 × 2,4 mm');
    t.ok(fp[1] && fp[1].w === 1.8 && fp[1].h === 2.4 && fp[2] && fp[2].w >= 3.2 && fp[2].h >= 2.8, 'inv_hole: medidas del agujero ' + JSON.stringify(fp.slice(1, 3)));
    t.eq(fp[3], [-2.725, -0.75], 'sk6812e_pads: las patas del SK6812MINI-E quedan fuera del agujero, como la huella de KiCad');

    const r = await page.evaluate(() => { S.battery = 'lipo180'; S.fab = 'fab'; S.comps = S.comps.filter((c) => !['led', 'rgb', 'win'].includes(c.kind));
      const e0 = (generateGerbers().files.find((f) => /Edge_Cuts/.test(f.filename)).gerber.match(/D02\*/g) || []).length;
      Object.assign(S.opt, { side: 'B', pkg: 's1206', color: 'verde', mA: 5, vf: 'auto', beh: 'fijo' }); const a = addComp('led', { x: 30, y: 60 }, null);
      Object.assign(S.opt, { side: 'B', rgbPkg: 'sk6812e', rgbBeh: 'arcoiris' }); const b = addComp('rgb', { x: 45, y: 60 }, null);
      Object.assign(S.opt, { side: 'BX', pkg: 's0805', color: 'azul' }); const c = addComp('led', { x: 38, y: 72 }, null); render();
      const e1 = (generateGerbers().files.find((f) => /Edge_Cuts/.test(f.filename)).gerber.match(/D02\*/g) || []).length;
      const d = (o) => D.comps.find((x) => x.id === o.id);
      return { A: d(a), B: d(b), C: d(c), holes: D.ledHoles, warns: D.warns, ped: JSON.parse(makePedido()), e0, e1 }; });
    t.eq(r.holes.map((h) => h.ref).sort(), [r.A.ref, r.B.ref].sort(), 'holes: un agujero por cada LED de montaje inverso (no para el que mira hacia afuera)');
    t.ok(!r.warns.some((w) => w.lv !== 'info' && /no se verá/.test(w.t)), 'no_window_needed: sin ventana la luz igual sale por el agujero');
    t.ok(r.warns.some((w) => w.lv === 'info' && /agujero/.test(w.t) && /halo|ventana/.test(w.t)), 'halo_tip: sugiere una ventana alrededor para un halo difuso');
    t.eq(r.e1 - r.e0, 2, 'gerber_edge: el contorno lleva el corte de cada agujero');
    const P = (ref) => r.ped.piezas_fijas.find((x) => x.ref === ref) || {};
    t.ok(P(r.A.ref).funcion.agujero_mm && P(r.A.ref).funcion.agujero_mm.ancho === 1.8 && P(r.A.ref).funcion.agujero_mm.forma === 'ovalo', 'pedido_hole_led: ' + JSON.stringify(P(r.A.ref).funcion));
    t.ok(P(r.B.ref).funcion.agujero_mm && P(r.B.ref).funcion.agujero_mm.forma === 'rectangulo', 'pedido_hole_rgb: ' + JSON.stringify(P(r.B.ref).funcion));
    t.ok(!P(r.C.ref).funcion.agujero_mm, 'pedido_no_hole_bx: el que mira hacia afuera no lleva agujero');
    t.eq(P(r.A.ref).lcsc, 'C3646937', 'inv_lcsc_verde: LED verde de montaje inverso con stock en JLC');
    t.ok(validate(r.ped), 'schema: ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));

    // en la Z1 (sin ensamblado automático) se puede usar un 1206 común dado vuelta
    const z = await page.evaluate(() => { S.fab = 'z1'; render(); return D.warns.filter((w) => /dado vuelta|al revés/.test(w.t)).length; });
    t.ok(z >= 1, 'z1_tip: en la Z1 explica que sirve un 1206 común transparente dado vuelta, soldado a mano');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
