// server.js — Servidor central de Stella Maris
//
// Roles del sistema (3 cuentas fijas, ver db.js):
//   - RuuulX    (superadmin): control total. Ve y hace todo: turnos,
//                publicidad y administración de accesos (cambiar contraseñas).
//   - Director  (director):   solo el módulo de Publicidad.
//   - recepcion (recepcion):  solo el módulo de Turnos (quiénes llegaron,
//                atender, elegir quién sigue).
//
// La pantalla de sala (pantalla.html) y el formulario de pacientes
// (index.html) NO requieren iniciar sesión: son de uso público, pero solo
// exponen datos no sensibles (números de turno, nunca folios ni listas).

require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '15mb' })); // limite amplio para poder subir imágenes de publicidad

app.set('trust proxy', 1); // necesario si se expone detrás de un túnel/proxy (Opción A/C del README) para que la cookie de sesión funcione bien

app.use(session({
    secret: process.env.SESSION_SECRET || 'stella-maris-cambia-este-secreto',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 12 * 60 * 60 * 1000, // 12 horas
        // secure:true recomendado cuando el sitio ya esté en HTTPS (ver README, Opción A/C)
    },
}));

// ---------- Archivos estáticos (index.html, pantalla.html, admin.html, etc.) ----------
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Middleware de autorización por rol ----------
function requireRole(...rolesPermitidos) {
    return (req, res, next) => {
        const staff = req.session.staff;
        if (!staff) return res.status(401).json({ error: 'Debes iniciar sesión.' });
        if (!rolesPermitidos.includes(staff.rol)) {
            return res.status(403).json({ error: 'Tu usuario no tiene permiso para esto.' });
        }
        next();
    };
}

// ============================================================
//  LOGIN DEL PERSONAL (admin.html)
// ============================================================
app.post('/api/staff/login', (req, res) => {
    const { usuario, password } = req.body;
    const user = db.prepare('SELECT * FROM staff WHERE usuario = ?').get(usuario || '');
    if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
        return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }
    req.session.staff = { usuario: user.usuario, rol: user.rol };
    res.json({ usuario: user.usuario, rol: user.rol });
});

app.post('/api/staff/logout', (req, res) => {
    req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/staff/me', (req, res) => {
    if (!req.session.staff) return res.status(401).json({ error: 'No autenticado.' });
    res.json(req.session.staff);
});

// Gestión de accesos — SOLO RuuulX (superadmin)
app.get('/api/admin/staff', requireRole('superadmin'), (req, res) => {
    res.json(db.prepare('SELECT usuario, rol FROM staff ORDER BY id ASC').all());
});

app.put('/api/admin/staff/:usuario/password', requireRole('superadmin'), (req, res) => {
    const { password } = req.body;
    if (!password || password.length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }
    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare('UPDATE staff SET password_hash = ? WHERE usuario = ?').run(hash, req.params.usuario);
    if (info.changes === 0) return res.status(404).json({ error: 'Usuario no encontrado.' });
    res.json({ ok: true });
});

// ============================================================
//  USUARIOS / PACIENTES (público — index.html)
// ============================================================
app.post('/api/usuarios/registro', (req, res) => {
    const { nombre, email, password } = req.body;
    if (!nombre || !email || !password) return res.status(400).json({ error: 'Faltan datos.' });
    const existente = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email.toLowerCase());
    if (existente) return res.status(409).json({ error: 'El correo ya está registrado.' });

    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare('INSERT INTO usuarios (nombre, email, password_hash) VALUES (?,?,?)')
        .run(nombre, email.toLowerCase(), hash);

    const turno = crearTurno('SIN CITA', '—', info.lastInsertRowid);
    res.json({ usuario: { id: info.lastInsertRowid, nombre, email: email.toLowerCase() }, turno });
});

app.post('/api/usuarios/login', (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare('SELECT * FROM usuarios WHERE email = ?').get((email || '').toLowerCase());
    if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
        return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }
    res.json({ usuario: { id: user.id, nombre: user.nombre, email: user.email } });
});

