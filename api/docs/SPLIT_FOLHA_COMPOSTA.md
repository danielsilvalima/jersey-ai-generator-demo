# Split da folha composta (5 assets)

> **Canônico desta funcionalidade.** Qualquer ajuste de recorte deve atualizar **este MD e** `app/lib/catalog_composite_asset_splitter.ts` juntos. Pipeline e comando Ace chamam a mesma função — não duplicar lógica.

## Objetivo

A IA dos modos `catalog_composite_v2` (camisa de futebol) e `catalog_composite_tee_v2` (camisa comum) devolve **uma folha só**. O backend recorta essa folha em 5 arquivos de trabalho:

| # | Arquivo | O que é |
|---|---------|---------|
| 1 | `mockup-3d.png` (+ `mockup.jpg`) | Coluna 3D **detectada** (não 30% fixo): mockup do boneco **de frente e de verso no mesmo arquivo** |
| 2 | `matriz-2d-frente.png` | Retângulo 2D frente (fundo transparente) |
| 3 | `matriz-2d-costas.png` | Retângulo 2D costas (fundo transparente) |
| 4 | `matriz-2d-manga-esquerda.png` | Manga esquerda 25×55 vertical (fundo transparente) |
| 5 | `matriz-2d-manga-direita.png` | Manga direita 25×55 vertical (fundo transparente) |

`arte.png` continua sendo a **folha inteira** (preview do front). `ia-resposta-bruta.png` é a fonte lossless do recorte.

## Contrato de layout da folha da IA

```text
|← coluna 3D (~45–55%) →|←           canvas 2D            →|
|  frente + verso       |  FRENTE 60×80  |  COSTAS 60×80    |
|  no mesmo frame       |  MANGA E 25×55 |  MANGA D 25×55   |
```

- Esquerda: dois atletas (frente e costas) sobre o fundo de estúdio — **um recorte, um arquivo**.
- Direita: quatro retângulos de produção. Não são desenhos de camisa.
- O prompt pede 30% / 70%, mas a IA desenha a coluna 3D **mais larga**. A costura real fica em torno de **45–55%** da largura. Recortar em 30% corta o boneco de costas e joga essa figura na manga esquerda.

## Como o mockup 3D é recortado

Não usa fração fixa. Detecta a costura vertical entre o estúdio 3D e o canvas 2D branco:

1. Normaliza a folha (`sharp.rotate()`).
2. Varre `x` de **22% a 62%** da largura.
3. Em cada coluna, calcula a razão de pixels quase-brancos no **topo ~12%** da imagem:
   - topo 3D = banner azul / cinza do estúdio → **não** branco;
   - topo 2D = canvas branco.
4. Costura (`seamX`) = primeiro `x` com uma sequência de **~14 px** cuja razão de branco no topo é **≥ 0.62**.
5. Se não achar: `seamX = 0.48 × largura`.
6. Recorta `x=0, y=0, width = seamX − 4, height = altura total` (sem inset extra). PNG opaco + JPEG (`mockup.jpg`).

`composite-split-meta.json` grava `seamX` e `mockupWidthRatio = seamX / largura`.

## Como os 4 painéis 2D são recortados

1. Busca blobs de conteúdo **somente à direita** de `seamX` (não entra na coluna 3D).
2. **Rejeita** blobs com altura **> 0.78 × altura do canvas** (figuras 3D ocupam a altura toda; painéis 2D têm rótulo e são mais baixos).
3. Os 4 maiores; classifica por centroide: cima-esq = frente, cima-dir = costas, baixo-esq = manga E, baixo-dir = manga D.
4. Se achar menos de 4 no layout 2×2: fallback geométrico (grade 2×2 **à direita de `seamX`**, não de 30%).
5. Gutter branco nas **bordas** vira alpha (flood-fill a partir da borda). Branco interno da arte não é furado.
6. Resolução nativa do recorte — a IA não entrega 300 DPI de produção.

## Arquivos no disco

Pasta: `storage/uploads/generations/{id}/`

| Arquivo | Gerar? | Notas |
|---------|--------|-------|
| `arte.png` | sim | Folha completa (UI) |
| `ia-resposta-bruta.png` / `.jpg` / `-meta.txt` | sim | Auditoria |
| `mockup-3d.png` | sim | Coluna 3D até `seamX − 4` (os dois bonecos) |
| `mockup.jpg` | sim | JPEG da mesma coluna 3D (não é mais a folha inteira) |
| `matriz-2d-*.png` | sim | 4 painéis, fundo transparente |
| `composite-split-meta.json` | sim | Caixas + `seamX` + `mockupWidthRatio` + `usedFallback` |
| `catalogo-composito.png` | **não** (V2/tee) | Duplicata de `arte.png` |
| `arte-300dpi.png` | **não** (V2/tee) | Não é 300 DPI real |

ZIP pós-aprovação: `arte.png`, `ia-resposta-bruta.jpg`, `mockup.jpg`, `mockup-3d.png`, os 4 `matriz-2d-*.png`.

## Código (fonte única)

| Peça | Path |
|------|------|
| Recorte + persistência | `app/lib/catalog_composite_asset_splitter.ts` |
| Pipeline futebol V2 / tee V2 | `app/services/generation_pipeline_service.ts` |
| ZIP | `app/controllers/art_generations_controller.ts` (`download`) |
| Comando de teste | `commands/split_composite_assets.ts` |

```bash
node ace split:composite-assets {generationId}
```

Lê `ia-resposta-bruta.png` (fallback `arte.png`) e grava os 5 arquivos **na mesma pasta da geração**.

## Quando reutilizar

Novo tipo de camisa: se o motor devolver o mesmo contrato (coluna 3D frente+verso | 4 retângulos 2D), chamar `persistCatalogCompositeSplitAssets` depois de gravar a resposta bruta.

**Não usar** em:

- legado sports / referência / molde GAD (`composeSublimationMold`)
- `catalog_composite_v1` (gabarito técnico, não são 4 retângulos limpos)

## Como ajustar

1. Alterar constantes / detecção só em `catalog_composite_asset_splitter.ts`.
2. Atualizar a tabela/contrato **neste MD** (costura, nomes, transparência, o que entra no ZIP).
3. Reexecutar `node ace split:composite-assets {id}` e conferir `mockup-3d.png` + os 4 `matriz-2d-*.png`.
4. `composite-split-meta.json` mostra `seamX`, `mockupWidthRatio` e as caixas usadas.

Constantes principais:

- `SEAM_SCAN_START_RATIO` / `SEAM_SCAN_END_RATIO` — janela de busca da costura (0.22–0.62)
- `SEAM_TOP_BAND_RATIO` — faixa do topo usada para medir branco (0.12)
- `SEAM_WHITE_RATIO` / `SEAM_RUN_PX` — limiar de branco e comprimento da sequência (~0.62 / 14 px)
- `SEAM_FALLBACK_RATIO` — costura se a detecção falhar (0.48)
- `MAX_PANEL_HEIGHT_RATIO` — rejeita blobs 3D altos demais (0.78)
- `WHITE_LUMA` / `WHITE_CHROMA` — o que conta como gutter para transparência 2D
- `MIN_PANEL_AREA_RATIO` / `MAX_PANEL_AREA_RATIO` — filtros dos blobs 2D
