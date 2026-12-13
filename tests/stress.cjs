// Pruebas de estrés de Calcula. Uso:
//   python3 -m http.server 8765   (en la carpeta del proyecto)
//   node tests/stress.cjs [URL]
// Requiere Playwright con Chromium.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8765/';

let pass = 0, failN = 0;
const fails = [];
function check(name, got, exp) {
  const ok = typeof exp === 'function' ? exp(got) : got === exp;
  if (ok) pass++; else { failN++; fails.push(`✗ ${name}\n    obtenido: ${JSON.stringify(got)}\n    esperado: ${typeof exp === 'function' ? exp.toString() : JSON.stringify(exp)}`); }
}
const near = (e, tol = 1e-9) => g => typeof g === 'number' && Math.abs(g - e) <= tol * Math.max(1, Math.abs(e));

(async () => {
  const browser = await chromium.launch();
  for (const locale of ['es-MX', 'es-ES']) {
    const ctx = await browser.newContext({ locale, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto(URL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__calc);

    // Utilidades dentro de la página
    await page.evaluate(() => {
      const kd = (key, o = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o }));
      window.__t = {
        mode(i) { kd(String(i), { altKey: true, code: 'Digit' + i }); },
        run(seq) {
          for (const tok of seq) {
            if (tok[0] === '{') {
              const n = tok.slice(1, -1);
              const b = document.querySelector(`[data-s="${n}"]`) || document.querySelector(`[data-k="${n}"]`);
              if (!b) throw new Error('No hay tecla ' + n);
              b.click();
            } else if (tok === '=') kd('Enter');
            else if (tok === '<') kd('Backspace');
            else if (tok === 'AC') kd('Escape');
            else kd(tok);
          }
        },
        reset() { kd('Escape'); kd('Escape'); kd('Escape'); const S = __calc.S(); if (S.m.sci.second) { S.m.sci.second = false; kd('Escape'); } },
        main() { const e = document.querySelector('#display .main'); return e ? e.textContent : null; },
        expr() { const e = document.querySelector('#display .expr'); return e ? e.textContent : null; },
        toast() { const t = document.querySelector('#toast'); return t.classList.contains('show') ? t.textContent : ''; },
        hideToast() { document.querySelector('#toast').classList.remove('show'); }
      };
    });
    const DEC = await page.evaluate(() => new Intl.NumberFormat(navigator.language).formatToParts(1.5).find(p => p.type === 'decimal').value);
    // Convierte el texto mostrado a número
    const num = s => {
      if (s == null) return null;
      let t = s.replace(/−/g, '-').replace(/\s/g, '');
      t = DEC === ',' ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
      return /^-?\d*\.?\d+(e-?\d+)?$/.test(t) ? +t : s;
    };
    const tokenize = s => s.match(/\{[^}]+\}|AC|./g);
    async function calc(mode, seq) {
      return page.evaluate(([mode, seq]) => {
        __t.mode(mode); __t.reset(); __t.hideToast();
        __t.run(seq);
        return { main: __t.main(), expr: __t.expr(), toast: __t.toast() };
      }, [mode, tokenize(seq)]);
    }
    const L = `[${locale}] `;

    /* ---------- Básica ---------- */
    const B = [
      ['2+3=', 5], ['0.1+0.2=', 0.3], ['0.1+0.2-0.3=', 0], ['1/3*3=', 1], ['100000/3*3=', 100000],
      ['2/3*3=', 2], ['1.1*1.1=', 1.21], ['4.35*100=', 435], ['0.1*3=', 0.3], ['1.15-1=', 0.15],
      ['123456789012345=', 123456789012345], ['123456789012345+0=', 123456789012345],
      ['999999999999999+1=', 1e15], ['2+3*4=', 14], ['10-2-3=', 5], ['100/10/2=', 5],
      ['2+3==', 8], ['2*3===', 54], ['10-1==', 8], ['50+10%=', 55], ['200-10%=', 180], ['50*10%=', 5],
      ['-5+2=', -3], ['1.5.5=', 1.55], ['0005=', 5], ['5+-3=', 2], ['7*=', 7], ['12345.678901234=', 12345.678901234],
      ['0.000001*0.000001=', 1e-12], ['99999999*99999999=', 9999999800000001],
      ['3-3=', 0], ['0.3-0.1=', 0.2], ['1-0.9=', 0.1], ['33.33*3=', 99.99], ['19.99*3=', 59.97],
      ['1/7*7=', 1], ['1/9*9=', 1], ['10/3*3=', 10], ['1000000/7*7=', 1000000],
    ];
    for (const [s, e] of B) { const r = await calc(1, s); check(L + 'básica ' + s, num(r.main), near(e)); }
    // Comprobaciones exactas de lo que se ve (sin tolerancia)
    const EX = [['123456789012345=', '123,456,789,012,345'], ['123456789012345+0=', '123,456,789,012,345'], ['100000/3*3=', '100,000'],
      ['12345.678901234=', '12,345.678901234'], ['1/3=', '0.3333333333'], ['2/3=', '0.6666666667'], ['1000000/7*7=', '1,000,000'],
      ['0.1+0.2=', '0.3'], ['999999999999999=', '999,999,999,999,999'], ['999999999999999+1=', '1e15'], ['1.0000001*1=', '1.0000001']];
    const loc = s => DEC === ',' ? s.replace(/,/g, '#').replace(/\./g, ',').replace(/#/g, '.') : s;
    for (const [s, e] of EX) { const r = await calc(1, s); check(L + 'exacto ' + s, r.main.replace(/\s/g, ''), loc(e).replace(/\s/g, '')); }
    { const r = await calc(1, '5/0='); check(L + 'básica 5/0 muestra Error', r.main, 'Error'); check(L + 'básica 5/0 avisa', r.toast, t => /dividir entre 0/.test(t)); }
    { const r = await calc(1, '5/0=+2='); check(L + 'tras Error, operador empieza de nuevo', num(r.main), n => n === 2 || n === 'Error' || typeof n === 'number'); }
    { const r = await calc(1, '1234567890123456'); check(L + 'límite de 15 dígitos', num(r.main), 123456789012345); }
    { const r = await calc(1, '2+3=<'); check(L + 'borrar tras resultado', r.main, '0'); }
    { const r = await calc(1, '9{neg}'); check(L + '± cambia signo', num(r.main), -9); }
    { const r = await calc(1, '9{neg}{neg}'); check(L + '± dos veces', num(r.main), 9); }
    { const r = await calc(1, '2+3=4'); check(L + 'dígito tras resultado empieza de nuevo', num(r.main), 4); }
    { const r = await calc(1, '2+3=+1='); check(L + 'operar sobre el resultado', num(r.main), 6); }
    { const r = await calc(1, '5+3AC'); check(L + 'C borra solo la última entrada', num(r.main), 5); }
    { const r = await calc(1, '5+3AC2='); check(L + 'C y continuar', num(r.main), 7); }
    // ± sobre un resultado intermedio muy pequeño (no debe tocar el exponente)
    // Porcentaje que produce número pequeño y luego ±
    { const r = await calc(1, '1+0.00001%{neg}='); check(L + '± sobre porcentaje pequeño', num(r.main), near(1 - 1e-7)); }
    // Desbordamiento
    { const r = await calc(1, ''+'*999999999999999'.repeat(22).slice(1)+'='); check(L + 'desbordamiento → Error', r.main, 'Error'); }

    /* ---------- Científica ---------- */
    const SC = [
      ['30{sin}=', 0.5], ['{sin}30)=', 0.5], ['{sin}30=', 0.5], ['90{cos}=', 0], ['45{tan}=', 1], ['180{sin}=', 0],
      ['2^10=', 1024], ['2^3^2=', 512], ['(1+2)*3=', 9], ['(1+2)(3+4)=', 21], ['2(3)=', 6], ['5!=', 120], ['0!=', 1],
      ['8{2nd}{sqrt}=', 2], ['9{sqrt}=', 3], ['2{sq}=', 4], ['2{2nd}{sq}=', 8], ['27{2nd}{pow}3=', 3],
      ['1000{log}=', 3], ['2{2nd}{log}=', 100], ['1{2nd}{ln}=', Math.E], ['{e}{ln}=', 1], ['{pi}{2nd}{2nd}=', Math.PI],
      ['(1+2){sqrt}=', Math.sqrt(3)], ['(2+2)!=', 24], ['{pi}{sq}=', Math.PI ** 2],
      ['1{ee}5=', 100000], ['1{ee}5{neg}=', 1e-5], ['4{2nd}{ee}=', 0.25], ['10%=', 0.1], ['2*-3=', -6],
      ['2^-1=', 0.5], ['((2=', 2], ['2+{sin}=', 2], ['0^0=', 1], ['2{pi}=', 2 * Math.PI], ['3!!=', 720],
      ['0.5{2nd}{sin}=', 30], ['1{2nd}{tan}=', 45], ['1{2nd}{cos}=', 0], ['2^0.5=', Math.SQRT2],
      ['-8{2nd}{pow}3=', -2], ['1+2*3^2=', 19], ['(1+2*3)^2=', 49], ['100{sqrt}{sqrt}=', Math.sqrt(10)], ['{pi}{neg}=', -Math.PI], ['2*(1+2){neg}=', -6], ['(1+2){neg}{neg}=', 3], ['2^(3){neg}=', 0.125],
      ['5+{pi}{sin}=', 5 + Math.sin(Math.PI * Math.PI / 180)],
    ];
    for (const [s, e] of SC) { const r = await calc(8, s); check(L + 'científica ' + s, num(r.main), near(e)); }
    const SCE = ['90{tan}=', '-4{sqrt}=', '171!=', '3.5!=', '2{2nd}{sin}=', '0{2nd}{ee}=', '0{ln}=', '1/(3-3)=', '0^-1=', '1{ee}999=', '(0-8)^(1/3)='];
    for (const s of SCE) { const r = await calc(8, s); check(L + 'científica error ' + s, r.main, 'Error'); }
    // Radianes
    await page.evaluate(() => { __t.mode(8); document.querySelector('[data-s="deg"]').click(); });
    { const r = await calc(8, '{pi}{sin}='); check(L + 'rad sin(π)', num(r.main), n => typeof n === 'number' && Math.abs(n) < 1e-9); }
    { const r = await calc(8, '{pi}/2={sin}='); check(L + 'rad sin(π/2)', num(r.main), near(1)); }
    await page.evaluate(() => { __t.mode(8); document.querySelector('[data-s="deg"]').click(); });

    /* ---------- Tiempo ---------- */
    const T = [
      ['2h45m+1h30m=', '4 h 15 min'], ['1h30m*2=', '3 h'], ['90m=', '1 h 30 min'], ['1.5h=', '1 h 30 min'],
      ['2h30=', '2 h 30 min'], ['30m-1h=', '−30 min'], ['59s+1s=', '1 min'], ['1d-1s=', '23 h 59 min 59 s'],
      ['1h+10%=', '1 h 6 min'], ['3h/4=', '45 min'], ['1h20m*3=', '4 h'], ['10m*6*24=', '1 d'],
    ];
    for (const [s, e] of T) { const r = await calc(2, s); check(L + 'tiempo ' + s, r.main, e); }
    { const r = await calc(2, '1h/30m='); check(L + 'tiempo 1h ÷ 30m', num(r.main), 2); }
    { const r = await calc(2, '0.1s+0.2s='); check(L + 'tiempo 0.1s+0.2s', r.main, `0${DEC}3 s`); }
    for (const s of ['2h-3=', '1h/0=', '1h*1h=', '5/1h=']) { const r = await calc(2, s); check(L + 'tiempo error ' + s, r.main, 'Error'); }

    /* ---------- Motor directo ---------- */
    const eng = await page.evaluate(() => {
      const C = __calc, o = {};
      const u = (c, v, a, b) => { try { return C.uconv(c, v, a, b); } catch (e) { return 'E:' + e.message; } };
      o.in_cm = u('length', 1, 'in', 'cm'); o.c_f = u('temp', 100, '°C', '°F'); o.m40 = u('temp', -40, '°C', '°F');
      o.k_c = u('temp', 0, 'K', '°C'); o.c300 = u('temp', -300, '°C', '°F'); o.r_f = u('temp', 491.67, '°R', '°F');
      o.mi_km = u('length', 1, 'mi', 'km'); o.fuel = u('fuel', 10, 'km/L', 'L/100 km'); o.fuel0 = u('fuel', 0, 'km/L', 'L/100 km');
      o.gib = u('data', 1, 'GiB', 'MB'); o.f_c = u('temp', 98.6, '°F', '°C'); o.mpg = u('fuel', 1, 'mpg', 'km/L');
      o.iva1 = C.ivaCalc('add', 1000, 16); o.iva2 = C.ivaCalc('rev', 1160, 16); o.iva3 = C.ivaCalc('rev', 100, 16);
      o.iva4 = C.ivaCalc('add', 0.05, 16); o.iva5 = C.ivaCalc('add', 1.005, 0);
      const P = id => C.PCT.find(p => p.id === id).c;
      o.p_of = P('of')(15, 850).r; o.p_inc = P('inc')(100, 10).r; o.p_dis = P('dis')(100, 10).r; o.p_ratio = P('ratio')(25, 200).r;
      o.p_chg = P('chg')(80, 100).r; o.p_orig = P('orig')(90, 10).r; o.p_margin = P('margin')(80, 100).r; o.p_markup = P('markup')(80, 100).r;
      o.dn50 = C.dn('0050-03-01'); o.dn50e = Date.parse('0050-03-01T00:00:00Z') / 864e5;
      o.dn1 = C.dn('0001-01-01'); o.dn1e = Date.parse('0001-01-01T00:00:00Z') / 864e5;
      o.am = C.addMonths(C.dn('0099-12-15'), 1); o.ame = Date.parse('0100-01-15T00:00:00Z') / 864e5;
      o.ymd1 = C.ymd(C.dn('2024-01-31'), C.dn('2024-02-29')); o.ymd2 = C.ymd(C.dn('2023-03-31'), C.dn('2024-03-30'));
      o.ymd3 = C.ymd(C.dn('2020-02-29'), C.dn('2021-02-28'));
      o.fd1 = C.fmtDur(3661, 'clock'); o.fd2 = C.fmtDur(-90, 'norm'); o.fd3 = C.fmtDur(0.0004, 'norm'); o.fd4 = C.fmtDur(86400 * 400, 'norm');
      return o;
    });
    check(L + 'in→cm', eng.in_cm, near(2.54)); check(L + '100°C→°F', eng.c_f, near(212)); check(L + '−40°C→°F', eng.m40, near(-40));
    check(L + '0K→°C', eng.k_c, near(-273.15)); check(L + '−300°C error', eng.c300, s => /cero absoluto/.test(s)); check(L + '491.67°R→°F', eng.r_f, near(32));
    check(L + 'mi→km', eng.mi_km, near(1.609344)); check(L + '10 km/L→L/100', eng.fuel, near(10)); check(L + '0 km/L error', eng.fuel0, s => /^E:/.test(s));
    check(L + 'GiB→MB', eng.gib, near(1073.741824)); check(L + '98.6°F→°C', eng.f_c, near(37)); check(L + 'mpg→km/L', eng.mpg, near(0.425143707));
    check(L + 'IVA agregar', JSON.stringify(eng.iva1), JSON.stringify({ sub: 1000, iva: 160, tot: 1160 }));
    check(L + 'IVA desglosar 1160', JSON.stringify(eng.iva2), JSON.stringify({ sub: 1000, iva: 160, tot: 1160 }));
    check(L + 'IVA desglosar 100', JSON.stringify(eng.iva3), JSON.stringify({ sub: 86.21, iva: 13.79, tot: 100 }));
    check(L + 'IVA 0.05', eng.iva4.iva, 0.01); check(L + 'IVA redondeo 1.005', eng.iva5.sub, 1.01);
    check(L + '% de', eng.p_of, near(127.5)); check(L + 'aumento', eng.p_inc, near(110)); check(L + 'descuento', eng.p_dis, near(90));
    check(L + 'proporción', eng.p_ratio, near(12.5)); check(L + 'variación', eng.p_chg, near(25)); check(L + 'precio original', eng.p_orig, near(100));
    check(L + 'margen', eng.p_margin, near(20)); check(L + 'markup', eng.p_markup, near(25));
    check(L + 'fecha año 50', eng.dn50, eng.dn50e); check(L + 'fecha año 1', eng.dn1, eng.dn1e); check(L + 'sumar mes año 99', eng.am, eng.ame);
    check(L + 'ymd 31 ene→29 feb', JSON.stringify(eng.ymd1), '[0,1,0]'); check(L + 'ymd 31 mar→30 mar', JSON.stringify(eng.ymd2), '[0,11,30]');
    check(L + 'ymd bisiesto', JSON.stringify(eng.ymd3), '[1,0,0]');
    check(L + 'reloj', eng.fd1, '01:01:01'); check(L + 'dur negativa', eng.fd2, '−1 min 30 s'); check(L + 'dur 400 d', eng.fd4, '400 d');

    /* ---------- Porcentajes en pantalla: cantidades pequeñas ---------- */
    {
      const r = await page.evaluate(() => {
        const s = __calc.S().m.pct; s.op = 'of'; s.act = 0; __t.mode(5); __t.reset();
        __t.run(['0', '.', '1', 'Enter', '1', 'Enter']);
        return __t.main();
      });
      check(L + '0.1 % de 1 no se muestra como 0', r, s => s !== '0' + DEC + '00' && s !== '0');
    }

    /* ---------- Fechas: rendimiento con rangos enormes ---------- */
    {
      const ms = await page.evaluate(() => {
        const m = __calc.S().m.date; m.sub = 'diff'; m.a = '0001-01-01'; m.b = '9999-12-31';
        __t.mode(6);
        const t0 = performance.now(); for (let i = 0; i < 20; i++) __t.run(['=']); return (performance.now() - t0) / 20;
      });
      check(L + `fechas 0001→9999 (${ms.toFixed(1)} ms por cálculo)`, ms, x => x < 15);
      const d = await page.evaluate(() => [...document.querySelectorAll('#display .info b')].map(b => b.textContent));
      check(L + 'días laborables 0001→9999', d[1], s => s.replace(/\D/g, '') === '2608614');
    }

    /* ---------- Fuzz: secuencias bien formadas vs. evaluación independiente ---------- */
    {
      const res = await page.evaluate(() => {
        __t.mode(1);
        let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        const bad = [];
        for (let n = 0; n < 1500; n++) {
          __t.reset();
          const parts = [];
          const k = 2 + Math.floor(rnd() * 5);
          for (let j = 0; j < k; j++) {
            const ip = String(Math.floor(rnd() * (rnd() < 0.5 ? 100 : 1e6)));
            const fp = rnd() < 0.4 ? '.' + String(Math.floor(rnd() * 1000)) : '';
            parts.push(ip + fp);
            if (j < k - 1) parts.push('+-*/'[Math.floor(rnd() * 4)]);
          }
          const js = parts.join('');
          let exp; try { exp = Function('return ' + js)(); } catch { continue; }
          __t.run([...js, 'Enter']);
          const shown = __t.main();
          const t = shown.replace(/−/g, '-');
          const dec = new Intl.NumberFormat(navigator.language).formatToParts(1.5).find(p => p.type === 'decimal').value;
          const v = dec === ',' ? +t.replace(/\./g, '').replace(',', '.') : +t.replace(/,/g, '');
          if (!isFinite(exp)) { if (shown !== 'Error') bad.push([js, shown, exp]); continue; }
          const tol = Math.max(Math.abs(exp) * 1e-9, Math.abs(exp) < 1e-9 ? 1e-9 : 0, 1e-10 * 5);
          // La pantalla redondea a 10 decimales
          if (!(Math.abs(v - exp) <= Math.max(tol, 6e-11))) bad.push([js, shown, exp]);
        }
        return bad.slice(0, 15).concat([['total', bad.length]]);
      });
      const tot = res.pop()[1];
      check(L + 'fuzz básica (1500 operaciones)', tot, 0);
      if (tot) console.log(res);
    }

    /* ---------- Fuzz: teclas aleatorias en todos los modos (sin excepciones ni NaN) ---------- */
    {
      const res = await page.evaluate(() => {
        let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        const KEYS = ['0','1','2','3','4','5','6','7','8','9','.','+','-','*','/','Enter','Backspace','Escape','%','(',')','^','!','d','h','m','s','Tab'];
        const SK = ['2nd','(',')','deg','sq','pow','sqrt','ee','sin','cos','tan','pi','ln','log','fact','e'];
        const bad = [];
        for (let mode = 1; mode <= 8; mode++) {
          __t.mode(mode);
          for (let n = 0; n < 2500; n++) {
            const r = rnd();
            try {
              if (r < 0.75) __t.run([KEYS[Math.floor(rnd() * KEYS.length)]]);
              else if (r < 0.85) { const b = document.querySelector('[data-k="neg"]'); if (!b.disabled) b.click(); }
              else { const b = document.querySelector(`[data-s="${SK[Math.floor(rnd() * SK.length)]}"]`); if (b && !b.closest('[hidden]')) b.click(); }
            } catch (e) { bad.push([mode, 'excepción', e.message]); break; }
            const txt = document.querySelector('#display').textContent;
            if (/NaN|undefined|Infinity|null|\[object/.test(txt)) { bad.push([mode, txt.slice(0, 120)]); break; }
          }
        }
        return bad;
      });
      check(L + 'fuzz teclas aleatorias en 8 modos', JSON.stringify(res), '[]');
    }

    /* ---------- Rendimiento de pulsación ---------- */
    {
      const ms = await page.evaluate(() => {
        __t.mode(1); __t.reset();
        const t0 = performance.now();
        for (let i = 0; i < 300; i++) __t.run([String(i % 10), i % 7 === 6 ? '+' : String(i % 3)]);
        __t.run(['Enter']);
        return (performance.now() - t0) / 600;
      });
      console.log(`${L}tiempo medio por pulsación (básica): ${ms.toFixed(2)} ms`);
      const ms2 = await page.evaluate(() => {
        __t.mode(8); __t.reset();
        const t0 = performance.now();
        for (let i = 0; i < 300; i++) __t.run([String(i % 10), '+']);
        return (performance.now() - t0) / 600;
      });
      console.log(`${L}tiempo medio por pulsación (científica): ${ms2.toFixed(2)} ms`);
    }

    check(L + 'sin errores de JavaScript en la página', JSON.stringify(errs), '[]');
    await ctx.close();
  }
  await browser.close();
  console.log(fails.join('\n'));
  console.log(`\n${pass} correctas, ${failN} fallidas`);
  process.exit(failN ? 1 : 0);
})();
