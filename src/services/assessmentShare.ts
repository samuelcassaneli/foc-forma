/** Must run from a user gesture: no asynchronous PDF preparation before share(). */
export async function shareAssessmentFile(file: File): Promise<'shared' | 'cancelled' | 'fallback'> {
  try {
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) return 'fallback';
    await navigator.share({ files: [file], title: 'Avaliação física — FOC Forma' });
    return 'shared';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'fallback';
  }
}

export function assessmentWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent('Olá! Segue o PDF da sua avaliação física no FOC Forma.')}`;
}
