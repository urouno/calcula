// Flujos completos (historial, recarga, pegar, IVA, porcentajes, fechas, monedas). Uso: node tests/flows.cjs [URL]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: 'es-MX', viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto((process.argv[2] || 'http://localhost:8765/'));
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(200);
  const kd = (k, o = {}) => p.evaluate(([k, o]) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })), [k, o]);
  const type = async s => { for (const c of s) await kd(c === '=' ? 'Enter' : c); };
  const mode = i => kd(String(i), { altKey: true, code: 'Digit' + i });
  const txt = () => p.$eval('#display', e => e.innerText.replace(/\s+/g, ' ').trim());
  const main = () => p.$eval('#display .main', e => e.textContent);
  const paste = t => p.evaluate(t => { const dt = new DataTransfer(); dt.setData('text', t); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, t);
  const out = [];
  const ck = (n, g, e) => out.push(`${g === e ? '✓' : '✗'} ${n}: ${JSON.stringify(g)}${g === e ? '' : ' (esperado ' + JSON.stringify(e) + ')'}`);

  // Persistencia
  await mode(1); await type('12+3');
  await p.reload(); await p.waitForTimeout(200);
  ck('expresión pendiente sobrevive a recarga', await main(), '3');
  await type('='); ck('y se puede terminar', await main(), '15');

  // Historial: recuperar
  await kd('Escape'); await type('7*6=');
  await p.click('#hist-btn'); await p.waitForTimeout(350);
  const items = await p.$$eval('.hlist .hr', x => x.map(e => e.textContent));
  ck('historial guarda resultados', items.join('|'), '42|15');
  await p.click('.hlist li:nth-child(2) .hmain'); await p.waitForTimeout(350);
  ck('recuperar del historial', await main(), '15');
  // borrar todo con confirmación
  await p.click('#hist-btn'); await p.waitForTimeout(350);
  await p.click('[data-s="clear"]'); await p.click('[data-s="clear"]'); await p.waitForTimeout(100);
  ck('borrar historial', await p.$eval('.sh-body', e => e.textContent.trim()), 'Sin operaciones');
  await kd('Escape'); await p.waitForTimeout(350);

  // Pegar
  const P = [['1,234.56', '1,234.56'], ['$ 2,500', '2,500'], ['−7.5', '−7.5'], ['1.5e3', '1,500'], ['abc', null], ['12 345,67', '12,345.67'], ['0,5', '0.5']];
  for (const [t, e] of P) { await kd('Escape'); await kd('Escape'); await paste(t); ck('pegar ' + t, e === null ? (await main()) === '0' ? null : await main() : await main(), e); }
  await mode(2); await kd('Escape'); await kd('Escape'); await paste('1:30'); await type('=');
  ck('pegar 1:30 en tiempo', await main(), '1 h 30 min');

  // IVA: cambiar tasa a 8 %
  await mode(4); await kd('Escape'); await type('500'); await kd('Tab'); await kd('Escape'); await type('8'); await kd('Enter');
  ck('IVA 500 al 8 %', await main(), '$540.00');
  await p.click('[data-act="op"][data-v="rev"]');
  ck('IVA desglosar 500 al 8 %', await main(), '$462.96');
  await kd('Tab'); await kd('Escape'); await type('150'); await kd('Enter');
  ck('tasa 150 % rechazada', await p.$eval('#toast', e => e.textContent), 'La tasa debe estar entre 0 y 100 %');
  ck('se conserva la tasa anterior', (await txt()).includes('IVA (8 %)'), true);

  // Porcentajes
  await mode(5); await p.evaluate(() => { const m = __calc.S().m.pct; m.op = 'dis'; m.act = 0; }); await kd('Escape');
  await type('1299'); await kd('Enter'); await kd('Escape'); await type('15'); await kd('Enter');
  ck('descuento 15 % de 1299', await main(), '1,104.15');

  // Fechas: sumar 10 días hábiles con festivo
  await mode(6);
  await p.evaluate(() => { const m = __calc.S().m.date; m.sub = 'add'; m.base = '2026-12-18'; m.unit = 'wd'; m.sign = 1; m.hol = ['2026-12-25', '2027-01-01']; });
  await kd('Escape'); await type('10');
  ck('18 dic 2026 + 10 días hábiles (con 25 dic y 1 ene)', await main(), 'Martes, 5 de enero de 2027');
  await kd('-'); ck('restar', await main(), 'Viernes, 4 de diciembre de 2026');
  await p.evaluate(() => { const m = __calc.S().m.date; m.unit = 'm'; m.base = '2024-01-31'; m.sign = 1; }); await kd('Escape'); await type('1');
  ck('31 ene 2024 + 1 mes', await main(), 'Jueves, 29 de febrero de 2024');

  // Monedas: tipo manual sin conexión
  await mode(7); await p.waitForTimeout(500);
  await p.click('[data-act="rate"]'); await p.waitForTimeout(350);
  await p.fill('#mr', '18.5'); await p.click('[data-s="set"]'); await p.waitForTimeout(350);
  await kd('Escape'); await type('100');
  ck('100 USD a 18.5', (await txt()).includes('1,850.00'), true);
  await p.click('[data-act="swap"]');
  ck('intercambio usa el inverso', (await txt()).includes('5.41'), true);

  ck('errores JS', JSON.stringify(errs), '[]');
  console.log(out.join('\n'));
  process.exitCode = out.some(l => l[0] === '✗') ? 1 : 0;
  await b.close();
})();
