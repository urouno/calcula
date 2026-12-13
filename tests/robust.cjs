// Arranque con datos guardados dañados: la app debe abrir siempre. Uso: node tests/robust.cjs [URL]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const cases = {
    badEntry: { 'calc.state': '{"m":{"basic":{"e":{"t":"bad"}}}}' },
    nullEntry: { 'calc.state': '{"mode":"sci","m":{"sci":{"e":null}}}' },
    badJSON: { 'calc.state': '{oops' },
    badHist: { 'calc.hist': '[{"m":"basic"},null,5,{"id":"a","x":"1+1","r":"2","ts":"x"}]' },
    badDate: { 'calc.state': '{"mode":"date","m":{"date":{"a":"hola","b":null,"hol":"x"}}}' },
    badTok: { 'calc.state': '{"m":{"basic":{"e":{"t":[null,{"k":"num"}]}}}}' },
    badUnits: { 'calc.state': '{"mode":"units","m":{"units":{"cat":"nada","pick":null}}}' },
    badCur: { 'calc.state': '{"mode":"cur","m":{"cur":{"from":"XXX","manual":null}}}', 'calc.rates': '{"rates":null}' },
    badIva: { 'calc.state': '{"mode":"iva","m":{"iva":{"rate":"abc","op":"zz"}}}' },
    badPct: { 'calc.state': '{"mode":"pct","m":{"pct":{"op":"zz","a":5}}}' },
    badTime: { 'calc.state': '{"mode":"time","m":{"time":{"fmt":"zz","e":{"t":[{"k":"num","s":"2h"},{"k":"op","s":"%"}]}}}}' },
    badFav: { 'calc.state': '{"fav":["zz",null],"theme":5}' },
  };
  for (const [name, ls] of Object.entries(cases)) {
    const ctx = await b.newContext({ locale: 'es-MX', viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(ls => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.clear(); for (const k in ls) localStorage.setItem(k, ls[k]); } }, ls);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto((process.argv[2] || 'http://localhost:8765/'));
    await p.waitForTimeout(150);
    const ok = await p.evaluate(() => typeof window.__calc === 'object');
    if (ok) {
      try {
        await p.click('#hist-btn', { timeout: 1000 }); await p.waitForTimeout(350); await p.keyboard.press('Escape'); await p.waitForTimeout(350);
        await p.click('#mode-btn', { timeout: 1000 }); await p.waitForTimeout(350); await p.keyboard.press('Escape'); await p.waitForTimeout(350);
        for (const k of ['1', '2', '+', '3', 'Enter', 'Tab', '4', 'Enter']) await p.keyboard.press(k);
      } catch (e) { errs.push('interacción: ' + e.message.split('\n')[0]); }
    }
    const txt = ok ? await p.evaluate(() => document.querySelector('#display').textContent.replace(/\s+/g, ' ').slice(0, 60)) : '';
    console.log(name.padEnd(10), ok ? 'arranca' : 'NO ARRANCA', '|', txt, errs.length ? errs : '');
    if (!ok || errs.length) process.exitCode = 1;
    await ctx.close();
  }
  await b.close();
})();