// ============================================================
//  TURNOS
//  - Con cita  -> prefijo A (A1, A2, A3...)
//  - Sin cita  -> prefijo B (B1, B2, B3...)
// ============================================================
function siguienteNumero(prefijo) {
    const fila = db.prepare(`
        SELECT turno FROM turnos
        WHERE turno LIKE ? AND fecha = date('now','localtime')
        ORDER BY id DESC LIMIT 1
    `).get(prefijo + '%');
    if (!fila) return 1;
    const n = parseInt(fila.turno.replace(prefijo, ''), 10);
    return (isNaN(n) ? 0 : n) + 1;
}

function horaActual() {
    return new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}

function crearTurno(tipo, folio, usuarioId = null) {
    const prefijo = tipo === 'CON CITA' ? 'A' : 'B';
    const turno = prefijo + siguienteNumero(prefijo);
    const hora = horaActual();
    const info = db.prepare(`
        INSERT INTO turnos (turno, tipo, folio, hora, estado, usuario_id)
        VALUES (?,?,?,?, 'ESPERA', ?)
    `).run(turno, tipo, folio || '—', hora, usuarioId);
    return db.prepare('SELECT * FROM turnos WHERE id = ?').get(info.lastInsertRowid);
}

// --- Público: pantalla de sala (pantalla.html). Nunca expone folios. ---
app.get('/api/sala', (req, res) => {
    const turnos = db.prepare(`
        SELECT turno, tipo, estado FROM turnos WHERE fecha = date('now','localtime') ORDER BY id ASC
    `).all();
    const actual = turnos.find(t => t.estado === 'ATENDIENDO');
    res.json({
        actual: actual ? actual.turno : null,
        proximosCita: turnos.filter(t => t.estado === 'ESPERA' && t.tipo === 'CON CITA').slice(0, 3).map(t => t.turno),
        proximosSinCita: turnos.filter(t => t.estado === 'ESPERA' && t.tipo === 'SIN CITA').slice(0, 3).map(t => t.turno),
    });
});

// --- Público: paciente genera su turno SIN CITA (autoservicio en index.html) ---
app.post('/api/turnos', (req, res) => {
    const { tipo } = req.body;
    if (tipo !== 'SIN CITA') {
        return res.status(403).json({ error: 'Los turnos con cita los registra recepción con el folio correspondiente.' });
    }
    res.json(crearTurno('SIN CITA', '—'));
});

// --- Público: paciente con cita consulta su turno con su folio ---
app.get('/api/turnos/folio/:folio', (req, res) => {
    const turno = db.prepare(`
        SELECT turno, tipo, folio FROM turnos WHERE lower(folio) = lower(?) AND fecha = date('now','localtime')
    `).get(req.params.folio);
    if (!turno) return res.status(404).json({ error: 'Folio no encontrado.' });
    res.json(turno);
});

// --- Privado (recepcion / superadmin): lista completa de quiénes llegaron ---
app.get('/api/turnos', requireRole('recepcion', 'superadmin'), (req, res) => {
    const turnos = db.prepare(`
        SELECT * FROM turnos WHERE fecha = date('now','localtime') ORDER BY id ASC
    `).all();
    res.json(turnos);
});

// --- Privado (recepcion / superadmin): registrar la llegada de un paciente CON CITA, con su folio ---
app.post('/api/admin/turnos/cita', requireRole('recepcion', 'superadmin'), (req, res) => {
    const { folio } = req.body;
    if (!folio || !folio.trim()) return res.status(400).json({ error: 'Indica el folio de la cita.' });
    res.json(crearTurno('CON CITA', folio.trim()));
});

// --- Privado: recepción elige manualmente a quién atender (de la lista) ---
app.post('/api/turnos/:id/atender', requireRole('recepcion', 'superadmin'), (req, res) => {
    const id = Number(req.params.id);
    const atender = db.transaction(() => {
        db.prepare(`
            UPDATE turnos SET estado = 'ATENDIDO'
            WHERE estado = 'ATENDIENDO' AND fecha = date('now','localtime')
        `).run();
        db.prepare(`UPDATE turnos SET estado = 'ATENDIENDO' WHERE id = ?`).run(id);
    });
    atender();
    res.json({ ok: true });
});

