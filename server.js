'use strict';
/* Serveur du site AKDITAL : pages + réception des formulaires + espace administrateur.
   Aucune dépendance : Node.js 18+ suffit.  Lancer :  node server.js */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = __dirname, DATA = path.join(ROOT, 'data'), PORT = Number(process.env.PORT) || 5000;
fs.mkdirSync(path.join(DATA, 'cv'), { recursive: true });

/* ---------- Mot de passe administrateur (créé au premier lancement) ---------- */
const CONFIG_FILE = path.join(DATA, 'config.json');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
let config;
if (fs.existsSync(CONFIG_FILE)) config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
else {
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const salt = crypto.randomBytes(16).toString('hex');
  config = { salt, hash: hashPw(password, salt), secret: crypto.randomBytes(32).toString('hex') };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), { mode: 0o600 });
  console.log(`\n  Mot de passe administrateur : ${password}\n  (affiché une seule fois, notez-le)\n`);
}

/* ---------- Stockage (fichiers JSON dans data/) ---------- */
const FILES = { rendezvous: path.join(DATA, 'rendezvous.json'), candidatures: path.join(DATA, 'candidatures.json') };
const PREFIX = { rendezvous: 'RDV', candidatures: 'CAN' };
const load = (t) => (fs.existsSync(FILES[t]) ? JSON.parse(fs.readFileSync(FILES[t], 'utf8')) : []);
const save = (t, list) => { fs.writeFileSync(FILES[t] + '.tmp', JSON.stringify(list, null, 2)); fs.renameSync(FILES[t] + '.tmp', FILES[t]); };
const nextId = (t, list) => `${PREFIX[t]}-${String(Math.max(0, ...list.map((x) => Number(x.id.split('-')[1]))) + 1).padStart(4, '0')}`;

