/**
 * Parses a raw `Cookie` request header into a name/value map.
 *
 * Malformed segments (no `=`, empty names, unparseable encoding) are skipped
 * rather than throwing — cookie parsing must never break request handling.
 * Values are URI-decoded when possible.
 */
export const parseCookieHeader = (header?: string): Record<string, string> => {
	const cookies: Record<string, string> = {}
	if (!header) return cookies

	for (const segment of header.split(';')) {
		const separatorIndex = segment.indexOf('=')
		if (separatorIndex <= 0) continue

		const name = segment.slice(0, separatorIndex).trim()
		if (!name) continue

		const rawValue = segment.slice(separatorIndex + 1).trim()
		try {
			cookies[name] = decodeURIComponent(rawValue)
		} catch {
			cookies[name] = rawValue
		}
	}

	return cookies
}
