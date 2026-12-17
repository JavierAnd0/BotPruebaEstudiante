'use strict';

const nodemailer = require('nodemailer');

/**
 * Adaptador de infraestructura para envío de correos con Nodemailer (SMTP).
 * Encapsula la configuración SMTP para que el use case no dependa del proveedor.
 */
class NodemailerEmailAdapter {
  constructor() {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    // `secure` es true solo para el puerto 465 (TLS implícito); 587/2587 usan STARTTLS.
    const secure = process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;

    this.provider = 'smtp';
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  /**
   * @param {{ from: string, to: string, subject: string, html?: string, text?: string, attachments?: object[] }} options
   * @returns {Promise<void>}
   */
  async send({ from, to, subject, html, text, attachments = [] }) {
    await this.transporter.sendMail({ from, to, subject, html, text, attachments });
  }

  /** Verifica la conexión/credenciales SMTP. Lanza si falla. */
  async verify() {
    await this.transporter.verify();
    return true;
  }
}

module.exports = { NodemailerEmailAdapter };
