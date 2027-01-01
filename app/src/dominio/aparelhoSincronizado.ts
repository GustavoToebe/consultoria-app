/**
 * Sincronização da memória de aparelhos (E1, 1C). Regra pura. O cadastro (apelido, ajustes, posições, arquivamento e as placas
 * da pilha) tem
 * versão: edição feita sobre versão antiga e diferente da do servidor vira conflito, para o aluno escolher. A última montagem
 * de cada exercício não é enviada: o servidor a tira das séries, e aqui vale a mais nova pela data do treino. Espelho de
 * `aparelhos/AparelhoDtos` (Java).
 */
import {
  maisNova, normalizarAparelhos, textoDoAjuste, type AjusteDoAparelho, type Aparelho, type PerfilDeResistencia, type UltimaMontagem,
} from './aparelho';
import { textoDaPilha, type PesosDaMaquina } from './pilhaDaMaquina';

export interface CadastroDoAparelho {
  apelido: string;
  ajustes: AjusteDoAparelho[];
  perfis: PerfilDeResistencia[];
  arquivado: boolean;
  /** Ausente no envio = o servidor mantém os que tem. */
  pesos?: PesosDaMaquina;
  /** Também: ausente = mantém; desfazer vai como `false`. */
  semDivisao?: boolean;
}
/** `GET /aluno/aparelhos`. */
export interface AparelhoDoServidor extends CadastroDoAparelho {
  id: string;
  versao: number;
  ultimas: Record<string, UltimaMontagem>;
}
export interface EdicaoDoAparelho extends CadastroDoAparelho {
  id: string;
  /** A versão do servidor sobre a qual a edição foi feita (0 = criado neste celular). */
  versaoBase: number;
}
export interface ResultadoDoAparelho {
  id: string;
  situacao: 'ACEITO' | 'CONFLITO' | 'RECUSADO';
  motivo: string | null;
  /** Como está no servidor depois do pedido (nulo se recusado). */
  aparelho: AparelhoDoServidor | null;
}

export type SituacaoDoAparelho = 'LOCAL' | 'ENVIADO' | 'CONFLITO' | 'FALHOU';

/** Como o aparelho fica neste celular. */
export interface AparelhoLocal extends Aparelho {
  /** Última versão do servidor que este celular conhece. */
  versao: number;
  situacao: SituacaoDoAparelho;
  /** Em `CONFLITO`: a cópia do servidor, para a prévia e a escolha. */
  conflito?: AparelhoDoServidor;
  motivo?: string;
  /** Conteúdos enviados sem resposta: se o servidor os devolver, é o nosso próprio envio, e não conflito. */
  semRetorno?: CadastroDoAparelho[];
}

const SEM_RETORNO_MAXIMO = 5;

export const cadastroDe = (a: Aparelho | CadastroDoAparelho): CadastroDoAparelho => ({
  apelido: a.apelido, ajustes: a.ajustes ?? [], perfis: a.perfis ?? [], arquivado: a.arquivado, ...(a.pesos && { pesos: a.pesos }),
  ...(a.semDivisao != null && { semDivisao: a.semDivisao }),
});

const assinatura = (c: Aparelho | CadastroDoAparelho) => {
  const { apelido, ajustes, perfis, arquivado, pesos, semDivisao } = cadastroDe(c);
  return JSON.stringify([apelido, ajustes.map((a) => [a.nome, a.posicao, a.limite ?? null]), perfis.map((p) => [p.id, p.rotulo]), arquivado,
    pesos ? [pesos.unidade, pesos.placas.map((p) => [p.kg, p.escrito])] : null, semDivisao === true]);
};
export const mesmoCadastro = (a: Aparelho | CadastroDoAparelho, b: Aparelho | CadastroDoAparelho) => assinatura(a) === assinatura(b);

function juntarUltimas(a: Record<string, UltimaMontagem>, b: Record<string, UltimaMontagem>): Record<string, UltimaMontagem> {
  const saida = { ...a };
  for (const [exercicioId, u] of Object.entries(b)) if (!saida[exercicioId] || maisNova(u, saida[exercicioId]!)) saida[exercicioId] = u;
  return saida;
}

