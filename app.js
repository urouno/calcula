'use strict';
(() => {
/* ================= Utilidades ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const mod = (a, b) => ((a % b) + b) % b;
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const LOC = (() => { try { return new Intl.NumberFormat(navigator.language || 'es-MX').resolvedOptions().locale; } catch { return 'es-MX'; } })();
const DEC = (() => { try { return new Intl.NumberFormat(LOC).formatToParts(1.5).find(p => p.type === 'decimal').value; } catch { return '.'; } })();
const nfc = {};
const nf = (min, max) => nfc[min + '_' + max] || (nfc[min + '_' + max] = new Intl.NumberFormat(LOC, { minimumFractionDigits: min, maximumFractionDigits: max }));
// Redondea a 15 cifras y elimina restos de coma flotante (p. ej. 99999,9999999999 → 100000)
function clean(n) {
  n = +n;
  if (!isFinite(n) || n === 0) return n;
  const r = +n.toPrecision(15);
  if (Number.isInteger(r)) return r;
  const s = +r.toPrecision(12);
  return Math.abs(r - s) <= Math.abs(r) * 1e-14 ? s : r;
}

/* Formato de números */
function fmt(x, max = 10, min = 0) {
  if (x == null || !isFinite(x)) return 'Error';
  x = clean(x);
  if (Object.is(x, -0)) x = 0;
  const a = Math.abs(x);
  if (a >= 1e15 || (a > 0 && a < 1e-9)) {
    const [m, e] = x.toExponential(9).split('e');
    return fmt(+m) + 'e' + (+e < 0 ? '−' + (-e) : +e);
  }
  return nf(min, Math.max(min, max)).format(x).replace('-', '−');
}
const fmtInt = n => nf(0, 0).format(n);
const fmt2 = n => (n !== 0 && Math.abs(n) < 0.01) ? fmt(n, 8) : fmt(n, 2, 2);
const money = n => (n < 0 ? '−' : '') + '$' + nf(2, 2).format(Math.abs(n));
const round2 = n => Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-7) / 100;

/* Formato de lo que el usuario escribe (conserva ceros y punto finales) */
function fmtInput(s) {
  let neg = false;
  if (s[0] === '-') { neg = true; s = s.slice(1); }
  let exp = '';
  const ei = s.indexOf('e');
  if (ei >= 0) { exp = 'e' + s.slice(ei + 1).replace('-', '−').replace('+', ''); s = s.slice(0, ei); }
  const [i, f] = s.split('.');
  let out = i === '' ? '0' : fmtInt(+i);
  if (f !== undefined) out += DEC + f;
  return (neg ? '−' : '') + out + exp;
}

/* ================= Duraciones ================= */
const USEC = { d: 86400, h: 3600, m: 60, s: 1 };
const ULOW = { d: 'h', h: 'm', m: 's', s: 's' };
const ULBL = { d: 'd', h: 'h', m: 'min', s: 's' };
const ULONG = { d: 'días', h: 'horas', m: 'minutos', s: 'segundos' };
const hasUnit = s => /[dhms]/.test(s);

class CalcErr extends Error {}
const fail = m => { throw new CalcErr(m); };

function durSec(s) {
  const neg = s[0] === '-';
  if (neg) s = s.slice(1);
  let tot = 0, acc = '', last = null;
  for (const c of s) {
    if (USEC[c]) {
      if (acc === '' || isNaN(parseFloat(acc))) fail('Duración incompleta');
      tot += parseFloat(acc) * USEC[c]; last = c; acc = '';
    } else acc += c;
  }
  if (acc !== '' && !isNaN(parseFloat(acc))) tot += parseFloat(acc) * USEC[ULOW[last]];
  return neg ? -tot : tot;
}
const durTok = n => (n < 0 ? '-' : '') + (+Math.abs(n).toFixed(6)) + 's';

function fmtDur(sec, style = 'norm') {
  const sg = sec < 0 ? '−' : '';
  let a = Math.abs(sec);
  switch (style) {
    case 'clock': { const t = Math.round(a); return sg + pad2(Math.floor(t / 3600)) + ':' + pad2(Math.floor(t % 3600 / 60)) + ':' + pad2(t % 60); }
    case 'min': return sg + fmt(a / 60) + ' min';
    case 'sec': return sg + fmt(a) + ' s';
    case 'hrs': return sg + fmt(a / 3600) + ' h';
    case 'day': return sg + fmt(a / 86400) + ' d';
  }
  a = Math.round(a * 1000) / 1000;
  const d = Math.floor(a / 86400); a -= d * 86400;
  const h = Math.floor(a / 3600); a -= h * 3600;
  const m = Math.floor(a / 60); a -= m * 60;
  const s = Math.round(a * 1000) / 1000;
  const out = [];
  if (d) out.push(fmtInt(d) + ' d');
  if (h) out.push(h + ' h');
  if (m) out.push(m + ' min');
  if (s || !out.length) out.push(fmt(s, 3) + ' s');
  return sg + out.join(' ');
}

function parseNum(s) {
  if (hasUnit(s)) return { n: durSec(s), d: true };
  const n = parseFloat(s);
  if (isNaN(n)) fail('Número incompleto');
  if (!isFinite(n)) fail('Número demasiado grande');
  return { n, d: false };
}
const parseSafe = s => { try { return parseNum(s); } catch { return { n: 0, d: false }; } };
const fmtV = (v, style) => v.d ? fmtDur(v.n, style) : fmt(v.n);
const numStr = v => v.d ? durTok(v.n) : String(clean(v.n));

/* ================= Motor de expresiones ================= */
const D2R = Math.PI / 180;
function chk(n, d = false) {
  if (Number.isNaN(n)) fail('Resultado no definido');
  if (!isFinite(n)) fail('Número demasiado grande');
  if (Math.abs(n) < 1e-300) n = 0;
  return { n: clean(n), d };
}
function arith(o, a, b) {
  switch (o) {
    case '+': case '-':
      if (a.d !== b.d) fail(`No se puede ${o === '+' ? 'sumar' : 'restar'} una duración y un número sin unidad`);
      return chk(o === '+' ? a.n + b.n : a.n - b.n, a.d);
    case '*':
      if (a.d && b.d) fail('No se pueden multiplicar dos duraciones');
      return chk(a.n * b.n, a.d || b.d);
    case '/':
      if (b.n === 0) fail('No se puede dividir entre 0');
      if (!a.d && b.d) fail('No se puede dividir un número entre una duración');
      return chk(a.n / b.n, a.d && !b.d);
    case '^':
      if (a.d || b.d) fail('Operación no válida con duraciones');
      return chk(Math.pow(a.n, b.n));
    case 'yroot': {
      if (a.d || b.d) fail('Operación no válida con duraciones');
      if (b.n === 0) fail('Raíz de índice 0 no definida');
      if (a.n < 0) {
        if (Number.isInteger(b.n) && mod(b.n, 2) === 1) return chk(-Math.pow(-a.n, 1 / b.n));
        fail('Raíz par de número negativo');
      }
      return chk(Math.pow(a.n, 1 / b.n));
    }
  }
  fail('Operación no válida');
}
function fnApply(f, v, deg) {
  if (v.d) fail('Función no válida con duraciones');
  const x = v.n;
  let r;
  const rad = deg ? x * D2R : x;
  switch (f) {
    case 'sin': r = deg && mod(x, 180) === 0 ? 0 : Math.sin(rad); break;
    case 'cos': r = deg && mod(x - 90, 180) === 0 ? 0 : Math.cos(rad); break;
    case 'tan':
      if (deg && mod(x - 90, 180) === 0) fail('Tangente no definida');
      r = deg && mod(x, 180) === 0 ? 0 : Math.tan(rad); break;
    case 'asin': if (x < -1 || x > 1) fail('Fuera del dominio (−1 a 1)'); r = Math.asin(x) / (deg ? D2R : 1); break;
    case 'acos': if (x < -1 || x > 1) fail('Fuera del dominio (−1 a 1)'); r = Math.acos(x) / (deg ? D2R : 1); break;
    case 'atan': r = Math.atan(x) / (deg ? D2R : 1); break;
    case 'ln': if (x <= 0) fail('Logaritmo no definido'); r = Math.log(x); break;
    case 'log': if (x <= 0) fail('Logaritmo no definido'); r = Math.log10(x); break;
    case 'sqrt': if (x < 0) fail('Raíz de número negativo'); r = Math.sqrt(x); break;
    case 'cbrt': r = Math.cbrt(x); break;
    case 'exp': r = Math.exp(x); break;
    case 'p10': r = Math.pow(10, x); break;
    default: fail('Función desconocida');
  }
  return chk(r);
}
function postApply(p, v) {
  if (p === '%') return chk(v.n / 100, v.d);
  if (v.d) fail('Operación no válida con duraciones');
  const x = v.n;
  switch (p) {
    case '!': {
      if (x < 0 || !Number.isInteger(x)) fail('Factorial solo de enteros positivos');
      if (x > 170) fail('Número demasiado grande');
      let r = 1; for (let i = 2; i <= x; i++) r *= i;
      return chk(r);
    }
    case '²': return chk(x * x);
    case '³': return chk(x * x * x);
    case '⁻¹': if (x === 0) fail('No se puede dividir entre 0'); return chk(1 / x);
  }
  fail('Operación no válida');
}
const isOperand = t => !!t && (t.k === 'num' || t.k === 'rp' || t.k === 'const' || t.k === 'post');

function evaluate(tokens, opts = {}) {
  let i = 0;
  const peek = () => tokens[i];
  const isOp = (t, ...s) => t && t.k === 'op' && s.includes(t.s);
  function expr() {
    let a = term();
    while (isOp(peek(), '+', '-')) { const o = tokens[i++].s; a = arith(o, a, term()); }
    return a;
  }
  function term() {
    let a = unary();
    for (;;) {
      const t = peek();
      if (isOp(t, '*', '/')) { i++; a = arith(t.s, a, unary()); }
      else if (t && (t.k === 'num' || t.k === 'const' || t.k === 'lp' || t.k === 'fn')) a = arith('*', a, unary());
      else break;
    }
    return a;
  }
  function unary() {
    const t = peek();
    if (isOp(t, '-')) { i++; const v = unary(); return { n: -v.n, d: v.d }; }
    if (isOp(t, '+')) { i++; return unary(); }
    return power();
  }
  function power() {
    let a = postfix();
    const t = peek();
    if (isOp(t, '^', 'yroot')) { i++; a = arith(t.s, a, unary()); }
    return a;
  }
  function postfix() {
    let a = primary();
    while (peek() && peek().k === 'post') a = postApply(tokens[i++].s, a);
    return a;
  }
  function primary() {
    const t = tokens[i++];
    if (!t) fail('Expresión incompleta');
    switch (t.k) {
      case 'num': return parseNum(t.s);
      case 'const': return { n: t.s === 'π' ? Math.PI : t.s === 'e' ? Math.E : t.v, d: false };
      case 'lp': { const v = expr(); if (peek() && peek().k === 'rp') i++; return v; }
      case 'fn': { const v = peek() && peek().k === 'lp' ? primary() : postfix(); return fnApply(t.s, v, opts.deg); }
    }
    fail('Expresión incompleta');
  }
  const v = expr();
  if (i < tokens.length) fail('Expresión no válida');
  return v;
}
function trim(t) {
  t = t.map(x => ({ ...x }));
  for (;;) {
    const L = t[t.length - 1];
    if (!L) break;
    if (L.k === 'num') {
      L.s = L.s.replace(/e[-+]?$/, '');
      if (L.s === '-' || L.s === '') { t.pop(); continue; }
      break;
    }
    if (L.k === 'op' || L.k === 'lp' || L.k === 'fn') { t.pop(); continue; }
    break;
  }
  return t;
}
function closeP(t) {
  let o = 0;
  for (const x of t) { if (x.k === 'lp') o++; else if (x.k === 'rp') o--; }
  t = t.slice();
  while (o-- > 0) t.push({ k: 'rp' });
  return t;
}
const OPS = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^', yroot: 'ʸ√' };
const FNL = { sin: 'sin', cos: 'cos', tan: 'tan', asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹', ln: 'ln', log: 'log', sqrt: '√', cbrt: '∛', exp: 'e^', p10: '10^' };
function prettyTok(s) {
  if (!hasUnit(s)) return fmtInput(s);
  const neg = s[0] === '-';
  if (neg) s = s.slice(1);
  const out = [];
  let acc = '';
  for (const c of s) {
    if (USEC[c]) { out.push(fmtInput(acc || '0') + ' ' + ULBL[c]); acc = ''; }
    else acc += c;
  }
  if (acc) out.push(fmtInput(acc));
  return (neg ? '−' : '') + out.join(' ');
}
function exprText(t) {
  let s = '';
  t.forEach((x, i) => {
    const P = t[i - 1];
    switch (x.k) {
      case 'num': s += x.r ? fmtV(parseSafe(x.s)) : prettyTok(x.s); break;
      case 'op':
        if (x.s === '-' && (!P || P.k === 'op' || P.k === 'lp')) s += '−';
        else if (x.s === '^') s += '^';
        else s += ' ' + OPS[x.s] + ' ';
        break;
      case 'lp': s += '('; break;
      case 'rp': s += ')'; break;
      case 'fn': s += FNL[x.s]; break;
      case 'post': s += x.s; break;
      case 'const': s += x.s === 'rand' ? fmt(x.v) : x.s; break;
    }
  });
  return s.replace(/\s+/g, ' ').trim();
}

/* ================= Entrada editable ================= */
// Valida una pieza guardada de la expresión (datos de localStorage)
const POSTS = ['%', '!', '²', '³', '⁻¹'], CSTS = ['π', 'e', 'rand'];
function okTok(x) {
  if (!x || typeof x !== 'object') return false;
  switch (x.k) {
    case 'num': return typeof x.s === 'string' && /^-?[\d.]*(e[-+]?\d*)?$|^-?[\d.dhms]+$/.test(x.s);
    case 'op': return !!OPS[x.s];
    case 'fn': return !!FNL[x.s];
    case 'post': return POSTS.includes(x.s);
    case 'const': return CSTS.includes(x.s) && (x.s !== 'rand' || typeof x.v === 'number');
    case 'lp': case 'rp': return true;
  }
  return false;
}
class Entry {
  constructor(o, kind = 'basic', max = 15) {
    if (!o || typeof o !== 'object') o = {};
    this.t = Array.isArray(o.t) ? o.t.filter(okTok).map(x => ({ ...x })) : [];
    const okV = v => v && typeof v === 'object' && typeof v.n === 'number' && isFinite(v.n);
    this.res = okV(o.res) ? o.res : null; this.done = !!o.done && !!this.res;
    this.rep = o.rep && typeof o.rep === 'object' && OPS[o.rep.o] && typeof o.rep.s === 'string' ? o.rep : null;
    this.dx = typeof o.dx === 'string' ? o.dx : ''; this.err = null; this.kind = kind; this.max = max; this.opts = {};
  }
  toJSON() { return { t: this.t, done: this.done, res: this.res, rep: this.rep, dx: this.dx }; }
  get L() { return this.t[this.t.length - 1]; }
  fresh() { this.t = []; this.done = false; this.res = null; this.err = null; this.dx = ''; }
  fromResult() { const r = this.res; this.fresh(); if (r) this.t.push({ k: 'num', s: numStr(r), r: 1 }); }
  seg(s) { const m = s.match(/[^dhmse]*$/); return m ? m[0] : s; }
  clearLabel() { return this.t.length && !this.done && !this.err ? 'C' : 'AC'; }
  // Índice donde empieza el último operando (número, constante o grupo entre paréntesis, con sus sufijos)
  opStart() {
    const t = this.t;
    let i = t.length - 1;
    while (i >= 0 && t[i].k === 'post') i--;
    if (i < 0) return -1;
    const x = t[i];
    if (x.k === 'const' || (x.k === 'num' && x.s !== '-')) return i;
    if (x.k !== 'rp') return -1;
    for (let d = 0; i >= 0; i--) {
      if (t[i].k === 'rp') d++;
      else if (t[i].k === 'lp' && --d === 0) break;
    }
    if (i < 0) return -1;
    return i > 0 && t[i - 1].k === 'fn' ? i - 1 : i;
  }
  digit(d) {
    if (this.done || this.err) this.fresh();
    const L = this.L;
    if (L && L.k === 'num' && L.r) { L.s = d; delete L.r; return; }
    if (L && L.k === 'num') {
      const sg = this.seg(L.s);
      if (sg.replace(/\D/g, '').length >= this.max) { toast(`Máximo ${this.max} dígitos`); return; }
      if (/e-?\d{3}$/.test(L.s) && !hasUnit(L.s)) { toast('Máximo 3 dígitos en el exponente'); return; }
      if (sg === '0' || sg === '-0') L.s = L.s.slice(0, -1) + d;
      else L.s += d;
    } else this.t.push({ k: 'num', s: d });
  }
  dot() {
    if (this.done || this.err) this.fresh();
    const L = this.L;
    if (L && L.k === 'num' && !L.r) {
      const sg = this.seg(L.s);
      if (sg.includes('.') || /e[^dhms]*$/.test(L.s)) return;
      L.s += (sg === '' || sg === '-') ? '0.' : '.';
    } else if (L && L.k === 'num' && L.r) { L.s = '0.'; delete L.r; }
    else this.t.push({ k: 'num', s: '0.' });
  }
  setNum(s) {
    if (this.done || this.err) this.fresh();
    const L = this.L;
    if (L && L.k === 'num') { L.s = s; delete L.r; delete L.x; } else this.t.push({ k: 'num', s });
  }
  op(o) {
    if (this.err) this.fresh();
    if (this.done) this.fromResult();
    const L = this.L;
    if (L && L.k === 'num' && L.s === '-') return;
    if (L && L.k === 'num') L.s = L.s.replace(/e[-+]?$/, '');
    if (!L) {
      if (o === '-') { this.t.push({ k: 'num', s: '-' }); return; }
      this.t.push({ k: 'num', s: '0' }, { k: 'op', s: o });
      return;
    }
    if (L.k === 'op') {
      if (this.kind === 'sci' && o === '-' && L.s !== '+' && L.s !== '-') { this.t.push({ k: 'op', s: '-' }); return; }
      this.t.pop();
      const P = this.L;
      if (P && P.k === 'op') this.t.pop();
      if (!this.t.length) { this.t.push({ k: 'num', s: '0' }); }
      this.t.push({ k: 'op', s: o });
      return;
    }
    if (L.k === 'lp' || L.k === 'fn') { if (o === '-') this.t.push({ k: 'op', s: '-' }); return; }
    this.t.push({ k: 'op', s: o });
  }
  neg() {
    this.err = null;
    if (this.done && this.res) { this.res = { ...this.res, n: -this.res.n }; this.dx = ''; return; }
    const L = this.L;
    if (L && L.k === 'num') {
      // Solo mientras se escribe el exponente (tras EE) el ± cambia su signo
      if (L.x && !L.r && /e-?\d*$/.test(L.s)) { L.s = L.s.replace(/e(-?)/, (m, g) => g ? 'e' : 'e-'); return; }
      L.s = L.s[0] === '-' ? L.s.slice(1) : '-' + L.s;
      if (L.s === '') this.t.pop();
      return;
    }
    if (!L || L.k === 'op' || L.k === 'lp') { this.t.push({ k: 'num', s: '-' }); return; }
    // Constante, paréntesis o sufijo: se antepone (o se quita) un signo menos
    const j = this.opStart();
    if (j < 0) return;
    const t = this.t, P = t[j - 1], Q = t[j - 2];
    if (P && P.k === 'op' && P.s === '-' && (!Q || Q.k === 'op' || Q.k === 'lp')) t.splice(j - 1, 1);
    else if (!P || P.k === 'op' || P.k === 'lp') t.splice(j, 0, { k: 'op', s: '-' });
    else t.splice(j, 0, { k: 'op', s: '*' }, { k: 'op', s: '-' });
  }
  pct() {
    if (this.done && this.res) { this.res = { ...this.res, n: clean(this.res.n / 100) }; this.dx = ''; return; }
    const L = this.L;
    if (!L || L.k !== 'num' || L.s === '-') { if (this.kind === 'sci' && isOperand(L)) this.t.push({ k: 'post', s: '%' }); return; }
    if (this.kind === 'sci') { this.t.push({ k: 'post', s: '%' }); return; }
    let v;
    try { v = parseNum(L.s); } catch { return; }
    const P = this.t[this.t.length - 2];
    let nv = { n: clean(v.n / 100), d: v.d };
    if (P && P.k === 'op' && (P.s === '+' || P.s === '-') && !v.d) {
      try { const base = evaluate(closeP(trim(this.t.slice(0, -2))), this.opts); nv = { n: clean(base.n * v.n / 100), d: base.d }; } catch {}
    }
    this.t[this.t.length - 1] = { k: 'num', s: numStr(nv), r: 1 };
  }
  back() {
    if (this.err) { this.err = null; return; }
    if (this.done) { this.fresh(); return; }
    const L = this.L;
    if (!L) return;
    if (L.k === 'num' && !L.r) {
      L.s = L.s.slice(0, -1);
      if (L.s === '' || L.s === '-') this.t.pop();
      return;
    }
    this.t.pop();
    if (L.k === 'lp' && this.L && this.L.k === 'fn') this.t.pop();
  }
  clear() {
    if (!this.done && !this.err && this.L && this.L.k === 'num' && this.t.length > 1) this.t.pop();
    else this.fresh();
  }
  lp() { if (this.done || this.err) this.fresh(); this.t.push({ k: 'lp' }); }
  rp() {
    if (this.done) return;
    const open = this.t.filter(t => t.k === 'lp').length - this.t.filter(t => t.k === 'rp').length;
    if (open > 0 && isOperand(this.L)) this.t.push({ k: 'rp' });
  }
  fn(f) {
    if (this.err) this.fresh();
    if (this.done && this.res) this.fromResult();
    const j = this.opStart();
    if (j >= 0) {
      const g = this.t.splice(j), L = g[g.length - 1];
      if (L.k === 'num') L.s = L.s.replace(/e[-+]?$/, '');
      this.t.push({ k: 'fn', s: f }, { k: 'lp' }, ...g, { k: 'rp' });
      return;
    }
    this.t.push({ k: 'fn', s: f }, { k: 'lp' });
  }
  post(p) {
    if (this.err) this.fresh();
    if (this.done && this.res) this.fromResult();
    if (isOperand(this.L)) this.t.push({ k: 'post', s: p });
  }
  cst(c) {
    if (this.done || this.err) this.fresh();
    const t = { k: 'const', s: c };
    if (c === 'rand') t.v = clean(Math.random());
    this.t.push(t);
  }
  ee() {
    if (this.done) this.fromResult();
    const L = this.L;
    if (L && L.k === 'num' && !hasUnit(L.s) && !L.s.includes('e') && L.s !== '-') { delete L.r; L.s = L.s.replace(/\.$/, '') + 'e'; L.x = 1; }
  }
  unit(u) {
    this.err = null;
    if (this.done) return;
    const L = this.L;
    if (!L || L.k !== 'num' || L.r) return;
    if (/[dhms]$/.test(L.s)) { L.s = L.s.slice(0, -1) + u; return; }
    const s = L.s.replace(/\.$/, '');
    if (!/\d$/.test(s)) return;
    L.s = s + u;
  }
  equals() {
    if (this.err) return null;
    let toks;
    if (this.done) {
      if (!this.rep || !this.res) return null;
      toks = [{ k: 'num', s: numStr(this.res), r: 1 }, { k: 'op', s: this.rep.o }, { k: 'num', s: this.rep.s, r: this.rep.r }];
    } else {
      toks = closeP(trim(this.t));
      if (!toks.length) return null;
      if (toks.length === 1 && toks[0].k === 'num') {
        try { this.res = parseNum(toks[0].s); this.t = toks; this.done = true; this.dx = ''; return { single: true, v: this.res }; }
        catch (e) { this.err = e.message; return { err: e.message }; }
      }
      const n = toks.length, A = toks[n - 2], B = toks[n - 1], C = toks[n - 3];
      this.rep = (A && A.k === 'op' && B.k === 'num' && ['+', '-', '*', '/'].includes(A.s) && !(C && C.k === 'op')) ? { o: A.s, s: B.s, r: B.r } : null;
    }
    try {
      const v = evaluate(toks, this.opts);
      const dx = exprText(toks);
      this.t = toks; this.res = v; this.done = true; this.dx = dx;
      return { expr: dx, v };
    } catch (e) {
      if (!(e instanceof CalcErr)) throw e;
      this.err = e.message;
      return { err: e.message };
    }
  }
}
function valOf(e) {
  if (!e) return null;
  if (e.err) return null;
  if (e.done && e.res) return e.res.d ? null : e.res.n;
  if (!e.t.length) return 0;
  try { const v = evaluate(closeP(trim(e.t)), e.opts); return v.d ? null : v.n; } catch { return null; }
}
function mainText(e, style) {
  if (e.err) return 'Error';
  if (e.done && e.res) return fmtV(e.res, style);
  const t = e.t, L = t[t.length - 1];
  if (!L) return '0';
  if (L.k === 'num') return L.r ? fmtV(parseSafe(L.s), style) : prettyTok(L.s);
  let toks = trim(t);
  if (L.k === 'op' && L.s !== '+' && L.s !== '-') {
    let depth = 0, i = toks.length - 1;
    for (; i >= 0; i--) {
      const k = toks[i];
      if (k.k === 'rp') depth++;
      else if (k.k === 'lp') depth--;
      else if (depth <= 0 && k.k === 'op' && (k.s === '+' || k.s === '-') && i > 0 && isOperand(toks[i - 1])) break;
    }
    toks = toks.slice(i + 1);
  }
  try { return fmtV(evaluate(closeP(toks), e.opts), style); }
  catch { const n = [...t].reverse().find(x => x.k === 'num'); return n ? prettyTok(n.s) : '0'; }
}
const fieldVal = e => (!e.done && !e.err && e.t.length > 1) ? exprText(e.t) : mainText(e);

/* ================= Iconos ================= */
const svg = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const IC = {
  hist: svg('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5v4h4"/><path d="M12 7.5V12l3 2"/>'),
  chev: svg('<path d="m6 9 6 6 6-6"/>'),
  basic: svg('<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M8.6 12h.01M12 12h.01M15.4 12h.01M8.6 16h.01M12 16h.01M15.4 16h.01"/>'),
  time: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2.5h4M12 2.5V5"/>'),
  units: svg('<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4M13.5 8v3M17 8v4"/>'),
  iva: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  pct: svg('<path d="M18.5 5.5l-13 13"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>'),
  date: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  cur: svg('<circle cx="12" cy="12" r="9"/><path d="M15 9.3c-.6-.9-1.7-1.4-3-1.4-1.7 0-2.9.9-2.9 2.1 0 3 5.9 1.5 5.9 4.3 0 1.3-1.2 2.2-3 2.2-1.4 0-2.6-.6-3.2-1.6M12 6v1.9M12 16.5V18"/>'),
  sci: svg('<path d="M4 20c2 0 2.6-1 3.1-4l1.8-9.5C9.4 4 10.4 3.5 12 3.5"/><path d="M5.5 9.5h6"/><path d="m14 12 6 7.5M20 12l-6 7.5"/>'),
  back: svg('<path d="M9 5.5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9L3.5 12z"/><path d="m12 9.5 5 5M17 9.5l-5 5"/>'),
  swap: svg('<path d="M7.5 4v15m0 0-3-3m3 3 3-3M16.5 20V5m0 0-3 3m3-3 3 3"/>'),
  copy: svg('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>'),
  trash: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>'),
  star: svg('<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>')
};

/* ================= Datos: unidades ================= */
const lin = f => f;
const UNITS = {
  length: { n: 'Longitud', def: ['in', 'cm'], u: [
    ['mm', 'Milímetros', 1e-3], ['cm', 'Centímetros', 1e-2], ['m', 'Metros', 1], ['km', 'Kilómetros', 1e3],
    ['in', 'Pulgadas', 0.0254], ['ft', 'Pies', 0.3048], ['yd', 'Yardas', 0.9144], ['mi', 'Millas', 1609.344],
    ['nmi', 'Millas náuticas', 1852], ['µm', 'Micrómetros', 1e-6]] },
  area: { n: 'Superficie', def: ['m²', 'ft²'], u: [
    ['mm²', 'Milímetros cuadrados', 1e-6], ['cm²', 'Centímetros cuadrados', 1e-4], ['m²', 'Metros cuadrados', 1],
    ['ha', 'Hectáreas', 1e4], ['km²', 'Kilómetros cuadrados', 1e6], ['in²', 'Pulgadas cuadradas', 0.00064516],
    ['ft²', 'Pies cuadrados', 0.09290304], ['yd²', 'Yardas cuadradas', 0.83612736], ['ac', 'Acres', 4046.8564224],
    ['mi²', 'Millas cuadradas', 2589988.110336]] },
  volume: { n: 'Volumen', def: ['L', 'gal'], u: [
    ['mL', 'Mililitros', 1e-3], ['L', 'Litros', 1], ['m³', 'Metros cúbicos', 1000], ['cm³', 'Centímetros cúbicos', 1e-3],
    ['cdta', 'Cucharaditas (EUA)', 0.00492892159375], ['cda', 'Cucharadas (EUA)', 0.01478676478125],
    ['fl oz', 'Onzas líquidas (EUA)', 0.0295735295625], ['taza', 'Tazas (EUA)', 0.2365882365],
    ['pt', 'Pintas (EUA)', 0.473176473], ['qt', 'Cuartos (EUA)', 0.946352946], ['gal', 'Galones (EUA)', 3.785411784],
    ['gal UK', 'Galones imperiales', 4.54609], ['in³', 'Pulgadas cúbicas', 0.016387064], ['ft³', 'Pies cúbicos', 28.316846592]] },
  mass: { n: 'Masa', def: ['kg', 'lb'], u: [
    ['mg', 'Miligramos', 1e-6], ['g', 'Gramos', 1e-3], ['kg', 'Kilogramos', 1], ['t', 'Toneladas', 1000],
    ['oz', 'Onzas', 0.028349523125], ['lb', 'Libras', 0.45359237], ['st', 'Stones', 6.35029318], ['ct', 'Quilates', 0.0002]] },
  temp: { n: 'Temperatura', def: ['°C', '°F'], u: [
    ['°C', 'Celsius', [x => x + 273.15, k => k - 273.15]],
    ['°F', 'Fahrenheit', [x => (x - 32) * 5 / 9 + 273.15, k => (k - 273.15) * 9 / 5 + 32]],
    ['K', 'Kelvin', 1], ['°R', 'Rankine', 5 / 9]] },
  speed: { n: 'Velocidad', def: ['km/h', 'mph'], u: [
    ['m/s', 'Metros por segundo', 1], ['km/h', 'Kilómetros por hora', 1 / 3.6], ['mph', 'Millas por hora', 0.44704],
    ['kn', 'Nudos', 1852 / 3600], ['ft/s', 'Pies por segundo', 0.3048]] },
  time: { n: 'Tiempo', def: ['h', 'min'], u: [
    ['ms', 'Milisegundos', 1e-3], ['s', 'Segundos', 1], ['min', 'Minutos', 60], ['h', 'Horas', 3600], ['d', 'Días', 86400],
    ['sem', 'Semanas', 604800], ['mes', 'Meses (promedio)', 2629746], ['año', 'Años (promedio)', 31556952]] },
  pressure: { n: 'Presión', def: ['bar', 'psi'], u: [
    ['Pa', 'Pascales', 1], ['hPa', 'Hectopascales', 100], ['kPa', 'Kilopascales', 1000], ['MPa', 'Megapascales', 1e6],
    ['bar', 'Bares', 1e5], ['atm', 'Atmósferas', 101325], ['psi', 'Libras por pulgada²', 6894.757293168],
    ['mmHg', 'Milímetros de mercurio', 133.322387415], ['inHg', 'Pulgadas de mercurio', 3386.389]] },
  energy: { n: 'Energía', def: ['kcal', 'kJ'], u: [
    ['J', 'Julios', 1], ['kJ', 'Kilojulios', 1000], ['cal', 'Calorías', 4.184], ['kcal', 'Kilocalorías', 4184],
    ['Wh', 'Vatios hora', 3600], ['kWh', 'Kilovatios hora', 3.6e6], ['BTU', 'BTU', 1055.05585262],
    ['eV', 'Electronvoltios', 1.602176634e-19], ['ft·lbf', 'Pie-libra fuerza', 1.3558179483314004]] },
  data: { n: 'Almacenamiento', def: ['GB', 'MB'], u: [
    ['bit', 'Bits', 0.125], ['B', 'Bytes', 1], ['KB', 'Kilobytes', 1e3], ['MB', 'Megabytes', 1e6], ['GB', 'Gigabytes', 1e9],
    ['TB', 'Terabytes', 1e12], ['PB', 'Petabytes', 1e15], ['KiB', 'Kibibytes', 1024], ['MiB', 'Mebibytes', 1048576],
    ['GiB', 'Gibibytes', 1073741824], ['TiB', 'Tebibytes', 1099511627776]] },
  fuel: { n: 'Combustible', def: ['km/L', 'L/100 km'], u: [
    ['km/L', 'Kilómetros por litro', 1],
    ['L/100 km', 'Litros por 100 km', [x => 100 / x, k => 100 / k]],
    ['mpg', 'Millas por galón (EUA)', 0.425143707],
    ['mpg UK', 'Millas por galón (RU)', 0.354006189]] }
};
const CATS = Object.keys(UNITS);
function uconv(cat, v, a, b) {
  const U = UNITS[cat].u, A = U.find(x => x[0] === a), B = U.find(x => x[0] === b);
  if (!A || !B) fail('Unidad no válida');
  const to = (u, x) => typeof u[2] === 'number' ? x * u[2] : u[2][0](x);
  const from = (u, x) => typeof u[2] === 'number' ? x / u[2] : u[2][1](x);
  const base = to(A, v);
  if (cat === 'temp' && base < -1e-9) fail('Por debajo del cero absoluto');
  const r = from(B, base);
  if (!isFinite(r)) fail('Conversión no definida');
  return clean(r);
}

/* ================= Datos: monedas ================= */
let DN = null;
try { DN = new Intl.DisplayNames(['es'], { type: 'currency' }); } catch {}
const curName = c => { try { const n = DN && DN.of(c); return n && n !== c ? n[0].toUpperCase() + n.slice(1) : c; } catch { return c; } };
const curDig = c => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
const TOPCUR = ['MXN', 'USD', 'EUR', 'CAD', 'GBP', 'JPY', 'CHF', 'CNY', 'BRL', 'ARS', 'COP', 'CLP', 'PEN', 'GTQ', 'AUD', 'KRW', 'INR'];
function fmtMoney(n, c) {
  const d = curDig(c);
  if (Math.abs(n) < 1 && n !== 0) return fmt(n, Math.max(d, 4));
  return fmt(n, d, d);
}
let R = store.get('calc.rates', null);
if (!(R && typeof R === 'object' && R.rates && typeof R.rates === 'object' && isFinite(R.t) && isFinite(R.f))) R = null;
let rState = '';
async function getJSON(url) {
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tm = setTimeout(() => ac && ac.abort(), 9000);
  try { const r = await fetch(url, { cache: 'no-store', signal: ac ? ac.signal : undefined }); if (!r.ok) throw 0; return await r.json(); }
  finally { clearTimeout(tm); }
}
async function fetchRates(force) {
  if (rState === 'loading') return;
  if (!force && R && Date.now() - R.f < 3600e3) return;
  rState = 'loading';
  if (S.mode === 'cur') render();
  let d = null;
  try {
    const j = await getJSON('https://open.er-api.com/v6/latest/USD');
    if (j && j.result === 'success' && j.rates) d = { rates: j.rates, t: j.time_last_update_unix * 1000, src: 'ExchangeRate-API' };
  } catch {}
  if (!d) {
    try {
      const j = await getJSON('https://api.frankfurter.app/latest?from=USD');
      if (j && j.rates) d = { rates: { ...j.rates, USD: 1 }, t: Date.parse(j.date + 'T16:00:00+01:00'), src: 'Banco Central Europeo' };
    } catch {}
  }
  if (d) { d.f = Date.now(); R = d; store.set('calc.rates', R); rState = ''; if (force) toast('Tipos de cambio actualizados'); }
  else { rState = 'error'; if (force) toast('Sin conexión. Se usa el último tipo disponible.'); }
  if (S.mode === 'cur') render();
}
function rate(a, b) {
  const man = S.m.cur.manual || {};
  if (man[a + '>' + b]) return { r: man[a + '>' + b], man: true };
  if (man[b + '>' + a]) return { r: 1 / man[b + '>' + a], man: true };
  if (a === b) return { r: 1 };
  if (R && R.rates && R.rates[a] && R.rates[b]) return { r: R.rates[b] / R.rates[a], t: R.t };
  return null;
}
const fmtRate = r => fmt(r, r >= 100 ? 2 : 6);

/* ================= Datos: fechas ================= */
// Date.UTC trata los años 0–99 como 1900–1999; esta versión respeta el año tal cual
const utc = (y, m, d) => { const t = new Date(0); t.setUTCFullYear(y, m, d); return t.getTime() / 864e5; };
const dn = s => { const [y, m, d] = s.split('-').map(Number); return utc(y, m - 1, d); };
const fromDn = n => new Date(n * 864e5);
const isoOf = n => { const d = fromDn(n); return `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`; };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const dim = (y, m) => fromDn(utc(y, m + 1, 0)).getUTCDate();
const wday = n => mod(n + 4, 7);
const DFS = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const DFL = new Intl.DateTimeFormat(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fdate = n => DFS.format(fromDn(typeof n === 'string' ? dn(n) : n));
const fdateLong = n => { const s = DFL.format(fromDn(n)); return s[0].toUpperCase() + s.slice(1); };
function addMonths(n, k) {
  const d = fromDn(n), y = d.getUTCFullYear(), m = d.getUTCMonth() + k;
  const ny = y + Math.floor(m / 12), nm = mod(m, 12);
  return utc(ny, nm, Math.min(d.getUTCDate(), dim(ny, nm)));
}
function ymd(a, b) {
  const A = fromDn(a), B = fromDn(b);
  let months = (B.getUTCFullYear() - A.getUTCFullYear()) * 12 + B.getUTCMonth() - A.getUTCMonth();
  if (addMonths(a, months) > b) months--;
  return [Math.floor(months / 12), months % 12, b - addMonths(a, months)];
}
const plural = (n, s, p) => `${fmtInt(n)} ${n === 1 ? s : p}`;
function mxHolidays(y) {
  const nthMon = (m, k) => { const f = utc(y, m, 1); return f + mod(1 - wday(f), 7) + 7 * (k - 1); };
  const L = [utc(y, 0, 1), nthMon(1, 1), nthMon(2, 3), utc(y, 4, 1), utc(y, 8, 16), nthMon(10, 3), utc(y, 11, 25)];
  if (y >= 2024 && (y - 2024) % 6 === 0) L.push(utc(y, 9, 1));
  return L.map(isoOf);
}
const MIN_DN = dn('0001-01-01'), MAX_DN = dn('9999-12-31');

/* ================= Estado ================= */
const ORDER = ['basic', 'time', 'units', 'iva', 'pct', 'date', 'cur', 'sci'];
const MODES = {
  basic: { n: 'Básica', i: IC.basic }, time: { n: 'Tiempo', i: IC.time }, units: { n: 'Unidades', i: IC.units },
  iva: { n: 'IVA', i: IC.iva }, pct: { n: 'Porcentajes', i: IC.pct }, date: { n: 'Fechas', i: IC.date },
  cur: { n: 'Monedas', i: IC.cur }, sci: { n: 'Científica', i: IC.sci }
};
const N = s => ({ k: 'num', s });
const DEF = () => {
  const t = todayIso();
  return {
    v: 1, mode: 'basic', theme: 'auto', fav: ['basic', 'time', 'units', 'iva'],
    m: {
      basic: { e: {} },
      sci: { e: {}, deg: true, second: false },
      time: { e: { t: [N('2h45m'), { k: 'op', s: '+' }, N('1h30m')] }, fmt: 'norm' },
      units: { cat: 'length', pick: {}, act: 0, e: { t: [N('12')] } },
      iva: { op: 'add', rate: 16, act: 0, e: { t: [N('1000')] }, re: {} },
      pct: { op: 'of', act: 0, a: { t: [N('15')] }, b: { t: [N('850')] } },
      date: { sub: 'diff', a: t, b: isoOf(dn(t) + 90), incEnd: false, base: t, unit: 'd', sign: 1, e: { t: [N('30')] }, hol: [] },
      cur: { from: 'USD', to: 'MXN', act: 0, e: { t: [N('100')] }, manual: {} }
    }
  };
};
// Copia de los valores guardados que tienen el mismo tipo que el valor por defecto
function sane(d, s) {
  const o = { ...d };
  if (!s || typeof s !== 'object' || Array.isArray(s)) return o;
  for (const k of Object.keys(d)) {
    const dv = d[k], sv = s[k];
    if (sv == null) continue;
    if (Array.isArray(dv) ? Array.isArray(sv) : (typeof sv === typeof dv && !Array.isArray(sv))) o[k] = sv;
  }
  return o;
}
function loadState() {
  const d = DEF(), s = store.get('calc.state', null);
  if (!s || typeof s !== 'object' || Array.isArray(s)) return d;
  const o = sane(d, s);
  o.m = {};
  for (const k of Object.keys(d.m)) o.m[k] = sane(d.m[k], s.m && s.m[k]);
  if (!MODES[o.mode]) o.mode = 'basic';
  if (!['auto', 'light', 'dark'].includes(o.theme)) o.theme = 'auto';
  o.fav = o.fav.filter(x => MODES[x]);
  const M = o.m, one = (v, list, def) => list.includes(v) ? v : def, ISO = /^\d{4}-\d{2}-\d{2}$/;
  for (const k of ['act']) for (const md of ['units', 'iva', 'pct', 'cur']) M[md][k] = M[md][k] === 1 ? 1 : 0;
  if (!UNITS[M.units.cat]) M.units.cat = 'length';
  for (const [c, p] of Object.entries(M.units.pick)) {
    if (!UNITS[c] || !Array.isArray(p) || p.length !== 2 || !p.every(id => UNITS[c].u.some(u => u[0] === id))) delete M.units.pick[c];
  }
  M.iva.op = one(M.iva.op, ['add', 'rev', 'only'], 'add');
  if (!(M.iva.rate >= 0 && M.iva.rate <= 100)) M.iva.rate = 16;
  M.time.fmt = one(M.time.fmt, ['norm', 'clock', 'min', 'sec', 'hrs', 'day'], 'norm');
  const D = M.date;
  for (const f of ['a', 'b', 'base']) if (!ISO.test(D[f]) || !isFinite(dn(D[f]))) D[f] = d.m.date[f];
  D.sub = one(D.sub, ['diff', 'add'], 'diff');
  D.unit = one(D.unit, ['d', 'wd', 'w', 'm', 'y'], 'd');
  D.sign = D.sign < 0 ? -1 : 1;
  D.hol = D.hol.filter(h => typeof h === 'string' && ISO.test(h));
  for (const f of ['from', 'to']) if (!/^[A-Z]{3}$/.test(M.cur[f])) M.cur[f] = d.m.cur[f];
  for (const [k, v] of Object.entries(M.cur.manual)) if (!(typeof v === 'number' && v > 0 && isFinite(v))) delete M.cur.manual[k];
  return o;
}
let S = loadState();
function hyd() {
  const m = S.m;
  m.basic.e = new Entry(m.basic.e, 'basic');
  m.sci.e = new Entry(m.sci.e, 'sci');
  m.time.e = new Entry(m.time.e, 'time');
  m.units.e = new Entry(m.units.e, 'basic');
  m.iva.e = new Entry(m.iva.e, 'basic');
  m.iva.re = new Entry(m.iva.re, 'basic', 6);
  m.pct.a = new Entry(m.pct.a, 'basic');
  m.pct.b = new Entry(m.pct.b, 'basic');
  m.date.e = new Entry(m.date.e, 'basic', 6);
  m.cur.e = new Entry(m.cur.e, 'basic');
  m.sci.e.opts = m.basic.e.opts = { deg: m.sci.deg };
}
try { hyd(); } catch { S = DEF(); hyd(); }
let H = store.get('calc.hist', []);
H = Array.isArray(H) ? H.filter(h => h && typeof h === 'object' && typeof h.id === 'string' && MODES[h.m] && typeof h.x === 'string' && typeof h.r === 'string' && isFinite(new Date(h.ts))) : [];
let svT;
function save(now) {
  clearTimeout(svT);
  if (now) store.set('calc.state', S); else svT = setTimeout(() => store.set('calc.state', S), 150);
}
function addHist(mode, x, r) {
  H.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m: mode, x, r, ts: Date.now(), snap: JSON.parse(JSON.stringify(S.m[mode])) });
  if (H.length > 300) H.length = 300;
  store.set('calc.hist', H);
}

/* ================= Piezas de interfaz ================= */
let CP = '';
const dw = inner => `<div class="dw">${inner}</div>`;
const line = (cls, txt, max, extra = '') => `<div class="ln ${cls} fit" data-max="${max}"${extra}>${esc(txt)}</div>`;
const info = (l, v) => `<div class="info"><span>${esc(l)}</span><b>${esc(v)}</b></div>`;
const lbl = l => `<div class="lbl">${esc(l)}</div>`;
const field = (act, i, lab, val, on) => `<button class="frow${on ? ' on' : ''}" data-act="${act}" data-i="${i}" aria-pressed="${on}"><span class="lab">${esc(lab)}</span><span class="val ln fit" data-max="22">${esc(val)}</span></button>`;
const seg = (name, opts, cur) => `<div class="seg${opts.length >= 5 ? ' many' : ''}">${opts.map(([v, l]) => `<button data-act="${name}" data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
function collapse(e) {
  if (e && !e.done && !e.err && e.t.length) { const r = e.equals(); if (r && r.err) toast(r.err); }
}
function stdEq(mode, e) {
  const r = e.equals();
  if (!r) return;
  if (r.err) { toast(r.err); return; }
  if (!r.single) addHist(mode, r.expr, fmtV(r.v));
}

/* ================= Vistas por modo ================= */
const V = {};

V.basic = {
  minDisp: 120,
  disp(m) { CP = mainText(m.e); return dw(line('expr', exprLine(m.e), 26) + line('main', CP, 'M', ' data-copy')); },
  eq(m) { stdEq('basic', m.e); }
};
function exprLine(e) {
  if (e.done) return e.dx;
  if (e.t.length === 1 && e.t[0].k === 'num') return '';
  return exprText(e.t);
}

V.sci = {
  minDisp: 100,
  disp(m) {
    m.e.opts = { deg: m.deg };
    CP = mainText(m.e);
    return dw(`<div class="exrow"><span class="ind">${m.deg ? 'Deg' : 'Rad'}</span>${line('expr', exprLine(m.e), 24)}</div>` + line('main', CP, 'M', ' data-copy'));
  },
  eq(m) { stdEq('sci', m.e); }
};

const FMTS = [['norm', 'h min'], ['clock', 'hh:mm:ss'], ['min', 'min'], ['sec', 's'], ['hrs', 'horas'], ['day', 'días']];
V.time = {
  minDisp: m => (m.e.done && m.e.res && m.e.res.d) ? 145 : 120,
  disp(m) {
    const e = m.e;
    CP = mainText(e, m.fmt);
    const fm = (e.done && e.res && e.res.d)
      ? `<div class="fmts" aria-label="Formato del resultado">${FMTS.map(([id, l]) => `<button data-act="fmt" data-v="${id}" class="${id === m.fmt ? 'on' : ''}" aria-pressed="${id === m.fmt}">${l}</button>`).join('')}</div>` : '';
    return dw(line('expr', exprLine(e), 24) + line('main', CP, 'M', ' data-copy') + fm);
  },
  strip() { return `<div class="units">${['d', 'h', 'm', 's'].map(u => `<button class="pill" data-act="unit" data-v="${u}" aria-label="${ULONG[u]}">${ULBL[u]}</button>`).join('')}</div>`; },
  click(a, b, m) { if (a === 'unit') m.e.unit(b.dataset.v); else if (a === 'fmt') m.fmt = b.dataset.v; },
  eq(m) { stdEq('time', m.e); }
};

/* Conversores (unidades y monedas comparten diseño) */
function convView(m, ids, label, sub, conv, fmtOut) {
  const e = m.e, v = valOf(e);
  let other = null, err = null;
  if (v != null) { try { other = conv(v, ids[m.act], ids[1 - m.act]); } catch (x) { err = x.message; } }
  const exp = (!e.done && !e.err && e.t.length > 1) ? exprText(e.t) : '';
  CP = other == null ? '' : fmtOut(other, ids[1 - m.act]);
  const row = i => {
    const on = i === m.act;
    const val = on ? mainText(e) : (other == null ? '—' : fmtOut(other, ids[i]));
    return `<div class="crow${on ? ' on' : ''}" data-act="row" data-i="${i}">
      <div class="ch"><button class="uchip" data-act="pick" data-i="${i}" aria-label="Elegir unidad: ${esc(label(ids[i]))}">${esc(label(ids[i]))}${IC.chev}</button><span class="usub">${esc(sub(ids[i]))}</span></div>
      ${on && exp ? line('expr sm', exp, 17) : ''}
      ${line('big', val, 48, on ? '' : ' data-copy')}</div>`;
  };
  return dw(row(0) + `<div class="swaprow"><button class="swap" data-act="swap" aria-label="Intercambiar">${IC.swap}</button></div>` + row(1) + (err ? `<div class="info warn">${esc(err)}</div>` : ''));
}
function convActivate(m, i, ids, conv, round) {
  if (i === m.act) return;
  collapse(m.e);
  const v = valOf(m.e);
  let o = null;
  try { if (v != null) o = round(conv(v, ids[m.act], ids[i]), ids[i]); } catch {}
  m.act = i;
  m.e = new Entry({ t: o == null ? [] : [{ k: 'num', s: String(o), r: 1 }] }, 'basic');
}
function convEq(mode, m, ids, conv, fin, fout) {
  const r = m.e.equals();
  if (r && r.err) { toast(r.err); return; }
  const v = valOf(m.e);
  if (v == null) return;
  try { const o = conv(v, ids[m.act], ids[1 - m.act]); addHist(mode, fin(v, ids[m.act]), fout(o, ids[1 - m.act])); }
  catch (x) { toast(x.message); }
}

const upick = m => m.pick[m.cat] || UNITS[m.cat].def;
const uName = (m, id) => (UNITS[m.cat].u.find(x => x[0] === id) || [id, id])[1];
V.units = {
  minDisp: 196,
  ucv: m => (v, a, b) => uconv(m.cat, v, a, b),
  disp(m) { return convView(m, upick(m), id => uName(m, id), id => id, this.ucv(m), n => fmt(n)); },
  strip(m) { return `<div class="chips"><button class="chip" data-act="cat">${esc(UNITS[m.cat].n)}${IC.chev}</button></div>`; },
  click(a, b, m) {
    const ids = upick(m);
    if (a === 'cat') {
      pickSheet('Categoría', CATS.map(c => ({ id: c, n: UNITS[c].n })), m.cat, v => { m.cat = v; after(); });
    } else if (a === 'pick') {
      const i = +b.dataset.i;
      pickSheet(UNITS[m.cat].n, UNITS[m.cat].u.map(u => ({ id: u[0], n: u[1], s: u[0] })), ids[i], v => {
        const p = ids.slice(); p[i] = v; m.pick[m.cat] = p; after();
      }, UNITS[m.cat].u.length > 8);
    } else if (a === 'swap') {
      m.pick[m.cat] = [ids[1], ids[0]];
    } else if (a === 'row') {
      convActivate(m, +b.dataset.i, ids, this.ucv(m), n => clean(n));
    }
  },
  eq(m) { convEq('units', m, upick(m), this.ucv(m), (v, u) => `${fmt(v)} ${u}`, (o, u) => `${fmt(o)} ${u}`); }
};

const ccv = (v, a, b) => { const r = rate(a, b); if (!r) fail('Sin tipo de cambio disponible'); return v * r.r; };
function rateLine() {
  const m = S.m.cur, r = rate(m.from, m.to);
  if (!r) return { t: rState === 'loading' ? 'Obteniendo tipos de cambio…' : 'Sin tipo de cambio · toca para definir uno', warn: rState !== 'loading' };
  let t = `1 ${m.from} = ${fmtRate(r.r)} ${m.to}`;
  if (r.man) return { t: t + ' · manual', warn: false };
  if (m.from === m.to) return { t, warn: false };
  const age = Date.now() - R.t;
  const when = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(R.t));
  const stale = age > 36 * 3600e3;
  t += ` · ${when}`;
  if (rState === 'loading') t += ' · actualizando…';
  else if (rState === 'error' || stale) t += ` · ${rState === 'error' ? 'sin conexión, ' : ''}${relAge(age)}`;
  return { t, warn: rState === 'error' || stale };
}
function relAge(ms) {
  const h = ms / 3600e3;
  if (h < 1) return 'hace menos de 1 h';
  if (h < 48) return `hace ${Math.round(h)} h`;
  return `hace ${Math.round(h / 24)} días`;
}
V.cur = {
  minDisp: 196,
  disp(m) { return convView(m, [m.from, m.to], c => c, c => curName(c), ccv, (n, c) => fmtMoney(n, c)); },
  strip() { const r = rateLine(); return `<button class="chip wide${r.warn ? ' warn' : ''}" data-act="rate">${esc(r.t)}</button>`; },
  click(a, b, m) {
    const ids = [m.from, m.to];
    if (a === 'pick') {
      const i = +b.dataset.i;
      const all = [...new Set([...TOPCUR, ...Object.keys((R && R.rates) || {})])];
      const top = TOPCUR.filter(c => all.includes(c));
      const rest = all.filter(c => !TOPCUR.includes(c)).sort((x, y) => curName(x).localeCompare(curName(y), 'es'));
      pickSheet('Moneda', [...top, ...rest].map(c => ({ id: c, n: curName(c), s: c })), ids[i], v => { if (i === 0) m.from = v; else m.to = v; after(); }, true);
    } else if (a === 'swap') { [m.from, m.to] = [m.to, m.from]; }
    else if (a === 'row') convActivate(m, +b.dataset.i, ids, ccv, (n, c) => +n.toFixed(curDig(c)));
    else if (a === 'rate') rateSheet();
  },
  eq(m) { const ids = [m.from, m.to]; convEq('cur', m, ids, ccv, (v, c) => `${fmtMoney(v, c)} ${c}`, (o, c) => `${fmtMoney(o, c)} ${c}`); }
};

