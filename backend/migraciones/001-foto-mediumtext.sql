-- Para bases de datos YA creadas con la versión anterior de database.sql:
-- la foto de perfil (imagen en base64) no cabía en VARCHAR(255) y al guardarla el servidor respondía error.
-- Ejecuta esto UNA vez en tu base (con Docker: docker compose exec db mysql -uroot -p escuela_futbol < migraciones/001-foto-mediumtext.sql).
USE escuela_futbol;
ALTER TABLE usuario        MODIFY foto     MEDIUMTEXT NULL;
ALTER TABLE historial_foto MODIFY foto_url MEDIUMTEXT NOT NULL;
