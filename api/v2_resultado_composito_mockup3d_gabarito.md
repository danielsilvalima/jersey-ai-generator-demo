# V2 — Resultado esperado: folha com retângulos de produção (sem logo da estamparia)

> **Fonte de verdade:** código atual (`api/app`, `web/src`) + este documento + **imagem modelo da estamparia** (`modelo_com_mockup_quadrado_2`).  
> **Status:** implementação V2 entregue no código (`outputMode: catalog_composite_v2`). V1 intacta.  
> **Premissa de isolamento:** arquivos/ciclos novos — V1 (`catalog_composite_v1`) permanece intacta.

---

## 1. Visão geral (o que muda da V1)

| | V1 (`catalog_composite_v1`) | V2 (`catalog_composite_v2`) |
|--|-----------------------------|-----------------------------|
| Saída | 1 imagem: **3D à esquerda** + **gabarito técnico à direita** | 1 imagem: **mesmo split** — **3D à esquerda** + **matriz 2D à direita** |
| Base 2D (direita) | Gabarito técnico fixo (`gabarito.jpg`) | **4 retângulos** gerados pela IA (frente, costas, 2 mangas) |
| Logo estamparia | Motor aplica logo no peito + costas | Motor aplica logo **somente no mockup 3D**; retângulos 2D **sem logo** (manual) |
| Dimensões painéis 2D | Gabarito legado (ex. 60×78 / 53×24) | **Frente/costas 60×80**; **mangas 25×55 na vertical** |

**Resumo do dono:** V2 = **trocar a base da sublimação 2D** de gabarito → retângulos. O resto (mockup 3D, mesmas imagens de entrada, tipografia futebol) permanece no mesmo espírito da V1.

A imagem modelo anexa define o layout/conteúdo dos retângulos 2D (mangas no anexo estão horizontais; na V2 ficam **verticais**).

---

## 2. Resultado esperado (contrato do produto)

### 2.1 Composição geral (igual V1 no split)

Uma **única imagem** composta verticalmente:

| Zona | Conteúdo |
|------|----------|
| **Esquerda** | Mockup **3D** (pose/luz do `mockup3d.jpeg`; design da `referencia.jpeg`) — **sem** logo da estamparia |
| **Direita** | Matriz **2D** em **4 retângulos** (não no `gabarito.jpg`) |

### 2.2 Lado direito — retângulos (imagem modelo)

| Painel | Dimensão (cm) | Orientação |
|--------|---------------|------------|
| Frente | **60 × 80** | Retrato |
| Costas | **60 × 80** | Retrato |
| Manga 1 | **25 × 55** | **Vertical** |
| Manga 2 | **25 × 55** | **Vertical** |

> No anexo as mangas estão **horizontais** (`53×24`) e frente/costas rotuladas `60×76` / `60×78`. Na V2: mangas **verticais** `25×55`; frente/costas **60×80**.

Disposição dos retângulos (direita):

```text
[  FRENTE 60×80  ]  [  COSTAS 60×80  ]  [ MANGA 25×55 ]
                                        [ MANGA 25×55 ]
```

### 2.3 Conteúdo dos painéis 2D

- Design/padrão/cores da `referencia.jpeg`; tipografia/layout alinhados ao `mockup3d` quando aplicável.
- **Frente / costas:** **sem** logo da estamparia (peito e acima do time ficam livres para o operador).
- **Costas:** hierarquia futebol — time → número dominante → jogador.
- **Mangas:** mesma linguagem visual, retângulo vertical 25×55.

---

## 3. Ambiguidades resolvidas

| Dúvida | Resposta |
|--------|----------|
| O que muda vs V1? | Só a **base 2D**: gabarito → retângulos. |
| 60×80 / 25×55? | Dimensões dos **painéis** 2D. |
| Mangas? | **Verticais** 25×55 (no anexo estão horizontais). |
| Logo? | **Só no 3D** (asset fixo SVG/PNG). Retângulos 2D sem logo. |
| Saída ainda tem 3D? | **Sim** — esquerda 3D, direita retângulos. |

---

## 4. Entradas e saídas

### 4.1 Entradas (mesmas da V1, reaproveitando UX)

