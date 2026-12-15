const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

/* Fuentes de energía: entradas USB / JST, LiPo pequeñas, alimentación externa y disponibilidad en Chile */
module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  const setup = (o) => page.evaluate((o) => { S.product = 'badge'; S.size = 60; S.comps = S.comps.filter((c) => c.kind === 'led'); S.comps.forEach((c) => { c.pkg = 's1206'; c.mA = 2; c.color = 'rojo'; c.beh = 'parpadeo'; });
    S.mcu = 'auto'; S.boost = 'off'; Object.assign(S, o); render(); }, o);
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });

    const bopts = await page.$$eval('#selBatt option', (o) => o.map((x) => x.value + '|' + x.textContent));
    t.ok(['lipo20', 'lipo40', 'lipo110', 'externa'].every((k) => bopts.some((s) => s.startsWith(k + '|'))), 'pwr_batts: LiPo 20, 40 y 110 mAh y «sin batería» en Energía');
    t.ok(bopts.filter((s) => /^lipo/.test(s)).every((s) => /Chile|importada/i.test(s)), 'pwr_chile_tag: cada LiPo dice si se consigue en Chile o es importada ' + JSON.stringify(bopts.filter((s) => /^lipo/.test(s))));
    const caps = await page.evaluate(() => ['lipo20', 'lipo40', 'lipo110'].map((k) => [BATT[k].mAh, BATT[k].v]));
    t.eq(caps, [[20, 3.7], [40, 3.7], [110, 3.7]], 'pwr_lipo_data: capacidad y voltaje');

    // entradas
    await setup({ battery: 'lipo40', input: 'auto' });
    const iopts = await page.$$eval('#selInput option', (o) => o.map((x) => x.value));
    t.ok(['usbc', 'usbc6', 'microusb', 'usbcm', 'usbam', 'jstph', 'jstxh'].every((k) => iopts.includes(k)), 'pwr_inputs: USB-C (16P y 6P), micro-USB, USB-C macho, USB-A macho, JST-PH y JST-XH ' + iopts.join(','));
    t.ok(await page.isVisible('#inputRow'), 'pwr_input_row: la entrada se muestra con LiPo');

    // LiPo 40 mAh + micro-USB: conector, cargador y corriente de carga
    await setup({ battery: 'lipo40', input: 'microusb' });
    let r = await page.evaluate(() => ({ j1: D.parts.find((p) => p.ref === 'J1'), u2: D.parts.find((p) => p.ref === 'U2'), chg: D.chg, crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), ped: JSON.parse(makePedido()) }));
    t.ok(r.j1 && /Micro-B/.test(r.j1.fp), 'pwr_micro: J1 es un micro-USB (' + (r.j1 && r.j1.fp) + ')');
    t.ok(r.chg && Math.abs(r.chg.mA - 20) <= 1.5 && r.chg.R >= 47000 && r.chg.R <= 56000, 'pwr_charge: LiPo 40 mAh se carga a ~20 mA (PROG ' + JSON.stringify(r.chg) + ')');
    t.ok(r.u2 && /TP4054/.test(r.u2.val) && /mA/.test(r.u2.val), 'pwr_charger_val: el cargador muestra la corriente de carga');
    t.eq([r.ped.energia.tipo, r.ped.energia.entrada && r.ped.energia.entrada.tipo, r.ped.energia.cargador && r.ped.energia.cargador.chip], ['lipo40', 'microusb', 'TP4054'], 'pwr_pedido: tipo, entrada y cargador en el pedido');
    t.ok(validate(r.ped), 'pwr_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 3)));

    // LiPo con entrada JST: no hay como cargarla
    await setup({ battery: 'lipo110', input: 'jstph' });
    r = await page.evaluate(() => D.warns.filter((w) => w.lv === 'crit').map((w) => w.t));
    t.ok(r.some((s) => /cargar/.test(s) && /USB/.test(s)), 'pwr_lipo_jst: avisa que la LiPo necesita una entrada USB para cargarse ' + JSON.stringify(r));

    // conector de la batería LiPo
    await setup({ battery: 'lipo110', input: 'usbc', batConn: 'ph' });
    t.ok(await page.evaluate(() => /JST_PH/.test(D.parts.find((p) => p.ref === 'BT1').fp)), 'pwr_batconn_ph: LiPo con conector JST-PH 2,0');
    await setup({ battery: 'lipo110', input: 'usbc', batConn: 'pads' });
    t.ok(await page.evaluate(() => !/JST/.test(D.parts.find((p) => p.ref === 'BT1').fp)), 'pwr_batconn_pads: LiPo soldada a pads');

    // sin batería: portapilas externo por JST-XH a 3 V
    await setup({ battery: 'externa', input: 'jstxh', extV: '3.0' });
    r = await page.evaluate(() => ({ v: D.B.v, hours: D.hours, bt: D.parts.filter((p) => p.ref === 'BT1').length, j1: D.parts.find((p) => p.ref === 'J1'), crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), ped: JSON.parse(makePedido()) }));
    t.eq([r.v, r.bt, !!r.j1 && /JST_XH/.test(r.j1.fp)], [3, 0, true], 'pwr_ext_xh: 3 V por JST-XH, sin pila en la placa');
    t.ok(!isFinite(r.hours), 'pwr_ext_hours: autonomía sin límite');
    t.eq(r.crit, [], 'pwr_ext_ok: sin errores');
    t.eq([r.ped.energia.tipo, r.ped.energia.entrada.tipo, r.ped.energia.entrada.voltaje_v], ['externa', 'jstxh', 3], 'pwr_ext_pedido: tipo, entrada y voltaje');
    t.ok(validate(r.ped), 'pwr_ext_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 3)));

    // sin batería por USB-A macho: 5 V y resistencias recalculadas
    await setup({ battery: 'externa', input: 'usbam' });
    r = await page.evaluate(() => ({ v: D.B.v, R: D.comps.find((c) => c.kind === 'led').R, j1: D.parts.find((p) => p.ref === 'J1') }));
    t.ok(r.v === 5 && r.R >= 1300 && r.j1 && /USB_A/.test(r.j1.fp), 'pwr_ext_usba: 5 V por USB-A macho y resistencias para 5 V ' + JSON.stringify(r));

    // pila de botón: sin fila de entrada
    await setup({ battery: 'cr2032', input: 'auto' });
    t.ok(!(await page.isVisible('#inputRow')), 'pwr_coin_noinput: con pila de botón no se ofrece entrada');

    // voltaje y corriente visibles en cada batería
    const vi = await page.$$eval('#selBatt option', (o) => o.filter((x) => !['auto', 'externa'].includes(x.value)).map((x) => x.textContent));
    t.ok(vi.every((s) => /\d V/.test(s) && /máx\. [\d.,]+ mA/.test(s)), 'pwr_vi: cada batería muestra voltaje y corriente máxima ' + JSON.stringify(vi.filter((s) => !(/\d V/.test(s) && /máx\. [\d.,]+ mA/.test(s)))));
    t.ok(vi.some((s) => /LIR2450/.test(s) && /3,6 V/.test(s) && /120 mAh/.test(s) && /240 mA/.test(s)), 'lir_option: LIR2450 3,6 V, 120 mAh, máx. 240 mA');
    const facts = await page.textContent('#facts');
    t.ok(/máx\./.test(facts), 'pwr_vi_facts: la ficha técnica muestra la corriente máxima de la batería');

    // LIR2450: pila de botón recargable con cargador
    await setup({ battery: 'lir2450', input: 'auto' });
    r = await page.evaluate(() => ({ crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), chg: D.chg, bt: D.parts.find((p) => p.ref === 'BT1'), u2: D.parts.find((p) => p.ref === 'U2'), ped: JSON.parse(makePedido()) }));
    t.eq(r.crit, [], 'lir_ok: sin errores con LIR2450');
    t.ok(r.chg && r.chg.mA >= 50 && r.chg.mA <= 60 && r.u2 && /TP4054/.test(r.u2.val), 'lir_charge: se carga con TP4054 a 0,5 C como máximo (50–60 mA) ' + JSON.stringify(r.chg));
    t.ok(r.bt && /2450/.test(r.bt.fp) && r.bt.r >= 12, 'lir_holder: portapilas de 24,5 mm');
    t.ok(await page.isVisible('#inputRow'), 'lir_input: con LIR2450 se elige la entrada de carga');
    t.ok(r.ped.energia.tipo === 'lir2450' && r.ped.energia.cargador && validate(r.ped), 'lir_pedido: tipo y cargador en el pedido, válido — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));

    // LIR2032, LIR2025 y LIR1632: recargables de botón, con portapilas y cargador
    const lirs = await page.evaluate(() => ['lir2032', 'lir2025', 'lir1632'].map((k) => BATT[k] && [BATT[k].v, BATT[k].mAh, BATT[k].maxmA, BATT[k].d, !!BATT[k].rech]));
    t.eq(lirs, [[3.6, 40, 40, 20, true], [3.6, 25, 25, 20, true], [3.6, 30, 30, 16, true]], 'lir_small_data: LIR2032 40 mAh, LIR2025 25 mAh, LIR1632 30 mAh, 3,6 V');
    for (const k of ['lir2032', 'lir2025', 'lir1632']) {
      await setup({ battery: k, input: 'auto' });
      r = await page.evaluate(() => ({ chg: D.chg, crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), bt: D.parts.find((p) => p.ref === 'BT1'), ped: JSON.parse(makePedido()) }));
      const cap = { lir2032: 40, lir2025: 25, lir1632: 30 }[k], mm = k === 'lir1632' ? '16mm' : '20mm';
      t.ok(r.chg && r.chg.mA <= cap * 0.5 + 0.1 && r.chg.mA >= 10, k + ': carga a 0,5 C como máximo ' + JSON.stringify(r.chg));
      t.ok(r.bt && r.bt.fp.includes(mm), k + ': portapilas de ' + mm + ' (' + (r.bt && r.bt.fp) + ')');
      t.eq(r.crit, [], k + ': sin errores');
      t.ok(r.ped.energia.tipo === k && validate(r.ped), k + ': pedido válido — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));
    }

    // dónde comprar en Chile
    await setup({ battery: 'lipo110', input: 'usbc' });
    const buy = await page.textContent('#buyNote');
    t.ok(/Chile/.test(buy) && /110 mAh/.test(buy), 'pwr_buy: nota de compra en Chile para la pieza elegida — ' + buy);

    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
