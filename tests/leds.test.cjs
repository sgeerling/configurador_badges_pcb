const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    await page.click('#tools [data-v="led"]');
    const pk = await page.$$eval('#toolOpts [data-k="pkg"] option', (o) => o.map((x) => x.value));
    t.eq(pk, ['s0402', 's0603', 's0805', 's1206', 's3030', 'tht1_8', 'tht3', 'tht5', 'tht8', 'tht10'], 'led_pkgs: SMD 0402/0603/0805/1206/3030 y THT 1,8/3/5/8/10 mm');
    t.ok(await page.locator('#toolOpts [data-k="mA"]').count() === 1 && await page.locator('#toolOpts [data-k="vf"]').count() === 1, 'led_opts: se elige corriente y voltaje');

    // corrientes según el encapsulado
    const opts = await page.evaluate(() => { const r = {}; ['s0402', 's0603', 's3030', 'tht10'].forEach((k) => { r[k] = ledCurrents(k, k === 's3030' ? '3' : 'auto'); }); r.s3030v6 = ledCurrents('s3030', '6'); return r; });
    t.ok(Math.max(...opts.s0402) === 10 && Math.max(...opts.s0603) === 20 && Math.max(...opts.tht10) === 30, 'led_max: cada encapsulado limita su corriente ' + JSON.stringify(opts));
    t.ok(Math.max(...opts.s3030) === 350 && Math.max(...opts.s3030v6) === 150, 'led_max_3030: 350 mA a 3 V, 150 mA a 6 V');

    // resistencia con la corriente y el voltaje elegidos (LiPo 3,7 V)
    const r = await page.evaluate(() => { S.battery = 'lipo180'; S.comps = S.comps.filter((c) => c.kind !== 'led');
      Object.assign(S.opt, { side: 'F', pkg: 's0805', color: 'rojo', mA: 10, vf: 'auto', beh: 'fijo' }); const a = addComp('led', { x: 30, y: 60 }, null);
      Object.assign(S.opt, { pkg: 's0603', color: 'verde', mA: 5, vf: '3.0' }); const b = addComp('led', { x: 25, y: 60 }, null); render();
      const A = D.comps.find((c) => c.id === a.id), B = D.comps.find((c) => c.id === b.id); return { RA: A.R, RB: B.R, eA: e24(1.7 / 0.01), eB: e24(0.7 / 0.005), peak: D.peak }; });
    t.eq(r.RA, r.eA, 'led_R: 0805 rojo a 10 mA → R = (3,7−2,0)/10 mA');
    t.eq(r.RB, r.eB, 'led_vf: voltaje elegido (3,0 V) a 5 mA');

    // 3030 de 6 V con una LiPo: no enciende
    const w6 = await page.evaluate(() => { Object.assign(S.opt, { pkg: 's3030', color: 'blanco', vf: '6', mA: 60, beh: 'fijo' }); addComp('led', { x: 30, y: 45 }, null); render(); return D.warns.filter((w) => w.lv === 'crit' && /6,2 V|no enciende/.test(w.t)).length; });
    t.eq(w6, 1, 'led_3030_6v: avisa que la batería no alcanza para el 3030 de 6 V');

    // 3030 de 3 V a 350 mA parpadeando: MOSFET, resistencia de potencia y pieza real
    const big = await page.evaluate(() => { S.comps = S.comps.filter((c) => !(c.kind === 'led' && c.pkg === 's3030'));
      Object.assign(S.opt, { pkg: 's3030', color: 'blanco', vf: '3', mA: 350, beh: 'parpadeo' }); const c = addComp('led', { x: 30, y: 45 }, null); render();
      const d = D.comps.find((x) => x.id === c.id); const rr = D.parts.find((p) => p.kind === 'res' && /D\d/.test(p.note) && p.note.includes(d.ref)); const q = D.parts.find((p) => p.kind === 'q' && p.note.includes(d.ref));
      return { ref: d.ref, R: d.R, rfp: rr && rr.fp, q: q && q.val, ped: JSON.parse(makePedido()), kicad: makeKicad() }; });
    t.eq(big.R, await page.evaluate(() => e24(0.5 / 0.35)), 'led_3030_R: (3,7−3,2)/350 mA');
    t.ok(/R_1206|R_2512/.test(big.rfp || ''), 'led_power_R: resistencia de potencia (' + big.rfp + ')');
    t.eq(big.q, 'AO3400A', 'led_driver: un MOSFET enciende el LED de más de 20 mA');
    const pf = big.ped.piezas_fijas.find((p) => p.ref === big.ref);
    t.ok(pf && pf.lcsc === 'C2843891' && pf.funcion.corriente_ma === 350 && pf.funcion.driver === 'AO3400A', 'led_pedido: 3030 con LCSC real, corriente y driver ' + JSON.stringify(pf && pf.funcion));
    t.ok(validate(big.ped), 'led_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));

    // THT 10 mm en el script de KiCad
    const k10 = await page.evaluate(() => { Object.assign(S.opt, { pkg: 'tht10', color: 'rojo', vf: 'auto', mA: 20, beh: 'fijo' }); addComp('led', { x: 20, y: 75 }, null); render(); return makeKicad(); });
    t.ok(/LED_THT:LED_D10\.0mm/.test(k10), 'led_tht10: el script de KiCad usa la huella de 10 mm');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
