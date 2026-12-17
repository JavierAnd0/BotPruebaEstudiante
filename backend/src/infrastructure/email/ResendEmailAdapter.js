'use strict';

const fs = require('fs');

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/** Convierte un adjunto {filename, path|content} al formato de Resend (content en base64). */
async function toResendAttachment(att) {
  if (att.content) {
    const content = Buffer.isBuffer(att.content) ? att.content.toString('base64') : String(att.content);
    return { filename: att.filename, content };
  }
  if (att.path && /^https?:\/\//.test(att.path)) {
    return { filename: att.filename, path: att.path };
  }
  if (att.path) {
    const buf = await fs.promises.readFile(att.path);
    return { filename: att.filename, content: buf.toString('base64') };
  }
  return null;
}

/**
 * Envío de correo vía la API HTTP de Resend (https://resend.com/docs).
 * Usa `fetch` global (Node 18+); no requiere dependencias nuevas.
 */
class ResendEmailAdapter {
  constructor({ apiKey = process.env.RESEND_API_KEY, fetchImpl = globalThis.fetch } = {}) {
    this.apiKey = apiKey;
    this.fetch = fetchImpl;
    this.provider = 'resend';
  }

  /**
   * @param {{ from: string, to: string|string[], subject: string, html?: string, text?: string, attachments?: object[] }} options
   */
  async send({ from, to, subject, html, text, attachments = [] }) {
    if (!this.apiKey) throw new Error('RESEND_API_KEY no configurado.');

    const body = {
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
    };

    if (attachments.length) {
      const built = (await Promise.all(attachments.map(toResendAttachment))).filter(Boolean);
      if (built.length) body.attachments = built;
    }

    const res = await this.fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      let detail = '';
      try { detail = JSON.stringify(await res.json()); } catch { detail = await res.text().catch(() => ''); }
      throw new Error(`Resend respondió ${res.status}: ${detail.slice(0, 400)}`);
    }

    return res.json().catch(() => ({}));
  }

  /** Comprueba que la API key es válida. Lanza si no. */
  async verify() {
    if (!this.apiKey) throw new Error('RESEND_API_KEY no configurado.');
    const res = await this.fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('RESEND_API_KEY inválida o sin permisos.');
    }
    return true;
  }
}

module.exports = { ResendEmailAdapter, toResendAttachment };
