# Plano V2 — assets extras no mockup 3D

> Status: implementação em andamento (demanda = Fases 1–5)  
> Fonte de verdade: código atual de `api/` e `web/`  
> Escopo confirmado: camisa de futebol e camisa normal; editor visual; assets extras somente no mockup 3D; modos atuais preservados

## 1. Objetivo

Atender pedidos em que, além da referência principal e do mockup, o cliente envia elementos adicionais — patrocinadores, mascotes, escudos secundários ou artes avulsas — e informa onde eles devem aparecer na camisa.

A solução deve:

- funcionar em camisa de futebol e camisa normal;
- aceitar geração com mockup enviado ou sem mockup enviado;
- permitir posicionar, redimensionar, rotacionar e ordenar cada asset;
- aplicar os extras somente no mockup 3D;
- não modificar os retângulos/painéis 2D nem os arquivos de produção;
- preservar integralmente os fluxos simples já validados;
- permitir reabrir, regenerar e tentar novamente sem reenvio dos arquivos;
- suportar mais de um motor de imagem sem acoplar o domínio a um provedor.

## 2. Decisões já tomadas

1. A funcionalidade será apresentada como V2 do produto, mas terá modos internos novos.
2. Os modos atuais não serão alterados:
   - `catalog_composite_v2`;
   - `catalog_composite_tee_v2`.
3. Os novos modos internos propostos são:
   - `catalog_composite_v3` para futebol;
   - `catalog_composite_tee_v3` para camisa normal.
4. Os modos V3 somente serão selecionados quando a geração possuir `extraAssets`.
5. Sem assets extras, o payload e o pipeline permanecem exatamente no V2 atual.
6. Assets extras aparecem apenas no mockup 3D. A região 2D deve permanecer byte a byte igual à saída base.
7. O posicionamento será feito por editor visual, não apenas por texto ou presets.

## 2.1 Escopo da demanda vs. evolução posterior

**O plano das Fases 1–5 é suficiente para atender a demanda.** Não falta funcionalidade de produto no primeiro release.

A demanda (o que o usuário vê e o que o sistema precisa fazer) é:

| Requisito | Fase | Entra no primeiro release? |
|---|---|---|
| Camisa de futebol e camisa normal | 1–3 | Sim |
| Editor visual (arrastar, redimensionar, rotacionar, face) | 2 | Sim |
| Extras só no mockup 3D; retângulos 2D intactos | 3 | Sim |
| Preservar V2 atual quando não há extras (1 chamada OpenAI) | 3 | Sim |
| Com extras: 2 chamadas OpenAI (catálogo + edição 3D) | 3 | Sim |
| Persistência, reopen, regenerate sem re-upload | 1 | Sim |
| Retry do 2º passe sem repetir o 1º | 4 | Sim |
| Gerar com ou sem mockup 3D enviado | 5 | Sim |

**Fora da demanda** (não bloqueia o aceite da feature):

| Item | Fase | Por que ficou depois |
|---|---|---|
| Gemini no 2º passe | 6 | OpenAI cobre o primeiro release. Troca de provedor é configuração, não requisito. |
| Gerar 3D e 2D como artefatos separados no motor | 7 | Evolução **interna** de robustez. O splitter atual (`catalog_composite_asset_splitter.ts`) já recorta `mockup-3d.png` e os 4 painéis 2D. O 2º passe edita só o 3D e cola de volta. A Fase 7 só elimina o recorte ~30/70 quando a IA desenhar a divisão torta. **Não adiciona tela, editor nem tipo de asset.** |
| OCR / embeddings de logo | — | Qualidade extra. O fallback local com o PNG original já cobre logo deformado. |

Se uma geração com extras falhar o recorte 3D/2D, o QualityGate devolve o resultado da chamada 1 (V2 sem extras naquela geração). Isso é risco conhecido do primeiro release, não um buraco no escopo. A Fase 7 reduz esse risco; não é pré-requisito para entregar a feature.

## 3. Estado real do código

### 3.1 Entrada e persistência

O fluxo começa em:

- `web/src/app/(app)/criacao/criacao-client.tsx`;
- `api/app/lib/generation_request_parser.ts`;
- `api/app/validators/art_generation.ts`;
- `api/app/controllers/art_generations_controller.ts`.

