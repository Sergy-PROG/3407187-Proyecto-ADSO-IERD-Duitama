const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'escuela_futbol',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  // Tildes/eñes (incluidos los mensajes SIGNAL de los triggers) llegan bien.
  charset: 'utf8mb4',
  // Las columnas DATE llegan como 'YYYY-MM-DD' (texto). Con objetos Date, la
  // zona horaria corre el día (15/09 se ve como 14/09 en Colombia).
  dateStrings: ['DATE'],
  // DECIMAL llega como número (no como "80000.00").
  decimalNumbers: true
});

module.exports = pool;
