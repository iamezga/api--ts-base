export interface Module {
	id: string
	key: string
	label: string
	active: boolean
	createdAt: Date
	updatedAt: Date
	deletedAt: Date | null
}
