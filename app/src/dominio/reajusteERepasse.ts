/**
 * Reajuste em lote de um plano e repasse por membro: o que a API devolve em textos e o corpo da confirmação. Nada de dinheiro é
 * calculado aqui. Sem React.
 */
import type {
  LinhaDoRepasse, MantidaNoReajuste, MesDoRepasse, MotivoForaDoReajuste, PlanoResponse, ReajusteRequest, ReajusteResponse, RepasseResponse,
} from '../api/financeiroTipos';
import { centavosParaTela, dataParaTela } from './formatos';
import { mesDoResultadoPorExtenso } from './movimentacoes';

export const AVISO_DO_REAJUSTE =
  'Leva o preço atual do plano a quem já o contratou, nas mensalidades que ainda não venceram e nas próximas. Pagas e vencidas não mudam. Pagamento já gerado e não pago é cancelado antes. Nada é cobrado nem enviado.';
export const AVISO_DO_REPASSE =
  'Porcentagem sobre o que foi recebido no mês dos alunos de cada responsável. Mês anterior ao atual é fechado: trocar o responsável ou a porcentagem não o muda (só a primeira porcentagem de um membro pode valer desde antes). É só um relatório: nada é pago nem lançado.';
export const REAJUSTE_SEM_NINGUEM = 'Nenhuma contratação muda. Para reajustar, edite antes o valor do plano.';
export const AJUDA_DOS_MESES = 'Vale do mês escolhido em diante. Depois de salvar, mudar não altera mês fechado.';
export const PERCENTUAL_INVALIDO = 'De 0 a 100, com até 2 casas.';

const MANTIDA: Record<MantidaNoReajuste, string> = {
  OUTRO_VALOR: 'tem outro preço',
  COM_DESCONTO: 'já tem desconto',
  PAGA_EM_PARTE: 'já recebeu parte',
  PAGAMENTO_EM_ANDAMENTO: 'tem pagamento feito ou em processamento',
  CANCELAMENTO_FALHOU: 'não foi possível cancelar o pagamento já gerado',
};

const FORA: Record<MotivoForaDoReajuste, string> = {
  VALOR_COMBINADO: 'tem valor combinado',
  PAUSADA: 'está pausada',
  PERIODICIDADE_DIFERENTE: 'foi contratada com outra periodicidade',
  CONTRATO_FECHADO: 'é contrato fechado',
  DESCONTO_MAIOR: 'o desconto pendente é maior que o preço novo',
};

/** A Kiwify automática só a API sabe: a recusa dela aparece na prévia. */
export const podeReajustar = (p: Pick<PlanoResponse, 'periodicidade' | 'arquivado'>) => p.periodicidade !== 'PARCELA_UNICA' && !p.arquivado;

export function confirmacaoDoReajuste(r: ReajusteResponse): ReajusteRequest {
  return {
    valorCentavos: r.valorNovoCentavos,
    contratacoes: r.contratacoes.map((c) => ({ id: c.contratacaoId, versao: c.versao })),
    cobrancas: r.contratacoes.flatMap((c) => c.cobrancas.filter((m) => !m.mantida).map((m) => ({ id: m.cobrancaId, versao: m.versao }))),
  };
}

const lista = (datas: string[]) => (datas.length === 1 ? datas[0] : `${datas.slice(0, -1).join(', ')} e ${datas[datas.length - 1]}`);

export function reajusteParaTela(r: ReajusteResponse) {
  return {
    linhas: r.contratacoes.map((c) => {
      const mudam = c.cobrancas.filter((m) => !m.mantida).map((m) => dataParaTela(m.vencimento));
      const detalhe = [
        mudam.length === 0 ? 'Só as próximas mensalidades mudam.'
          : mudam.length === 1 ? `Muda a mensalidade em aberto que vence ${mudam[0]}.`
            : `Mudam as mensalidades em aberto que vencem ${lista(mudam)}.`,
        ...c.cobrancas.filter((m) => m.mantida).map((m) => `A de ${dataParaTela(m.vencimento)} fica em ${centavosParaTela(m.valorAntesCentavos)}: ${MANTIDA[m.mantida!]}.`),
        c.cobrancas.some((m) => m.pagamentoGeradoDeixaDeValer) ? 'O link já gerado deixa de valer.' : null,
      ];
      return {
        chave: c.contratacaoId, aluno: c.alunoNome, antes: centavosParaTela(c.valorAntesCentavos), depois: centavosParaTela(c.valorDepoisCentavos),
        detalhe: detalhe.filter(Boolean).join(' '),
      };
    }),
    fora: r.fora.map((f) => ({ chave: f.contratacaoId, texto: `${f.alunoNome} (${centavosParaTela(f.valorCentavos)}): ${FORA[f.motivo]}.` })),
    totalAntes: centavosParaTela(r.totalAntesCentavos),
    totalDepois: centavosParaTela(r.totalDepoisCentavos),
  };
}

