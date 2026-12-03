const pool = require('../config/database.cjs');
const { HttpError, responderError } = require('../utils/http.cjs');

// Fábrica de CRUD para los catálogos simples (misma lógica, distinta tabla).
function crearCrud({ tabla, pk, campos, requeridos, orden, normalizar = {} }) {
  const leer = async (id) => (await pool.query(`SELECT * FROM ${tabla} WHERE ${pk} = ?`, [id]))[0][0];
  const valoresDe = (body) => {
    const out = {};
    for (const campo of campos) {
      if (body[campo] !== undefined) out[campo] = normalizar[campo] ? normalizar[campo](body[campo]) : body[campo];
    }
    return out;
  };

  return {
    listar: async (_req, res) => {
      try {
        const [rows] = await pool.query(`SELECT * FROM ${tabla} ORDER BY ${orden}`);
        res.json(rows);
      } catch (error) { responderError(res, error, `listar ${tabla}`); }
    },
    crear: async (req, res) => {
      try {
        const valores = valoresDe(req.body);
        for (const r of requeridos) {
          if (valores[r] === undefined || valores[r] === '' || valores[r] === null) throw new HttpError(400, `El campo "${r}" es obligatorio`);
        }
        const cols = Object.keys(valores);
        const [r] = await pool.query(`INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(valores));
        res.status(201).json(await leer(r.insertId));
      } catch (error) { responderError(res, error, `crear ${tabla}`); }
    },
    actualizar: async (req, res) => {
      try {
        const valores = valoresDe(req.body);
        const cols = Object.keys(valores);
        if (!cols.length) throw new HttpError(400, 'No hay campos para actualizar');
        const [r] = await pool.query(`UPDATE ${tabla} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${pk} = ?`, [...Object.values(valores), req.params.id]);
        if (!r.affectedRows) throw new HttpError(404, 'No encontrado');
        res.json(await leer(req.params.id));
      } catch (error) { responderError(res, error, `actualizar ${tabla}`); }
    },
    eliminar: async (req, res) => {
      try {
        await pool.query(`DELETE FROM ${tabla} WHERE ${pk} = ?`, [req.params.id]);
        res.json({ success: true });
      } catch (error) { responderError(res, error, `eliminar ${tabla}`); }
    }
  };
}

const especialidades = crearCrud({ tabla: 'especialidad', pk: 'especialidad_id', campos: ['nombre'], requeridos: ['nombre'], orden: 'nombre' });
const categorias = crearCrud({
  tabla: 'categoria', pk: 'categoria_id', campos: ['nombre', 'edad_minima', 'edad_maxima'],
  requeridos: ['nombre', 'edad_minima', 'edad_maxima'], orden: 'edad_minima',
  normalizar: { edad_minima: Number, edad_maxima: Number }
});
const campos = crearCrud({ tabla: 'campo', pk: 'campo_id', campos: ['nombre', 'ubicacion'], requeridos: ['nombre'], orden: 'nombre' });
const tiposPago = crearCrud({
  tabla: 'tipo_pago', pk: 'tipo_pago_id', campos: ['nombre', 'valor_base', 'requerido_acceso', 'orden'],
  requeridos: ['nombre'], orden: 'orden, nombre',
  normalizar: { valor_base: Number, requerido_acceso: (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0), orden: Number }
});

const listarDesempenos = async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM desempeno ORDER BY punto_min DESC');
    res.json(rows);
  } catch (error) { responderError(res, error, 'listarDesempenos'); }
};

module.exports = { especialidades, categorias, campos, tiposPago, listarDesempenos };
