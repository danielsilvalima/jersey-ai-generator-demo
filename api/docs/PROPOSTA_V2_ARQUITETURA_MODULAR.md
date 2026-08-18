# EstampaFlow V2 — Proposta de arquitetura modular (assertividade + custo)

> **Status:** proposta para análise (não implementada).  
> **Data:** 2026-07-11.  
> **Escopo:** API (`api/`) + UI de criação (`web/`).  
> **Complementa:** `PROJECT.md` (regra zero: molde 2D de sublimação).  
> **Substitui, como norte de produto:** a ideia de “prompt cada vez maior” e o conflito entre `V2-DIRETIVAS.md` (IA faz a folha toda) vs. pós-processo `clean-stamp` (backend remonta tudo).  
> **Inspiração:** diagnóstico externo (ChatGPT) + lições dos labs Vila Forte / gen 121–122 + gabarito GAD.

---

## 0. Resumo executivo (1 página)

### O problema real

Não é “falta de prompt”. É **atribuição errada de responsabilidade**.

Hoje o sistema pede à IA (gpt-image-1.5) para, no mesmo request:

1. reinterpretar arte criativa;
2. inventar fundo/padrão;
3. diagramar 4 painéis técnicos;
4. escrever tipografia (time / número / jogador);
5. respeitar gabarito, margens e anti-mockup.

Isso gera:

| Sintoma | Evidência |
|---------|-----------|
| ~98% em **1** cenário após 60–100+ gerações | Prompt/pós-processo calibrados demais para um caso |
| Queda forte no **2º** cenário (nome na frente + fundo + all-over) | Cada novo knob vira mais texto no prompt + mais patch no compositor |
| Tokens OpenAI esgotados sem assertividade | Cada tentativa re-gera layout + arte; retrabalho caro |
| Pós-processo “conserta” e às vezes “estraga” | IA e backend competem pelo mesmo painel (brasão, costas, tipografia) |
| Prompt gigante (`jersey_ai_prompt.ts` ~1900 linhas) | Cheiro clássico: controlar via texto o que deveria ser código + template |

### A tese da V2 (alinhada ao que o ChatGPT sugeriu — e ao que o produto de estamparia exige)

```text
IA  = decisões CRIATIVAS (arte, padrão, textura, reinterpretacão)
Backend = decisões DETERMINÍSTICAS (layout, posição, escala, tipografia, logos, DPI, arquivos)
UI  = escolhe o CENÁRIO / TEMPLATE antes de gerar (não “ensina” o modelo a descobrir)
```

**Não** é “jogar tudo na OpenAI com um prompt completo”.  
**Não** é “IA faz tudo e backend só recorta”.  
É **híbrido com fronteira clara** — o oposto do híbrido atual, onde as duas camadas fazem layout.

### O que não muda (contrato de entrega para a estamparia)

- Saída: **4 arquivos separados** (frente, costas, manga E, manga D) @ **300 DPI**, medidas GAD (**60×78 cm** corpo, **53×24 cm** mangas).
- Destino: input em molde Corel / outro sistema (retângulos flat, não mockup 3D como entrega).
- Sempre: **logo da estamparia** no peito direito (frente) e acima do bloco tipográfico (costas).
- Tipografia de produção: **TTF/vetor local** (nunca confiar em texto gerado por IA como fonte da verdade).
- Referência do cliente (brasão/arte) e logo da marca são **uploads distintos**.

---

## 1. Diagnóstico da V1 / “V1.5 híbrida”

### 1.1 Pipeline atual (simplificado)

```text
UI (criação)
  → references + printShopLogo + artLayout + patternBrief + teamNamePlacement + brief
  → POST /studio/generations (síncrono)
       → prompt visual (fatias de jersey_ai_prompt + reference_prompt_builder)
       → gpt-image-1.5 → folha 4 painéis (arte + tipografia + anti-mockup…)
       → composeSublimationMold
            → se ref+logo: composeCleanStampMold
                 (substitui frente, tenta preservar/redesenhar costas, overlay logos)
            → senão: ai_only_mold / legado
       → 4 PNGs 300 DPI
```

