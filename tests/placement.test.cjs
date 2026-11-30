const { openPage, loadOwl } = require('./harness.cjs');

module.exports = async function (t) {
  const { page, browser, errors } = await openPage();
  try {
    await loadOwl(page);
    await page.evaluate(() => { S.view = 'back'; S.tool = 'select'; S.sel = null; render(); });
    let r = await page.evaluate(() => ({
      parts: D.parts.length,
      allFree: D.parts.every((p) => p.free === true),
      groups: document.querySelectorAll('#backLayer .free').length,
      tag: /provisionales/.test($('#hint').textContent) && /KiCad/.test($('#hint').textContent) && !document.querySelector('#backLayer [data-free-label]'),
    }));
    t.ok(r.parts > 0, 'el búho tiene piezas técnicas');
    t.ok(r.allFree, 'free_flag: todas las piezas de derive() llevan free:true');
    t.eq(r.groups, r.parts, 'free_class: un grupo .free por pieza libre');
    t.ok(r.tag, 'free_label: la ayuda del reverso dice que las piezas grises son provisionales (sin texto espejado en la placa)');

    // part_selectable: en el reverso, clic sobre el MCU lo selecciona para moverlo a mano (manija de pieza)
    const mcu = page.locator('#backLayer .free[data-free="U1"]');
    const box = await mcu.boundingBox();
    t.ok(!!box, 'el MCU provisional se dibuja');
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      r = await page.evaluate(() => S.sel);
      t.eq(r, 'p:mcu', 'part_selectable: el MCU se selecciona en el reverso para moverlo a mano');
      r = await page.evaluate(() => getComputedStyle(document.querySelector('#backLayer .free')).pointerEvents);
      t.eq(r, 'none', 'free_drawing_passive: el dibujo de la pieza no captura clics (lo hace su manija)');
    }

    // fixed_still_drag: un LED se sigue arrastrando en el frente
    await page.evaluate(() => { S.view = 'front'; render(); });
    const led = page.locator('#compLayer [data-comp]').first();
    const lb = await led.boundingBox();
    const before = await page.evaluate(() => S.comps[0].u);
    await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2); await page.mouse.down();
    await page.mouse.move(lb.x + lb.width / 2 + 30, lb.y + lb.height / 2, { steps: 4 }); await page.mouse.up();
    const after = await page.evaluate(() => S.comps.map((c) => c.u));
    t.ok(after.some((u, i) => i === 0 ? u !== before : false) || after[0] !== before, 'fixed_still_drag: el LED se movió');
    t.eq(errors.length, 0, 'sin errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
};
