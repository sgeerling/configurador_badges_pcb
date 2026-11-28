const { openPage, loadOwl } = require('./harness.cjs');

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    const at = (m, outline) => page.evaluate(([m, o]) => { S.outline = o; S.margin = m; S.size = 60; render(); return { W: GEO.W, H: GEO.H, s: GEO.s, artW: ART.vb.w * GEO.s, artH: ART.vb.h * GEO.s }; }, [m, outline]);
    for (const o of ['silueta', 'rect', 'circulo']) {
      const a = await at(1, o), b = await at(4, o);
      t.ok(Math.abs(a.s - b.s) < 1e-9, `margin_art_${o}: el dibujo mantiene su tamaño al cambiar el margen`);
      t.ok(b.W > a.W + 5.9 && b.H > a.H + 5.9, `margin_grows_${o}: con 3 mm más de margen la placa crece ~6 mm por lado ` + JSON.stringify([a, b]));
    }
    const r = await at(2, 'silueta');
    t.ok(Math.abs(Math.max(r.artW, r.artH) - 60) < 0.01, 'size_is_art: «Medida mayor» es la del dibujo (60 mm)');
    t.ok(/dibujo/i.test(await page.textContent('label[for="inSize"] span')), 'size_label: la etiqueta dice que es la medida del dibujo');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
