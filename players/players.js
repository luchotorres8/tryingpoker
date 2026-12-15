/* Zona players · TryingPoker
   - Firebase (Auth email+contraseña + Firestore) cuando firebase-config.js tiene datos.
   - Sin datos: modo prueba en local (localStorage) para enseñarla; en tryingpoker.com avisa de que aún no está activa.
   Datos en Firestore:
     admins/{uid}                      -> existe = es Toni (se crea a mano en la consola)
     players/{uid}                     -> { nombre, email, activo, cfg:{limite,objManos,grindH,estudioMin,manosSesion}, creado }
     players/{uid}/meses/{AAAA-MM}     -> { dias:{ "1":{g,m,e,q,s} }, actualizado } */
import { firebaseConfig } from './firebase-config.js';

const P = window.PlanMensual, $ = (id) => document.getElementById(id);
const VISTAS = ['vCarga', 'vLogin', 'vInactivo', 'vAdmin', 'vPlan'];
const hoy = new Date();
const claveHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();

const ERR = {
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/wrong-password': 'Email o contraseña incorrectos.',
  'auth/user-not-found': 'Email o contraseña incorrectos.',
  'auth/invalid-email': 'Ese email no es válido.',
  'auth/missing-password': 'Escribe la contraseña.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  'auth/network-request-failed': 'Sin conexión. Revisa internet y vuelve a probar.',
  'auth/email-already-in-use': 'Ese email ya tiene cuenta.',
  'auth/weak-password': 'La contraseña tiene que tener al menos 8 caracteres.',
  'permission-denied': 'No tienes permiso para hacer eso.'
};
const textoError = (e) => ERR[e && e.code] || 'Algo ha fallado. Vuelve a probar en un momento.';
const esEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

function ver(v) { VISTAS.forEach((id) => { $(id).hidden = id !== v; }); scrollTo(0, 0); }

// ---------- Firebase ----------
async function conFirebase(conf) {
  const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const [App, A, Fs] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
  const app = App.initializeApp(conf), auth = A.getAuth(app), db = Fs.getFirestore(app);
  const ref = (...p) => Fs.doc(db, ...p);
  return {
    onUser(cb) {
      A.onAuthStateChanged(auth, async (u) => {
        if (!u) return cb(null);
        let admin = false, player = null;
        try { admin = (await Fs.getDoc(ref('admins', u.uid))).exists(); } catch (e) {}
        try { const s = await Fs.getDoc(ref('players', u.uid)); if (s.exists()) player = s.data(); } catch (e) {}
        cb({ uid: u.uid, email: u.email, admin, player });
      });
    },
    entrar: (e, p) => A.signInWithEmailAndPassword(auth, e, p),
    salir: () => A.signOut(auth),
    olvido: (e) => A.sendPasswordResetEmail(auth, e),
    async cargarMes(uid, k) { const s = await Fs.getDoc(ref('players', uid, 'meses', k)); return s.exists() ? (s.data().dias || {}) : {}; },
    guardarDia: (uid, k, d, f) => Fs.setDoc(ref('players', uid, 'meses', k), { dias: { [d]: f || Fs.deleteField() }, actualizado: Fs.serverTimestamp() }, { merge: true }),
    guardarMes: (uid, k, dias) => Fs.setDoc(ref('players', uid, 'meses', k), { dias, actualizado: Fs.serverTimestamp() }),
    actualizar: (uid, cambios) => Fs.updateDoc(ref('players', uid), cambios),
    async listar(k) {
      const qs = await Fs.getDocs(Fs.collection(db, 'players'));
      return Promise.all(qs.docs.map(async (d) => {
        let m = {};
        try { const s = await Fs.getDoc(ref('players', d.id, 'meses', k)); if (s.exists()) m = s.data(); } catch (e) {}
        return { uid: d.id, ...d.data(), dias: m.dias || {}, actualizado: m.actualizado && m.actualizado.toDate ? m.actualizado.toDate() : null };
      }));
    },
    // la cuenta se crea con una segunda instancia de Firebase para que Toni no pierda su sesión
    async crear({ nombre, email, pass, cfg }) {
      const sec = App.initializeApp(conf, 'alta-' + Date.now());
      try {
        const sa = A.getAuth(sec), cr = await A.createUserWithEmailAndPassword(sa, email, pass);
        await Fs.setDoc(ref('players', cr.user.uid), { nombre, email, activo: true, cfg, creado: Fs.serverTimestamp() });
        await A.signOut(sa);
        return cr.user.uid;
      } finally { App.deleteApp(sec).catch(() => {}); }
    }
  };
}

