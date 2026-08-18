# V1 — Resultado esperado: imagem única (mockup 3D + gabarito 2D)

> **Fonte de verdade:** código atual (`api/app`, `web/src`) + imagem modelo do dono + **prompt Gemini validado** (seção 3).  
> **Status:** implementação V1 entregue no código (`outputMode: catalog_composite_v1`).  
> **V1:** um único arquivo de saída (igual ao modelo). **V2 (futuro):** cortar em arquivos separados.

---

## 1. Resultado esperado (aprovado pelo dono)

Uma **única imagem** composta verticalmente:

| Zona | Conteúdo |
|------|----------|
| **Esquerda** | Mockup **3D fotorrealista** (pose/luz do `mockup3d.jpeg`; design da `referencia.jpeg`; logo nos pontos definidos) |
| **Direita** | Matriz **2D de sublimação** encaixada no **gabarito técnico fixo** (`gabarito.jpg` no servidor): frente, costas, mangas, gola; linhas de corte originais |

Regras:

1. Cores/padrão da **referência**.
2. Logo: peito direito do jogador (3D) + costas acima do nome do time (3D e gabarito).
3. Tipografia futebol: time → número → jogador (valores do front quando preenchidos).
4. Gabarito: preencher painéis geométricos do template fixo — não inventar outro layout de molde.
5. **V1 = 1 arquivo.** Split por peça = V2.

---

## 2. Caso de uso canônico — prompt Gemini (validado)

Este é o prompt que gerou o resultado esperado no site Gemini. O builder do backend **deve seguir estas diretrizes**, parametrizando nomes de arquivo e campos do front.

```text
CONTEXTO E PRIORIDADES: SEÇÃO ESQUERDA: MOCKUP 3D ESTRUTURA E CORPO (Entrada: mockup3d.jpeg): Use a imagem do boneco/manequim em mockup3d.jpeg como a base absoluta para a pose, iluminação, dobras de tecido e formato do corpo. Mantenha essa exata pose e perspectiva 3D fotorrealista. DESIGN E ESTAMPA (Entrada: referencia.jpeg): Transfira TODO o design visual, padrões, cores, texturas de tecido e estilo estético da camisa de referencia.jpeg para a camisa do boneco em 3D, adaptando-o fotorrealisticamente às dobras. APLICAÇÃO DE LOGOTIPO (Entrada: logo.jpeg): Aplique o logotipo de logo.jpeg de forma fotorrealista nos seguintes locais da camisa 3D: Peito Direito: Proporcional a um escudo de time. Costas: Centralizado horizontalmente, posicionado logo ACIMA do nome do time. DETALHES ADICIONAIS DE FUTEBOL (MOCKUP 3D): Adicione tipografia esportiva premium reta e horizontal nas costas: Nome do Time, Número grande (ex: 10) e Nome do Jogador, harmonizando com o design de referência. SEÇÃO DIREITA: MATRIZ DE SUBLIMAÇÃO 2D ESTRUTURA DO GABARITO (Entrada: gabarito.jpg): Utilize o gabarito técnico fornecido como a estrutura base e obrigatória para esta seção. Mantenha os painéis na mesma posição relativa: Painel Frontal (com a gola V e espaço do logo original e GAD SPORT). Painel Traseiro (com o GAD SPORT, TIME, Número 10 e NOME). Dois painéis de manga. Painel da gola (faixa superior). PREENCHIMENTO DE ARTE (Entrada: referencia.jpeg): Preencha TODOS os painéis geométricos do gabarito técnico com o design, padrões e cores da camisa de referencia.jpeg. A arte deve ser adaptada perfeitamente para preencher as formas dos painéis, simulando como a camisa seria impressa para sublimação. APLICAÇÃO DE LOGOTIPO E TEXTO (Entrada: logo.jpeg): No Gabarito do Painel Frontal: Substitua o quadrado do logo original e o logo "GAD SPORT" existente pelo logotipo de logo.jpeg, na mesma posição relativa. No Gabarito do Painel Traseiro: Mantenha o logo "GAD SPORT", o texto "TIME", o número "10" e o texto "NOME" nas mesmas posições e fontes indicadas, apenas preenchendo-os com as cores adequadas da referência. Adicione o logotipo de logo.jpeg fotorrealisticamente centralizado, logo ACIMA do texto "TIME". Mantenha a etiqueta "PRODUTO OFICIAL ORIGINAL" no painel frontal. ACABAMENTO FINAL: A imagem final deve ser uma renderização composta profissional e limpa, dividida verticalmente. A seção esquerda é o mockup fotorrealista em um fundo de estúdio neutro. A seção direita é a matriz técnica de sublimação plana, como se fosse um arquivo de produção final pronto para impressão, em um fundo neutro e com os painéis claramente definidos pelas linhas de corte originais.
```

### 2.1 Nomes de arquivo no motor (contrato)

O prompt cita nomes fixos. Na V1:

