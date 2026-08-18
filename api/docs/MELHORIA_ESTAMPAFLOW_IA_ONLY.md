# Melhoria EstampaFlow IA-only

## Status (2026-07-10) — pós-processamento v05c no backend

Calibrado no molde físico GAD + lab (`scripts/postprocess_lab.mjs` → `v05c`) e **já portado** para produção:

| Peça | Onde |
|------|------|
| Detecção dos 4 retângulos brancos + crop de tinta + trim + canvas hardcoded @ 300 DPI | `app/lib/ai_only_mold.ts` (`composeAiOnlyMotorMold`) |
| Overlay local da logo (peito / costas) | `app/lib/print_shop_logo_composer.ts` |
| Em IA-only, logo **não** vai ao motor | `app/lib/reference_generation_cycle.ts` (`logoHandledLocally`) |
| Entrada do pipeline | `matriz_composer.ts` → `composeAiOnlyMotorMold` quando `isAiOnlyJerseyArt()` |
| Lab / referência visual | `storage/postprocess-lab/v05c/` |
| Smoke do path real | `node ace smoke:ai-only-mold` → `storage/postprocess-lab/backend-v05c-smoke/` |

Parâmetros v05c (idênticos ao molde medido):

- frente arte: maxW `0.55`, maxH `0.42`, **topY `0.38`**
- costas arte: maxW `0.44`, maxH `0.629`, **topY `0.182`**, **stretchY** (TIME→NOME até ~0.811)
- manga arte: maxW `0.82`, maxH `0.70`
- logo frente: maxW `0.13`, âncora `(0.264, 0.264)`
- logo costas: maxW `0.13`, Y `0.092` (centrada); gap logo→TIME ≈ `0.041`
- fundo do painel: `palette.primaria`

Painéis finais: `60×78 cm` / `53×24 cm` @ `PRINT_DPI` (300) ≈ `7087×9213` / `6260×2835`.

## Objetivo

Este documento registra uma proposta de melhoria baseada no codigo atual do backend e do frontend do EstampaFlow. O foco e aproximar a saida do resultado esperado: uma folha 2D com quatro retangulos de arte para posterior aplicacao em molde, sem dependencia do modelo para posicionar logos com precisao.

O problema observado no ultimo teste nao parece ser apenas de prompt. O fluxo atual mistura duas responsabilidades diferentes:

- a IA cria a arte visual dos quatro paineis;
- a IA tambem tenta posicionar a logo da estamparia a partir de uma segunda imagem de referencia.

Essa segunda parte e fraca para producao, porque posicionamento de logo exige coordenada, escala e repetibilidade. O modelo pode ignorar a logo, redesenhar, aumentar demais ou interpretar a imagem anexada como parte do layout.

## Fluxo atual pelo codigo

### Frontend

Arquivo principal:

- `web/src/app/(app)/criacao/criacao-client.tsx`

Na tela de criacao existem dois uploads distintos:

- `references`: imagens de referencia da arte do cliente;
- `printShopLogo`: logo da estamparia.

Quando ha arquivos, o front envia multipart:

- `payload`: JSON com prompt, estilo, modelo, paleta, brief, posicao da referencia, paineis e modo de producao;
- `references`: um ou mais arquivos de referencia;
- `printShopLogo`: um arquivo opcional de logo.

O front esta tecnicamente separando referencia e logo, mas a UX favorece erro humano: a area de referencia e maior, aceita drag-and-drop e aceita os mesmos tipos de imagem da logo. Assim, uma logo pode facilmente ser enviada como referencia principal.

### Backend

Arquivos principais:

- `app/controllers/art_generations_controller.ts`
- `app/lib/generation_request_parser.ts`
- `app/services/generation_pipeline_service.ts`
- `app/lib/reference_generation_cycle.ts`
- `app/services/openai_image_service.ts`
- `app/lib/ai_only_mold.ts`
- `app/lib/print_shop_logo_composer.ts`
- `app/lib/jersey_ai_prompt.ts`
- `app/lib/image_motor_config.ts`

O parser separa os arquivos corretamente:

- `referenceFiles = request.files('references', ...)`
- `printShopLogoFile = request.files('printShopLogo', ...)`

Depois, `GenerationPipelineService.process()` envia `referenceRasters[0]` e `printShopLogoRaster` para `runReferenceGenerationCycle()`.

Com `JERSEY_LOCAL_PROCESSING=false`, o codigo entra em modo IA-only:

