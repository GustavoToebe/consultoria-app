import type { ContratoDoAlunoResumo } from '../api/contratos';
import type { SituacaoDaContratacao } from '../api/financeiroTipos';
import { dataEmBrasilia } from './agendaPresencial';
import { apelidoParaEnviar } from './comunidade';
import { linkParaFalarComOTreinador } from './contatoDaConsultoria';
import { dataCurta, dataParaTela } from './formatos';
import { corpoDoPerfil, perfilMudou, type CorpoDoPerfil, type EdicaoDoPerfil, type PreferenciasLidas } from './perfilDaComunidade';
import { redesPreenchidas, type LinkDeRede } from './redesSociais';

// Conta do aluno reorganizada (23/11, `docs/planos/conta-do-aluno.md`): só apresentação. As regras de cada dado continuam
// nos domínios dele (meusDados, perfilDaComunidade, financeiro); aqui ficam a ordem das seções, os resumos das linhas, a
// máscara de leitura do CPF e o que o "Salvar" do Meu perfil manda.

export type ChaveDaSecao = 'perfil' | 'consultoria' | 'saude' | 'plano' | 'contratos' | 'convite' | 'app' | 'privacidade' | 'seguranca' | 'perigo';

/**
 * Os cartões da Conta na ordem de leitura (04/12): a do DOM, a do celular e a das colunas empilhadas da web. `coluna` prende
 * o cartão a uma coluna nas colunas empilhadas (`aluno/inicio/ColunasMedidas`): o Perfil (com Meus dados e, logo abaixo, o
 * Ciclo) no topo da primeira e "Sua consultoria", logo depois dele, no topo da segunda (com 2 ou 3 colunas). O título é o do
 * cartão: o Perfil não mostra o dele (a foto e o nome já são o topo) e "Excluir minha conta" fica num cartão sem título, por
 * último, longe do "Sair" (zona de perigo).
 */
export const SECOES_DA_CONTA: readonly { chave: ChaveDaSecao; titulo: string; coluna?: number }[] = [
  { chave: 'perfil', titulo: 'Perfil', coluna: 0 },
  { chave: 'consultoria', titulo: 'Sua consultoria', coluna: 1 },
  { chave: 'saude', titulo: 'Saúde' },
  { chave: 'plano', titulo: 'Meu plano' },
  { chave: 'contratos', titulo: 'Meus contratos' },
  { chave: 'convite', titulo: 'Convidar um amigo' },
  { chave: 'app', titulo: 'App' },
  { chave: 'privacidade', titulo: 'Privacidade' },
  { chave: 'seguranca', titulo: 'Conta' },
  { chave: 'perigo', titulo: '' },
];

/**
 * Os cartões que existem agora, na ordem (a tela usa a mesma lista). Os que dependem do que a tela já sabe seguem as regras
 * de sempre: o plano só com o financeiro ligado (sem internet ele diz que espera a conexão); o convite só com internet ou
 * com o dado já lido (também some com o 404 da consultoria sem link); contratos e "Sua consultoria" só quando marcados
 * (ausente = não existe); a zona de perigo só com sessão no servidor (`perigo`; ausente = existe). Perfil, App, Privacidade
 * e Conta sempre têm linha (a foto, Aparência, Página da consultoria, Sair).
 */
export function secoesVisiveis(existe: { plano: boolean; convite: boolean; saude?: boolean; contratos?: boolean; consultoria?: boolean; perigo?: boolean }) {
  const visivel: Record<string, boolean> = { contratos: false, consultoria: false, saude: true, perigo: true, ...existe };
  return SECOES_DA_CONTA.filter((s) => (s.chave in visivel ? visivel[s.chave] : true));
}

/**
 * "Sua consultoria" (28/11): o link do "Falar com o treinador" (WhatsApp) e as redes da consultoria em modo leitura (só as
 * https seguras). Sem nenhum dos dois, `null`: o cartão não existe (nem vazio).
 */
export function contatoDaConsultoriaNaConta(whatsapp: string | null | undefined, redes: Parameters<typeof redesPreenchidas>[0]): { whatsapp: string | null; redes: LinkDeRede[] } | null {
  const link = linkParaFalarComOTreinador(whatsapp);
  const lidas = redesPreenchidas(redes);
  return link || lidas.length ? { whatsapp: link, redes: lidas } : null;
}

/** "Meus contratos" existe com a chave ligada, internet e ao menos um contrato (pendente ou assinado); nada fica no aparelho. */
export const existeContratosNaConta = (habilitado: boolean, online: boolean, lista: readonly unknown[] | null | undefined): boolean =>
  habilitado && online && (lista?.length ?? 0) > 0;

/** A linha de cada contrato em "Meus contratos": "Assinado em 26/11/2026", "Para assinar · até 29/11" ou "Para assinar". */
export function resumoDoContratoNaConta(c: Pick<ContratoDoAlunoResumo, 'situacao' | 'assinadoEm' | 'prazoAte' | 'vencido'>): string {
  if (c.situacao === 'ASSINADO') return `Assinado em ${dataParaTela(c.assinadoEm ? dataEmBrasilia(c.assinadoEm) : null) || '—'}`;
  if (c.situacao === 'CANCELADO') return 'Cancelado';
  if (c.vencido) return 'Prazo terminou';
  return c.prazoAte ? `Para assinar · até ${dataCurta(dataEmBrasilia(c.prazoAte))}` : 'Para assinar';
}

