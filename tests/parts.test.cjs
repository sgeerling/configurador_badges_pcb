const path = require('path');
const Ajv = require('ajv');
const { openPage, loadOwl, ROOT } = require('./harness.cjs');

async function drag(page, sel, toMM) {
  const from = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  const to = await page.evaluate((p) => { const pt = stage.createSVGPoint(); pt.x = p.x; pt.y = p.y; const q = pt.matrixTransform(world.getScreenCTM()); return { x: q.x, y: q.y }; }, toMM);
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2); await page.mouse.move(to.x, to.y); await page.mouse.up();
}

module.exports = async function (t) {
  const schema = require(path.join(ROOT, 'docs/pedido_badge.schema.json'));
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    await page.evaluate(() => { S.product = 'badge'; S.battery = 'cr2032'; S.view = 'back'; render(); });
    const m0 = await page.evaluate(() => D.movables.map((m) => ({ key: m.key, ref: m.ref, x: m.x, y: m.y, manual: m.manual })));
    t.eq(m0.map((m) => m.key), ['bat', 'mcu'], 'part_movables: batería y chip de control se pueden mover ' + JSON.stringify(m0));
    t.ok(m0.every((m) => !m.manual), 'part_auto: al inicio en posición automática');
    t.eq(await page.locator('[data-part]').count(), 2, 'part_handles: cada pieza tiene su manija');

    // arrastrar el chip
    const to = { x: m0[1].x + 8, y: m0[1].y + 6 };
    await drag(page, '[data-part="mcu"]', to);
    const a = await page.evaluate(() => { const u = D.parts.find((p) => p.kind === 'mcu'); const v = D.tracksB.find((t) => t.net === 'VBAT'); const last = v.pts[v.pts.length - 1]; return { x: u.x, y: u.y, manual: u.manual, sel: S.sel, trackEnd: last }; });
    t.ok(Math.abs(a.x - to.x) < 0.6 && Math.abs(a.y - to.y) < 0.6 && a.manual, 'part_drag: el chip sigue al arrastre ' + JSON.stringify([a, to]));
    t.ok(Math.hypot(a.trackEnd[0] - a.x, a.trackEnd[1] - a.y) < 0.6, 'part_tracks: la pista de la batería llega al chip movido');
    t.eq(a.sel, 'p:mcu', 'part_sel: queda seleccionado');

    // panel X/Y de la batería
    await page.evaluate(() => { S.sel = 'p:bat'; render(); });
    t.ok(await page.isVisible('#selPanel [data-pk="x"]'), 'part_panel: el panel muestra X/Y');
    const bx = await page.evaluate(() => Math.round(D.movables[0].x - 5));
    await page.fill('#selPanel [data-pk="x"]', String(bx)); await page.dispatchEvent('#selPanel [data-pk="x"]', 'change');
    t.ok(Math.abs(await page.evaluate(() => D.parts.find((p) => p.kind === 'bat').x) - bx) < 0.05, 'part_panel: escribir X mueve la batería');

    // por pieza: el aro no hereda la posición del badge
    await page.evaluate(() => { S.product = 'pin'; render(); });
    t.ok(await page.evaluate(() => D.movables.every((m) => !m.manual)), 'part_per_product: el pin tiene su propia posición');
    await page.evaluate(() => { S.product = 'badge'; render(); });
    t.ok(await page.evaluate(() => D.movables.every((m) => m.manual)), 'part_per_product: el badge conserva las suyas');

    // pedido: posiciones fijas
    const ped = JSON.parse(await page.evaluate(() => makePedido()));
    const rol = (r) => ped.piezas_libres.find((p) => p.rol === r);
    t.ok(rol('bateria') && rol('bateria').posicion_mm && rol('mcu') && rol('mcu').posicion_mm, 'part_pedido: batería y chip van con posición fija ' + JSON.stringify(ped.piezas_libres.map((p) => [p.rol, p.posicion_mm])));
    t.ok(validate(ped), 'part_pedido: cumple el esquema — ' + JSON.stringify(validate.errors && validate.errors.slice(0, 2)));

    // fuera de la placa → bloqueo; automática lo devuelve
    const w = await page.evaluate(() => { setPartPos('bat', -10, -10); render(); return D.warns.filter((x) => x.lv === 'crit').map((x) => x.t).join(' | '); });
    t.ok(/batería/i.test(w) && /fuera/.test(w), 'part_outside: avisa que la batería queda fuera — ' + w);
    await page.evaluate(() => { S.sel = 'p:bat'; render(); });
    await page.click('#partAuto');
    t.ok(await page.evaluate(() => !D.movables[0].manual), 'part_reset: «Posición automática» la devuelve');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