O frontend envia multipart com:

- `payload`: JSON com briefing e configurações;
- `references[]`: referências de design;
- `printShopLogo`: logo legado;
- `mockup3dReference`: mockup enviado.

O backend persiste os arquivos em `storage/uploads/generations/{id}` por meio de `ReferenceStorageService`.

Hoje `StoredReference` contém apenas:

```ts
type StoredReference = {
  filename: string
  relativePath: string
  mime: string
}
```

Não existem metadados por arquivo para tipo, face, posição, escala, rotação ou ordem.

### 3.2 Fluxos atuais

`GenerationPipelineService.process()` escolhe entre:

- `catalog_composite_v1`;
- `catalog_composite_v2`;
- `catalog_composite_tee_v2`;
- fluxo de referência legado;
- fluxo esportivo;
- estampa de peito.

Os modos compostos atuais recebem quatro papéis fixos:

1. mockup 3D;
2. logo fixa GAD;
3. referência principal;
4. gabarito V1 ou fundo por gola V2.

Em `openai_image_service.ts`, o formulário V2 adiciona exatamente quatro `image[]`. Em `gemini_image_service.ts`, o payload V2 adiciona exatamente quatro partes de imagem.

Esse é um limite da implementação atual, não uma premissa permanente dos provedores.

### 3.3 Referências adicionais já são ignoradas

O parser e o frontend aceitam múltiplos `references[]`, mas os ciclos compostos usam apenas `referenceRasters[0]`.

Portanto, enviar patrocinador ou mascote como segunda referência não resolve o problema: o arquivo é armazenado, mas não participa da geração composta.

### 3.4 Resultado monolítico

Os ciclos:

- `catalog_composite_generation_cycle_v2.ts`;
- `catalog_composite_generation_cycle_tee_v2.ts`;

recebem uma única imagem do motor e a salvam como PNG/JPEG. A própria IA desenha, na mesma resposta:

- o mockup 3D;
- a grade/retângulos 2D;
- o fundo e os elementos de apresentação.

Não existe hoje uma região 3D independente ou um compositor local do catálogo.

### 3.5 Motores

`resolveActiveImageMotor()` escolhe a primeira chave disponível:

```text
OpenAI -> Gemini -> Ideogram
```

Isso não é fallback operacional. Se OpenAI estiver configurada e falhar, Gemini não é tentado automaticamente.

Capacidades utilizadas pelo código:

- OpenAI:
  - `/images/generations`;
  - `/images/edits`;
  - múltiplas imagens no multipart;
  - `input_fidelity` quando suportado;
  - saída única por chamada.
- Gemini:
  - `generateContent`;
  - imagens inline em base64;
  - múltiplas referências;
  - resolução configurável;
  - saída única por chamada.
- Ideogram:
  - geração e referências de estilo;
  - não implementa os modos compostos atuais.

### 3.6 Frontend

`criacao-client.tsx` concentra aproximadamente duas mil linhas e mantém todo o estado em `useState`.

Hoje existem três famílias de upload:

- referência principal;
- logo da estamparia;
- mockup 3D.

Não existe:

- cadastro semântico de patrocinador/mascote;
- editor de camadas;
- coordenadas normalizadas;
- visualização dos uploads persistidos ao reabrir uma geração;
- alteração de placement no regenerate.

### 3.7 Regeneração

`POST /generations/:id/regenerate`:

- cria uma nova linha;
- copia briefing e configurações;
- clona referências, logo e mockup;
- executa o pipeline novamente.

Isso é uma boa base para os extras, desde que arquivos e metadados também sejam clonados.

Há uma fragilidade independente desta feature: `productionMode` não é persistido e é inferido durante regenerate. A V3 deve persistir `productType` e `productionMode` explicitamente.

## 4. Por que não enviar simplesmente mais imagens

Adicionar patrocinadores diretamente à mesma chamada monolítica traz problemas:

- logos e textos podem ser redesenhados;
- posição e tamanho são probabilísticos;
- mais referências competem pela atenção do modelo;
- uma falha exige repetir toda a geração;
- custo e latência crescem;
- a IA pode alterar também os painéis 2D;
- o comportamento muda para casos simples já aprovados.

