// server.js

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const session = require('express-session');
const multer = require('multer'); // Nueva dependencia

const app = express();
const PORT = 3000;

// Configuración de la sesión
app.use(session({
    secret: 'mi-secreto-super-secreto', 
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false }
}));

// Middleware para procesar JSON y servir archivos estáticos
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads'))); // Nueva ruta para servir las imágenes

// Inicialización de la base de datos
const db = new sqlite3.Database(path.join(__dirname, 'productos.db'), (err) => {
    if (err) {
        console.error(err.message);
    }
    console.log('Conectado a la base de datos de productos.');
});

// Crear la tabla de productos si no existe
db.run(`CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    imagen_url TEXT
)`);

// --- Configuración de Multer para subir imágenes ---
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, 'public', 'uploads')); // La carpeta donde se guardarán los archivos
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname)); // Nombre único para el archivo
    }
});

const upload = multer({ storage: storage });

// --- Rutas de la API (Endpoints) ---

// 1. Obtener todos los productos
app.get('/api/productos', (req, res) => {
    db.all('SELECT * FROM productos', [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// 2. Agregar un nuevo producto (protegido)
app.post('/api/productos', (req, res) => {
    if (!req.session.isLoggedIn) {
        return res.status(401).json({ error: 'No autorizado' });
    }
    const { nombre, descripcion, imagen_url } = req.body;
    db.run(`INSERT INTO productos (nombre, descripcion, imagen_url) VALUES (?, ?, ?)`, [nombre, descripcion, imagen_url], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.status(201).json({ id: this.lastID, nombre, descripcion, imagen_url });
    });
});

// 3. Actualizar un producto existente (protegido)
app.put('/api/productos/:id', (req, res) => {
    if (!req.session.isLoggedIn) {
        return res.status(401).json({ error: 'No autorizado' });
    }
    const { nombre, descripcion, imagen_url } = req.body;
    db.run(`UPDATE productos SET nombre = ?, descripcion = ?, imagen_url = ? WHERE id = ?`, 
    [nombre, descripcion, imagen_url, req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Producto actualizado con éxito', changes: this.changes });
    });
});

// 4. Eliminar un producto (protegido)
app.delete('/api/productos/:id', (req, res) => {
    if (!req.session.isLoggedIn) {
        return res.status(401).json({ error: 'No autorizado' });
    }
    db.run(`DELETE FROM productos WHERE id = ?`, req.params.id, function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: 'Producto eliminado con éxito', changes: this.changes });
    });
});

// --- Nueva Ruta para subir imágenes ---
app.post('/upload', upload.single('imagen'), (req, res) => {
    if (!req.session.isLoggedIn) {
        return res.status(401).json({ error: 'No autorizado' });
    }
    if (!req.file) {
        return res.status(400).json({ error: 'No se subió ningún archivo.' });
    }
    // Devolvemos la URL relativa del archivo guardado
    res.json({ imageUrl: `/uploads/${req.file.filename}` });
});

// --- Nuevas Rutas de Autenticación ---

// Ruta para iniciar sesión
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (username === 'admin' && password === 'admin123') {
        req.session.isLoggedIn = true;
        res.json({ success: true });
    } else {
        res.status(401).json({ success: false, message: 'Usuario o contraseña incorrectos.' });
    }
});

// Ruta para cerrar sesión
app.post('/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Middleware para proteger el panel de administración
const checkAuth = (req, res, next) => {
    if (req.session.isLoggedIn) {
        next();
    } else {
        res.redirect('/login.html');
    }
};

// Ruta para servir el panel de administración (ahora protegido)
app.get('/admin', checkAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Iniciar el servidor
app.listen(PORT, () => {
    console.log(`Servidor escuchando en http://localhost:${PORT}`);
    console.log(`Página principal en http://localhost:${PORT}/`);
    console.log(`Panel de administración en http://localhost:${PORT}/admin`);
    console.log(`Para iniciar sesión, usa: Usuario=admin, Contraseña=admin123`);
});