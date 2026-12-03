// Traduce errores de MySQL/MariaDB a respuestas HTTP entendibles. Los
// triggers de reglas de negocio usan SIGNAL SQLSTATE '45000' con un mensaje
// ya redactado para el usuario: se reenvía tal cual.
const MENSAJES_CHECK = {
  chk_rango_edad: 'La edad mínima no puede ser mayor que la edad máxima',
  chk_valor_base: 'El valor no puede ser negativo',
  chk_rango_desempeno: 'El puntaje mínimo no puede ser mayor que el máximo',
  chk_cupo: 'El cupo máximo debe ser mayor a 0',
  chk_horas: 'La hora de fin debe ser posterior a la hora de inicio',
  chk_monto_pago: 'El monto debe ser mayor a 0',
  chk_monto_tx: 'El monto debe ser mayor a 0',
  chk_calificacion: 'La calificación debe estar entre 0 y 10',
  chk_sancion_temporal: 'Una suspensión temporal necesita una fecha de finalización',
  chk_sancion_fechas: 'La fecha de finalización debe ser posterior a la de inicio'
};

function mapDbError(error) {
  if (error.sqlState === '45000') {
    return { status: 400, body: { error: error.sqlMessage || 'La operación viola una regla de negocio' } };
  }
  // Restricción CHECK incumplida. El driver le pone nombres distintos según el motor (MySQL: errno 3819,
  // MariaDB: 4025), así que se reconoce por número y por mensaje, y se explica cuál regla falló.
  if (error.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || error.code === 'ER_CONSTRAINT_FAILED'
      || error.errno === 3819 || error.errno === 4025 || /CONSTRAINT `?chk_\w+`? failed/i.test(error.message || '')) {
    const nombre = /(chk_\w+)/.exec(error.sqlMessage || error.message || '')?.[1];
    return { status: 400, body: { error: MENSAJES_CHECK[nombre] || 'Un valor enviado no cumple una regla de validación de la base de datos' } };
  }
  if (error.code === 'ER_DUP_ENTRY') {
    return { status: 409, body: { error: 'Ya existe un registro con esos datos (llave duplicada)' } };
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_NO_REFERENCED_ROW') {
    return { status: 400, body: { error: 'Uno de los datos referenciados (curso, profesor, estudiante...) no existe' } };
  }
  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
    return { status: 409, body: { error: 'No se puede eliminar: tiene registros asociados (inscripciones, notas, asistencias...)' } };
  }
  if (error.code === 'ER_BAD_FIELD_ERROR') {
    return { status: 500, body: { error: 'Falta aplicar el script de base de datos actualizado (columna no encontrada).' } };
  }
  if (error.code === 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD' || error.code === 'WARN_DATA_TRUNCATED' || error.code === 'ER_TRUNCATED_WRONG_VALUE') {
    return { status: 400, body: { error: 'Uno de los valores enviados no es válido para ese campo' } };
  }
  if (error.code === 'ER_DATA_TOO_LONG') {
    return { status: 400, body: { error: 'Alguno de los campos enviados es demasiado largo' } };
  }
  return { status: 500, body: { error: 'Error del servidor' } };
}

module.exports = { mapDbError };