### 1.2 O que a IA faz hoje vs. o que o backend faz

| Responsabilidade | IA hoje | Backend hoje | Problema |
|------------------|---------|--------------|----------|
| Padrão / fundo criativo | Sim | Às vezes sobrescreve (cover manga→frente) | Competição |
| Brasão do cliente | Às vezes desenha | Stamp local (knockout frágil) | Dupla fonte |
| Logo GAD | Prompt diz “não”; overlay local | Overlay | OK em intenção; ratios espalhados |
| Time / nº / jogador | Desenha na folha | TTF fallback / shift | Layout muda entre cenários |
| Nome do time na frente | Prompt + TTF | TTF | Regressão ao calibrar all-over |
| Medidas / DPI | Não | Sim | OK |
| Anti-mockup | Centenas de linhas de “NÃO desenhe…” | — | Guerra contra o training set |

### 1.3 Por que o 2º cenário quebrou o 1º

Cenário A (calibrado): referência peito + costas tipográficas + logo.  
Cenário B: + all-over + nome na frente + fundo custom.

Cada adição foi:

1. mais regras no prompt;
2. mais branches no compositor;
3. mais labs manuais (`v08`…`v14`).

Isso **não escala** para “diversos cenários” (só referência; referência+nome frente; fundo custom; camisa+bermuda; vôlei; etc.).

### 1.4 Sobre a intuição “prompt completo + ref + logo e a IA faz tudo”

Funciona bem para **demo criativa**.  
Falha como **sistema de produção** porque:

- tipografia e logo exigem **pixels idênticos** entre pedidos;
- o molde exige **posição e escala fixas**;
- um modelo novo / update de API derruba o “98%”;
- mockup 3D no input puxa o modelo para manequim (treinamento).

Conclusão: usar a IA para **tudo** é mais barato de prototipar e **mais caro** de operar (tokens + retrabalho + QA).

---

## 2. Princípios da V2

1. **Uma fonte da verdade por tipo de asset**
   - Brasão: arquivo do cliente (overlay).
   - Logo estamparia: arquivo da marca (overlay).
   - Tipografia: TTF (Bowlby / presets).
   - Padrão/fundo: IA (ou biblioteca de patterns).

2. **Cenário escolhido na UI, não inferido pelo modelo**
   - O operador seleciona template + plugins.
   - O backend monta o grafo de composição.
   - A IA recebe um brief **curto** e **só imagens necessárias**.

3. **Prompts pequenos e modulares**
   - Teto sugerido: **&lt; 80 linhas** por chamada de IA.
   - Zero “não desenhe gola/tecido/manequim” em loop — se o output pedido for “seamless pattern PNG”, o modelo não precisa ser convencido a não fazer camisa.

4. **1 chamada de IA cara ≠ 1 produto completo**
   - Preferir 1–2 chamadas baratas/criativas + composição local.
   - Medir **custo por arte aprovada**, não custo por request.

5. **Export sempre o mesmo contrato**
   - 4 arquivos (ou N painéis do template), nomes estáveis, DPI fixo.

6. **Mockup 3D nunca é referência de produção**
   - Se o time enviar kit 3D: classificar → extrair direção de arte (cores/estilo) **ou** pedir arte plana; não mandar o mockup como `references` principal.

---

## 3. Arquitetura alvo

### 3.1 Visão geral

