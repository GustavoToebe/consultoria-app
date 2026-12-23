/**
 * A Ajuda no formato que a API entrega ao assistente (`api/src/main/resources/ajuda/ajuda-do-assistente.json`, ferramenta
 * `buscar_ajuda`). Fonte única: `conteudo.ts`. Só `import type`: o `scripts/guias/gerar-ajuda-do-assistente.mjs` importa este
 * arquivo direto pelo Node. O passeio pelo menu fica de fora (repete o tutorial).
 */
import type { Guia, Publico, SecaoGuia } from './conteudo';

export interface TopicoDoAssistente {
  guia: Publico;
  secao: string;
  titulo: string;
  texto: string;
  /** Recurso da instalação sem o qual o tópico não existe (a API o tira quando está desligado). */
  requer?: string;
}

const CHAVE_DA_SECAO = {
  soComRetorno: 'retorno', soComVitrine: 'vitrine', soComLoja: 'loja', soComMarketplace: 'marketplace',
  soComContratos: 'contratos', soComAgente: 'agente',
} as const;

const chaveDaSecao = (s: SecaoGuia) => Object.entries(CHAVE_DA_SECAO).find(([campo]) => s[campo as keyof typeof CHAVE_DA_SECAO])?.[1];

export function topicosDoAssistente(guias: Record<Publico, Guia>): TopicoDoAssistente[] {
  return (Object.keys(guias) as Publico[]).flatMap((publico) => {
    const guia = guias[publico];
    const de = (secao: string, titulo: string, texto: string, requer?: string): TopicoDoAssistente =>
      ({ guia: publico, secao, titulo, texto, ...(requer ? { requer } : {}) });
    return [
      ...guia.secoes.flatMap((s) => s.itens.map((i) => de(s.titulo, i.titulo, i.texto, i.so ?? chaveDaSecao(s)))),
      ...guia.perguntas.map((p) => de('Perguntas frequentes', p.pergunta, p.resposta)),
      ...guia.primeirosPassos.map((p) => de('Primeiros passos', p.titulo, p.texto)),
      ...guia.tutorial.map((p) => de('Tutorial', p.titulo, p.texto)),
    ];
  });
}