| Papel | Nome canônico enviado ao motor | Origem |
|-------|--------------------------------|--------|
| Base 3D | `mockup3d.jpeg` | Upload do usuário (`mockup3dReference`) — **renomear no backend** |
| Design | `referencia.jpeg` | Upload `references` (1º arquivo) — **renomear no backend** |
| Logo | `logo.jpeg` | Upload `printShopLogo` — **renomear no backend** |
| Gabarito | `gabarito.jpg` | **Arquivo fixo no servidor** (não sobe no front) |

Implementação sugerida no storage/prep:

- Aceitar png/jpg/jpeg/webp do usuário.
- Converter/rasterizar se preciso (`prepareReferenceImageForMotor`).
- Persistir/enviar ao provider **sempre** com filename canônico acima (FormData `filename` / part name), independente do nome original do upload.

Gabarito fixo:

- Pasta sugerida: `api/assets/gabarito/gabarito.jpg` (ou `.png` raster do molde técnico usado no teste Gemini).
- Hoje em `assets/gabarito/` existe `GAD-MATRIZ-GABARITO.pdf` — **não** serve direto como `gabarito.jpg` do prompt; na implementação V1 colocar o **JPG/PNG do gabarito** que foi usado no Gemini (o mesmo do teste que gerou o modelo).
- Backend lê o arquivo fixo a cada geração; usuário não faz upload.

### 2.2 Ordem das imagens no provider

Alinhar prompt + parts:

1. `mockup3d.jpeg`  
2. `referencia.jpeg`  
3. `logo.jpeg`  
4. `gabarito.jpg`  

(Texto do prompt depois ou intercalado conforme o provider; Gemini web usou nomes no texto — manter os mesmos filenames nas parts.)

---

## 3. Campos do front → injeção no prompt

O builder **não** deve ser só o texto estático: deve seguir o caso de uso Gemini **e** substituir/complementar com o que o usuário preencheu em `criacao-client.tsx`, quando houver valor.

| Campo front (payload) | Onde entra no prompt composto |
|----------------------|--------------------------------|
| `clientBrief.clubName` | Trocar placeholder `TIME` / “Nome do Time” no 3D e no gabarito (costas) |
| `clientBrief.playerNumber` | Trocar `10` / “Número grande” |
| `clientBrief.playerName` | Trocar `NOME` / “Nome do Jogador” |
| `clientBrief.productionNotes` | Bloco curto opcional de notas (sem contradizer layout E/D) |
| `prompt` (texto livre) | Instrução adicional de design, se não conflitar com prioridades absolutas |
| `brandPalette` | Reforço de cores (primária/secundária/destaque) alinhado à referência |
| `style` | Tom estético complementar (streetwear, premium, etc.) — sem mudar o layout composto |
| `shirtModel` | Metadado de gola/corte se útil; não redesenhar o gabarito |
| `artLayout` | `all_over_pattern` vs `crest_centered` — como preencher painéis / peito |
| `patternBrief` | Descrição do padrão injetada na seção DESIGN / PREENCHIMENTO |
| `teamNamePlacement` | `back` / `front` / `both` — onde enfatizar o nome do time (default costas, como o prompt Gemini) |
| `elementPositions` | Se costas off, ajustar tipografia 3D/gabarito com cuidado (V1: preferir sempre costas ligadas neste modo) |

**Fallbacks** (se campo vazio), espelhando o prompt validado:

- Time → `TIME`  
- Número → `10`  
- Jogador → `NOME`  

Exemplo de trecho gerado pelo builder:

```text
DETALHES ADICIONAIS DE FUTEBOL (MOCKUP 3D):
Tipografia esportiva premium reta e horizontal nas costas:
Nome do Time = "{clubName}", Número = "{playerNumber}", Nome do Jogador = "{playerName}".
...
No Gabarito do Painel Traseiro: textos "{clubName}", "{playerNumber}", "{playerName}"
nas mesmas posições do gabarito.jpg; logo.jpeg acima do nome do time.
```

Arquivo novo sugerido: `app/lib/catalog_composite_prompt_builder.ts`  
Função: `buildCatalogCompositePrompt(input)` → string final enviada ao motor.

---

## 4. O que o código faz hoje (gap)

### 4.1 Backend

- Pipeline → folha 2D / `composeSublimationMold` / painéis 300 DPI.
- Prompts **anti**-manequim/3D (`jersey_ai_prompt`, `reference_prompt_builder`, `gad_gabarito_prompt`).
- Com referência: `mockup.jpg` = placeholder 1×1.
- Logo no IA-only: **não** vai ao motor (overlay local).
- Motor aceita no máx. referência + logo; **sem** mockup3d nem gabarito fixo no ciclo.
- “Gabarito” atual = retângulos cm / PDF texto — **≠** `gabarito.jpg` do prompt Gemini.

### 4.2 Frontend

- Upload: `references` + `printShopLogo` apenas.
- **Falta:** upload `mockup3dReference`.
- Gabarito: **não** precisa de UI de upload (fixo no server).
- Preview: art / motor-raw / 4 painéis — inadequado para imagem composta única.

### 4.3 Gap resumido

