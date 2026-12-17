import { randomBytes } from 'crypto'
import { BadRequestError } from '@/errors'
import { generateSlug, isValidSlug } from '@/utils/slugHelper'
import { OrganizationRepositoryInterface } from './entities/OrganizationRepositoryInterface'

const MAX_SLUG_ATTEMPTS = 5
const SLUG_SUFFIX_LENGTH = 8
const MAX_SLUG_LENGTH = 63

/**
 * Generates a unique, system-owned slug for a new organization.
 *
 * The slug is always derived from the organization name plus a random
 * suffix — it is never user-facing input. Uniqueness is enforced by
 * retrying against the repository on collision.
 *
 * @param name - The organization name used as slug base.
 * @param organizationRepository - Repository used for uniqueness checks.
 * @returns A unique valid slug.
 * @throws {BadRequestError} When no unique slug can be generated.
 */
export async function generateUniqueOrganizationSlug(
	name: string,
	organizationRepository: OrganizationRepositoryInterface
): Promise<string> {
	const baseSlug = generateSlug(name) || 'workspace'
	const maxBaseLength = MAX_SLUG_LENGTH - SLUG_SUFFIX_LENGTH - 1
	const base = baseSlug.slice(0, maxBaseLength).replace(/-+$/g, '') || 'org'

	for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
		const suffix = randomBytes(4).toString('hex')
		const candidate = `${base}-${suffix}`
		if (!isValidSlug(candidate)) continue

		const existing = await organizationRepository.findBySlug(candidate)
		if (!existing) return candidate
	}

	throw new BadRequestError('Could not generate a unique organization slug')
}
