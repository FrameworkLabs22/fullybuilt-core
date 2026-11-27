import * as React from "react";
import { useReducedMotion } from "framer-motion";
import * as echarts from "echarts/core";
import { LineChart, EffectScatterChart, ScatterChart } from "echarts/charts";
import { GridComponent, TooltipComponent, VisualMapPiecewiseComponent, MarkLineComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { WARM, resetWarmCache, seriesColor } from "../theme";
import { RollingNumber } from "../RollingNumber";

// Only the pieces this chart draws. Importing from echarts/core keeps the rest of the
// library (maps, 3D, every other chart type) out of the consumer's bundle.
echarts.use([LineChart, EffectScatterChart, ScatterChart, GridComponent, TooltipComponent, VisualMapPiecewiseComponent, MarkLineComponent, CanvasRenderer]);

export interface HeadlineChartDelta {
  text: string;
  /** pos = good (green), neg = bad (danger), flat = neutral ink. */
  tone: "pos" | "neg" | "flat";
}

export interface HeadlineChartProps {
  /** X-axis labels, one per point (dates, weeks, billing periods). */
  labels: string[];
  /** The series. Nulls are gaps; the line bridges them. */
  values: (number | null)[];
  /** Formats the headline number (and the reference label if you build one with it). */
  format: (v: number) => string;
  /** Optional earlier period, drawn as a faint dashed line under the series. Same length as values. */
  compare?: (number | null)[];
  /**
   * The change shown beside the number. Default: % change against `compare[i]` when given,
   * otherwise against the previous point. Pass your own for points ("+1.2 pts") or inverted metrics.
   */
  delta?: (current: number, previous: number) => HeadlineChartDelta;
  /** Words after the change, e.g. "vs previous period". */
  deltaLabel?: string;
  /** A labelled horizontal line: an average, plan or goal. */
  reference?: { value: number; label: string };
  /** Series colour. Defaults to the first chart series colour. */
  color?: string;
  /** Accessible name for the chart. */
  ariaLabel: string;
  /** Ignored: lets ChartCard's ResponsiveContainer pass its size without warnings. The chart fills its parent. */
  width?: number;
  height?: number;
}

/**
 * The headline chart (design option "B + 1", 2026-11-27): the big number above the chart IS
 * the chart. Hover, drag or use the arrow keys and the number, the change and the label follow
 * the cursor; its digits roll like a counter. The latest point pulses so the chart reads as
 * live, and the line after the cursor fades so the part you are reading stands out.
 * Reduced motion: no pulse, no rolling, no animation.
 *
 * Fills its parent's height (header on top, chart below), so it drops into ChartCard as the child.
 * ECharts (canvas) under the hood, so colours are resolved from the --warm-* tokens on render and
 * re-read when <html>'s class or data-theme changes.
 */
export function HeadlineChart({ labels, values, format, compare, delta, deltaLabel, reference, color, ariaLabel }: HeadlineChartProps) {
  const reduced = useReducedMotion();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<ReturnType<typeof echarts.init> | null>(null);
  const last = lastIndex(values);
  const [idx, setIdx] = React.useState(last);
  const idxRef = React.useRef(idx);
  const [themeTick, setThemeTick] = React.useState(0);
  const valuesRef = React.useRef(values);
  valuesRef.current = values;

  // Keep the cursor inside the data when the series changes (new range, new filter).
  React.useEffect(() => {
    setIdx(last);
  }, [last, values.length]);

  // Re-read token colours when the app flips light/dark.
  React.useEffect(() => {
    if (typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => {
      resetWarmCache();
      setThemeTick((t) => t + 1);
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => obs.disconnect();
  }, []);

  // Create once, dispose on unmount, follow the box's size.
  React.useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    chart.on("updateAxisPointer", (e: unknown) => {
      const info = (e as { axesInfo?: { value?: unknown }[] }).axesInfo?.[0];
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

  // Full redraw when the data or the theme changes.
  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const c = color ?? seriesColor(0);
    const n = values.length;
    const lastI = lastIndex(values);
    // Canvas text can't inherit CSS fonts, so pass the page's font stack in explicitly.
    const font = (boxRef.current && getComputedStyle(boxRef.current).fontFamily) || "sans-serif";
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
          axisLabel: { color: WARM.faint, fontSize: 11, hideOverlap: true, fontFamily: font },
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
            markLine: reference
              ? {
                  symbol: "none",
                  silent: true,
                  lineStyle: { color: WARM.faint, type: [4, 4], width: 1 },
                  // Left end: the right end is where the latest point pulses.
                  label: { formatter: reference.label, position: "insideStartTop", color: WARM.sub, fontSize: 11, fontFamily: font, textBorderColor: WARM.card, textBorderWidth: 3 },
                  data: [{ yAxis: reference.value }],
                }
              : undefined,
          },
          ...(compare
            ? [{ type: "line" as const, data: compare, connectNulls: true, showSymbol: false, silent: true, z: 2, lineStyle: { width: 1.5, type: [4, 4] as number[], color: WARM.faint, opacity: 0.6 } }]
            : []),
          ...(lastI >= 0
            ? [
                reduced
                  ? { type: "scatter" as const, data: [[lastI, values[lastI]]], symbolSize: 8, itemStyle: { color: c }, silent: true, z: 4 }
                  : { type: "effectScatter" as const, data: [[lastI, values[lastI]]], symbolSize: 8, itemStyle: { color: c }, rippleEffect: { scale: 3.2, brushType: "fill" as const, period: 2.4 }, silent: true, z: 4 },
              ]
            : []),
        ],
      };
    chart.setOption(option as echarts.EChartsCoreOption, true);
  }, [labels, values, compare, reference, color, reduced, themeTick]);

  // Moving the cursor only re-colours the line; the rest of the chart stays put.
  React.useEffect(() => {
    idxRef.current = idx;
    const chart = chartRef.current;
    if (!chart) return;
    chart.setOption({ visualMap: { pieces: fadePieces(idx, values.length, color ?? seriesColor(0)) } });
  }, [idx, values.length, color, themeTick]);

  const move = (to: number) => {
    const i = Math.max(0, Math.min(values.length - 1, to));
    setIdx(i);
    chartRef.current?.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: i });
  };
  const onKey = (e: React.KeyboardEvent) => {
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
  const toneColor = d ? (d.tone === "pos" ? WARM.pos : d.tone === "neg" ? WARM.danger : WARM.sub) : WARM.sub;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 160 }}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3" style={{ minHeight: 48 }}>
        <RollingNumber value={cur != null ? format(cur) : "—"} className="font-bold text-warm-ink" style={{ fontSize: "clamp(26px, 3vw, 34px)", letterSpacing: "-0.02em" }} />
        {d && (
          <span className="text-[13px] font-semibold tabular-nums" style={{ color: toneColor }}>
            {d.text}
            {deltaLabel ? <span className="font-normal text-warm-faint"> {deltaLabel}</span> : null}
          </span>
        )}
        <span className="text-[13px] text-warm-faint">{labels[idx]}</span>
      </div>
      <div
        ref={boxRef}
        tabIndex={0}
        role="group"
        aria-label={`${ariaLabel}. Use the left and right arrow keys to read each point.`}
        onKeyDown={onKey}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-warm-primary"
        style={{ flex: 1, minHeight: 0, cursor: "crosshair", touchAction: "pan-y" }}
      />
    </div>
  );
}

function lastIndex(values: (number | null)[]): number {
  for (let i = values.length - 1; i >= 0; i--) if (values[i] != null) return i;
  return -1;
}

function previousIndex(values: (number | null)[], i: number): number {
  for (let j = i - 1; j >= 0; j--) if (values[j] != null) return j;
  return -1;
}

function pctDelta(current: number, previous: number): HeadlineChartDelta {
  if (previous === 0) return { text: "—", tone: "flat" };
  const p = ((current - previous) / Math.abs(previous)) * 100;
  const r = Math.round(p * 10) / 10;
  return { text: `${r > 0 ? "+" : ""}${r}%`, tone: r > 0 ? "pos" : r < 0 ? "neg" : "flat" };
}

function fadePieces(i: number, n: number, color: string) {
  const at = Math.max(0, Math.min(n - 1, i));
  return [
    { gte: 0, lte: at, color },
    { gt: at, lte: Math.max(n, at + 1), color: withAlpha(color, 0.28) },
  ];
}

/** #rgb / #rrggbb / rgb() → rgba() with the given alpha; anything else is returned unchanged. */
function withAlpha(color: string, a: number): string {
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
