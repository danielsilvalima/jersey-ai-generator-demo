import logger from '@adonisjs/core/services/logger'
import type { ImageMotorProvider } from '#lib/image_motor_config'

const SENSITIVE_PATTERN =
  /GEMINI|OPENAI|IDEOGRAM|\.env|api\/\.env|sk-|API_KEY|aistudio\.google|platform\.openai/i

const BILLING_OR_QUOTA_PATTERN =
  /billing hard limit|insufficient_quota|exceeded your current quota|credit balance|purchase credits|billing limit|rate limit/i

function isBillingOrQuotaIssue(internalMessage: string, code?: string): boolean {
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return true
  return BILLING_OR_QUOTA_PATTERN.test(internalMessage)
}

export function logImageMotorIssue(
  context: string,
  detail: string,
  extra?: Record<string, unknown>
): void {
  logger.warn({ context, detail, ...extra }, 'image_motor_issue')
}

export function sanitizeImageErrorPayload(
  internalMessage: string,
  statusCode?: number,
  code?: string
): { message: string; code: string; statusCode: number } {
  // Quota / RPM first — provider names in the internal text must not hide this as 503.
  if (
    statusCode === 429 ||
    statusCode === 402 ||
    code === 'rate_limited' ||
    isBillingOrQuotaIssue(internalMessage, code)
  ) {
    return {
      message: 'Limite de gerações atingido. Recarregue os créditos do motor de imagens e tente gerar novamente.',
      code: 'rate_limited',
      statusCode: 429,
    }
  }

  const sensitive =
    SENSITIVE_PATTERN.test(internalMessage) ||
    code === 'missing_api_key' ||
    code === 'invalid_api_key'

  if (sensitive || statusCode === 503) {
    return {
      message:
        'Serviço de geração de imagens temporariamente indisponível. Tente novamente mais tarde.',
      code: 'service_unavailable',
      statusCode: 503,
    }
  }

  if (
    code === 'network_error' ||
    /ECONNRESET|ECONNABORTED|ETIMEDOUT|socket hang up|EPIPE/i.test(internalMessage)
  ) {
    return {
      message: 'Falha de conexão ao gerar a imagem. Aguarde alguns segundos e tente novamente.',
      code: 'service_unavailable',
      statusCode: 503,
    }
  }

  if (statusCode === 400 || code === 'invalid_request') {
    return {
      message:
        'Não foi possível gerar a arte com este prompt. Ajuste a descrição e tente novamente.',
      code: 'invalid_request',
      statusCode: 400,
    }
  }

  if (/gemini|openai|ideogram/i.test(internalMessage)) {
    return {
      message: 'Não foi possível gerar a imagem. Tente novamente em instantes.',
      code: code ?? 'image_generation_error',
      statusCode: statusCode ?? 502,
    }
  }

  return {
    message: 'Não foi possível gerar a imagem. Tente novamente em instantes.',
    code: code ?? 'image_generation_error',
    statusCode: statusCode ?? 502,
  }
}

export function logAndSanitizeMotorFailure(
  provider: ImageMotorProvider,
  internalMessage: string,
  statusCode?: number,
  code?: string
): { message: string; code: string; statusCode: number } {
  logImageMotorIssue(`image_motor_${provider}`, internalMessage, { statusCode, code })
  return sanitizeImageErrorPayload(internalMessage, statusCode, code)
}

export function logAndSanitizeMissingMotor(): { message: string; code: string; statusCode: number } {
  logImageMotorIssue(
    'image_motor_select',
    'No image motor configured: OPENAI_API_KEY, GEMINI_API_KEY and IDEOGRAM_API_KEY are all empty or unset'
  )
  return sanitizeImageErrorPayload('missing_api_key', 503, 'missing_api_key')
}
