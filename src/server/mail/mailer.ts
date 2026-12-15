import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

export type MailMessage = { to: string; subject: string; text: string };

export interface Mailer {
  send(msg: MailMessage): Promise<void>;
}

// Development only: prints the full text body (including verification and
// reset links) to stdout so a developer can click them. Never use in production.
export class ConsoleMailer implements Mailer {
  async send(msg: MailMessage): Promise<void> {
    console.log(`[mail] to=${msg.to} subject=${msg.subject}\n${msg.text}`);
  }
}

export class SmtpMailer implements Mailer {
  private readonly transport: Transporter;

  constructor(smtpUrl: string, private readonly from: string) {
    this.transport = nodemailer.createTransport(smtpUrl);
  }

  async send(msg: MailMessage): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
    });
  }
}

export function getMailer(): Mailer {
  if (env.MAIL_TRANSPORT === "smtp") {
    // env validation guarantees SMTP_URL when the transport is smtp.
    return new SmtpMailer(env.SMTP_URL as string, env.MAIL_FROM);
  }
  return new ConsoleMailer();
}