// ---------- modo prueba (sin Firebase, solo en este navegador) ----------
function modoPrueba() {
  const K = 'tp-players-demo', SK = 'tp-players-demo-uid';
  const err = (code) => Object.assign(new Error(code), { code });
  function semilla() {
    const q = ['Rangos de 3bet en BTN', 'Revisión de manos con H2N', 'Vídeo de MentoPoker sobre SPR', 'Spots de squeeze desde ciegas'];
    const s = ['Concentrado, buena sesión', 'Algo de tilt al final', 'Cansado, corté antes', 'Muy bien, sin distracciones'];
    const alex = {}, marcos = {};
    for (let d = 1; d < hoy.getDate(); d++) {
      if (d % 7) alex[d] = { g: d % 5 !== 0, m: 800 + (d * 137) % 450, e: [90, 60, 105, 45, 120][d % 5], q: q[d % 4], s: s[(d * 3) % 4] };
      if (d < hoy.getDate() - 5 && d % 3) marcos[d] = { g: true, m: 1400 + (d * 91) % 500, e: [30, 45, 0][d % 3] || undefined, q: 'Solver: flops monocolor' };
    }
    return {
      users: { 'toni@demo.com': { pass: 'demo1234', uid: 'u-toni' }, 'alex@demo.com': { pass: 'demo1234', uid: 'u-alex' }, 'marcos@demo.com': { pass: 'demo1234', uid: 'u-marcos' } },
      admins: ['u-toni'],
      players: {
        'u-alex': { nombre: 'Alex', email: 'alex@demo.com', activo: true, cfg: { ...P.DEF } },
        'u-marcos': { nombre: 'Marcos', email: 'marcos@demo.com', activo: true, cfg: { ...P.DEF, limite: 'PLO50 online / zoom', objManos: 40000, estudioMin: 60 } }
      },
      meses: {
        'u-alex': { [claveHoy]: { dias: alex, actualizado: Date.now() - 3 * 3600e3 } },
        'u-marcos': { [claveHoy]: { dias: JSON.parse(JSON.stringify(marcos)), actualizado: Date.now() - 6 * 864e5 } }
      }
    };
  }
  let st;
  try { st = JSON.parse(localStorage.getItem(K)) || semilla(); } catch (e) { st = semilla(); }
  const guardar = () => { try { localStorage.setItem(K, JSON.stringify(st)); } catch (e) {} };
  let cbUser = null, uidSesion = null;
  try { uidSesion = sessionStorage.getItem(SK); } catch (e) {}
  const yo = () => {
    if (!uidSesion) return null;
    const email = Object.keys(st.users).find((e) => st.users[e].uid === uidSesion);
    return email ? { uid: uidSesion, email, admin: st.admins.includes(uidSesion), player: st.players[uidSesion] || null } : null;
  };
  const avisar = () => setTimeout(() => cbUser && cbUser(yo()), 150);
  const mesDe = (uid, k) => ((st.meses[uid] = st.meses[uid] || {})[k] = st.meses[uid][k] || { dias: {} });
  const espera = (v) => new Promise((r) => setTimeout(() => r(v), 120));
  return {
    demo: true,
    reiniciar() { try { localStorage.removeItem(K); sessionStorage.removeItem(SK); } catch (e) {} location.reload(); },
    onUser(cb) { cbUser = cb; avisar(); },
    async entrar(email, pass) {
      await espera();
      const u = st.users[email.toLowerCase()];
      if (!u || u.pass !== pass) throw err('auth/invalid-credential');
      uidSesion = u.uid; try { sessionStorage.setItem(SK, u.uid); } catch (e) {}
      avisar();
    },
    async salir() { uidSesion = null; try { sessionStorage.removeItem(SK); } catch (e) {} avisar(); },
    async olvido() { await espera(); },
    async cargarMes(uid, k) { await espera(); return JSON.parse(JSON.stringify(mesDe(uid, k).dias)); },
    async guardarDia(uid, k, d, f) { const m = mesDe(uid, k); if (f) m.dias[d] = f; else delete m.dias[d]; m.actualizado = Date.now(); guardar(); },
    async guardarMes(uid, k, dias) { const m = mesDe(uid, k); m.dias = JSON.parse(JSON.stringify(dias)); m.actualizado = Date.now(); guardar(); },
    async actualizar(uid, cambios) { Object.assign(st.players[uid], cambios); guardar(); },
    async listar(k) {
      await espera();
      return Object.entries(st.players).map(([uid, p]) => {
        const m = (st.meses[uid] || {})[k];
        return { uid, ...JSON.parse(JSON.stringify(p)), dias: m ? JSON.parse(JSON.stringify(m.dias)) : {}, actualizado: m && m.actualizado ? new Date(m.actualizado) : null };
      });
    },
    async crear({ nombre, email, pass, cfg }) {
      await espera();
      if (st.users[email]) throw err('auth/email-already-in-use');
      const uid = 'u-' + Math.random().toString(36).slice(2, 10);
      st.users[email] = { pass, uid }; st.players[uid] = { nombre, email, activo: true, cfg }; guardar();
      return uid;
    }
  };
}

