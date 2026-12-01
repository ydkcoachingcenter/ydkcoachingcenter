import { config } from './config.js';
import type { InquiryInput } from './types.js';

const requestTimeoutMs = 5_000;

const emailEnvironment = [
  ['RESEND_API_KEY', config.resendApiKey],
  ['RESEND_FROM_EMAIL', config.resendFromEmail],
  ['INQUIRY_NOTIFICATION_EMAIL', config.inquiryNotificationEmail],
] as const;

function missingEnvironment(
  entries: readonly (readonly [string, string | undefined])[],
): string[] {
  return entries.filter(([, value]) => !value).map(([name]) => name);
}

const missingEmailEnvironment = missingEnvironment(emailEnvironment);
const emailReady = missingEmailEnvironment.length === 0;

export function logInquiryEmailConfiguration(): void {
  if (emailReady) return;
  const message = `Email enquiry notifications are disabled; configure: ${missingEmailEnvironment.join(', ')}`;
  if (missingEmailEnvironment.length === emailEnvironment.length) {
    console.warn(message);
  } else {
    console.error(message);
  }
}

export async function sendInquiryEmailNotification(inquiry: InquiryInput): Promise<void> {
  if (!emailReady) return;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.resendFromEmail,
        to: [config.inquiryNotificationEmail],
        subject: `New YDK enquiry: ${inquiry.studentName}`,
        text: [
          'A new enquiry was received.',
          `Student: ${inquiry.studentName}`,
          `Phone: ${inquiry.phone}`,
          `Class: ${inquiry.classLevel}`,
          `Course: ${inquiry.courseType || 'Not specified'}`,
        ].join('\n'),
      }),
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}.`);
  } catch (error) {
    console.error('Failed to send email enquiry notification:', error);
  }
}