/* IVA */
function ivaCalc(op, x, r) {
  r /= 100;
  if (op === 'rev') { const sub = round2(x / (1 + r)); return { sub, iva: round2(x - sub), tot: round2(x) }; }
  const iva = round2(x * r);
  return { sub: round2(x), iva, tot: round2(round2(x) + iva) };
}
const IVAOPS = [['add', 'Agregar IVA'], ['rev', 'Desglosar'], ['only', 'Solo IVA']];
V.iva = {
  minDisp: 194,
  calc(m) {
    const x = valOf(m.e) ?? 0;
    let rate = m.rate;
    if (m.act === 1) { const v = valOf(m.re); if (v != null && v >= 0 && v <= 100) rate = v; }
    const c = ivaCalc(m.op, x, rate);
    const rl = `IVA (${fmt(rate, 4)} %)`;
    const inLab = m.op === 'rev' ? 'Total' : 'Subtotal';
    let i1, lab, big;
    if (m.op === 'add') { i1 = [rl, money(c.iva)]; lab = 'Total'; big = money(c.tot); }
    else if (m.op === 'rev') { i1 = [rl, money(c.iva)]; lab = 'Subtotal'; big = money(c.sub); }
    else { i1 = ['Total', money(c.tot)]; lab = rl; big = money(c.iva); }
    return { x, rate, c, rl, inLab, i1, lab, big };
  },
  disp(m) {
    const k = this.calc(m);
    CP = k.big;
    const v0 = m.act === 0 ? '$' + fieldVal(m.e) : money(k.x);
    const v1 = (m.act === 1 ? fieldVal(m.re) : fmt(k.rate, 4)) + ' %';
    return dw(field('fld', 0, k.inLab, v0, m.act === 0) + field('fld', 1, 'Tasa de IVA', v1, m.act === 1) + info(...k.i1) + lbl(k.lab) + line('main', k.big, 58, ' data-copy'));
  },
  strip(m) { return seg('op', IVAOPS, m.op); },
  leaveRate(m) {
    collapse(m.re);
    const v = valOf(m.re);
    if (v == null || v < 0 || v > 100) toast('La tasa debe estar entre 0 y 100 %');
    else m.rate = clean(v);
  },
  click(a, b, m) {
    if (a === 'op') m.op = b.dataset.v;
    else if (a === 'fld') {
      const i = +b.dataset.i;
      if (i === m.act) return;
      if (m.act === 1) this.leaveRate(m); else collapse(m.e);
      m.act = i;
      if (i === 1) { m.re = new Entry({ t: [{ k: 'num', s: String(m.rate), r: 1 }] }, 'basic', 6); }
    }
  },
  eq(m) {
    if (m.act === 1) { this.leaveRate(m); m.act = 0; return; }
    collapse(m.e);
    if (m.e.err) return;
    const k = this.calc(m);
    addHist('iva', `${k.inLab} ${money(k.x)} · IVA ${fmt(k.rate, 4)} %`, `${k.lab} ${k.big}`);
  }
};

