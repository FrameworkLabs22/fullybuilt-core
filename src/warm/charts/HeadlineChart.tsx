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

/** One line of a multi-line HeadlineChart. */
export interface HeadlineChartSeries {
  name: string;
  /** One value per label. Nulls are gaps; the line bridges them. */
  values: (number | null)[];
  /** Defaults to the chart series colour for its position. Pass it when lines can be filtered, so colour follows the entity. */
  color?: string;
  /** Not drawn; its readout stays, dimmed, so it can be turned back on. */
  hidden?: boolean;
  /** A mark shown before the name in the readout: the client's or carrier's logo. The app supplies it (core knows no brands). */
  icon?: React.ReactNode;
}

export interface HeadlineChartProps {
  /** X-axis labels, one per point (dates, weeks, billing periods). */
  labels: string[];
  /** A single line. Its value at the cursor is the big headline number. Give this or `series`. */
  values?: (number | null)[];
  /**
   * Several lines. The headline becomes a readout row: each line's name and its value at the
   * cursor, which doubles as the legend. `compare` and `delta` apply to a single line only.
   */
  series?: HeadlineChartSeries[];
  /** Click a readout to show or hide that line (multi-line only). Without it the readout is not clickable. */
  onToggleSeries?: (name: string) => void;
  /** Formats every value shown (and the reference label if you build one with it). */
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
  /** Line colour for a single line. Defaults to the first chart series colour. */
  color?: string;
  /**
   * The last point is a period still in progress, named here ("week so far", "month so far").
   * Its segment is dashed, the chart rests on the last complete period, and pointing at it shows
   * the value with this label and no change: a part-period against a full one isn't a fair comparison.
   */
  partial?: string;
  /** Accessible name for the chart. */
  ariaLabel: string;
  /** Ignored: lets ChartCard's ResponsiveContainer pass its size without warnings. The chart fills its parent. */
  width?: number;
  height?: number;
}

/** Above this many visible lines the latest points stop pulsing: a field of ripples is noise. */
const MAX_PULSES = 4;

/**
 * The headline chart (design option "B + 1", 2026-11-27): the numbers above the chart ARE
 * the chart. Hover, drag or use the arrow keys and the values and the label follow the
 * cursor; the digits roll like a counter. The latest point pulses so the chart reads as live,
 * and the line after the cursor fades so the part you are reading stands out. With `partial`,
 * the last point is a period in progress: dashed, and the chart rests on the last complete period.
 * Reduced motion: no pulse, no rolling, no animation.
 *
 * One line (`values`): one big number with its change. Several (`series`): a readout row,
 * one value per line, that is also the legend; hovering a readout brings its line forward.
 *
 * Fills its parent's height (header on top, chart below), so it drops into ChartCard as the child.
 * ECharts (canvas) under the hood, so colours are resolved from the --warm-* tokens on render and
 * re-read when <html>'s class or data-theme changes.
 */
