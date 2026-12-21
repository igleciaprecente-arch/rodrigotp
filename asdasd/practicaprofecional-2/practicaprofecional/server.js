import express from 'express';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const JWT_SECRET = 'clave_secreta_red_local_drugstore_2026';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

//  INICIALIZACIÓN DE BASE DE DATOS LOCAL
const db = new Database('stock_drugstore.db');
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    rol TEXT DEFAULT 'OPERADOR',
    activo INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS logs_acceso (
    id_log INTEGER PRIMARY KEY AUTOINCREMENT,
    id_usuario INTEGER NOT NULL,
    accion TEXT NOT NULL,
    ip_local TEXT,
    fecha_hora DATETIME DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
  );

  CREATE TABLE IF NOT EXISTS categorias (
    id_categoria INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    descripcion TEXT,
    activa INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS productos (
    id_producto INTEGER PRIMARY KEY AUTOINCREMENT,
    id_categoria INTEGER NOT NULL,
    codigo_barras TEXT UNIQUE,
    nombre TEXT NOT NULL,
    precio_venta REAL NOT NULL,
    stock_actual INTEGER NOT NULL DEFAULT 0,
    stock_minimo INTEGER NOT NULL DEFAULT 5,
    activo INTEGER DEFAULT 1,
    FOREIGN KEY (id_categoria) REFERENCES categorias(id_categoria)
  );

  CREATE TABLE IF NOT EXISTS movimientos_stock (
    id_movimiento INTEGER PRIMARY KEY AUTOINCREMENT,
    id_producto INTEGER NOT NULL,
    id_usuario INTEGER NOT NULL,
    tipo_movimiento TEXT NOT NULL,
    cantidad INTEGER NOT NULL,
    stock_anterior INTEGER NOT NULL,
    stock_nuevo INTEGER NOT NULL,
    observacion TEXT,
    fecha_hora DATETIME DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_producto) REFERENCES productos(id_producto),
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
  );
