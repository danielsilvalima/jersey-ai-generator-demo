# Jersey AI Demo API — Diretrizes do Projeto

> **LEIA ISTO ANTES DE QUALQUER ALTERAÇÃO NO MOTOR, COMPOSITOR OU TIPOGRAFIA.**

Marca interna: **Jersey AI Demo**. Pacote npm: `jersey-ai-generator-demo-api`.

## Demo (mock IA)

Sem `OPENAI_API_KEY` e `GEMINI_API_KEY` a API **não** responde 503. Com `DEMO_MOCK_IA=true` (padrão):

1. Painéis locais via `SimulatedIaAssetsService.composeSportsPlaceholderPng` / `composeTwoPanelTextureFromPrompt`.
2. Ciclo **sports 2D** (`sports_generation_cycle`) com compositor + overlay de tipografia.
3. `catalog_composite` 3D permanece no código, mas o pipeline prefere 2D.

Login seed: `demo@demo.local` / `Demo@123456`. Chaves reais de motor não são obrigatórias.

---

---

## REGRA ZERO (INVIOLÁVEL)

**O resultado esperado do motor deste projeto é arte para MOLDE DE CAMISA DE FUTEBOL (sublimação total).**

Não é:
- layout genérico de texto;
- rótulo ou card de preview;
- arte decorativa sem padrão esportivo;
- mockup 3D como entrega principal.

É:
- **folha técnica 2D** com painéis de impressão de uniforme de futebol;
- medidas de produção (frente/costas 60×78 cm, mangas 53×24 cm);
- visual e proporções de **camisa de futebol profissional**.

**O agente/desenvolvedor NUNCA deve alegar que “não sabia” que o produto é camisa de futebol. Essa é a premissa fixa do projeto desde o início.**

---

## O que o usuário espera (produto)

1. **Frente (60×78 cm)**  
   Arte de referência/IA com **margem visível nos 4 lados** (não colada na borda). Fundo da paleta da marca.

2. **Costas (60×78 cm)** — layout padrão de futebol, sempre nesta ordem:
   - **Nome do time** em cima (menor);
   - **Número do jogador** no centro — **grande, largo, dominante** (principal elemento visual das costas);
   - **Nome do jogador** embaixo (menor que o time).

   **Molde GAD / CorelDRAW:** o PNG de costas é retangular; o operador encaixa no molde com recortes de manga nas laterais superiores. A tipografia usa **zona segura** (`BACK_TYPO_SAFE_ZONE` em `jersey_typography_style.ts`): ~18% de margem horizontal, ~8% topo, ~12% base — para não cortar time/número/jogador ao aplicar o molde.

3. **Mangas (53×24 cm)**  
   Mesma linguagem visual/cores da frente.

4. **Logo da estamparia (obrigatória na sublimação total)**  
   Upload separado da referência do cliente. Composição **local** (não vai como imagem principal ao motor OpenAI):
   - **Frente:** peito direito do jogador / mamilo direito (lado esquerdo do painel na vista frontal), logo **pequena** (~11–13% da largura). Referência do cliente na **altura do diafragma** (~43% do topo), máx. ~52% do painel.
   - **Costas:** centralizada **acima** do nome do time; bloco time/número/jogador desce ~7% quando há logo.
   - Arquivo: PNG/JPG/SVG, até 10 MB. Campo multipart: `printShopLogo`.

5. **Layout da arte (`artLayout`)**  
   - `crest_centered` (padrão): brasão/arte reduzida com margem.
   - `all_over_pattern`: padrão dinâmico full-bleed na frente + mesma linguagem nas mangas; costas limpas para tipografia.
   - `patternBrief` (texto): descrição do padrão (cores/ângulos) injetada no prompt — **não** enviar mockup 3D como referência de fundo.

6. **Nome do time (`teamNamePlacement`)**  
   - `back` (padrão): tipografia nas costas, acima do número.
   - `front`: tipografia **grande** e **horizontal** na frente (~altura do diafragma).
   - `both`: frente + costas.
   - Tipografia do time/jogador/número é sempre **baseline horizontal** (proibido texto em curva/arco).

