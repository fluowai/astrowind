import { getEnvValue } from './env';

export interface EmailSendResult {
  sent: boolean;
  code?: 'NOT_CONFIGURED' | 'PROVIDER_ERROR';
  missingEnvKeys?: string[];
  messageId?: string;
  error?: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(getEnvValue('RESEND_API_KEY') && getEnvValue('EMAIL_FROM'));
}

export function getMissingEmailEnvKeys(): string[] {
  return ['RESEND_API_KEY', 'EMAIL_FROM'].filter((k) => !getEnvValue(k));
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  const apiKey = getEnvValue('RESEND_API_KEY');
  const from = getEnvValue('EMAIL_FROM');

  if (!apiKey || !from) {
    return {
      sent: false,
      code: 'NOT_CONFIGURED',
      missingEnvKeys: getMissingEmailEnvKeys(),
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        sent: false,
        code: 'PROVIDER_ERROR',
        error: `Resend HTTP ${res.status}: ${errText.slice(0, 200)}`,
      };
    }

    const data = (await res.json()) as { id?: string };
    return { sent: true, messageId: data.id };
  } catch (err) {
    return {
      sent: false,
      code: 'PROVIDER_ERROR',
      error: err instanceof Error ? err.message : 'Erro desconhecido ao enviar e-mail.',
    };
  }
}
