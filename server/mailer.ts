import nodemailer from 'nodemailer';

export type CodeSender = (code: string) => Promise<void>;

/**
 * Emails the setup code to MAIL_TO through any SMTP server. Returns null when
 * the settings are missing, so the app can say email is not set up.
 */
export function createCodeSender(env: Record<string, string | undefined>): CodeSender | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_TO } = env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !MAIL_TO) return null;
  const port = Number(SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return async (code: string) => {
    await transport.sendMail({
      from: SMTP_USER,
      to: MAIL_TO,
      subject: 'Brin password code',
      text: `Your Brin code is ${code}. It expires in 10 minutes. If you did not ask for this, ignore it.`,
    });
  };
}
