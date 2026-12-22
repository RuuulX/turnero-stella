// db.js — Base de datos SQL local (SQLite) para Stella Maris
// El archivo físico vive en data/stellamaris.db. Al ser SQLite, NO requiere
// instalar un motor de base de datos aparte (ni MySQL ni SQL Server): es un
// único archivo que Node.js lee/escribe directamente. Esto hace que el
// sistema sea estable dentro de la red local aunque no haya internet.

const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'data', 'stellamaris.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL'); // mejor estabilidad con varios equipos escribiendo/leyendo a la vez

db.exec(`
CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    rol TEXT NOT NULL,               -- 'superadmin' | 'director' | 'recepcion'
    creado_en TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    creado_en TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS turnos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turno TEXT NOT NULL,
    tipo TEXT NOT NULL,              -- 'CON CITA' | 'SIN CITA'
    folio TEXT DEFAULT '—',
    hora TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'ESPERA', -- ESPERA | ATENDIENDO | ATENDIDO
    fecha TEXT DEFAULT (date('now','localtime')),
    usuario_id INTEGER,
    creado_en TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
);

CREATE TABLE IF NOT EXISTS publicidad (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT,
    tipo TEXT NOT NULL,       -- 'imagen' | 'texto'
    contenido TEXT NOT NULL,  -- data URL (imagen) o texto a mostrar
    duracion_segundos INTEGER NOT NULL DEFAULT 8,
    activo INTEGER NOT NULL DEFAULT 1,
    orden INTEGER NOT NULL DEFAULT 0,
    creado_en TEXT DEFAULT (datetime('now','localtime'))
);
`);

// Semilla de las 3 cuentas de acceso al sistema (solo la primera vez que se
// crea la base de datos). Las contraseñas iniciales se toman de variables
// de entorno (ver .env.example) con estos valores por defecto; el usuario
// "RuuulX" (superadmin) puede cambiarlas después desde la pestaña "Accesos"
// del panel de administración.
const staffCount = db.prepare('SELECT COUNT(*) AS n FROM staff').get().n;
if (staffCount === 0) {
    const insertStaff = db.prepare('INSERT INTO staff (usuario, password_hash, rol) VALUES (?,?,?)');
    insertStaff.run('RuuulX', bcrypt.hashSync(process.env.SEED_RUUULX_PASS || 'RJ7IL043A', 10), 'superadmin');
    insertStaff.run('Director', bcrypt.hashSync(process.env.SEED_DIRECTOR_PASS || 'StellaDir2026', 10), 'director');
    insertStaff.run('recepcion', bcrypt.hashSync(process.env.SEED_RECEPCION_PASS || 'Recepcion2026', 10), 'recepcion');
}

// Semilla inicial de turnos de ejemplo, solo si la tabla está vacía
const count = db.prepare('SELECT COUNT(*) AS n FROM turnos').get().n;
if (count === 0) {
    const insert = db.prepare(`INSERT INTO turnos (turno, tipo, folio, hora, estado) VALUES (?,?,?,?,?)`);
    const seed = [
        ['A1', 'CON CITA', 'CM-048732', '10:18 a. m.', 'ATENDIENDO'],
        ['A2', 'CON CITA', 'CM-048733', '10:24 a. m.', 'ESPERA'],
        ['B1', 'SIN CITA', '—', '10:27 a. m.', 'ESPERA'],
        ['A3', 'CON CITA', 'CM-048734', '10:31 a. m.', 'ESPERA'],
        ['B2', 'SIN CITA', '—', '10:34 a. m.', 'ESPERA'],
    ];
    const insertMany = db.transaction((rows) => rows.forEach(r => insert.run(...r)));
    insertMany(seed);
}

module.exports = db;
