'use strict';

/**
 * Módulos de funcionalidad que un colegio puede tener habilitados o no.
 * Fuente única de verdad — usada por la migración, el middleware de bloqueo,
 * la ruta del superadmin y (duplicada) por el frontend.
 *
 * Los módulos NO listados aquí son "core" y siempre están disponibles:
 * autenticación, estudiantes, usuarios, estructura académica, configuración
 * del colegio y dashboard.
 */
const MODULE_LABELS = Object.freeze({
  attendance:    'Asistencia',
  grades:        'Notas',
  consolidation: 'Consolidación',
  comments:      'Comentarios IA',
  report_cards:  'Boletines',
  delivery:      'Entrega',
  portal:        'Portal de familias/estudiantes',
});

const ALL_MODULES = Object.freeze(Object.keys(MODULE_LABELS));

/** @param {string} key */
function isValidModule(key) {
  return Object.prototype.hasOwnProperty.call(MODULE_LABELS, key);
}

/**
 * Normaliza una lista arbitraria a claves de módulo válidas, únicas y ordenadas
 * según ALL_MODULES. Devuelve [] si la entrada no es un array.
 * @param {unknown} input
 * @returns {string[]}
 */
function sanitizeModules(input) {
  if (!Array.isArray(input)) return [];
  const set = new Set(input.filter((k) => typeof k === 'string' && isValidModule(k)));
  return ALL_MODULES.filter((k) => set.has(k));
}

module.exports = { MODULE_LABELS, ALL_MODULES, isValidModule, sanitizeModules };
