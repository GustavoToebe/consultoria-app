/**
 * Domínio de e-mail próprio da consultoria (C8 de `docs/planos/contato-da-consultoria.md`). A API é quem decide (domínio da
 * plataforma, de outra consultoria, de provedor público); aqui só o que evita uma ida à toa e o que a tela diz em cada estado.
 */
import type { DominioDeEmail } from '../api/tipos';

/** Como a API: sem espaços nas pontas, sem o ponto final e em minúsculas. */
export const normalizarNoEmail = (texto: string) => texto.trim().toLowerCase().replace(/\.$/, '');

const DOMINIO = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
const ENDERECO = /^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/;

export interface ErrosDoDominio { dominio?: string; endereco?: string }

export function validarDominioDeEmail(dominio: string, endereco: string): ErrosDoDominio {
  const erros: ErrosDoDominio = {};
  const d = normalizarNoEmail(dominio);
  const e = normalizarNoEmail(endereco);
  if (d.length > 253 || !DOMINIO.test(d)) erros.dominio = 'Informe um domínio seu, como suamarca.com.br (sem http e sem @).';
  if (!ENDERECO.test(e) || e.includes('..')) erros.endereco = 'Use só a parte antes do @: letras sem acento, números, ponto, hífen ou sublinhado.';
  return erros;
}

export type EstadoDoDominio = 'sem' | 'aguardando' | 'verificando' | 'verificado' | 'falhou';

export function estadoDoDominio(d: DominioDeEmail): EstadoDoDominio {
  if (!d.configurado) return 'sem';
  if (d.situacao === 'VERIFICADO') return 'verificado';
  if (d.situacao === 'FALHOU') return 'falhou';
  return d.verificacaoPedidaEm ? 'verificando' : 'aguardando';
}

/** Selo, explicação (diz quem age) e botão de cada estado; âmbar só quando falta o treinador agir. `acao` nulo = sem botão. */
export const TEXTOS_DO_ESTADO: Record<Exclude<EstadoDoDominio, 'sem'>, {
  selo: string; tipo: 'neutro' | 'atencao' | 'sucesso' | 'perigo'; explicacao: string; acao: string | null;
}> = {
  aguardando: {
    selo: 'Falta configurar o DNS', tipo: 'atencao', acao: 'Verificar',
    explicacao: 'Crie os registros DNS no painel do seu domínio e depois toque em Verificar. Enquanto isso, os e-mails saem pelo endereço da Overtraining.',
  },
  verificando: {
    selo: 'Verificando', tipo: 'neutro', acao: 'Atualizar situação',
    explicacao: 'O provedor está conferindo os registros. Pode levar de alguns minutos a algumas horas. Enquanto isso, os e-mails saem pelo endereço da Overtraining.',
  },
  verificado: {
    selo: 'Verificado', tipo: 'sucesso', acao: null,
    explicacao: 'O lembrete de cobrança e o aviso de pausa saem deste endereço. Se o envio falhar, vão pelo endereço da Overtraining. Mantenha os registros DNS.',
  },
  falhou: {
    selo: 'Falhou', tipo: 'perigo', acao: 'Verificar de novo',
    explicacao: 'O provedor não encontrou os registros. Confira cada um no painel do seu domínio e verifique de novo. Os e-mails saem pelo endereço da Overtraining.',
  },
};
