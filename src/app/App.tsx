import { useEffect, useState } from 'react';
import { SimulationHost } from '../host/SimulationHost';
import { BALANCED_CONDITION, DEFAULT_GENESIS_SETTINGS } from '../sim/presets/presets';
import { Renderer } from '../ui/canvas/Renderer';
import { SimulationControls } from '../ui/controls/SimulationControls';
import { SimHostProvider } from './useSimStore';

export const DEFAULT_SEED = 1337;

export function App() {
  const [host, setHost] = useState<SimulationHost | null>(null);

  // Create the host in an effect so StrictMode's mount/cleanup/mount cycle gets a fresh,
  // running host after each dispose (dispose is terminal).
  useEffect(() => {
    const created = new SimulationHost({
      seed: DEFAULT_SEED,
      settings: DEFAULT_GENESIS_SETTINGS,
      condition: BALANCED_CONDITION,
      running: true,
    });
    setHost(created);
    return () => {
      created.dispose();
      setHost(null);
    };
  }, []);

  return (
    <main
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#0b0e14',
        color: '#d7deee',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <header style={{ display: 'flex', gap: 16, alignItems: 'baseline', padding: '8px 12px' }}>
        <h1 style={{ margin: 0, fontSize: 18 }}>EvoLab</h1>
        {host && (
          <SimHostProvider host={host}>
            <SimulationControls host={host} />
          </SimHostProvider>
        )}
      </header>
      {host && <Renderer host={host} />}
    </main>
  );
}
