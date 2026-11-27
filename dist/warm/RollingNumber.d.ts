import * as React from 'react';

interface RollingNumberProps {
    /** The formatted value to show, e.g. "12.4%" or "$8,210". Digits roll; everything else is static. */
    value: string;
    className?: string;
    style?: React.CSSProperties;
}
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
declare function RollingNumber({ value, className, style }: RollingNumberProps): React.JSX.Element;

export { RollingNumber };