- `isAiOnlyJerseyArt()` retorna `true`;
- `runAiSublimationCycle()` chama o motor de imagem;
- a resposta da IA vira a base da arte e da matriz;
- `composeAiOnlyMotorMold()` detecta os 4 retângulos brancos, extrai tinta colorida, monta canvas hardcoded na cor primária e aplica logo local nos painéis frente/costas.

Contrato atual de `app/lib/ai_only_mold.ts` (pós v03):

- folha bruta / preview: bytes da API (auditoria);
- painéis finais: canvas físico @ 300 DPI + arte redimensionada + logo overlay;
- logo da estamparia: **não** enviada ao motor em IA-only; overlay local após o compose.

O problema antigo (logo só no prompt do motor + crop sem escala de impressão) fica resolvido nesse path; validar com uma geração nova na UI.

## Causa provavel do problema da logo

### Logo no peito nao aparece

No OpenAI, `openai_image_service.ts` usa `images/edits` com duas imagens:

- `image[] = reference.png`
- `image[] = print-shop-logo.png`

O prompt tenta explicar que a segunda imagem e a logo da estamparia, mas isso continua sendo interpretacao do modelo. O `gpt-image-1.5` pode priorizar a referencia principal, ignorar a segunda imagem ou fundir as duas de forma inconsistente.

Quando a imagem de referencia contem um layout inteiro, o modelo tende a copiar o conjunto visual, nao a extrair somente o elemento desejado. Isso compete diretamente com a instrucao de posicionar a logo no peito.

### Logo das costas grande demais

O prompt pede logo pequena, mas o tamanho real fica a cargo do modelo. Mesmo existindo constantes locais para dimensao, elas so viram texto no prompt quando a logo e delegada para a IA.

Hoje existem constantes como:

- `PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO = 0.09`
- `PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO = 0.11`

Mas no modo IA-only a logo da folha bruta nao e desenhada por essas constantes. Elas so sao deterministicas quando o overlay local e usado.

## Problema com os prompts atuais

O arquivo `app/lib/jersey_ai_prompt.ts` tenta evitar manequim e mockup com muitas negacoes. Mesmo assim, ele ainda cita repetidamente termos que podem induzir o modelo:

- shirt;
- t-shirt;
- football jersey;
- garment;
- mannequin;
- mockup;
- product render;
- clothing.

Em modelos de imagem, listas longas de proibicoes podem funcionar pior do que uma descricao positiva e curta do formato desejado. O modelo pode captar os conceitos citados, mesmo acompanhados de "not" ou "do not".

Para o objetivo atual, o prompt deveria reduzir ao minimo termos de roupa/produto e descrever a entrega como arquivo grafico 2D de producao:

- flat 2D textile production sheet;
- four separated rectangles;
- black canvas;
- front rectangle;
- back rectangle;
- two horizontal sleeve strips;
- no product photo;
- no human figure;
- no 3D presentation.

## Proposta de melhoria

### 1. Separar responsabilidades

A IA deve gerar somente a base criativa:

- fundo dos quatro retangulos;
- arte principal da frente;
- tipografia das costas, se continuar no modo IA-only;
- graficos das mangas.

A logo da estamparia nao deve mais depender da IA. Ela deve ser aplicada pelo backend apos o recorte dos paineis.

Fluxo recomendado:

```text
frontend
  -> payload + references + printShopLogo
backend
  -> prepara referencia principal
  -> envia somente referencia principal ao motor
  -> motor gera folha 2D com quatro retangulos, sem logo da estamparia
  -> backend salva ia-resposta-bruta.png para auditoria
  -> backend recorta os quatro paineis
  -> backend aplica printShopLogo localmente na frente e costas
  -> backend salva matriz/painel final com logo deterministica
```

### 2. Nao enviar `printShopLogoPng` ao motor

Em `runAiSublimationCycle()`, a chamada atual e:

```ts
artImage.generateMockupFromReference(referencePng, visualPrompt, palette, {
  printShopLogoPng: input.printShopLogoPng,
})
```

Recomendacao:

- nao anexar `printShopLogoPng` ao motor em modo IA-only;
- remover do prompt visual qualquer instrucao que diga "second attached image";
- manter a logo apenas como entrada do pos-processamento.

Isso reduz ambiguidade para o modelo e evita que a logo seja redesenhada, aumentada ou ignorada.

### 3. Aplicar logo localmente no IA-only

