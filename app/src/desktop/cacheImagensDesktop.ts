export const LIMITE_ITENS_CACHE_IMAGENS_PADRAO = 32;
export const LIMITE_BYTES_CACHE_IMAGENS_PADRAO = 24 * 1024 * 1024;
export const LIMITE_SEGUNDO_PLANO_CACHE_IMAGENS_PADRAO = 8;

export interface OpcoesCacheImagensLru {
  limiteItens?: number;
  limiteBytes?: number;
}

export interface OpcoesGuardarImagem {
  abaId?: string;
}

interface EntradaCacheImagem {
  urlBlob: string;
  tamanhoBytes: number;
  abaId?: string;
}

function revogarUrlBlobSegura(urlBlob: string): void {
  if (!urlBlob) return;
  try {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(urlBlob);
    }
  } catch {
    // Ambiente sem suporte ou URL já revogada.
  }
}

function normalizarBytes(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Math.floor(valor);
}

/**
 * Cache LRU controlado para imagens e Blob URLs no Overtraining Desktop.
 * Evicta automaticamente os itens menos recentes por quantidade e por memória,
 * revogando sempre as URLs com `URL.revokeObjectURL` para evitar vazamento de Blob.
 */
export class CacheImagensLru {
  private readonly limiteItens: number;
  private readonly limiteBytes: number;
  private readonly entradas = new Map<string, EntradaCacheImagem>();
  private bytesAtuais = 0;

  constructor(opcoes?: OpcoesCacheImagensLru) {
    this.limiteItens = Math.max(
      1,
      Math.floor(opcoes?.limiteItens ?? LIMITE_ITENS_CACHE_IMAGENS_PADRAO),
    );
    this.limiteBytes = Math.max(
      1,
      Math.floor(opcoes?.limiteBytes ?? LIMITE_BYTES_CACHE_IMAGENS_PADRAO),
    );
  }

  get tamanho(): number {
    return this.entradas.size;
  }

  get bytesEmUso(): number {
    return this.bytesAtuais;
  }

  /**
   * Retorna a Blob URL associada à chave e promove a entrada para a mais recente (LRU).
   */
  obter(chave: string): string | undefined {
    const entrada = this.entradas.get(chave);
    if (!entrada) return undefined;
    this.entradas.delete(chave);
    this.entradas.set(chave, entrada);
    return entrada.urlBlob;
  }

  /**
   * Armazena uma Blob URL com seu tamanho estimado em bytes e aplica evicção LRU
   * respeitando o limite de itens e o orçamento de bytes.
   */
  guardar(
    chave: string,
    urlBlob: string,
    tamanhoBytes: number,
    opcoes?: OpcoesGuardarImagem,
  ): void {
    const bytes = normalizarBytes(tamanhoBytes);
    const anterior = this.entradas.get(chave);
    if (anterior) {
      this.bytesAtuais = Math.max(0, this.bytesAtuais - anterior.tamanhoBytes);
      this.entradas.delete(chave);
      if (anterior.urlBlob !== urlBlob) {
        revogarUrlBlobSegura(anterior.urlBlob);
      }
    }

    this.entradas.set(chave, {
      urlBlob,
      tamanhoBytes: bytes,
      abaId: opcoes?.abaId,
    });
    this.bytesAtuais += bytes;

    this.evictarExcedente(chave);
  }

  /**
   * Remove uma entrada específica e revoga sua Blob URL.
   */
  remover(chave: string): boolean {
    const entrada = this.entradas.get(chave);
    if (!entrada) return false;
    this.entradas.delete(chave);
    this.bytesAtuais = Math.max(0, this.bytesAtuais - entrada.tamanhoBytes);
    revogarUrlBlobSegura(entrada.urlBlob);
    return true;
  }

  /**
   * Libera todas as entradas associadas a uma aba fechada ou hibernada.
   */
  limparPorAba(abaId: string): number {
    if (!abaId) return 0;
    let removidas = 0;
    for (const [chave, entrada] of [...this.entradas.entries()]) {
      if (entrada.abaId === abaId) {
        this.entradas.delete(chave);
        this.bytesAtuais = Math.max(0, this.bytesAtuais - entrada.tamanhoBytes);
        revogarUrlBlobSegura(entrada.urlBlob);
        removidas += 1;
      }
    }
    return removidas;
  }

  /**
   * Reduz o cache para no máximo `limite` entradas mais recentes (padrão 8)
   * quando a janela do desktop entra em segundo plano ou vai para a bandeja.
   */
  reduzirParaSegundoPlano(limite = LIMITE_SEGUNDO_PLANO_CACHE_IMAGENS_PADRAO): number {
    const alvo = Math.max(0, Math.floor(limite));
    let removidas = 0;
    while (this.entradas.size > alvo) {
      const maisAntiga = this.entradas.keys().next();
      if (maisAntiga.done) break;
      if (this.remover(maisAntiga.value)) {
        removidas += 1;
      }
    }
    return removidas;
  }

  /**
   * Revoga todas as Blob URLs e esvazia completamente o cache.
   * Deve ser chamado no logout e na troca de conta para garantir isolamento LGPD.
   */
  limparTudo(): void {
    for (const entrada of this.entradas.values()) {
      revogarUrlBlobSegura(entrada.urlBlob);
    }
    this.entradas.clear();
    this.bytesAtuais = 0;
  }

  private evictarExcedente(chaveRecemGuardada: string): void {
    while (
      this.entradas.size > 1 &&
      (this.entradas.size > this.limiteItens || this.bytesAtuais > this.limiteBytes)
    ) {
      const iterador = this.entradas.keys();
      let candidato = iterador.next();
      if (!candidato.done && candidato.value === chaveRecemGuardada) {
        candidato = iterador.next();
      }
      if (candidato.done) break;
      this.remover(candidato.value);
    }
  }
}

export const cacheImagensDesktop = new CacheImagensLru();