/** A lista guardada no celular (ou lixo), conferida. */
export function lerAparelhosLocais(valor: unknown): AparelhoLocal[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((bruto) => {
    const [a] = normalizarAparelhos([bruto]);
    if (!a) return [];
    const o = bruto as Partial<AparelhoLocal>;
    const situacao = o.situacao === 'ENVIADO' || o.situacao === 'FALHOU' || (o.situacao === 'CONFLITO' && o.conflito) ? o.situacao : 'LOCAL';
    return [{
      ...a, versao: typeof o.versao === 'number' ? o.versao : 0, situacao,
      ...(o.conflito && situacao === 'CONFLITO' && { conflito: o.conflito }),
      ...(o.motivo && { motivo: o.motivo }),
      ...(Array.isArray(o.semRetorno) && { semRetorno: o.semRetorno }),
    }];
  });
}

/** Do servidor para o celular, sem nada pendente. */
function doServidor(s: AparelhoDoServidor, antes?: AparelhoLocal): AparelhoLocal | null {
  const [a] = normalizarAparelhos([{ ...s, ultimas: juntarUltimas(antes?.ultimas ?? {}, s.ultimas ?? {}) }]);
  return a ? { ...a, versao: s.versao, situacao: 'ENVIADO' } : null;
}

/**
 * Depois de uma mudança na tela (`lembrarMontagem`, `arquivarAparelho`): o que mudou de cadastro fica pendente de envio; só a
 * última montagem mudar não envia nada. Conflito sem escolha continua conflito.
 */
export function comPendencias(antes: readonly AparelhoLocal[], depois: readonly Aparelho[]): AparelhoLocal[] {
  return depois.map((d) => {
    const velho = antes.find((a) => a.id === d.id);
    if (!velho) return { ...d, versao: 0, situacao: 'LOCAL' };
    const novo: AparelhoLocal = { ...velho, ...d, versao: velho.versao, situacao: velho.situacao };
    if (mesmoCadastro(velho, d) || velho.situacao === 'CONFLITO') return novo;
    const { motivo: _motivo, ...resto } = novo;
    return { ...resto, situacao: 'LOCAL' };
  });
}

/** O que o `GET` trouxe junto com o que o celular tem (nada pendente se perde). */
export function fundirDoServidor(locais: readonly AparelhoLocal[], servidor: readonly AparelhoDoServidor[]): AparelhoLocal[] {
  const porId = new Map(locais.map((a) => [a.id, a]));
  for (const s of servidor) {
    const local = porId.get(s.id);
    const vindo = doServidor(s, local);
    if (!vindo) continue;
    // Resposta mais velha que a que já conhecemos (o GET saiu antes do envio): só as montagens interessam.
    if (!local || (s.versao >= local.versao && (local.situacao === 'ENVIADO' || mesmoCadastro(local, s)))) porId.set(s.id, vindo);
    else if (s.versao <= local.versao) porId.set(s.id, { ...local, ultimas: vindo.ultimas });
    else if (local.semRetorno?.some((c) => mesmoCadastro(c, s))) {
      const { semRetorno: _enviados, ...resto } = local;
      porId.set(s.id, { ...resto, ultimas: vindo.ultimas, versao: s.versao, situacao: 'LOCAL' });
    } else porId.set(s.id, { ...local, ultimas: vindo.ultimas, situacao: 'CONFLITO', conflito: s });
  }
  return [...porId.values()];
}

/** "Tentar de novo": o recusado volta à fila. */
export const reenviarAparelhos = (locais: readonly AparelhoLocal[]): AparelhoLocal[] =>
  locais.map((a) => {
    if (a.situacao !== 'FALHOU') return a;
    const { motivo: _motivo, ...resto } = a;
    return { ...resto, situacao: 'LOCAL' };
  });

export const edicoesPendentes = (locais: readonly AparelhoLocal[]): EdicaoDoAparelho[] =>
  locais.filter((a) => a.situacao === 'LOCAL').map((a) => ({ id: a.id, versaoBase: a.versao, ...cadastroDe(a) }));

