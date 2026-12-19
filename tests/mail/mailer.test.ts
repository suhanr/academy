import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsoleMailer, DisabledMailer, MailDisabledError, SmtpMailer, getMailer, senderFor } from "@/server/mail/mailer";
import { InMemoryMailer } from "../helpers/mailer";

describe("getMailer", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/env");
    vi.resetModules();
  });

  it("returns a ConsoleMailer when MAIL_TRANSPORT is console", () => {
    expect(getMailer()).toBeInstanceOf(ConsoleMailer);
  });

  it("returns an SmtpMailer when MAIL_TRANSPORT is smtp", async () => {
    vi.resetModules();
    vi.doMock("@/lib/env", () => ({
      env: {
        MAIL_TRANSPORT: "smtp",
        SMTP_URL: "smtp://localhost:2525",
        MAIL_FROM: "Academy <no-reply@example.com>",
      },
    }));
    const mod = await import("@/server/mail/mailer");
    expect(mod.getMailer()).toBeInstanceOf(mod.SmtpMailer);
  });
});

describe("DisabledMailer", () => {
  it("returns a DisabledMailer when MAIL_TRANSPORT is disabled", async () => {
    vi.resetModules();
    vi.doMock("@/lib/env", () => ({ env: { MAIL_TRANSPORT: "disabled", MAIL_FROM: "x" } }));
    const mod = await import("@/server/mail/mailer");
    expect(mod.getMailer()).toBeInstanceOf(mod.DisabledMailer);
    vi.doUnmock("@/lib/env");
    vi.resetModules();
  });

  it("throws MailDisabledError and logs no recipient, link or body", async () => {
    const out = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "info").mockImplementation(() => {}),
    ];
    await expect(
      new DisabledMailer().send({
        to: "secret@example.com",
        subject: "Hello",
        text: "https://x/verify-email?token=SECRETTOKEN",
      }),
    ).rejects.toBeInstanceOf(MailDisabledError);
    const logged = out.flatMap((s) => s.mock.calls.flat()).join("\n");
    expect(logged).not.toContain("secret@example.com");
    expect(logged).not.toContain("SECRETTOKEN");
    out.forEach((s) => s.mockRestore());
  });
});

describe("ConsoleMailer", () => {
  it("resolves and logs the recipient and subject", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    await expect(
      new ConsoleMailer().send({ to: "a@example.com", subject: "Hello", text: "Body" }),
    ).resolves.toBeUndefined();
    const logged = spy.mock.calls.flat().join("\n");
    expect(logged).toContain("a@example.com");
    expect(logged).toContain("Hello");
    spy.mockRestore();
  });
});

describe("SmtpMailer", () => {
  it("is a Mailer", () => {
    expect(typeof SmtpMailer.prototype.send).toBe("function");
  });
});

describe("InMemoryMailer", () => {
  it("records messages in order", async () => {
    const mailer = new InMemoryMailer();
    await mailer.send({ to: "a@example.com", subject: "one", text: "1" });
    await mailer.send({ to: "b@example.com", subject: "two", text: "2" });
    expect(mailer.sent.map((m) => m.subject)).toEqual(["one", "two"]);
    expect(mailer.sent[1].to).toBe("b@example.com");
  });
});

describe("senderFor", () => {
  it("shows the brand name and keeps the address from MAIL_FROM", () => {
    expect(senderFor("Academy <no-reply@example.com>")).toEqual({ name: "Shikhi.AI", address: "no-reply@example.com" });
    expect(senderFor("no-reply@example.com")).toEqual({ name: "Shikhi.AI", address: "no-reply@example.com" });
  });
});
