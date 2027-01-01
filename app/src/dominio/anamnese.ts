import type {
  AlteracaoDoCadastro, AnamneseDetalhe, AnamneseResumo, ConteudoQuestionario, DestinoNoPerfil, PerguntaAtualizacao, SituacaoAnamnese, ValorDoCadastro,
} from '../api/tipos';
import type { RascunhoAtualizacao } from '../offline/repositorioLocal';
import { enderecoParaLeitura } from './cadastroDoAluno';
import { dataCurta, dataParaTela, hojeIso, numeroParaTela, SEM_DADO } from './formatos';
import { linkDoWhatsAppComTexto, primeiroNome } from './inscricoes';
import { codigoDoFragmento } from './linkDeConvite';
import { ROTULO_DO_SEXO, sexoDoCampo } from './sexo';

/**
 * Regras de apresentação da anamnese (a decisão é sempre da API). Cor pela seção 4.5 (D2, reconfirmada pelo Gustavo em
 * 15/12): âmbar só para quem precisa agir (o aluno responder, o treinador revisar), cinza para quem espera ("Enviada ·
 * aguardando revisão" no aluno, "Aguardando o aluno" no treinador) e para a dispensada, verde = revisada.
 */
export function seloDaAnamnese(situacao: SituacaoAnamnese, paraAluno = false): { texto: string; tipo: 'sucesso' | 'atencao' | 'neutro' } {
  switch (situacao) {
    case 'PENDENTE': return paraAluno ? { texto: 'Para responder', tipo: 'atencao' } : { texto: 'Aguardando o aluno', tipo: 'neutro' };
    case 'ENVIADA': return paraAluno ? { texto: 'Enviada · aguardando revisão', tipo: 'neutro' } : { texto: 'Para revisar', tipo: 'atencao' };
    case 'REVISADA': return { texto: 'Revisada', tipo: 'sucesso' };
    case 'DISPENSADA': return { texto: 'Dispensada', tipo: 'neutro' };
  }
}

/** Só uma pendente por aluno: com uma aberta, "Enviar anamnese" espera a resposta ou a dispensa. */
export const temPendente = (lista: readonly Pick<AnamneseResumo, 'situacao'>[]) => lista.some((a) => a.situacao === 'PENDENTE');

const diaDe = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);

/** "hoje", "ontem" ou "há 10 dias" (dias de calendário até hoje; a data é a do instante, como na linha da ficha). */
export function haQuantoTempo(dia: string, hoje: string = hojeIso()): string {
  const dias = Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000);
  if (dias <= 0) return 'hoje';
  return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

/** Linha da anamnese na ficha, a mesma em todo estado: "Enviada em 05/12/2026 · há 10 dias · v1". */
export function linhaDeEnvio(a: Pick<AnamneseResumo, 'atribuidaEm' | 'questionarioVersaoNumero'>, hoje: string = hojeIso()): string {
  const dia = diaDe(a.atribuidaEm);
  return dia ? `Enviada em ${dataParaTela(dia)} · ${haQuantoTempo(dia, hoje)} · v${a.questionarioVersaoNumero}` : `Enviada · v${a.questionarioVersaoNumero}`;
}

/**
 * Selo da linha na ficha (15/12): "Aguardando o aluno" cinza, "Para revisar" âmbar (a equipe precisa revisar), "Respondida
 * em dd/mm" verde depois de revisada e "Dispensada" cinza. O detalhe (quem revisou, quando) fica no modal.
 */
export function seloNaFicha(a: Pick<AnamneseResumo, 'situacao' | 'enviadaEm'>): { texto: string; tipo: 'sucesso' | 'atencao' | 'neutro' } {
  if (a.situacao !== 'REVISADA') return seloDaAnamnese(a.situacao);
  const dia = diaDe(a.enviadaEm);
  return { texto: dia ? `Respondida em ${dataCurta(dia)}` : 'Respondida', tipo: 'sucesso' };
}

/** O cartão do início do aluno só aparece com anamnese para responder. */
export const mostrarCartaoAnamnese = (a: Pick<AnamneseDetalhe, 'situacao'> | null | undefined) => a?.situacao === 'PENDENTE';