/* Porcentajes */
const PCT = [
  { id: 'of', n: 'Porcentaje de una cantidad', f: ['Porcentaje', 'Cantidad'], u: ['%', ''], c: (p, x) => ({ r: x * p / 100, lab: `${fmt(p)} % de ${fmt(x)}` }) },
  { id: 'inc', n: 'Aumento porcentual', f: ['Cantidad', 'Aumento'], u: ['', '%'], c: (x, p) => ({ r: x * (1 + p / 100), lab: 'Total con aumento', info: [['Aumento', x * p / 100]] }) },
  { id: 'dis', n: 'Descuento', f: ['Cantidad', 'Descuento'], u: ['', '%'], c: (x, p) => ({ r: x * (1 - p / 100), lab: 'Precio con descuento', info: [['Ahorro', x * p / 100]] }) },
  { id: 'ratio', n: 'Qué porcentaje representa', f: ['Cantidad', 'Respecto a'], u: ['', ''], c: (a, b) => { if (b === 0) fail('La cantidad de referencia no puede ser 0'); return { r: a / b * 100, pct: true, lab: `${fmt(a)} respecto a ${fmt(b)}` }; } },
  { id: 'chg', n: 'Variación porcentual', f: ['Valor inicial', 'Valor final'], u: ['', ''], c: (a, b) => { if (a === 0) fail('El valor inicial no puede ser 0'); const r = (b - a) / Math.abs(a) * 100; return { r, pct: true, lab: r > 0 ? 'Incremento' : r < 0 ? 'Disminución' : 'Sin cambio', info: [['Diferencia', b - a]] }; } },
  { id: 'orig', n: 'Precio antes del descuento', f: ['Precio con descuento', 'Descuento'], u: ['', '%'], c: (x, p) => { if (p >= 100) fail('El descuento debe ser menor a 100 %'); const r = x / (1 - p / 100); return { r, lab: 'Precio original', info: [['Descuento aplicado', r - x]] }; } },
  { id: 'margin', n: 'Margen de ganancia', f: ['Costo', 'Precio de venta'], u: ['', ''], c: (c, v) => { if (v === 0) fail('El precio de venta no puede ser 0'); return { r: (v - c) / v * 100, pct: true, lab: 'Margen sobre el precio de venta', info: [['Ganancia', v - c]] }; } },
  { id: 'markup', n: 'Ganancia sobre el costo', f: ['Costo', 'Precio de venta'], u: ['', ''], c: (c, v) => { if (c === 0) fail('El costo no puede ser 0'); return { r: (v - c) / c * 100, pct: true, lab: 'Ganancia sobre el costo', info: [['Ganancia', v - c]] }; } }
];
V.pct = {
  minDisp: m => (m.op === 'of' || m.op === 'ratio') ? 174 : 194,
  calc(m) {
    const op = PCT.find(o => o.id === m.op) || PCT[0];
    const a = valOf(m.a), b = valOf(m.b);
    let k = { op };
    if (a == null || b == null) k.big = '—';
    else {
      try { Object.assign(k, op.c(a, b)); k.big = k.pct ? (k.r !== 0 && Math.abs(k.r) < 0.01 ? fmt(k.r, 8) : fmt(k.r, 2)) + ' %' : fmt2(k.r); }
      catch (x) { k.big = '—'; k.err = x.message; }
    }
    return k;
  },
  disp(m) {
    const k = this.calc(m), op = k.op;
    CP = k.big;
    const f = (i, e) => field('fld', i, op.f[i], fieldVal(e) + (op.u[i] === '%' ? ' %' : ''), m.act === i);
    return dw(f(0, m.a) + f(1, m.b) + (k.info || []).map(([l, v]) => info(l, fmt2(v))).join('') +
      (k.err ? `<div class="info warn">${esc(k.err)}</div>` : '') + lbl(k.lab || op.n) + line('main', k.big, 58, ' data-copy'));
  },
  strip(m) { const op = PCT.find(o => o.id === m.op) || PCT[0]; return `<div class="chips"><button class="chip" data-act="op">${esc(op.n)}${IC.chev}</button></div>`; },
  click(a, b, m) {
    if (a === 'op') pickSheet('Operación', PCT.map(o => ({ id: o.id, n: o.n })), m.op, v => { m.op = v; after(); });
    else if (a === 'fld') { const i = +b.dataset.i; if (i === m.act) return; collapse(m.act ? m.b : m.a); m.act = i; collapse(i ? m.b : m.a); }
  },
  eq(m) {
    if (m.act === 0) { collapse(m.a); m.act = 1; collapse(m.b); return; }
    collapse(m.b);
    const k = this.calc(m);
    if (k.err) { toast(k.err); return; }
    if (k.r == null) return;
    const op = k.op, a = valOf(m.a), b = valOf(m.b);
    addHist('pct', `${op.n}: ${op.f[0]} ${fmt(a)}${op.u[0] === '%' ? ' %' : ''}, ${op.f[1]} ${fmt(b)}${op.u[1] === '%' ? ' %' : ''}`, k.big);
  }
};

