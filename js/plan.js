/* Plan mensual de grind y estudio · TryingPoker
   Lógica compartida por plan-mensual.html (se guarda en el navegador) y players/ (se guarda online).
   Uso: PlanMensual.montar({ cargar(clave), guardarDia(clave, dia, fila|null), guardarMes(clave, dias), cfg, onCfg(cfg)|null })
   clave = "AAAA-MM"; dias = { "1": { g:true, m:1000, e:90, q:"…", s:"…" }, … } con e en minutos. */
(function () {
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DS = ['do','lu','ma','mi','ju','vi','sá'];
const DEF = { limite: 'PLO100 online / sin zoom', objManos: 30000, grindH: 3, estudioMin: 90, manosSesion: 1000 };
const $ = (id) => document.getElementById(id);

const miles = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const hm = (min) => { min = Math.round(min); return Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0'); };
const hTxt = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return [h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' ') || '0 min'; };
const horas = (h) => String(h).replace('.', ',') + ' h';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// "1:30", "1h30", "90", "90 min", "1,5", "2 h" -> minutos
function parseMin(s) {
  s = String(s).trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  let m;
  if ((m = s.match(/^(\d+)\s*(?::|h|hs|')\s*(\d{1,2})?\s*(?:m|min|mins)?$/))) return +m[1] * 60 + (+m[2] || 0);
  if ((m = s.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutos)$/))) return Math.round(+m[1]);
  if ((m = s.match(/^(\d+(?:\.\d+)?)\s*(h|hs|horas?)?$/))) { const v = +m[1]; return (m[2] || v <= 12) ? Math.round(v * 60) : Math.round(v); }
  return null;
}
// "1.000", "1000", "1,2k" -> manos
function parseManos(s) {
  s = String(s).trim().toLowerCase().replace(/\s/g, '');
  if (!s) return null;
  let m;
  if ((m = s.match(/^(\d+(?:[.,]\d+)?)k$/))) return Math.round(parseFloat(m[1].replace(',', '.')) * 1000);
  s = s.replace(/[.,]/g, '');
  return /^\d+$/.test(s) ? parseInt(s, 10) : null;
}
// totales de un mes (también los usa el panel de Toni)
function resumen(dias, c, N) {
  c = { ...DEF, ...(c || {}) };
  let manos = 0, grind = 0, est = 0, diasObj = 0, conEst = 0;
  for (const k in dias || {}) {
    const r = dias[k]; if (!r || +k > N) continue;
    if (r.m) manos += r.m; if (r.g) grind++;
    if (r.e) { est += r.e; conEst++; if (r.e >= c.estudioMin) diasObj++; }
  }
  return { manos, grind, est, dias: diasObj, conEst };
}

let F = null, cfg = { ...DEF }, listo = false;
const hoy = new Date();
let anio = hoy.getFullYear(), mes = hoy.getMonth(), datos = {}, token = 0;
const clave = () => `${anio}-${String(mes + 1).padStart(2, '0')}`;
const nDias = () => new Date(anio, mes + 1, 0).getDate();

// ----- aviso de guardado -----
let tG;
function estado(txt, tipo) {
  const g = $('guardado'); if (!g) return;
  g.textContent = txt; g.dataset.t = tipo || ''; g.classList.add('on'); clearTimeout(tG);
  if (tipo !== 'err' && tipo !== 'pend') tG = setTimeout(() => g.classList.remove('on'), 1600);
}

// ----- guardado por día, con espera corta mientras se escribe -----
const pend = new Map(); let enVuelo = 0;
function programar(d) {
  const k = clave(), id = k + '|' + d;
  clearTimeout(pend.get(id)?.t);
  pend.set(id, { k, d, t: setTimeout(() => enviar(id), 700) });
  estado('Guardando…', 'pend');
}
function enviar(id) {
  const p = pend.get(id); if (!p) return Promise.resolve();
  clearTimeout(p.t); pend.delete(id);
  const r = p.k === clave() ? datos[p.d] : undefined;
  enVuelo++;
  return Promise.resolve(F.guardarDia(p.k, String(p.d), r ? { ...r } : null))
    .then(() => { if (--enVuelo === 0 && !pend.size) estado('Guardado'); })
    .catch(() => { enVuelo--; estado('No se pudo guardar. Revisa la conexión e inténtalo otra vez.', 'err'); });
}
function flush() { return Promise.all([...pend.keys()].map(enviar)); }
addEventListener('pagehide', () => { if (F) flush(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && F) flush(); });

// ----- periodo -----
function opcionesAnio() {
  const ys = []; for (let y = Math.min(anio, hoy.getFullYear()) - 1; y <= Math.max(anio, hoy.getFullYear()) + 1; y++) ys.push(y);
  $('anio').innerHTML = ys.map((y) => `<option${y === anio ? ' selected' : ''}>${y}</option>`).join('');
}
async function irA(a, m) {
  if (m < 0) { a--; m = 11; } if (m > 11) { a++; m = 0; }
  await flush();
  anio = a; mes = m; $('mes').value = mes; opcionesAnio();
  const t = ++token, tb = $('filas');
  datos = {}; pintar(); tb.inert = true;
  let d = {};
  try { d = (await F.cargar(clave())) || {}; } catch (e) { if (t === token) estado('No se pudo cargar el mes. Recarga la página.', 'err'); }
  if (t !== token) return;
  datos = d; tb.inert = false; pintar();
}

// ----- tabla -----
function pintar() {
  const N = nDias(), esHoy = anio === hoy.getFullYear() && mes === hoy.getMonth();
  $('filas').innerHTML = Array.from({ length: N }, (_, i) => {
    const d = i + 1, r = datos[d] || {}, wd = new Date(anio, mes, d).getDay();
    const cls = [wd === 0 || wd === 6 ? 'finde' : '', esHoy && d === hoy.getDate() ? 'hoy' : ''].filter(Boolean).join(' ');
    return `<tr data-d="${d}"${cls ? ` class="${cls}"` : ''}>
      <td><div class="dia">${d}<span>${DS[wd]}</span></div></td>
      <td><button class="g" type="button" aria-pressed="${!!r.g}" aria-label="Día ${d}: grind hecho"><i></i></button></td>
      <td><input class="n" data-k="m" inputmode="numeric" autocomplete="off" placeholder="Manos" aria-label="Día ${d}: manos" value="${r.m != null ? miles(r.m) : ''}"></td>
      <td><input class="n${r.e >= cfg.estudioMin ? ' ok' : ''}" data-k="e" autocomplete="off" placeholder="Estudio 0:00" aria-label="Día ${d}: estudio en horas y minutos" value="${r.e != null ? hm(r.e) : ''}"></td>
      <td><input data-k="q" autocomplete="off" placeholder="Qué estudié" aria-label="Día ${d}: qué estudié" maxlength="200" value="${esc(r.q || '')}"></td>
      <td><input data-k="s" autocomplete="off" placeholder="Sensaciones de la sesión" aria-label="Día ${d}: sensaciones de la sesión" maxlength="200" value="${esc(r.s || '')}"></td>
    </tr>`;
  }).join('');
  pintarCfg(); totales();
}

function pintarCfg() {
  $('limite').textContent = cfg.limite;
  $('rObj').textContent = miles(cfg.objManos);
  $('rGrindH').textContent = horas(cfg.grindH);
  $('rEstH').textContent = hTxt(cfg.estudioMin);
  $('thGrind').textContent = 'Grind ' + horas(cfg.grindH);
  $('ref').textContent = `Referencia: ${miles(cfg.manosSesion)} manos por sesión`;
  $('rDiasTag').textContent = `Días con ${hTxt(cfg.estudioMin)} de estudio`;
}

function totales() {
  const N = nDias(), t = resumen(datos, cfg, N), { manos, grind, est, dias, conEst } = t, obj = cfg.objManos;
  $('rManos').textContent = miles(manos);
  $('rManos').classList.toggle('ok', manos >= obj);
  const b = $('rBarra'); b.style.width = Math.min(100, obj ? manos / obj * 100 : 0) + '%'; b.classList.toggle('ok', manos >= obj);

  // ritmo según el día del mes que se está mirando
  const ini = new Date(anio, mes, 1), fin = new Date(anio, mes, N, 23, 59);
  let ritmo;
  if (manos >= obj) ritmo = `<b>Objetivo cumplido.</b> ${miles(manos - obj)} manos por encima.`;
  else if (hoy > fin) ritmo = `Cerraste el mes a <b>${miles(obj - manos)} manos</b> del objetivo.`;
  else if (hoy < ini) ritmo = `Para llegar necesitas <b>${miles(Math.ceil(obj / N))} manos al día</b>.`;
  else {
    const quedan = N - hoy.getDate() + 1, faltan = obj - manos;
    const dif = manos - obj * (hoy.getDate() - 1) / N;
    ritmo = `Te faltan <b>${miles(faltan)} manos</b>: unas <b>${miles(Math.ceil(faltan / quedan))} al día</b> en los ${quedan} días que quedan` + (Math.abs(dif) >= 1 ? (dif > 0 ? `. Vas ${miles(dif)} por delante del ritmo.` : `. Vas ${miles(-dif)} por detrás del ritmo.`) : '.');
  }
  $('rRitmo').innerHTML = ritmo;

  $('rGrind').innerHTML = `${grind}<small>de ${N} días</small>`;
  $('rGrindTxt').innerHTML = grind ? `Unas <b>${horas(+(grind * cfg.grindH).toFixed(1))}</b> de grind marcadas.` : 'Marca la casilla cada día que hagas tus horas.';
  $('rEst').innerHTML = `${hm(est)}<small>h</small>`;
  $('rEstTxt').innerHTML = `Objetivo del mes: <b>${hm(cfg.estudioMin * N)} h</b>.`;
  $('rDias').innerHTML = `${dias}<small>de ${N}</small>`;
  $('rDias').classList.toggle('ok', dias === N);
  $('rDiasTxt').innerHTML = conEst ? `Estudiaste <b>${conEst} ${conEst === 1 ? 'día' : 'días'}</b>; ${dias} llegaron al objetivo.` : 'Apunta el tiempo de estudio de cada día.';

  $('fGrind').textContent = grind;
  $('fManos').textContent = miles(manos);
  $('fEst').textContent = hm(est);
  $('fDias').textContent = `Días con ${hTxt(cfg.estudioMin)}: ${dias}`;
}

function fila(d) { return datos[d] || (datos[d] = {}); }
function limpiar(d) { const r = datos[d]; if (r && !r.g && r.m == null && r.e == null && !r.q && !r.s) delete datos[d]; }

function leer(inp, normalizar) {
  const d = +inp.closest('tr').dataset.d, k = inp.dataset.k, v = inp.value, r = fila(d);
  if (k === 'm' || k === 'e') {
    const n = k === 'm' ? parseManos(v) : parseMin(v);
    inp.setAttribute('aria-invalid', v.trim() && n == null ? 'true' : 'false');
    if (n == null) delete r[k]; else r[k] = n;
    if (k === 'e') inp.classList.toggle('ok', n != null && n >= cfg.estudioMin);
    if (normalizar && n != null) inp.value = k === 'm' ? miles(n) : hm(n);
  } else {
    if (v.trim()) r[k] = v; else delete r[k];
  }
  limpiar(d); totales(); programar(d);
}

// ----- avisos con deshacer -----
let tToast, deshacer = null;
function aviso(txt, fn) {
  $('toastTxt').textContent = txt; deshacer = fn;
  $('toastBtn').hidden = !fn;
  $('toast').classList.add('on'); clearTimeout(tToast); tToast = setTimeout(() => $('toast').classList.remove('on'), 6000);
}

// ----- Excel (.xlsx hecho a mano: zip sin comprimir) con la identidad de TryingPoker -----
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (~c) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), partes = [], central = []; let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), d = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(d);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x800, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, nm.length, true);
    partes.push(new Uint8Array(lh.buffer), nm, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + d.length;
  }
  const cd = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cd, true); e.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// colores y medidas de la hoja (manual de marca)
