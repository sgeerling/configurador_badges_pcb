const { openPage, loadOwl } = require('./harness.cjs');

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20 && ART.regions, null, { timeout: 10000 });
    const r = await page.evaluate(() => { const a = elMM(ART.els[6]), b = elMM(ART.els[5]); addComp('win', { x: a.cx, y: a.cy }, null); addComp('win', { x: b.cx, y: b.cy }, null); const n = S.comps.length; const dup = addComp('win', { x: a.cx, y: a.cy }, null);
      const out = []; for (const [o, m, sz] of [['silueta', 2.5, 80], ['silueta', 6, 80], ['silueta', 2.5, 30], ['rect', 1, 120], ['circulo', 4, 50]]) { S.outline = o; S.margin = m; S.size = sz; render();
        out.push({ cfg: [o, m, sz], wins: D.comps.filter((c) => c.kind === 'win').map((w) => { const mm = winMM(w); return { ref: w.ref, x: w.x, y: w.y, inReg: pointInPoly(w.x, w.y, mm.outer) || Math.hypot(w.x - polyCentroid(mm.outer).x, w.y - polyCentroid(mm.outer).y) < 0.05 }; }), out: D.warns.filter((x) => /W\d quedó fuera/.test(x.t)).length }); }
      return { dup: dup == null && S.comps.length === n, out }; });
    t.ok(r.dup, 'winpos_dup: no se puede elegir dos veces la misma superficie');
    r.out.forEach((c) => {
      t.ok(c.wins.length === 2 && c.wins.every((w) => Number.isFinite(w.x) && Number.isFinite(w.y) && w.inReg), 'winpos_ctr ' + c.cfg + ': la ventana está en su superficie ' + JSON.stringify(c.wins));
      t.eq(c.out, 0, 'winpos_inside ' + c.cfg + ': sin aviso «W quedó fuera de la placa»');
    });
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
