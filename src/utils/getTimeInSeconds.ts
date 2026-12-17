import ms, { StringValue } from 'ms'

/**
 * Converts a duration to seconds.
 *
 * - Strings are parsed with `ms` (e.g. `'2 days'`, `'1h'`) and converted to seconds.
 * - Numbers are assumed to already be in seconds.
 * - `0`, `NaN` and unparseable values fall back to `defaultValue`.
 *
 * @param value - Duration as a `ms`-compatible string or a number of seconds.
 * @param defaultValue - Fallback in seconds when `value` cannot be resolved.
 * @returns The duration in seconds.
 */
export const getTimeInSeconds = (
	value: number | string,
	defaultValue: number = 0
): number => {
	if (typeof value === 'string') {
		const msValue = ms(value as StringValue)
		return !isNaN(msValue) && msValue !== 0 ? msValue / 1000 : defaultValue
	}
	return !isNaN(value) && value !== 0 ? value : defaultValue
}
