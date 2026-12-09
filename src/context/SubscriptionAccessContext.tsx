import { createContext, useContext } from 'react';
import type { TrainerSubscriptionAccess } from '../types/domain';

interface SubscriptionAccessValue {
  access: TrainerSubscriptionAccess | null;
  refresh: () => Promise<void>;
}

/** Estado da assinatura do personal resolvido pelo RoleRoute (evita nova consulta por tela). */
export const SubscriptionAccessContext = createContext<SubscriptionAccessValue>({
  access: null,
  refresh: async () => {},
});

export function useSubscriptionAccess(): SubscriptionAccessValue {
  return useContext(SubscriptionAccessContext);
}
