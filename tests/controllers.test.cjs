const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

/* Controladores nuevos: ESP32-C3 SuperMini y temporizadores 555/556 */
module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  const setup = (o) => page.evaluate((o) => { S.product = 'badge'; S.size = 60; S.comps = S.comps.filter((c) => c.kind === 'led'); S.comps.forEach((c) => { c.pkg = 's1206'; c.mA = 2; c.color = 'rojo'; c.beh = 'parpadeo'; });
    S.boost = 'off'; S.input = 'auto'; S.timerMode = 'juntos'; S.timerHz = '1'; Object.assign(S, o); render(); }, o);
  const crit = () => page.evaluate(() => D.warns.filter((w) => w.lv === 'crit').map((w) => w.t));
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    const opts = await page.$$eval('#selMcu option', (o) => o.map((x) => x.value));
    t.ok(['c3supermini', 'tlc555', 'ne555', 'tlc556'].every((k) => opts.includes(k)), 'ctl_list: ESP32-C3 SuperMini, TLC555, NE555 y TLC556 en Control ' + opts.join(','));

    // ESP32-C3 SuperMini
    await setup({ battery: 'cr2032', mcu: 'c3supermini' });
    t.ok((await crit()).some((s) => /SuperMini/.test(s)), 'c3_coin: con CR2032 avisa que la SuperMini no funciona');
    await setup({ battery: 'lipo110', input: 'usbc', mcu: 'c3supermini' });
    let r = await page.evaluate(() => ({ crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), u1: D.parts.find((p) => p.ref === 'U1'), d: D.parts.find((p) => p.ref === 'D20'), ped: JSON.parse(makePedido()) }));
    t.ok(!r.crit.some((s) => /SuperMini|microcontrolador/.test(s)), 'c3_lipo: con LiPo funciona — ' + JSON.stringify(r.crit));
    t.ok(r.u1 && /SuperMini/.test(r.u1.fp) && r.u1.w >= 17, 'c3_part: la placa SuperMini ocupa ~18×22,5 mm');
    t.ok(r.d && /B5819W/.test(r.d.val), 'c3_diode: diodo Schottky entre la LiPo y el pin 5V de la SuperMini');
    t.eq([r.ped.control.mcu, r.ped.control.huella_aproximada], ['c3supermini', true], 'c3_pedido: control y huella aproximada');
    t.ok(validate(r.ped), 'c3_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 3)));
    await setup({ battery: 'externa', input: 'placa', mcu: 'c3supermini' });
    r = await page.evaluate(() => ({ crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), j1: D.parts.filter((p) => p.ref === 'J1').length, v: D.B.v }));
    t.ok(r.crit.length === 0 && r.j1 === 0 && r.v === 5, 'c3_own_usb: alimentada por el USB-C de la propia SuperMini, sin conector extra ' + JSON.stringify(r));
    t.ok(await page.evaluate(() => !$$('#selInput option').some((o) => o.value === 'placa') || S.mcu === 'c3supermini'), 'c3_own_usb_only: la opción «USB-C de la SuperMini» solo aparece con ella');

    // TLC555 con CR2032, parpadeo a 1 Hz
    await setup({ battery: 'cr2032', mcu: 'tlc555', timerHz: '1', timerMode: 'juntos' });
    r = await page.evaluate(() => ({ crit: D.warns.filter((w) => w.lv === 'crit').map((w) => w.t), tm: D.timer, refs: D.parts.map((p) => p.ref), u1: D.parts.find((p) => p.ref === 'U1'), ped: JSON.parse(makePedido()) }));
    t.eq(r.crit, [], 'tlc555_ok: el TLC555 funciona con CR2032');
    t.ok(r.tm && Math.abs(r.tm.f - 1) < 0.12 && r.tm.R1 >= 1000 && r.tm.R2 >= 1000, 'tlc555_rc: R1, R2 y C dan ~1 Hz ' + JSON.stringify(r.tm));
    t.ok(['R30', 'R31', 'C30'].every((k) => r.refs.includes(k)) && /TLC555/.test(r.u1.val), 'tlc555_parts: temporizador con R30, R31 y C30');
    const pt = r.ped.control.temporizador || {};
    t.ok(r.ped.control.mcu === 'tlc555' && Math.abs(pt.frecuencia_hz - 1) < 0.12 && pt.r1_ohm && pt.r2_ohm && pt.c_uf, 'tlc555_pedido: frecuencia y valores RC en el pedido ' + JSON.stringify(pt));
    t.ok(validate(r.ped), 'tlc555_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 3)));

    // NE555 necesita 4,5 V
    await setup({ battery: 'cr2032', mcu: 'ne555' });
    t.ok((await crit()).some((s) => /NE555/.test(s) && /4,5 V/.test(s)), 'ne555_coin: avisa que el NE555 necesita 4,5 V');
    await setup({ battery: 'externa', input: 'usbc', mcu: 'ne555' });
    t.eq(await crit(), [], 'ne555_usb: funciona con 5 V por USB');

    // temporizador + toque: imposible
    await page.evaluate(() => { addComp('touch', { x: GEO.W * 0.5, y: GEO.H * 0.6 }, null); render(); });
    t.ok((await crit()).some((s) => /temporizador/.test(s) && /toque/.test(s)), 'timer_touch: el temporizador no lee sensores de toque');

    // alterno: dos grupos de LEDs en contrafase
    await setup({ battery: 'cr2032', mcu: 'tlc555', timerMode: 'alterno' });
    r = await page.evaluate(() => { const g = D.comps.filter((c) => c.kind === 'led').map((c) => c.grp); const ped = JSON.parse(makePedido()); return { g, sal: ped.piezas_fijas.filter((p) => p.rol === 'led').map((p) => p.funcion.salida) }; });
    t.ok(r.g.includes('A') && r.g.includes('B'), 'timer_alt: los LEDs se reparten en dos grupos A y B ' + JSON.stringify(r.g));
    t.ok(r.sal.includes('A') && r.sal.includes('B'), 'timer_alt_pedido: el pedido indica la salida de cada LED');

    // TLC556: dos ritmos
    await setup({ battery: 'cr2032', mcu: 'tlc556', timerHz: '1', timerHz2: '3' });
    r = await page.evaluate(() => [D.timer && D.timer.f, D.timer2 && D.timer2.f]);
    t.ok(Math.abs(r[0] - 1) < 0.12 && Math.abs(r[1] - 3) < 0.35, 'tlc556: dos osciladores a 1 y 3 Hz ' + JSON.stringify(r));

    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
