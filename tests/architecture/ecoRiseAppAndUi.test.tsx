// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app/App';
import {
  LEGACY_PREVIEW_STORAGE_KEY,
  type EcoRiseStorageLike,
} from '../../src/persistence/ecorise';
import {
  configureEcoRisePersistenceForTests,
  useEcoRiseStore,
} from '../../src/store/ecoRiseStore';

vi.mock('../../src/game/EcoRiseCanvas', () => ({
  EcoRiseCanvas: () => <div data-testid="mock-ecorise-canvas">Mock Canvas</div>,
}));

function createMemoryStorage(initial: Record<string, string> = {}): EcoRiseStorageLike {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

function enterWorldAsNewPlayer(): void {
  fireEvent.click(screen.getByTestId('entry-play-btn'));
  fireEvent.click(screen.getByTestId('onboarding-continue-to-customize-btn'));
  fireEvent.click(screen.getByTestId('onboarding-continue-to-enter-btn'));
  fireEvent.click(screen.getByTestId('onboarding-enter-forest-btn'));
}

afterEach(() => {
  cleanup();
  Object.defineProperty(window, 'innerWidth', { writable: true, value: 1280 });
  Object.defineProperty(window, 'innerHeight', { writable: true, value: 720 });
});

describe('EcoRise Unified App, Trivia Integration & Audit Bug Regressions', () => {
  it('renders clean EcoRise entry screen and enters the unified forest world', () => {
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage);

    render(<App />);
    expect(screen.getByTestId('ecorise-entry-screen')).toBeTruthy();
    expect(screen.getByText('EcoRise')).toBeTruthy();

    enterWorldAsNewPlayer();
    expect(screen.getByTestId('ecorise-world-shell')).toBeTruthy();
    expect(screen.getByTestId('mock-ecorise-canvas')).toBeTruthy();
  });

  it('surfaces Legacy Migration choice on first launch and migrates when chosen', () => {
    const t0 = 1_700_000_000_000;
    const storage = createMemoryStorage({
      [LEGACY_PREVIEW_STORAGE_KEY]: JSON.stringify({
        schemaVersion: 2,
        savedAtMs: t0,
        treelings: 333,
        clearedPlotIds: ['gp_01', 'gp_02', 'gp_03'],
        plantedTrees: [],
      }),
    });
    configureEcoRisePersistenceForTests(storage, t0);

    render(<App />);
    expect(screen.getByTestId('legacy-migration-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('migrate-preview-btn'));

    expect(screen.getByTestId('ecorise-world-shell')).toBeTruthy();
    expect(screen.getByTestId('hud-treelings').textContent).toContain('333');
  });

  it('runs playable 5-question Nature Trivia from Missions and awards Treelings strictly once', () => {
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage);

    render(<App />);
    enterWorldAsNewPlayer();
    const balanceBefore = useEcoRiseStore.getState().gameState.treelings;

    fireEvent.click(screen.getByTestId('nav-missions-btn'));
    fireEvent.click(screen.getByTestId('launch-trivia-btn'));
    expect(screen.getByTestId('trivia-modal')).toBeTruthy();

    // Test Exit Round confirmation keeps Next Question accessible after answering (Audit Bug #2)
    fireEvent.click(screen.getByTestId('trivia-choice-0'));
    fireEvent.click(screen.getByTestId('close-trivia-btn'));
    expect(screen.getByTestId('trivia-exit-confirm')).toBeTruthy();
    expect(screen.getByTestId('trivia-next-btn')).toBeTruthy();
    fireEvent.click(screen.getByTestId('trivia-stay-btn'));

    // Complete all 5 questions
    for (let i = 0; i < 5; i += 1) {
      if (i > 0) {
        fireEvent.click(screen.getByTestId('trivia-choice-0'));
      }
      fireEvent.click(screen.getByTestId('trivia-next-btn'));
    }

    expect(screen.getByTestId('trivia-summary')).toBeTruthy();
    expect(useEcoRiseStore.getState().gameState.treelings).toBeGreaterThan(balanceBefore);
  });

  it('uses heritage tree questions for tree recovery and fixes singular/plural badge + returnToGuardian zone sync', () => {
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage);

    render(<App />);
    fireEvent.click(screen.getByTestId('entry-demo-btn'));
    fireEvent.click(screen.getByTestId('confirm-enter-demo-btn'));

    // Create a tree recovery case in isolated Demo Mode
    act(() => {
      useEcoRiseStore.getState().demoCreateRecoveryCase();
    });
    const hudBtn = screen.getByTestId('hud-recover-btn');
    expect(hudBtn.textContent).toContain('1 Case');

    fireEvent.click(hudBtn);
    expect(screen.getByTestId('recovery-quiz-modal')).toBeTruthy();
    const prompt = screen.getByTestId('ranger-quiz-prompt').textContent ?? '';
    expect(prompt.toLowerCase()).not.toContain('turtle');

    // Close modal, focus Oak Ridge, then click Return to Guardian -> activeZoneId syncs back to Forest Edge
    fireEvent.click(screen.getByTestId('close-ranger-quiz-btn'));
    act(() => {
      useEcoRiseStore.getState().focusZone('oak_ridge');
    });
    expect(useEcoRiseStore.getState().activeZoneId).toBe('oak_ridge');
    fireEvent.click(screen.getByTestId('cam-return-guardian-btn'));
    expect(useEcoRiseStore.getState().activeZoneId).toBe('forest_edge');
  });

  it('shows friendly portrait rotate prompt on narrow portrait phones', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, value: 390 });
    Object.defineProperty(window, 'innerHeight', { writable: true, value: 844 });

    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage);
    useEcoRiseStore.getState().startOrContinueGame();

    render(<App />);
    expect(screen.getByTestId('portrait-rotate-prompt')).toBeTruthy();
    expect(screen.getByText('Rotate to explore EcoRise')).toBeTruthy();
  });

  it('traps Tab/Shift+Tab inside modals, dismisses on Escape, and restores focus to the trigger', () => {
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage);

    render(<App />);
    enterWorldAsNewPlayer();

    // 1. Open Marketplace from focused bottom-nav trigger
    const marketBtn = screen.getByTestId('nav-marketplace-btn');
    marketBtn.focus();
    expect(document.activeElement).toBe(marketBtn);
    fireEvent.click(marketBtn);

    const dialog = screen.getByTestId('marketplace-modal');
    const closeBtn = screen.getByTestId('close-marketplace-btn');
    expect(document.activeElement).toBe(closeBtn);

    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    expect(first).toBe(closeBtn);
    expect(last).toBeDefined();
    expect(last).not.toBe(first);

    // Shift+Tab on first element wraps to last element inside dialog
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab on last element wraps back to first element inside dialog
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(first);

    // Escape dismisses modal and restores focus cleanly to the opener button
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('marketplace-modal')).toBeNull();
    expect(document.activeElement).toBe(marketBtn);

    // 2. Verify Escape + focus restoration on Guardian Avatar modal as well
    const avatarBtn = screen.getByTestId('hud-avatar-btn');
    avatarBtn.focus();
    fireEvent.click(avatarBtn);
    expect(screen.getByTestId('avatar-modal')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('avatar-modal')).toBeNull();
    expect(document.activeElement).toBe(avatarBtn);
  });

  it('supports keyboard 1-4 selection in Nature Trivia and awards zero Treelings if abandoned early', () => {
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage);

    render(<App />);
    enterWorldAsNewPlayer();
    const startingBalance = useEcoRiseStore.getState().gameState.treelings;

    fireEvent.click(screen.getByTestId('nav-missions-btn'));
    fireEvent.click(screen.getByTestId('launch-trivia-btn'));
    expect(screen.getByTestId('trivia-modal')).toBeTruthy();

    // Select answer 2 via keyboard key '2' on Question 1
    fireEvent.keyDown(document, { key: '2' });
    expect(screen.getByTestId('trivia-feedback')).toBeTruthy();
    expect(screen.getByTestId('trivia-explanation')).toBeTruthy();
    // No mid-round Treelings payout
    expect(useEcoRiseStore.getState().gameState.treelings).toBe(startingBalance);

    // Advance to Question 2 and select answer 4 via keyboard key '4'
    fireEvent.click(screen.getByTestId('trivia-next-btn'));
    expect(screen.getByTestId('trivia-progress').textContent).toContain(
      'Question 2 of 5',
    );
    fireEvent.keyDown(document, { key: '4' });
    expect(screen.getByTestId('trivia-feedback')).toBeTruthy();

    // Press Escape to trigger exit confirmation, then abandon without reward
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('trivia-exit-confirm')).toBeTruthy();
    fireEvent.click(screen.getByTestId('trivia-confirm-leave-btn'));

    expect(screen.queryByTestId('trivia-modal')).toBeNull();
    expect(useEcoRiseStore.getState().gameState.treelings).toBe(startingBalance);
    expect(useEcoRiseStore.getState().completedTriviaRoundsInSession).toBe(0);
  });
});
