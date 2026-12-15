const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

// LEDs RGB direccionables (SMD, montaje inverso y THT) y LEDs THT de 1,8 / 8 mm
module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });

    // LEDs de un color: THT 1,8 / 3 / 5 / 8 / 10 mm
    await page.click('#tools [data-v="led"]');
    const pk = await page.$$eval('#toolOpts [data-k="pkg"] option', (o) => o.map((x) => x.value));
    t.ok(['tht1_8', 'tht3', 'tht5', 'tht8', 'tht10'].every((k) => pk.includes(k)), 'tht_sizes: THT 1,8 / 3 / 5 / 8 / 10 mm ' + JSON.stringify(pk));
    const thtFp = await page.evaluate(() => [LED_PKGS.tht1_8.fp, LED_PKGS.tht8.fp]);
    t.eq(thtFp, ['LED_THT:LED_D1.8mm_W3.3mm_H2.4mm', 'LED_THT:LED_D8.0mm'], 'tht_fp: huellas KiCad de 1,8 y 8 mm');

    // RGB: tipos en el frente
    await page.click('#tools [data-v="rgb"]');
    const front = await page.$$eval('#toolOpts [data-k="rgbPkg"] option', (o) => o.map((x) => x.value));
    t.eq(front, ['ws1313', 'ws0807', 'ws2020', 'sk3535', 'ws5050', 'thtF5', 'thtF8'], 'rgb_front: 1313, 0807, 2020, 3535, 5050 y THT 5/8 mm');
    const real = await page.evaluate(() => Object.values(RGB_PKGS).every((p) => /^C\d+$/.test(p.lcsc) && p.fp && p.mpn && p.mA > 0 && p.vmin > 3));
    t.ok(real, 'rgb_data: cada tipo tiene pieza LCSC, huella, corriente y voltaje mínimo');

    // reverso: sólo el de montaje inverso
    const back = await page.evaluate(() => { S.opt.side = 'B'; renderToolOpts(); return [...document.querySelectorAll('#toolOpts [data-k="rgbPkg"] option')].map((x) => x.value); });
    t.eq(back, ['sk6812e'], 'rgb_back: en el reverso sólo el SK6812MINI-E de montaje inverso');

    // pedido: huella y LCSC según el tipo; corriente pico según el tipo
    const r = await page.evaluate(() => { S.battery = 'lipo180'; S.comps = S.comps.filter((c) => c.kind !== 'rgb' && c.kind !== 'led');
      Object.assign(S.opt, { side: 'F', rgbPkg: 'ws2020', rgbBeh: 'arcoiris' }); addComp('rgb', { x: 30, y: 60 }, null); render(); const p1 = D.peak;
      Object.assign(S.opt, { side: 'F', rgbPkg: 'ws5050' }); const a = addComp('rgb', { x: 40, y: 60 }, null);
      Object.assign(S.opt, { side: 'B', rgbPkg: 'sk6812e' }); const b = addComp('rgb', { x: 50, y: 60 }, null);
      Object.assign(S.opt, { side: 'F', rgbPkg: 'thtF5' }); const c = addComp('rgb', { x: 35, y: 70 }, null); render();
      const ref = (o) => D.comps.find((x) => x.id === o.id).ref;
      return { p1, p2: D.peak, ra: ref(a), rb: ref(b), rc: ref(c), ped: JSON.parse(makePedido()), kicad: makeKicad() }; });
    const P = (ref) => r.ped.piezas_fijas.find((x) => x.ref === ref) || {};
    t.ok(P(r.ra).huella === 'LED_SMD:LED_WS2812B_PLCC4_5.0x5.0mm_P3.2mm' && P(r.ra).lcsc === 'C52917433', 'rgb_pedido_5050: huella y LCSC ' + JSON.stringify(P(r.ra)));
    t.ok(P(r.rb).huella === 'LED_SMD:LED_SK6812MINI-E_3.2x2.8mm_P1.5mm_ReverseMount' && P(r.rb).lcsc === 'C5149201' && P(r.rb).cara === 'B', 'rgb_pedido_inverso: SK6812MINI-E con la huella de KiCad 10 ' + JSON.stringify(P(r.rb)));
    t.ok(P(r.rc).huella === 'LED_THT:LED_D5.0mm-4_RGB' && /WS2812D-F5/.test(P(r.rc).valor), 'rgb_pedido_tht: WS2812D-F5 ' + JSON.stringify(P(r.rc)));
    t.ok(r.p2 - r.p1 >= 60 + 36 + 36 - 1, 'rgb_peak: la corriente pico suma según el tipo (' + r.p1 + ' → ' + r.p2 + ')');
    t.ok(validate(r.ped), 'rgb_schema: el pedido cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));
    t.ok(r.kicad.includes('LED_SMD:LED_WS2812B_PLCC4_5.0x5.0mm_P3.2mm') && r.kicad.includes('LED_SK6812MINI-E_3.2x2.8mm_P1.5mm_ReverseMount'), 'rgb_kicad: el script de KiCad usa la huella de cada tipo');

    // voltaje: con pila CR2032 (3 V) los RGB no encienden
    const v = await page.evaluate(() => { S.battery = 'cr2032'; S.boost = 'off'; render(); return D.warns.filter((w) => /RGB|colores/.test(w.t) && /3,[3-7] V/.test(w.t)).map((w) => w.lv); });
    t.ok(v.length >= 1, 'rgb_vmin: avisa que la pila no alcanza el voltaje mínimo del RGB ' + JSON.stringify(v));
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
