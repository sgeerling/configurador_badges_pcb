const { openPage, loadOwl } = require('./harness.cjs');

const BOOST = ['U3', 'L1', 'C10', 'C11', 'R20', 'R21'];

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.waitForFunction(() => GEO.poly && GEO.poly.length > 20, null, { timeout: 10000 });
    for (const [pr, sz, bt, o] of [['aro', 24, 'sr421', 'silueta'], ['aro', 20, 'sr421', 'silueta'], ['aro', 16, 'sr421', 'rect'], ['aro', 28, 'lr1130', 'silueta'], ['pin', 30, 'sr421', 'silueta'], ['badge', 50, 'sr421', 'circulo']]) {
      const r = await page.evaluate(([pr, sz, bt, o, BOOST]) => {
        S.product = pr; S.size = sz; S.partPos = {}; S.comps = S.comps.filter((c) => c.kind === 'led'); S.comps.forEach((c) => { c.pkg = 's0603'; c.mA = 1; c.color = 'rojo'; }); S.battery = bt; S.outline = o; S.boost = 'on'; S.mcu = 'auto'; render();
        const box = (p) => p.r ? { x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r } : { x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2 };
        const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
        const bp = D.parts.filter((p) => BOOST.includes(p.ref)), others = D.parts.filter((p) => ['BT1', 'U1'].includes(p.ref));
        const out = bp.filter((p) => { const b = box(p); return ![[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].every(([x, y]) => insideBoard(x, y)); }).map((p) => p.ref);
        const touch = (p, o) => o.r ? Math.hypot(Math.max(Math.abs(p.x - o.x) - p.w / 2, 0), Math.max(Math.abs(p.y - o.y) - p.h / 2, 0)) < o.r : hit(box(p), box(o));
        const ov = bp.flatMap((p) => others.filter((o) => touch(p, o)).map((o) => p.ref + '/' + o.ref));
        return { out, ov };
      }, [pr, sz, bt, o, BOOST]);
      t.eq(r.out, [], `boostfit_${pr}${sz}_${bt}_${o}: las piezas del elevador quedan dentro de la placa`);
      t.eq(r.ov, [], `boostfit_${pr}${sz}_${bt}_${o}: no pisan la batería ni el chip`);
    }
    // mover U3 arrastra las piezas automáticas del bloque
    const g = await page.evaluate(() => { const g0 = Object.fromEntries(D.parts.map((p) => [p.ref, [p.x, p.y]])); setPartPos('U3', g0.U3[0] - 2, g0.U3[1] + 1); render();
      const g1 = Object.fromEntries(D.parts.map((p) => [p.ref, [p.x, p.y]])); return ['L1', 'C10', 'C11', 'R20', 'R21'].map((k) => [k, +(g1[k][0] - g0[k][0]).toFixed(3), +(g1[k][1] - g0[k][1]).toFixed(3)]); });
    t.ok(g.every((x) => Math.abs(x[1] + 2) < 0.01 && Math.abs(x[2] - 1) < 0.01), 'boostfit_group: al mover U3 el resto del bloque lo acompaña ' + JSON.stringify(g));
    // una pieza del elevador fuera de la placa avisa aunque esté en automático
    const w = await page.evaluate(() => { setPartPos('U3', 1, 1); render(); return D.warns.filter((x) => /elevador/.test(x.t) && /fuera/.test(x.t)).map((x) => x.lv + ':' + x.t).join(' | '); });
    t.ok(/L1|C10|C11|R2/.test(w), 'boostfit_warn: avisa qué piezas automáticas del elevador quedan fuera — ' + w);
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
