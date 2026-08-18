import { mkdir, writeFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'

/** PNG byte-a-byte — o que a API devolveu. */
export const MOTOR_IA_RAW_PNG = 'ia-resposta-bruta.png'

/** JPEG só para visualização rápida (Explorer / navegador). */
export const MOTOR_IA_RAW_JPG = 'ia-resposta-bruta.jpg'

export function motorIaRawPngRelative(generationId: number): string {
  return `uploads/generations/${generationId}/${MOTOR_IA_RAW_PNG}`
}

export function motorIaRawJpgRelative(generationId: number): string {
  return `uploads/generations/${generationId}/${MOTOR_IA_RAW_JPG}`
}

export type MotorIaAuditMeta = {
  provider?: string
  endpoint?: string
}

/**
 * Grava snapshot da resposta do motor ANTES de qualquer pós-processo do backend.
 * Chamado a cada geração com IA (referência, esportivo ou peito).
 */
export async function saveMotorIaAuditSnapshot(
  generationId: number,
  motorPng: Buffer,
  meta: MotorIaAuditMeta = {}
): Promise<{ pngRel: string; jpgRel: string; pngAbs: string }> {
  const relDir = `uploads/generations/${generationId}`
  const dir = app.makePath('storage', relDir)
  await mkdir(dir, { recursive: true })

  const pngAbs = `${dir}/${MOTOR_IA_RAW_PNG}`
  await writeFile(pngAbs, motorPng)

  const jpg = await sharp(motorPng)
    .rotate()
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer()
  await writeFile(`${dir}/${MOTOR_IA_RAW_JPG}`, jpg)

  const metaLines = [
    `generationId=${generationId}`,
    `savedAt=${new Date().toISOString()}`,
    `bytes=${motorPng.length}`,
    meta.provider ? `provider=${meta.provider}` : '',
    meta.endpoint ? `endpoint=${meta.endpoint}` : '',
    'note=Arquivo gravado antes de recorte/redimensionamento do backend.',
  ].filter(Boolean)
  await writeFile(`${dir}/ia-resposta-bruta-meta.txt`, `${metaLines.join('\n')}\n`)

  console.log(
    `[IA-AUDIT] Resposta bruta do motor → ${pngAbs} (${Math.round(motorPng.length / 1024)} KB)`
  )

  return {
    pngRel: motorIaRawPngRelative(generationId),
    jpgRel: motorIaRawJpgRelative(generationId),
    pngAbs,
  }
}
