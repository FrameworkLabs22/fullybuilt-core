import { jsx, jsxs } from "react/jsx-runtime";
import * as React from "react";
import { useReducedMotion } from "framer-motion";
import * as echarts from "echarts/core";
import { LineChart, EffectScatterChart, ScatterChart } from "echarts/charts";
import { GridComponent, TooltipComponent, VisualMapPiecewiseComponent, MarkLineComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { WARM, resetWarmCache, seriesColor } from "../theme";
import { RollingNumber } from "../RollingNumber";
echarts.use([LineChart, EffectScatterChart, ScatterChart, GridComponent, TooltipComponent, VisualMapPiecewiseComponent, MarkLineComponent, CanvasRenderer]);
function HeadlineChart({ labels, values, format, compare, delta, deltaLabel, reference, color, ariaLabel }) {
  const reduced = useReducedMotion();
  const boxRef = React.useRef(null);
  const chartRef = React.useRef(null);
  const last = lastIndex(values);
  const [idx, setIdx] = React.useState(last);
  const idxRef = React.useRef(idx);
  const [themeTick, setThemeTick] = React.useState(0);
  const valuesRef = React.useRef(values);
  valuesRef.current = values;
  React.useEffect(() => {
    setIdx(last);
  }, [last, values.length]);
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
    chart.getZr().on("globalout", () => setIdx(lastIndex(valuesRef.current)));
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);
  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const c = color ?? seriesColor(0);
    const n = values.length;
    const lastI = lastIndex(values);
    const font = boxRef.current && getComputedStyle(boxRef.current).fontFamily || "sans-serif";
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
      // ECharts 6.1.0 drops open-ended pieces ({lt: x} alone) and then crashes the line's
      // gradient, so every piece is bounded on both sides.
      visualMap: { type: "piecewise", show: false, dimension: 0, seriesIndex: 0, pieces: fadePieces(idxRef.current, n, c) },
      series: [
        {
          type: "line",
          data: values,
          connectNulls: true,
          showSymbol: false,
          lineStyle: { width: 2.5, cap: "round", join: "round" },
          z: 3,
          markLine: reference ? {
            symbol: "none",
            silent: true,
            lineStyle: { color: WARM.faint, type: [4, 4], width: 1 },
            // Left end: the right end is where the latest point pulses.
            label: { formatter: reference.label, position: "insideStartTop", color: WARM.sub, fontSize: 11, fontFamily: font, textBorderColor: WARM.card, textBorderWidth: 3 },
            data: [{ yAxis: reference.value }]
          } : void 0
        },
        ...compare ? [{ type: "line", data: compare, connectNulls: true, showSymbol: false, silent: true, z: 2, lineStyle: { width: 1.5, type: [4, 4], color: WARM.faint, opacity: 0.6 } }] : [],
        ...lastI >= 0 ? [
          reduced ? { type: "scatter", data: [[lastI, values[lastI]]], symbolSize: 8, itemStyle: { color: c }, silent: true, z: 4 } : { type: "effectScatter", data: [[lastI, values[lastI]]], symbolSize: 8, itemStyle: { color: c }, rippleEffect: { scale: 3.2, brushType: "fill", period: 2.4 }, silent: true, z: 4 }
        ] : []
      ]
    };
    chart.setOption(option, true);
  }, [labels, values, compare, reference, color, reduced, themeTick]);
  React.useEffect(() => {
    idxRef.current = idx;
    const chart = chartRef.current;
    if (!chart) return;
    chart.setOption({ visualMap: { pieces: fadePieces(idx, values.length, color ?? seriesColor(0)) } });
  }, [idx, values.length, color, themeTick]);
  const move = (to) => {
    const i = Math.max(0, Math.min(values.length - 1, to));
    setIdx(i);
    chartRef.current?.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: i });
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
  const cur = values[idx];
  const prevIdx = compare ? idx : previousIndex(values, idx);
  const prev = compare ? compare[idx] : prevIdx >= 0 ? values[prevIdx] : null;
  const d = cur != null && prev != null ? (delta ?? pctDelta)(cur, prev) : null;
  const toneColor = d ? d.tone === "pos" ? WARM.pos : d.tone === "neg" ? WARM.danger : WARM.sub : WARM.sub;
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", height: "100%", minHeight: 160 }, children: [
    /* @__PURE__ */ jsxs("div", { className: "flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3", style: { minHeight: 48 }, children: [
      /* @__PURE__ */ jsx(RollingNumber, { value: cur != null ? format(cur) : "\u2014", className: "font-bold text-warm-ink", style: { fontSize: "clamp(26px, 3vw, 34px)", letterSpacing: "-0.02em" } }),
      d && /* @__PURE__ */ jsxs("span", { className: "text-[13px] font-semibold tabular-nums", style: { color: toneColor }, children: [
        d.text,
        deltaLabel ? /* @__PURE__ */ jsxs("span", { className: "font-normal text-warm-faint", children: [
          " ",
          deltaLabel
        ] }) : null
      ] }),
      /* @__PURE__ */ jsx("span", { className: "text-[13px] text-warm-faint", children: labels[idx] })
    ] }),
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
function lastIndex(values) {
  for (let i = values.length - 1; i >= 0; i--) if (values[i] != null) return i;
  return -1;
}
function previousIndex(values, i) {
  for (let j = i - 1; j >= 0; j--) if (values[j] != null) return j;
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