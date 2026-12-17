import { JobScriptInterface } from '@/types/jobScript/JobScriptInterface'
import { CleanUpOldSessionsJob } from './CleanUpOldSessionsJob'
import { SagaReconcileJob } from './SagaReconcileJob'

export const jobScripts = {
	CleanUpOldSessionsJob,
	SagaReconcileJob
} as const

export type JobScriptKeys = keyof typeof jobScripts

export type JobScriptsMap = {
	[K in JobScriptKeys]: new () => JobScriptInterface
}
