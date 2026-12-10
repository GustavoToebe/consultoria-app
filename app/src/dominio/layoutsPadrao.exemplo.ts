import type { LayoutDeEnvio } from '../api/layouts';
import type { TipoLayout } from './tagsDeLayout';

/**
 * Cópia dos layouts padrão de fábrica (WhatsApp) da seção 4 da migration `__layouts_e_contratos_ricos.sql` (V143), para os
 * testes das telas de envio. `tagsDeLayoutParidade.test.ts` confere que o texto continua igual ao do SQL.
 */
export const LAYOUTS_PADRAO_DA_FABRICA: readonly { nome: string; tipoLayout: TipoLayout; conteudo: string }[] = [
  { nome: 'Parabéns padrão', tipoLayout: 'ANIVERSARIO',
    conteudo: 'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#! Tudo de bom no seu novo ciclo. Conta comigo nos treinos!' },
  { nome: 'Apresentação', tipoLayout: 'INTERESSADO',
    conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Aqui é da #CONSULTORIA.NOME#. Recebemos sua inscrição e queremos entender melhor o que você procura. Podemos conversar por aqui?' },
  { nome: 'Planos', tipoLayout: 'INTERESSADO',
    conteudo: '#PESSOA.PRIMEIRO_NOME#, pelo que você contou, o plano que combina é o #PROPOSTA.PLANO#. Posso explicar como funciona o acompanhamento?' },
  { nome: 'Retomada', tipoLayout: 'INTERESSADO',
    conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Passando para saber se você ainda quer começar com a #CONSULTORIA.NOME#. Se tiver qualquer dúvida, é só me chamar.' },
  { nome: 'Boas-vindas', tipoLayout: 'INTERESSADO',
    conteudo: 'Que bom ter você com a gente, #PESSOA.PRIMEIRO_NOME#! Nos próximos passos você recebe o acesso ao app da #CONSULTORIA.NOME#.' },
  { nome: 'Boas-vindas e acesso', tipoLayout: 'BOAS_VINDAS_ACESSO',
    conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Seu acesso ao app da #CONSULTORIA.NOME# está liberado. Para entrar: abra #LINK.APP#, digite o e-mail #PESSOA.EMAIL# e toque em receber o código. Enviamos um código de 6 dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.' },
  { nome: 'Convite da anamnese', tipoLayout: 'ANAMNESE',
    conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Para montar o seu acompanhamento na #CONSULTORIA.NOME#, responda a anamnese por este link: #LINK.ANAMNESE#' },
  { nome: 'Assinatura de contrato', tipoLayout: 'CONTRATO',
    conteudo: 'Olá, #PESSOA.PRIMEIRO_NOME#! Segue o link para ler e assinar o contrato (#CONTRATO.TITULO#): #LINK.CONTRATO#' },
  { nome: 'Lembrete de vencimento', tipoLayout: 'COBRANCA',
    conteudo: 'Olá, #PESSOA.PRIMEIRO_NOME#. A cobrança de #CONSULTORIA.NOME# no valor de #COBRANCA.VALOR# vence em #COBRANCA.VENCIMENTO#.' },
  { nome: 'Aviso de cobrança em aberto', tipoLayout: 'INADIMPLENCIA',
    conteudo: 'Olá, #PESSOA.PRIMEIRO_NOME#. Identificamos a cobrança de #CONSULTORIA.NOME# (#COBRANCA.VALOR#, vencida em #COBRANCA.VENCIMENTO#) em aberto. Se já pagou, desconsidere.' },
  { nome: 'Retorno de avaliação', tipoLayout: 'SATISFACAO',
    conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Vi a sua avaliação na #CONSULTORIA.NOME# e queria conversar com você.' },
  { nome: 'Sentimos sua falta', tipoLayout: 'REENGAJAMENTO',
    conteudo: 'Oi, #PESSOA.PRIMEIRO_NOME#! Faz alguns dias que não vemos registro seu na #CONSULTORIA.NOME#. Tudo bem por aí? Bora retomar!' },
];

/** O layout padrão de fábrica de um tipo, no formato da API (`LayoutDeEnvio`), para os mocks de `useLayoutsAtivos`. */
export function layoutPadraoDaFabrica(tipoLayout: TipoLayout): LayoutDeEnvio {
  const l = LAYOUTS_PADRAO_DA_FABRICA.find((x) => x.tipoLayout === tipoLayout);
  if (!l) throw new Error(`Sem layout padrão de fábrica para ${tipoLayout}`);
  return {
    id: `fabrica-${tipoLayout}`, nome: l.nome, tipoLayout, tipoEnvio: 'WHATSAPP', assunto: null, conteudo: l.conteudo,
    metaModeloNome: null, metaModeloIdioma: null, metaVariaveis: null, ativo: true, padrao: true, versao: 0, atualizadoEm: '2026-12-08T12:00:00Z',
  };
}
