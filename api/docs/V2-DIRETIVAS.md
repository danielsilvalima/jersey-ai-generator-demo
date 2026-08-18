# EstampaFlow API — Diretrizes V2

Documento de produto/técnico para alinhar a implementação ao resultado esperado: **folha técnica de sublimação coerente** (frente/costas/mangas + paleta + mockup), no nível de qualidade de uma geração criativa com referência — **não** colagem local da imagem no retângulo.

---

## 1. Diagnóstico da V1 (caminho atual)

| Aspecto | V1 hoje | Problema |
|---------|---------|----------|
| Com referência + sublimação total | Entra em **composição local** (`reference_generation_cycle`) | **Não chama** OpenAI/Gemini Image |
| Frente | Referência em `cover` no 60×78 | Cores da **imagem**, não da paleta (destaque ignorado) |
| Costas | Número + frases programáticos | Pouco uso do destaque; visual genérico |
| Mangas | Derivadas localmente (crop/gotejamento) | Sem unidade visual com frente/costas |
| Prompt enriquecido no front | Registro de **auditoria** | **Não** é o payload do motor de imagem |
| Paleta (primária / secundária / destaque) | Metadado / fundo / tipografia parcial | Não guia uma arte gerativa completa |

**Conclusão:** a V1 está no caminho **errado** para o entregável prometido ao usuário (“gere a camisa pela referência + paleta”). Colar arte no retângulo é útil como **fallback**, não como produto principal.

---

## 2. Objetivo da V2 (caminho certo)

Entregar, a partir de:

- upload de **referência**
- prompt simples (ex.: “Gere uma camisa utilizando a referência”)
- paleta (primária, secundária, destaque)
- posição da referência (frente / costas / ambos)
- número / ano (quando necessário)

os artefatos:

1. **Frente** 60×78 cm — arte filled, estilo unificado, paleta aplicada  
2. **Costas** 60×78 cm — composição coerente (número + textos / variação da referência)  
3. **Mangas** 53×24 cm (E e D) — mesma linguagem visual  
4. **Matriz** PNG/PDF 300 DPI  
5. **Mockup** de apresentação (frente/costas/mangas no manequim)

Referência de qualidade: folha técnica + mockups como no exemplo gerado via ChatGPT (mesmo brief), **não** os 4 painéis “solteiros” da composição local.

---

## 3. Diretrizes de arquitetura V2

### 3.1 Dois modos explícitos na UI e na API

| Modo | Nome sugerido | Comportamento | Custo |
|------|---------------|---------------|--------|
| A | **Local / rápido** | Cola referência nos retângulos (comportamento V1) | R$ 0 (sem motor de imagem) |
| B | **Criativo / IA** | Referência + prompt → **motor de imagem** → normalização | Créditos OpenAI/Gemini |

- Default com referência anexada no produto final: **Criativo / IA** (modo B).  
- Modo A permanece como fallback e opção barata.  
- Nunca mais vender modo B com copy de UI enquanto o backend só faz modo A.

### 3.2 Pipeline do modo Criativo / IA

```
Upload referência + prompt + paleta + placement + número
        │
        ▼
Build visual prompt (não o audit text do EstampaFlow)
        │
        ▼
Motor de imagem multimodal (OpenAI Image e/ou Gemini Image)
  — imagem de referência em inline/attachment
  — saída: folha 4 painéis (ou arte única pós-split)
        │
        ▼
Pós-processamento
  — detectar/recortar painéis
  — normalizeFourPanelSheet → 60×78 / 53×24
  — overlay tipográfico do número se a IA falhar tipografia
        │
        ▼
Matriz 300 DPI + mockup 2D (e, opcional, mockup IA)
```

### 3.3 Arquivos / pontos de integração (existentes)