// --- Privado: botón "Atender siguiente" — avanza automáticamente al más antiguo en espera ---
app.post('/api/admin/turnos/siguiente', requireRole('recepcion', 'superadmin'), (req, res) => {
    const siguiente = db.prepare(`
        SELECT * FROM turnos WHERE estado = 'ESPERA' AND fecha = date('now','localtime')
        ORDER BY id ASC LIMIT 1
    `).get();
    if (!siguiente) return res.status(404).json({ error: 'No hay turnos en espera.' });
    const avanzar = db.transaction(() => {
        db.prepare(`
            UPDATE turnos SET estado = 'ATENDIDO'
            WHERE estado = 'ATENDIENDO' AND fecha = date('now','localtime')
        `).run();
        db.prepare(`UPDATE turnos SET estado = 'ATENDIENDO' WHERE id = ?`).run(siguiente.id);
    });
    avanzar();
    res.json(db.prepare('SELECT * FROM turnos WHERE id = ?').get(siguiente.id));
});

// --- Privado (recepcion / superadmin): exportar el día a Excel ---
app.get('/api/admin/turnos/exportar', requireRole('recepcion', 'superadmin'), (req, res) => {
    const turnos = db.prepare(`SELECT turno, tipo, folio, hora, estado, fecha FROM turnos ORDER BY id ASC`).all();
    const hoja = XLSX.utils.json_to_sheet(turnos);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Turnos');
    const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', `attachment; filename="turnos_stella_maris.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
});

// ============================================================
//  PUBLICIDAD (gestionada por Director / superadmin, mostrada en pantalla.html)
//  Se guarda en la misma base de datos SQL local (data/stellamaris.db),
//  así que queda guardada automáticamente sin importar si el servidor está
//  corriendo en la clínica o en la nube — es el mismo archivo de datos.
// ============================================================
app.get('/api/publicidad', (req, res) => { // público: lo consume pantalla.html
    const anuncios = db.prepare(`
        SELECT * FROM publicidad WHERE activo = 1 ORDER BY orden ASC, id ASC
    `).all();
    res.json(anuncios);
});

app.get('/api/admin/publicidad', requireRole('director', 'superadmin'), (req, res) => {
    res.json(db.prepare(`SELECT * FROM publicidad ORDER BY orden ASC, id ASC`).all());
});

app.post('/api/admin/publicidad', requireRole('director', 'superadmin'), (req, res) => {
    const { titulo, tipo, contenido, duracion_segundos, orden } = req.body;
    if (!tipo || !contenido) return res.status(400).json({ error: 'Faltan datos del anuncio.' });
    const info = db.prepare(`
        INSERT INTO publicidad (titulo, tipo, contenido, duracion_segundos, orden)
        VALUES (?,?,?,?,?)
    `).run(titulo || '', tipo, contenido, duracion_segundos || 8, orden || 0);
    res.json(db.prepare('SELECT * FROM publicidad WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/admin/publicidad/:id', requireRole('director', 'superadmin'), (req, res) => {
    const { titulo, duracion_segundos, orden, activo } = req.body;
    db.prepare(`
        UPDATE publicidad SET
            titulo = COALESCE(?, titulo),
            duracion_segundos = COALESCE(?, duracion_segundos),
            orden = COALESCE(?, orden),
            activo = COALESCE(?, activo)
        WHERE id = ?
    `).run(titulo ?? null, duracion_segundos ?? null, orden ?? null, activo === undefined ? null : (activo ? 1 : 0), req.params.id);
    res.json({ ok: true });
});

app.delete('/api/admin/publicidad/:id', requireRole('director', 'superadmin'), (req, res) => {
    db.prepare('DELETE FROM publicidad WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`\nStella Maris corriendo en:`);
    console.log(`  Local:        http://localhost:${PORT}`);
    console.log(`  En tu red:    http://<IP-de-esta-PC>:${PORT}\n`);
});
