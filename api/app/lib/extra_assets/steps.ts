import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import ArtGenerationStep from '#models/art_generation_step'
import type { GenerationStepKey, GenerationStepStatus } from '#lib/extra_assets/types'

export async function upsertGenerationStep(input: {
  generationId: number
  stepKey: GenerationStepKey
  status: GenerationStepStatus
  inputHash?: string | null
  outputPath?: string | null
  provider?: string | null
  model?: string | null
  durationMs?: number | null
  errorCode?: string | null
  metadata?: Record<string, unknown> | null
}): Promise<ArtGenerationStep> {
  const existing = await ArtGenerationStep.query()
    .where('generation_id', input.generationId)
    .where('step_key', input.stepKey)
    .first()

  if (existing) {
    existing.status = input.status
    if (input.inputHash !== undefined) existing.inputHash = input.inputHash
    if (input.outputPath !== undefined) existing.outputPath = input.outputPath
    if (input.provider !== undefined) existing.provider = input.provider
    if (input.model !== undefined) existing.model = input.model
    if (input.durationMs !== undefined) existing.durationMs = input.durationMs
    if (input.errorCode !== undefined) existing.errorCode = input.errorCode
    if (input.metadata !== undefined) existing.metadata = input.metadata
    existing.attempts = (existing.attempts ?? 0) + (input.status === 'processing' ? 1 : 0)
    await existing.save()
    return existing
  }

  return ArtGenerationStep.create({
    generationId: input.generationId,
    stepKey: input.stepKey,
    status: input.status,
    inputHash: input.inputHash ?? null,
    outputPath: input.outputPath ?? null,
    provider: input.provider ?? null,
    model: input.model ?? null,
    attempts: input.status === 'processing' ? 1 : 0,
    durationMs: input.durationMs ?? null,
    errorCode: input.errorCode ?? null,
    metadata: input.metadata ?? null,
  })
}

export async function findGenerationStep(
  generationId: number,
  stepKey: GenerationStepKey
): Promise<ArtGenerationStep | null> {
  return ArtGenerationStep.query()
    .where('generation_id', generationId)
    .where('step_key', stepKey)
    .first()
}

export async function isStepCompleted(
  generationId: number,
  stepKey: GenerationStepKey
): Promise<boolean> {
  const row = await findGenerationStep(generationId, stepKey)
  return row?.status === 'completed'
}

export function hashBuffers(buffers: Buffer[]): string {
  const h = createHash('sha256')
  for (const buf of buffers) h.update(buf)
  return h.digest('hex')
}

export async function sha256File(relativePath: string): Promise<string | null> {
  try {
    const buf = await readFile(app.makePath('storage', relativePath))
    return createHash('sha256').update(buf).digest('hex')
  } catch {
    return null
  }
}
