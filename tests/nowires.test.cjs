const { openPage, loadOwl } = require('./harness.cjs');

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    for (const v of ['front', 'back', 'capas']) {
      const n = await page.evaluate((v) => { S.view = v; S.traces = true; render(); return document.querySelectorAll('#tracesF *, #tracesB *').length; }, v);
      t.eq(n, 0, `nowires_${v}: no se dibujan pistas en la vista ${v}`);
    }
    t.eq(await page.locator('#chkTraces').count(), 0, 'nowires_toggle: ya no hay casilla «Pistas»');
    const g = await page.evaluate(() => ({ tracks: D.tracksF.length + D.tracksB.length, cu: generateGerbers().files.find((f) => /B_Cu/.test(f.filename)).gerber.split('\n').filter((l) => /D01\*$/.test(l)).length }));
    t.ok(g.tracks > 0 && g.cu > 0, 'nowires_export: los archivos exportados siguen llevando las pistas ' + JSON.stringify(g));
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
