import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";
import { SITE_NAMES } from "@/lib/site";
import { getSetting } from "@/server/settings/service";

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

/** Thrown by DisabledMailer.send: email is switched off (MAIL_TRANSPORT=disabled). */
export class MailDisabledError extends Error {
  constructor() {
    super("mail is disabled");
    this.name = "MailDisabledError";
  }
}

// Production without an email provider yet: never sends, never prints recipients, links or bodies.
export class DisabledMailer implements Mailer {
  async send(msg: MailMessage): Promise<void> {
    console.warn(`[mail] disabled: not sending "${msg.subject}"`);
    throw new MailDisabledError();
  }
}

/** False while email is switched off, so callers can choose another way before they promise a mail. */
export function mailEnabled(mailer: Mailer = getMailer()): boolean {
  return !(mailer instanceof DisabledMailer);
}

/** The sender keeps the address from MAIL_FROM but always shows the name of the site, so a rename needs no server change. */
export function senderFor(from: string, name: string = SITE_NAMES.full.en): { name: string; address: string } {
  const m = /<([^<>]+)>\s*$/.exec(from.trim());
  return { name, address: (m ? m[1] : from).trim() };
}

export class SmtpMailer implements Mailer {
  private readonly transport: Transporter;

  constructor(smtpUrl: string, private readonly from: string) {
    this.transport = nodemailer.createTransport(smtpUrl);
  }

  async send(msg: MailMessage): Promise<void> {
    const site = (await getSetting("site.mode")) === "live" ? "live" : "full";
    await this.transport.sendMail({
      from: senderFor(this.from, SITE_NAMES[site].bn),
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
  if (env.MAIL_TRANSPORT === "disabled") return new DisabledMailer();
  return new ConsoleMailer();
}
