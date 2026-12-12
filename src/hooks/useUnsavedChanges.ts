import { useContext, useEffect, useRef } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';

/** Browser unload and SPA transitions share the same unsaved-work guard. */
export function useUnsavedChanges(dirty: boolean) {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const pending = useRef(dirty);
  pending.current = dirty;
  const confirmLeave = () => {
    if (!pending.current) return true;
    if (!window.confirm('Há alterações no treino que não foram salvas. Sair e descartar?')) return false;
    pending.current = false;
    return true;
  };
  useEffect(() => {
    let index = window.history.state?.idx ?? 0;
    let restoring = false;
    const pop = (event: PopStateEvent) => {
      const next = event.state?.idx ?? 0;
      if (restoring) { restoring = false; event.stopImmediatePropagation(); return; }
      if (!confirmLeave() && next !== index) {
        event.stopImmediatePropagation(); restoring = true; window.history.go(index - next);
      } else index = next;
    };
    window.addEventListener('popstate', pop, true);
    const push = navigator.push, replace = navigator.replace, go = navigator.go;
    navigator.push = (...args) => { if (confirmLeave()) { push.apply(navigator, args); index = window.history.state?.idx ?? index; } };
    navigator.replace = (...args) => { if (confirmLeave()) { replace.apply(navigator, args); index = window.history.state?.idx ?? index; } };
    navigator.go = (...args) => { if (confirmLeave()) go.apply(navigator, args); };
    const unload = (event: BeforeUnloadEvent) => {
      if (pending.current) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', unload);
    return () => {
      navigator.push = push; navigator.replace = replace; navigator.go = go;
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('popstate', pop, true);
    };
  }, [navigator]);
  return confirmLeave;
}
