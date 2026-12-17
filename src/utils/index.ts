import { deepMerge } from './deepMerge'
import { getTimeInSeconds } from './getTimeInSeconds'
import {
	buildPaginationMeta,
	normalizePagination,
	PAGINATION_DEFAULTS
} from './pagination'

export const utils = {
	deepMerge,
	getTimeInSeconds,
	pagination: {
		normalize: normalizePagination,
		buildMeta: buildPaginationMeta,
		defaults: PAGINATION_DEFAULTS
	}
}

export type UtilityMap = typeof utils
