import { env } from '../config/env';
import { logger } from './logger';

export interface SendEmailOptions {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  messageId?: string;
}

/**
 * Sends transactional email via Brevo's HTTPS REST API (port 443),
 * avoiding outbound SMTP port restrictions on Render Free tier.
 */
export async function sendTransactionalEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  if (!env.BREVO_API_KEY || env.NODE_ENV === 'test') {
    logger.info('Brevo email skipped (missing BREVO_API_KEY or test environment)', {
      toEmail: options.toEmail,
      subject: options.subject,
    });
    return { sent: false, skipped: true };
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: env.BREVO_SENDER_NAME,
          email: env.BREVO_SENDER_EMAIL,
        },
        to: [
          {
            email: options.toEmail,
            name: options.toName || options.toEmail,
          },
        ],
        subject: options.subject,
        htmlContent: options.htmlContent,
        ...(options.textContent ? { textContent: options.textContent } : {}),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown Brevo error');
      logger.error('Brevo HTTPS API request failed', {
        status: response.status,
        errorText,
      });
      return { sent: false };
    }

    const data = (await response.json().catch(() => ({}))) as { messageId?: string };
    logger.info('Brevo transactional email sent', {
      toEmail: options.toEmail,
      subject: options.subject,
      messageId: data.messageId,
    });

    return { sent: true, messageId: data.messageId };
  } catch (err) {
    logger.error('Brevo HTTPS API network failure', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { sent: false };
  }
}
