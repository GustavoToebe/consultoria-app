import type { PerfilDaSessao } from '../dominio/perfilDaSessao';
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

/** Cada apagamento e cada troca de acesso muda a vez: resposta pedida antes não se grava depois (pode ser outra conta). */
let vez = 0;
/** Permissões e a trava "Só os próprios alunos" de quem está na conta; cada registro leva a sua. */
let acesso = '';

const acessoDe = ({ permissoes, perfil }: Pick<PerfilDaSessao, 'permissoes' | 'perfil'>) =>
  JSON.stringify([permissoes ? [...permissoes].sort() : null, perfil?.soAlunosProprios === true]);

/** Nulo = não há, sem banco aberto ou ilegível: é como não ter cópia. */
async function lerRegistro(chave: string): Promise<{ em: number; dados: unknown; acesso?: string } | null> {
  try {
    const texto = await chaveValorDesktop.ler(chave);
    return texto ? (JSON.parse(texto) as { em: number; dados: unknown; acesso?: string }) : null;
  } catch {
    return null;
  }
}

const apagarRegistros = (chaves: string[]) => void chaveValorDesktop.apagar(chaves).catch(() => undefined);

const copiaDaVez = (minha: number): CopiaLocal => ({
  async ler(chave) {
    const guardado = await lerRegistro(registro(chave));
    if (!guardado) return null;
    if (guardado.acesso === acesso) return { em: guardado.em, dados: guardado.dados };
    apagarRegistros([registro(chave)]);
    return null;
  },
  guardar(chave, dados, em) {
    if (minha !== vez) return;
    void chaveValorDesktop.gravar(registro(chave), JSON.stringify({ em, dados, acesso })).catch(() => undefined);
  },
  apagar(chave) {
    if (minha === vez) apagarRegistros([registro(chave)]);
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

/**
 * O perfil chegou (abertura ou `/eu` novo): com outra permissão ou a trava ligada ou desligada, o que foi guardado sai, mesmo
 * o de consulta que a tela já não faz. A vez muda antes do primeiro `await`.
 */
export async function conciliarCopiaDoInicio(perfil: Pick<PerfilDaSessao, 'permissoes' | 'perfil'>): Promise<void> {
  if (!ehDesktop()) return;
  const novo = acessoDe(perfil);
  if (novo !== acesso) {
    vez += 1;
    acesso = novo;
  }
  const velhas: string[] = [];
  for (const chave of await chaveValorDesktop.chaves()) {
    if (chave.startsWith(PREFIXO) && (await lerRegistro(chave))?.acesso !== novo) velhas.push(chave);
  }
  if (velhas.length) await chaveValorDesktop.apagar(velhas);
}
