import { mkdir, readFile, writeFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import type { BrandPalette } from '#models/art_generation'
import {
  extractDominantPalette,
  mergeExtractedPalette,
} from '#lib/palette_extractor'
import {
  rasterizeReferenceFile,
  type StoredReference,
} from '#lib/reference_overlay'

const ALLOWED_EXT = new Set(['png', 'jpg', 'jpeg', 'svg', 'pdf', 'webp'])
const MAX_BYTES = 10 * 1024 * 1024

export type SavedReference = StoredReference & {
  rasterPng: Buffer | null
}

export default class ReferenceStorageService {
  static async persistUploads(
    generationId: number,
    files: MultipartFile[],
    userPalette: BrandPalette
  ): Promise<{ saved: SavedReference[]; palette: BrandPalette }> {
    const relDir = `uploads/generations/${generationId}/references`
    const absDir = app.makePath('storage', relDir)
    await mkdir(absDir, { recursive: true })

    const saved: SavedReference[] = []
    let palette = userPalette

    for (const file of files) {
      if (!file.isValid) continue
      const ext = (file.extname ?? '').toLowerCase()
      if (!ALLOWED_EXT.has(ext)) continue
      if (file.size > MAX_BYTES) continue

      const safeName = `${Date.now()}-${file.clientName.replace(/[^\w.-]+/g, '_')}`
      const relPath = `${relDir}/${safeName}`
      if (!file.tmpPath) continue
      const buffer = await readFile(file.tmpPath)
      await writeFile(app.makePath('storage', relPath), buffer)

      const rasterPng = await rasterizeReferenceFile(buffer, file.clientName)

      saved.push({
        filename: file.clientName,
        relativePath: relPath,
        mime: file.type ?? 'application/octet-stream',
        rasterPng,
      })

      if (rasterPng && saved.length === 1) {
        const extracted = await extractDominantPalette(rasterPng)
        palette = mergeExtractedPalette(palette, extracted)
      }
    }

    return { saved, palette }
  }

  static toStoredMeta(saved: SavedReference[]): StoredReference[] {
    return saved.map(({ filename, relativePath, mime }) => ({
      filename,
      relativePath,
      mime,
    }))
  }

  /** Copies stored reference files into a new generation folder (regenerate flow). */
  static async cloneStoredReferences(
    targetGenerationId: number,
    stored: StoredReference[]
  ): Promise<SavedReference[]> {
    const relDir = `uploads/generations/${targetGenerationId}/references`
    const absDir = app.makePath('storage', relDir)
    await mkdir(absDir, { recursive: true })

    const saved: SavedReference[] = []

    for (const ref of stored) {
      const srcAbs = app.makePath('storage', ref.relativePath)
      let buffer: Buffer
      try {
        buffer = await readFile(srcAbs)
      } catch {
        continue
      }

      const baseName = ref.relativePath.split('/').pop() ?? ref.filename
      const relPath = `${relDir}/${baseName}`
      await writeFile(app.makePath('storage', relPath), buffer)

      const rasterPng = await rasterizeReferenceFile(buffer, ref.filename)

      saved.push({
        filename: ref.filename,
        relativePath: relPath,
        mime: ref.mime,
        rasterPng,
      })
    }

    return saved
  }

  /** Rasterizes files already on disk (in-place retry of a failed generation). */
  static async loadStoredFile(stored: StoredReference | null): Promise<SavedReference | null> {
    if (!stored) return null
    const srcAbs = app.makePath('storage', stored.relativePath)
    let buffer: Buffer
    try {
      buffer = await readFile(srcAbs)
    } catch {
      return null
    }
    const rasterPng = await rasterizeReferenceFile(buffer, stored.filename)
    if (!rasterPng) return null
    return {
      filename: stored.filename,
      relativePath: stored.relativePath,
      mime: stored.mime,
      rasterPng,
    }
  }

  static async loadStoredRasters(stored: StoredReference[]): Promise<SavedReference[]> {
    const saved: SavedReference[] = []
    for (const ref of stored) {
      const loaded = await this.loadStoredFile(ref)
      if (loaded) saved.push(loaded)
    }
    return saved
  }

  static async persistPrintShopLogo(
    generationId: number,
    file: MultipartFile
  ): Promise<SavedReference | null> {
    if (!file.isValid || !file.tmpPath) return null
    const ext = (file.extname ?? '').toLowerCase()
    if (!ALLOWED_EXT.has(ext) || ext === 'pdf') return null
    if (file.size > MAX_BYTES) return null

    const relDir = `uploads/generations/${generationId}/print-shop-logo`
    const absDir = app.makePath('storage', relDir)
    await mkdir(absDir, { recursive: true })

    const safeName = `${Date.now()}-${file.clientName.replace(/[^\w.-]+/g, '_')}`
    const relPath = `${relDir}/${safeName}`
    const buffer = await readFile(file.tmpPath)
    await writeFile(app.makePath('storage', relPath), buffer)

    const rasterPng = await rasterizeReferenceFile(buffer, file.clientName)
    if (!rasterPng) return null

    return {
      filename: file.clientName,
      relativePath: relPath,
      mime: file.type ?? 'application/octet-stream',
      rasterPng,
    }
  }

  static async clonePrintShopLogo(
    targetGenerationId: number,
    stored: StoredReference | null
  ): Promise<SavedReference | null> {
    if (!stored) return null

    const relDir = `uploads/generations/${targetGenerationId}/print-shop-logo`
    const absDir = app.makePath('storage', relDir)
    await mkdir(absDir, { recursive: true })

    const srcAbs = app.makePath('storage', stored.relativePath)
    let buffer: Buffer
    try {
      buffer = await readFile(srcAbs)
    } catch {
      return null
    }

    const baseName = stored.relativePath.split('/').pop() ?? stored.filename
    const relPath = `${relDir}/${baseName}`
    await writeFile(app.makePath('storage', relPath), buffer)

    const rasterPng = await rasterizeReferenceFile(buffer, stored.filename)
    if (!rasterPng) return null

    return {
      filename: stored.filename,
      relativePath: relPath,
      mime: stored.mime,
      rasterPng,
    }
  }

  /** Persiste base 3D; filename canônico mockup3d.jpeg para o motor. */
  static async persistMockup3dReference(
    generationId: number,
    file: MultipartFile
  ): Promise<SavedReference | null> {
    if (!file.isValid || !file.tmpPath) return null
    const ext = (file.extname ?? '').toLowerCase()
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return null
    if (file.size > MAX_BYTES) return null

    const relDir = `uploads/generations/${generationId}/mockup3d`
    const absDir = app.makePath('storage', relDir)
    await mkdir(absDir, { recursive: true })

    const relPath = `${relDir}/mockup3d.jpeg`
    const buffer = await readFile(file.tmpPath)
    await writeFile(app.makePath('storage', relPath), buffer)

    const rasterPng = await rasterizeReferenceFile(buffer, 'mockup3d.jpeg')
    if (!rasterPng) return null

    return {
      filename: 'mockup3d.jpeg',
      relativePath: relPath,
      mime: file.type ?? 'image/jpeg',
      rasterPng,
    }
  }

  static async cloneMockup3dReference(
    targetGenerationId: number,
    stored: StoredReference | null
  ): Promise<SavedReference | null> {
    if (!stored) return null

    const relDir = `uploads/generations/${targetGenerationId}/mockup3d`
    const absDir = app.makePath('storage', relDir)
    await mkdir(absDir, { recursive: true })

    const srcAbs = app.makePath('storage', stored.relativePath)
    let buffer: Buffer
    try {
      buffer = await readFile(srcAbs)
    } catch {
      return null
    }

    const relPath = `${relDir}/mockup3d.jpeg`
    await writeFile(app.makePath('storage', relPath), buffer)

    const rasterPng = await rasterizeReferenceFile(buffer, 'mockup3d.jpeg')
    if (!rasterPng) return null

    return {
      filename: 'mockup3d.jpeg',
      relativePath: relPath,
      mime: stored.mime,
      rasterPng,
    }
  }
}
