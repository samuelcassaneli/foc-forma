import { describe, expect, it } from 'vitest';
import {
  emailIdentity,
  isSameEmailIdentity,
  maskEmail,
} from '../../supabase/functions/_shared/mercadopago.ts';

describe('Mercado Pago — pagador igual ao recebedor', () => {
  it('variante com +tag e pontos do Gmail é a mesma conta', () => {
    expect(isSameEmailIdentity('aiucmt.kiaaivmtq+teste@gmail.com', 'aiucmtkiaaivmtq@gmail.com')).toBe(true);
    expect(isSameEmailIdentity('Dono+x@GoogleMail.com', 'dono@gmail.com')).toBe(true);
  });

  it('e-mails diferentes não batem; pontos só são ignorados no Gmail', () => {
    expect(isSameEmailIdentity('outro@gmail.com', 'dono@gmail.com')).toBe(false);
    expect(isSameEmailIdentity('a.b@empresa.com.br', 'ab@empresa.com.br')).toBe(false);
    expect(isSameEmailIdentity('', 'dono@gmail.com')).toBe(false);
    expect(emailIdentity('a.b+c@empresa.com.br')).toBe('a.b@empresa.com.br');
  });

  it('mascara o e-mail para o log', () => {
    expect(maskEmail('aiucmt.kiaaivmtq+teste@gmail.com')).toBe('ai***@gmail.com');
    expect(maskEmail(null)).toBe('***');
  });
});
