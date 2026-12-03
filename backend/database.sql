-- =========================================================
-- BASE DE DATOS: ESCUELA DE FÚTBOL — v2.1
-- Motor: MySQL 8+ (probado también en MariaDB 10.11)
-- Roles: administrador, profesor, estudiante, acudiente
--        (columna `usuario.rol`, ya NO son tablas separadas)
-- =========================================================
--
-- RESUMEN DE DISEÑO
--  * `usuario` unificado (sin tablas por rol).
--  * Cursos mixtos: sin género, sin trigger de género.
--  * `inscripcion` = relación estudiante-curso CON historia (fechas y
--    estado). Fusiona las tablas "Inscripcion" y "matricula" del
--    diagrama original (guardaban lo mismo dos veces).
--  * Pagos = OBLIGACIÓN (`pago`: cuánto se debe y de qué) separada de
--    sus MOVIMIENTOS (`transaccion_pago`: abonos reales, aprobados o
--    no por la pasarela). Saldo = monto - suma de abonos aprobados
--    (vista_saldo_pago). Así se detecta si "falta dinero".
--  * Acceso por pago AUTOMÁTICO en la base de datos: cuando todos los
--    pagos de tipos con `requerido_acceso` (inscripción, matrícula)
--    quedan en 'pagado', la inscripción pasa de 'pendiente' a
--    'activa'. Si hay pagos vencidos, pasa a 'suspendida'.
--  * Asistencia en encabezado + detalle (no repite curso/fecha/profesor
--    por cada estudiante).

CREATE DATABASE IF NOT EXISTS escuela_futbol
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE escuela_futbol;

-- Charset de ESTA sesión: sin esto los mensajes en español de los
-- triggers (SIGNAL) quedan mal codificados de forma permanente.
SET NAMES utf8mb4;

-- =========================================================
-- 1. USUARIO (unificado)
-- =========================================================
-- Los campos que antes eran de un solo rol (eps/arl, documento,
-- parentesco) viven aquí y quedan NULL para los roles que no los usan
-- (herencia de tabla única: compensación deliberada, no redundancia).
CREATE TABLE usuario (
    id                      INT AUTO_INCREMENT PRIMARY KEY,
    documento               VARCHAR(20)  NULL UNIQUE,
    nombre                  VARCHAR(100) NOT NULL,
    email                   VARCHAR(100) NOT NULL UNIQUE,
    contrasena              VARCHAR(255) NOT NULL,
    rol                     ENUM('administrador','profesor','estudiante','acudiente') NOT NULL,
    apodo                   VARCHAR(50)  NULL,
    telefono                VARCHAR(20)  NULL,
    cumpleanos              DATE         NULL,
    foto                    MEDIUMTEXT   NULL, -- la foto de perfil llega como data URL (base64); el backend limita su tamaño
    sexo                    ENUM('masculino','femenino') NOT NULL,
    parentesco              VARCHAR(50)  NULL,
    estado                  ENUM('activo','inactivo') NOT NULL DEFAULT 'activo', -- estado de la CUENTA; el estado del estudiante en un curso vive en inscripcion.estado
    eps                     VARCHAR(100) NULL,
    arl                     VARCHAR(100) NULL,
    fecha_registro          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reset_password_token    VARCHAR(255) NULL,
    reset_password_expires  DATETIME NULL,
    politicas_version       VARCHAR(10)  NULL,   -- versión de las normas y política de privacidad aceptada
    politicas_aceptadas_at  DATETIME     NULL,
    CONSTRAINT chk_parentesco_solo_acudiente
        CHECK (parentesco IS NULL OR rol = 'acudiente')
) ENGINE=InnoDB;

CREATE INDEX idx_usuario_rol ON usuario(rol);

