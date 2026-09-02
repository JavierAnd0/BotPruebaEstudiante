'use strict';

const LOWER_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);

/**
 * Convierte un texto en MAYÚSCULAS a "Title Case" en español:
 * - Primera letra de cada palabra en mayúscula.
 * - Conectores (de, del, la, las, los, y) en minúscula salvo si van primero.
 * - Siglas cortas separadas por puntos (p. ej. "D.C.") se dejan en mayúscula.
 *
 * @param {string} input
 * @returns {string}
 */
function toTitleCase(input) {
  if (!input) return '';
  return String(input)
    .toLowerCase()
    .split(/\s+/)
    .map((word, i) => {
      if (word.includes('.')) return word.toUpperCase();       // "d.c." → "D.C."
      if (i > 0 && LOWER_WORDS.has(word)) return word;
      // respeta guiones internos: "santa-fe" → "Santa-Fe"
      return word.replace(/(^|-)([a-záéíóúñ])/g, (_, sep, ch) => sep + ch.toUpperCase());
    })
    .join(' ');
}

module.exports = { toTitleCase };
