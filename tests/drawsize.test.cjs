const { openPage, loadOwl } = require('./harness.cjs');

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    const r = await page.evaluate(() => { S.outline = 'silueta'; S.size = 80; S.margin = 2.5; render(); const dw = ART.vb.w * GEO.s, dh = ART.vb.h * GEO.s;
      return { label: document.querySelector('label[for="inSize"] span').textContent, out: $('#outSize').textContent, dims: [...document.querySelectorAll('#dimLayer text')].map((x) => x.textContent), dw, dh }; });
    t.ok(/^Medida del dibujo/.test(r.label) && !/mayor/.test(r.label), 'drawsize_label: dice «Medida del dibujo» — ' + r.label);
    const f = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
    t.ok(r.out.includes(f(r.dw)) && r.out.includes(f(r.dh)) && /×/.test(r.out) && /ancho/.test(r.out) && /alto/.test(r.out), 'drawsize_out: muestra ancho × alto del dibujo — ' + r.out + ' ' + f(r.dw) + ' ' + f(r.dh));
    t.ok(r.dims.some((s) => /dibujo/i.test(s) && s.includes(f(r.dw))) && r.dims.some((s) => /dibujo/i.test(s) && s.includes(f(r.dh))), 'drawsize_dims: la vista acota el ancho y el alto del dibujo ' + JSON.stringify(r.dims));
    t.ok(r.dims.some((s) => /placa/i.test(s)), 'drawsize_board: la cota de la placa dice «placa» ' + JSON.stringify(r.dims));
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
