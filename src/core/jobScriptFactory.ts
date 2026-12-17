import { AppError, HttpStatusCode } from '@/errors'
import { JobScriptKeys, jobScripts } from '@/jobScripts'
import { JobScriptInterface } from '@/types/jobScript/JobScriptInterface'
import { getContainer } from '@/core/dependencyContainer'
import { DependencyContainer } from '@/types/core/dependencyContainer'
import { createScopedRepositoryManager } from '@/core/scopedRepositoryManager'
import { applicationManifest } from '@/modules/applicationManifest'
import type { RepositoryMap } from '@/core/repositoryManager'
import {
	JobScriptContext,
	JobScriptPayload
} from '@/types/jobScript/JobScriptInterface'

interface JobScriptFactoryOptions {
	container?: DependencyContainer
}

/**
 * Instantiates and returns a job script based on its key.
 * @param {JobScriptKeys} key The key of the job script to instantiate.
 * @returns {JobScriptInterface} An instance of the requested job script.
 * @throws {AppError} If the job script key is not found in the registry.
 */
export function jobScriptFactory(
	key: JobScriptKeys,
	{ container = getContainer() }: JobScriptFactoryOptions = {}
): JobScriptInterface {
	const JobScript = jobScripts[key]
	if (!JobScript)
		throw new AppError(
			`Job Script with key "${key}" not found.`,
			HttpStatusCode.INTERNAL_SERVER_ERROR
		)
	const script = new JobScript()
	const allowedKeys = applicationManifest.platform
		.repositoryAccess as (keyof RepositoryMap)[]
	const scopedContainer: DependencyContainer = {
		...container,
		repositoryManager: createScopedRepositoryManager(
			container.repositoryManager,
			allowedKeys,
			'Platform job'
		)
	}

	return {
		async run(
			payload: JobScriptPayload,
			context: JobScriptContext
		): Promise<unknown> {
			return script.run(payload, {
				...context,
				container: scopedContainer
			})
		}
	}
}
