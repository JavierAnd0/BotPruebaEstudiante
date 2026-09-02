/**
 * Módulos de funcionalidad por colegio.
 * Debe mantenerse en sync con backend/src/domain/schools/modules.js
 */
export const MODULE_LABELS = {
  attendance:    'Asistencia',
  grades:        'Notas',
  consolidation: 'Consolidación',
  comments:      'Comentarios IA',
  report_cards:  'Boletines',
  delivery:      'Entrega',
  portal:        'Portal de familias/estudiantes',
};

export const ALL_MODULES = Object.keys(MODULE_LABELS);
