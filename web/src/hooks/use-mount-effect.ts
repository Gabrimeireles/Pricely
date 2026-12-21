import { useEffect } from 'react';

// Único lugar com useEffect liberado (eslint.agent-bans.mjs): integrar com sistema externo no mount.
export function useMountEffect(effect: () => void | (() => void)) {
  useEffect(effect, []);
}