`app/lib/print_shop_logo_composer.ts` ja possui a base necessaria:

- `preparePrintShopLogoBitmap()`
- `overlayPrintShopLogoOnBodyPanel()`
- `applyPrintShopLogoToPanelPng()`

O ponto recomendado de integracao e `app/lib/ai_only_mold.ts`.

Hoje `composeAiOnlyMotorMold()` apenas faz:

- extrai os quatro paineis;
- converte cada recorte em PNG;
- adiciona em `panelPrintPngs`.

Recomendacao:

- aceitar `options.printShopLogoPng`;
- quando o painel for `painel_frente`, aplicar `applyPrintShopLogoToPanelPng(panelBuffer, 'front', logo)`;
- quando o painel for `painel_costas`, aplicar `applyPrintShopLogoToPanelPng(panelBuffer, 'back', logo)`;
- manter mangas sem logo.

Esse ajuste torna a logo deterministica sem reativar todo o pipeline local legado.

### 4. Diminuir logo das costas

Valor atual:

```ts
export const PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO = 0.09
```

Recomendacao inicial:

```ts
export const PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO = 0.06
```

Motivo:

- 9% da largura do painel ainda fica visualmente grande quando posicionado acima do time;
- 6% tende a funcionar melhor como assinatura da estamparia;
- a logo deve ser secundaria em relacao ao time, numero e nome.

Para a frente, manter inicialmente:

```ts
export const PRINT_SHOP_LOGO_FRONT_MAX_WIDTH_RATIO = 0.11
```

Se o peito ainda ficar grande no teste visual, reduzir para `0.095`.

### 5. Ajustar preview final

Hoje, em IA-only, `composeAiOnlyMotorMold()` retorna:

```ts
previewPng: motorPng
```

Isso preserva a resposta bruta da IA como `matriz.png`. Para auditoria, isso e bom. Para operacao, pode confundir, porque o usuario espera ver o resultado final depois do backend.

Recomendacao:

- manter `ia-resposta-bruta.png` como auditoria;
- fazer `matriz.png` representar o resultado final pos-backend;
- se a logo for aplicada localmente nos paineis, a preview deve refletir isso.

Ha duas opcoes:

1. simples: manter `matriz.png` bruta e confiar nas previews individuais dos paineis;
2. ideal: montar uma preview final compacta com os quatro paineis ja pos-processados.

Recomendacao pratica: implementar primeiro a opcao 1 para corrigir o pacote final e, depois, evoluir para a opcao 2.

## Revisao recomendada dos prompts

### Direcao geral

Trocar prompts longos baseados em negacao por prompts positivos, curtos e repetidos nos pontos certos.

Evitar, sempre que possivel, termos como:

- football;
- soccer;
- jersey;
- shirt;
- t-shirt;
- garment;
- clothing;
- mannequin;
- mockup.

Quando for inevitavel bloquear erro, usar uma frase curta:

```text
No product photo, no human figure, no 3D presentation.
```

### Prompt base sugerido

```text
Create a flat 2D textile production sheet.

The image must contain one black background canvas and exactly four separated rectangular print panels.

Panel A: large vertical front artwork rectangle.
Panel B: large vertical back artwork rectangle.
Panel C: horizontal left sleeve strip.
Panel D: horizontal right sleeve strip.

All panels are flat rectangles with sharp corners, no perspective, no shadows and no depth.

Use the attached reference only as visual content inspiration. Do not copy its full layout, border, whitespace or original placement.

Panel A must contain the main reference illustration, scaled down with visible empty background margin on all four sides.

Panel B must contain only a centered text stack: team name at top, large dominant player number in the middle, player name below.

Panels C and D must contain only complementary decorative graphics based on the same visual language and color palette.

Do not place the print shop logo. It will be applied later by the backend.

No product photo, no human figure, no 3D presentation.
```

### Prompt quando houver logo da estamparia

Nao informar a logo ao motor como imagem anexada. Apenas registrar no prompt tecnico interno, se necessario:

```text
The print shop logo is handled by backend post-processing and must not be generated by the image model.
```

### Prompt para costas

Manter a ideia de tipografia esportiva sem precisar citar esporte:

```text
Back panel text hierarchy:
team name small at the top,
player number very large and dominant in the center,
player name smaller below the number.

Use bold block lettering. Keep the text centered and inside the safe area.
```

## Motor/modelo