Uma prancha única com vários assets reduz o número de inputs, mas também reduz a resolução de cada elemento e aumenta o risco de mistura entre logos.

Múltiplas chamadas são úteis somente quando cada chamada tem uma responsabilidade clara e um artefato persistido.

## 5. Arquitetura recomendada

### 5.1 Visão geral

```mermaid
flowchart LR
  form[Editor visual] --> ingest[Ingestão e normalização]
  ingest --> base[BaseCompositePass]
  base --> split[Separar região 3D e região 2D]
  ingest --> guide[PlacementGuide e AssetAtlas]
  split --> assetPass[MockupAssetPass]
  guide --> assetPass
  assetPass --> gate[QualityGate]
  gate --> recompose[Recomposição local]
  split --> recompose
  recompose --> result[Catálogo final]
```

### 5.2 BaseCompositePass

Executa o pipeline composto já validado, sem assets extras.

Responsabilidades:

- produzir o catálogo base;
- manter as regras atuais de futebol ou camisa normal;
- manter logo GAD e fundo;
- produzir a mesma região 2D já entregue pelo V2.

O V3 não deve reimplementar esse comportamento no primeiro rollout. Deve chamá-lo como uma etapa versionada.

### 5.3 Separação de regiões

Antes do segundo passe:

1. abrir a imagem base;
2. calcular a região 3D conforme o layout V2;
3. copiar a região 2D original para um buffer imutável;
4. guardar checksum SHA-256 da região 2D;
5. executar edição somente sobre a região 3D.

O prompt atual solicita aproximadamente 30% para o 3D e 70% para o 2D. Como a divisão é produzida pela IA, ela pode variar.

O primeiro release **não recorta a folha na mão**. Reutiliza o splitter já existente (`persistCatalogCompositeSplitAssets`), que grava:

- `mockup-3d.png` — coluna esquerda (~30%), frente+verso no mesmo arquivo;
- `matriz-2d-*.png` — quatro painéis, arquivos separados.

O MockupAssetPass edita **somente** `mockup-3d.png`. Os quatro PNGs 2D não são enviados ao motor nem sobrescritos. A folha `arte.png` é recomposta colando o 3D editado na caixa `meta.boxes.mockup3d`.

Se o splitter/meta estiver ausente ou a caixa 3D for inválida, o segundo passe não roda e permanece o resultado da chamada 1.

**Fase 7 (fora da demanda):** gerar 3D e 2D em chamadas/artefatos separados no motor, para não depender do recorte ~30/70. Melhora previsibilidade; não muda o contrato da feature.

### 5.4 PlacementGuide

Imagem auxiliar gerada localmente pelo backend.

Conteúdo:

- cópia da região 3D;
- bounding box e identificador de cada asset;
- marca da face selecionada;
- ordem de camada;
- asset aplicado de forma plana no local definido pelo editor.

Essa guia comunica ao motor a posição exata sem depender apenas de linguagem natural.

### 5.5 AssetAtlas

Prancha criada localmente apenas para transportar os assets ao motor.

Cada célula deve conter:

- asset em alta resolução;
- identificador visual curto (`A1`, `A2`...);
- fundo transparente ou neutro;
- margem suficiente para evitar mistura.

O atlas não substitui os arquivos originais. Ele é apenas entrada do motor.

Quantidade recomendada no primeiro rollout:

- máximo de 8 assets por geração;
- máximo de 10 MB por arquivo;
- máximo de 40 MB no conjunto após ajuste do bodyparser;
- PNG/JPG/WEBP;
- SVG somente após rasterização segura;
- PDF não aceito para asset extra.

Se o limite visual do atlas for ultrapassado, dividir por face ou em lotes, nunca reduzir indefinidamente os elementos.

### 5.6 MockupAssetPass

Entradas mínimas:

1. região 3D base;
2. PlacementGuide;
3. AssetAtlas.

Prompt estruturado:

- alterar somente a vestimenta dos modelos;
- usar cada asset pelo identificador;
- respeitar face, posição, escala e rotação da guia;
- integrar perspectiva, dobras, luz e oclusão;
- não redesenhar texto ou símbolo;
- não alterar pessoas, pose, fundo, gola ou branding existente;
- não criar assets não solicitados.

