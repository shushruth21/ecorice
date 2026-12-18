import { useEffect } from 'react';
import { useEcoRiseStore } from '../store/ecoRiseStore';
import { EcoRiseEntryScreen } from '../ui/ecorise/EcoRiseEntryScreen';
import { EcoRiseWorldShell } from '../ui/ecorise/EcoRiseWorldShell';

/**
 * Unified EcoRise Application Entry Point (Batch 1 — One Game, One Engine).
 *
 * - Default route `/` loads EcoRise directly (clean entry screen -> full-bleed 2.5D landscape forest).
 * - Legacy `?preview=guardian` query bookmarks smoothly enter EcoRise without maintaining two competing games.
 * - Detects legacy Canopy Keepers saves on bootstrap and surfaces safe non-destructive migration choice.
 */
export function App() {
  const screen = useEcoRiseStore((s) => s.screen);
  const bootstrap = useEcoRiseStore((s) => s.bootstrap);

  useEffect(() => {
    bootstrap(Date.now());
  }, [bootstrap]);

  if (screen === 'entry') {
    return <EcoRiseEntryScreen />;
  }

  return <EcoRiseWorldShell />;
}