/** Antes de enviar: guarda o que vai sair, para reconhecer o próprio envio se a resposta se perder. */
export const anotarEnvio = (locais: readonly AparelhoLocal[], enviadas: readonly EdicaoDoAparelho[]): AparelhoLocal[] =>
  locais.map((a) => {
    const e = enviadas.find((x) => x.id === a.id);
    if (!e) return a;
    const antes = (a.semRetorno ?? []).filter((c) => !mesmoCadastro(c, e));
    return { ...a, semRetorno: [...antes, cadastroDe(e)].slice(-SEM_RETORNO_MAXIMO) };
  });

/** Aplica a resposta do `POST`. O que o aluno editou enquanto o envio estava no ar continua pendente. */
export function aposEnvio(
  locais: readonly AparelhoLocal[], enviadas: readonly EdicaoDoAparelho[], resultados: readonly ResultadoDoAparelho[],
): AparelhoLocal[] {
  return locais.map((a) => {
    const r = resultados.find((x) => x.id === a.id);
    const enviada = enviadas.find((x) => x.id === a.id);
    if (!r || !enviada) return a;
    const { semRetorno, conflito: _conflito, motivo: _motivo, ...resto } = a;
    const igualAoEnviado = mesmoCadastro(a, enviada);
    if (r.situacao === 'RECUSADO') return { ...resto, situacao: igualAoEnviado ? 'FALHOU' : 'LOCAL', ...(r.motivo && { motivo: r.motivo }) };
    const s = r.aparelho;
    if (!s) return a;
    const ultimas = juntarUltimas(a.ultimas, s.ultimas ?? {});
    if (r.situacao === 'ACEITO') return { ...resto, ultimas, versao: s.versao, situacao: igualAoEnviado ? 'ENVIADO' : 'LOCAL' };
    // CONFLITO: se o servidor tem um envio nosso sem resposta, é só atualizar a base e mandar de novo.
    if (semRetorno?.some((c) => mesmoCadastro(c, s))) return { ...resto, ultimas, versao: s.versao, situacao: 'LOCAL' };
    return { ...resto, ultimas, situacao: 'CONFLITO', conflito: s };
  });
}

/** `APARELHO`: fica o deste celular (vai no próximo envio, sobre a versão do servidor). `SERVIDOR`: fica a cópia do servidor. */
export function resolverConflito(locais: readonly AparelhoLocal[], id: string, escolha: 'APARELHO' | 'SERVIDOR'): AparelhoLocal[] {
  return locais.map((a) => {
    if (a.id !== id || !a.conflito) return a;
    const { conflito, semRetorno: _enviados, ...resto } = a;
    // Sem a escolha da máquina aqui, vai `false`: ausente, o servidor manteria a dele.
    if (escolha === 'APARELHO') return { ...resto, semDivisao: a.semDivisao ?? false, versao: conflito.versao, situacao: 'LOCAL' };
    return doServidor(conflito, resto) ?? a;
  });
}

export interface DiferencaDoConflito {
  campo: 'Apelido' | 'Ajustes' | 'Posições' | 'Arquivado' | 'Pesos' | 'Divide o peso';
  aqui: string;
  servidor: string;
}

/** A prévia da escolha: só o que difere; vazio nos dois lados = "—". */
export function diferencasDoConflito(a: AparelhoLocal): DiferencaDoConflito[] {
  if (!a.conflito) return [];
  const linhas = (c: CadastroDoAparelho): [DiferencaDoConflito['campo'], string][] => [
    ['Apelido', c.apelido],
    ['Ajustes', c.ajustes.map(textoDoAjuste).join(' · ') || '—'],
    ['Posições', c.perfis.map((p) => p.rotulo).join(', ') || '—'],
    ['Arquivado', c.arquivado ? 'Sim' : 'Não'],
    ['Pesos', c.pesos ? textoDaPilha(c.pesos) : '—'],
    ['Divide o peso', c.semDivisao ? 'Não' : 'Sim'],
  ];
  const deLa = linhas(cadastroDe(a.conflito));
  return linhas(cadastroDe(a)).map(([campo, aqui], i) => ({ campo, aqui, servidor: deLa[i]![1] })).filter((d) => d.aqui !== d.servidor);
}
