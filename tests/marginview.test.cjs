const { openPage, loadOwl } = require('./harness.cjs');

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    for (const o of ['silueta', 'rect', 'circulo']) {
      const r = await page.evaluate((o) => { const out = []; for (const m of [1, 6]) { S.outline = o; S.margin = m; render(); out.push({ k: world.getScreenCTM().a, W: GEO.W }); } return out; }, o);
      t.ok(Math.abs(r[1].k - r[0].k) / r[0].k < 0.01, `marginview_${o}: la escala en pantalla no cambia con el margen ` + JSON.stringify(r));
      t.ok(r[1].W * r[1].k > r[0].W * r[0].k + 5, `marginview_${o}: la placa se ve más grande con más margen`);
    }
    // al cambiar la medida del dibujo sí se reencuadra
    const z = await page.evaluate(() => { S.outline = 'silueta'; S.margin = 2.5; S.size = 30; render(); const a = world.getScreenCTM().a; S.size = 80; render(); return [a, world.getScreenCTM().a]; });
    t.ok(z[0] > z[1] * 1.5, 'marginview_size: una pieza más chica se acerca ' + JSON.stringify(z));
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