// ---------- vistas ----------
let B = null, yo = null;

async function abrirPlan(uid, player, comoAdmin) {
  $('adminBarra').hidden = !comoAdmin;
  $('deQuien').textContent = player.nombre || player.email;
  ver('vPlan');
  await P.montar({
    cargar: (k) => B.cargarMes(uid, k),
    guardarDia: (k, d, f) => B.guardarDia(uid, k, d, f),
    guardarMes: (k, dias) => B.guardarMes(uid, k, dias),
    cfg: player.cfg,
    onCfg: comoAdmin ? (c) => B.actualizar(uid, { cfg: c }).then(() => { player.cfg = c; }) : null,
    titulo: player.nombre || '',
    archivo: (player.nombre || '').normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  });
}

function haceCuanto(f) {
  if (!f) return { t: 'Sin datos este mes', tarde: true };
  const d0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()), d1 = new Date(f.getFullYear(), f.getMonth(), f.getDate());
  const n = Math.round((d0 - d1) / 864e5);
  return { t: n <= 0 ? 'Hoy' : n === 1 ? 'Ayer' : `Hace ${n} días`, tarde: n >= 3 };
}

let lista = [];
async function abrirAdmin() {
  ver('vAdmin');
  $('admResumen').textContent = 'Cargando tus players…';
  try { lista = await B.listar(claveHoy); } catch (e) { $('admResumen').textContent = textoError(e); return; }
  lista.sort((a, b) => (b.activo !== false) - (a.activo !== false) || (a.nombre || '').localeCompare(b.nombre || '', 'es'));
  pintarLista();
}
function pintarLista() {
  const activos = lista.filter((p) => p.activo !== false).length, e = P.esc;
  $('admResumen').textContent = `${activos} ${activos === 1 ? 'player activo' : 'players activos'} · ${P.cap(P.MESES[hoy.getMonth()])} ${hoy.getFullYear()}`;
  if (!lista.length) { $('lista').innerHTML = '<p class="vacio">Todavía no tienes players. Dale a «Nuevo player» para crear la primera cuenta.</p>'; return; }
  $('lista').innerHTML = lista.map((p) => {
    const c = { ...P.DEF, ...(p.cfg || {}) }, r = P.resumen(p.dias, c, diasMes), u = haceCuanto(p.actualizado), on = p.activo !== false;
    const pc = Math.min(100, c.objManos ? r.manos / c.objManos * 100 : 0);
    return `<article class="pl${on ? '' : ' off'}" data-uid="${e(p.uid)}">
      <div class="pl-quien"><b>${e(p.nombre || 'Sin nombre')}</b><span>${e(p.email || '')}</span><span class="chip">${e(c.limite)}${on ? '' : ' · en pausa'}</span></div>
      <div class="pl-dato manos"><span class="tag">Manos · objetivo ${P.miles(c.objManos)}</span><b>${P.miles(r.manos)}</b><div class="barra"><i class="${r.manos >= c.objManos ? 'ok' : ''}" style="width:${pc}%"></i></div></div>
      <div class="pl-dato"><span class="tag">Grind</span><b>${r.grind}<small>días</small></b></div>
      <div class="pl-dato"><span class="tag">Estudio</span><b>${P.hm(r.est)}<small>h</small></b></div>
      <div class="pl-dato"><span class="tag">Última carga</span><b class="sm${u.tarde ? ' tarde' : ''}">${u.t}</b></div>
      <div class="pl-acc">
        <button class="btn" type="button" data-a="ver">Ver plan</button>
        <button class="link" type="button" data-a="pausa">${on ? 'Pausar acceso' : 'Reactivar acceso'}</button>
        <button class="link" type="button" data-a="reset">Cambio de contraseña</button>
      </div>
    </article>`;
  }).join('');
}
$('lista').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const p = lista.find((x) => x.uid === b.closest('.pl').dataset.uid); if (!p) return;
  if (b.dataset.a === 'ver') return abrirPlan(p.uid, p, true);
  if (b.dataset.a === 'pausa') {
    const on = p.activo === false;
    try { await B.actualizar(p.uid, { activo: on }); p.activo = on; pintarLista(); P.aviso(on ? `${p.nombre} vuelve a tener acceso.` : `Acceso de ${p.nombre} en pausa: puede entrar, pero no ver ni cargar su plan.`); }
    catch (e) { P.aviso(textoError(e)); }
  }
  if (b.dataset.a === 'reset') {
    try { await B.olvido(p.email); P.aviso(B.demo ? 'Modo prueba: aquí no se envían emails.' : `Enviado a ${p.email} un enlace para cambiar la contraseña.`); }
    catch (e) { P.aviso(textoError(e)); }
  }
});
$('volver').addEventListener('click', async () => { await P.flush(); abrirAdmin(); });

