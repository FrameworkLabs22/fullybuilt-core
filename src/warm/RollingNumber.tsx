import * as React from "react";
import { useReducedMotion } from "framer-motion";

interface RollingNumberProps {
  /** The formatted value to show, e.g. "12.4%" or "$8,210". Digits roll; everything else is static. */
  value: string;
  className?: string;
  style?: React.CSSProperties;
}

const STEP = 1.1; // em: one digit's slot height (also the line height)
const MS = 450;
/** One character's box: top-aligned so rolling and resting digits sit on the same line. */
const CELL: React.CSSProperties = { display: "inline-block", verticalAlign: "top", height: `${STEP}em` };

/**
 * A number whose digits roll like a counter when the value changes (HeadlineChart's headline):
 * a digit that goes up slides in from below, one that goes down from above. Digits are keyed
 * from the right, so a value that grows a digit keeps the ones place still.
 *
 * At rest the DOM holds only the real characters, so copy, find-in-page and screen readers all
 * read the plain value; the outgoing digit exists only for the roll and is aria-hidden.
 * Inline-blocks, not flex: flex items copy with a line break between every character.
 * Under prefers-reduced-motion the digits change without moving.
 */
export function RollingNumber({ value, className, style }: RollingNumberProps) {
  const reduced = useReducedMotion() ?? false;
  const chars = [...value];
  return (
    <span
      className={className}
      data-rolling-number=""
      style={{ display: "inline-block", lineHeight: `${STEP}em`, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", ...style }}
    >
      {chars.map((c, i) => {
        const key = chars.length - i;
        return /\d/.test(c) ? <Digit key={`d${key}`} d={Number(c)} reduced={reduced} /> : <span key={`s${key}`} style={CELL}>{c}</span>;
      })}
    </span>
  );
}

function Digit({ d, reduced }: { d: number; reduced: boolean }) {
  const [shown, setShown] = React.useState(d);
  const [from, setFrom] = React.useState<number | null>(null);
  const [go, setGo] = React.useState(false);

  React.useEffect(() => {
    if (d === shown) return;
    if (reduced) {
      setShown(d);
      return;
    }
    setFrom(shown);
    setShown(d);
    setGo(false);
    // Two frames: paint the start position, then let the transition run to the end.
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setGo(true));
    });
    const done = setTimeout(() => {
      setFrom(null);
      setGo(false);
    }, MS + 30);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(done);
    };
    // `shown` is read as the previous digit on purpose; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, reduced]);

  if (from === null) return <span style={CELL}>{shown}</span>;

  const up = shown > from;
  // Strip order and travel: going up, the new digit sits below and the strip slides up.
  const start = up ? 0 : -STEP;
  const end = up ? -STEP : 0;
  const old = (
    <span key="old" aria-hidden="true" style={{ display: "block", height: `${STEP}em`, userSelect: "none" }}>
      {from}
    </span>
  );
  const now = (
    <span key="new" style={{ display: "block", height: `${STEP}em` }}>
      {shown}
    </span>
  );
  return (
    <span style={{ ...CELL, overflow: "hidden" }}>
      <span
        style={{
          display: "block",
          transform: `translateY(${go ? end : start}em)`,
          transition: go ? `transform ${MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : "none",
        }}
      >
        {up ? [old, now] : [now, old]}
      </span>
    </span>
  );
}
