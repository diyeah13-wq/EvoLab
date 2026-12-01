import { createContext, createElement, useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { SimulationHost, SimulationHostSnapshot } from '../host/SimulationHost';

const SimHostContext = createContext<SimulationHost | null>(null);

export interface SimHostProviderProps {
  host: SimulationHost;
  children?: ReactNode;
}

/** Exposes one SimulationHost to the component tree. */
export function SimHostProvider({ host, children }: SimHostProviderProps) {
  return createElement(SimHostContext.Provider, { value: host }, children);
}

/** Returns the host from context. Throws if used outside a SimHostProvider. */
export function useSimHost(): SimulationHost {
  const host = useContext(SimHostContext);
  if (!host) throw new Error('useSimHost must be used inside a SimHostProvider');
  return host;
}

/** Subscribes to the host's status snapshot (one update per frame, only when it changed). */
export function useSimStore(): SimulationHostSnapshot {
  const host = useSimHost();
  return useSyncExternalStore(host.subscribe, host.getSnapshot, host.getSnapshot);
}
