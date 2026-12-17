/**
 * Deeply merges two objects.
 *
 * - Nested objects are merged recursively.
 * - Primitive values and arrays in source overwrite those in target.
 * - Empty objects in source do not overwrite non-empty target objects.
 * - Undefined values in source are ignored.
 * - Non-object target/source values are converted to empty objects only at the root call.
 *
 * @param target - Base object whose values are preserved unless overwritten.
 * @param source - Object whose values take precedence over `target`.
 * @param isRoot - Internal flag distinguishing the entry call from recursive merges.
 * @returns A new merged object; inputs are not mutated.
 */
export function deepMerge(
	target: Record<string, unknown> = {},
	source: Record<string, unknown> = {},
	isRoot = true
): Record<string, unknown> {
	const isRecord = (value: unknown): value is Record<string, unknown> =>
		typeof value === 'object' && value !== null && !Array.isArray(value)

	// Only at root, convert non-objects to empty objects
	if (isRoot) {
		if (!isRecord(target)) target = {}
		if (!isRecord(source)) source = {}
	}

	const output: Record<string, unknown> = { ...target }

	for (const key of Object.keys(source)) {
		const srcVal = source[key]
		const tgtVal = target[key]

		if (isRecord(srcVal)) {
			// copy empty objects if target does not have the key
			if (Object.keys(srcVal).length === 0) {
				if (tgtVal === undefined) {
					output[key] = structuredClone(srcVal)
				}
				continue
			}

			if (isRecord(tgtVal)) {
				output[key] = deepMerge(tgtVal, srcVal, false)
			} else {
				output[key] = structuredClone(srcVal)
			}
		} else if (srcVal !== undefined) {
			output[key] = srcVal
		}
	}

	return output
}
