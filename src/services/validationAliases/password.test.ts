import { validator } from '../validationService'

describe('password alias', () => {
	it('should pass with a valid password', async () => {
		const schema = { password: { type: 'password' } }
		const result = await validator.validate(
			{ password: 'MySecureP@ssw0rd' },
			schema
		)
		expect(result).toEqual([])
	})

	it('should fail with an invalid password', async () => {
		const schema = { password: { type: 'password' } }
		const result = await validator.validate({ password: 'short' }, schema)
		expect(result).not.toEqual([])
	})
})
