import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HERO_PROPOSITIONS, useHeroPropositions } from "./useHeroPropositions";

describe("useHeroPropositions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initializes with the first proposition fully displayed", () => {
    const { result } = renderHook(() =>
      useHeroPropositions({ disabled: false })
    );

    expect(result.current.displayedText).toBe(HERO_PROPOSITIONS[0]);
    expect(result.current.phraseIndex).toBe(0);
    expect(result.current.isRetracting).toBe(false);
  });

  it("retracts character-by-character after hold duration, and types out 'Oi, whats the job?'", () => {
    const { result } = renderHook(() =>
      useHeroPropositions({
        holdDuration: 1000,
        typeSpeed: 20,
        retractSpeed: 10,
        pauseBetween: 100,
        disabled: false,
      })
    );

    expect(result.current.displayedText).toBe(HERO_PROPOSITIONS[0]);

    // Advance past hold duration -> retraction starts
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.isRetracting).toBe(true);

    // Retract each of the 37 characters
    const initialLen = HERO_PROPOSITIONS[0].length;
    for (let i = 0; i < initialLen; i++) {
      act(() => {
        vi.advanceTimersByTime(10);
      });
    }

    expect(result.current.displayedText).toBe("");

    // Advance pause between phrases (100ms)
    act(() => {
      vi.advanceTimersByTime(100);
    });

    // Should now be at phrase 1 ("Oi, whats the job?") and typing forward
    expect(result.current.phraseIndex).toBe(1);
    expect(result.current.currentPhrase).toBe("Oi, whats the job?");
    expect(result.current.isRetracting).toBe(false);

    // Advance typing for "Oi, whats the job?" (18 chars * 20ms)
    const targetLen = "Oi, whats the job?".length;
    for (let i = 0; i < targetLen; i++) {
      act(() => {
        vi.advanceTimersByTime(20);
      });
    }

    expect(result.current.displayedText).toBe("Oi, whats the job?");
  });

  it("pauses on hover and resumes when hover ends", () => {
    const { result } = renderHook(() =>
      useHeroPropositions({
        holdDuration: 1000,
        disabled: false,
      })
    );

    // Pause
    act(() => {
      result.current.setIsPaused(true);
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Should not have started retracting because it is paused
    expect(result.current.displayedText).toBe(HERO_PROPOSITIONS[0]);
    expect(result.current.isRetracting).toBe(false);

    // Unpause
    act(() => {
      result.current.setIsPaused(false);
    });

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current.isRetracting).toBe(true);
  });

  it("skipToNext triggers immediate retraction", () => {
    const { result } = renderHook(() =>
      useHeroPropositions({
        holdDuration: 10000,
        disabled: false,
      })
    );

    expect(result.current.isRetracting).toBe(false);

    act(() => {
      result.current.skipToNext();
    });

    expect(result.current.isRetracting).toBe(true);
  });
});
