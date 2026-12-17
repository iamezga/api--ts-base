/**
 * API versions exposed under `/api/{version}`. Each version has its own
 * router, OpenAPI document (`/api/{version}/openapi.json`) and selectable
 * source in the Scalar docs at `/docs`.
 */
export const API_VERSIONS = ['v1'] as const
export type ApiVersion = (typeof API_VERSIONS)[number]
