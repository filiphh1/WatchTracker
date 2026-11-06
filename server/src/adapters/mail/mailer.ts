// Adapter pattern: the rest of the app only knows the `Mailer` interface. Production uses SMTP
// (any relay, Mailpit in development); tests use MemoryMailer and read the "sent" messages.
import nodemailer, { type Transporter } from 'nodemailer';
import type { Config } from '../../config.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export class SmtpMailer implements Mailer {
  private readonly transport: Transporter;

  constructor(private readonly smtp: Config['smtp']) {
    this.transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure, // true = TLS from the start (port 465); false = STARTTLS if offered (587/1025)
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass ?? '' } : undefined,
      // Never let a slow mail server hang a request or a job.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  async send(m: MailMessage): Promise<void> {
    await this.transport.sendMail({
      from: this.smtp.from,
      to: m.to,
      subject: m.subject,
      text: m.text,
      html: m.html,
    });
  }
}

/** Test double: keeps messages in memory instead of sending them. */
export class MemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  fail = false;

  send(m: MailMessage): Promise<void> {
    if (this.fail) return Promise.reject(new Error('SMTP unavailable (simulated)'));
    this.sent.push(m);
    return Promise.resolve();
  }

  last(to?: string): MailMessage | undefined {
    return [...this.sent].reverse().find((m) => !to || m.to.toLowerCase() === to.toLowerCase());
  }
}