```text
                    ┌─────────────────────────────┐
                    │  UI: escolhe CENÁRIO         │
                    │  + uploads + brief textual  │
                    └──────────────┬──────────────┘
                                   │
                                   ▼
                    ┌─────────────────────────────┐
                    │  Scenario Router (API)      │
                    │  template + plugins         │
                    └──────────────┬──────────────┘
                                   │
              ┌────────────────────┼────────────────────┐
              ▼                    ▼                    ▼
     ┌────────────────┐  ┌─────────────────┐  ┌─────────────────┐
     │ IA Pattern Job │  │ IA Art Job      │  │ (opcional)      │
     │ seamless /     │  │ reinterpretação │  │ IA Accent       │
     │ all-over tile  │  │ da referência   │  │ (raro)          │
     │ SEM texto/logo │  │ SEM layout      │  │                 │
     └───────┬────────┘  └────────┬────────┘  └────────┬────────┘
             │                    │                    │
             └────────────────────┼────────────────────┘
                                  ▼
                    ┌─────────────────────────────┐
                    │  Composer determinístico    │
                    │  (Canvas / Sharp / SVG)     │
                    │  • fundo / pattern tile     │
                    │  • brasão @ anchors         │
                    │  • logo GAD @ anchors       │
                    │  • tipografia TTF           │
                    │  • nome frente (se plugin)  │
                    │  • mangas (tile / mirror)   │
                    │  • safe zones do gabarito   │
                    └──────────────┬──────────────┘
                                  ▼
                    ┌─────────────────────────────┐
                    │  Export                     │
                    │  frente.png | costas.png    │
                    │  manga_e.png | manga_d.png  │
                    │  @ 300 DPI                  │
                    └─────────────────────────────┘
```

### 3.2 Divisão de responsabilidades (contrato duro)

| Asset | Quem gera | Quem posiciona |
|-------|-----------|----------------|
| Seamless pattern / fundo | IA | Backend (tile, scale, crop por painel) |
| Releitura artística da referência (opcional) | IA → PNG | Backend (âncoras do cenário) |
| Brasão original (fidelidade 100%) | Upload | Backend |
| Logo estamparia | Upload | Backend |
| TIME / NÚMERO / NOME | — | Backend TTF |
| Nome do time na frente (+ “risco”) | — | Backend (plugin tipografia frente) |
| Selo “PRODUTO ORIGINAL” (se gabarito) | Asset estático | Backend |
| Medidas / bleed / safe zone | — | Backend |

### 3.3 O que a IA **nunca** recebe como tarefa na V2

- “Desenhe a camisa / gola / tecido / manequim”.
- “Coloque o número 10 no centro das costas”.
- “Reproduza a logo GAD exatamente neste pixel”.
- “Respeite 60×78 cm”.
- Folha 4 painéis como **único** contrato de saída da IA (pode existir só como modo legado).

### 3.4 O que a IA **recebe** (exemplos de jobs)

**Job A — Pattern**

- Input: paleta + `patternBrief` (+ opcional crop de cores da referência).
- Output: 1 PNG square/seamless (ex. 2048×2048), **sem texto**.
- Prompt curto: “seamless sports jersey pattern, these colors, this motif…”.

**Job B — Art reinterpretation** (só se o operador pedir “arte gerada”, não brasão fiel)

- Input: referência artística (ex.: graffiti Terceirão).
- Output: 1 PNG com fundo transparente ou fundo sólido da primária, **sem tipografia de jogo**.
- Uso: elemento gráfico extra / variação — não substitui o brasão quando fidelidade é obrigatória.

**Job C — (opcional) Accent graphics** para mangas se o pattern sozinho for pobre.

---

## 4. Sistema de templates + plugins (cenários)

### 4.1 Conceito

Em vez de um superprompt, o produto tem:

1. **Template de produto** (geometria de export)  
2. **Plugins de composição** (o que entra em cada painel)

```text
Template: football_jersey_gad_v1
  panels: front 60×78 | back 60×78 | sleeveL 53×24 | sleeveR 53×24
  anchors: brand_chest, crest_chest, back_logo, back_team, back_number, back_player, front_team_belly

Plugins (combináveis):
  + print_shop_logo          (sempre ON em sublimação total)
  + client_crest_chest       (referência brasão)
  + back_typography          (time/número/jogador)
  + front_team_name          (barriga + opcional stroke/risco)
  + all_over_pattern         (IA pattern + tile)
  + solid_primary_fill       (fundo cor custom sem IA)
  + art_reference_center     (arte grande central, crest_centered)
  + shorts_panel             (futuro: bermuda)
```

### 4.2 Cenários já testados → mapeamento V2