`);

// Crear usuario admin inicial si no existe
const adminExiste = db.prepare('SELECT id_usuario FROM usuarios WHERE username = ?').get('admin');
if (!adminExiste) {
  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare('INSERT INTO usuarios (nombre, username, password_hash, rol) VALUES (?, ?, ?, ?)')
    .run('Administrador Principal', 'admin', hash, 'ADMIN');
  db.prepare('INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)')
    .run('General', 'Categoría general del drugstore');
}

//  MIDDLEWARE DE AUTENTICACIÓN

function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Token requerido' });

  const token = authHeader.split(' ')[1];
  try {
    req.usuario = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(403).json({ error: 'Sesión inválida o expirada' });
  }
}


// RUTAS DE AUTENTICACIÓN Y LOGS

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM usuarios WHERE username = ? AND activo = 1').get(username);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
  }

  const token = jwt.sign(
    { id_usuario: user.id_usuario, username: user.username, nombre: user.nombre, rol: user.rol },
    JWT_SECRET,
    { expiresIn: '12h' }
  );

  db.prepare('INSERT INTO logs_acceso (id_usuario, accion, ip_local) VALUES (?, ?, ?)')
    .run(user.id_usuario, 'LOGIN', req.ip);

  res.json({ token, usuario: { id_usuario: user.id_usuario, nombre: user.nombre, rol: user.rol } });
});

app.post('/api/auth/logout', verificarToken, (req, res) => {
  db.prepare('INSERT INTO logs_acceso (id_usuario, accion, ip_local) VALUES (?, ?, ?)')
    .run(req.usuario.id_usuario, 'LOGOUT', req.ip);
  res.json({ mensaje: 'Logout registrado correctamente' });
});

app.get('/api/logs', verificarToken, (req, res) => {
  const logs = db.prepare(`
    SELECT l.id_log, u.nombre, u.username, l.accion, l.ip_local, l.fecha_hora
    FROM logs_acceso l
    JOIN usuarios u ON l.id_usuario = u.id_usuario
    ORDER BY l.id_log DESC LIMIT 100
  `).all();
  res.json(logs);
});


//  ABM DE USUARIOS

app.get('/api/usuarios', verificarToken, (req, res) => {
  const usuarios = db.prepare('SELECT id_usuario, nombre, username, rol, activo FROM usuarios').all();
  res.json(usuarios);
});

app.post('/api/usuarios', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'ADMIN') return res.status(403).json({ error: 'Solo administradores' });
  const { nombre, username, password, rol } = req.body;
  try {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare('INSERT INTO usuarios (nombre, username, password_hash, rol) VALUES (?, ?, ?, ?)')
      .run(nombre, username, hash, rol || 'OPERADOR');
    res.json({ mensaje: 'Usuario creado' });
  } catch (e) {
    res.status(400).json({ error: 'El nombre de usuario ya existe' });
  }
});

app.put('/api/usuarios/:id', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'ADMIN') return res.status(403).json({ error: 'Solo administradores' });
  const { nombre, rol, activo, password } = req.body;
  if (password) {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare('UPDATE usuarios SET nombre = ?, rol = ?, activo = ?, password_hash = ? WHERE id_usuario = ?')
      .run(nombre, rol, activo ? 1 : 0, hash, req.params.id);
  } else {
    db.prepare('UPDATE usuarios SET nombre = ?, rol = ?, activo = ? WHERE id_usuario = ?')
      .run(nombre, rol, activo ? 1 : 0, req.params.id);
  }
  res.json({ mensaje: 'Usuario actualizado' });
});


//  ABM DE CATEGORÍAS

app.get('/api/categorias', verificarToken, (req, res) => {
  const categorias = db.prepare('SELECT * FROM categorias WHERE activa = 1 ORDER BY nombre').all();
  res.json(categorias);
});

app.post('/api/categorias', verificarToken, (req, res) => {
  const { nombre, descripcion } = req.body;
  try {
    db.prepare('INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)').run(nombre, descripcion || '');
    res.json({ mensaje: 'Categoría creada' });
  } catch {
    res.status(400).json({ error: 'La categoría ya existe' });
  }
});

app.put('/api/categorias/:id', verificarToken, (req, res) => {
  const { nombre, descripcion } = req.body;
  db.prepare('UPDATE categorias SET nombre = ?, descripcion = ? WHERE id_categoria = ?')
    .run(nombre, descripcion, req.params.id);
  res.json({ mensaje: 'Categoría actualizada' });
});

app.delete('/api/categorias/:id', verificarToken, (req, res) => {
  db.prepare('UPDATE categorias SET activa = 0 WHERE id_categoria = ?').run(req.params.id);
  res.json({ mensaje: 'Categoría eliminada' });
});


// ABM DE PRODUCTOS Y MOVIMIENTOS DE STOCK

app.get('/api/productos', verificarToken, (req, res) => {
  const productos = db.prepare(`
    SELECT p.*, c.nombre AS categoria_nombre
    FROM productos p
    JOIN categorias c ON p.id_categoria = c.id_categoria
    WHERE p.activo = 1
    ORDER BY p.nombre
  `).all();
  res.json(productos);
});

app.post('/api/productos', verificarToken, (req, res) => {
  const { id_categoria, codigo_barras, nombre, precio_venta, stock_actual, stock_minimo } = req.body;

  const crearProductoTx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO productos (id_categoria, codigo_barras, nombre, precio_venta, stock_actual, stock_minimo)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id_categoria, codigo_barras || null, nombre, precio_venta, stock_actual || 0, stock_minimo || 5);

    if (Number(stock_actual) > 0) {
      db.prepare(`
        INSERT INTO movimientos_stock (id_producto, id_usuario, tipo_movimiento, cantidad, stock_anterior, stock_nuevo, observacion)
        VALUES (?, ?, 'ALTA', ?, 0, ?, 'Stock inicial al crear producto')
      `).run(info.lastInsertRowid, req.usuario.id_usuario, stock_actual, stock_actual);
    }
  });

  try {
    crearProductoTx();
    res.json({ mensaje: 'Producto registrado' });
  } catch (err) {
    res.status(400).json({ error: 'Error al crear producto (verifique código de barras duplicado)' });
  }
});

app.put('/api/productos/:id', verificarToken, (req, res) => {
  const { id_categoria, codigo_barras, nombre, precio_venta, stock_minimo } = req.body;
  db.prepare(`
    UPDATE productos
    SET id_categoria = ?, codigo_barras = ?, nombre = ?, precio_venta = ?, stock_minimo = ?
    WHERE id_producto = ?
  `).run(id_categoria, codigo_barras || null, nombre, precio_venta, stock_minimo, req.params.id);
  res.json({ mensaje: 'Producto modificado' });
});

app.delete('/api/productos/:id', verificarToken, (req, res) => {
  db.prepare('UPDATE productos SET activo = 0 WHERE id_producto = ?').run(req.params.id);
  res.json({ mensaje: 'Producto dado de baja' });
});

// Registrar Movimiento de Stock
app.post('/api/stock/movimiento', verificarToken, (req, res) => {
  const { id_producto, tipo_movimiento, cantidad, observacion } = req.body;

  const ejecutarMovimiento = db.transaction(() => {
    const prod = db.prepare('SELECT stock_actual FROM productos WHERE id_producto = ?').get(id_producto);
    if (!prod) throw new Error('Producto no encontrado');
    const cant = Number(cantidad);
    let stock_nuevo = prod.stock_actual;
    if (tipo_movimiento === 'ALTA') stock_nuevo += cant;
    else if (tipo_movimiento === 'BAJA') stock_nuevo -= cant;
    else if (tipo_movimiento === 'MODIFICACION') stock_nuevo = cant;
    else throw new Error('Tipo de movimiento inválido');
    if (stock_nuevo < 0) throw new Error('El stock no puede quedar en negativo');
    db.prepare('UPDATE productos SET stock_actual = ? WHERE id_producto = ?').run(stock_nuevo, id_producto);
    db.prepare(`
      INSERT INTO movimientos_stock (id_producto, id_usuario, tipo_movimiento, cantidad, stock_anterior, stock_nuevo, observacion)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id_producto, req.usuario.id_usuario, tipo_movimiento, cant, prod.stock_actual, stock_nuevo, observacion || '');
    return stock_nuevo;
  });

  try {
    const stock_nuevo = ejecutarMovimiento();
    res.json({ mensaje: 'Movimiento registrado', stock_nuevo });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});