/** Leitura do CPF (o cadastro guarda `123.456.789-09`): só os 6 dígitos do meio, como `***.456.789-**`. */
export function cpfMascarado(cpf: string | null | undefined): string | null {
  const digitos = (cpf ?? '').replace(/\D/g, '');
  if (!digitos) return null;
  if (digitos.length !== 11) return '*'.repeat(digitos.length);
  return `***.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-**`;
}

const SITUACAO_DO_PLANO: Record<SituacaoDaContratacao, { texto: string; tom: 'sucesso' | 'atencao' | 'neutro' }> = {
  ATIVA: { texto: 'Ativo', tom: 'sucesso' },
  PAUSADA: { texto: 'Pausado', tom: 'atencao' },
  ENCERRADA: { texto: 'Encerrado', tom: 'neutro' },
};

/** Selo do cabeçalho do perfil: só a situação do plano ("Ativo", no tom dela; o nome do plano fica no "Meu plano"); sem plano, nada. */
export function seloDoPlano(plano: { situacao: SituacaoDaContratacao } | null | undefined) {
  if (!plano) return null;
  return SITUACAO_DO_PLANO[plano.situacao] ?? { texto: '—', tom: 'neutro' as const };
}

/** Resumo da linha "Perfil na comunidade": o apelido, ou "Sem apelido". */
export const resumoDoApelido = (apelido: string | null | undefined) => apelido?.trim() || 'Sem apelido';

/** Resumo da linha "Meus dados": nome e telefone. */
export const resumoDosDados = (nome: string, telefone: string | null | undefined) => `${nome} · ${telefone?.trim() || 'Sem telefone'}`;

/** O que o aluno mexeu no detalhe "Meu perfil": apelido (`null` = o campo mostra o salvo) e as escolhas do perfil. */
export interface EdicaoDoMeuPerfil {
  apelido: string | null;
  perfil: EdicaoDoPerfil;
  /** Usar a moldura da temporada anterior; ausente = não mexeu. */
  daTemporada?: boolean | null;
  /** Recordes em destaque (ids de exercício); `[]` = voltar ao automático, ausente = não mexeu. */
  recordes?: string[];
  /** Interruptor "Aparecer no ranking"; ausente = não mexeu. */
  noRanking?: boolean;
}

export const SEM_EDICAO_DO_PERFIL: EdicaoDoMeuPerfil = { apelido: null, perfil: {} };

/**
 * O "Salvar" único do detalhe junta até cinco rotas: o apelido (`PUT /aluno/comunidade/apelido`), o perfil (`PUT
 * /aluno/comunidade/perfil`), a moldura da temporada (`PUT /aluno/gamificacao/moldura`; `molduraEmUso` nulo = não há), os
 * recordes (`PUT .../perfil/recordes`) e o ranking (`PUT /aluno/gamificacao/ranking/participacao`, sempre depois do perfil,
 * que decide a reserva). Em `atuais`, ausente ou nulo = não lido, e a parte não vai.
 * Só manda o que mudou; `apelido` ausente = não manda, `null` = apaga. O apelido vai primeiro (o nome da prévia depende dele) e cada parte é gravada quando a sua rota responde: falha parcial mantém só o que falhou.
 */
export function envioDoMeuPerfil(
  salvo: string | null, lido: PreferenciasLidas, edicao: EdicaoDoMeuPerfil, molduraEmUso: boolean | null = null,
  atuais: { recordes?: readonly string[] | null; participaDoRanking?: boolean | null } = {},
): { apelido?: string | null; perfil?: CorpoDoPerfil; daTemporada?: boolean; recordes?: string[]; participaDoRanking?: boolean } {
  const envio: ReturnType<typeof envioDoMeuPerfil> = {};
  if (edicao.apelido !== null) {
    const novo = apelidoParaEnviar(edicao.apelido);
    if (novo !== (salvo ?? null)) envio.apelido = novo;
  }
  if (perfilMudou(lido, edicao.perfil)) envio.perfil = corpoDoPerfil(lido, edicao.perfil);
  if (molduraEmUso !== null && edicao.daTemporada != null && edicao.daTemporada !== molduraEmUso) envio.daTemporada = edicao.daTemporada;
  if (atuais.recordes && edicao.recordes && edicao.recordes.join() !== atuais.recordes.join()) envio.recordes = edicao.recordes;
  if (atuais.participaDoRanking != null && edicao.noRanking !== undefined && edicao.noRanking !== atuais.participaDoRanking) {
    envio.participaDoRanking = edicao.noRanking;
  }
  return envio;
}

export const meuPerfilMudou = (...args: Parameters<typeof envioDoMeuPerfil>) => Object.keys(envioDoMeuPerfil(...args)).length > 0;
