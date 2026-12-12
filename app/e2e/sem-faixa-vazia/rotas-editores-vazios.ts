import type { RotaDoPainel } from './tipos';
import { MOBILIDADE_CHEIA_ID, MODELO_NOVO_ID, PLANO_NOVO_ID, ROTAS_DOS_EDITORES_VAZIOS, TREINO_UMA_SESSAO_ID } from '../editor-vazio.dados';

const api = ROTAS_DOS_EDITORES_VAZIOS;
const MODELO = 'treinador/planejamento/modelo/[id]/editar';

// Faixas que o plano novo tem por decisão (pedido de 11/12): a segunda medida não conta o que fica dentro de caixa alta, e
// o bloco crescido é exatamente o que foi pedido. O índice e a prévia na altura do conteúdo seguem a decisão de 01/12
// (Resumo sem caixa vazia); o item 2 do pedido (as três colunas até a base) ficou pendente de decisão do Gustavo, e estas
// faixas saem quando ele decidir. As outras três medidas (sobra, colunas, base) continuam valendo nessas resoluções.
// No treino sem sessões o bloco passou da metade da altura (e virou "caixa alta") desde 1920 quando a Configuração do
// plano veio recolhida (main de 11/12): o mesmo BLOCO, agora também em 1920 e 2560.
const BLOCO = 'bloco "Adicionar" crescido de propósito (pedido de 11/12): a área tracejada ocupa o vazio do plano novo com a ação no centro; o miolo da caixa alta fica vazio dos dois lados';
const INDICE = 'índice "Nesta página" com uma seção, na altura do conteúdo (01/12), mais curto que 60% da tela, como na Inscrição; pendente do Gustavo: o item 2 de 11/12 pede as colunas até a base';
const PREVIA = 'prévia "Como o aluno vê" com uma seção, na altura do que o aluno vê; pendente do Gustavo: o item 2 de 11/12 pede as colunas até a base';
const nos = (motivo: string, ...onde: string[]) => Object.fromEntries(onde.flatMap((r) => [[`${r} · aberto`, motivo], [`${r} · recolhido`, motivo]]));

/**
 * Editores com o plano NOVO (pedido de 11/12, editor vazio até a base): treino, dieta e mobilidade do aluno e os modelos do
 * Planejamento recém-criados, e a mobilidade com o máximo de seções (a coluna da esquerda mais alta que a janela). Além das
 * três medidas de sempre, a quarta (`ateABase`): a área de trabalho vai até a base da janela, nada rola por dentro cortando
 * havendo espaço e o que rola tem a barra fina do app. As medidas antigas só viam planos com conteúdo. Só dados fictícios.
 */
export const ROTAS_DOS_EDITORES_VAZIOS_NO_GUARDA: RotaDoPainel[] = [
  { arquivo: 'treinador/mobilidades/[id]/editar', nome: 'Plano novo · Mobilidade', caminho: `/treinador/mobilidades/${PLANO_NOVO_ID.mobilidade}/editar`, api, pronta: 'Adicionar próxima seção', ateABase: true,
    faixaAceitaEm: { '2560×1080 · aberto': INDICE } },
  { arquivo: 'treinador/mobilidades/[id]/editar', nome: 'Plano · Mobilidade · 10 seções', caminho: `/treinador/mobilidades/${MOBILIDADE_CHEIA_ID}/editar`, api, pronta: /Seção fictícia 10/, ateABase: true },
  { arquivo: 'treinador/treinos/[id]/editar', nome: 'Plano novo · Treino', caminho: `/treinador/treinos/${PLANO_NOVO_ID.treino}/editar`, api, pronta: /ainda não tem sessões/, ateABase: true,
    faixaAceitaEm: nos(BLOCO, '1920×1080', '2560×1080', '3440×1440') },
  { arquivo: 'treinador/treinos/[id]/editar', nome: 'Plano novo · Treino · 1 sessão vazia', caminho: `/treinador/treinos/${TREINO_UMA_SESSAO_ID}/editar`, api, pronta: 'Monte esta sessão', ateABase: true, faixaAceitaEm: nos(BLOCO, '3440×1440') },
  { arquivo: 'treinador/dietas/[id]/editar', nome: 'Plano novo · Dieta', caminho: `/treinador/dietas/${PLANO_NOVO_ID.dieta}/editar`, api, pronta: /Nenhuma refeição ainda/, ateABase: true },
  { arquivo: MODELO, nome: 'Modelo novo · Mobilidade', caminho: `/treinador/planejamento/modelo/${MODELO_NOVO_ID.mobilidade}/editar`, api, pronta: 'Adicionar próxima seção', ateABase: true,
    faixaAceitaEm: { ...nos(INDICE, '1920×1080'), '2560×1080 · aberto': INDICE, '2560×1080 · recolhido': PREVIA, ...nos(BLOCO, '3440×1440') } },
  { arquivo: MODELO, nome: 'Modelo novo · Semana de treino', caminho: `/treinador/planejamento/modelo/${MODELO_NOVO_ID.treino}/editar`, api, pronta: /ainda não tem sessões/, ateABase: true,
    faixaAceitaEm: nos(BLOCO, '1920×1080', '2560×1080', '3440×1440') },
  { arquivo: MODELO, nome: 'Modelo novo · Dieta', caminho: `/treinador/planejamento/modelo/${MODELO_NOVO_ID.dieta}/editar`, api, pronta: /Nenhuma refeição ainda/, ateABase: true },
];
