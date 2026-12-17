import {
	defineModule,
	defineRepositoryBinding,
	STABLE_REPOSITORY_IDS
} from '@/core/registry'
import { PostgresSagaRepository } from './repository/PostgresSagaRepository'

export const sagaManifest = defineModule({
	key: 'saga',
	kind: 'infrastructure',
	audience: 'internal',
	consumes: [],
	useCases: [],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.saga,
			provider: 'postgres',
			create: (client, container) =>
				new PostgresSagaRepository(client, container)
		})
	]
})
