import { memo, useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { EcoRiseWorldScene } from './scenes/EcoRiseWorldScene';

export interface EcoRiseGameHandle {
  destroy(removeCanvas: boolean, noReturn?: boolean): void;
}

export type EcoRiseGameFactory = (
  config: Phaser.Types.Core.GameConfig,
) => EcoRiseGameHandle;

export interface EcoRiseCanvasProps {
  readonly createGame?: EcoRiseGameFactory;
}

const defaultGameFactory: EcoRiseGameFactory = (config) => new Phaser.Game(config);

/**
 * Single authoritative Phaser 3 canvas host for EcoRise.
 * Guarantees strictly one active canvas, clean StrictMode unmount/remount teardown,
 * and responsive full-bleed landscape resizing.
 */
export const EcoRiseCanvas = memo(function EcoRiseCanvas({
  createGame = defaultGameFactory,
}: EcoRiseCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameInstanceRef = useRef<EcoRiseGameHandle | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (gameInstanceRef.current) {
      gameInstanceRef.current.destroy(true);
      gameInstanceRef.current = null;
    }
    container.innerHTML = '';

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: container,
      width: container.clientWidth || 1280,
      height: container.clientHeight || 720,
      backgroundColor: '#254432',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [EcoRiseWorldScene],
    };

    const instance = createGame(config);
    gameInstanceRef.current = instance;

    return () => {
      if (gameInstanceRef.current) {
        gameInstanceRef.current.destroy(true);
        gameInstanceRef.current = null;
      }
      container.innerHTML = '';
    };
  }, [createGame]);

  return (
    <div
      ref={containerRef}
      className="ecorise-canvas-host"
      data-testid="ecorise-canvas-host"
      role="region"
      aria-label="EcoRise interactive 2.5D conservation sanctuary canvas"
    />
  );
});