//  REPORTES CON FILTROS

app.get('/api/reportes/movimientos', verificarToken, (req, res) => {
  const { desde, hasta, id_categoria, id_producto, tipo } = req.query;
  let query = `
    SELECT m.id_movimiento, m.fecha_hora, m.tipo_movimiento, m.cantidad,
           m.stock_anterior, m.stock_nuevo, m.observacion,
           p.nombre AS producto, p.codigo_barras,
           c.nombre AS categoria,
           u.nombre AS usuario
    FROM movimientos_stock m
    JOIN productos p ON m.id_producto = p.id_producto
    JOIN categorias c ON p.id_categoria = c.id_categoria
    JOIN usuarios u ON m.id_usuario = u.id_usuario
    WHERE 1=1
  `;
  const params = [];
  if (desde) { query += ' AND date(m.fecha_hora) >= date(?)'; params.push(desde); }
  if (hasta) { query += ' AND date(m.fecha_hora) <= date(?)'; params.push(hasta); }
  if (id_categoria) { query += ' AND p.id_categoria = ?'; params.push(id_categoria); }
  if (id_producto) { query += ' AND p.id_producto = ?'; params.push(id_producto); }
  if (tipo) { query += ' AND m.tipo_movimiento = ?'; params.push(tipo); }
  query += ' ORDER BY m.id_movimiento DESC';
  const resultados = db.prepare(query).all(...params);
  res.json(resultados);
});

//  INICIAR SERVIDOR EN RED LOCAL (LAN)

app.listen(PORT, '0.0.0.0', () => {
  const interfaces = os.networkInterfaces();
  let ipLocal = 'localhost';
  for (const iface of Object.values(interfaces)) {
    for (const config of iface) {
      if (config.family === 'IPv4' && !config.internal) {
        ipLocal = config.address;
      }
    }
  }
  console.log('==================================================');
  console.log(' Sistema de Control de Stock (Modo Red Local LAN)');
  console.log(` Acceso local:   http://localhost:${PORT}`);
  console.log(` Acceso en LAN:  http://${ipLocal}:${PORT}`);
  console.log(' Usuario inicial: admin | Contraseña: admin123');
  console.log('==================================================');
});