/**
 * Respostas com que o formulário abre: as do rascunho do aparelho, se forem da mesma versão (a da atribuição, que não
 * muda); senão, nada. Já enviada: as enviadas. `secao` é a página em que o aluno parou (0 sem rascunho).
 */
export function respostasIniciais(anamnese: Pick<AnamneseDetalhe, 'situacao' | 'questionarioVersaoId' | 'respostas'>, rascunho: RascunhoAtualizacao | null) {
  if (anamnese.situacao !== 'PENDENTE') return { respostas: anamnese.respostas ?? {}, locais: {} as Record<string, string[]>, secao: 0 };
  if (!rascunho || rascunho.questionarioVersaoId !== anamnese.questionarioVersaoId) return { respostas: {}, locais: {} as Record<string, string[]>, secao: 0 };
  const secao = typeof rascunho.secao === 'number' && Number.isInteger(rascunho.secao) && rascunho.secao >= 0 ? rascunho.secao : 0;
  return { respostas: rascunho.respostas, locais: rascunho.fotosLocais ?? {}, secao };
}

// ---------------------------------------------------------------- respostas que alimentam o cadastro (fase C)

/**
 * Texto para o aluno embaixo da pergunta com destino no cadastro: diz para onde a resposta vai e, no peso, **qual data**
 * vale (a da pergunta indicada pelo treinador ou, sem ela, a do envio). Sem destino, nada.
 */
export function notaDoCadastro(p: Pick<PerguntaAtualizacao, 'tipo' | 'destino' | 'destinoData'>, modelo: Pick<ConteudoQuestionario, 'secoes'>): string | null {
  if (p.destino === 'OBJETIVO' && p.tipo === 'TEXTO') return 'Esta resposta vai para o objetivo do seu cadastro.';
  if (p.destino === 'CPF' && p.tipo === 'TEXTO') return 'Esta resposta vai para o CPF do seu cadastro.';
  if (p.destino === 'TELEFONE' && p.tipo === 'TELEFONE') return 'Esta resposta vai para o telefone do seu cadastro.';
  if (p.destino === 'ENDERECO' && p.tipo === 'ENDERECO') return 'Esta resposta vai para o endereço do seu cadastro.';
  if (p.destino === 'SEXO' && p.tipo === 'ESCOLHA_UNICA') return 'Esta resposta vai para o sexo do seu cadastro.';
  if (p.destino !== 'PESO' || p.tipo !== 'PESO') return null;
  const data = p.destinoData ? modelo.secoes.flatMap((s) => s.perguntas).find((x) => x.id === p.destinoData && x.tipo === 'DATA') : undefined;
  return data
    ? `Este peso vai para o seu histórico com a data respondida em “${data.rotulo.trim()}” (sem ela, a data do envio).`
    : 'Este peso vai para o seu histórico com a data do envio.';
}

/** Nome do campo do cadastro, para a equipe. */
export const ROTULO_DO_DESTINO: Record<DestinoNoPerfil, string> = {
  PESO: 'Peso',
  ALTURA: 'Altura',
  NOME: 'Nome',
  EMAIL: 'E-mail',
  TELEFONE: 'Telefone',
  CPF: 'CPF',
  ENDERECO: 'Endereço',
  DATA_NASCIMENTO: 'Data de nascimento',
  SEXO: 'Sexo',
  OBJETIVO: 'Objetivo',
  OBSERVACOES: 'Observações',
  FOTO_PERFIL: 'Foto de perfil',
  PROFISSAO: 'Profissão',
};

/**
 * Permissão que aplica ou descarta a alteração do destino (igual a `DestinoNoPerfil.permissao()` na API): o telefone é
 * contato do aluno (`ALUNO_ALTERAR`); peso, objetivo, CPF e endereço são dado sensível.
 */
