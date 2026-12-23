import type { EventoAuditoria } from '../api/equipeTipos';
import { categoriaDaAcao, ROTULO_DA_CATEGORIA } from './categoriasDeAuditoria';
import { rotaDoObjeto, rotuloDoTipo, textoDoObjeto } from './objetoDaAuditoria';
import { autorDoEvento, quandoCompleto } from './resumoDeAuditoria';

/**
 * O detalhe de um evento da Auditoria em blocos (21/12, A6 de `docs/planos/ajustes-e-acabamento-21-12.md`): o quê (a ação e
 * a categoria), quem, quando e origem, o objeto afetado (com o link quando há tela para ele) e os campos alterados. Bloco
 * sem dado não existe (um login não tem objeto). Os campos alterados são só NOMES vindos prontos da API (`camposAlterados`):
 * a auditoria nunca guarda valor, nem o enviado nem o devolvido (peso, dieta e observações são dados sensíveis). Função pura.
 */
export interface DetalheDoEvento {
  oQue: { acao: string; categoria: string | null };
  quem: string;
  quando: string;
  origem: string | null;
  objeto: { texto: string; rota: string | null; rotuloDoLink: string | null } | null;
  /** Vazio = o bloco "Campos alterados" não aparece. */
  camposAlterados: string[];
}

/** `catalogo` = código → nome da ação (`ACOES_AUDITORIA`); código desconhecido vira "Ação registrada". */
export function detalheDoEvento(e: EventoAuditoria, catalogo: Readonly<Record<string, string>>): DetalheDoEvento {
  const categoria = categoriaDaAcao(e.acao);
  const texto = textoDoObjeto(e);
  const rota = rotaDoObjeto(e);
  const tipo = rotuloDoTipo(e.entidade);
  return {
    oQue: { acao: catalogo[e.acao] ?? 'Ação registrada', categoria: categoria ? ROTULO_DA_CATEGORIA[categoria] : null },
    quem: e.usuarioPerfil ? `${e.nomeUsuario} · ${e.usuarioPerfil}` : autorDoEvento(e),
    quando: quandoCompleto(e.criadoEm),
    // A do assistente ("Over, a pedido de Bia") já é o texto de `quem`.
    origem: e.aPedidoDe ? null : e.origem?.trim() || null,
    objeto: texto ? {
      texto, rota,
      rotuloDoLink: rota ? (tipo === 'Aluno' ? 'Abrir ficha do aluno' : `Abrir ${(tipo ?? 'objeto').toLocaleLowerCase('pt-BR')}`) : null,
    } : null,
    camposAlterados: nomesDosCampos(e.camposAlterados),
  };
}

/** Os nomes na ordem da API, sem branco e sem repetir (ignorando caixa); ausente ou nulo = nenhum. */
export function nomesDosCampos(nomes: readonly string[] | null | undefined): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const bruto of nomes ?? []) {
    const nome = typeof bruto === 'string' ? bruto.trim() : '';
    const chave = nome.toLocaleLowerCase('pt-BR');
    if (!nome || vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(nome);
  }
  return saida;
}
