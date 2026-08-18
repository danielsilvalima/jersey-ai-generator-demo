# Diretrizes: artes dinâmicas, padrão all-over e estampa da marca

> **Status:** implementação Fase A + B em andamento / pronta para smoke lab.  
> **Produto:** EstampaFlow — molde 2D de camisa de futebol (sublimação).  
> **Complementa:** `PROJECT.md`.  
> **Data:** 2026-07-11.  
> **Nota:** substitui a análise preliminar `ANALISE_ARTE_DINAMICA_E_ESTAMPAS.md` (removida).  
> **Lab:** `node ace smoke:allover-vilaforte` → `storage/postprocess-lab/v08-allover-vilaforte/`.

---

## 1. Objetivo

Entregar painéis de impressão mais dinâmicos (ex.: padrão tipo Vila Forte FC) **sem**:

- gerar mockup 3D / manequim como saída;
- enviar mockup do cliente como imagem de entrada ao motor;
- abandonar os 4 retângulos de produção.

**Resultado esperado:** folha técnica 2D (frente, costas, manga E, manga D) com linguagem visual coerente + selo da marca sempre no peito direito e nas costas.

---

## 2. Estratégia aprovada (resumo)

| Decisão | Escolha |
|---------|---------|
| Formato de saída | 4 retângulos flat @ molde GAD (60×78 / 53×24 cm, 300 DPI) |
| Mockup na saída | Fora de escopo (permanece desativado) |
| Mockup como upload de referência de fundo | **Não** — risco de o motor copiar camisa/3D |
| Como pedir padrão dinâmico | **Texto** no front (`patternBrief`) + modo de layout |
| Estampa da marca | **Obrigatória** + overlay **local** (não via IA) |
| Referência do time (`references`) | Brasão / arte / inspiração — separado da marca |
| Continuidade frente↔mangas | Por **linguagem de padrão** no prompt (fase B); derivação procedural só se falhar (fase C) |

---

## 3. Modelo em duas camadas

```text
Camada A — Motor de imagem (IA)
  Gera a “pele” / padrão / arte nos 4 retângulos
  conforme artLayout + patternBrief + references + paleta

Camada B — Backend (determinístico)
  • Overlay printShopLogo (peito direito + costas acima do bloco)
  • Crop / canvas físico / DPI (ai_only_mold)
  • Tipografia das costas quando o gate local estiver ativo
```

A IA **não** posiciona a estampa da marca. O backend **não** inventa o padrão criativo (exceto fase C de mangas, se necessário).

---

## 4. Contratos de entrada

### 4.1 Uploads (multipart)

| Campo | Obrigatório | Papel |
|-------|-------------|--------|
| `references` | Sim (fluxo com referência) | Arte/brasão/inspiração do **cliente/time** |
| `printShopLogo` | **Sim** (sublimação total) | **Estampa da marca** — peito + costas |

**Proibido / desencorajado**

- Enviar mockup de kit montado (foto/render 3D) em `references` ou em qualquer novo campo de “fundo”.
- Usar `printShopLogo` para o brasão do time (e vice-versa).

### 4.2 Novos campos de payload (proposta)

```json
{
  "artLayout": "crest_centered | all_over_pattern",
  "patternBrief": "faixas diagonais irregulares verde escuro e amarelo sobre fundo branco"
}
```

| Campo | Default | Descrição |
|-------|---------|-----------|
| `artLayout` | `crest_centered` | Modo de composição da arte |
| `patternBrief` | `""` | Descrição textual do padrão/fundo; usada no prompt visual quando preenchida (especialmente em `all_over_pattern`) |

O prompt livre atual do usuário **permanece**. `patternBrief` é campo dedicado para não misturar briefing de negócio com especificação de padrão.

### 4.3 O que **não** entra nesta diretriz

- Upload de “referência de fundo” baseada em mockup.
- (Futuro opcional) upload de **textura flat 2D** (tile/padrão sem camisa) — só após validar texto; fora do MVP desta diretriz.

---

## 5. Modos de layout (`artLayout`)

### 5.1 `crest_centered` (comportamento atual)

- Frente: ilustração/brasão reduzido, margem visível da cor primária.
- Mangas: gráficos complementares, **sem** copiar o brasão.
- Pós-processo frente: ratios atuais (`FRONT_ART_*` em `ai_only_mold.ts`).
- Uso: mascote, escudo dominante, artes “centrais”.

### 5.2 `all_over_pattern` (novo — artes dinâmicas)

- Frente: padrão esportivo preenchendo o painel (inset mínimo de corte se necessário), derivado de paleta + `patternBrief` + formas/cores da referência.
- Brasão da referência: inspiração / elemento secundário — **não** precisa ser a única arte central com fundo vazio.
- Mangas: **mesma linguagem** do padrão da frente (ângulo, cores, densidade); painéis continuam retângulos separados na folha; visual deve parecer contínuo **após costura**.
- Costas: tipografia dominante (time → número → jogador); fundo liso da primária **ou** padrão atenuado — preferência inicial: **costas mais limpas** para o número sobressair.
- Pós-processo frente: **não** encolher para a caixinha 0.55×0.42; placement próximo de full-bleed (calibrar no lab GAD).

---

## 6. Estampa da marca (inviolável nesta diretriz)