/* ---------- Outils ---------- */
const fail = (status, message) => Object.assign(new Error(message), { status });
const send = (res, status, body, headers = {}) => {
  const json = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', ...headers });
  res.end(json ? JSON.stringify(body) : body);
};
const readBody = (req, limit) => new Promise((ok, ko) => {
  let size = 0; const chunks = [];
  req.on('data', (c) => { size += c.length; if (size > limit) { ko(fail(413, 'Envoi trop volumineux.')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch { ko(fail(400, 'Requête invalide.')); } });
  req.on('error', ko);
});
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const ipOf = (req) => (process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
const hits = new Map();
const tooMany = (key, max, windowMs) => {
  const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(key, list); return list.length > max;
};

/* ---------- Réception des formulaires publics ---------- */
const RULES = {   // champ: [obligatoire, longueur max, motif, libellé]
  rendezvous: { nom: [1, 100, 0, 'Nom'], telephone: [1, 25, /^\+?[\d\s().-]{6,25}$/, 'Téléphone'], courriel: [0, 120, /^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Courriel'],
                specialite: [0, 80, 0, 'Spécialité'], date: [0, 10, /^\d{4}-\d{2}-\d{2}$/, 'Date'], creneau: [0, 20, 0, 'Moment'], message: [0, 1000, 0, 'Précisions'] },
  candidatures: { nom: [1, 100, 0, 'Nom'], courriel: [1, 120, /^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Courriel'], telephone: [0, 25, /^\+?[\d\s().-]{6,25}$/, 'Téléphone'],
                  profil: [0, 60, 0, 'Profil'], message: [0, 2000, 0, 'Message'] },
};
const CV_TYPES = { '.pdf': (b) => b.subarray(0, 4).toString() === '%PDF', '.docx': (b) => b.subarray(0, 2).toString() === 'PK', '.doc': (b) => b[0] === 0xD0 && b[1] === 0xCF };

async function submit(req, res, type) {
  if (tooMany('sub:' + ipOf(req), 10, 3600e3)) throw fail(429, 'Trop de demandes. Réessayez plus tard.');
  const body = await readBody(req, type === 'candidatures' ? 3.6e6 : 20e3);
  if (body.website) return send(res, 200, { ok: true, reference: '—' });      // piège anti-robots
  const item = {};
  for (const [field, [required, max, pattern, label]] of Object.entries(RULES[type])) {
    const value = clean(body[field], max);
    if (required && !value) throw fail(400, `${label} : champ obligatoire.`);
    if (value && pattern && !pattern.test(value)) throw fail(400, `${label} : format invalide.`);
    item[field] = value;
  }
  const list = load(type), id = nextId(type, list);
  if (type === 'candidatures' && body.cv && body.cv.data) {
    const ext = path.extname(clean(body.cv.name, 120)).toLowerCase(), buffer = Buffer.from(String(body.cv.data), 'base64');
    if (!CV_TYPES[ext] || !CV_TYPES[ext](buffer)) throw fail(400, 'CV : utilisez un fichier PDF ou Word.');
    if (buffer.length > 2e6) throw fail(413, 'Le CV dépasse 2 Mo.');
    fs.writeFileSync(path.join(DATA, 'cv', id + ext), buffer);
    item.cv = { name: clean(body.cv.name, 120).replace(/[^\w.\- ]/g, '_'), file: id + ext };
  }
  list.push({ id, status: 'nouveau', createdAt: new Date().toISOString(), ...item });
  save(type, list);
  send(res, 201, { ok: true, reference: id });
}

/* ---------- Espace administrateur ---------- */
const sign = (v) => crypto.createHmac('sha256', config.secret).update(v).digest('hex');
function isAuth(req) {
  const m = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '');
  const [exp, sig] = m ? m[1].split('.') : [];
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
const cookie = (req, value, maxAge) => `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
const CSV_COLUMNS = { rendezvous: ['id', 'createdAt', 'status', 'nom', 'telephone', 'courriel', 'specialite', 'date', 'creneau', 'message'],
                      candidatures: ['id', 'createdAt', 'status', 'nom', 'courriel', 'telephone', 'profil', 'message', 'cv'] };
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };

async function admin(req, res, p) {
  if (req.method !== 'GET' && req.headers['x-admin'] !== '1') throw fail(403, 'Requête refusée.');
  if (req.method === 'POST' && p === '/admin/api/login') {
    if (tooMany('login:' + ipOf(req), 10, 600e3)) throw fail(429, 'Trop de tentatives. Patientez 10 minutes.');
    const { password } = await readBody(req, 2e3);
    const ok = typeof password === 'string' && crypto.timingSafeEqual(Buffer.from(hashPw(password, config.salt), 'hex'), Buffer.from(config.hash, 'hex'));
    if (!ok) throw fail(401, 'Mot de passe incorrect.');
    const exp = String(Date.now() + 8 * 3600e3);
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, `${exp}.${sign(exp)}`, 28800) });
  }
  if (!isAuth(req)) throw fail(401, 'Non autorisé.');
  if (req.method === 'POST' && p === '/admin/api/logout') return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, '', 0) });
  if (req.method === 'GET' && p === '/admin/api/items') return send(res, 200, { rendezvous: load('rendezvous'), candidatures: load('candidatures') });

  let m;
  if (req.method === 'GET' && (m = /^\/admin\/api\/export\/(rendezvous|candidatures)\.csv$/.exec(p))) {
    const cols = CSV_COLUMNS[m[1]];
    const rows = load(m[1]).map((x) => cols.map((c) => csvCell(c === 'cv' ? x.cv && x.cv.name : x[c])).join(';'));
    return send(res, 200, '\uFEFF' + [cols.join(';'), ...rows].join('\r\n'), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${m[1]}.csv"` });
  }
  if (req.method === 'GET' && (m = /^\/admin\/api\/cv\/(CAN-\d+)$/.exec(p))) {
    const item = load('candidatures').find((x) => x.id === m[1]);
    if (!item || !item.cv) throw fail(404, 'CV introuvable.');
    return send(res, 200, fs.readFileSync(path.join(DATA, 'cv', item.cv.file)), { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${item.cv.name}"` });
  }
  if ((m = /^\/admin\/api\/(rendezvous|candidatures)\/([A-Z]{3}-\d+)$/.exec(p))) {
    const [, type, id] = m, list = load(type), i = list.findIndex((x) => x.id === id);
    if (i < 0) throw fail(404, 'Introuvable.');
    if (req.method === 'PATCH') {
      const { status } = await readBody(req, 1e3);
      if (!['nouveau', 'traite'].includes(status)) throw fail(400, 'Statut invalide.');
      list[i].status = status; save(type, list); return send(res, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      if (list[i].cv) fs.rmSync(path.join(DATA, 'cv', list[i].cv.file), { force: true });
      list.splice(i, 1); save(type, list); return send(res, 200, { ok: true });
    }
  }
  throw fail(404, 'Introuvable.');
}

/* ---------- Pages du site ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
function serveStatic(req, res, pathname) {
  const rel = path.relative(ROOT, path.join(ROOT, decodeURIComponent(pathname.endsWith('/') ? pathname + 'index.html' : pathname)));
  const file = path.join(ROOT, rel), type = MIME[path.extname(file)];
  const blocked = rel.startsWith('..') || rel.split(path.sep)[0] === 'data' || ['server.js', 'package.json', 'README.md'].includes(rel) || path.basename(file).startsWith('.');
  if (blocked || !type || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'Page introuvable');
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=86400' });
  fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && pathname === '/api/rendezvous') return await submit(req, res, 'rendezvous');
    if (req.method === 'POST' && pathname === '/api/candidature') return await submit(req, res, 'candidatures');
    if (pathname.startsWith('/admin/api/')) return await admin(req, res, pathname);
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname);
    send(res, 405, { error: 'Méthode non autorisée.' });
  } catch (e) {
    if (!e.status) console.error(e);
    send(res, e.status || 500, { error: e.status ? e.message : 'Erreur du serveur.' });
  }
}).listen(PORT, () => console.log(`Site : http://localhost:${PORT}\nAdministration : http://localhost:${PORT}/admin.html`));
