import { buttonClass } from '../ui';

/** <Link>/<a> com a aparência do Button do sistema (mesma fonte: ui.buttonClass). */
export function linkButtonClass(
  variant: 'primary' | 'dark' | 'secondary' | 'ghost' = 'secondary',
  size: 'md' | 'lg' = 'md',
  extra = ''
): string {
  return buttonClass(variant, size, extra);
}