| Peça | Uso na V2 |
|------|-----------|
| `generation_pipeline_service.ts` | Escolher ramo V2 (IA) vs local |
| `reference_generation_cycle.ts` | Hoje local-only → evoluir ou criar `reference_ai_generation_cycle.ts` |
| `art_image_service.ts` | `generateMockupFromReference` / geração com ref — **ligar ao pipeline** |
| `openai_image_service.ts` / `gemini_image_service.ts` | Chamadas multimodais reais |
| `four_panel_layout.ts` | `buildFourPanelMatrizPrompt`, `normalizeFourPanelSheet` |
| `matriz_composer.ts` / `mockup_composer.ts` | Continuar após normalização |
| `reference_prompt_builder.ts` | Separar **audit** vs **visualPrompt** enviado ao motor |

### 3.4 Prompt visual (obrigatório)

O texto mostrado no front como “[EstampaFlow — modo referência…]” **não** basta.

O motor deve receber um prompt que fixa, no mínimo:

- folha técnica 2D, **não** foto 3D do produto (salvo etapa de mockup separada)
- exatamente 4 retângulos: frente/costas 60×78, mangas 53×24
- fill edge-to-edge em cada painel
- cores hex da paleta: primária, secundária, **destaque**
- onde usar a referência (frente / costas / ambos)
- número nas costas quando não houver arte de referência nas costas
- estilo + modelo de camiseta

### 3.5 Paleta

- Primária / secundária / destaque entram **sempre** no prompt do modo IA.  
- Pós-processo opcional: reforçar número/ícones com a cor de destaque.  
- Critério de aceite: as três cores devem ser **visíveis** na folha gerada (não só no formulário).

### 3.6 Pós-processamento (obrigatório)

Modelos de imagem **não** garantem medidas. Após a resposta da API:

1. Split / normalização dos painéis  
2. Resize canônico (12 px/cm preview; 300 DPI para print)  
3. Overlay de número se ilegível  
4. Só então matriz + mockup  

### 3.7 Mockup

- **Fase V2.1:** mockup 2D programático a partir da folha normalizada (já existe).  
- **Fase V2.2 (opcional):** segunda chamada IA só de mockups (mais vista / mais custo).

### 3.8 Placement (já na UI)

Manter o seletor **frente / costas / ambos** e enviá-lo ao **prompt do motor** e às regras de overlay (ex.: costas = número só se referência não for para costas).

### 3.9 O que NÃO é a solução V2

- Mais campos de briefing sem motor  
- Só ajustar `cover` / `contain`  
- Depender só de `gad_kit_composer` / overlays locais como entrega principal  
- Assumir que “tem OPENAI_API_KEY no .env” = a geração atual usa IA  

---

## 4. Critérios de aceite (V2)

- [ ] Com referência + modo Criativo/IA, o log/audit deixa claro que houve **chamada ao motor de imagem**.  
- [ ] Paleta: primária, secundária e destaque aparecem na arte gerada.  
- [ ] Frente e costas (e mangas) compartilham a **mesma linguagem visual**.  
- [ ] Painéis exportados nas medidas 60×78 e 53×24 (após normalização).  
- [ ] Matriz 300 DPI + mockup disponíveis no fluxo de aprovação/download.  
- [ ] Modo Local permanece disponível e rotulado corretamente.  
- [ ] Front não promete IA quando o backend está em composição local.

---

## 5. Ordem sugerida de implementação

1. Ligar `ArtImageService` no ciclo com referência (modo B).  
2. Builder de **visual prompt** (paleta + placement + 4 painéis).  
3. `normalizeFourPanelSheet` + overlays de segurança (número).  
4. UI: toggle Local vs Criativo/IA + copy honesta.  
5. (Opcional) mockup IA e fila async se latência/custo exigir.

---

## 6. Posicionamento para o time

- **V1 = colagem** → útil, barata, previsível; **não** compete com ChatGPT Image.  
- **V2 = geração multimodal + pós-processo** → é o caminho **certo** para o entregável que o produto vende.  

Sem a V2 no modo criativo, o produto permanece no caminho errado em relação à expectativa do usuário.

---

*Documento gerado como especificação de direção da API (`plataforma-ia-camisetas/api`).*
