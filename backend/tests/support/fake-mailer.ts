import type { EmailMessage, Mailer } from "../../src/email/mailer.js";

export class FakeMailer implements Mailer {
  sent: EmailMessage[] = [];
  fail = false;
  async send(m: EmailMessage) {
    if (this.fail) throw new Error("smtp down");
    this.sent.push(m);
  }
  /** Extracts the raw token from the most recent email's accept link (fragment). */
  lastToken(): string {
    const m = /#token=([A-Za-z0-9_-]+)/.exec(this.sent.at(-1)?.text ?? "");
    if (!m?.[1]) throw new Error("no token in last email");
    return m[1];
  }
}
