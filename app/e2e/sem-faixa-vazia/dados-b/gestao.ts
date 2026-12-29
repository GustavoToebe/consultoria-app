import type { ContratoDaConsultoriaResumo } from '../../../src/api/contratos';
import type { EventoAuditoria, MembroEquipe, PerfilEquipe } from '../../../src/api/equipeTipos';
import type { IndicadoresInscricoes, InscricaoResumo } from '../../../src/api/inscricoesTipos';
import type { LayoutDeEnvio } from '../../../src/api/layouts';
import type { ItemDaVitrine } from '../../../src/api/vitrineTipos';
import { CATALOGO_DE_EXEMPLO } from '../../../src/dominio/catalogoDePermissoes.exemplo';
import type { ModeloWhatsApp } from '../../../src/servicos/whatsapp';
import { json, TREINADOR, type RespostasApi } from '../../api-falsa';
import { pngDeCor } from '../../imagens-falsas';
import { SEM_COMERCIAIS, contagensFalsas, detalheCheio, resumoFalso, rotasDaTela } from '../../inscricoes-falsas';

/** Interessados, Vitrine, WhatsApp, Equipe, Auditoria, Contratos, Layouts e Documentos do grupo B. Só dados fictícios. */
const dois = (n: number) => String(n).padStart(2, '0');
const NOMES = Array.from({ length: 14 }, (_, i) => `Pessoa fictícia ${dois(i + 1)}`);

// ---- Interessados ----
const SITUACOES = ['NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO', 'NOVA', 'EM_CONTATO', 'ACEITA', 'RECUSADA'] as const;
const INSCRICOES: InscricaoResumo[] = Array.from({ length: 28 }, (_, i) => resumoFalso(i + 1, {
  nome: `Interessado fictício ${dois(i + 1)}`, situacao: SITUACOES[i % SITUACOES.length], email: `interessado${i + 1}@exemplo.invalid`,
  objetivo: i % 2 ? 'Hipertrofia' : 'Emagrecimento', origem: i % 3 ? 'INSTAGRAM' : 'INDICACAO', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
  criadaEm: `2026-10-${dois((i % 18) + 1)}T13:00:00Z`, ultimaAtividadeEm: `2026-10-${dois((i % 18) + 1)}T15:00:00Z`,
}));
const INDICADORES: IndicadoresInscricoes = {
  de: '2026-09-20', ate: '2026-10-19', entradas: 42, pessoas: 39, aceites: 9, recusadas: 5, desistencias: 3, reaberturas: 2,
  ...SEM_COMERCIAIS,
  aceitesDasEntradas: 7, conversao: 7 / 42, diasAteAceite: { mediana: 4, media: 5.5 },
  porMotivo: [{ motivo: 'PRECO', quantidade: 4 }, { motivo: 'SEM_RETORNO', quantidade: 3 }],
  porOrigem: [{ origem: 'INSTAGRAM', entradas: 25, aceites: 5 }, { origem: 'INDICACAO', entradas: 17, aceites: 4 }],
};
/** A inscrição do link direto (o detalhe cheio, com respostas, histórico e duplicidade). */
export const INTERESSADO_ABERTO = INSCRICOES[0].id;
const porSituacao = (s: string) => INSCRICOES.filter((r) => r.situacao === s).length;

export const ROTAS_INTERESSADOS: RespostasApi = rotasDaTela({
  'GET /inscricoes': (p, route) => {
    // A lista pede uma situação só (ABERTAS = as três em andamento, TODAS = todas); o Kanban, uma etapa por coluna.
    const situacao = p.busca.get('situacao');
    const abertas = ['NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO'];
    const itens = INSCRICOES.filter((r) => !situacao || situacao === 'TODAS' || (situacao === 'ABERTAS' ? abertas.includes(r.situacao) : r.situacao === situacao));
    return json(route, { itens, total: itens.length });
  },
  'GET /inscricoes/contagens': {
    corpo: contagensFalsas({ NOVA: porSituacao('NOVA'), EM_CONTATO: porSituacao('EM_CONTATO'), EM_NEGOCIACAO: porSituacao('EM_NEGOCIACAO'), ACEITA: porSituacao('ACEITA'), RECUSADA: porSituacao('RECUSADA') }),
  },
  'GET /inscricoes/indicadores': { corpo: INDICADORES },
  [`GET /inscricoes/${INTERESSADO_ABERTO}`]: { corpo: detalheCheio(1, { id: INTERESSADO_ABERTO, nome: 'Interessado fictício 01' }) },
  'GET /inscricoes/planos-de-referencia': { corpo: [] },
});

