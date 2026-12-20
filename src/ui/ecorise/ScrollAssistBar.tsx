import { useCallback, useEffect, useState, type RefObject } from 'react';

export interface ScrollAssistBarProps {
  readonly scrollRef: RefObject<HTMLElement | null>;
  readonly label?: string;
  readonly downLabel?: string;
  readonly upLabel?: string;
  readonly reducedMotion?: boolean;
}

/**
 * Accessible cross-device scroll helper for touch tablets (iPadOS Safari), phones,
 * laptops, and keyboard/switch users.
 *
 * Automatically appears ONLY when the target scroll container has vertical overflow,
 * giving players clear visual feedback plus large 44px one-tap Up/Down scroll controls
 * alongside native swipe, wheel, scrollbar, and keyboard scrolling.
 */
export function ScrollAssistBar({
  scrollRef,
  label = 'Scroll options',
  downLabel = 'Scroll Down',
  upLabel = 'Scroll Up',
  reducedMotion = false,
}: ScrollAssistBarProps) {
  const [state, setState] = useState({
    hasOverflow: false,
    canScrollUp: false,
    canScrollDown: false,
  });

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const hasOverflow = maxScroll > 12;
    const canScrollUp = hasOverflow && el.scrollTop > 8;
    const canScrollDown = hasOverflow && el.scrollTop < maxScroll - 8;
    setState((prev) =>
      prev.hasOverflow === hasOverflow &&
      prev.canScrollUp === canScrollUp &&
      prev.canScrollDown === canScrollDown
        ? prev
        : { hasOverflow, canScrollUp, canScrollDown },
    );
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    measure();
    const onScroll = () => measure();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => measure());
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }

    const timer = window.setTimeout(measure, 180);

    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [scrollRef, measure]);

  if (!state.hasOverflow) return null;

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientHeight * 0.68));
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({
        top: direction * step,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    } else {
      el.scrollTop += direction * step;
    }
    window.setTimeout(measure, 220);
  };

  return (
    <div
      className="ecorise-scroll-assist"
      role="group"
      aria-label={label}
      data-testid="scroll-assist-bar"
    >
      <button
        type="button"
        className="ecorise-scroll-assist-btn"
        disabled={!state.canScrollUp}
        onClick={() => scrollByStep(-1)}
        aria-label={upLabel}
        data-testid="scroll-assist-up-btn"
      >
        ▲ {upLabel}
      </button>
      <button
        type="button"
        className="ecorise-scroll-assist-btn is-primary"
        disabled={!state.canScrollDown}
        onClick={() => scrollByStep(1)}
        aria-label={downLabel}
        data-testid="scroll-assist-down-btn"
      >
        ▼ {downLabel}
      </button>
    </div>
  );
}
