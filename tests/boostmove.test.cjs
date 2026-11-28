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
    await page.evaluate(() => { S.product = 'badge'; S.comps = S.comps.filter((c) => c.kind === 'led'); S.comps.forEach((c) => { c.pkg = 's0603'; c.mA = 1; c.color = 'rojo'; }); S.battery = 'sr421'; S.mcu = 'auto'; S.view = 'back'; render(); });
    const keys = await page.evaluate(() => D.movables.map((m) => m.key));
    const want = ['U3', 'L1', 'C10', 'C11', 'R20', 'R21'];
    t.ok(want.every((k) => keys.includes(k)), 'boostmove_list: las piezas del elevador se pueden mover ' + JSON.stringify(keys));
    t.ok(await page.locator('[data-part="U3"]').count() === 1 && await page.locator('[data-part="L1"]').count() === 1, 'boostmove_handles: cada pieza del elevador tiene manija');

    // mover U3 a mano: la pieza y la pista VBAT lo siguen
    const r = await page.evaluate(() => { const u = D.parts.find((p) => p.ref === 'U3'); const to = { x: u.x - 6, y: u.y - 5 }; setPartPos('U3', to.x, to.y); render();
      const u2 = D.parts.find((p) => p.ref === 'U3'); const v = D.tracksB.find((x) => x.net === 'VBAT'); const end = v.pts[v.pts.length - 1];
      return { to, u: { x: u2.x, y: u2.y, manual: u2.manual }, end, l1: D.parts.find((p) => p.ref === 'L1').manual }; });
    t.ok(Math.abs(r.u.x - r.to.x) < 0.05 && Math.abs(r.u.y - r.to.y) < 0.05 && r.u.manual, 'boostmove_u3: U3 queda donde se puso ' + JSON.stringify(r));
    t.ok(Math.hypot(r.end[0] - r.u.x, r.end[1] - r.u.y) < 0.6, 'boostmove_track: la pista de la batería llega a U3 movido');
    t.ok(!r.l1, 'boostmove_indep: L1 sigue en automático');

    // mover L1 y panel
    await page.evaluate(() => { S.sel = 'p:L1'; render(); });
    t.ok(/L1/.test(await page.textContent('#selPanel h2')), 'boostmove_panel: el panel muestra L1');
    const lx = await page.evaluate(() => Math.round(D.parts.find((p) => p.ref === 'L1').x + 3));
    await page.fill('#selPanel [data-pk="x"]', String(lx)); await page.dispatchEvent('#selPanel [data-pk="x"]', 'change');
    t.ok(Math.abs(await page.evaluate(() => D.parts.find((p) => p.ref === 'L1').x) - lx) < 0.05, 'boostmove_panel: escribir X mueve L1');

    // pedido
    const ped = JSON.parse(await page.evaluate(() => makePedido()));
    const pz = (ref) => ped.piezas_libres.find((p) => p.ref_provisional === ref);
    t.ok(pz('U3').posicion_mm && pz('L1').posicion_mm && !pz('C10').posicion_mm, 'boostmove_pedido: U3 y L1 con posición fija, C10 libre');
    t.ok(validate(ped), 'boostmove_pedido: cumple el esquema');

    // fuera → crit con el nombre de la pieza
    const w = await page.evaluate(() => { setPartPos('C11', -10, -10); render(); return D.warns.filter((x) => x.lv === 'crit').map((x) => x.t).join(' | '); });
    t.ok(/C11/.test(w) && /fuera/.test(w), 'boostmove_outside: avisa que C11 queda fuera — ' + w);
    await page.evaluate(() => { S.sel = 'p:C11'; render(); });
    await page.click('#partAuto');
    t.ok(await page.evaluate(() => !D.parts.find((p) => p.ref === 'C11').manual), 'boostmove_reset: «Posición automática» devuelve C11');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