CREATE TABLE historial_foto (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id    INT NOT NULL,
    foto_url      MEDIUMTEXT NOT NULL,
    fecha_cambio  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- 2. CATÁLOGOS
-- =========================================================
CREATE TABLE especialidad (
    especialidad_id  INT AUTO_INCREMENT PRIMARY KEY,
    nombre           VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE categoria (
    categoria_id   INT AUTO_INCREMENT PRIMARY KEY,
    nombre         VARCHAR(50) NOT NULL UNIQUE,
    edad_minima    INT NOT NULL,
    edad_maxima    INT NOT NULL,
    CONSTRAINT chk_rango_edad CHECK (edad_minima <= edad_maxima)
) ENGINE=InnoDB;

-- Canchas/sedes: evita repetir el nombre del lugar como texto libre.
CREATE TABLE campo (
    campo_id   INT AUTO_INCREMENT PRIMARY KEY,
    nombre     VARCHAR(100) NOT NULL,
    ubicacion  VARCHAR(255) NULL
) ENGINE=InnoDB;

-- Conceptos de cobro. Los datos del cobro viven aquí (no en el código):
--  * valor_base         : precio por defecto al generar la obligación
--  * requerido_acceso   : si debe estar pagado para que el estudiante entre
--  * orden              : orden obligatorio de pago (inscripción antes que matrícula)
CREATE TABLE tipo_pago (
    tipo_pago_id      INT AUTO_INCREMENT PRIMARY KEY,
    nombre            VARCHAR(50) NOT NULL UNIQUE,
    valor_base        DECIMAL(10,2) NOT NULL DEFAULT 0,
    requerido_acceso  BOOLEAN NOT NULL DEFAULT FALSE,
    orden             INT NOT NULL DEFAULT 100,
    CONSTRAINT chk_valor_base CHECK (valor_base >= 0)
) ENGINE=InnoDB;

-- Rangos de desempeño (para etiquetar una calificación: 8.5 -> "Bueno").
CREATE TABLE desempeno (
    desempeno_id  INT AUTO_INCREMENT PRIMARY KEY,
    nombre        VARCHAR(50) NOT NULL,
    descripcion   VARCHAR(255) NULL,
    punto_min     DECIMAL(4,2) NOT NULL,
    punto_max     DECIMAL(4,2) NOT NULL,
    CONSTRAINT chk_rango_desempeno CHECK (punto_min <= punto_max)
) ENGINE=InnoDB;

-- =========================================================
-- 3. PROFESOR <-> ESPECIALIDAD
-- =========================================================
-- (Que profesor_id tenga rol='profesor' lo valida el backend: un CHECK
-- no puede consultar otra tabla.)
CREATE TABLE profesor_especialidad (
    profesor_id      INT NOT NULL,
    especialidad_id  INT NOT NULL,
    PRIMARY KEY (profesor_id, especialidad_id),
    FOREIGN KEY (profesor_id) REFERENCES usuario(id) ON DELETE CASCADE,
    FOREIGN KEY (especialidad_id) REFERENCES especialidad(especialidad_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- 4. CURSOS (mixtos)
-- =========================================================
CREATE TABLE curso (
    curso_id      INT AUTO_INCREMENT PRIMARY KEY,
    categoria_id  INT NOT NULL,
    nombre_grupo  VARCHAR(10) NOT NULL,
    profesor_id   INT NULL,
    cupo_maximo   INT NOT NULL DEFAULT 25,
    FOREIGN KEY (categoria_id) REFERENCES categoria(categoria_id),
    FOREIGN KEY (profesor_id) REFERENCES usuario(id) ON DELETE SET NULL,
    UNIQUE KEY uq_categoria_grupo (categoria_id, nombre_grupo),
    CONSTRAINT chk_cupo CHECK (cupo_maximo > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_curso_profesor ON curso(profesor_id);

-- =========================================================
-- 5. HORARIOS
-- =========================================================
CREATE TABLE horario (
    horario_id   INT AUTO_INCREMENT PRIMARY KEY,
    curso_id     INT NOT NULL,
    dia_semana   ENUM('lunes','martes','miercoles','jueves','viernes','sabado','domingo') NOT NULL,
    hora_inicio  TIME NOT NULL,
    hora_fin     TIME NOT NULL,
    campo_id     INT NULL,
    FOREIGN KEY (curso_id) REFERENCES curso(curso_id) ON DELETE CASCADE,
    FOREIGN KEY (campo_id) REFERENCES campo(campo_id) ON DELETE SET NULL,
    UNIQUE KEY uq_horario_curso_dia (curso_id, dia_semana, hora_inicio),
    CONSTRAINT chk_horas CHECK (hora_inicio < hora_fin)
) ENGINE=InnoDB;

CREATE TABLE horario_excepcion (
    horario_excepcion_id  INT AUTO_INCREMENT PRIMARY KEY,
    horario_id            INT NOT NULL,
    fecha_original        DATE NOT NULL,
    tipo                  ENUM('cancelado','reprogramado') NOT NULL,
    fecha_nueva           DATE NULL,
    hora_inicio_nueva     TIME NULL,
    hora_fin_nueva        TIME NULL,
    campo_nuevo_id        INT NULL,
    profesor_sustituto_id INT NULL,
    motivo                VARCHAR(200) NULL,
    FOREIGN KEY (horario_id) REFERENCES horario(horario_id) ON DELETE CASCADE,
    FOREIGN KEY (campo_nuevo_id) REFERENCES campo(campo_id) ON DELETE SET NULL,
    FOREIGN KEY (profesor_sustituto_id) REFERENCES usuario(id) ON DELETE SET NULL,
    UNIQUE KEY uq_excepcion (horario_id, fecha_original)
) ENGINE=InnoDB;

-- =========================================================
-- 6. INSCRIPCIÓN
-- =========================================================
--  'pendiente'  = registrada, falta pagar lo requerido (inscripción/matrícula)
--  'activa'     = pagos requeridos completos: el estudiante tiene acceso
--  'suspendida' = hay pagos vencidos (la pone el sistema; reversible)
--  'finalizada' = terminó el ciclo
--  'retirada'   = retiro manual
CREATE TABLE inscripcion (
    inscripcion_id     INT AUTO_INCREMENT PRIMARY KEY,
    estudiante_id      INT NOT NULL,
    curso_id           INT NOT NULL,
    fecha_inscripcion  DATE NOT NULL DEFAULT (CURRENT_DATE),
    fecha_inicio       DATE NULL,
    fecha_fin          DATE NULL,
    estado             ENUM('pendiente','activa','suspendida','finalizada','retirada') NOT NULL DEFAULT 'pendiente',
    FOREIGN KEY (estudiante_id) REFERENCES usuario(id) ON DELETE CASCADE,
    FOREIGN KEY (curso_id) REFERENCES curso(curso_id)
) ENGINE=InnoDB;

CREATE INDEX idx_inscripcion_estudiante ON inscripcion(estudiante_id);
CREATE INDEX idx_inscripcion_curso ON inscripcion(curso_id);

-- =========================================================
-- 7. ESTUDIANTE <-> ACUDIENTE (N:M)
-- =========================================================
CREATE TABLE estudiante_acudiente (
    acudiente_id   INT NOT NULL,
    estudiante_id  INT NOT NULL,
    activo         BOOLEAN NOT NULL DEFAULT TRUE,
    principal      BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (acudiente_id, estudiante_id),
    FOREIGN KEY (acudiente_id) REFERENCES usuario(id) ON DELETE CASCADE,
    FOREIGN KEY (estudiante_id) REFERENCES usuario(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- 8. PAGOS: obligación + transacciones
-- =========================================================
-- Obligación: "esta inscripción debe $X por este concepto".
CREATE TABLE pago (
    pago_id           INT AUTO_INCREMENT PRIMARY KEY,
    inscripcion_id    INT NOT NULL,
    tipo_pago_id      INT NOT NULL,
    monto             DECIMAL(10,2) NOT NULL,
    estado            ENUM('pendiente','pagado','vencido') NOT NULL DEFAULT 'pendiente',
    fecha_vencimiento DATE NULL,
    fecha_pago        DATE NULL,
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inscripcion_id) REFERENCES inscripcion(inscripcion_id) ON DELETE CASCADE,
    FOREIGN KEY (tipo_pago_id) REFERENCES tipo_pago(tipo_pago_id),
    CONSTRAINT chk_monto_pago CHECK (monto > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_pago_inscripcion ON pago(inscripcion_id);
CREATE INDEX idx_pago_estado ON pago(estado);

-- Movimiento de dinero (un abono). `referencia` es única y es la que
-- viaja a la pasarela; `usuario_id` = quién inició/registró el pago.
CREATE TABLE transaccion_pago (
    transaccion_id           INT AUTO_INCREMENT PRIMARY KEY,
    pago_id                  INT NOT NULL,
    usuario_id               INT NULL,
    referencia               VARCHAR(64) NOT NULL UNIQUE,
    monto                    DECIMAL(10,2) NOT NULL,
    estado                   ENUM('pendiente','aprobada','rechazada','anulada','error') NOT NULL DEFAULT 'pendiente',
    pasarela                 ENUM('wompi','simulada','manual') NOT NULL,
    pasarela_transaccion_id  VARCHAR(100) NULL,
    metodo                   VARCHAR(50) NULL,
    created_at               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (pago_id) REFERENCES pago(pago_id) ON DELETE CASCADE,
    FOREIGN KEY (usuario_id) REFERENCES usuario(id) ON DELETE SET NULL,
    CONSTRAINT chk_monto_tx CHECK (monto > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_tx_pago ON transaccion_pago(pago_id);
CREATE INDEX idx_tx_estado ON transaccion_pago(estado);

-- Saldo de cada obligación (única fuente de verdad del "cuánto falta").
CREATE VIEW vista_saldo_pago AS
SELECT
    p.pago_id,
    p.inscripcion_id,
    p.tipo_pago_id,
    p.monto,
    p.estado,
    p.fecha_vencimiento,
    p.fecha_pago,
    COALESCE(SUM(CASE WHEN t.estado = 'aprobada' THEN t.monto END), 0) AS pagado,
    GREATEST(p.monto - COALESCE(SUM(CASE WHEN t.estado = 'aprobada' THEN t.monto END), 0), 0) AS falta
FROM pago p
LEFT JOIN transaccion_pago t ON t.pago_id = p.pago_id
GROUP BY p.pago_id, p.inscripcion_id, p.tipo_pago_id, p.monto, p.estado, p.fecha_vencimiento, p.fecha_pago;

-- =========================================================
-- 9. ASISTENCIA (encabezado + detalle)
-- =========================================================
CREATE TABLE asistencia (
    asistencia_id  INT AUTO_INCREMENT PRIMARY KEY,
    curso_id       INT NOT NULL,
    profesor_id    INT NOT NULL,
    fecha          DATE NOT NULL,
    FOREIGN KEY (curso_id) REFERENCES curso(curso_id),
    FOREIGN KEY (profesor_id) REFERENCES usuario(id),
    UNIQUE KEY uq_asistencia_sesion (curso_id, fecha)
) ENGINE=InnoDB;

CREATE TABLE detalle_asistencia (
    asistencia_id   INT NOT NULL,
    inscripcion_id  INT NOT NULL,
    estado          ENUM('presente','no_presente','justificado') NOT NULL,
    PRIMARY KEY (asistencia_id, inscripcion_id),
    FOREIGN KEY (asistencia_id) REFERENCES asistencia(asistencia_id) ON DELETE CASCADE,
    FOREIGN KEY (inscripcion_id) REFERENCES inscripcion(inscripcion_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- 10. NOTAS (una fila por especialidad calificada)
-- =========================================================
CREATE TABLE nota (
    nota_id         INT AUTO_INCREMENT PRIMARY KEY,
    inscripcion_id  INT NOT NULL,
    profesor_id     INT NOT NULL,
    especialidad_id INT NOT NULL,
    calificacion    DECIMAL(4,2) NOT NULL,
    fecha           DATE NOT NULL,
    FOREIGN KEY (inscripcion_id) REFERENCES inscripcion(inscripcion_id) ON DELETE CASCADE,
    FOREIGN KEY (profesor_id) REFERENCES usuario(id),
    FOREIGN KEY (especialidad_id) REFERENCES especialidad(especialidad_id),
    UNIQUE KEY uq_nota (inscripcion_id, especialidad_id, fecha),
    CONSTRAINT chk_calificacion CHECK (calificacion BETWEEN 0 AND 10)
) ENGINE=InnoDB;

CREATE INDEX idx_nota_inscripcion ON nota(inscripcion_id);

-- =========================================================
-- 11. OBSERVACIONES
-- =========================================================
CREATE TABLE observacion (
    observacion_id  INT AUTO_INCREMENT PRIMARY KEY,
    estudiante_id   INT NOT NULL,
    autor_id        INT NOT NULL,
    descripcion     VARCHAR(255) NOT NULL,
    gravedad        ENUM('leve','moderada','grave') NOT NULL DEFAULT 'leve',
    fecha           DATE NOT NULL DEFAULT (CURRENT_DATE),
    FOREIGN KEY (estudiante_id) REFERENCES usuario(id) ON DELETE CASCADE,
    FOREIGN KEY (autor_id) REFERENCES usuario(id)
) ENGINE=InnoDB;

CREATE INDEX idx_observacion_estudiante ON observacion(estudiante_id);

-- =========================================================
-- 12. PUBLICACIONES + RECURSOS
-- =========================================================
CREATE TABLE publicacion (
    publicacion_id      INT AUTO_INCREMENT PRIMARY KEY,
    titulo              VARCHAR(150) NOT NULL,
    foto                VARCHAR(255) NULL,
    cuerpo              TEXT NOT NULL,
    categoria           VARCHAR(50) NULL,
    autor_id            INT NOT NULL,
    fecha_publicacion   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_fin           DATETIME NULL,
    FOREIGN KEY (autor_id) REFERENCES usuario(id)
) ENGINE=InnoDB;

CREATE TABLE recurso_publicacion (
    recurso_id      INT AUTO_INCREMENT PRIMARY KEY,
    publicacion_id  INT NOT NULL,
    url             VARCHAR(255) NOT NULL,
    FOREIGN KEY (publicacion_id) REFERENCES publicacion(publicacion_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================
-- 13. NORMAS Y SANCIONES (módulo exclusivo del administrador)
-- =========================================================
-- `norma` es el reglamento de uso y política de privacidad (editable por el
-- administrador). `sancion` registra cada medida aplicada a un usuario por
-- incumplir una norma. Nunca se borra: se REVOCA (queda la historia).
CREATE TABLE norma (
    norma_id          INT AUTO_INCREMENT PRIMARY KEY,
    codigo            VARCHAR(10)  NOT NULL UNIQUE,
    categoria         ENUM('privacidad','seguridad','pagos','convivencia','uso_indebido') NOT NULL,
    titulo            VARCHAR(150) NOT NULL,
    descripcion       TEXT         NOT NULL,
    gravedad          ENUM('leve','grave','muy_grave') NOT NULL,
    sancion_sugerida  ENUM('advertencia','suspension_temporal','bloqueo_definitivo') NOT NULL,
    activa            BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

--  advertencia          = queda registrada; NO bloquea el acceso
--  suspension_temporal  = bloquea el acceso entre fecha_inicio y fecha_fin
--  bloqueo_definitivo   = bloquea el acceso hasta que un administrador la revoque
CREATE TABLE sancion (
    sancion_id          INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id          INT NOT NULL,
    norma_id            INT NOT NULL,
    tipo                ENUM('advertencia','suspension_temporal','bloqueo_definitivo') NOT NULL,
    motivo              TEXT         NOT NULL,         -- hechos concretos que motivan la medida
    evidencia           VARCHAR(500) NULL,             -- enlace o descripción de la evidencia
    descargos           TEXT         NULL,             -- versión del usuario (debido proceso)
    fecha_inicio        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_fin           DATETIME     NULL,
    estado              ENUM('activa','revocada') NOT NULL DEFAULT 'activa',
    creada_por          INT NOT NULL,
    revocada_por        INT NULL,
    fecha_revocacion    DATETIME NULL,
    motivo_revocacion   VARCHAR(255) NULL,
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id)   REFERENCES usuario(id) ON DELETE CASCADE,
    FOREIGN KEY (norma_id)     REFERENCES norma(norma_id),
    FOREIGN KEY (creada_por)   REFERENCES usuario(id),
    FOREIGN KEY (revocada_por) REFERENCES usuario(id),
    CONSTRAINT chk_sancion_temporal CHECK (tipo <> 'suspension_temporal' OR fecha_fin IS NOT NULL),
    CONSTRAINT chk_sancion_fechas   CHECK (fecha_fin IS NULL OR fecha_fin > fecha_inicio)
) ENGINE=InnoDB;

CREATE INDEX idx_sancion_usuario ON sancion(usuario_id, estado);

-- =========================================================
-- PROCEDIMIENTOS
-- =========================================================
DELIMITER //

-- Recalcula si una obligación quedó pagada, según sus abonos aprobados.
CREATE PROCEDURE sp_recalcular_pago(IN p_pago_id INT)
BEGIN
    DECLARE v_monto  DECIMAL(10,2);
    DECLARE v_estado VARCHAR(20);
    DECLARE v_pagado DECIMAL(10,2);

    SELECT monto, estado INTO v_monto, v_estado FROM pago WHERE pago_id = p_pago_id;
    SELECT COALESCE(SUM(monto), 0) INTO v_pagado
        FROM transaccion_pago WHERE pago_id = p_pago_id AND estado = 'aprobada';

    IF v_monto IS NOT NULL THEN
        IF v_pagado >= v_monto AND v_estado <> 'pagado' THEN
            UPDATE pago SET estado = 'pagado', fecha_pago = CURRENT_DATE WHERE pago_id = p_pago_id;
        ELSEIF v_pagado < v_monto AND v_estado = 'pagado' THEN
            UPDATE pago SET estado = 'pendiente', fecha_pago = NULL WHERE pago_id = p_pago_id;
        END IF;
    END IF;
END //

-- Decide el estado de la inscripción a partir de sus pagos:
--  * con pagos vencidos            -> 'suspendida' (si estaba activa)
--  * sin vencidos y requeridos OK  -> 'activa' (si estaba pendiente/suspendida)
CREATE PROCEDURE sp_actualizar_estado_inscripcion(IN p_id INT)
proc: BEGIN
    DECLARE v_estado   VARCHAR(20);
    DECLARE v_vencidos INT;
    DECLARE v_req      INT;

    SELECT estado INTO v_estado FROM inscripcion WHERE inscripcion_id = p_id;
    IF v_estado IS NULL OR v_estado IN ('finalizada', 'retirada') THEN
        LEAVE proc;
    END IF;

    SELECT COUNT(*) INTO v_vencidos FROM pago
        WHERE inscripcion_id = p_id AND estado = 'vencido';

    SELECT COUNT(*) INTO v_req FROM pago p
        JOIN tipo_pago t ON t.tipo_pago_id = p.tipo_pago_id
        WHERE p.inscripcion_id = p_id AND t.requerido_acceso = TRUE AND p.estado <> 'pagado';

    IF v_vencidos > 0 THEN
        IF v_estado = 'activa' THEN
            UPDATE inscripcion SET estado = 'suspendida' WHERE inscripcion_id = p_id;
        END IF;
    ELSEIF v_req = 0 AND v_estado IN ('pendiente', 'suspendida') THEN
        UPDATE inscripcion SET estado = 'activa' WHERE inscripcion_id = p_id;
    END IF;
END //

-- =========================================================
-- TRIGGERS — reglas de negocio
-- =========================================================

-- RN-001: cupo máximo. Ocupan cupo las inscripciones pendiente/activa/
-- suspendida (el cupo se reserva al inscribir, así que activar tras el
-- pago nunca falla por falta de cupo).
CREATE TRIGGER trg_cupo_insert
BEFORE INSERT ON inscripcion
FOR EACH ROW
BEGIN
    DECLARE v_cupo INT;
    DECLARE v_ocupadas INT;

    IF NEW.estado IN ('pendiente', 'activa', 'suspendida') THEN
        SELECT cupo_maximo INTO v_cupo FROM curso WHERE curso_id = NEW.curso_id;
        SELECT COUNT(*) INTO v_ocupadas FROM inscripcion
            WHERE curso_id = NEW.curso_id AND estado IN ('pendiente', 'activa', 'suspendida');

        IF v_ocupadas >= v_cupo THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'El curso ya alcanzó su cupo máximo de estudiantes';
        END IF;
    END IF;
END //

CREATE TRIGGER trg_cupo_update
BEFORE UPDATE ON inscripcion
FOR EACH ROW
BEGIN
    DECLARE v_cupo INT;
    DECLARE v_ocupadas INT;

    IF NEW.estado IN ('pendiente', 'activa', 'suspendida')
       AND (OLD.estado NOT IN ('pendiente', 'activa', 'suspendida') OR OLD.curso_id <> NEW.curso_id) THEN
        SELECT cupo_maximo INTO v_cupo FROM curso WHERE curso_id = NEW.curso_id;
        SELECT COUNT(*) INTO v_ocupadas FROM inscripcion
            WHERE curso_id = NEW.curso_id
              AND estado IN ('pendiente', 'activa', 'suspendida')
              AND inscripcion_id <> NEW.inscripcion_id;

        IF v_ocupadas >= v_cupo THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'El curso ya alcanzó su cupo máximo de estudiantes';
        END IF;
    END IF;
END //

-- RN-003: un profesor no puede tener más de 3 cursos
CREATE TRIGGER trg_max_grupos_insert
BEFORE INSERT ON curso
FOR EACH ROW
BEGIN
    DECLARE v_cantidad INT;
    IF NEW.profesor_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_cantidad FROM curso WHERE profesor_id = NEW.profesor_id;
        IF v_cantidad >= 3 THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'El profesor ya tiene asignados 3 grupos, el máximo permitido';
        END IF;
    END IF;
END //

CREATE TRIGGER trg_max_grupos_update
BEFORE UPDATE ON curso
FOR EACH ROW
BEGIN
    DECLARE v_cantidad INT;
    IF NEW.profesor_id IS NOT NULL AND (OLD.profesor_id IS NULL OR NEW.profesor_id <> OLD.profesor_id) THEN
        SELECT COUNT(*) INTO v_cantidad FROM curso WHERE profesor_id = NEW.profesor_id;
        IF v_cantidad >= 3 THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'El profesor ya tiene asignados 3 grupos, el máximo permitido';
        END IF;
    END IF;
END //

-- RN-004: no inactivar a un profesor con cursos asignados
CREATE TRIGGER trg_profesor_inactivo
BEFORE UPDATE ON usuario
FOR EACH ROW
BEGIN
    DECLARE v_cursos INT;
    IF NEW.rol = 'profesor' AND NEW.estado = 'inactivo' AND OLD.estado <> 'inactivo' THEN
        SELECT COUNT(*) INTO v_cursos FROM curso WHERE profesor_id = NEW.id;
        IF v_cursos > 0 THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'No se puede inactivar: el profesor tiene cursos asignados. Reasigna los cursos primero.';
        END IF;
    END IF;
END //

-- RN-005: cualquier cambio en los pagos reevalúa la inscripción
CREATE TRIGGER trg_pago_ai
AFTER INSERT ON pago
FOR EACH ROW
    CALL sp_actualizar_estado_inscripcion(NEW.inscripcion_id) //

CREATE TRIGGER trg_pago_au
AFTER UPDATE ON pago
FOR EACH ROW
    CALL sp_actualizar_estado_inscripcion(NEW.inscripcion_id) //

-- RN-006: cada abono aprobado/modificado reevalúa si la obligación quedó pagada
CREATE TRIGGER trg_tx_ai
AFTER INSERT ON transaccion_pago
FOR EACH ROW
BEGIN
    IF NEW.estado = 'aprobada' THEN
        CALL sp_recalcular_pago(NEW.pago_id);
    END IF;
END //

CREATE TRIGGER trg_tx_au
AFTER UPDATE ON transaccion_pago
FOR EACH ROW
BEGIN
    IF NEW.estado <> OLD.estado OR NEW.monto <> OLD.monto THEN
        CALL sp_recalcular_pago(NEW.pago_id);
    END IF;
END //

-- RN-007: un administrador no puede sancionarse a sí mismo
CREATE TRIGGER trg_sancion_autosancion
BEFORE INSERT ON sancion
FOR EACH ROW
BEGIN
    IF NEW.usuario_id = NEW.creada_por THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'No puedes sancionarte a ti mismo';
    END IF;
END //

-- RN-008: la historia no se reescribe. Una sanción solo se puede revocar o
-- complementar con descargos/evidencia; sus hechos, norma, tipo y fechas son fijos,
-- y una revocada no se puede reactivar.
CREATE TRIGGER trg_sancion_inmutable
BEFORE UPDATE ON sancion
FOR EACH ROW
BEGIN
    IF OLD.estado = 'revocada' AND NEW.estado <> 'revocada' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Una sanción revocada no se puede reactivar. Registra una nueva sanción.';
    END IF;
    IF NEW.usuario_id <> OLD.usuario_id OR NEW.norma_id <> OLD.norma_id OR NEW.tipo <> OLD.tipo
       OR NEW.motivo <> OLD.motivo OR NEW.creada_por <> OLD.creada_por
       OR NOT (NEW.fecha_inicio <=> OLD.fecha_inicio) OR NOT (NEW.fecha_fin <=> OLD.fecha_fin) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Los hechos, la norma, el tipo y las fechas de una sanción no se pueden modificar. Revócala y registra una nueva.';
    END IF;
END //

DELIMITER ;

-- =========================================================
-- DATOS INICIALES DE CATÁLOGO
-- =========================================================
INSERT INTO especialidad (nombre) VALUES
    ('regates'), ('pases'), ('tiro'), ('tactica'), ('actitud'), ('tecnica');

-- Valores de EJEMPLO en COP: el administrador los ajusta desde el panel.
INSERT INTO tipo_pago (nombre, valor_base, requerido_acceso, orden) VALUES
    ('inscripcion', 80000, TRUE, 1),
    ('matricula', 150000, TRUE, 2),
    ('mensualidad', 90000, FALSE, 3),
    ('uniforme', 120000, FALSE, 4);

INSERT INTO desempeno (nombre, descripcion, punto_min, punto_max) VALUES
    ('Excelente', 'Domina la habilidad evaluada', 9.0, 10.0),
    ('Bueno', 'Buen desempeño, con aspectos a mejorar', 7.0, 8.99),
    ('Aceptable', 'Cumple lo mínimo esperado', 6.0, 6.99),
    ('Bajo', 'Necesita refuerzo', 0.0, 5.99);

-- Normas de uso y política de privacidad (versión 1.0). Son un borrador para que la
-- dirección de la escuela lo revise y apruebe; el administrador puede editarlas.
INSERT INTO norma (codigo, categoria, titulo, descripcion, gravedad, sancion_sugerida) VALUES
('N-01','privacidad','Divulgar datos o imágenes de menores',
 'Publicar, enviar o compartir fuera de la plataforma datos personales, fotografías, notas, asistencia, observaciones o información de pagos de los estudiantes (menores de edad) sin autorización de su representante legal.',
 'muy_grave','bloqueo_definitivo'),
('N-02','privacidad','Acceder a información que no le corresponde',
 'Consultar, o intentar consultar, información de estudiantes, cuentas o pagos de otras personas (por ejemplo, manipular identificadores para ver a un estudiante que no es su hijo), o usar los privilegios del cargo para revisar datos sin una necesidad del servicio.',
 'grave','suspension_temporal'),
('N-03','privacidad','Compartir o usar credenciales ajenas',
 'Prestar el usuario y la contraseña a terceros, o iniciar sesión con la cuenta de otra persona.',
 'grave','suspension_temporal'),
('N-04','privacidad','Usar los datos para fines distintos',
 'Utilizar teléfonos, correos, documentos u otros datos obtenidos en la plataforma para publicidad, cobros ajenos a la escuela, acoso, venta o cualquier finalidad distinta a la prestación del servicio deportivo.',
 'grave','suspension_temporal'),
('N-05','privacidad','Incluir datos innecesarios en textos libres',
 'Escribir en observaciones, noticias o perfiles datos personales sensibles o innecesarios (diagnósticos médicos, situaciones familiares, documentos de terceros) que no son pertinentes para la formación deportiva.',
 'leve','advertencia'),
('N-06','seguridad','Atentar contra la seguridad del sistema',
 'Intentar vulnerar, sobrecargar o inutilizar la plataforma: ataques de fuerza bruta, inyección de código, escaneo de vulnerabilidades, suplantación de sesiones o acceso no autorizado al servidor o a la base de datos.',
 'muy_grave','bloqueo_definitivo'),
('N-07','seguridad','Suplantar identidad o entregar datos falsos',
 'Registrarse con identidad, parentesco, documento o datos del estudiante falsos, o hacerse pasar por otro usuario o por la escuela.',
 'grave','suspension_temporal'),
('N-08','seguridad','No proteger la cuenta',
 'No avisar a la escuela cuando se pierde el control de la cuenta o se sospecha que otra persona conoce la contraseña, o dejar la sesión abierta en equipos compartidos.',
 'leve','advertencia'),
('N-09','pagos','Fraude o manipulación de pagos',
 'Presentar comprobantes falsos, desconocer de mala fe pagos efectivamente realizados, manipular montos o referencias de pago, o usar medios de pago ajenos sin autorización.',
 'grave','suspension_temporal'),
('N-10','uso_indebido','Alterar notas, asistencia o cobros sin justificación',
 'Registrar, modificar o eliminar notas, asistencia, observaciones o cobros sin sustento o a nombre de otra persona (aplica al personal docente y administrativo).',
 'grave','suspension_temporal'),
('N-11','convivencia','Acoso, discriminación o difamación',
 'Usar noticias, observaciones, fotos de perfil o cualquier campo de texto para acosar, amenazar, discriminar o difamar a otra persona.',
 'grave','suspension_temporal'),
('N-12','uso_indebido','Contenido inapropiado o spam',
 'Subir fotos de perfil o enlaces ofensivos, ajenos a la escuela o repetitivos (spam), o crear cuentas duplicadas sin necesidad.',
 'leve','advertencia');
