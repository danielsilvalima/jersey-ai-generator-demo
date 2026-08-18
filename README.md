# Jersey AI Generator Demo

Demo de portfólio: geração de **molde de camisa de futebol** (sublimação) com compositor local. Sem chave OpenAI/Gemini: usa **mock de IA** + tipografia nas costas.

Stack: **Next.js + React + Tailwind** e **AdonisJS 7 + MySQL**.

## Regras visuais (invioláveis)

- Costas: time em cima → **número grande no centro** → jogador embaixo
- Frente: arte com margem visível nos 4 lados
- Painéis: 60×78 cm (frente/costas), 53×24 cm (mangas)

## O que faz

- Landing + login/cadastro
- `/criacao`: time, jogador, número, prompt, estilo
- Preview dos painéis + aprovar + download ZIP
- Histórico

## Setup

```bash
cd F:\Projetos\jersey-ai-generator-demo
docker compose up -d

cd api
copy .env.example .env
node ace generate:key
# Docker: DB_PORT=3310 DB_PASSWORD=root DB_DATABASE=jersey_ai_generator_demo
npm install
node ace migration:run
node ace db:seed
npm run dev

cd ..\web
copy .env.example .env.local
npm install
npm run dev
```

**Front:** http://localhost:3000  
**API:** http://localhost:3339  

Conta: `demo@demo.local` / `Demo@123456`

Se existir chave `OPENAI_API_KEY` ou `GEMINI_API_KEY` no `.env`, a geração usa o motor real; senão, mock local.