O passe retorna apenas a região 3D editada.

### 5.7 Recomposição local

O backend cria a saída final:

```text
região 3D editada + região 2D original
```

A região 2D nunca é enviada ao segundo passe como área editável.

O QualityGate deve comparar o checksum da região 2D antes e depois da recomposição. Qualquer diferença reprova a etapa.

## 6. Estratégia de fidelidade

Nenhum motor generativo garante reprodução perfeita de logotipo ou texto pequeno.

A V3 deve usar abordagem híbrida:

1. a IA integra o elemento ao tecido, criando perspectiva, dobra, sombra e oclusão;
2. o backend avalia a presença do asset;
3. quando a fidelidade ficar abaixo do aceitável, usar fallback local com o arquivo original;
4. preservar sempre o original no storage.

### 6.1 Fallback local

O fallback aplica:

- posição normalizada;
- escala;
- rotação;
- opacidade;
- máscara de roupa quando disponível;
- blend configurável;
- sombra leve opcional.

Ele não terá a mesma integração física da IA, mas garante que o patrocinador ou mascote apareça sem deformação.

### 6.2 QualityGate inicial

O primeiro rollout deve validar:

- dimensões e formato da resposta;
- região 2D intacta;
- quantidade esperada de assets;
- ausência de alteração estrutural relevante no mockup;
- arquivo final legível.

Validação de similaridade por asset pode começar com:

- comparação perceptual simples;
- detecção por template em múltiplas escalas;
- revisão visual obrigatória antes de aprovação.

OCR e embeddings podem ser adicionados depois, principalmente para patrocinadores com texto.

## 7. Fluxo com e sem mockup enviado

### 7.1 Com mockup enviado

1. normalizar o upload;
2. mostrar esse mockup como base do editor;
3. salvar coordenadas normalizadas;
4. executar BaseCompositePass;
5. aplicar MockupAssetPass.

### 7.2 Sem mockup enviado

O editor deve usar uma guia canônica por produto:

- futebol: frente e costas de uniforme;
- camisa normal: frente e costas de camiseta;
- mangas como superfícies selecionáveis.

O pipeline adiciona uma etapa `MockupBasePass`:

1. gerar ou selecionar um mockup canônico compatível com produto e gola;
2. manter pose e faces estáveis;
3. usar o resultado como base do editor lógico;
4. executar as demais etapas.

Para reduzir variabilidade, a primeira versão deve preferir templates canônicos versionados no servidor. Geração livre de pose deve ser uma opção futura, não o padrão.

## 8. Modelo de dados

### 8.1 Novas colunas

Adicionar a `art_generations`:

- `extra_assets` JSON nullable;
- `product_type` string nullable;
- `production_mode` string nullable;
- `pipeline_version` string nullable.

Não remover:

- `reference_files`;
- `print_shop_logo_file`;
- `mockup3d_reference_file`;
- `element_positions`.

As colunas atuais continuam sendo a fonte dos modos legados.

### 8.2 Documento versionado

```ts
type ExtraAssetsDocumentV1 = {
  schemaVersion: 1
  editorVersion: 'mockup-assets-v1'
  coordinateSpace: {
    width: number
    height: number
  }
  assets: MockupAssetV1[]
}

type MockupAssetV1 = {
  id: string
  clientUploadKey: string
  kind: 'sponsor' | 'mascot' | 'crest' | 'patch' | 'custom'
  file: {
    filename: string
    relativePath: string
    mime: string
    sha256: string
    width: number
    height: number
  }
  placement: {
    face: 'front' | 'back' | 'sleeve_l' | 'sleeve_r'
    xRatio: number
    yRatio: number
    widthRatio: number
    heightRatio: number
    rotationDeg: number
  }
  zIndex: number
  opacity: number
  instruction?: string
  usage: 'mockup3d'
}
```

Regras:

- ratios entre 0 e 1;
- rotação entre -180 e 180;
- opacidade entre 0.1 e 1;
- `zIndex` único ou ordenável;
- instrução com no máximo 500 caracteres;
- IDs estáveis durante regenerate.

