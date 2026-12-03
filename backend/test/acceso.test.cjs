const { evaluarAcceso } = require('../services/acceso.cjs');

const pago = (tipo, orden, monto, pagado, estado = 'pendiente') => ({
  pago_id: orden, tipo_pago: tipo, orden, requerido_acceso: true, monto, pagado,
  falta: Math.max(monto - pagado, 0), estado
});

describe('evaluarAcceso — qué ve cada estudiante según lo que pagó', () => {
  const pendiente = { estado: 'pendiente' };

  test('sin inscripción', () => {
    const r = evaluarAcceso(null, []);
    expect(r.activo).toBe(false);
    expect(r.situacion).toBe('SIN_INSCRIPCION');
  });

  test('no ha pagado nada: dice cuánto falta de la inscripción', () => {
    const r = evaluarAcceso(pendiente, [pago('inscripcion', 1, 80000, 0), pago('matricula', 2, 150000, 0)]);
    expect(r.activo).toBe(false);
    expect(r.situacion).toBe('PENDIENTE_INSCRIPCION');
    expect(r.mensaje).toBe('Falta pagar la inscripción ($80.000).');
    expect(r.resumen).toEqual({ total: 230000, pagado: 0, falta: 230000 });
    expect(r.siguiente_pago).toMatchObject({ tipo_pago: 'inscripcion', falta: 80000 });
  });

  test('abono parcial de la inscripción: detecta lo que falta y NO pasa', () => {
    const r = evaluarAcceso(pendiente, [pago('inscripcion', 1, 80000, 30000), pago('matricula', 2, 150000, 0)]);
    expect(r.activo).toBe(false);
    expect(r.mensaje).toBe('De la inscripción se han pagado $30.000; faltan $50.000.');
  });

  test('inscripción completa: pasa a pedir la matrícula', () => {
    const r = evaluarAcceso(pendiente, [pago('inscripcion', 1, 80000, 80000, 'pagado'), pago('matricula', 2, 150000, 0)]);
    expect(r.activo).toBe(false);
    expect(r.situacion).toBe('PENDIENTE_MATRICULA');
    expect(r.mensaje).toBe('Inscripción pagada ✓. Falta pagar la matrícula ($150.000).');
  });

  test('matrícula con abono parcial', () => {
    const r = evaluarAcceso(pendiente, [pago('inscripcion', 1, 80000, 80000, 'pagado'), pago('matricula', 2, 150000, 100000)]);
    expect(r.mensaje).toBe('Inscripción pagada ✓. De la matrícula se han pagado $100.000; faltan $50.000.');
  });

  test('inscripción activa: acceso habilitado', () => {
    const r = evaluarAcceso({ estado: 'activa' }, [pago('inscripcion', 1, 80000, 80000, 'pagado'), pago('matricula', 2, 150000, 150000, 'pagado')]);
    expect(r.activo).toBe(true);
    expect(r.situacion).toBe('ACTIVA');
  });

  test('suspendida por mora: informa la deuda vencida', () => {
    const r = evaluarAcceso({ estado: 'suspendida' }, [
      { ...pago('mensualidad', 3, 90000, 0, 'vencido'), requerido_acceso: false }
    ]);
    expect(r.activo).toBe(false);
    expect(r.situacion).toBe('MORA');
    expect(r.mensaje).toContain('$90.000');
  });

  test('retirada y finalizada no tienen acceso', () => {
    expect(evaluarAcceso({ estado: 'retirada' }, []).activo).toBe(false);
    expect(evaluarAcceso({ estado: 'finalizada' }, []).activo).toBe(false);
  });
});