export function HeadlineChart({ labels, values, series, onToggleSeries, format, compare, delta, deltaLabel, reference, color, partial, ariaLabel }: HeadlineChartProps) {
  const reduced = useReducedMotion();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<ReturnType<typeof echarts.init> | null>(null);
  const multi = !!series;
  const rows = React.useMemo(
    () =>
      series
        ? series.map((s, i) => ({ ...s, color: s.color ?? seriesColor(i) }))
        : [{ name: "", values: values ?? [], color: color ?? seriesColor(0), hidden: false }],
    [series, values, color],
  );
  const n = labels.length;
  // Positions are shared by every line, so the cursor rests in the same place whichever are hidden.
  const filled = (i: number) => rows.some((r) => r.values[i] != null);
  const last = lastWhere(n, filled);
  const partialI = partial && prevWhere(last, filled) >= 0 ? last : -1;
  const rest = partialI >= 0 ? prevWhere(partialI, filled) : last;
  const [idx, setIdx] = React.useState(rest);
  const idxRef = React.useRef(idx);
  const [themeTick, setThemeTick] = React.useState(0);
  const restRef = React.useRef(rest);
  restRef.current = rest;

  // Keep the cursor inside the data when the series changes (new range, new filter).
  React.useEffect(() => {
    setIdx(rest);
  }, [rest, n]);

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
    chart.getZr().on("globalout", () => setIdx(restRef.current));
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  // Series layout, shared by the redraw, the fade and the keyboard: for each shown line its
  // main series and (with a period in progress) its dashed so-far series.
  const layout = React.useMemo(() => {
    let k = 0;
    const lines = rows
      .filter((r) => !r.hidden)
      .map((r) => {
        const main = k++;
        const soFar = partialI >= 0 ? k++ : -1;
        return { r, main, soFar };
      });
    return { lines, compareAt: !multi && compare ? k : -1 };
  }, [rows, partialI, multi, compare]);

  // Full redraw when the data or the theme changes.
  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    // Canvas text can't inherit CSS fonts, so pass the page's font stack in explicitly.
    const font = (boxRef.current && getComputedStyle(boxRef.current).fontFamily) || "sans-serif";
    const width = multi ? 2 : 2.5;
    const out: Record<string, unknown>[] = [];
    layout.lines.forEach(({ r }, k) => {
      out.push({
        type: "line",
        name: r.name,
        data: partialI >= 0 ? r.values.map((v, i) => (i === partialI ? null : v)) : r.values,
        connectNulls: true,
        showSymbol: false,
        lineStyle: { width, cap: "round", join: "round" },
        emphasis: { focus: "series", lineStyle: { width: width + 0.5 } },
        blur: { lineStyle: { opacity: 0.12 } },
        z: 3,
        markLine:
          k === 0 && reference
            ? {
                symbol: "none",
                silent: true,
                lineStyle: { color: WARM.faint, type: [4, 4], width: 1 },
                // Left end: the right end is where the latest point pulses.
                label: { formatter: reference.label, position: "insideStartTop", color: WARM.sub, fontSize: 11, fontFamily: font, textBorderColor: WARM.card, textBorderWidth: 3 },
                data: [{ yAxis: reference.value }],
              }
            : undefined,
      });
      // The period in progress: dashed from the last complete point, so a part-period never reads as a drop.
      if (partialI >= 0)
        out.push({
          type: "line",
          name: r.name,
          data: r.values.map((v, i) => (i === rest || i === partialI ? v : null)),
          showSymbol: false,
          silent: true,
          z: 3,
          lineStyle: { width, type: [5, 5], cap: "round" },
          emphasis: { focus: "series" },
          blur: { lineStyle: { opacity: 0.12 } },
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
        axisLabel: { color: WARM.faint, fontSize: 11, hideOverlap: true, fontFamily: font },
      },
      yAxis: { type: "value", scale: true, splitNumber: 3, axisLabel: { show: false }, splitLine: { lineStyle: { color: WARM.track } } },
      // One fade per line, in its own colour. ECharts 6.1.0 drops open-ended pieces ({lt: x}
      // alone) and then crashes the line's gradient, so every piece is bounded on both sides.
      visualMap: layout.lines.map(({ r, main, soFar }) => ({
        type: "piecewise",
        show: false,
        dimension: 0,
        seriesIndex: soFar >= 0 ? [main, soFar] : main,
        pieces: fadePieces(idxRef.current, n, r.color),
      })),
      series: out,
    };
    chart.setOption(option as echarts.EChartsCoreOption, true);
  }, [labels, layout, compare, reference, partialI, rest, multi, n, reduced, themeTick]);

  // Moving the cursor only re-colours the lines; the rest of the chart stays put.
  React.useEffect(() => {
    idxRef.current = idx;
    const chart = chartRef.current;
    if (!chart) return;
    chart.setOption({ visualMap: layout.lines.map(({ r }) => ({ pieces: fadePieces(idx, n, r.color) })) });
  }, [idx, n, layout, themeTick]);

  const move = (to: number) => {
    const i = Math.max(0, Math.min(n - 1, to));
    setIdx(i);
    const first = layout.lines[0];
    // The in-progress point lives on the so-far series (it is a gap in the main line).
    if (first) chartRef.current?.dispatchAction({ type: "showTip", seriesIndex: i === partialI ? first.soFar : first.main, dataIndex: i });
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
  // Hovering a readout brings its line forward and dims the rest.
  const focusLine = (name: string | null) => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.dispatchAction({ type: "downplay" });
    const line = name == null ? undefined : layout.lines.find((l) => l.r.name === name);
    if (line) chart.dispatchAction({ type: "highlight", seriesName: line.r.name });
  };

  const onPartial = idx === partialI;
  const period = onPartial ? `${labels[idx]} · ${partial}` : labels[idx];

  let header: React.ReactNode;
  if (!multi) {
    const v = rows[0].values;
    const cur = v[idx];
    const prevIdx = compare ? idx : prevWhere(idx, (i) => v[i] != null);
    const prev = compare ? compare[idx] : prevIdx >= 0 ? v[prevIdx] : null;
    const d = cur != null && prev != null && !onPartial ? (delta ?? pctDelta)(cur, prev) : null;
    const toneColor = d ? (d.tone === "pos" ? WARM.pos : d.tone === "neg" ? WARM.danger : WARM.sub) : WARM.sub;
    header = (
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3" style={{ minHeight: 48 }}>
        <RollingNumber value={cur != null ? format(cur) : "—"} className="font-bold text-warm-ink" style={{ fontSize: "clamp(26px, 3vw, 34px)", letterSpacing: "-0.02em" }} />
        {d && (
          <span className="text-[13px] font-semibold tabular-nums" style={{ color: toneColor }}>
            {d.text}
            {deltaLabel ? <span className="font-normal text-warm-faint"> {deltaLabel}</span> : null}
          </span>
        )}
        <span className="text-[13px] text-warm-faint">{period}</span>
      </div>
    );
  } else {
    header = (
      <div className="px-3 pb-1">
        <div className="text-[13px] text-warm-faint">{period}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1">
          {rows.map((r) => {
            const v = r.values[idx];
            const body = (
              <>
                <span aria-hidden="true" className="inline-block h-2.5 w-2.5 flex-shrink-0 self-center rounded-sm" style={{ background: r.color }} />
                {r.icon ? <span className="inline-flex self-center">{r.icon}</span> : null}
                <span className="text-xs text-warm-sub">{r.name}</span>
                <RollingNumber value={v != null ? format(v) : "—"} className="text-[15px] font-bold text-warm-ink" />
              </>
            );
            const common = {
              className: "inline-flex items-baseline gap-1.5 transition-opacity",
              style: { opacity: r.hidden ? 0.35 : 1 },
              onMouseEnter: r.hidden ? undefined : () => focusLine(r.name),
              onMouseLeave: r.hidden ? undefined : () => focusLine(null),
            };
            return onToggleSeries ? (
              <button key={r.name} type="button" aria-pressed={!r.hidden} onClick={() => onToggleSeries(r.name)} {...common}>
                {body}
              </button>
            ) : (
              <span key={r.name} {...common}>
                {body}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 160 }}>
      {header}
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

/** Last position < n where `has` holds, or -1. */
function lastWhere(n: number, has: (i: number) => boolean): number {
  for (let i = n - 1; i >= 0; i--) if (has(i)) return i;
  return -1;
}

/** Nearest position before i where `has` holds, or -1. */
function prevWhere(i: number, has: (i: number) => boolean): number {
  for (let j = i - 1; j >= 0; j--) if (has(j)) return j;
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