O arquivo `app/lib/image_motor_config.ts` escolhe o motor nesta ordem:

```text
OpenAI -> Gemini -> Ideogram
```

Como ha `OPENAI_API_KEY`, o backend usa OpenAI mesmo que Gemini ou Ideogram estejam configurados.

Recomendacao:

- adicionar `IMAGE_MOTOR_PROVIDER=openai|gemini|ideogram`;
- usar o provider explicito antes da ordem automatica;
- manter a ordem automatica apenas como fallback.

Sobre `gpt-image-1.5`:

- pode gerar arte boa;
- nao deve ser responsavel por posicionamento exato de logo;
- tende a ser sensivel a termos de produto/roupa quando o prompt cita esses conceitos varias vezes.

Para este projeto, a melhoria mais importante nao e trocar imediatamente de modelo, mas diminuir a carga de precisao exigida do modelo. O motor deve criar arte. O backend deve garantir geometria, logo, escala e exportacao.

## Ajustes recomendados no frontend

O frontend ja envia `printShopLogo` separado, mas a UX pode induzir erro. Melhorias recomendadas:

- renomear a aba para "Referencia e logo";
- separar em dois cards fortes: "Arte de referencia" e "Logo da estamparia";
- dar uma drop zone propria para a logo;
- na area de referencia, avisar: "Nao envie aqui a logo da estamparia";
- mostrar na aba de geracao um resumo: referencias, posicao e logo selecionada;
- adicionar botao "Mover para logo da estamparia" em itens de referencia;
- detectar nomes como `logo`, `marca`, `estamparia`, `grafica` e sugerir mover para o campo correto.

Essas mudancas nao substituem o ajuste do backend, mas reduzem entradas erradas.

## Plano de implementacao

### Fase 1 - Corrigir logo de forma deterministica

1. Parar de enviar `printShopLogoPng` para o motor em modo IA-only.
2. Remover do prompt visual a ideia de "second attached image".
3. Aplicar `printShopLogoPng` localmente em `composeAiOnlyMotorMold()`.
4. Reduzir `PRINT_SHOP_LOGO_BACK_MAX_WIDTH_RATIO` para `0.06`.
5. Gerar novo teste com a mesma referencia.

Resultado esperado:

- logo sempre aparece no peito direito;
- logo das costas fica menor;
- mangas continuam sem logo;
- pacote final dos paineis fica confiavel.

### Fase 2 - Revisar prompts do motor

1. Reescrever `buildMasterImageRules()` para linguagem positiva e curta.
2. Remover repeticoes de termos que induzem produto/roupa.
3. Substituir "football jersey" e termos similares por "textile production sheet", "front rectangle", "back rectangle" e "sleeve strip".
4. Separar prompt operacional da IA e prompt tecnico exibido para auditoria.
5. Testar com `OPENAI_IMAGE_QUALITY=high` em pelo menos uma geracao comparativa.

Resultado esperado:

- menos risco de manequim/3D;
- maior consistencia na folha 2D;
- prompt mais facil de manter.

### Fase 3 - Configurar escolha explicita de motor

1. Criar `IMAGE_MOTOR_PROVIDER`.
2. Validar provider configurado contra `openai`, `gemini`, `ideogram`.
3. Usar provider explicito quando definido.
4. Manter fallback automatico se a variavel estiver ausente.

Resultado esperado:

- testes mais previsiveis entre modelos;
- sem precisar comentar/descomentar chaves no `.env`;
- comparacao mais rapida entre OpenAI, Gemini e Ideogram.

### Fase 4 - Melhorar preview final

1. Manter `ia-resposta-bruta.png` como auditoria imutavel.
2. Fazer `matriz.png` representar a arte final pos-backend.
3. Se necessario, montar preview compacta a partir dos paineis ja com logo local.

Resultado esperado:

- a tela mostra claramente o que sera exportado;
- a resposta bruta continua disponivel para debug;
- usuario nao confunde saida da IA com pacote final.

## Conclusao

A melhoria principal e transformar o fluxo IA-only em um fluxo hibrido controlado:

- IA para criacao visual dos retangulos;
- backend para regras de producao;
- overlay local para logo;
- prompt neutro para evitar manequim e mockup;
- escolha explicita de motor para testes.

Essa abordagem reduz a dependencia do `gpt-image-1.5` em tarefas que ele nao executa bem, como posicionamento exato de marca, e preserva a parte em que o modelo e mais util: gerar a arte base.
