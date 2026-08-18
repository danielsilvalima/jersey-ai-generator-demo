/**
 * Diretrizes para sublimação total — painéis 2D, não estampa isolada no peito.
 */
export function sublimationTotalDirectives(): string[] {
  return [
    'Papel: produzir MATRIZ DE SUBLIMAÇÃO TOTAL 2D (frente, costas, mangas) para produção em malha, não pôster nem foto de produto.',
    'Composição: painéis planos ortográficos (vista de cima), proporções de fábrica; tipografia crítica (clube, número) aplicada pelo compositor EstampaFlow para garantir legibilidade.',
    'Arquivo-alvo: PNG/JPG por painel ou matriz completa; cores chapadas (spot colors) usando a paleta da marca.',
    'Linguagem visual: traços legíveis em tecido; faixas diagonais, escudo geométrico, padrões de manga — sem microdetalhes fotográficos.',
    'Motor de imagem: gera apenas gráfica de fundo (listras, texturas, formas); textos exatos do briefing são sobrepostos localmente.',
  ]
}

/**
 * Diretrizes para estampa isolada (serigrafia/silk no peito).
 */
export function silkScreenImageDirectives(): string[] {
  return [
    'Papel: produzir uma ESTAMPA DE CAMISETA para produção em malha (prioridade serigrafia/silk), não um pôster quadrangular, capa de álbum nem ilustração de “página cheia” genérica.',
    'Composição: motivo ISOLADO na área de estampa frontal (peito), centralizado, com respiro visível até as bordas lógicas da estampa; respeitar margens seguras em relação a gola e mangas.',
    'Arquivo-alvo: PNG com transparência fora do motivo — o que não é tinta deve ser transparente (evitar bloco sólido ocupando todo o canvas salvo brief explícito de painel menor).',
    'Linguagem visual: formas e traços legíveis em tecido; evitar microdetalhes, linhas finíssimas ou degradês fotográficos complexos que não separam bem em telas; tipografia robusta e legível em tamanho real de camiseta.',
    'Cores: pensar em poucas cores chapadas ou separações claras (espírito de spot colors), usando a paleta da marca como guia sem exigir contagem exata de tintas.',
    'Mockup mental: ao compor, imaginar o motivo como tinta sobre malha — integração natural, sem “retângulo de adesivo” óbvio ao redor do desenho.',
  ]
}
