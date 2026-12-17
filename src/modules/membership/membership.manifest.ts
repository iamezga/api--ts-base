import {
	defineModule,
	defineRepositoryBinding,
	defineUseCaseDescriptor,
	STABLE_REPOSITORY_IDS
} from '@/core/registry'
import { STABLE_USE_CASE_IDS } from '@/core/registry/stableIds'
import { MembershipCreateUseCase } from './useCases/create/MembershipCreateUseCase'
import { membershipCreateUseCaseRules } from './useCases/create/membershipCreateUseCaseRules'
import { MembershipGetUseCase } from './useCases/get/MembershipGetUseCase'
import { membershipGetUseCaseRules } from './useCases/get/membershipGetUseCaseRules'
import { MembershipListUseCase } from './useCases/list/MembershipListUseCase'
import { membershipListUseCaseRules } from './useCases/list/membershipListUseCaseRules'
import { MembershipSelectUseCase } from './useCases/select/MembershipSelectUseCase'
import { membershipSelectUseCaseRules } from './useCases/select/membershipSelectUseCaseRules'
import { MembershipRepository } from './repository/MembershipRepository'
import { MembershipUpdateUseCase } from './useCases/update/MembershipUpdateUseCase'
import { membershipUpdateUseCaseRules } from './useCases/update/membershipUpdateUseCaseRules'

export const membershipManifest = defineModule({
	key: 'membership',
	kind: 'domain',
	audience: 'tenant',
	consumes: [
		STABLE_REPOSITORY_IDS.organization,
		STABLE_REPOSITORY_IDS.permission,
		STABLE_REPOSITORY_IDS.role,
		STABLE_REPOSITORY_IDS.session,
		STABLE_REPOSITORY_IDS.user
	],
	useCases: [
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.membership.update,
			handler: MembershipUpdateUseCase,
			rules: membershipUpdateUseCaseRules,
			permission: 'membership.update'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.membership.create,
			handler: MembershipCreateUseCase,
			rules: membershipCreateUseCaseRules,
			permission: 'membership.create'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.membership.get,
			handler: MembershipGetUseCase,
			rules: membershipGetUseCaseRules,
			permission: 'membership.get'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.membership.list,
			handler: MembershipListUseCase,
			rules: membershipListUseCaseRules,
			permission: 'membership.list'
		}),
		defineUseCaseDescriptor({
			id: STABLE_USE_CASE_IDS.membership.select,
			handler: MembershipSelectUseCase,
			rules: membershipSelectUseCaseRules,
			permission: 'membership.select'
		})
	],
	repositories: [
		defineRepositoryBinding({
			key: STABLE_REPOSITORY_IDS.membership,
			provider: 'postgres',
			create: (client, container) => new MembershipRepository(client, container)
		})
	]
})