/* Fechas */
const DUNITS = [['d', 'Días'], ['wd', 'Hábiles'], ['w', 'Semanas'], ['m', 'Meses'], ['y', 'Años']];
const DUN = { d: ['día', 'días'], wd: ['día hábil', 'días hábiles'], w: ['semana', 'semanas'], m: ['mes', 'meses'], y: ['año', 'años'] };
const holSet = m => new Set((m.hol || []).map(dn));
const isWork = (n, hs) => { const w = wday(n); return w !== 0 && w !== 6 && !hs.has(n); };
// Días laborables en [a, b) sin recorrer día por día
function workdays(a, b, hs) {
  if (b <= a) return { w: 0, hx: 0 };
  const full = Math.floor((b - a) / 7);
  let w = full * 5;
  for (let n = a + full * 7; n < b; n++) { const x = wday(n); if (x !== 0 && x !== 6) w++; }
  let hx = 0;
  for (const h of hs) { const x = wday(h); if (h >= a && h < b && x !== 0 && x !== 6) hx++; }
  return { w: w - hx, hx };
}
function dateAdd(m, base, k) {
  let r;
  switch (m.unit) {
    case 'd': r = base + k; break;
    case 'w': r = base + 7 * k; break;
    case 'm': r = addMonths(base, k); break;
    case 'y': r = addMonths(base, 12 * k); break;
    case 'wd': {
      if (Math.abs(k) > 100000) fail('Cantidad demasiado grande');
      const hs = holSet(m), s = Math.sign(k);
      r = base;
      for (let c = 0; c < Math.abs(k);) { r += s; if (isWork(r, hs)) c++; }
      break;
    }
  }
  if (!(r >= MIN_DN && r <= MAX_DN)) fail('Fecha fuera de rango');
  return r;
}
V.date = {
  minDisp: m => m.sub === 'diff' ? 212 : (m.unit === 'wd' ? 174 : 160),
  calc(m) {
    if (m.sub === 'diff') {
      let a = dn(m.a), b = dn(m.b);
      const neg = b < a;
      if (neg) [a, b] = [b, a];
      const end = b + (m.incEnd ? 1 : 0), days = end - a;
      const [y, mo, d] = ymd(a, end);
      const hs = holSet(m);
      const { w, hx } = workdays(a, end, hs);
      const parts = [];
      if (y) parts.push(plural(y, 'año', 'años'));
      if (mo) parts.push(plural(mo, 'mes', 'meses'));
      if (d || !parts.length) parts.push(plural(d, 'día', 'días'));
      const big = (neg ? '−' : '') + parts.join(' ');
      const wk = Math.floor(days / 7), rd = days % 7;
      return { big, days, w, hx, weeks: plural(wk, 'semana', 'semanas') + (rd ? ' y ' + plural(rd, 'día', 'días') : ''), neg };
    }
    const base = dn(m.base), n = Math.trunc(valOf(m.e) ?? 0);
    try { const r = dateAdd(m, base, m.sign * n); return { n, r, big: fdateLong(r), nat: Math.abs(r - base) }; }
    catch (x) { return { n, big: '—', err: x.message }; }
  },
  disp(m) {
    const k = this.calc(m);
    CP = k.big;
    const df = (f, lab) => `<label class="frow date"><span class="lab">${lab}</span><span class="val ln fit" data-max="22">${esc(fdate(m[f]))}</span><input type="date" data-f="${f}" value="${m[f]}" min="0001-01-01" max="9999-12-31" aria-label="${lab}"></label>`;
    if (m.sub === 'diff') {
      return dw(df('a', 'Desde') + df('b', 'Hasta') + info('Días naturales', fmtInt(k.days)) +
        info('Días laborables', fmtInt(k.w) + (k.hx ? ` (sin ${plural(k.hx, 'festivo', 'festivos')})` : '')) + info('Semanas', k.weeks) +
        lbl(k.neg ? 'Diferencia (fecha final anterior)' : 'Diferencia') + line('main', k.big, 48, ' data-copy'));
    }
    const amt = `${m.sign > 0 ? '+' : '−'} ${fieldVal(m.e)} ${DUN[m.unit][k.n === 1 ? 0 : 1]}`;
    const infoEl = k.err ? `<div class="info warn">${esc(k.err)}</div>` : (m.unit !== 'd' ? info('Días naturales', fmtInt(k.nat)) : info('Semanas', fmt(k.nat / 7, 2)));
    const mid = m.unit === 'wd' ? `<div class="inforow"><button class="chip sm" data-act="hol">Festivos${m.hol.length ? ' · ' + m.hol.length : ''}</button>${infoEl}</div>` : infoEl;
    return dw(df('base', 'Fecha') + field('fld', 0, 'Cantidad', amt, true) + mid +
      lbl('Fecha resultante') + line('main', k.big, 40, ' data-copy'));
  },
  strip(m) {
    const top = seg('sub', [['diff', 'Diferencia'], ['add', 'Sumar o restar']], m.sub);
    const hol = `<button class="chip" data-act="hol">Festivos${m.hol.length ? ' · ' + m.hol.length : ''}</button>`;
    if (m.sub === 'diff') return top + `<div class="chips"><button class="chip${m.incEnd ? ' on' : ''}" data-act="inc" aria-pressed="${m.incEnd}">Incluir último día</button>${hol}</div>`;
    return top + seg('unit', DUNITS, m.unit);
  },
  click(a, b, m) {
    if (a === 'sub') m.sub = b.dataset.v;
    else if (a === 'unit') m.unit = b.dataset.v;
    else if (a === 'inc') m.incEnd = !m.incEnd;
    else if (a === 'hol') holSheet();
  },
  change(ev, m) { const f = ev.target.dataset.f; if (f && /^\d{4}-\d{2}-\d{2}$/.test(ev.target.value)) m[f] = ev.target.value; },
  keys(k, m) {
    if (m.sub === 'diff') return { dis: k !== '=' && k !== 'ac' };
    if (k === '+') return { on: m.sign > 0 };
    if (k === '-') return { on: m.sign < 0 };
    if (['*', '/', 'pct', 'dot'].includes(k)) return { dis: true };
    return null;
  },
  key(k, m) {
    if (m.sub === 'diff') {
      if (k === 'ac') { m.a = m.b = todayIso(); }
      else if (k === '=') { const c = this.calc(m); addHist('date', `${fdate(m.a)} → ${fdate(m.b)}`, c.big); }
      return true;
    }
    if (k === '+') { m.sign = 1; return true; }
    if (k === '-') { m.sign = -1; return true; }
    if (k === 'neg') { m.sign = -m.sign; return true; }
    if (['*', '/', 'pct', 'dot'].includes(k)) return true;
    if (k === '=') {
      collapse(m.e);
      const c = this.calc(m);
      if (c.err) { toast(c.err); return true; }
      addHist('date', `${fdate(m.base)} ${m.sign > 0 ? '+' : '−'} ${fmtInt(c.n)} ${DUN[m.unit][c.n === 1 ? 0 : 1]}`, c.big);
      return true;
    }
    return false;
  }
};

