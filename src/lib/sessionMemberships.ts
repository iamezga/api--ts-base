import { Membership } from '@/modules/membership/entities/Membership'
import {
	SessionActiveMembership,
	SessionContext
} from '@/modules/session/entities/Session'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { JobInterface } from '@/types/job/JobInterface'

/**
 * Picks the membership that should become the session's active membership:
 * keeps the current one while it is still active, otherwise falls back to
 * the first active membership with owned memberships first (same ordering
 * as login).
 */
function resolveActiveMembership(
	memberships: Membership[],
	currentActiveId: string | undefined
): Membership | null {
	const active = memberships.filter(
		membership => membership.status === 'active'
	)
	if (currentActiveId) {
		const current = active.find(membership => membership.id === currentActiveId)
		if (current) return current
	}
	return (
		[...active].sort((a, b) => Number(b.isOwner) - Number(a.isOwner))[0] ?? null
	)
}

/**
 * @function syncSessionMemberships
 * @description Rebuilds the Redis session snapshot (`memberships` +
 * `activeMembership`) from the database for the session attached to the
 * job. Organization and membership mutations change the user's memberships
 * outside of login, so without this the session would keep serving a stale
 * snapshot until the next login.
 *
 * Best-effort: any failure is logged and swallowed — the underlying data
 * change already succeeded and must not be failed by a cache refresh.
 * No-ops when the job carries no `sessionId` (worker/scheduler contexts).
 */
export async function syncSessionMemberships(
	container: DependencyContainer,
	job: JobInterface
): Promise<void> {
	try {
		const sessionId = job.getMeta().sessionId
		if (!sessionId) return

		const sessionRepository = container.repositoryManager.get('session')
		const membershipRepository = container.repositoryManager.get('membership')

		const [metadata, context] = await Promise.all([
			sessionRepository.getSessionMetadata(sessionId),
			sessionRepository.getSessionContext(sessionId)
		])
		if (!metadata || !context) return

		const memberships = await membershipRepository.findAllByUser(
			job.getUser().id
		)
		const next = resolveActiveMembership(
			memberships,
			context.activeMembership?.id
		)

		let activeMembership: SessionActiveMembership | null = null
		if (next) {
			activeMembership = {
				id: next.id,
				organization: next.organization,
				role: next.role,
				status: next.status,
				permissions: await membershipRepository.getPermissions(next.id),
				selectedAt:
					next.id === context.activeMembership?.id && context.activeMembership
						? context.activeMembership.selectedAt
						: Date.now()
			}
		}

		const updatedContext: SessionContext = {
			...context,
			memberships,
			activeMembership
		}
		const refreshed = await sessionRepository.updateSessionContext(
			sessionId,
			updatedContext,
			metadata.maxSessionTime
		)
		if (!refreshed) {
			container.logger.warn(
				{ sessionId },
				'Could not refresh session context after membership change'
			)
		}
	} catch (error) {
		container.logger.warn(
			{ err: error },
			'Session membership sync failed; continuing without refresh'
		)
	}
}
