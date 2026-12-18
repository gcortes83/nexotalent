/**
 * Revisión adversarial H5 (change add-email-templates): el adaptador SMTP envía texto y HTML (multipart/alternative).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMail = vi.fn().mockResolvedValue({});
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn(() => ({ sendMail })) } }));

const { createSmtpEmailSender, createLogEmailSender } = await import('../../src/infra/email/email-senders.js');

const FROM = 'NexoTalent AI <no-reply@nexotalent.example.com>';
beforeEach(() => sendMail.mockClear());

describe('createSmtpEmailSender', () => {
  it('envía text y html cuando el correo tiene plantilla', async () => {
    await createSmtpEmailSender('smtp://localhost:1025', FROM).send({ to: 'ana@example.com', subject: 'NexoTalent · Hola', text: 'Hola', html: '<p>Hola</p>' });
    expect(sendMail).toHaveBeenCalledWith({ from: FROM, to: 'ana@example.com', subject: 'NexoTalent · Hola', text: 'Hola', html: '<p>Hola</p>' });
  });

  it('sin html envía solo texto', async () => {
    await createSmtpEmailSender('smtp://localhost:1025', FROM).send({ to: 'ana@example.com', subject: 'S', text: 'T' });
    expect(sendMail.mock.calls[0]![0]).not.toHaveProperty('html');
  });
});

describe('createLogEmailSender', () => {
  it('guarda el html en la bandeja y registra solo el asunto', async () => {
    const log = vi.fn();
    const sender = createLogEmailSender(log);
    await sender.send({ to: 'ana@example.com', subject: 'S', text: 'T', html: '<p>H</p>' });
    expect(sender.outbox()[0]).toMatchObject({ html: '<p>H</p>' });
    expect(log).toHaveBeenCalledWith('✉ email simulado: "S"');
  });
});