/* ================= Teclado ================= */
const KEYDEF = [
  ['ac', 'AC', 'fn'], ['neg', '±', 'fn'], ['pct', '%', 'fn'], ['/', '÷', 'op'],
  ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'], ['*', '×', 'op'],
  ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'], ['-', '−', 'op'],
  ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'], ['+', '+', 'op'],
  ['back', IC.back, 'num'], ['0', '0', 'num'], ['dot', DEC, 'num'], ['=', '=', 'op']
];
const KLAB = { ac: 'Borrar todo', neg: 'Cambiar signo', pct: 'Porcentaje', '/': 'Dividir', '*': 'Multiplicar', '-': 'Restar', '+': 'Sumar', '=': 'Igual', back: 'Borrar último dígito', dot: 'Punto decimal' };
const SCIK = [
  ['2nd', '2nd', '2nd'], ['(', '(', '('], [')', ')', ')'], ['deg', '', ''],
  ['sq', 'x<sup>2</sup>', 'x<sup>3</sup>'], ['pow', 'x<sup>y</sup>', '<sup>y</sup>√x'], ['sqrt', '√x', '∛x'], ['ee', 'EE', '1/x'],
  ['sin', 'sin', 'sin<sup>−1</sup>'], ['cos', 'cos', 'cos<sup>−1</sup>'], ['tan', 'tan', 'tan<sup>−1</sup>'], ['pi', 'π', 'Rand'],
  ['ln', 'ln', 'e<sup>x</sup>'], ['log', 'log', '10<sup>x</sup>'], ['fact', 'x!', 'x!'], ['e', 'e', 'e']
];
const SCILAB = { '2nd': 'Segunda función', '(': 'Abrir paréntesis', ')': 'Cerrar paréntesis', deg: 'Cambiar grados o radianes', sq: 'Cuadrado', pow: 'Potencia', sqrt: 'Raíz cuadrada', ee: 'Notación científica', sin: 'Seno', cos: 'Coseno', tan: 'Tangente', pi: 'Pi', ln: 'Logaritmo natural', log: 'Logaritmo base 10', fact: 'Factorial', e: 'Número e' };
const keysEl = $('#keys'), sciEl = $('#sci');
keysEl.innerHTML = KEYDEF.map(([k, l, c]) => `<button class="k ${c}" data-k="${k}" aria-label="${KLAB[k] || k}">${l}</button>`).join('');

