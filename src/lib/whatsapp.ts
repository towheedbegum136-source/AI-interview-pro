export function sanitizeWhatsappNumber(raw: string): string {
  return (raw || '').replace(/[^0-9]/g, '');
}

export function buildWhatsappUrl(
  rawNumber: string,
  defaultMessage = 'Hello AI Interview Pro Admin, I need assistance with the application.',
  topic?: string,
): string | null {
  const digits = sanitizeWhatsappNumber(rawNumber);
  if (!digits || digits.length < 7 || digits.length > 20) {
    return null;
  }
  const text = topic
    ? `${defaultMessage} (Topic: ${topic})`
    : defaultMessage;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