7. **Saída**  
   PNGs 300 DPI por painel + prévia na UI. Pronto para impressão/sublimação.

---

## Arquitetura (modelo híbrido → modo atual: clean-stamp + IA)

| Camada | Responsabilidade |
|--------|------------------|
| **Motor de imagem (OpenAI/Gemini)** | Folha 4 painéis (inspiração / mangas); **não** posiciona logo da marca |
| **Backend local (clean-stamp)** | Quando há `references` + `printShopLogo`: **fundo limpo (primária)** → brasão no peito esquerdo → **logo marca no peito direito** → costas com tipografia TTF + logo acima do time; mangas podem vir do crop da IA |

Arquivo: `app/lib/compose_clean_stamp_mold.ts` (entrada via `composeSublimationMold` quando logo + referência existem).

Lab: `node ace smoke:clean-stamp [generationId]` → `storage/postprocess-lab/v09-clean-stamp-gen*/`.

> **Modo legado IA-only puro:** sem referência+logo, `composeAiOnlyMotorMold` recorta a folha da IA.
> **Modo legado local:** `JERSEY_LOCAL_PROCESSING=true` reativa overlay TTF completo / fallback local.

---

## Tipografia das costas (futebol)

- Fonte do número: **`BowlbyOneSC-Regular.ttf`** (`api/assets/fonts/`)
- Regra fixa para **todos os estilos** — sem override por streetwear/premium/etc.
- O número deve ocupar a maior área útil do painel (alvo: ~38–42% da altura do painel, dentro da zona segura).
- Time e jogador: menores, agrupados com ~1× altura de texto de respiro em relação ao número.
- Posições calibradas ao molde GAD: time ~17%, número ~48%, jogador ~78% (dentro da safe zone).

Arquivos principais:
- `app/lib/jersey_typography_style.ts` — preset de layout das costas
- `app/lib/jersey_panel_decorator.ts` — desenho time/número/jogador
- `app/lib/ttf_text_renderer.ts` — render TTF no bitmap
- `app/lib/matriz_composer.ts` — composição dos painéis
- `app/lib/print_shop_logo_composer.ts` — posição da logo da estamparia (frente/costas)
- `app/lib/panel_content_fitter.ts` — margem da frente (`BODY_PANEL_ART_INSET_RATIO`)

---

## O que NÃO fazer

- Validar resultado como “ok” se o número das costas não dominar o painel como em camisa de futebol.
- Atribuir ao usuário a culpa por “não ter passado diretriz” — a diretriz é **camisa de futebol**.
- Tratar ajuste de costas como “opcional por estilo”.
- Prometer resultado de produção sem re-renderizar após mudança no compositor (geração antiga = PNG antigo).

---

## Critério de aceite visual (costas)

Aprovado somente se:
- [ ] Número é claramente o elemento dominante (não parece rótulo).
- [ ] Ordem vertical: time → número → jogador.
- [ ] Fonte larga/block (Bowlby One SC ou equivalente carregado).
- [ ] Proporção compatível com uniforme de futebol real.

---

## Split da folha composta (5 assets)

Documentação canônica desta funcionalidade (contrato, arquivos, comando, como ajustar):

**`docs/SPLIT_FOLHA_COMPOSTA.md`**

Código: `app/lib/catalog_composite_asset_splitter.ts`. Comando: `node ace split:composite-assets {id}`.

Qualquer ajuste de recorte deve atualizar **código e esse MD juntos**.

---

## Comandos úteis

```bash
npm run dev          # API em desenvolvimento
npm run setup:fonts  # Baixar/registrar fontes TTF
node ace split:composite-assets {id}  # Recorte 3D + 4 matrizes 2D (V2/tee)
```

---

*Documento canônico: `api/PROJECT.md`. Proposta V2 (aprovada): `api/docs/PROPOSTA_V2_ARQUITETURA_MODULAR.md`. Lab Fase 1: `node ace smoke:composer-v2 A|B`.*
