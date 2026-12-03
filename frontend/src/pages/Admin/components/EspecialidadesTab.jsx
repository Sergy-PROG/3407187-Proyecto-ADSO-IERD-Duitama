import { api } from '../../../services/api';
import CatalogoSimple from './CatalogoSimple';

export default function EspecialidadesTab() {
  return (
    <CatalogoSimple
      titulo="Especialidades"
      icono="⚽"
      idField="especialidad_id"
      getAll={api.getEspecialidades}
      createOne={api.createEspecialidad}
      deleteOne={api.deleteEspecialidad}
    />
  );
}