| Posição | Regra |
|---------|--------|
| Frente | Peito direito do jogador (viewer-left); âncoras atuais do `printShopLogo_composer` |
| Costas | Centralizada **acima** do nome do time / bloco tipográfico |
| Mangas | **Zero** pixels da marca |

Regras de produto:

1. Sem `printShopLogo` → API rejeita (ou UI bloqueia gerar) no fluxo de sublimação.
2. Overlay sempre **local** em IA-only (`logoHandledLocally`).
3. Independente de `artLayout`, `patternBrief` ou mockup que o cliente tenha enviado por fora.

---

## 7. Regras de prompt (backend)

### 7.1 Sempre

- Folha técnica 2D, exatamente 4 retângulos, sem manequim/mockup/garment.
- Paleta (primária / secundária / destaque) aplicada.
- Costas: hierarquia de futebol.
- Não pedir à IA para desenhar a estampa da marca quando o overlay local estiver ativo.

### 7.2 Quando `patternBrief` estiver preenchido

Incluir bloco explícito no prompt visual, por exemplo:

```text
PATTERN BRIEF (operator description — apply as print pattern language):
{patternBrief}
Use this as color/layout guidance for decorative ink on the panels.
Do NOT interpret this as a request for a 3D jersey mockup or product photo.
```

### 7.3 Quando `artLayout === all_over_pattern`

- Permitir **motivo compartilhado** frente↔mangas (mesma família visual).
- Manter isolamento geométrico: tinta não vaza de um retângulo para outro **na folha**.
- Trocar a ênfase de “never copy the front” por “continue the same pattern language; do not paste the client crest onto sleeves”.
- Não exigir margem grande obrigatória na frente (diferente do modo crest).

### 7.4 Quando `artLayout === crest_centered`

- Manter regras atuais de margem / arte reduzida / mangas complementares isoladas.

---

## 8. Frontend (`web`) — diretrizes de UX

Arquivo principal: `web/src/app/(app)/criacao/criacao-client.tsx`.

| Item | Diretriz |
|------|----------|
| Logo da marca | Campo obrigatório; label claro: “Logo / estampa da marca” |
| Referências | Label: “Arte / brasão do time (referência)” |
| Layout da arte | Select: Centralizado (crest) \| Padrão all-over |
| Descrição do padrão | Textarea; placeholder com exemplo Vila Forte; visível ou destacada no modo all-over |
| Ajuda | Texto curto: “Não envie foto de camisa montada; descreva o padrão em texto” |
| Prompt livre | Continua existindo para brief geral do pedido |

---

## 9. Roadmap de implementação

### Fase A — selo da marca (baixo risco)

- [x] Validação API: `printShopLogo` obrigatório em sublimação total.
- [x] UI: upload obrigatório + copy referência vs marca.
- [x] Smoke: logo sempre no peito e nas costas; ausente nas mangas.

### Fase B — padrão dinâmico (valor principal)

- [x] Payload: `artLayout` + `patternBrief`.
- [x] Prompt: ramos crest vs all-over + injeção do brief.
- [x] `ai_only_mold`: placement all-over na frente (não encolher padrão).
- [x] Lab visual com caso Vila Forte — `node ace smoke:allover-vilaforte` → `storage/postprocess-lab/v08-allover-vilaforte/`.

### Fase C — só se B for insuficiente

- [ ] Derivar mangas a partir do padrão da frente (espelho/tile/ângulo).
- [ ] Overlay local opcional do brasão do cliente em âncora fixa (peito esquerdo).
- [ ] Gate de densidade de tinta nas mangas.

---

## 10. Critérios de aceite

### Estampa da marca

- [ ] Sempre na frente (peito direito) e nas costas (acima do bloco).
- [ ] Nunca nas mangas.
- [ ] Posição/tamanho estáveis entre gerações.

### `all_over_pattern`

- [ ] Frente com padrão dinâmico coerente com paleta + `patternBrief`.
- [ ] Mangas na mesma linguagem visual, full-bleed no 53×24.
- [ ] Quatro retângulos flat, sem manequim.
- [ ] Costas: número dominante; ordem time → número → jogador.

### Regressão

- [ ] `crest_centered` permanece utilizável e estável.
- [ ] Medidas e DPI de produção inalterados.

---

## 11. Fora de escopo (explícito)

- Geração de mockup 3D como deliverable.
- Upload de mockup do cliente como “referência de fundo” para a IA.
- Prometer continuidade UV/3D perfeita entre painéis (só linguagem visual + costura real).
- Remover isolamento dos 4 retângulos na folha de fábrica.

---

## 12. Validação pedida

Marque ou comente:

- [ ] Concordo com texto (`patternBrief`) em vez de upload de mockup.
- [ ] Concordo em tornar `printShopLogo` obrigatório.
- [ ] Concordo com os dois modos (`crest_centered` / `all_over_pattern`).
- [ ] Prefiro costas limpas no all-over (sem padrão de fundo nas costas).
- [ ] Prefiro padrão atenuado também nas costas.
- [ ] Ordem Fase A → B → C ok para implementar.
- [ ] Ajustes / ressalvas: _______________________________

---

*Documento canônico de produto para esta iniciativa. Após validação, a implementação deve seguir estas diretrizes e atualizar `PROJECT.md` se algum ponto virar regra permanente.*
