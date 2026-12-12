import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { buttonClass } from '../ui';

/*
 * Link com a aparência do Button do sistema (ui.tsx), para ações que navegam
 * (link externo ou rota). Mesmos tokens, alturas e foco do Button.
 */
type Variant = 'primary' | 'dark' | 'secondary';

export function LinkButton({
  variant = 'secondary',
  to,
  className = '',
  children,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className'> & {
  variant?: Variant;
  /** Rota interna (react-router). Sem `to`, usa `href`. */
  to?: string;
  className?: string;
  children: ReactNode;
}) {
  const cls = buttonClass(variant, 'md', className);
  if (to) {
    return (
      <Link to={to} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <a {...props} className={cls}>
      {children}
    </a>
  );
}
