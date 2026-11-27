import * as React from 'react';

interface HeadlineChartDelta {
    text: string;
    /** pos = good (green), neg = bad (danger), flat = neutral ink. */
    tone: "pos" | "neg" | "flat";
}
interface HeadlineChartProps {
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
    reference?: {
        value: number;
        label: string;
    };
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
declare function HeadlineChart({ labels, values, format, compare, delta, deltaLabel, reference, color, ariaLabel }: HeadlineChartProps): React.JSX.Element;

export { HeadlineChart, type HeadlineChartDelta, type HeadlineChartProps };
