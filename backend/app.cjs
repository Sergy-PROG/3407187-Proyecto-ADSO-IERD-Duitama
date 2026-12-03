const express = require('express');
const cors = require('cors');
const pool = require('./config/database.cjs');

// La app se construye aparte del arranque (server.cjs) para poder probarla
// con supertest sin abrir un puerto.
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1); // detrás de Caddy/Nginx: usa la IP real del cliente

const origenes = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors(origenes.length ? { origin: origenes } : {}));
app.use(express.json({ limit: '3mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', message: 'Servidor funcionando correctamente', db: 'OK' });
  } catch (_error) {
    res.status(503).json({ status: 'ERROR', message: 'Sin conexión a la base de datos', db: 'ERROR' });
  }
});

app.use('/api', require('./routes/index.cjs'));

app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo enviado es demasiado grande (máximo 3 MB).' });
  console.error('Error no controlado:', err);
  res.status(500).json({ error: 'Error del servidor' });
});

module.exports = app;