### 8.3 Etapas persistidas

Criar tabela `art_generation_steps`:

```ts
type GenerationStepKey =
  | 'ingest_assets'
  | 'base_composite'
  | 'split_regions'
  | 'mockup_asset_pass'
  | 'quality_gate'
  | 'recompose'

type GenerationStepStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'skipped'
```

Campos:

- `generation_id`;
- `step_key`;
- `status`;
- `input_hash`;
- `output_path`;
- `provider`;
- `model`;
- `attempts`;
- `duration_ms`;
- `error_code`;
- `metadata` JSON;
- timestamps.

Isso permite repetir apenas o segundo passe após:

- falta de créditos;
- timeout;
- resposta inválida;
- reprovação do QualityGate.

## 9. Contrato HTTP

### 9.1 Criação

`POST /api/v1/studio/generations`

Multipart:

- `payload`: JSON;
- campos atuais mantidos;
- `extraAssetFiles[]`: arquivos extras.

No payload:

```json
{
  "pipelineVersion": "mockup-assets-v1",
  "extraAssets": {
    "schemaVersion": 1,
    "editorVersion": "mockup-assets-v1",
    "coordinateSpace": { "width": 1000, "height": 1000 },
    "assets": []
  }
}
```

Durante o upload, `file.relativePath`, hash e dimensões são definidos pelo backend, nunca aceitos do cliente.

`clientUploadKey` correlaciona metadados e arquivo.

### 9.2 Regenerate

Manter:

`POST /api/v1/studio/generations/:id/regenerate`

Comportamento:

- sem body: clona briefing, referências, mockup, extras e placement;
- com override futuro: permite alterar placement ou remover asset sem reenviar arquivos.

Endpoint futuro recomendado:

`PATCH /api/v1/studio/generations/:id/draft`

Uso:

- editar posicionamento antes de regenerar;
- alterar instruction;
- trocar ordem;
- habilitar/desabilitar asset.

Geração aprovada não deve ser alterada; o PATCH cria draft ou exige nova versão.

### 9.3 Assets persistidos

Endpoint autenticado:

`GET /api/v1/studio/generations/:id/assets/:assetId/preview`

Responsabilidades:

- verificar proprietário/admin;
- retornar thumbnail sanitizada;
- permitir reabrir o editor sem expor path de storage.

## 10. Backend — alterações futuras

### 10.1 Domínio e validação

Arquivos:

- `app/models/art_generation.ts`;
- `app/validators/art_generation.ts`;
- `database/migrations/*`;
- `database/schema.ts`.

Criar:

- `app/lib/extra_assets/types.ts`;
- `app/lib/extra_assets/validator.ts`;
- `app/lib/extra_assets/legacy_adapter.ts`;
- `app/lib/extra_assets/placement_guide.ts`;
- `app/lib/extra_assets/asset_atlas.ts`;
- `app/lib/extra_assets/quality_gate.ts`.

### 10.2 Upload e storage

Estender:

- `app/lib/generation_request_parser.ts`;
- `app/services/reference_storage_service.ts`.

Storage sugerido:

```text
storage/uploads/generations/{id}/extra-assets/{assetId}/original
storage/uploads/generations/{id}/extra-assets/{assetId}/normalized.png
storage/uploads/generations/{id}/extra-assets/placement-guide.png
storage/uploads/generations/{id}/extra-assets/asset-atlas.png
```

### 10.3 Pipeline

Estender:

- `app/services/generation_pipeline_service.ts`;
- `app/services/art_image_service.ts`;
- `app/services/openai_image_service.ts`;
- `app/services/gemini_image_service.ts`.

Criar:

- `app/lib/catalog_composite_generation_cycle_v3.ts`;
- `app/lib/catalog_composite_generation_cycle_tee_v3.ts`;
- `app/services/mockup_asset_service.ts`;
- `app/services/image_task_router.ts`.

`ArtImageService` deve receber contratos orientados a tarefa:

```ts
type ImageTask =
  | 'base_composite'
  | 'mockup_asset_edit'
  | 'mockup_base_generation'
```

O provider não deve ser escolhido apenas pela primeira chave existente.

### 10.4 Controller

Estender `art_generations_controller.ts` para:

