# Stella Maris — Sistema de Turnos (v2: con servidor y base de datos)

## Qué cambió respecto a tus archivos originales

Tus 3 páginas (`index.html`, `pantalla.html`, `admin.html`) guardaban todo en
`localStorage`, que es **privado de cada navegador**. Por eso no se podían
"vincular de verdad": si abrías `admin.html` en la recepción y `pantalla.html`
en la sala de espera (en otro equipo), cada una tenía su propia copia de los
datos y nunca se verían actualizadas entre sí.

Ahora las 3 páginas siguen siendo las mismas (mismo diseño), pero en vez de
`localStorage` consultan a un **servidor** (`server.js`) que guarda todo en
una **base de datos SQL local** (`data/stellamaris.db`, formato SQLite).
Así, sin importar en qué computadora, tablet o celular se abra cada página,
todas ven exactamente la misma información, en tiempo real.

Se agregó también:
- **Módulo de Publicidad** en `admin.html` (pestaña "📢 Publicidad"): puedes
  subir imágenes o textos/avisos, con su duración, y se muestran en un
  carrusel al costado de `pantalla.html`.
- **Exportar a Excel** desde `admin.html` (botón "Exportar Excel"): descarga
  un `.xlsx` con todos los turnos del día.
- **Sistema de 3 cuentas con permisos distintos** (ver sección 2.1).

## 2.1 Usuarios y permisos

El sistema tiene 3 cuentas fijas para entrar a `admin.html`:

| Usuario     | Contraseña inicial | Qué puede hacer |
|-------------|--------------------|-----------------|
| `RuuulX`    | `RJ7IL043A`         | **Control total**: turnos, publicidad y la pestaña "🔐 Accesos" para cambiar la contraseña de cualquiera de las 3 cuentas. |
| `Director`  | `StellaDir2026`     | Solo la pestaña "📢 Publicidad" (subir/editar/borrar anuncios). No ve quiénes llegaron. |
| `recepcion` | `Recepcion2026`     | Solo la pestaña "🎫 Turnos": ve quiénes llegaron (con folio), registra la llegada de pacientes con cita, atiende turnos manualmente o con el botón "▶ Atender siguiente", y exporta a Excel. No ve publicidad. |

Estas contraseñas solo se usan la **primera vez** que arrancas el sistema
(cuando se crea `data/stellamaris.db`). Después de eso, entra con `RuuulX` y
ve a la pestaña "🔐 Accesos" para cambiar cualquiera de las 3 contraseñas
cuando quieras — ya no dependen del archivo `.env`.

Por seguridad, antes de poner el sistema en producción (sobre todo si vas a
usar la Opción A/B/C de acceso remoto más abajo), te recomiendo entrar con
`RuuulX` y cambiar las 3 contraseñas por unas propias.

### Cómo funcionan los turnos ahora
- **Con cita (A1, A2, A3...)**: cuando un paciente con cita llega, es
  **recepción** quien registra su folio en la pestaña "Turnos" → "Registrar
  llegada con cita", y el sistema genera su turno `A#`. El paciente solo
  necesita escribir ese mismo folio en `index.html` para ver su número.
- **Sin cita (B1, B2, B3...)**: el paciente lo genera él mismo desde
  `index.html`, sin necesidad de folio.
- **Atender**: recepción puede atender un turno específico de la lista
  (botón "ATENDER", para elegir quién sigue fuera de orden) o usar el botón
  verde "▶ Atender siguiente" para avanzar automáticamente al más antiguo en
  espera. En ambos casos, `pantalla.html` se actualiza sola en cuanto
  recepción hace clic (revisa cada 1.2 segundos).
- Todos los turnos quedan guardados en la base de datos del día y se puede
  exportar la lista completa a Excel en cualquier momento.

---

## 1. Requisitos

- Tener instalado **Node.js** (versión 18 o superior) en el equipo que hará
  de "servidor" (puede ser la misma PC de recepción). Descarga:
  https://nodejs.org

## 2. Instalación (una sola vez)

Abre una terminal / símbolo del sistema dentro de esta carpeta y ejecuta:

```bash
npm install
```

Esto descarga las dependencias (Express, SQLite, etc.) dentro de
`node_modules/` — no se incluyeron en el ZIP porque dependen del sistema
operativo.

Luego copia `.env.example` a `.env`:

