import { ehDesktop } from '../plataforma/ambiente';
import type { CopiaLocal } from '../ui/useCarregar';
import { chaveValorDesktop } from './repositorioDesktop';

/**
 * Última resposta do Início, no banco cifrado da conta (AES-256-GCM, `banco.rs`). Tem nome de aluno e dinheiro: sai no "Sair",
 * na sessão recusada e na troca de conta; com "Guardar dados neste computador" desligado o banco é só memória e nada vai ao
 * disco.
 */
const PREFIXO = 'copia-inicio:';
/** Sem as datas do período: um registro por consulta, e o de ontem serve para abrir hoje. */
const registro = (chave: string) => PREFIXO + chave.replace(/\d{4}-\d{2}-\d{2}/g, '*');

/** Cada apagamento muda a vez: resposta pedida antes dele não se grava depois (o banco aberto já pode ser de outra conta). */
let vez = 0;

const copiaDaVez = (minha: number): CopiaLocal => ({
  async ler(chave) {
    try {
      const texto = await chaveValorDesktop.ler(registro(chave));
      return texto ? (JSON.parse(texto) as { em: number; dados: unknown }) : null;
    } catch {
      // Sem banco aberto ou registro ilegível: é como não ter cópia.
      return null;
    }
  },
  guardar(chave, dados, em) {
    if (minha !== vez) return;
    void chaveValorDesktop.gravar(registro(chave), JSON.stringify({ em, dados })).catch(() => undefined);
  },
  apagar(chave) {
    void chaveValorDesktop.apagar([registro(chave)]).catch(() => undefined);
  },
});

/** Só no app de computador; fora dele o Início segue sem guardar nada. */
export const copiaDoInicio = (): CopiaLocal | undefined => (ehDesktop() ? copiaDaVez(vez) : undefined);

/** Apaga tudo o que o Início guardou no banco aberto agora. */
export async function apagarCopiaDoInicio(): Promise<void> {
  if (!ehDesktop()) return;
  vez += 1;
  const chaves = await chaveValorDesktop.chaves();
  await chaveValorDesktop.apagar(chaves.filter((chave) => chave.startsWith(PREFIXO)));
}
