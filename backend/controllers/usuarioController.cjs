const pool = require('../config/database.cjs');
const bcrypt = require('bcryptjs');
const { HttpError, responderError } = require('../utils/http.cjs');
const { validarPassword } = require('../utils/helpers.cjs');

const SELECT_SAFE = 'id, documento, nombre, email, rol, apodo, telefono, cumpleanos, foto, sexo, parentesco, eps, arl, estado, fecha_registro';

const getUsuarios = async (req, res) => {
  try {
    const { rol } = req.query;
    const [rows] = await pool.query(
      `SELECT ${SELECT_SAFE} FROM usuario ${rol ? 'WHERE rol = ?' : ''} ORDER BY nombre`, rol ? [rol] : []);
    res.json(rows);
  } catch (error) {
    responderError(res, error, 'getUsuarios');
  }
};

const getUsuarioById = async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT ${SELECT_SAFE} FROM usuario WHERE id = ?`, [req.params.id]);
    if (!rows.length) throw new HttpError(404, 'Usuario no encontrado');
    res.json(rows[0]);
  } catch (error) {
    responderError(res, error, 'getUsuarioById');
  }
};

// Solo administrador: crea otro administrador desde el panel.
const createAdministrador = async (req, res) => {
  try {
    const { nombre, email, password, telefono, cumpleanos, sexo, eps, arl, documento } = req.body;
    if (!nombre || !email || !password || !sexo) throw new HttpError(400, 'Nombre, correo, contraseña y sexo son obligatorios');
    validarPassword(password);
    const [existe] = await pool.query('SELECT id FROM usuario WHERE email = ?', [email]);
    if (existe.length) throw new HttpError(409, 'Ya existe una cuenta con ese correo');
    const [r] = await pool.query(
      `INSERT INTO usuario (nombre, email, contrasena, rol, telefono, cumpleanos, sexo, eps, arl, documento)
       VALUES (?, ?, ?, 'administrador', ?, ?, ?, ?, ?, ?)`,
      [nombre, email, await bcrypt.hash(password, 10), telefono || null, cumpleanos || null, sexo, eps || null, arl || null, documento || null]);
    const [nuevo] = await pool.query(`SELECT ${SELECT_SAFE} FROM usuario WHERE id = ?`, [r.insertId]);
    res.status(201).json(nuevo[0]);
  } catch (error) {
    responderError(res, error, 'createAdministrador');
  }
};

module.exports = { getUsuarios, getUsuarioById, createAdministrador };
