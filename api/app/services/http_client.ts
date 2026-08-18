import axios from 'axios'

/**
 * Cliente HTTP para chamadas externas (OpenAI, Replicate, Cloudinary, etc.).
 * Não usar Express: o servidor HTTP é o Adonis; o axios é só cliente outbound.
 */
export const http = axios.create({
  timeout: 120_000,
  validateStatus: (s) => s >= 200 && s < 300,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})