const C = { negro: '0B0B0B', naranja: 'F7961A', naranjaO: 'E0690A', verde: '2E9E44', hueso: 'F5F2EC', gris: '6F6B64', rejilla: 'D6D2CA', blanco: 'FFFFFF' };
// La hoja va en blanco para imprimir; solo la cabecera es negra (el logo no va sobre fondo claro).
const COLS = [6, 5, 12, 12, 14, 42, 42]; // A–G, en caracteres
const colPx = (w) => Math.floor(w * 7 + 5);
const BANNER_W = COLS.reduce((a, w) => a + colPx(w), 0), BANNER_H = 150;

// Cabecera en imagen: logo + título en Anton (las fuentes de la web no viajan dentro de un .xlsx)
async function cabecera(sub) {
  if (typeof document === 'undefined' || !document.createElement || typeof HTMLCanvasElement === 'undefined') return null;
  try {
    if (document.fonts) {
      await Promise.race([
        Promise.all(['400 48px Anton', '700 20px "Barlow Condensed"', '600 15px "Barlow Condensed"'].map((f) => document.fonts.load(f))),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    }
    const W = BANNER_W, H = BANNER_H, k = 2, cv = document.createElement('canvas');
    cv.width = W * k; cv.height = H * k;
    const g = cv.getContext('2d'); g.scale(k, k);
    g.fillStyle = '#' + C.negro; g.fillRect(0, 0, W, H);
    let x = 26;
    const logo = document.querySelector('.cab img');
    if (logo && logo.complete && logo.naturalWidth) {
      const lh = H - 26, lw = lh * logo.naturalWidth / logo.naturalHeight;
      g.drawImage(logo, 20, 13, lw, lh); x = 20 + lw + 26;
    }
    const esp = (px) => { if ('letterSpacing' in g) g.letterSpacing = px; };
    // web, arriba a la derecha
    g.textBaseline = 'alphabetic'; g.textAlign = 'right'; esp('1.5px');
    g.font = '600 15px "Barlow Condensed", Arial, sans-serif'; g.fillStyle = '#' + C.gris;
    g.fillText('TRYINGPOKER.COM', W - 24, 40);
    g.textAlign = 'left';
    // antetítulo
    esp('2.5px'); g.font = '700 14px "Barlow Condensed", Arial, sans-serif'; g.fillStyle = '#' + C.gris;
    g.fillText(cfg.limite.toUpperCase(), x, sub ? 40 : 52);
    // título: una sola palabra en naranja
    esp('0px');
    const a = 'PLAN MENSUAL DE ', b = 'GRIND', c = ' Y ESTUDIO', libre = W - x - 30;
    let t = 50; g.font = `400 ${t}px Anton, Impact, sans-serif`;
    while (t > 28 && g.measureText(a + b + c).width > libre) { t -= 2; g.font = `400 ${t}px Anton, Impact, sans-serif`; }
    const y = sub ? 98 : 112;
    g.fillStyle = '#' + C.hueso; g.fillText(a, x, y);
    const xb = x + g.measureText(a).width, wb = g.measureText(b).width;
    const gr = g.createLinearGradient(0, y - t * .8, 0, y); gr.addColorStop(0, '#FFB23E'); gr.addColorStop(1, '#E0690A');
    g.fillStyle = gr; g.fillText(b, xb, y);
    g.fillStyle = '#' + C.hueso; g.fillText(c, xb + wb, y);
    // player (el mes va en una celda editable, no en la imagen)
    if (sub) { esp('1.5px'); g.font = '700 21px "Barlow Condensed", Arial, sans-serif'; g.fillStyle = '#' + C.naranja; g.fillText(sub.toUpperCase(), x, 130); }
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch (e) { return null; }
}

async function libro() {
  const N = nDias(), x = (s) => esc(s), png = await cabecera(F.titulo);

  // ---- estilos: registro sin repetidos ----
  const fonts = [`<font><sz val="11"/><color rgb="FF${C.negro}"/><name val="Calibri"/><family val="2"/></font>`];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const fmts = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const reg = (arr, v) => { let i = arr.indexOf(v); if (i < 0) { arr.push(v); i = arr.length - 1; } return i; };
  const lado = (n, v) => v ? `<${n} style="${v[0]}"><color rgb="FF${v[1]}"/></${n}>` : `<${n}/>`;
  function st({ f = 'Barlow', sz = 10, c = C.negro, b = false, bg = null, bd = {}, fmt = 0, h, v = 'center', wrap = false, ind = 0 } = {}) {
    const fo = reg(fonts, `<font>${b ? '<b/>' : ''}<sz val="${sz}"/><color rgb="FF${c}"/><name val="${f}"/></font>`);
    const fi = bg ? reg(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${bg}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const bo = reg(borders, `<border>${lado('left', bd.l)}${lado('right', bd.r)}${lado('top', bd.t)}${lado('bottom', bd.b)}<diagonal/></border>`);
    const nf = typeof fmt === 'number' ? fmt : 164 + reg(fmts, fmt);
    const al = `<alignment${h ? ` horizontal="${h}"` : ''} vertical="${v}"${wrap ? ' wrapText="1"' : ''}${ind ? ` indent="${ind}"` : ''}/>`;
    return reg(xfs, `<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al}</xf>`);
  }
  const BC = 'Barlow Condensed', fondo = st();
  const sep = ['medium', C.blanco], naranja = ['medium', C.naranja], fina = ['thin', C.rejilla];
  const sEtq = (l) => st({ f: BC, sz: 9, c: C.gris, b: true, bg: C.hueso, bd: { t: naranja, l: l ? sep : null }, v: 'bottom', ind: 1 });
  const sVal = (l, c, fmt) => st({ f: 'Anton', sz: 22, c, bg: C.hueso, bd: { l: l ? sep : null }, h: 'left', ind: 1, fmt });
  const sCab = (h, ind) => st({ f: BC, sz: 10, c: C.naranja, b: true, bg: C.negro, bd: { b: naranja, l: ['thin', C.negro], r: ['thin', C.negro] }, h, ind });
  const sTot = (h, fmt) => st({ f: BC, sz: 12, c: C.negro, b: true, bg: C.naranja, h, fmt, ind: h === 'left' ? 1 : 0 });
  const sPie = st({ f: BC, sz: 9, c: C.gris, b: true, v: 'center' });

  const S = (r, v, s) => `<c r="${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const V = (r, v, s) => `<c r="${r}" s="${s}"><v>${v}</v></c>`;
  const Fo = (r, f, v, s, str) => `<c r="${r}" s="${s}"${str ? ' t="str"' : ''}><f>${x(f)}</f><v>${x(v)}</v></c>`;
  const E = (r, s) => `<c r="${r}" s="${s}"/>`;
  const fila = (n, ht, celdas) => `<row r="${n}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${celdas}</row>`;

  const D0 = 7, u = D0 + 30, t = u + 1, tt = resumen(datos, cfg, N), em = cfg.estudioMin;
  const MAY = MESES.map((m) => m.toUpperCase()), lista = '{' + MAY.map((m) => `"${m}"`).join(',') + '}';
  const serie = (Date.UTC(anio, mes, 1) - Date.UTC(1899, 11, 30)) / 864e5; // fecha de Excel del día 1
  const estTxt = (n) => `${Math.floor(em * n / 60)}:${String(em * n % 60).padStart(2, '0')}`;
  const rows = [];
  const vacias = (n, s, desde = 0) => 'ABCDEFG'.slice(desde).split('').map((l) => E(l + n, s)).join('');
  const sBanner = st({ f: 'Anton', sz: 20, c: C.naranja, bg: C.negro, bd: { b: ['thick', C.naranja] }, ind: 1 });
  rows.push(fila(1, BANNER_H * .75, (png ? E('A1', sBanner) : S('A1', 'TRYINGPOKER · PLAN MENSUAL DE GRIND Y ESTUDIO · ' + cap(MESES[mes]).toUpperCase() + ' ' + anio + (F.titulo ? ' · ' + F.titulo.toUpperCase() : ''), sBanner)) + vacias(1, sBanner, 1)));
  // mes y año editables: H2 = día 1 del mes, H3 = días que tiene (columna H oculta)
  const sMesEt = st({ f: BC, sz: 10, c: C.gris, b: true, h: 'right', ind: 1 });
  const sMes = st({ f: 'Anton', sz: 16, c: C.naranjaO, bg: C.hueso, bd: { b: naranja }, h: 'center' });
  const sAyuda = st({ f: BC, sz: 9, c: C.gris, b: true, h: 'left', ind: 1 });
  rows.push(fila(2, 30, S('A2', 'MES', sMesEt) + E('B2', sMesEt) + S('C2', MAY[mes], sMes) + E('D2', sMes) + V('E2', anio, sMes)
    + S('F2', 'Elige el mes y el año: los días y la semana se colocan solos.', sAyuda) + E('G2', sAyuda)
    + Fo('H2', `IFERROR(DATE($E$2,MATCH($C$2,${lista},0),1),DATE(YEAR(TODAY()),MONTH(TODAY()),1))`, serie, fondo)));
  // franja de resumen
  const tGr = `DÍAS DE GRIND (${horas(cfg.grindH).toUpperCase()}) · DE `, tEs = 'HORAS DE ESTUDIO · OBJETIVO ', tDi = `DÍAS CON ${hTxt(em).toUpperCase()} DE ESTUDIO · DE `;
  rows.push(fila(3, 20, S('A3', 'MANOS · OBJETIVO ' + miles(cfg.objManos), sEtq(false)) + E('B3', sEtq(false)) + E('C3', sEtq(false))
    + Fo('D3', `"${tGr}"&$H$3`, tGr + N, sEtq(true), true) + E('E3', sEtq(false))
    + Fo('F3', `"${tEs}"&INT(${em}*$H$3/60)&":"&TEXT(MOD(${em}*$H$3,60),"00")`, tEs + estTxt(N), sEtq(true), true)
    + Fo('G3', `"${tDi}"&$H$3`, tDi + N, sEtq(true), true)
    + Fo('H3', 'DAY(EOMONTH($H$2,0))', N, fondo)));
  rows.push(fila(4, 36, Fo('A4', `SUM(D${D0}:D${u})`, tt.manos, sVal(false, C.naranjaO, 3)) + E('B4', sVal(false, C.naranjaO, 3)) + E('C4', sVal(false, C.naranjaO, 3))
    + Fo('D4', `COUNTIF(C${D0}:C${u},"Sí")`, tt.grind, sVal(true, C.negro, 0)) + E('E4', sVal(false, C.negro, 0))
    + Fo('F4', `SUM(E${D0}:E${u})`, tt.est / 1440, sVal(true, C.negro, '[h]:mm'))
    + Fo('G4', `COUNTIF(E${D0}:E${u},">="&${em}/1440)`, tt.dias, sVal(true, C.negro, 0))));
  rows.push(fila(5, 12, vacias(5, fondo)));
  // tabla
  const cab = ['DÍA', '', 'GRIND ' + horas(cfg.grindH).toUpperCase(), 'MANOS', 'ESTUDIO (H:MIN)', 'QUÉ ESTUDIÉ', 'SENSACIONES DE LA SESIÓN'];
  rows.push(fila(6, 26, cab.map((v, i) => S('ABCDEFG'[i] + 6, v, sCab(i < 5 ? 'center' : 'left', i < 5 ? 0 : 1))).join('')));
  for (let d = 1; d <= 31; d++) {
    const dentro = d <= N, r = (dentro && datos[d]) || {}, n = D0 + d - 1, wd = new Date(anio, mes, d).getDay(), bg = null, bd = { b: fina, l: fina, r: fina };
    const sDia = st({ f: BC, sz: 12, b: true, bg, bd, h: 'center' });
    const sDs = st({ f: BC, sz: 9, c: C.gris, b: true, bg, bd, h: 'center' });
    const sG = st({ f: BC, sz: 11, c: C.verde, b: true, bg, bd, h: 'center' });
    const sM = st({ sz: 10, bg, bd, fmt: 3, h: 'right', ind: 1 });
    const sE = st({ sz: 10, bg, bd, fmt: '[h]:mm', h: 'center' });
    const sT = st({ sz: 10, bg, bd, wrap: true, ind: 1 });
    const lineas = Math.max(1, ...[r.q, r.s].map((v) => Math.ceil(String(v || '').length / 46)));
    rows.push(fila(n, Math.max(21, lineas * 13.5 + 7), Fo('A' + n, `IF(${d}<=$H$3,${d},"")`, dentro ? d : '', sDia, !dentro)
      + Fo('B' + n, `IF(A${n}="","",CHOOSE(WEEKDAY($H$2+A${n}-1),"DO","LU","MA","MI","JU","VI","SÁ"))`, dentro ? DS[wd].toUpperCase() : '', sDs, true)
      + (r.g ? S('C' + n, 'Sí', sG) : E('C' + n, sG))
      + (r.m != null ? V('D' + n, r.m, sM) : E('D' + n, sM))
      + (r.e != null ? V('E' + n, r.e / 1440, sE) : E('E' + n, sE))
      + (r.q ? S('F' + n, r.q, sT) : E('F' + n, sT)) + (r.s ? S('G' + n, r.s, sT) : E('G' + n, sT))));
  }
  // cierre del mes
  rows.push(fila(t, 28, S('A' + t, 'CIERRE DEL MES', sTot('left')) + E('B' + t, sTot('left'))
    + Fo('C' + t, `COUNTIF(C${D0}:C${u},"Sí")`, tt.grind, sTot('center'))
    + Fo('D' + t, `SUM(D${D0}:D${u})`, tt.manos, sTot('right', 3))
    + Fo('E' + t, `SUM(E${D0}:E${u})`, tt.est / 1440, sTot('center', '[h]:mm'))
    + Fo('F' + t, `"DÍAS CON ${hTxt(em).toUpperCase()} DE ESTUDIO: "&COUNTIF(E${D0}:E${u},">="&${em}/1440)`, `DÍAS CON ${hTxt(em).toUpperCase()} DE ESTUDIO: ${tt.dias}`, sTot('left'), true) + E('G' + t, sTot('left'))));
  rows.push(fila(t + 1, 10, vacias(t + 1, fondo)));
  rows.push(fila(t + 2, 18, S('A' + (t + 2), `TRYINGPOKER.COM  ·  REFERENCIA: ${miles(cfg.manosSesion)} MANOS POR SESIÓN`, sPie) + vacias(t + 2, sPie, 1)));

  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><tabColor rgb="FF${C.naranja}"/><pageSetUpPr fitToPage="1"/></sheetPr>
<sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="110" zoomScaleNormal="110"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="D${D0}" sqref="D${D0}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="16" customHeight="1"/>
<cols>${COLS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" style="${fondo}" customWidth="1"/>`).join('')}<col min="8" max="8" width="9" style="${fondo}" hidden="1" customWidth="1"/><col min="9" max="16384" width="9" style="${fondo}" customWidth="1"/></cols>
<sheetData>${rows.join('')}</sheetData>
<mergeCells count="12"><mergeCell ref="A1:G1"/><mergeCell ref="A3:C3"/><mergeCell ref="A4:C4"/><mergeCell ref="D3:E3"/><mergeCell ref="D4:E4"/><mergeCell ref="A6:B6"/><mergeCell ref="A${t}:B${t}"/><mergeCell ref="F${t}:G${t}"/><mergeCell ref="A${t + 2}:G${t + 2}"/><mergeCell ref="A2:B2"/><mergeCell ref="C2:D2"/><mergeCell ref="F2:G2"/></mergeCells>
<conditionalFormatting sqref="A${D0}:G${u}"><cfRule type="expression" dxfId="2" priority="1" stopIfTrue="1"><formula>$A${D0}=""</formula></cfRule><cfRule type="expression" dxfId="1" priority="2"><formula>WEEKDAY($H$2+$A${D0}-1,2)&gt;5</formula></cfRule></conditionalFormatting>
<conditionalFormatting sqref="E${D0}:E${u}"><cfRule type="cellIs" dxfId="0" priority="3" operator="greaterThanOrEqual"><formula>${em}/1440</formula></cfRule></conditionalFormatting>
<conditionalFormatting sqref="A4"><cfRule type="cellIs" dxfId="0" priority="4" operator="greaterThanOrEqual"><formula>${cfg.objManos}</formula></cfRule></conditionalFormatting>
<dataValidations count="3"><dataValidation type="list" allowBlank="0" showErrorMessage="1" errorTitle="Mes" error="Elige un mes de la lista." sqref="C2"><formula1>"${MAY.join(',')}"</formula1></dataValidation><dataValidation type="whole" allowBlank="0" showErrorMessage="1" errorTitle="Año" error="Escribe un año, por ejemplo 2027." sqref="E2"><formula1>2000</formula1><formula2>2100</formula2></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Grind" error="Escribe Sí o déjalo en blanco." sqref="C${D0}:C${u}"><formula1>"Sí"</formula1></dataValidation></dataValidations>
<printOptions horizontalCentered="1"/>
<pageMargins left="0.3" right="0.3" top="0.35" bottom="0.35" header="0.2" footer="0.2"/>
<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>
${png ? '<drawing r:id="rId1"/>' : ''}
</worksheet>`;

  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${x(f)}"/>`).join('')}</numFmts>` : ''}
<fonts count="${fonts.length}">${fonts.join('')}</fonts>
<fills count="${fills.length}">${fills.join('')}</fills>
<borders count="${borders.length}">${borders.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="3"><dxf><font><b/><color rgb="FF${C.verde}"/></font></dxf><dxf><fill><patternFill patternType="solid"><bgColor rgb="FF${C.hueso}"/></patternFill></fill></dxf><dxf><font><color rgb="FF${C.blanco}"/></font><fill><patternFill patternType="solid"><bgColor rgb="FF${C.blanco}"/></patternFill></fill></dxf></dxfs>
<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;

  const emu = (px) => Math.round(px * 9525);
  const dibujo = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${emu(BANNER_W)}" cy="${emu(BANNER_H)}"/>
<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="TryingPoker"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(BANNER_W)}" cy="${emu(BANNER_H)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>
</xdr:wsDr>`;
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = (items) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, tipo, dest]) => `<Relationship Id="${id}" Type="${tipo}" Target="${dest}"/>`).join('')}</Relationships>`;
  const nombreHoja = 'Plan mensual';
  const partes = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${png ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}</Types>` },
    { name: '_rels/.rels', data: rels([['rId1', REL + '/officeDocument', 'xl/workbook.xml']]) },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets><sheet name="${x(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: rels([['rId1', REL + '/worksheet', 'worksheets/sheet1.xml'], ['rId2', REL + '/styles', 'styles.xml']]) },
    { name: 'xl/worksheets/sheet1.xml', data: hoja },
    { name: 'xl/styles.xml', data: estilos }
  ];
  if (png) partes.push(
    { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: rels([['rId1', REL + '/drawing', '../drawings/drawing1.xml']]) },
    { name: 'xl/drawings/drawing1.xml', data: dibujo },
    { name: 'xl/drawings/_rels/drawing1.xml.rels', data: rels([['rId1', REL + '/image', '../media/cabecera.png']]) },
    { name: 'xl/media/cabecera.png', data: png }
  );
  return zip(partes);
}