- persistir novos campos;
- selecionar modo V3 quando houver extras;
- clonar assets no regenerate;
- retornar metadados no `show`;
- expor preview de asset;
- devolver falha com geração e etapa retomável;
- não expor paths internos.

## 11. Frontend — editor visual

### 11.1 Refatoração

Não ampliar indefinidamente `criacao-client.tsx`.

Criar:

- `src/lib/extra-assets.ts`;
- `src/components/criacao/extra-assets/extra-asset-uploader.tsx`;
- `src/components/criacao/extra-assets/extra-asset-editor.tsx`;
- `src/components/criacao/extra-assets/extra-asset-layer-list.tsx`;
- `src/components/criacao/extra-assets/mockup-placement-canvas.tsx`.

O componente principal mantém apenas:

- estado do formulário;
- navegação entre abas;
- envio;
- carregamento da geração.

### 11.2 Funcionalidades do editor

O editor deve permitir:

- adicionar arquivo;
- selecionar tipo;
- selecionar frente, costas ou manga;
- arrastar;
- redimensionar mantendo proporção;
- rotacionar;
- alterar ordem;
- duplicar para outra face;
- remover;
- ocultar temporariamente;
- editar instrução opcional;
- resetar transformação.

### 11.3 Coordenadas

Não salvar pixels de tela.

Salvar:

```text
xRatio = x / canvasWidth
yRatio = y / canvasHeight
widthRatio = width / canvasWidth
heightRatio = height / canvasHeight
```

O editor deve recalcular pixels no resize responsivo.

### 11.4 Reabertura

Ao abrir `/criacao?id={id}`:

- carregar `extraAssets`;
- obter thumbnails pelos endpoints autenticados;
- reconstruir as camadas;
- indicar que arquivos já estão no servidor;
- permitir `Tentar novamente` sem re-upload.

### 11.5 Confirmação e créditos

O modal de geração deve informar:

- uma chamada para o composto base;
- uma chamada adicional para aplicação dos assets;
- possibilidade de reutilizar o composto base em retry parcial.

Se `base_composite` já estiver concluído, o retry deve informar que apenas o passe de assets será cobrado novamente.

## 12. Roteamento de provedores

### 12.1 Política inicial

- `base_composite`: manter provider atual para evitar regressão;
- `mockup_asset_edit`: OpenAI inicialmente;
- `mockup_base_generation`: OpenAI ou Gemini conforme configuração explícita;
- Ideogram: fora do compositor final.

### 12.2 Gemini

Gemini pode ser adicionado como provider do `mockup_asset_edit`, pois suporta edição multimodal e mais referências nos modelos compatíveis.

Não habilitar fallback silencioso.

Se OpenAI falhar:

- marcar a etapa;
- mostrar erro sanitizado;
- permitir retry no mesmo provider;
- permitir troca de provider por configuração administrativa;
- registrar que a saída pode variar.

### 12.3 Configuração

Variáveis sugeridas:

```env
IMAGE_TASK_BASE_COMPOSITE_PROVIDER=openai
IMAGE_TASK_MOCKUP_ASSET_PROVIDER=openai
IMAGE_TASK_MOCKUP_BASE_PROVIDER=openai
MOCKUP_ASSET_MAX_FILES=8
MOCKUP_ASSET_MAX_TOTAL_MB=40
MOCKUP_ASSET_EDIT_QUALITY=high
```

## 13. Segurança

Antes de ampliar uploads:

- validar magic bytes;
- rejeitar divergência entre extensão e conteúdo;
- limitar quantidade;
- limitar soma de bytes;
- limitar dimensões/pixels;
- remover EXIF;
- rasterizar SVG de forma segura;
- rejeitar PDF no campo extra;
- usar nomes gerados pelo servidor;
- calcular SHA-256;
- não registrar conteúdo ou paths absolutos;
- manter storage fora da pasta pública;
- validar autorização em todo preview;
- excluir temporários;
- definir retenção para originais e snapshots.

O bodyparser global atual deve ser revisto, pois o limite total pode impedir vários arquivos válidos mesmo quando cada arquivo respeita 10 MB.

## 14. Observabilidade e custos

Registrar por etapa:

