import { ESPERA_MAXIMA_DA_LEITURA_MS, INTERVALO_DA_LEITURA_MS } from '../dominio/arquivoNoEditor';
import { ErroDoApp } from '../ui/erros';
import { adicionarArquivo, cancelarSessao, criarSessao, obterSessao, processarSessao, type SessaoDetalhe } from './importacaoAssistida';

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Lê um arquivo pela importação assistida só para trazer o conteúdo ao editor: cria uma sessão, envia, processa, espera
 * terminar e devolve a sessão lida. A sessão sempre é cancelada no fim (o treinador não vê "Importações em aberto" por
 * causa disto) e nada é gravado em aluno nem em plano. `cancelarSessao` que falha não derruba a leitura: a sessão vence sozinha.
 */
export async function lerArquivoParaOEditor(dados: FormData): Promise<SessaoDetalhe> {
  const sessao = await criarSessao();
  try {
    await adicionarArquivo(sessao.id, dados);
    let lida = await processarSessao(sessao.id);
    const limite = Date.now() + ESPERA_MAXIMA_DA_LEITURA_MS;
    while (lida.estado === 'PROCESSANDO' || lida.estado === 'RECEBENDO') {
      if (Date.now() > limite) throw new ErroDoApp('A leitura do arquivo demorou demais. Tente de novo ou use a importação assistida.');
      await esperar(INTERVALO_DA_LEITURA_MS);
      lida = await obterSessao(sessao.id);
    }
    return lida;
  } finally {
    await cancelarSessao(sessao.id).catch(() => undefined);
  }
}
