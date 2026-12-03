-- Migración 002: módulo de normas y sanciones + aceptación de políticas.
-- Para bases YA creadas con una versión anterior de database.sql. Ejecútala UNA vez.
USE escuela_futbol;
SET NAMES utf8mb4;

ALTER TABLE usuario
    ADD COLUMN politicas_version      VARCHAR(10) NULL,
    ADD COLUMN politicas_aceptadas_at DATETIME    NULL;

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

DELIMITER //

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