| Requisito V1 | Código hoje |
|--------------|-------------|
| Prompt composto Gemini (E 3D + D gabarito) | Não existe |
| 4 imagens nomeadas (`mockup3d` / `referencia` / `logo` / `gabarito`) | Máx. 2; gabarito não lido como JPG |
| Renomear uploads para nomes do prompt | Não |
| Injetar clubName / número / jogador / etc. | Só no fluxo 2D antigo |
| 1 arquivo de saída | Mold + painéis |

---

## 5. Contrato V1 de produto

### 5.1 Entradas

| Input | Quem fornece | Obrigatório |
|-------|--------------|-------------|
| `referencia` | Front (`references`) | Sim |
| `logo` | Front (`printShopLogo`) | Sim |
| `mockup3d` | Front (novo campo multipart) | Sim |
| `gabarito.jpg` | Servidor (`assets/gabarito/...`) | Sim (fixo) |
| Campos de texto/opções | Payload front | Quando preenchidos |

### 5.2 Saída

- Um arquivo: ex. `catalogo-composito.png` (também pode popular `artPngPath` / preview principal).
- Sem split; sem `composeSublimationMold` neste modo.
- Audit bruto da resposta da IA.

### 5.3 Modo

- `outputMode: "catalog_composite_v1"` (nome final a definir).
- Default legado inalterado até a UI migrar.

---

## 6. Plano de implementação (não executar ainda)

### 6.1 Backend

1. Colocar `gabarito.jpg` (raster do teste Gemini) em `assets/gabarito/` + helper `loadFixedGabaritoImage()`.
2. Multipart `mockup3dReference` no parser/validator/storage.
3. Ao persistir/preparar para o motor, **forçar filenames**: `mockup3d.jpeg`, `referencia.jpeg`, `logo.jpeg`; gabarito já como `gabarito.jpg`.
4. `catalog_composite_prompt_builder.ts` — template = prompt da seção 2 + placeholders dos campos front.
5. Estender `ImageMotorReferenceOptions` / lista de 4 imagens ordenadas.
6. `generateCatalogCompositeFromReferences()` (OpenAI + Gemini + facade).
7. `catalog_composite_generation_cycle.ts` — sem compositor de painéis.
8. Branch no `GenerationPipelineService` + preview/download do arquivo único.

### 6.2 Frontend

1. Upload obrigatório de **mockup 3D** (além de referência + logo).
2. Enviar `outputMode: "catalog_composite_v1"`.
3. Continuar enviando `clientBrief`, `style`, `artLayout`, `patternBrief`, `teamNamePlacement`, `brandPalette`, `prompt`.
4. Preview: imagem única em destaque; esconder grade 4 painéis neste modo.
5. Copy: resultado = mockup 3D + matriz no gabarito (1 arquivo).

### 6.3 Provider

- OpenAI + Gemini; A/B com as mesmas 4 imagens + prompt builder.
- Gemini já validou o caso no site; OpenAI como default do projeto se for a chave ativa.

### 6.4 Aceite V1

- [ ] Layout E/D como o modelo  
- [ ] Pose/luz do `mockup3d` preservadas  
- [ ] Design da `referencia` no 3D e nos painéis do gabarito  
- [ ] Estrutura do `gabarito.jpg` fixo respeitada (posições relativas)  
- [ ] `logo` peito direito + acima do time (3D e gabarito)  
- [ ] Time/número/jogador = campos do front ou fallbacks TIME/10/NOME  
- [ ] Um único arquivo entregue  

### 6.5 Fora da V1

- Crop por peça / ZIP multi-arquivo  
- Upload de gabarito pelo usuário  
- Reutilizar clean-stamp / TTF local neste modo  

---

## 7. Arquivos prováveis

**API:** parser, validator, `reference_storage_service`, `image_motor_types`, `catalog_composite_prompt_builder.ts`, `catalog_composite_generation_cycle.ts`, `art_image_service`, openai/gemini services, `generation_pipeline_service`, controller, model paths, `assets/gabarito/gabarito.jpg`.

**Web:** `criacao-client.tsx`, componentes de preview, `studio-generations.ts`.

**Não alterar na V1** os prompts anti-3D da matriz antiga — fluxo paralelo.

---

## 8. Dúvidas restantes (opcionais)

1. **UI:** o modo composto **substitui** a criação atual ou fica como opção ao lado do fluxo legado?  
2. **Arquivo do gabarito:** confirmar qual JPG/PNG exato colocar em `assets/gabarito/gabarito.jpg` (o mesmo usado no teste Gemini).  
3. **Kit completo** (calção/meião): o `mockup3d` do cliente já traz isso — o prompt só “veste” a camisa; ok manter o resto do corpo do mockup base como está?

Itens já resolvidos por esta mensagem:

- Prompt canônico = seção 2.  
- Uploads usuário = referência + logo + mockup3d; gabarito fixo no server.  
- Renomear arquivos para nomes do prompt no backend.  
- Prompt do motor parametrizado com campos do front.

---

## 9. Veredito

Com este prompt + 3 uploads renomeados + `gabarito.jpg` fixo + injeção dos campos do front, o backend **pode** gerar a arte no padrão do modelo **em uma imagem só**. É um fluxo novo (`catalog_composite_v1`), não um ajuste do motor de matriz 2D atual.
