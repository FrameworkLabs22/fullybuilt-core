import * as React from 'react';

interface HeadlineChartDelta {
    text: string;
    /** pos = good (green), neg = bad (danger), flat = neutral ink. */
    tone: "pos" | "neg" | "flat";
}
/** One line of a multi-line HeadlineChart. */
interface HeadlineChartSeries {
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
interface HeadlineChartProps {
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
    reference?: {
        value: number;
        label: string;
    };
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
declare function HeadlineChart({ labels, values, series, onToggleSeries, format, compare, delta, deltaLabel, reference, color, partial, ariaLabel }: HeadlineChartProps): React.JSX.Element;

export { HeadlineChart, type HeadlineChartDelta, type HeadlineChartProps, type HeadlineChartSeries };