- geração;
- usuário;
- provider;
- modelo;
- qualidade;
- quantidade de inputs;
- bytes enviados;
- dimensão retornada;
- duração;
- tentativas;
- código de erro;
- custo estimado;
- hash de entrada e saída.

Não registrar:

- chave;
- binário;
- path absoluto;
- prompt com dados sensíveis sem necessidade.

Dashboard mínimo:

- taxa de sucesso por provider/tarefa;
- 429 por provider;
- custo médio por geração simples e V3;
- duração P50/P95;
- reprovação do QualityGate;
- fallback local utilizado.

## 15. Compatibilidade

### 15.1 Gerações antigas

- continuam usando os modos atuais;
- não exigem backfill;
- regenerate permanece funcional;
- adapter retorna documento vazio quando `extra_assets` for nulo.

### 15.2 Novas gerações sem extras

- continuam em V2;
- não criam segundo passe;
- não aumentam custo;
- não alteram output.

### 15.3 Novas gerações com extras

- entram no modo V3 correspondente;
- persistem assets e placement;
- usam checkpoints;
- preservam região 2D.

### 15.4 Rollback

Feature flag:

```env
ENABLE_MOCKUP_EXTRA_ASSETS=false
```

Com a flag desligada:

- frontend esconde o editor;
- API rejeita payload com extras com código conhecido;
- modos V2 seguem ativos;
- dados já persistidos não são apagados.

## 16. Fases de implementação

Há dois blocos. Só o primeiro é a demanda.

### Bloco A — demanda (primeiro release)

Entregar a feature completa. Implementar nesta ordem.

#### Fase 0 — fixtures e métricas (apoio)

Não é tela nova. Reduz regressão ao mexer no pipeline.

- congelar fixtures de futebol e camisa normal;
- guardar saídas V2 aprovadas;
- medir duração, dimensões e custos atuais;
- criar testes de não regressão.

Pode ser enxuta no primeiro corte (smoke mental + geração V2 sem extras intacta).

#### Fase 1 — contrato e persistência

- migrations (`extra_assets`, `product_type`, `production_mode`, `pipeline_version`);
- tabela `art_generation_steps`;
- tipos `ExtraAssetsDocumentV1`;
- validator + parser multipart (`extraAssetFiles[]` + `clientUploadKey`);
- storage sanitizado;
- serialize/show + preview autenticado do asset;
- clone no regenerate.

Sem esta fase o editor não tem onde gravar. **Não muda a geração V2.**

#### Fase 2 — editor visual

- componente `ExtraAssetMockupEditor`;
- upload, camadas, face, arrastar, redimensionar, rotacionar;
- coordenadas normalizadas (0–1 por face);
- reabertura via `?id=`;
- modal de confirmação avisando 2 chamadas quando há extras.

#### Fase 3 — OpenAI MockupAssetPass (núcleo)

- modos internos `catalog_composite_v3` / `catalog_composite_tee_v3` só com extras;
- sem extras: V2 inalterado, 1 chamada;
- com extras: chamada 1 = ciclo V2 atual; splitter; chamada 2 = `images/edits` só em `mockup-3d.png`;
- PlacementGuide + AssetAtlas gerados no backend;
- recomposição da folha; QualityGate nos 4 PNGs 2D;
- fallback local se a IA deformar o logo.

#### Fase 4 — retry parcial

- persistir etapas (`base_composite`, `mockup_asset_pass`, …);
- se o 2º passe falhar (crédito/timeout), manter o composto base;
- “Tentar novamente” nesse caso **não** refaz a chamada 1.

#### Fase 5 — ausência de mockup enviado

- editor usa guia canônica (frente/costas/mangas);
- geração com extras e sem mockup usa template canônico no servidor como base 3D;
- V2 **sem extras** continua exigindo mockup (comportamento atual).

**Critério de pronto da demanda:** Fases 1–5 feitas, flag ligada, aceite da seção 18.

### Bloco B — fora da demanda (depois)

Não implementar no primeiro release. Documentado para não misturar com a feature.

#### Fase 6 — Gemini (opcional)

- mesmo contrato `mockup_asset_edit`;
- configuração explícita; sem fallback silencioso.