export const permissaoDeLeituraDoDestino = (d: DestinoNoPerfil): 'ALUNO_LER' | 'ALUNO_SENSIVEL_LER' => (
  d === 'TELEFONE' || d === 'SEXO' || d === 'NOME' || d === 'EMAIL' || d === 'DATA_NASCIMENTO' || d === 'FOTO_PERFIL' || d === 'PROFISSAO'
    ? 'ALUNO_LER'
    : 'ALUNO_SENSIVEL_LER'
);
export const permissaoDoDestino = (d: DestinoNoPerfil): 'ALUNO_ALTERAR' | 'ALUNO_SENSIVEL_ALTERAR' => (
  d === 'TELEFONE' || d === 'SEXO' || d === 'NOME' || d === 'EMAIL' || d === 'DATA_NASCIMENTO' || d === 'FOTO_PERFIL' || d === 'PROFISSAO'
    ? 'ALUNO_ALTERAR'
    : 'ALUNO_SENSIVEL_ALTERAR'
);

/** Valor do cadastro em texto: "80,5 kg em 10/01/2026" ou o objetivo; ausente, "—". */
export function textoDoValor(destino: DestinoNoPerfil, v: ValorDoCadastro | null | undefined): string {
  if (!v) return SEM_DADO;
  if (destino === 'OBJETIVO' || destino === 'CPF' || destino === 'TELEFONE' || destino === 'PROFISSAO') return v.texto?.trim() || SEM_DADO;
  if (destino === 'SEXO') {
    const sexo = sexoDoCampo(v.texto);
    return sexo ? ROTULO_DO_SEXO[sexo] : SEM_DADO;
  }
  if (destino === 'ENDERECO') return enderecoParaLeitura(v.endereco)?.replace('\n', ' · ') || SEM_DADO;
  if (destino === 'DATA_NASCIMENTO') return dataParaTela(v.texto ?? null) || SEM_DADO;
  if (v.pesoKg == null) return SEM_DADO;
  const data = dataParaTela(v.data ?? null);
  return `${numeroParaTela(v.pesoKg, 1)} kg${data ? ` em ${data}` : ''}`;
}

/** Selo de cada alteração: âmbar = falta a equipe decidir, verde = aplicada, cinza = descartada. */
export function seloDaAlteracao(a: Pick<AlteracaoDoCadastro, 'situacao' | 'automatica'>): { texto: string; tipo: 'sucesso' | 'atencao' | 'neutro' } {
  switch (a.situacao) {
    case 'PENDENTE': return { texto: 'Para revisar', tipo: 'atencao' };
    case 'APLICADA': return { texto: a.automatica ? 'Preenchido no envio' : 'Aplicada', tipo: 'sucesso' };
    case 'DESCARTADA': return { texto: 'Descartada', tipo: 'neutro' };
  }
}

/** "1 alteração para revisar" / "N alterações para revisar"; zero, nada. */
export function textoParaRevisar(n: number | null | undefined): string | null {
  if (!n) return null;
  return n === 1 ? '1 alteração do cadastro para revisar' : `${n} alterações do cadastro para revisar`;
}

/**
 * O que a pessoa confirmou deixou de valer: o cadastro tem outro valor, ou a alteração já foi resolvida, desde que a confirmação
 * mostrou o antes e o depois.
 */
export function cadastroMudou(confirmadas: readonly AlteracaoDoCadastro[], agora: readonly AlteracaoDoCadastro[] | null | undefined): boolean {
  return confirmadas.some((x) => {
    const y = agora?.find((z) => z.id === x.id);
    return y?.situacao !== 'PENDENTE' || JSON.stringify(y.valorAtual ?? null) !== JSON.stringify(x.valorAtual ?? null);
  });
}

/**
 * O aviso do "Aplicar todas ao cadastro": quantas entraram e o nome das que não. Só o nome do campo, nunca o valor.
 */
