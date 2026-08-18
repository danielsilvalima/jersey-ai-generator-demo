export function isMockupExtraAssetsEnabled(): boolean {
  const raw = process.env.ENABLE_MOCKUP_EXTRA_ASSETS
  if (raw === undefined || raw.trim() === '') return true
  const normalized = raw.trim().toLowerCase()
  if (normalized === '0' || normalized === 'false' || normalized === 'off') return false
  return normalized === '1' || normalized === 'true' || normalized === 'on'
}

export function extraAssetMaxFiles(): number {
  const n = Number(process.env.MOCKUP_ASSET_MAX_FILES)
  return Number.isFinite(n) && n > 0 ? Math.min(16, Math.floor(n)) : 8
}

export function extraAssetMaxTotalBytes(): number {
  const n = Number(process.env.MOCKUP_ASSET_MAX_TOTAL_MB)
  if (!Number.isFinite(n) || n <= 0) return 40 * 1024 * 1024
  return Math.min(80, n) * 1024 * 1024
}
