import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { SPEED_MULTIPLIERS, type SimulationHost, type SimulationHostSnapshot, type SpeedMultiplier } from '../../host/SimulationHost';
import { useSimStore } from '../../app/useSimStore';

export type ShortcutAction = 'toggle' | 'reset';

/** Minimal shape of a keyboard event / target used for shortcut handling (testable without a DOM). */
export interface ShortcutKeyEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  target?: unknown;
}

function targetInfo(target: unknown): { tag: string; editable: boolean } {
  const t = target as { tagName?: unknown; isContentEditable?: unknown } | null | undefined;
  const tag = typeof t?.tagName === 'string' ? t.tagName.toUpperCase() : '';
  return { tag, editable: t?.isContentEditable === true };
}

/**
 * Maps a key event to a shortcut action, or null when it must be ignored:
 * modifier combos, auto-repeat, and typing in inputs/textareas/selects/editable elements.
 * Space is additionally ignored on buttons and links so it does not double-activate them.
 */
export function shortcutForEvent(e: ShortcutKeyEvent): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const { tag, editable } = targetInfo(e.target);
  if (editable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return null;
  if (e.key === ' ' || e.key === 'Spacebar') {
    if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return null;
    return 'toggle';
  }
  if (e.key === 'r' || e.key === 'R') return 'reset';
  return null;
}

/** Applies a shortcut action to the host. */
export function runShortcut(host: SimulationHost, action: ShortcutAction): void {
  if (action === 'reset') {
    host.reset();
    return;
  }
  if (host.getSnapshot().running) host.pause();
  else host.resume();
}

/** Human-readable run state. */
export function runStateLabel(snap: Pick<SimulationHostSnapshot, 'running' | 'extinct'>): string {
  if (snap.extinct) return 'Extinct (paused)';
  return snap.running ? 'Running' : 'Paused';
}

const buttonStyle: CSSProperties = {
  background: '#1a2132',
  color: '#d7deee',
  border: '1px solid #3a4560',
  borderRadius: 4,
  padding: '4px 10px',
  fontSize: 13,
  cursor: 'pointer',
};

const disabledStyle: CSSProperties = { opacity: 0.5, cursor: 'not-allowed' };

export interface SimulationControlsProps {
  host: SimulationHost;
}

export function SimulationControls({ host }: SimulationControlsProps) {
  const snap = useSimStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = shortcutForEvent(e);
      if (!action) return;
      e.preventDefault();
      runShortcut(host, action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [host]);

  const canToggle = snap.running || !snap.extinct;

  return (
    <div
      role="group"
      aria-label="Simulation controls"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', fontSize: 13 }}
    >
      <button
        type="button"
        style={{ ...buttonStyle, ...(canToggle ? null : disabledStyle) }}
        disabled={!canToggle}
        aria-keyshortcuts="Space"
        onClick={() => (snap.running ? host.pause() : host.resume())}
      >
        {snap.running ? 'Pause' : 'Resume'}
      </button>
      <button type="button" style={buttonStyle} aria-keyshortcuts="R" onClick={() => host.reset()}>
        Reset
      </button>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        Speed
        <select
          value={snap.speed}
          onChange={(e) => host.setSpeed(Number(e.target.value) as SpeedMultiplier)}
          style={{ ...buttonStyle, padding: '3px 6px' }}
        >
          {SPEED_MULTIPLIERS.map((s) => (
            <option key={s} value={s}>
              {s}x
            </option>
          ))}
        </select>
      </label>
      <span role="status" aria-label="Simulation state">
        State: <strong data-testid="run-state">{runStateLabel(snap)}</strong>
      </span>
      <span>
        Tick: <span data-testid="tick">{snap.tick}</span>
      </span>
      <span>
        Seed: <span data-testid="seed">{snap.seed}</span>
      </span>
      <span style={{ color: '#9aa6c0' }}>
        Shortcuts: <kbd>Space</kbd> pause/resume, <kbd>R</kbd> reset
      </span>
    </div>
  );
}