// ---------- alta de player ----------
function generarPass() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789', n = new Uint32Array(8);
  crypto.getRandomValues(n);
  const t = [...n].map((x) => abc[x % abc.length]).join('');
  return `tp-${t.slice(0, 4)}-${t.slice(4)}`;
}
const dN = $('dNuevo');
$('bNuevo').addEventListener('click', () => {
  $('fNuevo').reset(); $('fNuevo').hidden = false; $('nHecho').hidden = true; $('nError').textContent = '';
  const d = P.DEF;
  $('nPass').value = generarPass(); $('nLim').value = d.limite; $('nManos').value = P.miles(d.objManos); $('nSesion').value = P.miles(d.manosSesion);
  $('nGrind').value = String(d.grindH).replace('.', ','); $('nEst').value = P.hm(d.estudioMin);
  dN.showModal(); $('nNombre').focus();
});
$('nGen').addEventListener('click', () => { $('nPass').value = generarPass(); });
$('nCancel').addEventListener('click', () => dN.close());
$('nCerrar').addEventListener('click', () => dN.close());
$('fNuevo').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const nombre = $('nNombre').value.trim(), email = $('nEmail').value.trim().toLowerCase(), pass = $('nPass').value.trim();
  if (!nombre) return ($('nError').textContent = 'Escribe su nombre.');
  if (!esEmail(email)) return ($('nError').textContent = 'Ese email no es válido.');
  if (pass.length < 8) return ($('nError').textContent = 'La contraseña tiene que tener al menos 8 caracteres.');
  const d = P.DEF, gh = parseFloat($('nGrind').value.replace(',', '.'));
  const cfg = {
    limite: $('nLim').value.trim() || d.limite,
    objManos: P.parseManos($('nManos').value) || d.objManos,
    manosSesion: P.parseManos($('nSesion').value) || d.manosSesion,
    grindH: gh > 0 && gh <= 24 ? Math.round(gh * 4) / 4 : d.grindH,
    estudioMin: P.parseMin($('nEst').value) || d.estudioMin
  };
  $('nBtn').disabled = true; $('nError').textContent = '';
  try {
    await B.crear({ nombre, email, pass, cfg });
    const url = new URL('./', location.href).href.replace(/^http:\/\/localhost[^/]*\//, 'https://www.tryingpoker.com/');
    const msg = `¡Hola, ${nombre}! Ya tienes acceso a tu plan mensual de grind y estudio.\n\nEntra en ${url.includes('claude') ? 'https://www.tryingpoker.com/players/' : url}\nEmail: ${email}\nContraseña: ${pass}\n\nCada día marca tu grind y apunta las manos y el estudio que hayas hecho.\n\nToni`;
    $('nMsg').value = msg; $('nWa').href = 'https://wa.me/?text=' + encodeURIComponent(msg);
    $('fNuevo').hidden = true; $('nHecho').hidden = false;
    abrirAdmin();
  } catch (e) { $('nError').textContent = textoError(e); }
  finally { $('nBtn').disabled = false; }
});
$('nCopiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('nMsg').value); $('nCopiar').textContent = 'Copiado'; setTimeout(() => { $('nCopiar').textContent = 'Copiar mensaje'; }, 1800); }
  catch (e) { $('nMsg').select(); }
});

