import { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { healthHandler } from './health'

const makeRes = () => {
	const res = {
		status: vi.fn().mockReturnThis(),
		json: vi.fn().mockReturnThis()
	}
	return res as unknown as Response & {
		status: ReturnType<typeof vi.fn>
		json: ReturnType<typeof vi.fn>
	}
}

describe('healthHandler', () => {
	it('should respond 200 with status ok, uptime and timestamp', () => {
		const res = makeRes()

		healthHandler({} as Request, res)

		expect(res.status).toHaveBeenCalledWith(200)
		expect(res.json).toHaveBeenCalledWith(
			expect.objectContaining({
				status: 'ok',
				uptime: expect.any(Number),
				timestamp: expect.any(String)
			})
		)
	})
})