/** Depois de aplicar: quantas ficaram no valor antigo por causa do pagamento já gerado. */
export function avisoDasMantidas(r: ReajusteResponse): string | null {
  const n = r.contratacoes.flatMap((c) => c.cobrancas)
    .filter((m) => m.mantida === 'PAGAMENTO_EM_ANDAMENTO' || m.mantida === 'CANCELAMENTO_FALHOU').length;
  if (n === 0) return null;
  return `${n === 1 ? '1 mensalidade em aberto continua' : `${n} mensalidades em aberto continuam`} no valor antigo, por causa do pagamento já gerado. Veja abaixo.`;
}

export function resumoDoReajuste(r: ReajusteResponse): string {
  const n = r.contratacoes.length;
  return [
    n === 0 ? null : n === 1 ? '1 contratação muda.' : `${n} contratações mudam.`,
    r.fora.length === 0 ? null : r.fora.length === 1 ? '1 fica de fora.' : `${r.fora.length} ficam de fora.`,
    r.jaNoValor === 0 ? null : r.jaNoValor === 1 ? '1 já paga o preço atual.' : `${r.jaNoValor} já pagam o preço atual.`,
  ].filter(Boolean).join(' ');
}

/** Vazio tira a porcentagem (`valor` nulo sem erro). */
export function percentualDigitado(texto: string): { valor: number | null; erro: string | null } {
  if (!texto.trim()) return { valor: null, erro: null };
  const valor = /^\d{1,3}(,\d{0,2})?$/.test(texto) ? Number(texto.replace(',', '.')) : NaN;
  return valor >= 0 && valor <= 100 ? { valor, erro: null } : { valor: null, erro: PERCENTUAL_INVALIDO };
}

export const textoDoPercentual = (p: number | null): string => (p === null ? '—' : `${String(p).replace('.', ',')}%`);
export const textoDoRepasse = (centavos: number | null): string => (centavos === null ? '—' : centavosParaTela(centavos));

const linhaDoRepasse = (l: LinhaDoRepasse) => ({
  chave: l.usuarioId ?? 'sem-responsavel',
  usuarioId: l.usuarioId,
  nome: l.nome,
  detalhe: l.alunos === 0 ? 'Nenhum pagamento' : l.alunos === 1 ? '1 aluno pagou' : `${l.alunos} alunos pagaram`,
  percentual: textoDoPercentual(l.percentual),
  recebido: centavosParaTela(l.recebidoCentavos),
  repasse: textoDoRepasse(l.repasseCentavos),
});

export const repasseParaTela = (r: RepasseResponse) => r.linhas.map(linhaDoRepasse);

/**
 * "A partir de qual mês?" (primeira definição): os meses como a API manda, o atual primeiro. Com a resposta de outra
 * porcentagem (`emDia` falso) o repasse vira traço, nunca o número velho.
 */
export const mesesDoRepasseParaTela = (meses: MesDoRepasse[], emDia: boolean) => meses.map((m, i) => {
  const nome = mesDoResultadoPorExtenso(m.mes);
  return {
    valor: m.mes,
    titulo: `${nome.charAt(0).toUpperCase()}${nome.slice(1)}${i === 0 ? ' (mês atual)' : ''}`,
    descricao: m.repasseCentavos === null ? 'Nenhum pagamento até agora. Repasse —'
      : `Recebido ${centavosParaTela(m.recebidoCentavos)}. Repasse ${textoDoRepasse(emDia ? m.repasseCentavos : null)}`,
  };
});
