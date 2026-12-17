import { Permission } from '@/modules/permission/entities/Permission'
import { RepositoryInterface } from '@/types/repository/RepositoryInterface'
import {
	Membership,
	MembershipCreateInput,
	MembershipUpdateInput
} from './Membership'
import { MembershipFilters } from './MembershipFilters'
import { TransactionContext } from '@/types/services/TransactionRunner'

export interface MembershipRepositoryInterface extends RepositoryInterface<
	Membership,
	MembershipCreateInput,
	MembershipUpdateInput,
	MembershipFilters
> {
	findById(id: string): Promise<Membership | null>
	findByIdAnyStatus(id: string): Promise<Membership | null>
	isActiveById(id: string): Promise<boolean>
	findAllByUser(userId: string): Promise<Membership[]>
	getPermissions(id: string): Promise<Record<string, Permission>>
	findByUserAndOrganization(
		userId: string,
		organizationId: string
	): Promise<Membership | null>
	countOwnersByOrganization(organizationId: string): Promise<number>
	countActiveMembersByOrganization(organizationId: string): Promise<number>
	create(
		data: MembershipCreateInput,
		transaction?: TransactionContext
	): Promise<Membership>
	update(
		id: string,
		data: MembershipUpdateInput,
		transaction?: TransactionContext | string
	): Promise<Membership>
}