function act() {
  const md = S.mode, m = S.m[md];
  if (md === 'iva') return m.act === 1 ? m.re : m.e;
  if (md === 'pct') return m.act === 1 ? m.b : m.a;
  if (md === 'date') return m.sub === 'add' ? m.e : null;
  return m.e;
}
let lastSci = '';
function renderKeys() {
  const md = S.mode, m = S.m[md], e = act(), v = V[md];
  for (const b of keysEl.children) {
    const k = b.dataset.k;
    let on = false, dis = false;
    if (e && k.length === 1 && '+-*/'.includes(k)) on = !!(!e.done && !e.err && e.L && e.L.k === 'op' && e.L.s === k);
    const o = v.keys ? v.keys(k, m) : null;
    if (o) { if ('on' in o) on = o.on; if ('dis' in o) dis = o.dis; }
    if (k === 'ac') { const l = e ? e.clearLabel() : 'AC'; if (b.textContent !== l) b.textContent = l; b.setAttribute('aria-label', l === 'C' ? 'Borrar' : 'Borrar todo'); }
    b.classList.toggle('on', !!on);
    b.disabled = !!dis;
  }
  const sec = S.m.sci.second, sk = sec + '|' + S.m.sci.deg;
  if (sk === lastSci) return;
  lastSci = sk;
  sciEl.innerHTML = SCIK.map(([k, a, s]) => {
    const l = k === 'deg' ? (S.m.sci.deg ? 'Deg' : 'Rad') : (sec ? s : a);
    return `<button class="sk${(k === '2nd' && sec) ? ' on' : ''}" data-s="${k}" aria-label="${SCILAB[k]}"><span>${l}</span></button>`;
  }).join('');
}
function sciPress(k) {
  const sm = S.m.sci, e = act();
  if (!e) return;
  const sec = sm.second;
  e.opts = { deg: sm.deg };
  switch (k) {
    case '2nd': sm.second = !sec; break;
    case 'deg': sm.deg = !sm.deg; S.m.basic.e.opts = S.m.sci.e.opts = { deg: sm.deg }; break;
    case '(': e.lp(); break;
    case ')': e.rp(); break;
    case 'sq': e.post(sec ? '³' : '²'); break;
    case 'pow': e.op(sec ? 'yroot' : '^'); break;
    case 'sqrt': e.fn(sec ? 'cbrt' : 'sqrt'); break;
    case 'ee': if (sec) e.post('⁻¹'); else e.ee(); break;
    case 'sin': case 'cos': case 'tan': e.fn(sec ? 'a' + k : k); break;
    case 'pi': e.cst(sec ? 'rand' : 'π'); break;
    case 'ln': e.fn(sec ? 'exp' : 'ln'); break;
    case 'log': e.fn(sec ? 'p10' : 'log'); break;
    case 'fact': e.post('!'); break;
    case 'e': e.cst('e'); break;
  }
}
function press(k) {
  hap(); hidePop();
  const md = S.mode, m = S.m[md], v = V[md];
  if (v.key && v.key(k, m)) return after();
  const e = act();
  if (!e) return after();
  switch (k) {
    case 'ac': e.clear(); break;
    case 'back': e.back(); break;
    case 'neg': e.neg(); break;
    case 'pct': e.pct(); break;
    case 'dot': e.dot(); break;
    case '=': if (v.eq) v.eq(m); break;
    default:
      if (k.length === 1 && '+-*/'.includes(k)) e.op(k);
      else if (/^\d$/.test(k)) e.digit(k);
  }
  after();
}
// Las teclas responden al levantar el dedo (como en iOS) y cada dedo cuenta por separado,
// así no se pierden pulsaciones rápidas con dos pulgares. El click queda para teclado y lectores de pantalla.
function padInput(el, sel, fire) {
  const down = new Map();
  let lastUp = -1e9;
  const release = (ev, ok) => {
    const b = down.get(ev.pointerId);
    if (!b) return;
    down.delete(ev.pointerId);
    b.classList.remove('pr');
    lastUp = performance.now();
    if (!ok || b.disabled) return;
    const r = b.getBoundingClientRect(), m = 16;
    if (ev.clientX >= r.left - m && ev.clientX <= r.right + m && ev.clientY >= r.top - m && ev.clientY <= r.bottom + m) fire(b);
  };
  el.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const b = ev.target.closest(sel);
    if (!b || b.disabled) return;
    down.set(ev.pointerId, b);
    b.classList.add('pr');
  });
  el.addEventListener('pointerup', ev => release(ev, true));
  el.addEventListener('pointercancel', ev => release(ev, false));
  el.addEventListener('click', ev => {
    if (down.size || performance.now() - lastUp < 700) return;
    const b = ev.target.closest(sel);
    if (b && !b.disabled) fire(b);
  });
}
padInput(keysEl, '[data-k]', b => press(b.dataset.k));
padInput(sciEl, '[data-s]', b => { hap(); hidePop(); sciPress(b.dataset.s); after(); });

