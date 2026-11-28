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
    const opts = await page.$$eval('#selBatt option', (o) => o.map((x) => x.value));
    t.ok(['cr1130', 'lr1130', 'sr1130', 'sr421'].every((k) => opts.includes(k)), 'batt_new: CR1130, LR1130, SR1130 y SR421SW en Energía ' + opts.join(','));

    // datos de cada pila
    const data = await page.evaluate(() => ['cr1130', 'lr1130', 'sr1130', 'sr421'].map((k) => [k, BATT[k].v, BATT[k].mAh, BATT[k].d]));
    t.eq(data, [['cr1130', 3.0, 48, 11.5], ['lr1130', 1.5, 44, 11.6], ['sr1130', 1.55, 85, 11.6], ['sr421', 1.55, 12, 4.8]], 'batt_data: voltaje, capacidad y diámetro');

    // soportes
    await page.selectOption('#selBatt', 'cr1130');
    const h1 = await page.$$eval('#selHolder option', (o) => o.map((x) => x.textContent));
    t.ok(h1.some((s) => /BK-1120-SM/.test(s) && /HR1130/.test(s) && /SMD/.test(s)), 'holder_1130: portapilas SMD 11,6 mm (BK-1120-SM / HR1130) ' + JSON.stringify(h1));
    await page.selectOption('#selBatt', 'sr421');
    const h4 = await page.$$eval('#selHolder option', (o) => o.map((x) => x.value + ':' + x.textContent));
    t.ok(h4.some((s) => /^k2994:.*SMD/.test(s)) && h4.some((s) => /^k2995:.*THT/.test(s)), 'holder_421: Keystone 2994 (SMD) y 2995 (THT) ' + JSON.stringify(h4));
    await page.selectOption('#selBatt', 'cr1220');
    const h12 = await page.$$eval('#selHolder option', (o) => o.map((x) => x.value));
    t.ok(h12.includes('k3001') && h12.includes('k3000'), 'holder_1220: CR1220 en THT (3001) o SMD (3000)');

    // SR421SW con portapilas THT 2995: pieza, taladros y avisos
    await page.selectOption('#selBatt', 'sr421'); await page.selectOption('#selHolder', 'k2995');
    await page.evaluate(() => { S.boost = 'off'; render(); }); // sin elevador: la pila de 1,55 V sola no alcanza
    const r = await page.evaluate(() => { const bt = D.parts.find((p) => p.kind === 'bat'); const pads = collectPads(D).filter((p) => p.drill && Math.hypot(p.x - bt.x, p.y - bt.y) < 6);
      return { fp: bt.fp, drills: pads.length, crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), info: D.warns.map((w) => w.t).filter((t) => /aproximada/.test(t)), ped: JSON.parse(makePedido()) }; });
    t.ok(/2995/.test(r.fp), 'batt_fp: la pieza usa el portapilas elegido (' + r.fp + ')');
    t.ok(r.drills >= 2, 'batt_tht: el portapilas THT lleva taladros');
    t.ok(r.crit.some((s) => /1,55 V/.test(s) && /serie/.test(s)), 'batt_low_v: avisa que 1,55 V no enciende LEDs ni el microcontrolador');
    t.eq(r.info.length, 1, 'batt_fp_aprox: avisa que la huella del portapilas es aproximada');
    t.eq([r.ped.energia.tipo, r.ped.energia.soporte && r.ped.energia.soporte.mpn, r.ped.energia.soporte && r.ped.energia.soporte.montaje], ['sr421', '2995', 'THT'], 'batt_pedido: tipo y soporte en el pedido');
    t.ok(validate(r.ped), 'batt_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));

    // CR1130 alimenta bien un LED 0603 rojo a 2 mA
    const ok = await page.evaluate(() => { S.boost = 'auto'; S.battery = 'cr1130'; S.comps = S.comps.filter((c) => c.kind === 'led'); S.comps.forEach((c) => { c.pkg = 's0603'; c.mA = 2; c.color = 'rojo'; }); render(); return { crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), v: D.B.v, holder: D.parts.find((p) => p.kind === 'bat').fp }; });
    t.eq(ok.crit, [], 'batt_cr1130: sin bloqueos con LEDs 0603 rojos a 2 mA');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
