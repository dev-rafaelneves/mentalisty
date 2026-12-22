import fs from "node:fs";
import path from "node:path";

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  actionUrl?: string;
}

const DEV_OUTBOX_FILE = path.resolve(process.cwd(), ".data", "dev-emails.jsonl");

export async function sendTransactionalEmail(
  email: OutgoingEmail,
): Promise<{ delivered: boolean; mode: "resend" | "dev-outbox" }> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || "Mentalisty <no-reply@mentalisty.com.br>";

  if (resendApiKey) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Resend email delivery failed (${response.status}): ${body}`);
    }

    return { delivered: true, mode: "resend" };
  }

  // Safe local/test fallback: persist to .data/dev-emails.jsonl (gitignored)
  if (process.env.NODE_ENV !== "test") {
    try {
      fs.mkdirSync(path.dirname(DEV_OUTBOX_FILE), { recursive: true });
      fs.appendFileSync(
        DEV_OUTBOX_FILE,
        `${JSON.stringify({
          sentAt: new Date().toISOString(),
          to: email.to,
          subject: email.subject,
          actionUrl: email.actionUrl ?? null,
        })}\n`,
        "utf8",
      );
      console.info(
        `[mentalisty:email:dev] To=${email.to} Subject="${email.subject}" URL=${email.actionUrl ?? "-"}`,
      );
    } catch {
      // Non-fatal in read-only filesystems
    }
  }

  return { delivered: true, mode: "dev-outbox" };
}
