import { useEffect, useRef, useState } from "react";
import { appMode } from "../../services/serviceFactory";

export const HERO_PROPOSITIONS = [
  "What business idea are we validating?",
  "Oi, whats the job?",
  "No fluff. What's the hypothesis?",
  "Rule one: check the data first.",
  "Prove it before you build it.",
  "Got an idea? Let's test it.",
];

export interface UseHeroPropositionsOptions {
  propositions?: string[];
  holdDuration?: number;
  typeSpeed?: number;
  retractSpeed?: number;
  pauseBetween?: number;
  disabled?: boolean;
  manual?: boolean;
}

export function useHeroPropositions(options: UseHeroPropositionsOptions = {}) {
  const {
    propositions = HERO_PROPOSITIONS,
    holdDuration = 3200,
    typeSpeed = 48,
    retractSpeed = 22,
    pauseBetween = 280,
    disabled = appMode === "test",
    manual = false,
  } = options;

  const [phraseIndex, setPhraseIndex] = useState(0);
  const [displayedText, setDisplayedText] = useState(propositions[0] ?? "");
  const [isRetracting, setIsRetracting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentPhrase = propositions[phraseIndex] ?? "";

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const skipToNext = () => {
    if (manual) {
      const nextIndex = (phraseIndex + 1) % propositions.length;
      setPhraseIndex(nextIndex);
      setDisplayedText(propositions[nextIndex] ?? "");
      return;
    }
    clearTimer();
    setIsRetracting(true);
  };

  useEffect(() => {
    if (disabled || manual) return;
    if (isPaused) return;

    clearTimer();

    if (!isRetracting) {
      if (displayedText === currentPhrase) {
        timerRef.current = setTimeout(() => {
          setIsRetracting(true);
        }, holdDuration);
      } else {
        timerRef.current = setTimeout(() => {
          setDisplayedText(currentPhrase.slice(0, displayedText.length + 1));
        }, typeSpeed);
      }
    } else {
      if (displayedText.length > 0) {
        timerRef.current = setTimeout(() => {
          setDisplayedText((prev) => prev.slice(0, -1));
        }, retractSpeed);
      } else {
        timerRef.current = setTimeout(() => {
          setPhraseIndex((prev) => (prev + 1) % propositions.length);
          setIsRetracting(false);
        }, pauseBetween);
      }
    }

    return clearTimer;
  }, [
    disabled,
    manual,
    isPaused,
    isRetracting,
    displayedText,
    currentPhrase,
    phraseIndex,
    propositions.length,
    holdDuration,
    typeSpeed,
    retractSpeed,
    pauseBetween,
  ]);

  return {
    displayedText,
    currentPhrase,
    isRetracting,
    isPaused,
    setIsPaused,
    skipToNext,
    phraseIndex,
  };
}
