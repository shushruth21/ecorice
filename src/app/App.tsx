import { useEffect } from 'react';
import { useEcoRiseStore } from '../store/ecoRiseStore';
import { EcoRiseEntryScreen } from '../ui/ecorise/EcoRiseEntryScreen';
import { EcoRiseWorldShell } from '../ui/ecorise/EcoRiseWorldShell';
import { GuardianOnboardingFlow } from '../ui/ecorise/GuardianOnboardingFlow';
import { RowanShowcaseStudio } from '../ui/ecorise/RowanShowcaseStudio';

function isRowanShowcaseRequested(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('showcase') === 'rowan';
}

/**
 * Unified EcoRise Application Entry Point (One Game, One Engine).
 *
 * - Default route `/` loads EcoRise directly (entry screen -> 3-step first-time Guardian onboarding -> 2.5D/3D landscape forest).
 * - Returning players with an existing save enter the forest directly without re-running onboarding.
 * - `?showcase=rowan` opens the 6-view neutral 3D character presentation studio for Rowan.
 * - Detects legacy Canopy Keepers saves on bootstrap and surfaces safe non-destructive migration choice.
 */
export function App() {
  const screen = useEcoRiseStore((s) => s.screen);
  const bootstrap = useEcoRiseStore((s) => s.bootstrap);
  const showStudio = isRowanShowcaseRequested();

  useEffect(() => {
    if (!showStudio) {
      bootstrap(Date.now());
    }
  }, [bootstrap, showStudio]);

  if (showStudio) {
    return <RowanShowcaseStudio />;
  }

  if (screen === 'entry') {
    return <EcoRiseEntryScreen />;
  }

  if (screen === 'onboarding') {
    return <GuardianOnboardingFlow />;
  }

  return <EcoRiseWorldShell />;
}