| Cenário de negócio | Template | Plugins | Chamadas IA |
|--------------------|----------|---------|-------------|
| A — Brasão peito + costas tipográficas + logo (calibrado ~98%) | `football_jersey_gad_v1` | crest + back_typo + logos + solid/primary | **0–1** (só se quiser fundo) |
| B — All-over + nome na frente + logo | idem | all_over + front_team + crest + back_typo + logos | **1** (pattern) |
| C — Só referência na frente, costas tipográficas | idem | art_center ou crest + back_typo + logos | 0–1 |
| D — Fundo cor custom sem padrão | idem | solid_primary + … | **0** |
| E — Camisa + bermuda (mockup 3D do time) | `football_kit_gad_v1` (novo) | + `shorts_panel` | 1 pattern + composição |

**Insight:** o cenário A pode ser **quase sem IA** e ainda entregar o que a estamparia precisa — a IA só entra quando há valor criativo (padrão / releitura).

### 4.3 Âncoras do gabarito GAD (fonte canônica)

Referência visual: gabarito enviado (GAD SPORT + box de brasão + TIME / 10 / NOME).

Valores devem viver em **um único módulo** (hoje estão espalhados em `jersey_ai_prompt`, `print_shop_logo_composer`, `compose_clean_stamp_mold`, docs):

| Âncora | Painel | Papel |
|--------|--------|-------|
| `brand_chest` | frente | Logo estamparia — peito direito (viewer-left) |
| `crest_chest` | frente | Brasão — peito esquerdo (viewer-right) |
| `front_team_belly` | frente | Nome do time (~diafragma/barriga), horizontal + stroke opcional |
| `back_brand` | costas | Logo estamparia acima do time |
| `back_team` | costas | Nome do time |
| `back_number` | costas | Número dominante |
| `back_player` | costas | Nome do jogador |
| ` authenticity_tag` | frente | “PRODUTO ORIGINAL” (asset estático, se desejado) |

Nenhuma dessas âncoras deve ser “pedida” ao modelo de imagem.

---

## 5. Fluxos de mídia (uploads)

### 5.1 Classificação obrigatória na UI

| Campo UI | Tipo | Uso |
|----------|------|-----|
| **Arte / brasão do cliente** | `clientCrest` ou `clientArt` | Overlay fiel ou job de releitura |
| **Referência artística / mood** | `artDirection` (opcional) | Só para Job B / cores — **nunca** mockup 3D |
| **Logo da estamparia** | `printShopLogo` | Overlay sempre |
| **Mockup 3D / foto** | `kitPreview` (opcional) | **Não** vai ao motor de produção; só preview humano ou extração de paleta |

Bloquear (ou avisar forte) upload de manequim 3D em `clientCrest` / `artDirection`.

### 5.2 Imagens dos testes atuais (papel na V2)

1. **Terceirão / ampulheta (azul)** → `artDirection` ou Job B (estilo graffiti). **Não** é brasão de peito.  
2. **Vila Forte FC (escudo)** → `clientCrest` (fidelidade 100%, overlay).  
3. **GAD SPORT** → `printShopLogo` (overlay).  
4. **Gabarito matriz** → template/anchors (não é input do usuário final; é spec do Composer).

---

## 6. Composer determinístico (coração da V2)

### 6.1 Pipeline por painel (frente)

```text
1. Canvas 60×78 @ 300 DPI
2. Fill: solid(primary) OU tile(patternPng, scale)
3. Se plugin crest: place(clientCrest) @ crest_chest (knockout só exterior)
4. Se plugin front_team: drawTTF(clubName) @ front_team_belly (+ stroke/risco)
5. Sempre (sublimação): place(printShopLogo) @ brand_chest
6. Opcional: authenticity tag
7. Export PNG
```

### 6.2 Pipeline por painel (costas)

```text
1. Canvas 60×78 — fundo limpo (primary ou branco de tipografia) 
   [padrão: SEM all-over atrás do número — legibilidade]
2. place(printShopLogo) @ back_brand
3. drawTTF(team) / drawTTF(number) / drawTTF(player) nas âncoras
4. Export PNG
```

Regra de produto: **costas limpas para tipografia** (já no `PROJECT.md`). All-over nas costas só se plugin explícito `back_pattern` (default OFF).

### 6.3 Mangas