// ---------- login ----------
$('fLogin').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const email = $('lEmail').value.trim(), pass = $('lPass').value;
  $('lError').textContent = ''; $('lOk').textContent = '';
  if (!B) return ($('lError').textContent = 'La zona players aún no está activa.');
  if (!esEmail(email)) return ($('lError').textContent = 'Escribe tu email.');
  if (!pass) return ($('lError').textContent = 'Escribe la contraseña.');
  $('lBtn').disabled = true; $('lBtn').textContent = 'Entrando…';
  try { await B.entrar(email, pass); $('lPass').value = ''; }
  catch (e) { $('lError').textContent = textoError(e); }
  finally { $('lBtn').disabled = false; $('lBtn').textContent = 'Entrar'; }
});
$('lOlvido').addEventListener('click', async () => {
  const email = $('lEmail').value.trim();
  $('lError').textContent = ''; $('lOk').textContent = '';
  if (!B) return ($('lError').textContent = 'La zona players aún no está activa.');
  if (!esEmail(email)) { $('lError').textContent = 'Escribe tu email arriba y vuelve a darle.'; $('lEmail').focus(); return; }
  try { await B.olvido(email); $('lOk').textContent = B.demo ? 'Modo prueba: aquí no se envían emails.' : 'Si ese email tiene cuenta, te llega un enlace para crear una contraseña nueva. Mira también en spam.'; }
  catch (e) { $('lError').textContent = textoError(e); }
});
$('salir').addEventListener('click', async () => { await P.flush(); B.salir(); });
$('demoReset').addEventListener('click', () => B && B.reiniciar && B.reiniciar());

// ---------- arranque ----------
(async () => {
  try {
    if (firebaseConfig) B = await conFirebase(firebaseConfig);
    else if (!/(^|\.)tryingpoker\.com$/.test(location.hostname)) B = modoPrueba();
  } catch (e) { B = null; }
  if (!B) {
    ver('vLogin');
    $('lError').textContent = firebaseConfig ? 'No se pudo conectar. Recarga la página.' : 'La zona players aún no está activa. Muy pronto.';
    return;
  }
  $('demo').hidden = !B.demo;
  B.onUser((u) => {
    yo = u;
    $('navSesion').hidden = !u;
    if (!u) return ver('vLogin');
    $('quien').textContent = u.admin ? 'Toni · admin' : (u.player && u.player.nombre) || u.email;
    if (u.admin) return abrirAdmin();
    if (!u.player) { $('inactivoTxt').textContent = 'Esta cuenta no tiene un plan asignado. Escribe a Toni y lo revisa.'; return ver('vInactivo'); }
    if (u.player.activo === false) return ver('vInactivo');
    abrirPlan(u.uid, u.player, false);
  });
})();
