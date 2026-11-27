import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import * as React from "react";
import { useReducedMotion } from "framer-motion";
import * as echarts from "echarts/core";
import { LineChart, EffectScatterChart, ScatterChart } from "echarts/charts";
import { GridComponent, TooltipComponent, VisualMapPiecewiseComponent, MarkLineComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { WARM, resetWarmCache, seriesColor } from "../theme";
import { RollingNumber } from "../RollingNumber";
echarts.use([LineChart, EffectScatterChart, ScatterChart, GridComponent, TooltipComponent, VisualMapPiecewiseComponent, MarkLineComponent, CanvasRenderer]);
const MAX_PULSES = 4;
function HeadlineChart({ labels, values, series, onToggleSeries, format, compare, delta, deltaLabel, reference, color, partial, ariaLabel }) {
  const reduced = useReducedMotion();
  const boxRef = React.useRef(null);
  const chartRef = React.useRef(null);
  const multi = !!series;
  const rows = React.useMemo(
    () => series ? series.map((s, i) => ({ ...s, color: s.color ?? seriesColor(i) })) : [{ name: "", values: values ?? [], color: color ?? seriesColor(0), hidden: false }],
    [series, values, color]
  );
  const n = labels.length;
  const filled = (i) => rows.some((r) => r.values[i] != null);
  const last = lastWhere(n, filled);
  const partialI = partial && prevWhere(last, filled) >= 0 ? last : -1;
  const rest = partialI >= 0 ? prevWhere(partialI, filled) : last;
  const [idx, setIdx] = React.useState(rest);
  const idxRef = React.useRef(idx);
  const [themeTick, setThemeTick] = React.useState(0);
  const restRef = React.useRef(rest);
  restRef.current = rest;
  React.useEffect(() => {
    setIdx(rest);
  }, [rest, n]);
  React.useEffect(() => {
    if (typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => {
      resetWarmCache();
      setThemeTick((t) => t + 1);
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => obs.disconnect();
  }, []);
  React.useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const chart = echarts.init(el, void 0, { renderer: "canvas" });
    chartRef.current = chart;
    chart.on("updateAxisPointer", (e) => {
      const info = e.axesInfo?.[0];
      if (info && typeof info.value === "number" && info.value !== idxRef.current) setIdx(info.value);
    });
    chart.getZr().on("globalout", () => setIdx(restRef.current));
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);
  const layout = React.useMemo(() => {
    let k = 0;
    const lines = rows.filter((r) => !r.hidden).map((r) => {
      const main = k++;
      const soFar = partialI >= 0 ? k++ : -1;
      return { r, main, soFar };
    });
    return { lines, compareAt: !multi && compare ? k : -1 };
  }, [rows, partialI, multi, compare]);
  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const font = boxRef.current && getComputedStyle(boxRef.current).fontFamily || "sans-serif";
    const width = multi ? 2 : 2.5;
    const out = [];
    layout.lines.forEach(({ r }, k) => {
      out.push({
        type: "line",
        name: r.name,
        data: partialI >= 0 ? r.values.map((v, i) => i === partialI ? null : v) : r.values,
        connectNulls: true,
        showSymbol: false,
        lineStyle: { width, cap: "round", join: "round" },
        emphasis: { focus: "series", lineStyle: { width: width + 0.5 } },
        blur: { lineStyle: { opacity: 0.12 } },
        z: 3,
        markLine: k === 0 && reference ? {
          symbol: "none",
          silent: true,
          lineStyle: { color: WARM.faint, type: [4, 4], width: 1 },
          // Left end: the right end is where the latest point pulses.
          label: { formatter: reference.label, position: "insideStartTop", color: WARM.sub, fontSize: 11, fontFamily: font, textBorderColor: WARM.card, textBorderWidth: 3 },
          data: [{ yAxis: reference.value }]
        } : void 0
      });
      if (partialI >= 0)
        out.push({
          type: "line",
          name: r.name,
          data: r.values.map((v, i) => i === rest || i === partialI ? v : null),
          showSymbol: false,
          silent: true,
          z: 3,
          lineStyle: { width, type: [5, 5], cap: "round" },
          emphasis: { focus: "series" },
          blur: { lineStyle: { opacity: 0.12 } }
        });
    });
    if (layout.compareAt >= 0)
      out.push({ type: "line", data: compare, connectNulls: true, showSymbol: false, silent: true, z: 2, lineStyle: { width: 1.5, type: [4, 4], color: WARM.faint, opacity: 0.6 } });
    const pulse = !reduced && layout.lines.length <= MAX_PULSES;
    layout.lines.forEach(({ r }) => {
      const at = lastWhere(n, (i) => r.values[i] != null);
      if (at < 0) return;
      const dot = { data: [[at, r.values[at]]], symbolSize: multi ? 7 : 8, itemStyle: { color: r.color }, silent: true, z: 4 };
      out.push(pulse ? { type: "effectScatter", ...dot, rippleEffect: { scale: 3.2, brushType: "fill", period: 2.4 } } : { type: "scatter", ...dot });
    });
    const option = {
      animation: !reduced,
      animationDuration: 500,
      textStyle: { fontFamily: font },
      grid: { left: 4, right: 12, top: 10, bottom: 24 },
      tooltip: { trigger: "axis", showContent: false, axisPointer: { type: "line", lineStyle: { color: WARM.faint, opacity: 0.45 } } },
      xAxis: {
        type: "category",
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: WARM.border } },
        axisTick: { show: false },
        axisLabel: { color: WARM.faint, fontSize: 11, hideOverlap: true, fontFamily: font }
      },
      yAxis: { type: "value", scale: true, splitNumber: 3, axisLabel: { show: false }, splitLine: { lineStyle: { color: WARM.track } } },
      // One fade per line, in its own colour. ECharts 6.1.0 drops open-ended pieces ({lt: x}
      // alone) and then crashes the line's gradient, so every piece is bounded on both sides.
      visualMap: layout.lines.map(({ r, main, soFar }) => ({
        type: "piecewise",
        show: false,
        dimension: 0,
        seriesIndex: soFar >= 0 ? [main, soFar] : main,
        pieces: fadePieces(idxRef.current, n, r.color)
      })),
      series: out
    };
    chart.setOption(option, true);
  }, [labels, layout, compare, reference, partialI, rest, multi, n, reduced, themeTick]);
  React.useEffect(() => {
    idxRef.current = idx;
    const chart = chartRef.current;
    if (!chart) return;
    chart.setOption({ visualMap: layout.lines.map(({ r }) => ({ pieces: fadePieces(idx, n, r.color) })) });
  }, [idx, n, layout, themeTick]);
  const move = (to) => {
    const i = Math.max(0, Math.min(n - 1, to));
    setIdx(i);
    const first = layout.lines[0];
    if (first) chartRef.current?.dispatchAction({ type: "showTip", seriesIndex: i === partialI ? first.soFar : first.main, dataIndex: i });
  };
  const onKey = (e) => {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (step) {
      e.preventDefault();
      move(idx + step);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      move(e.key === "Home" ? 0 : last);
    }
  };
  const focusLine = (name) => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.dispatchAction({ type: "downplay" });
    const line = name == null ? void 0 : layout.lines.find((l) => l.r.name === name);
    if (line) chart.dispatchAction({ type: "highlight", seriesName: line.r.name });
  };
  const onPartial = idx === partialI;
  const period = onPartial ? `${labels[idx]} \xB7 ${partial}` : labels[idx];
  let header;
  if (!multi) {
    const v = rows[0].values;
    const cur = v[idx];
    const prevIdx = compare ? idx : prevWhere(idx, (i) => v[i] != null);
    const prev = compare ? compare[idx] : prevIdx >= 0 ? v[prevIdx] : null;
    const d = cur != null && prev != null && !onPartial ? (delta ?? pctDelta)(cur, prev) : null;
    const toneColor = d ? d.tone === "pos" ? WARM.pos : d.tone === "neg" ? WARM.danger : WARM.sub : WARM.sub;
    header = /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3", style: { minHeight: 48 }, children: [
      /* @__PURE__ */ jsx(RollingNumber, { value: cur != null ? format(cur) : "\u2014", className: "font-bold text-warm-ink", style: { fontSize: "clamp(26px, 3vw, 34px)", letterSpacing: "-0.02em" } }),
      d && /* @__PURE__ */ jsxs("span", { className: "text-[13px] font-semibold tabular-nums", style: { color: toneColor }, children: [
        d.text,
        deltaLabel ? /* @__PURE__ */ jsxs("span", { className: "font-normal text-warm-faint", children: [
          " ",
          deltaLabel
        ] }) : null
      ] }),
      /* @__PURE__ */ jsx("span", { className: "text-[13px] text-warm-faint", children: period })
    ] });
  } else {
    header = /* @__PURE__ */ jsxs("div", { className: "px-3 pb-1", children: [
      /* @__PURE__ */ jsx("div", { className: "text-[13px] text-warm-faint", children: period }),
      /* @__PURE__ */ jsx("div", { className: "mt-0.5 flex flex-wrap gap-x-4 gap-y-1", children: rows.map((r) => {
        const v = r.values[idx];
        const body = /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("span", { "aria-hidden": "true", className: "inline-block h-2.5 w-2.5 flex-shrink-0 self-center rounded-sm", style: { background: r.color } }),
          r.icon ? /* @__PURE__ */ jsx("span", { className: "inline-flex self-center", children: r.icon }) : null,
          /* @__PURE__ */ jsx("span", { className: "text-xs text-warm-sub", children: r.name }),
          /* @__PURE__ */ jsx(RollingNumber, { value: v != null ? format(v) : "\u2014", className: "text-[15px] font-bold text-warm-ink" })
        ] });
        const common = {
          className: "inline-flex items-baseline gap-1.5 transition-opacity",
          style: { opacity: r.hidden ? 0.35 : 1 },
          onMouseEnter: r.hidden ? void 0 : () => focusLine(r.name),
          onMouseLeave: r.hidden ? void 0 : () => focusLine(null)
        };
        return onToggleSeries ? /* @__PURE__ */ jsx("button", { type: "button", "aria-pressed": !r.hidden, onClick: () => onToggleSeries(r.name), ...common, children: body }, r.name) : /* @__PURE__ */ jsx("span", { ...common, children: body }, r.name);
      }) })
    ] });
  }
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", height: "100%", minHeight: 160 }, children: [
    header,
    /* @__PURE__ */ jsx(
      "div",
      {
        ref: boxRef,
        tabIndex: 0,
        role: "group",
        "aria-label": `${ariaLabel}. Use the left and right arrow keys to read each point.`,
        onKeyDown: onKey,
        className: "rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-warm-primary",
        style: { flex: 1, minHeight: 0, cursor: "crosshair", touchAction: "pan-y" }
      }
    )
  ] });
}
function lastWhere(n, has) {
  for (let i = n - 1; i >= 0; i--) if (has(i)) return i;
  return -1;
}
function prevWhere(i, has) {
  for (let j = i - 1; j >= 0; j--) if (has(j)) return j;
  return -1;
}
function pctDelta(current, previous) {
  if (previous === 0) return { text: "\u2014", tone: "flat" };
  const p = (current - previous) / Math.abs(previous) * 100;
  const r = Math.round(p * 10) / 10;
  return { text: `${r > 0 ? "+" : ""}${r}%`, tone: r > 0 ? "pos" : r < 0 ? "neg" : "flat" };
}
function fadePieces(i, n, color) {
  const at = Math.max(0, Math.min(n - 1, i));
  return [
    { gte: 0, lte: at, color },
    { gt: at, lte: Math.max(n, at + 1), color: withAlpha(color, 0.28) }
  ];
}
function withAlpha(color, a) {
  const c = color.trim();
  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((x) => x + x).join("") : hex[1];
    const [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  const rgb = c.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(/[\s,/]+/).filter(Boolean);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return c;
}
export {
  HeadlineChart
};
//# sourceMappingURL=HeadlineChart.js.map