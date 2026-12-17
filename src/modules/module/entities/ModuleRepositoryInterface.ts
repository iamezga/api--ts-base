import { RepositoryInterface } from '@/types/repository/RepositoryInterface'
import { Module } from './Module'
import { ModuleFilters } from './ModuleFilters'

export type ModuleRepositoryInterface = RepositoryInterface<
	Module,
	{ key: string; label: string; active?: boolean },
	{ key?: string; label?: string; active?: boolean; deletedAt?: Date | null },
	ModuleFilters
> & {
	findByKey(key: string): Promise<Module | null>
}
