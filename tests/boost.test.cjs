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
    // aro pequeño con 2 LEDs rojos 0603 a 1 mA y una SR421SW (1,55 V)
    await page.evaluate(() => { S.product = 'aro'; S.size = 24; S.comps = S.comps.filter((c) => c.kind === 'led'); S.comps.forEach((c) => { c.pkg = 's0603'; c.mA = 1; c.color = 'rojo'; c.beh = 'parpadeo'; }); S.battery = 'sr421'; S.mcu = 'auto'; render(); });
    const a = await page.evaluate(() => ({ bo: D.boost && { chip: D.boost.chip, lcsc: D.boost.lcsc, vout: D.boost.vout, r1: D.boost.r1, r2: D.boost.r2 }, v: D.B.v, mcu: D.mcuId, crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), parts: D.parts.map((p) => [p.ref, p.kind, p.val]) }));
    t.ok(a.bo && a.bo.chip === 'TPS61220' && a.bo.lcsc === 'C15421', 'boost_auto: con 1,55 V se agrega el elevador TPS61220 ' + JSON.stringify(a.bo));
    t.ok(a.bo && Math.abs(a.bo.vout - 2.0) <= 0.08, 'boost_2v: salida cerca de 2,0 V (' + (a.bo && a.bo.vout) + ')');
    t.ok(a.bo && Math.abs(0.5 * (1 + a.bo.r1 / a.bo.r2) - a.bo.vout) < 0.005, 'boost_divider: Vout = 0,5 V × (1 + R1/R2)');
    t.eq(a.mcu, 'attiny10', 'boost_mcu: el ATtiny10 funciona con el elevador');
    t.ok(Math.abs(a.v - a.bo.vout) < 1e-9, 'boost_rail: el circuito se alimenta con la salida del elevador');
    t.ok(!a.crit.some((s) => /no enciende ningún LED/.test(s)), 'boost_ok: sin el bloqueo de 1,55 V ' + JSON.stringify(a.crit));
    t.ok(['TPS61220', '4,7 µH'].every((v) => a.parts.some((p) => String(p[2]).includes(v))), 'boost_parts: chip e inductor en la placa ' + JSON.stringify(a.parts));

    // autonomía con la eficiencia del elevador
    const h = await page.evaluate(() => ({ hours: D.hours, avg: D.avg, raw: BATT.sr421.mAh, vb: BATT.sr421.v, vo: D.boost.vout }));
    const expect = (h.raw * h.vb * 0.8 / h.vo) * 0.8 / h.avg;
    t.ok(Math.abs(h.hours - expect) / expect < 0.02, 'boost_autonomy: autonomía con la energía de la pila y 80 % de eficiencia ' + JSON.stringify(h));

    // UI: voltaje elegible
    const vs = await page.$$eval('#selBoostV option', (o) => o.map((x) => x.value));
    t.eq(vs, ['2.0', '2.1', '2.2'], 'boost_ui: salida 2,0 / 2,1 / 2,2 V');
    await page.selectOption('#selBoostV', '2.2');
    t.ok(Math.abs(await page.evaluate(() => D.boost.vout) - 2.2) <= 0.08, 'boost_22: salida cerca de 2,2 V');

    // pedido
    const ped = JSON.parse(await page.evaluate(() => makePedido()));
    const el = ped.energia.elevador;
    t.ok(el && el.chip === 'TPS61220' && el.lcsc === 'C15421' && el.inductor_uh === 4.7 && el.r_superior_ohm > 0 && el.r_inferior_ohm > 0, 'boost_pedido: elevador en el pedido ' + JSON.stringify(el));
    t.ok(validate(ped), 'boost_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));

    // apagado a mano → vuelve el bloqueo; con CR2032 no hace falta
    await page.selectOption('#selBoost', 'off');
    const off = await page.evaluate(() => ({ bo: D.boost, crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t).join(' | ') }));
    t.ok(!off.bo && /elevador/.test(off.crit), 'boost_off: sin elevador vuelve el bloqueo y lo sugiere');
    await page.selectOption('#selBoost', 'auto');
    t.eq(await page.evaluate(() => { S.battery = 'cr2032'; render(); return D.boost; }), null, 'boost_not_needed: con CR2032 no se agrega');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
