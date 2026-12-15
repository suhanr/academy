import type { Mailer, MailMessage } from "@/server/mail/mailer";

// Test-only mailer that records every message instead of sending it.
export class InMemoryMailer implements Mailer {
  sent: MailMessage[] = [];

  async send(msg: MailMessage): Promise<void> {
    this.sent.push(msg);
  }
}