/* ================= Renderizado y distribución ================= */
const root = document.documentElement, disp = $('#display'), strip = $('#strip');
const topEl = $('#top');
let land = false, tight = false, enter = false;
let lastMode = '', lastDisp = '', lastStrip = null, stripH = 0, metrics = null, split = false, rcol = 0;
function sciOn() { return S.mode === 'sci' || (S.mode === 'basic' && land); }
// Solo se toca el DOM que cambió: menos trabajo por pulsación
function render() {
  const md = S.mode, m = S.m[md], v = V[md];
  if (md !== lastMode) { lastMode = md; $('#mode-ico').innerHTML = MODES[md].i; $('#mode-name').textContent = MODES[md].n; }
  const html = v.disp(m);
  const dChanged = html !== lastDisp;
  if (dChanged) {
    const sx = disp.scrollTop;
    disp.innerHTML = html;
    lastDisp = html;
    disp.scrollTop = sx;
  }
  if (enter) { const d = disp.firstElementChild; if (d) { d.classList.remove('enter'); void d.offsetWidth; d.classList.add('enter'); } enter = false; }
  const sh = v.strip ? v.strip(m) : '';
  const sChanged = sh !== lastStrip;
  if (sChanged) { strip.innerHTML = sh; lastStrip = sh; }
  renderKeys();
  const lChanged = layout(sChanged);
  if (dChanged || lChanged || sChanged) fitAll();
}
function after() { save(); render(); }
let lastLay = '';
// Medidas que solo cambian al girar o redimensionar
function measure() {
  const cs = getComputedStyle(document.body);
  const sT = parseFloat(cs.paddingTop) || 0;
  metrics = {
    sT, sB: parseFloat(cs.paddingBottom) || 0, sL: parseFloat(cs.paddingLeft) || 0, sR: parseFloat(cs.paddingRight) || 0,
    topH: topEl.getBoundingClientRect().bottom - sT,
    side: parseFloat(getComputedStyle($('#pad')).paddingLeft) || 0,
    padB: parseFloat(getComputedStyle($('#pad')).paddingBottom) || 0
  };
}
// App instalada: en iOS 26 la vista mide la pantalla menos la barra de estado y la franja de abajo
// (con el indicador de inicio) queda fuera. Se detecta comparando con la pantalla, en vertical y en horizontal.
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
let short = false;
function checkShort() {
  if (!standalone) return false;
  const w = window.innerWidth, h = window.innerHeight;
  const full = w === screen.width ? screen.height : w === screen.height ? screen.width : 0;
  const sh = full - h >= 20 && full - h <= 80;
  if (sh === short) return false;
  short = sh; root.classList.toggle('short', short); metrics = null;
  return true;
}
function layout(stripChanged) {
  checkShort();
  // Se mide el cuerpo y el viewport visible: así el teclado nunca se sale ni se corta bajo la barra de Safari
  const bd = document.body, vw = bd.clientWidth || window.innerWidth;
  const vv = window.visualViewport, vhRaw = bd.clientHeight || window.innerHeight;
  const vh = (vv && vv.scale <= 1.01 && (!document.activeElement || document.activeElement.tagName !== 'INPUT'))
    ? Math.min(vhRaw, vv.height) : Math.min(vhRaw, window.innerHeight);
  const nl = vw > vh && vh < 600;
  if (nl !== land) { land = nl; root.classList.toggle('land', land); metrics = null; }
  const mdDef = V[S.mode].minDisp;
  const mdVal = typeof mdDef === 'function' ? mdDef(S.m[S.mode]) : (mdDef || 120);
  // En horizontal, los modos con mucha información van en dos columnas: resultados a la izquierda,
  // controles y teclado a la derecha. Apilados no cabían (en Fechas quedaban 46 px para los resultados).
  const sp = land && mdVal >= 145;
  if (sp !== split) { split = sp; root.classList.toggle('split', split); metrics = null; }
  if (!metrics || !lastLay) { measure(); stripChanged = true; }
  // Pantallas bajas en vertical (iPhone SE en Safari, teléfonos pequeños): márgenes y filas más compactos
  const tg = !land && vh - metrics.sT - metrics.sB < 600;
  if (tg !== tight) { tight = tg; root.classList.toggle('tight', tight); measure(); stripChanged = true; }
  const { sT, sB, sL, sR, topH, side, padB } = metrics;
  const W = vw - sL - sR - 2 * side, Hh = vh - sT - sB;
  const on = sciOn();
  if (sciEl.hidden !== !on) sciEl.hidden = !on;
  if (split) {
    const rc = Math.round(W / 2 + 2 * side);
    if (rc !== rcol) { rcol = rc; root.style.setProperty('--rcol', rc + 'px'); stripChanged = true; }
  }
  if (stripChanged) stripH = lastStrip ? strip.offsetHeight : 0;
  let kw, kh, gap, rg, sw, shh, sg;
  if (!land) {
    // Las teclas ocupan todo el ancho y priorizan mantenerse redondas; solo se compactan si falta altura real.
    gap = Math.round(Math.max(8, Math.min(W * 0.03, 12)));
    kw = Math.min((W - 3 * gap) / 4, 100);
    const free = Hh - topH - stripH - mdVal * (tight ? 0.85 : 1) - padB;
    const rowsH = (r, s) => on ? (free - 4 * r - 4 * s) / (5 + 4 * 0.54) : (free - 4 * r) / 5;
    rg = gap; sg = Math.round(gap * 0.7);
    kh = rowsH(rg, sg);
    if (kh < kw) { rg = sg = Math.max(6, Math.round(gap * 0.65)); kh = rowsH(rg, sg); }
    // 44 pt: tamaño táctil mínimo de iOS (solo en pantallas de 4", como el primer iPhone SE, se baja a 40)
    kh = Math.max(Hh < 560 ? 40 : 44, Math.min(kh, kw));
    sw = kw; shh = Math.max(30, Math.min(kh * 0.54, 48));
    // Seguro anti-desborde: el teclado nunca puede rebasar la pantalla ni empujar el contenido fuera
    const maxPad = Hh - topH - stripH - padB - 68;
    const curPad = 5 * kh + 4 * rg + (on ? 4 * shh + 4 * sg : 0);
    if (curPad > maxPad && maxPad > 160) {
      const kScale = (maxPad - 4 * rg - (on ? 4 * sg : 0)) / (5 * kh + (on ? 4 * shh : 0));
      kh = Math.max(36, kh * kScale);
      if (on) shh = Math.max(26, shh * kScale);
    }
  } else {
    gap = rg = 8; sg = 8;
    if (split) {
      kh = Math.max(22, Math.min(64, (Hh - topH - stripH - 8 - 4 * gap) / 5));
      kw = Math.min((W / 2 - 3 * gap) / 4, kh * 2.2);
    } else {
      const free = Hh - topH - stripH - 88 - 8;
      kh = Math.max(30, Math.min(72, (free - 4 * gap) / 5));
      const cols = on ? 8 : 4;
      kw = Math.min((W - (cols - 1) * gap) / cols, kh * 2.6);
    }
    sw = kw; shh = (5 * kh + 4 * gap - 3 * sg) / 4;
  }
  const key = [kw, kh, gap, rg, sw, shh, sg].map(x => x.toFixed(1)).join() + on + split + rcol;
  if (key === lastLay) return false;
  lastLay = key;
  const st = root.style;
  st.setProperty('--kw', kw.toFixed(1) + 'px'); st.setProperty('--kh', kh.toFixed(1) + 'px');
  // Tamaño de referencia para el texto: en teclas achatadas el número crece un poco más que la altura
  st.setProperty('--kf', Math.min(kh * 1.2, kw).toFixed(1) + 'px');
  st.setProperty('--gap', gap + 'px'); st.setProperty('--rgap', rg + 'px'); st.setProperty('--sw', sw.toFixed(1) + 'px');
  st.setProperty('--sh', shh.toFixed(1) + 'px'); st.setProperty('--sgap', sg + 'px');
  return true;
}
function mainMax() {
  const w = disp.clientWidth - 44;
  if (land) return Math.max(30, Math.min(60, (disp.clientHeight - 36) / 1.12));
  return Math.max(48, Math.min(96, w * 0.26, disp.clientHeight * 0.55));
}
// Ajusta el tamaño del texto para que quepa. Primero se escriben todos los tamaños,
// luego se mide todo de una vez y al final se corrige: un solo cálculo de diseño en vez de uno por línea.
function fitAll() {
  const mm = mainMax();
  const els = $$('.fit', disp);
  const mx = els.map(el => {
    let max = el.dataset.max === 'M' ? mm : +el.dataset.max;
    if (el.classList.contains('big') || (el.classList.contains('main') && el.dataset.max !== 'M')) max = Math.min(max, mm);
    if ((land || tight) && el.classList.contains('expr')) max = Math.min(max, land ? 18 : 20);
    el.style.fontSize = max + 'px';
    return max;
  });
  const dims = els.map(el => [el.clientWidth, el.scrollWidth]);
  els.forEach((el, i) => {
    const [w, sw] = dims[i];
    if (sw > w + 1) el.style.fontSize = Math.max(14, Math.floor(mx[i] * w / sw * 0.98)) + 'px';
    if (el.classList.contains('expr')) el.scrollLeft = 1e6;
  });
  // Alto: si el contenido no cabe, se reducen las cifras grandes y valores de campo. La pantalla nunca hace scroll.
  const big = els.filter(el => el.classList.contains('main') || el.classList.contains('big'));
  const vals = els.filter(el => el.classList.contains('val'));
  for (let it = 0; it < 4; it++) {
    const over = disp.scrollHeight - disp.clientHeight;
    if (over <= 0) break;
    const pool = it < 2 ? big : [...big, ...vals];
    const hs = pool.reduce((s, el) => s + el.offsetHeight, 0);
    if (!hs) break;
    const f = Math.max(0.4, (hs - over - 1) / hs);
    let ch = false;
    pool.forEach(el => {
      const minFs = el.classList.contains('val') ? 16 : 20;
      const fs = parseFloat(el.style.fontSize), n = Math.max(minFs, Math.floor(fs * f));
      if (n < fs) { el.style.fontSize = n + 'px'; ch = true; }
    });
    if (!ch) break;
  }
}
let rzT = 0;
// iOS corrige el alto de la app instalada un momento después de abrirla: se vuelve a medir
const relayout = () => { lastLay = ''; metrics = null; render(); };
window.addEventListener('resize', () => { cancelAnimationFrame(rzT); rzT = requestAnimationFrame(relayout); });
if (window.visualViewport) visualViewport.addEventListener('resize', () => { cancelAnimationFrame(rzT); rzT = requestAnimationFrame(relayout); });
window.addEventListener('pageshow', () => { relayout(); setTimeout(relayout, 600); setTimeout(relayout, 1500); });
window.addEventListener('orientationchange', () => setTimeout(relayout, 250));

/* ================= Interacción en la pantalla ================= */
function onUi(ev) {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const md = S.mode, v = V[md];
  if (!v.click) return;
  hap();
  v.click(b.dataset.act, b, S.m[md], ev);
  after();
}
disp.addEventListener('click', onUi);
strip.addEventListener('click', onUi);
disp.addEventListener('change', ev => { const v = V[S.mode]; if (v.change) { v.change(ev, S.m[S.mode]); after(); } });
// Deslizar para borrar y pulsación prolongada para copiar/pegar
let ps = null, lpT = 0;
disp.addEventListener('pointerdown', ev => {
  if (ev.target.closest('button,input,label')) { ps = null; return; }
  ps = { x: ev.clientX, y: ev.clientY, moved: false, long: false };
  clearTimeout(lpT);
  lpT = setTimeout(() => { if (ps && !ps.moved) { ps.long = true; hap(); showPop(ps.x, ps.y); } }, 480);
});
disp.addEventListener('pointermove', ev => {
  if (!ps) return;
  if (Math.hypot(ev.clientX - ps.x, ev.clientY - ps.y) > 10) { ps.moved = true; clearTimeout(lpT); }
});
const endPtr = ev => {
  clearTimeout(lpT);
  if (!ps) return;
  const dx = ev.clientX - ps.x, dy = ev.clientY - ps.y;
  if (!ps.long && ev.type === 'pointerup' && Math.abs(dx) > 36 && Math.abs(dy) < 40 && act()) press('back');
  ps = null;
};
disp.addEventListener('pointerup', endPtr);
disp.addEventListener('pointercancel', endPtr);
disp.addEventListener('contextmenu', ev => ev.preventDefault());

const pop = $('#pop');
function showPop(x, y) {
  pop.hidden = false;
  const w = pop.offsetWidth;
  pop.style.left = Math.min(innerWidth - w - 8, Math.max(8, x - w / 2)) + 'px';
  pop.style.top = Math.max(8, y - 60) + 'px';
}
function hidePop() { pop.hidden = true; }
pop.addEventListener('click', ev => {
  const b = ev.target.closest('[data-pop]');
  if (!b) return;
  hidePop();
  if (b.dataset.pop === 'copy') copyText(CP);
  else if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(pasteText).catch(() => toast('No se pudo leer el portapapeles'));
  else toast('Usa ⌘V o Ctrl+V para pegar');
});
document.addEventListener('pointerdown', ev => { if (!pop.hidden && !pop.contains(ev.target)) hidePop(); }, true);

