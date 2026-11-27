import { jsx } from "react/jsx-runtime";
import * as React from "react";
import { useReducedMotion } from "framer-motion";
const STEP = 1.1;
const MS = 450;
function RollingNumber({ value, className, style }) {
  const reduced = useReducedMotion() ?? false;
  const chars = [...value];
  return /* @__PURE__ */ jsx(
    "span",
    {
      className,
      "data-rolling-number": "",
      style: { display: "inline-flex", alignItems: "flex-start", lineHeight: `${STEP}em`, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", ...style },
      children: chars.map((c, i) => {
        const key = chars.length - i;
        return /\d/.test(c) ? /* @__PURE__ */ jsx(Digit, { d: Number(c), reduced }, `d${key}`) : /* @__PURE__ */ jsx("span", { children: c }, `s${key}`);
      })
    }
  );
}
function Digit({ d, reduced }) {
  const [shown, setShown] = React.useState(d);
  const [from, setFrom] = React.useState(null);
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
  }, [d, reduced]);
  if (from === null) return /* @__PURE__ */ jsx("span", { style: { display: "inline-block", height: `${STEP}em` }, children: shown });
  const up = shown > from;
  const start = up ? 0 : -STEP;
  const end = up ? -STEP : 0;
  const old = /* @__PURE__ */ jsx("span", { "aria-hidden": "true", style: { display: "block", height: `${STEP}em`, userSelect: "none" }, children: from }, "old");
  const now = /* @__PURE__ */ jsx("span", { style: { display: "block", height: `${STEP}em` }, children: shown }, "new");
  return /* @__PURE__ */ jsx("span", { style: { display: "inline-block", height: `${STEP}em`, overflow: "hidden" }, children: /* @__PURE__ */ jsx(
    "span",
    {
      style: {
        display: "block",
        transform: `translateY(${go ? end : start}em)`,
        transition: go ? `transform ${MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : "none"
      },
      children: up ? [old, now] : [now, old]
    }
  ) });
}
export {
  RollingNumber
};
//# sourceMappingURL=RollingNumber.js.map