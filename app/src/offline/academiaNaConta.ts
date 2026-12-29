/**
 * Envio da academia do aluno para a conta: busca, junta com o celular (`dominio/academiaSincronizada`) e envia o que falta.
 * Uma rodada por vez. Sem internet ou com erro nada se perde: o que está por enviar é a diferença entre o celular e
 * `academiaNaConta`, e a próxima chamada tenta de novo.
 */
import { mesclarAcademia, mesmaAcademia, lerAcademiaNaConta, type AcademiaNaConta, type EnvioDaAcademia, type RespostaDaAcademia } from '../dominio/academiaSincronizada';
import type { Preferencias } from '../dominio/preferencias';

export interface EfeitosDaAcademia {
  buscar: () => Promise<AcademiaNaConta>;
  enviar: (corpo: EnvioDaAcademia) => Promise<RespostaDaAcademia>;
  /** As preferências deste instante (lidas depois de cada espera: o aluno pode ter mudado algo). */
  ler: () => Pick<Preferencias, 'academia' | 'tipoDeEquipamentoPorExercicio' | 'academiaNaConta'>;
  guardar: (parcial: Partial<Preferencias>) => void;
  /** `false` depois de sair da área do aluno: a resposta que ainda vinha não pode virar envio com a conta de outra pessoa. */
  vivo: () => boolean;
}

export function criarSincronizacaoDaAcademia(efeitos: EfeitosDaAcademia): () => Promise<void> {
  let rodando = false;
  let deNovo = false;

  async function rodada() {
    // Conflito (outro celular gravou no meio): busca de novo e junta; três vezes bastam, o resto fica para a próxima.
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const servidor = lerAcademiaNaConta(await efeitos.buscar());
      if (!servidor || !efeitos.vivo()) return;
      const p = efeitos.ler();
      const junto = mesclarAcademia(p.academiaNaConta, { academia: p.academia, equipamentos: p.tipoDeEquipamentoPorExercicio }, servidor);
      efeitos.guardar({ academia: junto.academia, tipoDeEquipamentoPorExercicio: junto.equipamentos, academiaNaConta: servidor });
      if (mesmaAcademia(junto, servidor)) return;
      const resposta = await efeitos.enviar({ versaoBase: servidor.versao, ...junto });
      if (!efeitos.vivo()) return;
      if (resposta.situacao === 'ACEITO') {
        efeitos.guardar({ academiaNaConta: lerAcademiaNaConta(resposta.academia) });
        return;
      }
    }
  }

  return async () => {
    if (rodando) {
      deNovo = true;
      return;
    }
    rodando = true;
    try {
      do {
        deNovo = false;
        await rodada();
      } while (deNovo);
    } catch {
      // Sem internet ou API fora: fica por enviar.
    } finally {
      rodando = false;
    }
  };
}