// ---- Vitrine ----
const ITENS_DA_VITRINE: ItemDaVitrine[] = Array.from({ length: 12 }, (_, i) => ({
  id: `v0000000-0000-4000-8000-0000000b${dois(i + 1)}00`, nome: `Item fictício ${dois(i + 1)}`, descricao: 'Descrição fictícia do item.', tipo: i % 3 ? 'DIGITAL' : 'FISICO',
  precoCentavos: 9_900 + i * 1_000, precoEspecialCentavos: null, precoVigenteCentavos: 9_900 + i * 1_000, especialAte: null, cupom: null, linkUrl: null,
  ativo: i !== 5, naPaginaPublica: i % 2 === 0, noMarketplace: false, categoriaId: null, categoriaNome: null, ordem: i, versao: 1, temFoto: i % 2 === 1,
  fotoAtualizadaEm: '2026-10-10T12:00:00Z',
}));
export const ROTAS_VITRINE: RespostasApi = {
  'GET /vitrine/itens': { corpo: ITENS_DA_VITRINE },
  'GET /vitrine/configuracao': { corpo: { paginaLigada: true, codigo: 'demo', noMarketplace: false, versao: 1 } },
  'GET /vitrine/itens/{id}/foto': (_, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(64, [120, 120, 120]) }),
};

// ---- WhatsApp ----
const TIPOS_WHATSAPP: ModeloWhatsApp['tipo'][] = ['ANTES', 'NO_DIA', 'DEPOIS', 'COMPROMISSO_NOVO', 'COMPROMISSO_REMARCADO', 'COMPROMISSO_CANCELADO'];
export const ROTAS_WHATSAPP: RespostasApi = {
  'GET /whatsapp/avisos': {
    corpo: {
      total: 3, mes: { enviados: 12, lidos: 9, comFalha: 1 },
      itens: (['LIDO', 'CANCELADO', 'FALHOU'] as const).map((situacao, i) => ({
        id: `aviso-${i}`, alunoId: `a0000000-0000-4000-8000-00000000000${i}`, alunoNome: `Aluno Fictício ${i + 1}`, tipo: 'COMPROMISSO_NOVO', situacao,
        motivo: [null, 'Aluno sem telefone', 'Modelo não aprovado pela Meta'][i], criadoEm: '2026-10-10T12:00:00Z', enviadoEm: null,
      })),
    },
  },
  'GET /whatsapp/conexao': { corpo: { habilitado: true, configurada: true, phoneNumberId: '123456789012345', wabaId: '987654321098765', tokenGravadoEm: '2026-10-10T12:00:00Z', versao: 2 } },
  'GET /whatsapp/modelos': {
    corpo: {
      modelos: TIPOS_WHATSAPP.map((tipo, i) => ({
        tipo, configurado: i < 4, nome: i < 4 ? `aviso_${tipo.toLowerCase()}` : null, idioma: i < 4 ? 'pt_BR' : null, situacao: i < 4 ? 'APPROVED' : null,
        versao: i < 4 ? 1 : null, textoSugerido: 'Olá {{1}}, este é um aviso fictício da {{2}}.', variaveis: ['primeiro nome', 'consultoria'],
      })),
    },
  },
};

