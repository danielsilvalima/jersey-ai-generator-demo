import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import axios from 'axios'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const apiRoot = path.resolve(__dirname, '..')

async function loadEnv() {
  const envPath = path.join(apiRoot, '.env')
  const raw = await fs.readFile(envPath, 'utf8')
  const map = {}
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    map[key] = value
  }
  return map
}

function maskKey(key) {
  if (!key) return '(vazio)'
  if (key.length <= 8) return key
  return `${key.slice(0, 4)}...${key.slice(-4)} (len=${key.length})`
}

async function main() {
  const env = await loadEnv()
  const apiKey = env.OPENAI_API_KEY
  const baseUrl = env.OPENAI_BASE_URL || 'https://api.openai.com/v1'

  console.log('=== Teste OpenAI Images ===')
  console.log('Base URL :', baseUrl)
  console.log('API Key  :', maskKey(apiKey))

  if (!apiKey) {
    console.error('ERRO: OPENAI_API_KEY ausente em api/.env')
    process.exit(1)
  }

  if (!apiKey.startsWith('sk-')) {
    console.warn(
      'AVISO: a chave NAO comeca com "sk-". Chaves OpenAI oficiais comecam com "sk-" ou "sk-proj-".'
    )
    console.warn('Vou tentar a chamada mesmo assim para mostrar a resposta real do servidor.')
  }

  const prompt = [
    'Camiseta de futebol esportiva (jersey) para clube ficticio brasileiro,',
    'estampa frontal centralizada no peito: escudo estilizado com leao dourado,',
    'duas estrelas, faixa diagonal azul royal e branca, tipografia bold legivel.',
    'Estilo: arte chapada para sublimacao, cores solidas, alto contraste,',
    'fundo neutro claro para visualizacao da estampa. Sem texto extra,',
    'sem logos de marcas reais.',
  ].join(' ')

  console.log('\nPrompt:', prompt, '\n')
  console.log('Chamando POST', `${baseUrl}/images/generations`, '...')

  const start = Date.now()
  try {
    const response = await axios.post(
      `${baseUrl}/images/generations`,
      {
        model: 'dall-e-3',
        prompt,
        n: 1,
        size: '1024x1024',
        quality: 'standard',
        response_format: 'b64_json',
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 120_000,
        validateStatus: () => true,
      }
    )

    const elapsed = ((Date.now() - start) / 1000).toFixed(1)
    console.log(`HTTP ${response.status} em ${elapsed}s`)

    if (response.status >= 200 && response.status < 300) {
      const b64 = response.data?.data?.[0]?.b64_json
      if (!b64) {
        console.error('Resposta 2xx, mas sem b64_json. Body:')
        console.error(JSON.stringify(response.data, null, 2))
        process.exit(2)
      }
      const outDir = path.join(apiRoot, 'tmp', 'openai-test')
      await fs.mkdir(outDir, { recursive: true })
      const outPath = path.join(outDir, `camisa-futebol-${Date.now()}.png`)
      await fs.writeFile(outPath, Buffer.from(b64, 'base64'))
      console.log('\nSUCESSO: imagem salva em')
      console.log(outPath)
      console.log('\n=> A API key esta VALIDA e o endpoint de imagens respondeu OK.')
    } else {
      console.error('\nFALHA na chamada. Body de resposta:')
      console.error(JSON.stringify(response.data, null, 2))
      const code = response.data?.error?.code
      const message = response.data?.error?.message
      console.error('\nDiagnostico:')
      console.error('- HTTP status :', response.status)
      console.error('- error.code  :', code || '(sem code)')
      console.error('- error.message:', message || '(sem message)')
      if (response.status === 401) {
        console.error(
          '=> A chave foi REJEITADA pela OpenAI (401 Unauthorized). Provavelmente invalida ou revogada.'
        )
      } else if (response.status === 403) {
        console.error('=> 403: chave existe mas sem permissao para esse modelo/endpoint.')
      } else if (response.status === 429) {
        console.error('=> 429: rate limit ou cota/saldo zerado na conta.')
      }
      process.exit(3)
    }
  } catch (err) {
    console.error('\nERRO de rede / excecao:')
    console.error(err?.message || err)
    process.exit(4)
  }
}

main()