// dentro del visor de Claude las descargas pasan por su capacidad "downloads"; en la web, descarga normal
const enClaude = typeof window.claude === 'object' && window.claude && typeof window.claude.use === 'function';
async function descargar() {
  const nombre = `TryingPoker-plan-${F.archivo ? F.archivo + '-' : ''}${clave()}.xlsx`;
  if (enClaude) {
    try {
      const dl = await window.claude.use('downloads');
      if (!dl) { aviso('Este visor no permite descargas: ábrelo en tryingpoker.com.'); return; }
      await dl.save({ filename: nombre, data: await libro() });
    } catch (e) { if (e && e.code !== 'declined') aviso('No se pudo descargar el Excel aquí.'); }
    return;
  }
  const url = URL.createObjectURL(await libro()), a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ----- eventos (una sola vez) -----
function enlazar() {
  $('mes').innerHTML = MESES.map((m, i) => `<option value="${i}">${cap(m)}</option>`).join('');
  const tb = $('filas');
  tb.addEventListener('input', (e) => { if (e.target.matches('input')) leer(e.target, false); });
  tb.addEventListener('change', (e) => { if (e.target.matches('input')) { leer(e.target, true); flush(); } });
  tb.addEventListener('click', (e) => {
    const b = e.target.closest('.g'); if (!b) return;
    const d = +b.closest('tr').dataset.d, r = fila(d), on = !r.g;
    if (on) r.g = true; else delete r.g;
    b.setAttribute('aria-pressed', on); limpiar(d); totales(); programar(d);
  });
  // moverse como en una hoja: Enter y flechas arriba/abajo
  tb.addEventListener('keydown', (e) => {
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const cel = e.target.closest('td'); if (!cel) return;
    const tr = cel.parentElement, i = [...tr.children].indexOf(cel);
    const otro = (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey)) ? tr.previousElementSibling : tr.nextElementSibling;
    if (!otro) return;
    e.preventDefault();
    const dst = otro.children[i].querySelector('input,button'); dst.focus(); if (dst.select) dst.select();
  });

  $('ant').addEventListener('click', () => irA(anio, mes - 1));
  $('sig').addEventListener('click', () => irA(anio, mes + 1));
  $('mes').addEventListener('change', (e) => irA(anio, +e.target.value));
  $('anio').addEventListener('change', (e) => irA(+e.target.value, mes));
  $('irHoy').addEventListener('click', async () => {
    await irA(hoy.getFullYear(), hoy.getMonth());
    const tr = $('filas').querySelector('tr.hoy');
    if (tr) { tr.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); tr.querySelector('input').focus({ preventScroll: true }); }
  });
  if (enClaude) $('bPrint').hidden = true;
  $('bPrint').addEventListener('click', () => { try { window.print(); } catch (e) {} });
  $('bExcel').addEventListener('click', descargar);

  $('toastBtn').addEventListener('click', () => { if (deshacer) deshacer(); $('toast').classList.remove('on'); });
  $('bBorrar').addEventListener('click', async () => {
    if (!Object.keys(datos).length) { aviso(`${cap(MESES[mes])} ya está vacío.`); return; }
    const copia = JSON.parse(JSON.stringify(datos)), k = clave(), a = anio, m = mes, nombre = `${cap(MESES[mes])} ${anio}`;
    await flush();
    datos = {}; pintar();
    try { await F.guardarMes(k, {}); estado('Guardado'); } catch (e) { estado('No se pudo vaciar el mes.', 'err'); }
    aviso(`${nombre} vaciado.`, async () => {
      try { await F.guardarMes(k, copia); } catch (e) { estado('No se pudo deshacer.', 'err'); return; }
      irA(a, m);
    });
  });

  const dlg = $('dAjustes');
  $('bAjustes').addEventListener('click', () => {
    $('aLim').value = cfg.limite; $('aManos').value = miles(cfg.objManos); $('aSesion').value = miles(cfg.manosSesion);
    $('aGrind').value = String(cfg.grindH).replace('.', ','); $('aEst').value = hm(cfg.estudioMin);
    dlg.showModal();
  });
  $('aCancel').addEventListener('click', () => dlg.close());
  $('fAjustes').addEventListener('submit', async () => {
    const gh = parseFloat($('aGrind').value.replace(',', '.'));
    cfg = {
      limite: $('aLim').value.trim() || DEF.limite,
      objManos: parseManos($('aManos').value) || cfg.objManos,
      manosSesion: parseManos($('aSesion').value) || cfg.manosSesion,
      grindH: gh > 0 && gh <= 24 ? Math.round(gh * 4) / 4 : cfg.grindH,
      estudioMin: parseMin($('aEst').value) || cfg.estudioMin
    };
    pintar();
    if (F.onCfg) { try { await F.onCfg(cfg); estado('Objetivos guardados'); } catch (e) { estado('No se pudieron guardar los objetivos.', 'err'); } }
  });
}

window.PlanMensual = {
  DEF, MESES, miles, hm, hTxt, horas, parseMin, parseManos, resumen, esc, cap, aviso, estado,
  async montar(fuente) {
    if (F) await flush();
    F = fuente; cfg = { ...DEF, ...(fuente.cfg || {}) };
    if (!listo) { enlazar(); listo = true; }
    $('bAjustes').hidden = !fuente.onCfg;
    return irA(anio, mes);
  },
  flush,
  libro // para pruebas
};
})();
