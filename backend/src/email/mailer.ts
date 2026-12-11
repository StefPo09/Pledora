export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** `send` resolves on success and throws on failure. Implementations must never log secrets. */
export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

export interface ResendOptions {
  apiKey: string;
  from: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Minimal Resend client over fetch (no SDK dependency). */
export class ResendMailer implements Mailer {
  private readonly fetchImpl: typeof fetch;
  constructor(private readonly opts: ResendOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async send(m: EmailMessage): Promise<void> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: this.opts.from, to: [m.to], subject: m.subject, text: m.text, html: m.html }),
      signal: AbortSignal.timeout(this.opts.timeoutMs ?? 10_000),
    });
    if (!res.ok) throw new Error(`Resend responded with HTTP ${res.status}`);
  }
}

/** Development only: prints the email (including any links) instead of sending it. */
export class ConsoleMailer implements Mailer {
  constructor(private readonly log: (line: string) => void = console.log) {}
  async send(m: EmailMessage): Promise<void> {
    this.log(`[dev email] to=${m.to} subject=${m.subject}\n${m.text}`);
  }
}

/** Used when email is not configured in production: fails loudly so callers can report emailSent=false. */
export class DisabledMailer implements Mailer {
  async send(): Promise<void> {
    throw new Error("Email is not configured (RESEND_API_KEY / EMAIL_FROM).");
  }
}
