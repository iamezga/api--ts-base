import { vi } from 'vitest'

import { generateSlug, isValidSlug } from '@/utils/slugHelper'
import { OrganizationRepositoryInterface } from './entities/OrganizationRepositoryInterface'
import { generateUniqueOrganizationSlug } from './slug'

vi.mock('@/utils/slugHelper', () => ({
	generateSlug: vi.fn(),
	isValidSlug: vi.fn()
}))

const generateSlugMock = vi.mocked(generateSlug)
const isValidSlugMock = vi.mocked(isValidSlug)

const makeRepository = (
	findBySlug: ReturnType<typeof vi.fn>
): OrganizationRepositoryInterface =>
	({ findBySlug }) as unknown as OrganizationRepositoryInterface

describe('generateUniqueOrganizationSlug', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		isValidSlugMock.mockReturnValue(true)
	})

	it('should generate a slug from the name with a random suffix', async () => {
		generateSlugMock.mockReturnValue('my-shop')
		const findBySlug = vi.fn().mockResolvedValue(null)

		const slug = await generateUniqueOrganizationSlug(
			'My Shop',
			makeRepository(findBySlug)
		)

		expect(generateSlugMock).toHaveBeenCalledWith('My Shop')
		expect(slug).toMatch(/^my-shop-[0-9a-f]{8}$/)
		expect(findBySlug).toHaveBeenCalledWith(slug)
	})

	it('should fall back to "workspace" when the name produces no slug', async () => {
		generateSlugMock.mockReturnValue('')
		const findBySlug = vi.fn().mockResolvedValue(null)

		const slug = await generateUniqueOrganizationSlug(
			'!!!',
			makeRepository(findBySlug)
		)

		expect(slug).toMatch(/^workspace-[0-9a-f]{8}$/)
	})

	it('should truncate the base to fit the 63-char slug limit', async () => {
		generateSlugMock.mockReturnValue('a'.repeat(80))
		const findBySlug = vi.fn().mockResolvedValue(null)

		const slug = await generateUniqueOrganizationSlug(
			'Long name',
			makeRepository(findBySlug)
		)

		// base = 63 - 8 (suffix) - 1 (dash) = 54 chars
		expect(slug).toMatch(/^a{54}-[0-9a-f]{8}$/)
		expect(slug).toHaveLength(63)
	})

	it('should strip trailing hyphens from the truncated base', async () => {
		generateSlugMock.mockReturnValue(`${'a'.repeat(53)}---tail`)
		const findBySlug = vi.fn().mockResolvedValue(null)

		const slug = await generateUniqueOrganizationSlug(
			'Trailing',
			makeRepository(findBySlug)
		)

		expect(slug).toMatch(/^a{53}-[0-9a-f]{8}$/)
	})

	it('should fall back to "org" when the base becomes empty', async () => {
		generateSlugMock.mockReturnValue('-'.repeat(60))
		const findBySlug = vi.fn().mockResolvedValue(null)

		const slug = await generateUniqueOrganizationSlug(
			'Hyphens',
			makeRepository(findBySlug)
		)

		expect(slug).toMatch(/^org-[0-9a-f]{8}$/)
	})

	it('should skip candidates that fail slug validation', async () => {
		generateSlugMock.mockReturnValue('valid-base')
		isValidSlugMock.mockReturnValueOnce(false).mockReturnValueOnce(true)
		const findBySlug = vi.fn().mockResolvedValue(null)

		const slug = await generateUniqueOrganizationSlug(
			'Valid',
			makeRepository(findBySlug)
		)

		expect(isValidSlugMock).toHaveBeenCalledTimes(2)
		expect(findBySlug).toHaveBeenCalledTimes(1)
		expect(slug).toMatch(/^valid-base-[0-9a-f]{8}$/)
	})

	it('should retry with a new suffix on slug collision', async () => {
		generateSlugMock.mockReturnValue('taken')
		const findBySlug = vi
			.fn()
			.mockResolvedValueOnce({ id: 'existing' })
			.mockResolvedValueOnce(null)

		const slug = await generateUniqueOrganizationSlug(
			'Taken',
			makeRepository(findBySlug)
		)

		expect(findBySlug).toHaveBeenCalledTimes(2)
		expect(slug).toMatch(/^taken-[0-9a-f]{8}$/)
	})

	it('should throw BadRequestError when no unique slug can be generated', async () => {
		generateSlugMock.mockReturnValue('always-taken')
		const findBySlug = vi.fn().mockResolvedValue({ id: 'existing' })

		await expect(
			generateUniqueOrganizationSlug('Stuck', makeRepository(findBySlug))
		).rejects.toMatchObject({ statusCode: 400 })
		expect(findBySlug).toHaveBeenCalledTimes(5)
	})
})
