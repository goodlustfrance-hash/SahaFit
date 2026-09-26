import nodemailer from "nodemailer";
import { render } from "@react-email/components";

import { env } from "@/env";

/** An image sent with the e-mail and shown in it as `cid:<cid>` (mailboxes block images written as data URLs). */
export type InlineImage = { filename: string; content: Buffer; cid: string; contentType?: string };

type EmailPayload = {
  from?: string;
  to: string;
  subject: string;
  text: string;
  react?: React.ReactElement;
  attachments?: InlineImage[];
};

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth:
    env.SMTP_USER && env.SMTP_PASS
      ? {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        }
      : undefined,
});

export const sendEmail = async ({ from, to, subject, text, react, attachments }: EmailPayload) => {
  // Without an SMTP server the caller must know: it then shows the link to copy instead of pretending the mail left
  if (!env.SMTP_HOST) throw new Error("SMTP_NOT_CONFIGURED");
  try {
    return await transporter.sendMail({
      // The SMTP account decides which sender it accepts: SMTP_FROM wins over the generic address
      from: env.SMTP_FROM ?? from,
      to,
      subject,
      text,
      html: react ? await render(react) : undefined,
      attachments,
    });
  } catch (error) {
    console.error("sendEmail failed:", error);
    throw error;
  }
};
