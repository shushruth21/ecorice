import { useEffect } from 'react';
import { useEcoRiseStore } from '../store/ecoRiseStore';
import { EcoRiseEntryScreen } from '../ui/ecorise/EcoRiseEntryScreen';
import { EcoRiseWorldShell } from '../ui/ecorise/EcoRiseWorldShell';
import { GuardianOnboardingFlow } from '../ui/ecorise/GuardianOnboardingFlow';

/**
 * Unified EcoRise Application Entry Point (One Game, One Engine).
 *
 * - Default route `/` loads EcoRise directly (entry screen -> 3-step first-time Guardian onboarding -> 2.5D/3D landscape forest).
 * - Returning players with an existing save enter the forest directly without re-running onboarding.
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

  if (screen === 'onboarding') {
    return <GuardianOnboardingFlow />;
  }

  return <EcoRiseWorldShell />;
}