```text
1. Canvas 53×24
2. Mesmo pattern da frente (tile / mirror / rotate 180 conforme preset)
3. Sem logos/tipografia (salvo plugin futuro)
4. Export manga_e + manga_d
```

Continuidade frente↔manga = **mesmo tile**, não “IA inventa 4 painéis coerentes”.

### 6.4 Tipografia frente (cenário B)

- Fonte larga, **baseline horizontal** (já regra do projeto).
- Posição `front_team_belly` calibrada uma vez no gabarito.
- “Risco” = stroke/outline vetorial no TTF (não IA).
- Cor: secundária/destaque ou contraste automático vs. fundo.

---

## 7. Mudanças propostas — Backend (`api/`)

### 7.1 Novos módulos (sugeridos)

| Módulo | Responsabilidade |
|--------|------------------|
| `scenarios/catalog.ts` | Templates + plugins + defaults |
| `scenarios/router.ts` | Resolve cenário a partir do payload UI |
| `composer/panel_composer.ts` | Substitui a lógica misturada de clean-stamp / ai_only |
| `composer/anchors_gad.ts` | **Única** fonte de ratios do gabarito |
| `ai/jobs/pattern_job.ts` | Chamada IA curta → seamless |
| `ai/jobs/art_job.ts` | Chamada IA curta → arte sem tipografia |
| `media/upload_classifier.ts` | Valida tipos de upload |

### 7.2 O que encolher / aposentar

| Atual | Destino V2 |
|-------|------------|
| `jersey_ai_prompt.ts` (~1900 linhas) | Quebrar em prompts de job (&lt;80 linhas) + mover ratios para `anchors_gad` |
| `reference_prompt_builder` pedindo folha 4 painéis | Só orquestra jobs criativos |
| `compose_clean_stamp_mold` como “remendo” | Vira o Composer oficial (limpo) |
| Folha IA 4 painéis como caminho feliz | Modo legado `legacy_ai_sheet` (feature flag) |
| Tipografia pela IA | Removida do caminho feliz |

### 7.3 API / payload V2 (proposta)

```json
{
  "productTemplate": "football_jersey_gad_v1",
  "plugins": {
    "printShopLogo": true,
    "clientCrest": true,
    "backTypography": true,
    "frontTeamName": true,
    "frontTeamStroke": true,
    "allOverPattern": true,
    "solidFill": false
  },
  "clientBrief": {
    "clubName": "VILA FORTE",
    "playerName": "NOME",
    "playerNumber": "10"
  },
  "brandPalette": { "primaria": "#FFFFFF", "secundaria": "#0D4A2E", "destaque": "#E8C021" },
  "patternBrief": "faixas diagonais irregulares verde e amarelo",
  "aiMode": "pattern_only"
}
```

Compat: mapear `artLayout` / `teamNamePlacement` atuais → plugins (adapter), para não quebrar a UI de uma vez.

### 7.4 Jobs / custo

- Geração **assíncrona** (fila) — request HTTP não segura 30–60s + retries.
- Cache de pattern por `(palette + patternBrief hash)` reutilizável em mangas/frente.
- Orçamento: cenário A pode custar **R$ 0 de imagem**; cenário B **1** image call.

### 7.5 Qualidade do brasão (lição gen 122)

- Knockout **somente** branco exterior conectado às bordas (não `rgb >= 235` global).
- Preferir PNG com alpha do cliente quando disponível.
- Nunca passar o brasão pelo motor “para redesenhar” quando o pedido é fidelidade.

---

## 8. Mudanças propostas — Frontend (`web/`)

### 8.1 UX de criação por cenário (wizard curto)

Em vez de um formulário flat com 15 knobs:

