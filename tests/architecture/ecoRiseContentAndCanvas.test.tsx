// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    AUTO: 0,
    Scale: { RESIZE: 3, CENTER_BOTH: 1, Events: { RESIZE: 'resize' } },
    Scenes: { Events: { SHUTDOWN: 'shutdown', DESTROY: 'destroy' } },
    Math: {
      Clamp: (v: number, min: number, max: number) => Math.max(min, Math.min(max, v)),
    },
    Scene: function MockScene() {
      // Phaser.Scene constructor stub for jsdom
    },
  },
}));

import { loadEcoRiseWorldCatalog } from '../../src/content/data/ecoRiseWorld';
import { validateEcoRiseWorldCatalog } from '../../src/content/schemas/ecoRiseContentSchema';
import { EcoRiseCanvas, type EcoRiseGameFactory } from '../../src/game/EcoRiseCanvas';
import {
  beginPointerGesture,
  isCleanTapGesture,
  movePointerGesture,
} from '../../src/game/systems/cameraGesture';

afterEach(() => {
  cleanup();
});

describe('EcoRise Static Content Validation & Canvas Lifecycle', () => {
  it('validates the full 6-zone, 60-space, 8-species EcoRise catalog and rejects malformed data', () => {
    const catalog = loadEcoRiseWorldCatalog();
    expect(catalog.zones).toHaveLength(6);
    expect(catalog.spaces).toHaveLength(60);
    expect(catalog.trees).toHaveLength(8);
    expect(catalog.bundles).toHaveLength(3);
    expect(catalog.animals).toHaveLength(6);
    expect(catalog.rapidRangerQuestions).toHaveLength(3);
    expect(catalog.animalRecoveryQuestions).toHaveLength(5);
    expect(catalog.treeRecoveryQuestions).toHaveLength(5);

    // Verify tree recovery questions never mention turtles (Audit Bug #6 invariant!)
    for (const q of catalog.treeRecoveryQuestions) {
      expect(q.prompt.toLowerCase()).not.toContain('turtle');
    }

    // Reject duplicate space IDs or bad bundle pricing
    const badResult = validateEcoRiseWorldCatalog({
      ...catalog,
      spaces: [catalog.spaces[0], catalog.spaces[0]],
    });
    expect(badResult.ok).toBe(false);
  });

  it('maintains strictly one active Phaser game instance across React StrictMode mount/unmount', () => {
    let activeCount = 0;
    const destroySpy = vi.fn(() => {
      activeCount -= 1;
    });
    const factory: EcoRiseGameFactory = vi.fn(() => {
      activeCount += 1;
      return { destroy: destroySpy };
    });

    const { unmount } = render(
      <StrictMode>
        <EcoRiseCanvas createGame={factory} />
      </StrictMode>,
    );

    expect(activeCount).toBe(1);
    unmount();
    expect(activeCount).toBe(0);
    expect(destroySpy).toHaveBeenCalled();
  });

  it('distinguishes drag-panning from clean taps so dragging never triggers plot actions', () => {
    const start = beginPointerGesture(100, 100);
    const tinyJitter = movePointerGesture(start, 103, 102);
    expect(isCleanTapGesture(tinyJitter.next)).toBe(true);

    const drag = movePointerGesture(start, 145, 130);
    expect(drag.next.isDragging).toBe(true);
    expect(isCleanTapGesture(drag.next)).toBe(false);
  });
});
