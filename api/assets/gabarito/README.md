# Gabarito GAD Sport — matriz de produção

Arquivo canônico: `GAD-MATRIZ-GABARITO.pdf`

## Uso no EstampaFlow

O cliente encaixa o PNG gerado (4 painéis) neste gabarito no CorelDRAW antes da impressão.
O gabarito define:

- Posição dos 4 retângulos (frente 60×78, costas 60×78, manga E 53×24, manga D 53×24)
- Zonas de recorte de manga (armholes) — conteúdo não pode invadir os cantos superiores
- Hierarquia nas costas: time → número → jogador

## Envio à IA (OpenAI / Gemini)

**Não** substituir a imagem de referência do cliente pelo PDF:

- OpenAI `images/edits` aceita **uma** imagem — a referência de arte do usuário
- O PDF não é formato aceito diretamente; seria preciso rasterizar
- O gabarito contém placeholders (time, nome, 10) que a IA poderia copiar em vez do brief real

As regras do gabarito estão codificadas no prompt (`app/lib/gad_gabarito_prompt.ts`).

## Processamento local (opcional)

Com `JERSEY_LOCAL_PROCESSING=true`, o compositor pode usar medidas de `client_mold_layout.ts`.
