import { useEffect, useRef, useState } from "react";

/**
 * A code snippet on a Builder card: monospace, no wrapping, scrolls sideways.
 * The card itself is swipeable, so the block stops pointer events from reaching the card's drag
 * and tap handlers: a sideways drag here scrolls the code instead of changing card.
 */
export function CodeBlock({ language, snippet }: { language: string; snippet: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const stop = (e: Event) => e.stopPropagation();
    el.addEventListener("pointerdown", stop);
    el.addEventListener("touchstart", stop, { passive: true });
    return () => {
      el.removeEventListener("pointerdown", stop);
      el.removeEventListener("touchstart", stop);
    };
  }, []);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
    } catch {
      // Clipboard can be unavailable (permissions, older browsers); the text stays selectable.
    }
  };

  return (
    <div
      ref={ref}
      data-nogesture
      data-testid="code-block"
      className="mt-5 overflow-hidden rounded-2xl border border-ink/10 bg-[#f4f1ea] dark:border-paper/10 dark:bg-[#0f2236]"
    >
      <div className="flex items-center justify-between border-b border-ink/10 px-3 py-1 font-sans text-xs dark:border-paper/10">
        <span className="font-semibold uppercase tracking-wider text-ink/70 dark:text-paper/70">
          {language}
        </span>
        <button
          type="button"
          onClick={copy}
          className="min-h-[36px] rounded-lg px-2 font-semibold text-sea-dark active:bg-ink/10 dark:text-sea-light dark:active:bg-paper/10"
          aria-label={copied ? "Copied" : `Copy ${language} code`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre
        tabIndex={0}
        aria-label={`${language} code`}
        className="outline-none focus-visible:ring-2 focus-visible:ring-brass/60 overflow-x-auto whitespace-pre p-3 font-mono text-[13px] leading-relaxed text-ink dark:text-paper [overscroll-behavior-x:contain]"
      >
        <code>{snippet}</code>
      </pre>
    </div>
  );
}
