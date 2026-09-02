'use strict';

/**
 * Plantilla del correo con el enlace de acceso (magic link).
 *
 * @param {object} params
 * @param {string} params.link         - URL completa de verificación
 * @param {string} params.firstName    - nombre del destinatario
 * @param {number} params.ttlMinutes   - minutos de validez del enlace
 * @param {boolean} params.isParent    - ajusta el tono para el portal de padres
 * @returns {{ subject: string, html: string, text: string }}
 */
function renderMagicLinkEmail({ link, firstName, ttlMinutes, isParent = false }) {
  const saludo   = firstName ? `Hola ${firstName},` : 'Hola,';
  const contexto = isParent
    ? 'acceder al Portal de Padres'
    : 'acceder a tu cuenta de SaasColegio';
  const accent = isParent ? '#059669' : '#4F46E5';

  const subject = 'Tu enlace de acceso a SaasColegio';

  const text = [
    saludo,
    '',
    `Usa este enlace para ${contexto}:`,
    link,
    '',
    `El enlace es válido por ${ttlMinutes} minutos y solo puede usarse una vez.`,
    'Si no solicitaste este acceso, puedes ignorar este mensaje.',
  ].join('\n');

  const html = `
  <div style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; max-width: 480px; margin: 0 auto; color: #1f2937;">
    <h2 style="font-size: 18px; margin: 0 0 16px;">${saludo}</h2>
    <p style="font-size: 14px; line-height: 1.6; margin: 0 0 24px;">
      Usa el siguiente botón para ${contexto}.
    </p>
    <p style="text-align: center; margin: 0 0 24px;">
      <a href="${link}"
         style="display: inline-block; background: ${accent}; color: #fff; text-decoration: none;
                padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600;">
        Iniciar sesión
      </a>
    </p>
    <p style="font-size: 12px; line-height: 1.6; color: #6b7280; margin: 0 0 8px;">
      O copia esta dirección en tu navegador:<br>
      <span style="word-break: break-all; color: ${accent};">${link}</span>
    </p>
    <p style="font-size: 12px; line-height: 1.6; color: #6b7280; margin: 24px 0 0;">
      El enlace es válido por <strong>${ttlMinutes} minutos</strong> y solo puede usarse una vez.
      Si no solicitaste este acceso, ignora este mensaje.
    </p>
  </div>`.trim();

  return { subject, html, text };
}

module.exports = { renderMagicLinkEmail };
