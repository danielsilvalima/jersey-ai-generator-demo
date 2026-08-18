import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import app from '@adonisjs/core/services/app'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import sharp from 'sharp'
import { ValidationError } from '@vinejs/vine'
import {
  EXTRA_ASSET_ALLOWED_EXT,
  EXTRA_ASSET_MAX_BYTES,
  EXTRA_ASSET_MAX_PIXELS,
  type ExtraAssetClientInputV1,
  type ExtraAssetsClientDocumentV1,
  type ExtraAssetsDocumentV1,
  type MockupAssetV1,
} from '#lib/extra_assets/types'
import { extraAssetMaxTotalBytes } from '#lib/extra_assets/feature_flag'
import { rasterizeReferenceFile } from '#lib/reference_overlay'

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47])
const JPEG_SIG = Buffer.from([0xff, 0xd8, 0xff])
const WEBP_RIFF = Buffer.from('RIFF', 'ascii')
const WEBP_WEBP = Buffer.from('WEBP', 'ascii')

function fail(field: string, message: string): never {
  throw new ValidationError([{ field, message, rule: 'extra_assets' }])
}

function looksLikePng(buf: Buffer): boolean {
  return buf.length >= 8 && buf.subarray(0, 4).equals(PNG_SIG)
}

function looksLikeJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf.subarray(0, 3).equals(JPEG_SIG)
}

function looksLikeWebp(buf: Buffer): boolean {
  return (
    buf.length >= 12 && buf.subarray(0, 4).equals(WEBP_RIFF) && buf.subarray(8, 12).equals(WEBP_WEBP)
  )
}

function mimeFromBuffer(buf: Buffer, ext: string): string | null {
  if (looksLikePng(buf) && ext === 'png') return 'image/png'
  if (looksLikeJpeg(buf) && (ext === 'jpg' || ext === 'jpeg')) return 'image/jpeg'
  if (looksLikeWebp(buf) && ext === 'webp') return 'image/webp'
  return null
}

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

function safeSegment(value: string): string {
  return value.replace(/[^\w.-]+/g, '_').slice(0, 80)
}

export default class ExtraAssetStorageService {
  static async persistClientAssets(
    generationId: number,
    document: ExtraAssetsClientDocumentV1,
    files: MultipartFile[]
  ): Promise<ExtraAssetsDocumentV1> {
    const filesByName = new Map<string, MultipartFile>()
    for (const file of files) {
      if (file.clientName) filesByName.set(file.clientName, file)
    }

    const relRoot = `uploads/generations/${generationId}/extra-assets`
    const absRoot = app.makePath('storage', relRoot)
    await mkdir(absRoot, { recursive: true })

    let totalBytes = 0
    const assets: MockupAssetV1[] = []
    const usedFiles = new Set<MultipartFile>()

    for (let index = 0; index < document.assets.length; index++) {
      const input = document.assets[index]
      const file =
        filesByName.get(input.clientUploadKey) ??
        files.find((f) => f.clientName === input.clientUploadKey) ??
        files.find((f) => !usedFiles.has(f) && f.isValid) ??
        files[index]
      if (!file || !file.tmpPath) {
        fail(
          `extraAssetFiles.${input.clientUploadKey}`,
          `Arquivo do asset "${input.clientUploadKey}" não foi enviado.`
        )
      }
      if (!file.isValid) {
        fail(`extraAssetFiles.${input.clientUploadKey}`, file.errors?.[0]?.message ?? 'Arquivo inválido.')
      }
      usedFiles.add(file)

      const ext = (file.extname ?? extname(file.clientName).replace('.', '')).toLowerCase()
      if (!(EXTRA_ASSET_ALLOWED_EXT as readonly string[]).includes(ext)) {
        fail(`extraAssetFiles.${input.clientUploadKey}`, 'Use PNG, JPG ou WEBP para assets extras.')
      }
      if (file.size > EXTRA_ASSET_MAX_BYTES) {
        fail(`extraAssetFiles.${input.clientUploadKey}`, 'Cada asset extra pode ter no máximo 10 MB.')
      }

      const original = await readFile(file.tmpPath)
      totalBytes += original.length
      if (totalBytes > extraAssetMaxTotalBytes()) {
        fail('extraAssetFiles', 'O conjunto de assets extras ultrapassa o limite total.')
      }

      const mime = mimeFromBuffer(original, ext)
      if (!mime) {
        fail(
          `extraAssetFiles.${input.clientUploadKey}`,
          'O conteúdo do arquivo não corresponde à extensão (PNG/JPG/WEBP).'
        )
      }

      const raster = await rasterizeReferenceFile(original, file.clientName)
      if (!raster) {
        fail(`extraAssetFiles.${input.clientUploadKey}`, 'Não foi possível ler o asset extra.')
      }

      const meta = await sharp(raster).rotate().metadata()
      const width = meta.width ?? 0
      const height = meta.height ?? 0
      if (!width || !height) {
        fail(`extraAssetFiles.${input.clientUploadKey}`, 'Asset extra sem dimensões válidas.')
      }
      if (width * height > EXTRA_ASSET_MAX_PIXELS) {
        fail(`extraAssetFiles.${input.clientUploadKey}`, 'Asset extra com resolução acima do permitido.')
      }

      const stripped = await sharp(raster).rotate().png().toBuffer()
      const assetId = safeSegment(input.id)
      const assetDirRel = `${relRoot}/${assetId}`
      const assetDirAbs = app.makePath('storage', assetDirRel)
      await mkdir(assetDirAbs, { recursive: true })

      const originalName = `original.${ext}`
      await writeFile(`${assetDirAbs}/${originalName}`, original)
      await writeFile(`${assetDirAbs}/normalized.png`, stripped)

      assets.push({
        id: input.id,
        clientUploadKey: input.clientUploadKey,
        kind: input.kind,
        file: {
          filename: file.clientName,
          relativePath: `${assetDirRel}/normalized.png`,
          mime: 'image/png',
          sha256: sha256(stripped),
          width,
          height,
        },
        placement: input.placement,
        zIndex: input.zIndex,
        opacity: input.opacity,
        instruction: input.instruction,
        usage: 'mockup3d',
      })
    }

    return {
      schemaVersion: document.schemaVersion,
      editorVersion: document.editorVersion,
      coordinateSpace: document.coordinateSpace,
      assets,
    }
  }

