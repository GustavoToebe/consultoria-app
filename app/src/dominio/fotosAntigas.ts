import { faixaDaRegra } from './datasValidas';
import { dataDaTela, hojeIso } from './formatos';
import { LIMITES_FOTO } from './fotosAtualizacao';

/**
 * Fotos antigas do aluno (migração de outra plataforma): regras puras, sem arquivo, câmera nem rede. A API confere tudo de
 * novo (data de 1900 até hoje em Brasília, posição, JPEG de até 1 MB); aqui o app só evita mandar o que seria recusado.
 * O espelho do servidor é `fotos/PosicaoDaFoto` e `fotos/FotoHistoricaService`.
 */
export type PosicaoDaFotoAntiga = 'FRENTE' | 'LADO_ESQUERDO' | 'LADO_DIREITO' | 'LADO' | 'COSTAS' | 'LIVRE';

export const POSICOES_DA_FOTO_ANTIGA: readonly { valor: PosicaoDaFotoAntiga; rotulo: string }[] = [
  { valor: 'FRENTE', rotulo: 'Frente' },
  { valor: 'LADO_ESQUERDO', rotulo: 'Lado esquerdo' },
  { valor: 'LADO_DIREITO', rotulo: 'Lado direito' },
  { valor: 'LADO', rotulo: 'Lado' },
  { valor: 'COSTAS', rotulo: 'Costas' },
  { valor: 'LIVRE', rotulo: 'Livre' },
];

/** As que a tela oferece (22/12), na ordem dos blocos; "Lado", sem dizer qual, só vale para as fotos já enviadas. */
const AO_ADICIONAR: readonly PosicaoDaFotoAntiga[] = ['FRENTE', 'COSTAS', 'LADO_DIREITO', 'LADO_ESQUERDO', 'LIVRE'];
export const POSICOES_AO_ADICIONAR = AO_ADICIONAR.map((valor) => ({ valor, rotulo: rotuloDaPosicaoAntiga(valor) }));

/** Quantas fotos cabem numa seleção da galeria (a API aceita 100 por aluno por dia). */
export const MAXIMO_DE_FOTOS_ANTIGAS_POR_VEZ = 20;

export function rotuloDaPosicaoAntiga(valor: PosicaoDaFotoAntiga | null | undefined): string {
  return POSICOES_DA_FOTO_ANTIGA.find((p) => p.valor === valor)?.rotulo ?? '';
}

/** O dia lido da própria foto (`dominio/dataDaFoto`, AAAA-MM-DD) como DD/MM/AAAA, ou vazio fora do que a API aceita. */
export function dataDaFotoParaCampo(iso: string | null | undefined, hoje: string = hojeIso()): string {
  const { minimo, maximo } = faixaDaRegra('REGISTRO', hoje);
  const texto = iso && iso >= minimo && iso <= maximo ? iso.split('-').reverse().join('/') : '';
  return texto && dataDaTela(texto) ? texto : '';
}

/**
 * Data que o aparelho informa do arquivo (`lastModified` do seletor, em ms), como DD/MM/AAAA, ou vazio quando não informa
 * ou ela cai fora do que a API aceita (futuro, ou antes de 1900). Vazio obriga a pessoa a informar: nunca "hoje" no escuro,
 * porque uma foto antiga com a data de hoje bagunçaria a linha do tempo.
 */
export function dataSugeridaDaFoto(ultimaModificacaoMs: number | null | undefined, hoje: string = hojeIso()): string {
  if (ultimaModificacaoMs == null || !Number.isFinite(ultimaModificacaoMs) || ultimaModificacaoMs <= 0) return '';
  return dataDaFotoParaCampo(hojeIso(new Date(ultimaModificacaoMs)), hoje);
}

export interface FotoAntigaEmEdicao {
  data: string;
  posicao: PosicaoDaFotoAntiga | null;
}

export interface ErrosDaFotoAntiga {
  data?: string;
  posicao?: string;
}

/** O que falta ou está errado numa foto antes de enviar; objeto vazio = pode enviar. A data é a da tela (DD/MM/AAAA). */
export function errosDaFotoAntiga(foto: FotoAntigaEmEdicao, hoje: string = hojeIso()): ErrosDaFotoAntiga {
  const erros: ErrosDaFotoAntiga = {};
  const iso = dataDaTela(foto.data);
  const { minimo, maximo } = faixaDaRegra('REGISTRO', hoje);
  if (!foto.data) erros.data = 'Falta a data';
  else if (!iso) erros.data = 'Data inválida.';
  else if (iso > maximo) erros.data = 'A data não pode ser futura.';
  else if (iso < minimo) erros.data = 'Data muito antiga.';
  if (!foto.posicao) erros.posicao = 'Falta a posição';
  return erros;
}

export const fotoAntigaPronta = (foto: FotoAntigaEmEdicao, hoje?: string): boolean => Object.keys(errosDaFotoAntiga(foto, hoje)).length === 0;

/** "3 de 5 fotos enviadas." / "5 fotos enviadas." / "Nenhuma foto enviada." para o aviso ao fim do lote. */
export function resumoDoEnvioDasFotosAntigas(enviadas: number, total: number): string {
  if (enviadas === 0) return 'Nenhuma foto foi enviada.';
  if (enviadas === total) return enviadas === 1 ? '1 foto enviada.' : `${enviadas} fotos enviadas.`;
  return `${enviadas} de ${total} fotos enviadas.`;
}

/** A pergunta ao fechar a janela com fotos escolhidas que ainda não subiram. */
export const perguntaDeSairSemEnviar = (fotos: number) => ({
  titulo: 'Sair sem enviar?',
  mensagem: fotos === 1 ? 'A foto escolhida ainda não foi enviada.' : `As ${fotos} fotos escolhidas ainda não foram enviadas.`,
  continuar: 'Continuar',
  sair: fotos === 1 ? 'Descartar foto' : 'Descartar fotos',
});

/** O botão do rodapé, com a conta certa. */
export const rotuloDoEnvio = (fotos: number): string => (fotos === 0 ? 'Enviar fotos' : fotos === 1 ? 'Enviar 1 foto' : `Enviar ${fotos} fotos`);

/** Os formatos e o limite da área de envio: 1 MB é o teto do que sobe, depois de reduzida no aparelho (`LIMITES_FOTO`). */
export const FORMATOS_DAS_FOTOS_ANTIGAS = 'JPG, PNG ou HEIC';
export const LIMITE_DAS_FOTOS_ANTIGAS = `até ${LIMITES_FOTO.bytesMaximo / 1_000_000} MB cada (o app reduz)`;

/** Como funciona (uma ideia por item, para a `ListaComIcones`). */
export const COMO_FUNCIONAM_AS_FOTOS_ANTIGAS = [
  'A data é lida da foto no aparelho. Você confere antes de enviar.',
  'O local da foto nunca é enviado.',
  'Entram na linha do tempo e na comparação, com o peso do dia.',
  'O aluno também vê. Comparar ou divulgar exige a autorização dele.',
] as const;
