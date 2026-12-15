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

// ----- Excel (.xlsx hecho a mano: zip sin comprimir) -----
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (~c) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), partes = [], central = []; let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), d = enc.encode(f.data), crc = crc32(d);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, nm.length, true);
    partes.push(new Uint8Array(lh.buffer), nm, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + d.length;
  }
  const cd = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cd, true); e.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function libro() {
  const N = nDias(), x = (s) => esc(s);
  const S = (r, v, s = 0) => `<c r="${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const V = (r, v, s = 0) => `<c r="${r}" s="${s}"><v>${v}</v></c>`;
  const Fo = (r, f, v, s = 0, str) => `<c r="${r}" s="${s}"${str ? ' t="str"' : ''}><f>${x(f)}</f><v>${x(v)}</v></c>`;
  const E = (r, s) => `<c r="${r}" s="${s}"/>`;
  const filas = [];
  filas.push(`<row r="1" ht="26" customHeight="1">${S('A1', 'TRYINGPOKER · Plan mensual de grind y estudio' + (F.titulo ? ' · ' + F.titulo : ''), 1)}</row>`);
  filas.push(`<row r="2">${S('A2', 'Mes', 6)}${S('C2', cap(MESES[mes]) + ' ' + anio)}${S('F2', cfg.limite.toUpperCase(), 6)}</row>`);
  filas.push(`<row r="3">${S('A3', 'Objetivo', 6)}${S('C3', miles(cfg.objManos) + ' manos')}${S('D3', 'Grind', 6)}${S('E3', horas(cfg.grindH) + ' al día')}${S('F3', 'Estudio diario: ' + hTxt(cfg.estudioMin) + ' · Referencia: ' + miles(cfg.manosSesion) + ' manos por sesión')}</row>`);
  const h = ['Día', '', 'Grind ' + horas(cfg.grindH), 'Manos', 'Estudio (h:min)', 'Qué estudié', 'Sensaciones de la sesión'];
  filas.push(`<row r="5" ht="22" customHeight="1">${h.map((t, i) => S('ABCDEFG'[i] + 5, t, 2)).join('')}</row>`);
  for (let d = 1; d <= N; d++) {
    const r = datos[d] || {}, n = 5 + d, wd = new Date(anio, mes, d).getDay();
    filas.push(`<row r="${n}">${V('A' + n, d, 3)}${S('B' + n, DS[wd], 3)}${r.g ? S('C' + n, 'Sí', 11) : E('C' + n, 11)}${r.m != null ? V('D' + n, r.m, 4) : E('D' + n, 4)}${r.e != null ? V('E' + n, r.e / 1440, 5) : E('E' + n, 5)}${r.q ? S('F' + n, r.q, 12) : E('F' + n, 12)}${r.s ? S('G' + n, r.s, 12) : E('G' + n, 12)}</row>`);
  }
  const tt = resumen(datos, cfg, N), u = 5 + N, t = u + 1;
  filas.push(`<row r="${t}" ht="22" customHeight="1">${S('A' + t, 'Cierre del mes', 9)}${E('B' + t, 9)}${Fo('C' + t, `COUNTIF(C6:C${u},"Sí")`, tt.grind, 7)}${Fo('D' + t, `SUM(D6:D${u})`, tt.manos, 7)}${Fo('E' + t, `SUM(E6:E${u})`, tt.est / 1440, 8)}${Fo('F' + t, `"Días con ${hTxt(cfg.estudioMin)} de estudio: "&COUNTIF(E6:E${u},">="&${cfg.estudioMin}/1440)`, `Días con ${hTxt(cfg.estudioMin)} de estudio: ${tt.dias}`, 9, true)}${E('G' + t, 9)}</row>`);
  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="5" customWidth="1"/><col min="3" max="3" width="11" customWidth="1"/><col min="4" max="4" width="11" customWidth="1"/><col min="5" max="5" width="15" customWidth="1"/><col min="6" max="7" width="44" customWidth="1"/></cols>
<sheetData>${filas.join('')}</sheetData>
<mergeCells count="4"><mergeCell ref="A2:B2"/><mergeCell ref="A3:B3"/><mergeCell ref="A${t}:B${t}"/><mergeCell ref="F${t}:G${t}"/></mergeCells>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="portrait" fitToHeight="1"/>
</worksheet>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="[h]:mm"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF0B0B0B"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFF7961A"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFE0690A"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B0B0B"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF5F2EC"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD6D2CA"/></left><right style="thin"><color rgb="FFD6D2CA"/></right><top style="thin"><color rgb="FFD6D2CA"/></top><bottom style="thin"><color rgb="FFD6D2CA"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="13">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="3" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="164" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  const nombreHoja = cap(MESES[mes]) + ' ' + anio;
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: hoja },
    { name: 'xl/styles.xml', data: estilos }
  ]);
}

// dentro del visor de Claude las descargas pasan por su capacidad "downloads"; en la web, descarga normal
const enClaude = typeof window.claude === 'object' && window.claude && typeof window.claude.use === 'function';
async function descargar() {
  const nombre = `TryingPoker-plan-${F.archivo ? F.archivo + '-' : ''}${clave()}.xlsx`;
  if (enClaude) {
    try {
      const dl = await window.claude.use('downloads');
      if (!dl) { aviso('Este visor no permite descargas: ábrelo en tryingpoker.com.'); return; }
      await dl.save({ filename: nombre, data: libro() });
    } catch (e) { if (e && e.code !== 'declined') aviso('No se pudo descargar el Excel aquí.'); }
    return;
  }
  const url = URL.createObjectURL(libro()), a = document.createElement('a');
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