```bash
cp .env.example .env
```

(Opcional) Si quieres que las contraseñas iniciales de las 3 cuentas sean
distintas a las de la tabla de la sección 2.1, cámbialas en `.env` **antes**
de arrancar el sistema por primera vez. Si no te preocupa esto, puedes
dejarlo así y simplemente cambiar las contraseñas después desde la pestaña
"🔐 Accesos" con el usuario `RuuulX`.

## 3. Arrancar el sistema

```bash
npm start
```

Verás algo como:

```
Stella Maris corriendo en:
  Local:        http://localhost:3000
  En tu red:    http://<IP-de-esta-PC>:3000
```

Deja esa ventana/terminal abierta — es el "servidor" que todas las demás
pantallas van a consultar. Mientras esa ventana esté corriendo, el sistema
funciona (ver sección 6 para dejarlo corriendo siempre, aunque se reinicie
la PC).

---

## 4. Uso dentro de la red local (recepción, sala de espera, etc.)

1. En la PC donde corre `npm start`, averigua su IP local:
   - Windows: `ipconfig` (busca "Dirección IPv4", ej. `192.168.1.50`)
   - Mac/Linux: `ifconfig` o `ip addr`
2. En **cualquier otro equipo/tablet/celular conectado al mismo WiFi/red**,
   abre en el navegador:
   - Recepción / pacientes: `http://192.168.1.50:3000/index.html`
   - Pantalla de sala: `http://192.168.1.50:3000/pantalla.html`
   - Administración: `http://192.168.1.50:3000/admin.html`

Como todo vive en el archivo `data/stellamaris.db` (SQL local, SQLite), el
sistema sigue funcionando perfectamente **aunque no haya internet** — solo
necesita que los equipos estén en la misma red local. Esa es la parte
"estable dentro de la red" que pediste.

### Respaldo de la base de datos
El archivo `data/stellamaris.db` es toda tu información. Para respaldarlo,
simplemente copia ese archivo (puedes hacerlo con el servidor corriendo).
Además, el botón "Exportar Excel" del admin te da un respaldo legible en
`.xlsx` cuando lo necesites, sin tocar la base de datos.

---

## 4.1 ⚠️ Importante si lo subiste a GitHub y "solo se ve el README"

Eso es normal, no es un error: **GitHub solo guarda tu código, no lo ejecuta.**
Es como si subieras los planos de una casa a un archivero — ahí quedan
guardados y seguros, pero la casa no se construye sola. Para que `index.html`,
`pantalla.html` y `admin.html` funcionen de verdad en una URL pública,
necesitas un servicio que sí **ejecute** Node.js (el servidor `server.js`),
conectado a ese mismo repositorio de GitHub. Eso es justo lo que hace Render
(gratis) en la sección 5.1 de abajo.

Dicho de otro modo: GitHub = dónde vive el código. Render = dónde corre el
código. Necesitas ambos, pero son cosas distintas.

## 5. Acceso remoto (ver el sistema desde fuera de la red/clínica)

### 5.1 Desplegarlo en la nube con Render (recomendado, gratis, un clic)

Este proyecto ya trae el archivo `render.yaml`, que le dice a Render cómo
instalar y arrancar todo automáticamente.

1. Sube esta carpeta a un repositorio de **GitHub** (si todavía no lo has
   hecho): crea un repo nuevo en github.com y sube todos estos archivos
   (node_modules NO se sube, ya está excluido en `.gitignore` — Render lo
   instala solo).
2. Entra a **https://render.com** y crea una cuenta (puedes usar tu cuenta
   de GitHub para entrar más rápido).
3. En el Dashboard de Render, da clic en **New → Blueprint**.
4. Selecciona tu repositorio de GitHub. Render va a detectar el archivo
   `render.yaml` solo y va a configurar el servicio automáticamente
   (instalar dependencias, arrancar `node server.js`, generar una clave de
   sesión segura, etc.).
5. Dale **Apply** / **Deploy**. En unos minutos te dará una URL pública,
   algo como `https://stella-maris.onrender.com`.
6. Abre esa URL + `/index.html`, `/pantalla.html` o `/admin.html` — ahí sí
   vas a ver las páginas funcionando de verdad, no el README.