// ---- Equipe e Auditoria ----
const PERFIS: PerfilEquipe[] = [
  { id: 'p-adm', nome: 'Administrador', descricao: null, acessoTotal: true, sistema: true, ativo: true, permissoes: [], usuarios: 2, versao: 1 },
  { id: 'p-tre', nome: 'Treinador', descricao: 'Monta treinos e acompanha os alunos.', acessoTotal: false, sistema: true, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER', 'TREINO_LER', 'TREINO_ALTERAR'], usuarios: 5, versao: 1 },
  { id: 'p-nut', nome: 'Nutricionista', descricao: 'Monta dietas.', acessoTotal: false, sistema: true, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER', 'DIETA_LER', 'DIETA_ALTERAR'], usuarios: 3, versao: 1 },
  { id: 'p-ass', nome: 'Assistente', descricao: 'Atende os interessados.', acessoTotal: false, sistema: true, ativo: true, permissoes: ['PAINEL_VER', 'INSCRICAO_LER'], usuarios: 2, versao: 1 },
  { id: 'p-est', nome: 'Estagiário', descricao: 'Perfil de exemplo, só leitura.', acessoTotal: false, sistema: false, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER'], usuarios: 1, versao: 3 },
  { id: 'p-ant', nome: 'Avaliador antigo', descricao: null, acessoTotal: false, sistema: false, ativo: false, permissoes: ['ALUNO_LER'], usuarios: 0, versao: 2 },
];
const MEMBROS: MembroEquipe[] = NOMES.slice(0, 12).map((nome, i) => {
  const perfil = PERFIS[[0, 1, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3][i]];
  return {
    id: `m-${i}`, nome, email: `membro${i}@exemplo.invalid`, perfilId: perfil.id, perfilNome: perfil.nome, ativo: i !== 7, convitePendente: i === 10,
    conviteExpiraEm: i === 10 ? '2026-10-24T12:00:00Z' : null, ultimoAcesso: i === 10 ? null : `2026-10-${dois(18 - (i % 9))}T1${i % 10}:00:00Z`, limiteDeAlunos: i % 3 === 0 ? 40 : null,
  };
});
export const ROTAS_EQUIPE: RespostasApi = {
  'GET /usuarios': { corpo: MEMBROS },
  'GET /perfis': { corpo: PERFIS },
  'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
};

const ACOES = ['ALUNO_CRIADO', 'TREINO_PUBLICADO', 'DIETA_PUBLICADA', 'LOGIN_SUCESSO', 'MARCA_ALTERADA'];
const EVENTOS: EventoAuditoria[] = Array.from({ length: 50 }, (_, i) => ({
  id: `e-${i}`, usuarioId: `m-${i % 5}`, nomeUsuario: NOMES[i % 5], acao: ACOES[i % ACOES.length], entidade: 'aluno', entidadeId: null,
  resumo: 'Registro fictício de exemplo.', criadoEm: `2026-10-${dois(19 - (i % 18))}T1${i % 10}:${dois(i % 60)}:00Z`, objetoNome: `Aluno fictício ${dois((i % 12) + 1)}`,
}));
export const ROTAS_AUDITORIA: RespostasApi = {
  'GET /auditoria': { corpo: { itens: EVENTOS, total: 230, pagina: 0 } },
  'GET /auditoria/pessoas': { corpo: NOMES.slice(0, 5).map((nome, i) => ({ id: `m-${i}`, nome })) },
};

// ---- Contratos ----
const TEXTO_DO_CONTRATO = Array.from({ length: 6 }, (_, i) => `Cláusula ${i + 1}. Texto fictício do contrato, só para encher o modelo e conferir a tela.`).join('\n\n');
export const ROTAS_CONTRATOS: RespostasApi = {
  'GET /consultoria/contratos': { corpo: { prazoDias: 7 } },
  'GET /contratos/modelos': {
    corpo: Array.from({ length: 8 }, (_, i) => ({
      id: `k0000000-0000-4000-8000-0000000b${dois(i + 1)}00`, nome: `Modelo de contrato fictício ${dois(i + 1)}`, texto: TEXTO_DO_CONTRATO,
      arquivadoEm: null, versao: 1, atualizadoEm: '2026-10-10T12:00:00Z',
    })),
  },
  // A tela abre na aba "Contratos enviados" (08/12): é ela que a medida vê.
  'GET /contratos': {
    corpo: { total: 10, porSituacao: { PENDENTE: 4, ASSINADO: 3, CANCELADO: 3 }, itens: Array.from({ length: 10 }, (_, i): ContratoDaConsultoriaResumo => ({
      id: `k0000000-0000-4000-8000-0000000c${dois(i + 1)}00`, alunoId: `a0000000-0000-4000-8000-0000000c${dois(i + 1)}00`,
      alunoNome: `Aluno fictício ${dois(i + 1)}`, titulo: `Modelo de contrato fictício ${dois((i % 8) + 1)}`, origem: 'MODELO',
      signatario: i % 4 === 3 ? 'RESPONSAVEL' : 'ALUNO', situacao: (['PENDENTE', 'ASSINADO', 'CANCELADO'] as const)[i % 3],
      geradoEm: `2026-10-${dois(i + 1)}T15:00:00Z`, prazoAte: i % 3 === 0 ? `2026-10-${dois(i + 8)}T02:59:59Z` : null,
      assinadoEm: i % 3 === 1 ? `2026-10-${dois(i + 3)}T17:00:00Z` : null,
    })) },
  },
};

// ---- Layouts ----
const TIPOS_DOS_LAYOUTS = [['ANIVERSARIO', 'WHATSAPP'], ['BOAS_VINDAS_ACESSO', 'EMAIL'], ['COBRANCA', 'WHATSAPP'], ['AGENDA', 'IMPRESSAO']] as const;
export const ROTAS_LAYOUTS: RespostasApi = {
  'GET /layouts': {
    corpo: Array.from({ length: 10 }, (_, i): LayoutDeEnvio => ({
      id: `lay-0000-0000-4000-8000-0000000d${dois(i + 1)}00`, nome: `Layout fictício ${dois(i + 1)}`,
      tipoLayout: TIPOS_DOS_LAYOUTS[i % 4][0], tipoEnvio: TIPOS_DOS_LAYOUTS[i % 4][1], assunto: null,
      conteudo: 'Olá, #PESSOA.PRIMEIRO_NOME#!', metaModeloNome: null, metaModeloIdioma: null, metaVariaveis: null,
      ativo: true, padrao: i < 4, versao: 1, atualizadoEm: '2026-10-10T12:00:00Z',
    })),
  },
};