  /**
   * Retry in-place: keep already stored extras when the client did not re-upload that asset.
   */
  static async mergeClientAssets(
    generationId: number,
    document: ExtraAssetsClientDocumentV1,
    files: MultipartFile[],
    existing: ExtraAssetsDocumentV1 | null
  ): Promise<ExtraAssetsDocumentV1> {
    if (files.length === 0) {
      if (!existing?.assets.length) {
        return existing ?? {
          schemaVersion: document.schemaVersion,
          editorVersion: document.editorVersion,
          coordinateSpace: document.coordinateSpace,
          assets: [],
        }
      }
      const existingById = new Map(existing.assets.map((asset) => [asset.id, asset]))
      const assets: MockupAssetV1[] = []
      for (const input of document.assets) {
        const stored = existingById.get(input.id)
        if (!stored) {
          fail(
            `extraAssetFiles.${input.clientUploadKey}`,
            `Arquivo do asset "${input.clientUploadKey}" não foi enviado.`
          )
        }
        assets.push({
          ...stored,
          kind: input.kind,
          placement: input.placement,
          zIndex: input.zIndex,
          opacity: input.opacity,
          instruction: input.instruction,
        })
      }
      return {
        schemaVersion: document.schemaVersion,
        editorVersion: document.editorVersion,
        coordinateSpace: document.coordinateSpace,
        assets,
      }
    }

    const existingById = new Map((existing?.assets ?? []).map((asset) => [asset.id, asset]))
    const filesByName = new Map<string, MultipartFile>()
    for (const file of files) {
      if (file.clientName) filesByName.set(file.clientName, file)
    }

    const toPersist: ExtraAssetClientInputV1[] = []
    const persistFiles: MultipartFile[] = []
    const reused: MockupAssetV1[] = []
    const order: Array<{ kind: 'new'; index: number } | { kind: 'reuse'; asset: MockupAssetV1 }> = []

    for (const input of document.assets) {
      const file =
        filesByName.get(input.clientUploadKey) ??
        files.find((f) => f.clientName === input.clientUploadKey)
      if (file) {
        order.push({ kind: 'new', index: toPersist.length })
        toPersist.push(input)
        persistFiles.push(file)
        continue
      }
      const stored = existingById.get(input.id)
      if (!stored) {
        fail(
          `extraAssetFiles.${input.clientUploadKey}`,
          `Arquivo do asset "${input.clientUploadKey}" não foi enviado.`
        )
      }
      reused.push({
        ...stored,
        kind: input.kind,
        placement: input.placement,
        zIndex: input.zIndex,
        opacity: input.opacity,
        instruction: input.instruction,
      })
      order.push({ kind: 'reuse', asset: reused[reused.length - 1] })
    }

    const persisted =
      toPersist.length > 0
        ? await this.persistClientAssets(generationId, {
            schemaVersion: document.schemaVersion,
            editorVersion: document.editorVersion,
            coordinateSpace: document.coordinateSpace,
            assets: toPersist,
          }, persistFiles)
        : { assets: [] as MockupAssetV1[] }

    const assets: MockupAssetV1[] = []
    let newIndex = 0
    for (const step of order) {
      if (step.kind === 'new') {
        assets.push(persisted.assets[newIndex]!)
        newIndex += 1
      } else {
        assets.push(step.asset)
      }
    }

    return {
      schemaVersion: document.schemaVersion,
      editorVersion: document.editorVersion,
      coordinateSpace: document.coordinateSpace,
      assets,
    }
  }

  static async cloneDocument(
    targetGenerationId: number,
    source: ExtraAssetsDocumentV1
  ): Promise<ExtraAssetsDocumentV1> {
    const relRoot = `uploads/generations/${targetGenerationId}/extra-assets`
    const absRoot = app.makePath('storage', relRoot)
    await mkdir(absRoot, { recursive: true })

    const assets: MockupAssetV1[] = []
    for (const asset of source.assets) {
      const srcAbs = app.makePath('storage', asset.file.relativePath)
      let buffer: Buffer
      try {
        buffer = await readFile(srcAbs)
      } catch {
        continue
      }
      const assetId = safeSegment(asset.id)
      const assetDirRel = `${relRoot}/${assetId}`
      const assetDirAbs = app.makePath('storage', assetDirRel)
      await mkdir(assetDirAbs, { recursive: true })
      await writeFile(`${assetDirAbs}/normalized.png`, buffer)

      assets.push({
        ...asset,
        file: {
          ...asset.file,
          relativePath: `${assetDirRel}/normalized.png`,
        },
      })
    }

    return { ...source, assets }
  }

  static async readNormalizedPng(asset: MockupAssetV1): Promise<Buffer | null> {
    try {
      return await readFile(app.makePath('storage', asset.file.relativePath))
    } catch {
      return null
    }
  }
}

export function extraAssetClientInputsFromDocument(
  document: ExtraAssetsClientDocumentV1
): ExtraAssetClientInputV1[] {
  return document.assets
}