#### Fase 7 — evolução do catálogo (robustez interna)

- gerar região 3D e região 2D separadamente no motor;
- eliminar recorte ~30/70 probabilístico;
- montar catálogo 100% no backend.

**Isto não faz parte da demanda.** O primeiro release já aplica extras só no 3D usando o splitter atual. A Fase 7 só deixa o recorte mais previsível.

## 17. Testes

### 17.1 Regressão obrigatória

- futebol V2 sem extras;
- camisa normal V2 sem extras;
- V1 legado;
- geração com referência e mockup;
- regenerate;
- retry após 429;
- histórico;
- preview;
- aprovação;
- ZIP.

A saída e o número de chamadas dos fluxos sem extras não podem mudar.

### 17.2 V3 funcional

- um patrocinador na frente;
- dois patrocinadores em camadas;
- mascote nas costas;
- assets nas mangas;
- frente e costas simultâneas;
- rotação negativa/positiva;
- escala mínima/máxima;
- opacidade;
- ordem;
- remoção;
- reabertura;
- regenerate sem re-upload;
- futebol;
- camisa normal;
- com mockup;
- sem mockup.

### 17.3 Falhas

- limite de créditos no primeiro passe;
- limite de créditos no segundo passe;
- timeout;
- asset inválido;
- MIME falso;
- arquivo acima do limite;
- quantidade acima do limite;
- output sem asset;
- output que altera região 2D;
- falha no QualityGate;
- processo reiniciado entre etapas.

### 17.4 Segurança e autorização

- usuário não acessa asset de outro usuário;
- admin acessa conforme regra existente;
- path absoluto nunca aparece;
- SVG malicioso é rejeitado;
- temporários são removidos;
- arquivos órfãos têm rotina de limpeza.

## 18. Critérios de aceite

1. Fluxos V2 existentes passam nos mesmos testes e continuam com uma chamada.
2. Extras funcionam em futebol e camisa normal.
3. O usuário posiciona assets visualmente.
4. Assets aparecem somente no mockup 3D.
5. A região 2D final é idêntica à região base.
6. O original de cada asset permanece armazenado e recuperável.
7. Reload e regenerate mantêm placements.
8. Falha no segundo passe não perde o composto base.
9. Retry do segundo passe não repete a chamada base.
10. Erro de crédito informa a ação correta.
11. Nenhum path interno é exposto.
12. A feature pode ser desligada sem afetar V1/V2.

## 19. Riscos principais

### Layout monolítico do catálogo

O recorte 30/70 depende de uma instrução de prompt. Mitigação: QualityGate e evolução para artefatos separados.

### Fidelidade de logos

Motores podem deformar. Mitigação: input em alta fidelidade, guia, verificação e fallback local.

### Latência

Duas chamadas podem ultrapassar o conforto de uma request síncrona. Mitigação: checkpoints, execução assíncrona e polling.

### Créditos e duplicidade

Retry de rede pode cobrar uma chamada cuja resposta se perdeu. Mitigação: persistência por etapa, hashes e evitar retry cego após envio confirmado.

### Editor sobre mockups variáveis

Coordenadas podem não mapear perfeitamente quando a pose muda. Mitigação: templates canônicos e faces estáveis no primeiro rollout.

### Crescimento do storage

Originais, normalizados, atlas e snapshots aumentam uso. Mitigação: política de retenção e limpeza por etapa.

## 20. Recomendação final

A demanda fecha nas **Fases 1–5**. Fases 6 e 7 são evolução, não pré-requisito.

Caminho de implementação (nesta ordem):

1. persistir assets e placement (Fase 1);
2. editor visual (Fase 2);
3. composto V2 atual + segundo passe só em `mockup-3d.png` (Fase 3);
4. QualityGate nos painéis 2D + fallback local de logo;
5. retry parcial do 2º passe (Fase 4);
6. guia canônica quando não há mockup enviado (Fase 5).

Não fazer no primeiro release: Gemini (Fase 6) nem gerar 3D/2D em artefatos separados no motor (Fase 7).

Essa estratégia atende patrocinadores e mascotes sem transformar os painéis de produção, sem aumentar o custo dos casos simples e sem reescrever o motor já validado.
