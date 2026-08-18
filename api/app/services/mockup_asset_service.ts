import { mkdir, readFile, writeFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import ArtImageService, { ImageGenerationError } from '#services/art_image_service'
import { renderAssetAtlasPng } from '#lib/extra_assets/asset_atlas'
import {
  applyLocalAssetFallback,
  shouldPinOriginalAssets,
} from '#lib/extra_assets/local_fallback'
import { FACE_REGION_LABELS } from '#lib/extra_assets/face_regions'
import { renderPlacementGuidePng } from '#lib/extra_assets/placement_guide'
import { detectGenerated3dFaceRegions } from '#lib/extra_assets/detect_generated_3d_face_regions'
import {
  isValidMockupBox,
  panelChecksumsMatch,
  readPanelChecksums,
} from '#lib/extra_assets/quality_gate'
import { readSplitMeta, recomposeCatalogSheet } from '#lib/extra_assets/recompose'
import { isStepCompleted, upsertGenerationStep } from '#lib/extra_assets/steps'
import { CATALOG_COMPOSITE_SPLIT_FILES } from '#lib/catalog_composite_asset_splitter'
import type { ExtraAssetsDocumentV1 } from '#lib/extra_assets/types'
import type ArtGeneration from '#models/art_generation'

function buildMockupAssetPrompt(document: ExtraAssetsDocumentV1): string {
  const lines = [...document.assets]
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((asset, index) => {
      const faceLabel = FACE_REGION_LABELS[asset.placement.face]
      const extra = asset.instruction ? ` Note: ${asset.instruction}` : ''
      const sleeveHint =
        asset.placement.face === 'sleeve_l' || asset.placement.face === 'sleeve_r'
          ? ' Place ONLY on that sleeve fabric of the FRONT athlete (left figure). The atlas cell is the real sponsor file: print it on the sleeve like a kit badge (same lighting/folds as the jersey). Strip any extra black/white square around it. Do not redraw or recolor. Never on chest, crest, number, the BACK athlete, or floating in empty space beside the arm.'
          : ''
      return `- A${index + 1} (${asset.kind}) → ${faceLabel}: paste atlas cell A${index + 1} EXACTLY inside the red box labeled A${index + 1}. Keep logo proportions, colors and text legible.${sleeveHint}${extra}`
    })

  return [
    'TASK: Edit Image 1 only — the 3D jersey mockup crop (FRONT athlete left + BACK athlete right).',
    'Image 2 = placement guide (cyan face regions + RED placement boxes). Image 3 = asset atlas (A1, A2…).',
    '',
    'APPLY ASSETS:',
    'Paste each atlas cell onto the jersey fabric at the matching RED box. Prefer sponsor/mascot on sleeves when the box says MANGA E / MANGA D.',
    'The red box sits ON sleeve fabric of the FRONT athlete. Never paste a second copy in empty studio space beside the arm, on the background, or between the two athletes.',
    'Wrap each logo onto the jersey fabric like a printed kit mark: follow the sleeve cylinder, arm perspective, folds and lighting of Image 1. Do NOT paste a flat 2D sticker or keep a black/white JPEG square. Do NOT redraw, recolor, or invent an alternate logo.',
    '',
    'HARD PRESERVE (do not alter):',
    '- Club crest / team badge on chest',
    '- Manufacturer logo (Nike/GAD/etc.)',
    '- Player number, team name, player name typography',
    '- Collar, pose, people, studio background, lighting overall',
    '- Any branding already on Image 1 outside the red boxes',
    '',
    'FORBIDDEN:',
    '- Moving or duplicating assets outside their red box',
    '- Putting sleeve sponsors on the chest or on the back athlete',
    '- Adding 2D production rectangles / panels',
    '- Changing fabric base colors or pattern outside the pasted marks',
    '',
    'OUTPUT: Return ONLY the same 3D mockup frame as Image 1 (same crop, no extra columns).',
    '',
    'Assets:',
    ...lines,
  ].join('\n')
}

export default class MockupAssetService {
  static async applyToCatalogComposite(input: {
    generation: ArtGeneration
    extraAssets: ExtraAssetsDocumentV1
    resumeOnly?: boolean
  }): Promise<{ usedLocalFallback: boolean }> {
    const { generation, extraAssets } = input
    const relDir = `uploads/generations/${generation.id}`
    const dir = app.makePath('storage', relDir)
    await mkdir(`${dir}/extra-assets`, { recursive: true })

    const meta = await readSplitMeta(dir)
    if (!isValidMockupBox(meta)) {
      await upsertGenerationStep({
        generationId: generation.id,
        stepKey: 'mockup_asset_pass',
        status: 'skipped',
        errorCode: 'invalid_3d_split',
        metadata: { reason: 'mockup 3D box out of tolerance' },
      })
      return { usedLocalFallback: false }
    }

    const files = CATALOG_COMPOSITE_SPLIT_FILES
    const mockup3dPng = await readFile(`${dir}/${files.mockup3d}`)
    const sheetSource = await readFile(`${dir}/ia-resposta-bruta.png`).catch(() =>
      readFile(`${dir}/arte.png`)
    )
    await writeFile(`${dir}/extra-assets/mockup-3d-base.png`, mockup3dPng)

    const beforePanels = await readPanelChecksums(dir)
    await upsertGenerationStep({
      generationId: generation.id,
      stepKey: 'split_regions',
      status: 'completed',
      outputPath: `${relDir}/${files.mockup3d}`,
      metadata: { mockupWidthRatio: meta.mockupWidthRatio },
    })

    const faceRegions = await detectGenerated3dFaceRegions(mockup3dPng)
    await writeFile(`${dir}/extra-assets/face-regions.json`, JSON.stringify(faceRegions, null, 2))
    logger.info(
      '[V3] detected 3D face regions generationId=%s sleeve_l=%o sleeve_r=%o',
      generation.id,
      faceRegions.sleeve_l,
      faceRegions.sleeve_r
    )
    const guide = await renderPlacementGuidePng(mockup3dPng, extraAssets, faceRegions)
    const atlas = await renderAssetAtlasPng(extraAssets)
    await writeFile(`${dir}/extra-assets/placement-guide.png`, guide)
    await writeFile(`${dir}/extra-assets/asset-atlas.png`, atlas)

    await upsertGenerationStep({
      generationId: generation.id,
      stepKey: 'mockup_asset_pass',
      status: 'processing',
      provider: 'openai',
    })

    const started = Date.now()
    let edited: Buffer
    try {
      const artImage = new ArtImageService()
      const result = await artImage.editMockupAssets(buildMockupAssetPrompt(extraAssets), {
        mockup3dPng,
        placementGuidePng: guide,
        assetAtlasPng: atlas,
      })
      edited = result.buffer
      await writeFile(`${dir}/extra-assets/mockup-3d-ai.png`, edited)
      await upsertGenerationStep({
        generationId: generation.id,
        stepKey: 'mockup_asset_pass',
        status: 'completed',
        provider: result.provider,
        durationMs: Date.now() - started,
        outputPath: `${relDir}/extra-assets/mockup-3d-ai.png`,
      })
    } catch (err) {
      const code = err instanceof ImageGenerationError ? err.code : 'mockup_asset_failed'
      await upsertGenerationStep({
        generationId: generation.id,
        stepKey: 'mockup_asset_pass',
        status: 'failed',
        errorCode: code ?? 'mockup_asset_failed',
        durationMs: Date.now() - started,
      })
      throw err
    }

    // A 156 mostrou o encaixe certo: a IA envolve o logo na manga (perspectiva/tecido).
    // O pin local cola um círculo 2D plano — posição ok, formato errado (159).
    // Padrão: entregar a saída da IA. Pin só se MOCKUP_ASSET_PIN_ORIGINALS=true
    // ou MOCKUP_ASSET_FORCE_LOCAL_OVERLAY=true.
    const forceLocalOnly = process.env.MOCKUP_ASSET_FORCE_LOCAL_OVERLAY === 'true'
    const pinOriginals = forceLocalOnly || shouldPinOriginalAssets()
    let composed3d = edited
    if (pinOriginals) {
      composed3d = await applyLocalAssetFallback(mockup3dPng, extraAssets, faceRegions)
    }
    if (pinOriginals) {
      await writeFile(`${dir}/extra-assets/mockup-3d-pinned.png`, composed3d)
    }

    await upsertGenerationStep({
      generationId: generation.id,
      stepKey: 'recompose',
      status: 'processing',
    })

    await recomposeCatalogSheet({
      dir,
      sheetPng: sheetSource,
      editedMockup3dPng: composed3d,
      meta,
    })

    const afterPanels = await readPanelChecksums(dir)
    const panelsOk = panelChecksumsMatch(beforePanels, afterPanels)
    await upsertGenerationStep({
      generationId: generation.id,
      stepKey: 'quality_gate',
      status: panelsOk ? 'completed' : 'failed',
      errorCode: panelsOk ? null : 'panel_checksum_mismatch',
      metadata: { panelsOk, usedLocalFallback: pinOriginals, forceLocalOnly },
    })

    if (!panelsOk) {
      await writeFile(`${dir}/${files.mockup3d}`, mockup3dPng)
      await writeFile(`${dir}/arte.png`, sheetSource)
      await upsertGenerationStep({
        generationId: generation.id,
        stepKey: 'recompose',
        status: 'failed',
        errorCode: 'reverted_to_base',
      })
      return { usedLocalFallback: false }
    }

    await upsertGenerationStep({
      generationId: generation.id,
      stepKey: 'recompose',
      status: 'completed',
      outputPath: `${relDir}/arte.png`,
    })

    generation.artPngPath = `${relDir}/arte.png`
    generation.mockupJpgPath = `${relDir}/mockup.jpg`
    await generation.save()

    return { usedLocalFallback: pinOriginals }
  }

  static async canResumeAssetPass(generationId: number): Promise<boolean> {
    const baseDone = await isStepCompleted(generationId, 'base_composite')
    if (!baseDone) return false
    const mockupAbs = app.makePath(
      'storage',
      `uploads/generations/${generationId}/${CATALOG_COMPOSITE_SPLIT_FILES.mockup3d}`
    )
    try {
      await readFile(mockupAbs)
      return true
    } catch {
      return false
    }
  }
}
