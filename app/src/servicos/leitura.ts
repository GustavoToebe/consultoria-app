import { ErroApi } from '../api/cliente';
import type { EtapaDaLeitura, LeituraDto, RotasDaLeitura } from '../api/leituras';
import { INTERVALO_DA_LEITURA_MS, RecusaDaLeitura } from '../dominio/arquivoNoEditor';

/**
 * Espera a leitura única (`api/leituras`) ficar pronta; nada é gravado. Fechar a folha não cancela: o id pendente fica guardado
 * só na memória do app, pela chave de quem pediu (o editor ou o aluno), e a leitura é retomada ao reabrir.
 */

const pendentes = new Map<string, string>();
export const leituraPendente = (chave: string): string | undefined => pendentes.get(chave);
export const esquecerLeitura = (chave: string): void => { pendentes.delete(chave); };

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Quedas de conexão seguidas antes de desistir de perguntar (a leitura continua no servidor). */
const QUEDAS_TOLERADAS = 5;

/**
 * Espera a leitura terminar e devolve a proposta, que segue pendente até {@link esquecerLeitura} (usada ou descartada). `parou` responde `true` quando a tela fechou: a espera termina com `null` e a
 * leitura segue pendente. Falha do servidor vira {@link RecusaDaLeitura} com o texto dele.
 */
export async function acompanharLeitura<R>(
  chave: string,
  inicial: LeituraDto<R>,
  rotas: RotasDaLeitura<R>,
  { aoAndar, parou }: { aoAndar?: (etapa: EtapaDaLeitura | null) => void; parou?: () => boolean } = {},
): Promise<R | null> {
  pendentes.set(chave, inicial.id);
  let leitura = inicial;
  let quedas = 0;
  while (leitura.estado === 'NA_FILA' || leitura.estado === 'LENDO') {
    aoAndar?.(leitura.etapa);
    await esperar(INTERVALO_DA_LEITURA_MS);
    if (parou?.()) return null;
    try {
      leitura = await rotas.buscar(leitura.id);
      quedas = 0;
    } catch (e) {
      if (e instanceof ErroApi && e.semConexao && ++quedas < QUEDAS_TOLERADAS) continue;
      if (!(e instanceof ErroApi && e.semConexao)) pendentes.delete(chave);
      throw e;
    }
  }
  if (parou?.()) return null;
  if (leitura.estado === 'FALHOU' || !leitura.resultado) {
    pendentes.delete(chave);
    throw new RecusaDaLeitura(leitura.mensagem ?? 'Não deu para ler. Tente de novo.');
  }
  return leitura.resultado;
}