export function textoDoAplicarTodas(aplicadas: number, faltaram: readonly DestinoNoPerfil[]): string {
  const feito = aplicadas === 0 ? 'Nenhuma alteração aplicada.' : aplicadas === 1 ? '1 alteração aplicada ao cadastro.' : `${aplicadas} alterações aplicadas ao cadastro.`;
  if (!faltaram.length) return feito;
  // A resposta pode ter se perdido com a alteração já feita: sem nenhuma confirmada, não afirma que nada entrou.
  return `${aplicadas ? `${feito} ` : ''}Sem confirmação: ${faltaram.map((d) => ROTULO_DO_DESTINO[d]).join(', ')}.`;
}

// ---------------------------------------------------------------- link de uso único (04/12, D8 e D9)

/**
 * Link `APP_URL/anamnese#codigo=...`: o código vai só no fragmento (não chega ao servidor, ao log nem ao Referer) e vale uma
 * vez, enquanto a anamnese está `PENDENTE`; responder (logado ou pelo link), dispensar ou renovar o invalida. A API só o
 * entrega na criação e em `POST /anamneses/{id}/link`: o app nunca o guarda nem o escreve em log, caminho ou query.
 */
export const CAMINHO_DA_ANAMNESE_PUBLICA = '/anamnese';

/** O link tem a forma esperada (https, ou http só em localhost, e `/anamnese#codigo=<algo>`): confere antes de copiar ou abrir no WhatsApp. */
export function ehLinkDaAnamnese(link: string | null | undefined): boolean {
  if (!link) return false;
  const i = link.indexOf('#');
  if (i < 0) return false;
  try {
    const url = new URL(link.slice(0, i));
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return (url.protocol === 'https:' || (local && url.protocol === 'http:')) && url.pathname === CAMINHO_DA_ANAMNESE_PUBLICA && codigoDoFragmento(link.slice(i)) !== '';
  } catch {
    return false;
  }
}

/** Código do fragmento da página `/anamnese` (vazio = sem link: a tela diz "Link inválido ou já usado"). */
export const codigoDaAnamnese = (fragmento: string | null | undefined): string => codigoDoFragmento(fragmento ?? '');

/** Só a anamnese `PENDENTE` tem link; respondida, dispensada ou revisada, não. */
export const podeTerLink = (a: Pick<AnamneseResumo, 'situacao'>): boolean => a.situacao === 'PENDENTE';

export const ROTULO_ENVIAR_E_COPIAR_LINK = 'Enviar e copiar link';
export const ROTULO_COPIAR_LINK = 'Copiar link';
export const ROTULO_ENVIAR_NO_WHATSAPP = 'Enviar no WhatsApp';
/** Só uma aguardando por vez: o motivo do "Enviar anamnese" desabilitado (na dica, com "Dispensar a atual" ao lado). */
export const MOTIVO_JA_AGUARDANDO = 'Já há uma anamnese aguardando o aluno';
/** Dica de "Copiar link" e "Enviar no WhatsApp" (cada toque gera um link novo na API) e o aviso depois do toque. */
export const DICA_DO_LINK_NOVO = 'Copiar ou enviar gera um link novo e o anterior deixa de valer';
export const AVISO_DO_LINK_NOVO = 'Link novo gerado · o anterior deixou de valer';
export const MOTIVO_SEM_TELEFONE_DA_ANAMNESE = 'Cadastre o telefone do aluno para abrir o WhatsApp. Você ainda pode copiar o link.';

/** Mensagem pronta para o WhatsApp (sem emoji); só nome, consultoria e o link de uso único. */
export function mensagemDaAnamneseNoWhatsApp(d: { nome: string | null | undefined; consultoria: string | null | undefined; link: string }): string {
  const nome = primeiroNome(d.nome);
  const consultoria = d.consultoria?.trim() || 'sua consultoria';
  return `Oi${nome ? `, ${nome}` : ''}! Para montar o seu acompanhamento na ${consultoria}, responda a anamnese por este link (ele vale uma vez): ${d.link}`;
}

/** `wa.me/55...` com a mensagem; `null` sem telefone válido ou link fora da forma esperada. */
export function linkDoWhatsAppDaAnamnese(telefone: string | null | undefined, mensagem: string, link: string): string | null {
  return ehLinkDaAnamnese(link) ? linkDoWhatsAppComTexto(telefone, mensagem) : null;
}