| Input | Origem | Uso na V2 |
|-------|--------|-----------|
| `mockup3d.jpeg` | Upload `mockup3dReference` | Pose/tipografia/layout de referência do uniforme (inspiração) |
| `referencia.jpeg` | Upload `references` | Design, cores, padrão, brasão do time |
| `logo.jpeg` | Asset fixo (`gad-sport-logo-motor.png` / SVG) | **Somente** no mockup 3D (esquerda). Proibido nos retângulos 2D. |
| Campos front (`clubName`, `playerNumber`, `playerName`, paleta, etc.) | Payload | Injetar tipografia nas costas / textos da frente |

### 4.2 Saída

- 1 arquivo: ex. `catalogo-composito.png` (e audit `motor-raw-composito.png`).
- Sem split por peça na V2 inicial (igual espírito da V1 “um arquivo”).
- Split/ZIP por retângulo = possível V2.1 futuro.

---

## 5. Contrato do prompt V2 (motor multimodal)

### 5.1 Ordem e nomes de arquivos (proposta)

1. `mockup3d.jpeg` — tipografia/layout do uniforme vestido  
2. `logo.jpeg` — logo fixa da estamparia (**só no 3D**)  
3. `referencia.jpeg` — padrão/cores/arte  

**Sem** `gabarito.jpg` da V1.

### 5.2 Regras obrigatórias no prompt

- OUTPUT: **uma** imagem, fundo branco/neutro, **quatro retângulos** nas proporções acima.
- Mangas **verticais** 25×55 (nunca horizontais 53×24).
- Frente e costas **60×80**.
- **FORBIDDEN:** desenhar logo da estamparia / GAD SPORT / manufacturer mark no peito ou acima do time nas costas.
- Preservar hierarquia futebol nas costas: time → número grande → jogador.
- Design da `referencia` em todos os painéis; tipografia de peito alinhada ao `mockup3d` quando houver wordmark.

### 5.3 Tipografia / cópias futuras (fonte)

Ainda há etapa separada: identificar a fonte do `mockup3d` para gerar várias cópias só trocando nome/número. Ver seção 8.

---

## 6. Integração de código (sem regressão na V1)

### 6.1 Novo `outputMode`

- `catalog_composite_v2`
- Arquivos **novos** (não editar o ciclo/prompt da V1):
  - `app/lib/catalog_composite_prompt_builder_v2.ts`
  - `app/lib/catalog_composite_generation_cycle_v2.ts`
- Branch paralelo em `GenerationPipelineService` / validator / controller.
- Feature flag opcional: `ENABLE_CATALOG_COMPOSITE_V2=true` (default `false`).

### 6.2 O que NÃO fazer

- Não alterar `catalog_composite_prompt_builder.ts` / `catalog_composite_generation_cycle.ts` da V1.
- Não mudar o default do front para V2 até a estamparia validar.
- Não reutilizar o `gabarito.jpg` da V1 como estrutura obrigatória da V2.

---

## 7. Font detection (ainda aberto)

A imagem modelo **não** resolve a detecção de fonte do `mockup3d` (é outra etapa).

Perguntas que ainda precisam de resposta:

1. Identificar fonte do **peito**, das **costas**, ou **ambas**?
2. Resultado = só **nome/candidatos** para o operador, ou **TTF** no render local?
3. Fallback se falhar: Bowlby One SC / intervenção manual?

---

## 8. Dúvidas restantes

**Nenhuma bloqueante** para fechar o contrato da V2.

Aberto só como detalhe fino (não impede implementação):
- Labels `60 x 80` / `25 x 55` acima dos painéis: opcional (como no anexo).
- Detecção de fonte do `mockup3d` (seção 7): etapa futura / best-effort, fora do núcleo “trocar gabarito → retângulos”.

---

## 9. Critérios de aceite (V2)

- [ ] Split E/D: esquerda = mockup 3D; direita = 4 retângulos (não gabarito V1)
- [ ] Frente/costas proporção **60×80**
- [ ] Mangas **25×55 na vertical**
- [ ] Sem logo da estamparia no peito / acima do time (3D e 2D)
- [ ] Design da referência nos painéis
- [ ] Tipografia de costas no padrão futebol (número dominante)
- [ ] V1 (`catalog_composite_v1`) intacta

---

## 10. Veredito técnico

V2 = **mesma lógica da V1**, trocando só a **base 2D**: gabarito técnico → retângulos 60×80 + mangas 25×55 verticais, sem logo da estamparia no motor.

Implementação segura = **novo `outputMode` + arquivos novos**, sem tocar no fluxo V1.