1. **Produto** — Camisa futebol (GAD) | Kit camisa+bermuda (em breve) | …  
2. **O que vai na frente** — Só brasão | Brasão + nome | Arte grande | All-over + brasão | …  
3. **Costas** — Tipografia padrão (sempre recomendado)  
4. **Fundo** — Cor sólida | Descrever padrão (texto) | Sem padrão  
5. **Uploads** — slots nomeados com preview e exemplos do que **não** enviar (mockup 3D)  
6. **Brief** — time / jogador / número  
7. **Gerar** — mostra custo estimado (# chamadas IA)

### 8.2 Copy / expectativa

- Remover linguagem de “a IA vai montar a camisa inteira”.
- Mostrar: “A IA cria o padrão; o sistema monta o molde de produção”.
- Preview dos 4 painéis + download ZIP (`frente`, `costas`, `manga_e`, `manga_d`).

### 8.3 Campos a destacar / renomear

| Hoje | V2 UI |
|------|--------|
| `references` genérico | “Brasão / escudo do time” + “Arte de direção (opcional)” |
| `printShopLogo` | “Logo da estamparia (obrigatória)” |
| `artLayout` | Escolha de cenário de frente |
| `teamNamePlacement` | Toggle “Nome do time na frente” |
| `patternBrief` | “Descreva o fundo/padrão” (só se all-over) |
| `moldOnly` | Esconder no caminho feliz |

---

## 9. Camisa + bermuda (mockup 3D do time)

### 9.1 O que **não** fazer

- Não enviar o mockup 3D como referência principal ao gpt-image.
- Não tentar um prompt “descubra se tem bermuda”.

### 9.2 O que fazer

1. UI: produto **Kit (camisa + bermuda)**.  
2. Template novo com painéis extras (medidas a definir com a estamparia).  
3. Mesmo pattern tile na bermuda.  
4. Brasão/logo só onde o gabarito do kit indicar.  
5. Se o time só tiver mockup 3D: fluxo “Extrair paleta / pedir arte plana” (humano ou job de vision **sem** gerar molde a partir do 3D).

---

## 10. Modelos de IA (recomendação)

Manter **gpt-image-1.5** para pattern/art jobs curtos está ok.

Benchmark paralelo (100 artes reais, métricas abaixo):

| Modelo | Por quê testar |
|--------|----------------|
| gpt-image-1.5 (atual) | Baseline criativo |
| Gemini image (se disponível na conta) | Custo/latência |
| Flux Kontext / BFL | Edição guiada por referência |
| Ideogram | Texto *se* algum dia precisar tipografia gerativa (não é caminho feliz) |

**Critério de troca:** previsibilidade e custo por arte **aprovada**, não “beleza média”.

---

## 11. Métricas de sucesso (obrigatórias antes de declarar V2 pronta)

Para cada cenário A–D (mín. 20 gerações cada):

| Métrica | Meta sugerida |
|---------|----------------|
| Taxa de aprovação visual (operador estamparia) | ≥ 90% sem retrabalho manual |
| Chamadas de image API por arte aprovada | Cenário A: 0–1; B: ≤ 1–2 |
| Regressão cruzada | Ativar cenário B **não** pode derrubar A abaixo de 90% |
| Fidelidade do brasão | Zero “buracos” em branco interno |
| Layout costas | Ordem GAD: logo → time → número → nome; número dominante |
| Logo marca | Presente frente+costas em 100% das saídas de sublimação |
| Export | 4 arquivos nomeados, dimensões corretas @ 300 DPI |

Lab: manter `node ace smoke:…` por cenário (golden images).

---

## 12. Plano de migração (fases)

### Fase 0 — Congelar o sangramento (1–3 dias)

- Parar de crescer `jersey_ai_prompt.ts`.
- Documentar cenários A/B como **plugins** (este doc).
- Feature flag `COMPOSER_V2=true` para lab.

### Fase 1 — Composer canônico sem depender da folha 4 painéis (1–2 semanas)

- Implementar `panel_composer` + `anchors_gad`.
- Caminho feliz: pattern IA **ou** solid + overlays (brasão, logos, TTF).
- Reproduzir cenário A com **0 image calls** (só uploads) e validar com a estamparia.
- Reproduzir cenário B com **1 pattern call**.

### Fase 2 — UI por cenário + adapter de payload (1 semana)

- Wizard / cards de cenário.
- Mapear knobs antigos → plugins.
- ZIP de download dos 4 painéis.

### Fase 3 — Aposentar folha IA como default (contínuo)

- `legacy_ai_sheet` só sob flag.
- Encolher prompts.
- Fila assíncrona + cache de pattern.

### Fase 4 — Kit bermuda + novos templates

- Medidas com a estamparia.
- Plugin `shorts_panel`.

---

## 13. Resposta direta às dúvidas do produto

### “Cursor jura que híbrido é o melhor; eu acho que prompt completo é o melhor. Quem tem razão?”

Os dois estão parcialmente certos e parcialmente errados:

- **Híbrido** é o caminho certo **se** a fronteira for: IA=criativo, backend=layout.  
- O híbrido **atual** falha porque as duas camadas ainda fazem layout.  
- **Prompt completo + IA faz tudo** entrega demos bonitas e sistemas frágeis (98% em 1 cenário, colapso no 2º, tokens).

### “Preciso trocar de IA?”

Não como primeiro passo. **Trocar a divisão de trabalho** rende mais que trocar o modelo. Benchmark de modelos vem depois, com jobs curtos.

### “E os cenários diversificados?”

Só escalam com **templates + plugins**, não com mais parágrafos no prompt.

### “A arte exportada precisa ser 1 arquivo por painel”

Mantido e reforçado como contrato V2 (já existe tecnicamente; a UI/processo devem tratar isso como entregável principal, não a folha junta).

---

## 14. Riscos e mitigações

| Risco | Mitigação |
|-------|-----------|
| Operadores sentirem “perda de magia” da IA | Preview claro do pattern gerado + composição; A/B interno |
| Composer local parecer “colagem” | Pattern IA de qualidade + tipografia/logo nítidos (isso é o produto da estamparia) |
| Resistência a abandonar o 98% do cenário A | Fase 1 deve **reproduzir A** com golden tests antes de desligar legado |
| Mockups 3D continuarem entrando | UI bloqueia + mensagem; classificador no backend |

---

## 15. Decisão de produto (aprovada 2026-07-11)

- [x] Concordo: IA só arte/padrão; backend monta molde sempre  
- [x] Concordo: tipografia e logos **nunca** pela IA no caminho feliz  
- [x] Concordo: UI por cenários/plugins (não superprompt)  
- [x] Cenário A pode ser sem chamada de imagem (só composição)  
- [x] Costas limpas (sem all-over atrás do número) no default  
- [x] Mockup 3D fora do motor de produção  
- [x] Próximo passo de eng: Fase 1 (Composer + cenário A/B no lab)

### Fase 1 — entregue (lab)

| Artefato | Path |
|----------|------|
| Âncoras GAD | `app/lib/composer/anchors_gad.ts` |
| Crest stamp | `app/lib/composer/crest_stamp.ts` |
| Composer | `app/lib/composer/panel_composer.ts` |
| Cenários A/B | `app/lib/scenarios/catalog.ts` |
| Pattern job (contrato + fixture) | `app/lib/ai/jobs/pattern_job.ts` |
| Lab | `node ace smoke:composer-v2 A` / `B` → `storage/postprocess-lab/v2-composer-scenario-*/` |

**Nota:** o lab B usa pattern fixture (manga da gen ou tile local) — **0 tokens**. O prompt curto do Pattern Job fica em `00-pattern-job-prompt.txt` para quando ligar a API.

**Ainda não:** wiring no `generation_pipeline` / UI wizard (Fase 2).

---

## 16. Referências internas

- `api/PROJECT.md` — regra zero e medidas  
- `api/docs/DIRETRIZES_ARTE_DINAMICA_E_MARCA.md` — all-over + logo (parcialmente alinhado; V2 endurece a fronteira)  
- `api/docs/V2-DIRETIVAS.md` — V2 antiga (IA faz folha + mockup); **este doc supersede o norte de arquitetura**  
- `api/app/lib/jersey_ai_prompt.ts` — biblioteca inchada a encolher  
- `api/app/lib/reference_prompt_builder.ts` — orquestração atual do prompt  
- `api/app/lib/compose_clean_stamp_mold.ts` — embrião do Composer  
- Labs: `storage/postprocess-lab/v14-fix-gen122/`  

---

*Documento para análise de produto/engenharia. Nenhuma mudança de código é implicada até aprovação do checklist da seção 15.*