**⚠️ Aviso importante sobre el plan gratis de Render:** en el plan gratis,
los archivos del servicio (incluyendo `data/stellamaris.db`, donde se
guardan los turnos y la publicidad) **se borran cada vez que el servicio se
reinicia** — y Render reinicia el servicio gratis solo cada vez que pasan 15
minutos sin visitas, o cada vez que vuelves a desplegar. Es perfecto para
**probar que todo funciona en línea**, pero no para guardar información real
de pacientes a largo plazo. Para eso tienes dos caminos:
- Pasar ese mismo servicio a un **plan de pago de Render** (desde ahí sí
  puedes agregarle un "disco persistente" que no se borra nunca), o
- Pedirme que adapte el sistema para guardar los datos en una base de datos
  **Postgres gratuita de Render** en vez de en el archivo SQLite — esa sí
  persiste siempre, incluso en el plan gratis. Es un cambio que puedo hacer
  por ti si me lo pides.

### 5.2 Otras formas de acceso remoto (si no quieres usar Render)

Si prefieres mantener el servidor corriendo en una PC de la clínica en vez
de en la nube, tienes estas 2 alternativas:

### Opción A (recomendada): Cloudflare Tunnel — gratis, sin abrir puertos
En la misma PC servidor, instala `cloudflared` y ejecuta:

```bash
cloudflared tunnel --url http://localhost:3000
```

Esto te da una URL pública tipo `https://algo-random.trycloudflare.com` que
funciona desde cualquier lugar del mundo, sin tocar el router. Es la opción
más simple para empezar y es gratuita. (Para una URL fija/permanente se
necesita una cuenta gratuita de Cloudflare y un dominio propio — lo puedo
ayudar a configurar si lo deseas.)

### Opción B: Port forwarding + IP/DNS dinámico
Configuras el router de la clínica para redirigir el puerto 3000 hacia la PC
servidor, y usas un servicio de DNS dinámico (No-IP, DuckDNS) si tu internet
no tiene IP fija. Es gratis pero expone directamente tu red — asegúrate de
tener la clave del admin bien protegida (paso 2) y, si es posible, HTTPS.

(Si en cambio quieres que viva "en internet" todo el tiempo sin depender de
una PC encendida, esa es justo la Opción de Render de la sección 5.1, o un
VPS como DigitalOcean — dime si quieres que te prepare los pasos para un VPS
en particular.)

**Importante de seguridad:** cualquiera que tenga la URL pública y las
credenciales del admin puede gestionar los turnos y la publicidad, así que:
cambia las 3 contraseñas (pestaña "Accesos" con `RuuulX`) apenas puedas, no
compartas esa URL salvo con tu personal, y preferentemente usa siempre
Render o Cloudflare Tunnel (ambos vienen con HTTPS incluido).

---

## 6. Dejarlo corriendo siempre (sin que se cierre al cerrar la terminal)

Para que el servidor no se detenga si cierras la ventana o reinicias la PC,
instala PM2 (gestor de procesos para Node.js):

```bash
npm install -g pm2
pm2 start server.js --name stella-maris
pm2 save
pm2 startup     # sigue las instrucciones que te muestra para autoarranque
```

---

## 7. Sobre "SQL local o Excel"

Se usó **SQLite** como motor SQL: es una base de datos SQL real (tablas,
relaciones, consultas) pero que vive en un solo archivo (`data/stellamaris.db`)
sin necesitar instalar un servidor de base de datos aparte (ni MySQL ni SQL
Server) — ideal para una sola clínica/PC. El botón "Exportar Excel" cubre la
parte de Excel para reportes/respaldos manuales.

Si en el futuro necesitas que **varias sucursales** compartan la misma base
de datos (no solo una red local), se recomienda migrar de SQLite a un motor
como MySQL o PostgreSQL en un servidor central — el código está organizado
en `db.js` justamente para que ese cambio sea sencillo cuando llegue el
momento.

---

## Estructura del proyecto

```
stella-maris/
├── server.js          # Servidor Express + todas las rutas de la API
├── db.js              # Conexión y esquema de la base de datos SQL (SQLite)
├── package.json
├── .env.example        # Copiar a .env y configurar usuario/clave admin
├── data/
│   └── stellamaris.db  # (se crea solo) tu base de datos
└── public/
    ├── index.html       # Solicitar turno (pacientes)
    ├── pantalla.html     # Pantalla de sala + publicidad
    └── admin.html        # Panel de administración + publicidad + Excel
```
