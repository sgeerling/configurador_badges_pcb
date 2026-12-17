const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

// Cara «Reverso (la luz NO atraviesa la fibra)»: LED normal soldado en el reverso, mirando hacia afuera
module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });

    for (const tool of ['led', 'rgb']) {
      await page.click(`#tools [data-v="${tool}"]`);
      const sides = await page.$$eval('#toolOpts [data-k="side"] option', (o) => o.map((x) => [x.value, x.textContent]));
      t.ok(sides.length === 3 && sides.some(([v, l]) => v === 'BX' && /NO atraviesa/.test(l)), tool + '_sides: frente, reverso a través de la fibra y reverso hacia afuera ' + JSON.stringify(sides));
    }

    // en el reverso hacia afuera se eligen los encapsulados normales
    const opts = await page.evaluate(() => { S.opt.side = 'BX'; S.tool = 'led'; renderToolOpts(); const a = [...document.querySelectorAll('#toolOpts [data-k="pkg"] option')].map((x) => x.value);
      S.tool = 'rgb'; renderToolOpts(); const b = [...document.querySelectorAll('#toolOpts [data-k="rgbPkg"] option')].map((x) => x.value); return { a, b }; });
    t.ok(opts.a.includes('s0805') && !opts.a.includes('inv1206'), 'bx_led_pkgs: LEDs normales ' + JSON.stringify(opts.a));
    t.ok(opts.b.includes('ws5050') && !opts.b.includes('sk6812e'), 'bx_rgb_pkgs: RGB normales ' + JSON.stringify(opts.b));

    const r = await page.evaluate(() => { S.battery = 'lipo180'; S.comps = S.comps.filter((c) => c.kind !== 'led' && c.kind !== 'rgb' && c.kind !== 'win');
      Object.assign(S.opt, { side: 'BX', pkg: 's0805', color: 'azul', mA: 5, vf: 'auto', beh: 'fijo' }); const a = addComp('led', { x: 30, y: 60 }, null);
      Object.assign(S.opt, { side: 'BX', rgbPkg: 'ws5050', rgbBeh: 'arcoiris' }); const b = addComp('rgb', { x: 45, y: 60 }, null);
      Object.assign(S.opt, { side: 'B', pkg: 's1206', color: 'rojo' }); const c = addComp('led', { x: 38, y: 70 }, null); render();
      const d = (o) => D.comps.find((x) => x.id === o.id);
      return { A: d(a), B: d(b), C: d(c), warns: D.warns.map((w) => w.t), ped: JSON.parse(makePedido()), kicad: makeKicad() }; });
    const P = (ref) => r.ped.piezas_fijas.find((x) => x.ref === ref) || {};
    t.eq([r.A.pkg, r.B.pkg, r.C.pkg], ['s0805', 'ws5050', 'inv1206'], 'bx_pkg: hacia afuera conserva el encapsulado; a través de la fibra usa el de montaje inverso');
    t.ok(!r.warns.some((w) => w.includes(r.A.ref + ' (reverso) no se verá') || w.includes(r.B.ref + ' (reverso) no se verá')), 'bx_no_window: no pide ventana a los LEDs que miran hacia afuera');
    t.ok(r.warns.some((w) => w.includes(r.C.ref)), 'b_window: el de montaje inverso sí pide ventana');
    t.ok(P(r.A.ref).cara === 'B' && P(r.A.ref).huella === 'LED_SMD:LED_0805_2012Metric' && P(r.A.ref).funcion.luz === 'hacia_afuera', 'bx_pedido_led: ' + JSON.stringify(P(r.A.ref)));
    t.ok(P(r.B.ref).cara === 'B' && P(r.B.ref).huella === 'LED_SMD:LED_WS2812B_PLCC4_5.0x5.0mm_P3.2mm' && P(r.B.ref).funcion.luz === 'hacia_afuera', 'bx_pedido_rgb: ' + JSON.stringify(P(r.B.ref)));
    t.eq(P(r.C.ref).funcion.luz, 'atraviesa_fibra', 'b_pedido: el de montaje inverso marca que la luz atraviesa la fibra');
    t.ok(validate(r.ped), 'bx_schema: ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));
    t.ok(/LED_0805_2012Metric', 'D\d+', 'LED Azul', [\d.]+, [\d.]+, back=True/.test(r.kicad), 'bx_kicad: el script lo pone en el reverso sin decir «montaje inverso»');
    // una ventana sobre ambos: solo ilumina el que atraviesa la fibra
    const win = await page.evaluate(() => { const pr = elMM(ART.els[6]); const w = addComp('win', { x: pr.cx, y: pr.cy }, null); if (!w) return null;
      const out = S.comps.find((c) => c.kind === 'led' && c.side === 'BX'); const thr = S.comps.find((c) => c.kind === 'led' && c.side === 'B');
      const m = winMM(w); const xs = m.outer.map((p) => p[0]), ys = m.outer.map((p) => p[1]); const ins = [];
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.25) if (inRegion(x, y, m.outer, m.holes)) ins.push([x, y]);
      const p = ins[Math.floor(ins.length / 2)]; out.u = thr.u = p[0] / GEO.W; out.v = thr.v = p[1] / GEO.H; render();
      const ref = (o) => D.comps.find((x) => x.id === o.id).ref;
      return { out: ref(out), thr: ref(thr), il: JSON.parse(makePedido()).ventanas.flatMap((v) => v.ilumina) }; });
    t.ok(win && win.il.includes(win.thr) && !win.il.includes(win.out), 'bx_ventana: ilumina solo al LED que atraviesa la fibra ' + JSON.stringify(win));
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
