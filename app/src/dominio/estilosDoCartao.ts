import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Proporcao } from './cartaoDoTreino';

/** Os estilos da imagem de compartilhar. Estilo novo: uma linha aqui e o desenho em `aluno/cartao/estilos`; a tela não muda. */
export const ESTILOS_DO_CARTAO = [
  { id: 'padrao', rotulo: 'Padrão' },
  { id: 'neon-retro', rotulo: 'Neon retrô' },
  { id: 'fofo-sombrio', rotulo: 'Fofo sombrio' },
  { id: 'acido', rotulo: 'Ácido' },
  { id: 'cibersigilismo', rotulo: 'Cibersigilismo' },
  { id: 'neo-tribal', rotulo: 'Neo-tribal' },
  { id: 'death-metal', rotulo: 'Death metal' },
] as const;

export type EstiloDoCartao = (typeof ESTILOS_DO_CARTAO)[number]['id'];
export type EstiloComArte = Exclude<EstiloDoCartao, 'padrao'>;

export interface JanelaDaFoto { x: number; y: number; largura: number; altura: number; raio: number }

const inteira = (altura: number): JanelaDaFoto => ({ x: 0, y: 0, largura: 360, altura, raio: 0 });
const DE_PONTA_A_PONTA = { '9:16': inteira(640), '4:5': inteira(450) };

/** Onde a foto do aluno entra em cada estilo, num cartão de 360 de largura. */
export const JANELA_DA_FOTO: Record<EstiloComArte, Record<Proporcao, JanelaDaFoto>> = {
  'neon-retro': { '9:16': { x: 32, y: 90, largura: 296, altura: 338, raio: 0 }, '4:5': { x: 32, y: 82, largura: 296, altura: 188, raio: 0 } },
  'fofo-sombrio': { '9:16': { x: 30, y: 58, largura: 300, altura: 376, raio: 28 }, '4:5': { x: 30, y: 52, largura: 300, altura: 220, raio: 28 } },
  acido: { '9:16': { x: 24, y: 60, largura: 312, altura: 340, raio: 0 }, '4:5': { x: 24, y: 58, largura: 312, altura: 196, raio: 0 } },
  cibersigilismo: DE_PONTA_A_PONTA,
  'neo-tribal': DE_PONTA_A_PONTA,
  'death-metal': DE_PONTA_A_PONTA,
};

/** Nos de foto inteira, a altura (de 0 a 1) em que os textos começam: o "Ajustar foto" mostra o lugar. Nos de janela, a foto não leva texto. */
export const INICIO_DOS_TEXTOS_NA_FOTO: Partial<Record<EstiloComArte, Record<Proporcao, number>>> = {
  cibersigilismo: { '9:16': 0.82, '4:5': 0.74 },
  'neo-tribal': { '9:16': 0.69, '4:5': 0.56 },
  'death-metal': { '9:16': 0.63, '4:5': 0.66 },
};

const chaveDoEstilo = (usuarioId: string) => `treinos:${usuarioId}:estilo-do-cartao`;

/** Último estilo usado neste aparelho; sem valor, valor desconhecido ou erro = Padrão. Nunca lança. */
export async function lerEstiloDoCartao(usuarioId: string): Promise<EstiloDoCartao> {
  try {
    const guardado = await AsyncStorage.getItem(chaveDoEstilo(usuarioId));
    return ESTILOS_DO_CARTAO.find((e) => e.id === guardado)?.id ?? 'padrao';
  } catch {
    return 'padrao';
  }
}

/** Nunca lança: sem gravar, só abre no Padrão da próxima vez. */
export async function guardarEstiloDoCartao(usuarioId: string, estilo: EstiloDoCartao): Promise<void> {
  try {
    await AsyncStorage.setItem(chaveDoEstilo(usuarioId), estilo);
  } catch {
    // preferência de conveniência: não há o que avisar
  }
}