function copyText(t) {
  if (!t || t === '—') { toast('Nada que copiar'); return; }
  const ok = () => toast('Copiado');
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.cssText = 'position:fixed;opacity:0;left:-999px';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); ok(); } catch { toast('No se pudo copiar'); }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fallback);
  else fallback();
}
function parseLoose(txt) {
  let s = String(txt).trim().replace(/[−–]/g, '-').replace(/[^\d.,\-eE]/g, '');
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc >= 0) s = (DEC === ',' || !/^-?\d{1,3}(,\d{3})+$/.test(s)) ? s.replace(/,/g, '.') : s.replace(/,/g, '');
  else if (ld >= 0 && DEC === ',' && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
function pasteText(t) {
  const e = act();
  if (!e) { toast('No hay un campo numérico activo'); return; }
  if (S.mode === 'time') {
    const m = String(t).trim().match(/^(-?)(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
    if (m) { e.setNum(`${m[1]}${m[2]}h${m[3]}m${m[4] ? m[4] + 's' : ''}`); after(); return; }
  }
  const n = parseLoose(t);
  if (n == null) { toast('El portapapeles no contiene un número'); return; }
  e.setNum(String(clean(n)));
  after();
}
document.addEventListener('paste', ev => {
  if (ev.target.closest && ev.target.closest('input')) return;
  const t = ev.clipboardData && ev.clipboardData.getData('text');
  if (t) { ev.preventDefault(); pasteText(t); }
});

/* ================= Hojas emergentes ================= */
const bd = $('#sheet-bd');
let sheetOn = null, lastFocus = null;
function openSheet(html, handlers, cls = '') {
  hidePop();
  lastFocus = document.activeElement;
  bd.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  bd.hidden = false;
  sheetOn = handlers || {};
  requestAnimationFrame(() => requestAnimationFrame(() => bd.classList.add('open')));
  const f = bd.querySelector('.sheet button, .sheet input');
  if (f && matchMedia('(hover: hover)').matches) setTimeout(() => f.focus(), 60);
}
function sheetHTML(html) { const s = bd.querySelector('.sheet'); if (s) { const st = s.querySelector('.sh-body'); const y = st ? st.scrollTop : 0; s.innerHTML = '<div class="grab"></div>' + html; const nb = s.querySelector('.sh-body'); if (nb) nb.scrollTop = y; } }
function closeSheet() {
  bd.classList.remove('open');
  sheetOn = null;
  setTimeout(() => { if (!bd.classList.contains('open')) { bd.hidden = true; bd.innerHTML = ''; } }, 280);
  if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch {}
}
bd.addEventListener('click', ev => {
  if (ev.target === bd) { closeSheet(); return; }
  const b = ev.target.closest('[data-s]');
  if (!b) return;
  if (b.dataset.s === 'close') { closeSheet(); return; }
  if (sheetOn && sheetOn.click) sheetOn.click(b.dataset.s, b, ev);
});
bd.addEventListener('input', ev => { if (sheetOn && sheetOn.input) sheetOn.input(ev); });
bd.addEventListener('change', ev => { if (sheetOn && sheetOn.change) sheetOn.change(ev); });
// Deslizar hacia abajo para cerrar
let sy = null;
bd.addEventListener('touchstart', ev => { if (ev.target.closest('.grab, .sh-h')) sy = ev.touches[0].clientY; }, { passive: true });
bd.addEventListener('touchend', ev => { if (sy != null && ev.changedTouches[0].clientY - sy > 60) closeSheet(); sy = null; }, { passive: true });

const closeBtn = `<button class="ibtn sm" data-s="close" aria-label="Cerrar">${IC.close}</button>`;
function pickSheet(title, items, sel, onPick, search) {
  const rows = items.map(it => `<button class="row prow" data-s="p:${esc(it.id)}" data-q="${esc(norm(it.n + ' ' + it.id + ' ' + (it.s || '')))}"><span class="mn">${esc(it.n)}</span>${it.s && it.s !== it.n ? `<span class="ms">${esc(it.s)}</span>` : ''}${it.id === sel ? `<span class="ck">${IC.check}</span>` : ''}</button>`).join('');
  openSheet(`<div class="sh-h"><span>${esc(title)}</span>${closeBtn}</div>${search ? '<div class="srch"><input type="search" placeholder="Buscar" aria-label="Buscar" autocomplete="off" autocorrect="off" spellcheck="false"></div>' : ''}<div class="sh-body">${rows}</div>`, {
    click(a) { if (a.startsWith('p:')) { closeSheet(); onPick(a.slice(2)); } },
    input(ev) { const q = norm(ev.target.value.trim()); for (const r of bd.querySelectorAll('.prow')) r.hidden = !!q && !r.dataset.q.includes(q); }
  }, search ? 'tall' : '');
  const cur = bd.querySelector('.prow .ck');
  if (cur) setTimeout(() => cur.closest('.prow').scrollIntoView({ block: 'center' }), 30);
}

function modeSheet() {
  const draw = () => {
    const favs = S.fav.filter(x => MODES[x]), rest = ORDER.filter(x => !favs.includes(x));
    const row = id => `<div class="mrow"><button class="row" data-s="mode:${id}" aria-current="${id === S.mode}"><span class="mi">${MODES[id].i}</span><span class="mn">${MODES[id].n}</span>${id === S.mode ? `<span class="ck">${IC.check}</span>` : ''}</button><button class="star${favs.includes(id) ? ' on' : ''}" data-s="fav:${id}" aria-pressed="${favs.includes(id)}" aria-label="Favorito: ${MODES[id].n}">${IC.star}</button></div>`;
    const list = (favs.length ? '<div class="sec">Favoritos</div>' + favs.map(row).join('') : '') + (rest.length ? `<div class="sec">${favs.length ? 'Otros' : 'Modos'}</div>` + rest.map(row).join('') : '');
    const th = [['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([v, l]) => `<button data-s="theme:${v}" class="${S.theme === v ? 'on' : ''}" aria-pressed="${S.theme === v}">${l}</button>`).join('');
    return `<div class="sh-body">${list}</div><div class="sh-foot"><span>Apariencia</span><div class="seg sm">${th}</div></div>`;
  };
  openSheet(draw(), {
    click(a) {
      const [k, v] = a.split(':');
      if (k === 'mode') { closeSheet(); setMode(v); return; }
      if (k === 'fav') { S.fav = S.fav.includes(v) ? S.fav.filter(x => x !== v) : [...S.fav, v]; }
      if (k === 'theme') { S.theme = v; applyTheme(); }
      hap(); save(); sheetHTML(draw());
    }
  });
}

let hf = 'all', clr = false, clrT = 0;
const DTF = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function histSheet() {
  clr = false;
  const draw = () => {
    const modes = ORDER.filter(id => H.some(h => h.m === id));
    if (hf !== 'all' && !modes.includes(hf)) hf = 'all';
    const items = H.filter(h => hf === 'all' || h.m === hf);
    const chips = modes.length > 1 ? `<div class="chips scroll">${['all', ...modes].map(id => `<button class="chip${hf === id ? ' on' : ''}" data-s="f:${id}" aria-pressed="${hf === id}">${id === 'all' ? 'Todo' : MODES[id].n}</button>`).join('')}</div>` : '';
    const list = items.length ? `<ul class="hlist">${items.map(h => `<li><div class="hact"><button class="ibtn sm" data-s="c:${h.id}" aria-label="Copiar resultado">${IC.copy}</button><button class="ibtn sm" data-s="d:${h.id}" aria-label="Eliminar registro">${IC.trash}</button></div><button class="hmain" data-s="r:${h.id}" aria-label="Recuperar: ${esc(h.x)} igual a ${esc(h.r)}"><span class="hmeta">${esc((MODES[h.m] || MODES.basic).n)} · ${esc(DTF.format(new Date(h.ts)))}</span><span class="hx">${esc(h.x)}</span><span class="hr">${esc(h.r)}</span></button></li>`).join('')}</ul>` : '<p class="empty">Sin operaciones</p>';
    return `<div class="sh-h"><span>Historial</span><div class="hh">${H.length ? `<button class="txt" data-s="clear">${clr ? 'Confirmar borrado' : 'Borrar todo'}</button>` : ''}${closeBtn}</div></div>${chips}<div class="sh-body">${list}</div>`;
  };
  openSheet(draw(), {
    click(a) {
      const [k, id] = [a.slice(0, a.indexOf(':') < 0 ? a.length : a.indexOf(':')), a.slice(a.indexOf(':') + 1)];
      const h = H.find(x => x.id === id);
      if (k === 'f') hf = id;
      else if (k === 'c' && h) { copyText(h.r); return; }
      else if (k === 'd' && h) { H = H.filter(x => x !== h); store.set('calc.hist', H); }
      else if (k === 'r' && h) {
        if (h.snap && S.m[h.m]) { S.m[h.m] = { ...DEF().m[h.m], ...JSON.parse(JSON.stringify(h.snap)) }; hyd(); }
        closeSheet(); setMode(h.m); return;
      }
      else if (k === 'clear') {
        if (!clr) { clr = true; clearTimeout(clrT); clrT = setTimeout(() => { clr = false; if (sheetOn) sheetHTML(draw()); }, 3000); }
        else { H = []; store.set('calc.hist', H); clr = false; toast('Historial borrado'); }
      }
      sheetHTML(draw());
    }
  }, H.length > 3 ? 'tall' : '');
}

function rateSheet() {
  const m = S.m.cur, key = m.from + '>' + m.to, man = (m.manual || {})[key];
  const r = rate(m.from, m.to);
  const mk = R && R.rates && R.rates[m.from] && R.rates[m.to] ? R.rates[m.to] / R.rates[m.from] : null;
  let note;
  if (R) {
    note = `Tipo de mercado de ${esc(R.src)}, actualizado el ${esc(DTF.format(new Date(R.t)))} (${relAge(Date.now() - R.t)}). Consultado ${esc(DTF.format(new Date(R.f)))}.`;
    if (rState === 'error') note += ' Sin conexión: se muestra el último tipo disponible.';
  } else note = rState === 'loading' ? 'Obteniendo tipos de cambio…' : 'Aún no hay tipos de cambio descargados. Conéctate a internet o define un tipo manual.';
  const draw = () => `<div class="sh-h"><span>Tipo de cambio</span>${closeBtn}</div><div class="pad">
    <div class="rline"><span>1 ${esc(m.from)} =</span><input id="mr" inputmode="decimal" autocomplete="off" aria-label="Tipo de cambio manual" value="${man ? esc(fmtRate(man)) : ''}" placeholder="${mk ? esc(fmtRate(mk)) : 'Tipo manual'}"><span>${esc(m.to)}</span></div>
    <div class="btns"><button class="btn op" data-s="set">Usar tipo manual</button>${man ? '<button class="btn" data-s="unset">Usar tipo de mercado</button>' : ''}<button class="btn" data-s="refresh">Actualizar</button></div>
    <p class="note">${r && r.man ? 'Se está usando un tipo manual para este par de monedas. ' : ''}${note}</p></div>`;
  openSheet(draw(), {
    click(a) {
      if (a === 'set') {
        const v = parseLoose($('#mr').value);
        if (!(v > 0)) { toast('Escribe un tipo de cambio válido'); return; }
        m.manual = { ...m.manual, [key]: v };
        delete m.manual[m.to + '>' + m.from];
        closeSheet(); after();
      } else if (a === 'unset') {
        m.manual = { ...m.manual }; delete m.manual[key]; delete m.manual[m.to + '>' + m.from];
        closeSheet(); after();
      } else if (a === 'refresh') { closeSheet(); fetchRates(true); }
    }
  });
}

function holSheet() {
  const m = S.m.date;
  const yr = fromDn(dn(m.sub === 'diff' ? m.a : m.base)).getUTCFullYear();
  const draw = () => {
    const list = m.hol.slice().sort();
    return `<div class="sh-h"><span>Días festivos</span>${closeBtn}</div><div class="pad">
      <div class="rline"><input type="date" id="hd" value="${todayIso()}" aria-label="Fecha del festivo"><button class="btn op" data-s="add">Agregar</button></div>
      <div class="btns"><button class="btn" data-s="mx">Festivos oficiales de México ${yr}</button>${list.length ? '<button class="btn" data-s="clr">Quitar todos</button>' : ''}</div>
      <p class="note">Se excluyen al contar días laborables.</p></div>
      <div class="sh-body">${list.map(h => `<div class="row prow"><span class="mn">${esc(fdateLong(dn(h)))}</span><button class="ibtn sm" data-s="del:${h}" aria-label="Quitar festivo">${IC.close}</button></div>`).join('')}</div>`;
  };
  openSheet(draw(), {
    click(a) {
      if (a === 'add') { const v = $('#hd').value; if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !m.hol.includes(v)) m.hol = [...m.hol, v]; }
      else if (a === 'mx') { m.hol = [...new Set([...m.hol, ...mxHolidays(yr)])]; }
      else if (a === 'clr') m.hol = [];
      else if (a.startsWith('del:')) m.hol = m.hol.filter(x => x !== a.slice(4));
      save(); render(); sheetHTML(draw());
    }
  });
}

/* ================= Modo, tema, mensajes, háptica ================= */
function setMode(id) {
  if (!MODES[id]) return;
  if (id !== S.mode) enter = true;
  S.mode = id;
  if (id === 'cur') fetchRates();
  lastLay = '';
  after();
}
function applyTheme() {
  if (S.theme === 'auto') delete root.dataset.theme; else root.dataset.theme = S.theme;
  const light = S.theme === 'light' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  $('meta[name=theme-color]').content = light ? '#FFFFFF' : '#000000';
}
try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme); } catch {}
let tT = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(tT);
  tT = setTimeout(() => t.classList.remove('show'), 2300);
}
const hap = (() => {
  try {
    const l = document.createElement('label');
    l.setAttribute('aria-hidden', 'true');
    l.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    const i = document.createElement('input');
    i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    l.appendChild(i); document.body.appendChild(l);
    const vib = typeof navigator.vibrate === 'function';
    return () => { try { if (vib) navigator.vibrate(6); else l.click(); } catch {} };
  } catch { return () => {}; }
})();

$('#hist-btn').innerHTML = IC.hist;
$('#mode-chev').innerHTML = IC.chev;
$('#hist-btn').addEventListener('click', () => { hap(); histSheet(); });
$('#mode-btn').addEventListener('click', () => { hap(); modeSheet(); });

/* ================= Teclado físico ================= */
const SCIKEY = { '(': '(', ')': ')', '^': 'pow', '!': 'fact' };
function flash(k, sel = 'data-k') {
  const b = document.querySelector(`[${sel}="${CSS.escape(k)}"]`);
  if (b) { b.classList.add('pr'); setTimeout(() => b.classList.remove('pr'), 110); }
}
function cycleField(dir) {
  const md = S.mode, m = S.m[md];
  if (md === 'iva' || md === 'pct') { V[md].click('fld', { dataset: { i: String(m.act ? 0 : 1) } }, m); after(); return true; }
  if (md === 'units' || md === 'cur') { V[md].click('row', { dataset: { i: String(m.act ? 0 : 1) } }, m); after(); return true; }
  return false;
}
window.addEventListener('keydown', ev => {
  if (ev.target.closest && ev.target.closest('input, textarea')) { if (ev.key === 'Escape') closeSheet(); return; }
  if (!bd.hidden) { if (ev.key === 'Escape') closeSheet(); return; }
  if (ev.altKey && /^Digit[1-8]$/.test(ev.code)) { setMode(ORDER[+ev.code.slice(5) - 1]); ev.preventDefault(); return; }
  if (ev.metaKey || ev.ctrlKey) { if (ev.key.toLowerCase() === 'c' && !String(getSelection())) { copyText(CP); ev.preventDefault(); } return; }
  const k = ev.key;
  let x = null;
  if (/^[0-9]$/.test(k)) x = k;
  else if (k === '.' || k === ',') x = 'dot';
  else if (k.length === 1 && '+-*/'.includes(k)) x = k;
  else if (k === 'x' || k === 'X' || k === '×') x = '*';
  else if (k === '÷') x = '/';
  else if (k === 'Enter' || k === '=') x = '=';
  else if (k === 'Backspace') x = 'back';
  else if (k === 'Escape' || k === 'Delete' || k === 'Clear') x = 'ac';
  else if (k === '%') x = 'pct';
  else if (k === 'Tab' || k === 'ArrowDown' || k === 'ArrowUp') { if (cycleField()) ev.preventDefault(); return; }
  else if (S.mode === 'time' && 'dhms'.includes(k) && k.length === 1) { S.m.time.e.unit(k); after(); ev.preventDefault(); return; }
  else if (sciOn() && SCIKEY[k]) { sciPress(SCIKEY[k]); flash(SCIKEY[k], 'data-s'); after(); ev.preventDefault(); return; }
  if (x) {
    ev.preventDefault();
    const b = keysEl.querySelector(`[data-k="${CSS.escape(x)}"]`);
    if (b && b.disabled) return;
    press(x); flash(x);
  }
});

/* ================= Arranque ================= */
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
window.addEventListener('pagehide', () => save(true));
window.addEventListener('online', () => { if (S.mode === 'cur') fetchRates(true); });
applyTheme();
if (S.mode === 'cur') fetchRates();
try { render(); } catch { S = DEF(); hyd(); save(true); render(); }
requestAnimationFrame(() => { lastLay = ''; render(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // Si llega una versión nueva mientras la app está abierta, se recarga una vez para usarla ya
  const hadCtl = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}

// Exposición mínima para pruebas automatizadas
window.__calc = { evaluate, Entry, fmtDur, ivaCalc, uconv, ymd, dn, addMonths, PCT, S: () => S };
})();
