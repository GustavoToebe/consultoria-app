import { Copy, Plus, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import {
  AJUSTES_MAXIMO, APELIDO_MAXIMO, aparelhosDoExercicio, copiarLado, formularioDaMontagem, montagemDoFormulario,
  NOME_DO_AJUSTE_MAXIMO, perfilNovo, perfisDoFormulario, PERFIS_MAXIMO, ROTULO_DO_PERFIL_MAXIMO, SUPORTES_MAXIMO, resumoDasAnilhas, semAparelho, subtotalDoLado, suporteNovo,
  type FormularioDaMontagem, type MontagemDoAparelho, type PerfilDeResistencia, type SuporteDeAnilhas,
} from '../dominio/aparelho';
import { diferencasDoConflito, type AparelhoLocal } from '../dominio/aparelhoSincronizado';
import { cargaDigitada, leituraDaCarga, type MudancaDaCarga } from '../dominio/cargaDigitada';
import { novoUid } from '../dominio/uid';
import { textoDaCarga, unidadeColada } from '../dominio/unidadeDeCarga';
import { useAparelhosDoAluno } from '../offline/AlunoProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { CampoNumerico } from '../ui/Campos';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Escolha } from '../ui/Escolha';
import { Alerta } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { Texto } from '../ui/Texto';
import { focarPrimeiroComErro } from '../ui/erros';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import type { CargaDaMontagem } from './AparelhoDaSerie';
import { CamposDaCargaExtra } from './CargaExtraDaSerie';
import { EscolhaDeAnilhas } from './EscolhaDeAnilhas';

const NOVO = 'novo';
const AJUSTES_COMUNS = ['Banco', 'Encosto'] as const;
const SEM_POSICAO = '';

/**
 * "Montagem" da série (`docs/planos/videos-plano-unico-23-12.md` 1B): escolher ou cadastrar o aparelho por apelido, os ajustes
 * (posição e total opcional), o seletor de resistência (só em máquina que tem) e a carga: "Pino + extra" (base e adicional) ou
 * "Anilhas por lado". O aparelho é opcional para quem só quer a carga extra. O apelido editado renomeia o aparelho; arquivar
 * tira da lista (as séries já registradas guardam a cópia delas). Nada muda na série antes de "Usar na série".
 */
export function FolhaDoAparelho({ numero, exercicioId, exercicio, atual, carga, aoUsar, aoArquivar, aoFechar }: {
  numero: number;
  /** Nulo = sem memória de aparelho (fora da biblioteca ou prévia): só a carga extra. */
  exercicioId: string | null;
  exercicio: string;
  /** A montagem da série (ou a sugerida): a folha abre nela. */
  atual: MontagemDoAparelho | null;
  carga: CargaDaMontagem;
  /** Carga nula = a da série não muda (só o aparelho ou os ajustes mudaram). */
  aoUsar: (m: MontagemDoAparelho | null, carga: MudancaDaCarga | null, perfis: PerfilDeResistencia[]) => void;
  aoArquivar: (aparelhoId: string) => void;
  aoFechar: () => void;
}) {
  const { aparelhos, resolverConflito } = useAparelhosDoAluno();
  const unidade = useUnidadeDeCarga();
  const { pesoDaPlacaKg } = carga;
  // Em placas, ou sem aparelho, não há anilhas por lado.
  const semAnilhas = pesoDaPlacaKg != null || !exercicioId;
  const lista = exercicioId ? aparelhosDoExercicio(aparelhos, exercicioId) : [];
  const guardado = atual ? aparelhos.find((a) => a.id === atual.aparelhoId) : undefined;
  // De um aparelho que este celular ainda não conhece (veio do servidor): o id dele continua e ele aparece na escolha.
  const doServidor = atual && !guardado ? atual : null;
  // Arquivado abre como "novo"; o apelido igual o traz de volta (abaixo).
  const [id, setId] = useState(() => (atual && !guardado?.arquivado ? atual.aparelhoId : NOVO));
  const [idNovo] = useState(novoUid);
  const [partida, setPartida] = useState(() => formularioDaMontagem(atual, semAnilhas, guardado?.arquivado ? [] : guardado?.perfis));
  const [editandoPosicoes, setEditandoPosicoes] = useState(false);
  const [f, setF] = useState(partida);
  const [tentou, setTentou] = useState(false);
  const [cargaDePartida] = useState(() => cargaDigitada(carga.valor, carga.extra, unidade, pesoDaPlacaKg));
  const [digitada, setDigitada] = useState(cargaDePartida);
  const [cargaInvalida, setCargaInvalida] = useState(false);
  const campoDoApelido = useRef<TextInput>(null);
  const comExtra = carga.podeExtra && !f.comAnilhas;
  const leitura = leituraDaCarga(digitada, pesoDaPlacaKg);
  const mexeuNaCarga = JSON.stringify(digitada) !== JSON.stringify(cargaDePartida);
  const alterado = JSON.stringify(f) !== JSON.stringify(partida) || (comExtra && (mexeuNaCarga || cargaInvalida));
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);
  const mudar = (parcial: Partial<FormularioDaMontagem>) => setF((antes) => ({ ...antes, ...parcial }));
  // Digitar o apelido de um arquivado reaproveita o id dele (é o mesmo aparelho de volta).
  const arquivado = id === NOVO ? aparelhos.find((a) => a.arquivado && a.apelido.toLowerCase() === f.apelido.trim().toLowerCase()) : undefined;
  const idFinal = id === NOVO ? (arquivado?.id ?? idNovo) : id;
  const { montagem, erros } = montagemDoFormulario(f, idFinal);
  const perfis = perfisDoFormulario(f);

  const escolher = (novo: string) => {
    const a = aparelhos.find((x) => x.id === novo);
    // A última montagem dele neste exercício; sem ela, só os ajustes de outro exercício (as anilhas não passam).
    const deOutro = Object.values(a?.ultimas ?? {}).sort((x, y) => (x.data < y.data ? 1 : -1))[0]?.montagem;
    const daqui = (exercicioId ? a?.ultimas[exercicioId]?.montagem : null) ?? (deOutro ? { ...deOutro, esquerdo: [], direito: [] } : null) ?? (novo === doServidor?.aparelhoId ? doServidor : null);
    const proximo = { ...formularioDaMontagem(daqui, semAnilhas, a?.perfis), apelido: a?.apelido ?? daqui?.apelido ?? '' };
    setEditandoPosicoes(false);
    setId(novo);
    setPartida(proximo);
    setF(proximo);
    setTentou(false);
  };
  const escolherVersao = (a: AparelhoLocal, escolha: 'APARELHO' | 'SERVIDOR') => {
    void resolverConflito(a.id, escolha);
    const c = a.conflito;
    if (escolha !== 'SERVIDOR' || !c || a.id !== id) return;
    if (c.arquivado) return escolher(NOVO);
    // O formulário aberto passa a mostrar a cópia escolhida: "Usar na série" não pode devolver o apelido antigo à fila.
    const deLa = formularioDaMontagem({ aparelhoId: a.id, apelido: c.apelido, ajustes: c.ajustes, esquerdo: [], direito: [] }, semAnilhas, c.perfis);
    const aplicar = (x: FormularioDaMontagem): FormularioDaMontagem => ({
      ...x, apelido: deLa.apelido, ajustes: deLa.ajustes, perfis: deLa.perfis, perfilId: deLa.perfis.some((p) => p.id === x.perfilId) ? x.perfilId : null,
    });
    setF(aplicar);
    setPartida(aplicar);
  };
  const usar = () => {
    setTentou(true);
    if (comExtra && (cargaInvalida || leitura.erro || leitura.faltaABase)) return;
    // A base que a série já tinha (ou a sugestão) não vira carga digitada só porque a folha abriu.
    const mudanca = comExtra && mexeuNaCarga ? (leitura.mudanca ?? { carga: null, cargaExtra: null, placas: null })
      // Um lado só de anilhas: a carga fica a que estava, sem a composição que valia no pino.
      : f.comAnilhas && carga.extra ? { carga: carga.valor, cargaExtra: null, placas: null } : null;
    // Só a carga extra: o aparelho é opcional.
    const soACarga = !exercicioId || (id === NOVO && semAparelho(f) && (mudanca != null || (comExtra && carga.extra != null)));
    if (soACarga || montagem) return aoUsar(soACarga ? null : montagem, mudanca, perfis);
    focarPrimeiroComErro({ apelido: erros.apelido ?? '' }, [['apelido', campoDoApelido]]);
  };

  const lado = (chave: 'esquerdo' | 'direito', nome: string) => {
    const suportes = f[chave];
    const trocar = (i: number, s: SuporteDeAnilhas) => mudar({ [chave]: suportes.map((x, j) => (j === i ? s : x)) });
    const subtotal = subtotalDoLado(suportes);
    return (
      <View style={estilos.secao} role="group" aria-label={`Lado ${nome}`}>
        <Texto variante="bloco" nivel={3}>Lado {nome}</Texto>
        {suportes.map((s, i) => {
          const deQual = `do suporte ${i + 1}, lado ${nome}`;
          return (
            <View key={i} style={estilos.suporte}>
              <View style={estilos.linha}>
                <View style={estilos.campo}>
                  <Campo rotulo={`Suporte ${i + 1}`} rotuloAcessivel={`Nome ${deQual}`} valor={s.nome} maxLength={NOME_DO_AJUSTE_MAXIMO} aoMudar={(v) => trocar(i, { ...s, nome: v })} />
                </View>
                {suportes.length > 1 ? <IconeBotao Icone={X} rotulo={`Remover o suporte ${i + 1}, lado ${nome}`} aoTocar={() => mudar({ [chave]: suportes.filter((_, j) => j !== i) })} /> : null}
              </View>
              <EscolhaDeAnilhas anilhas={s.anilhas} de={deQual} aoMudar={(anilhas) => trocar(i, { ...s, anilhas })} />
            </View>
          );
        })}
        {suportes.length < SUPORTES_MAXIMO ? (
          <View style={estilos.chips}>
            <Botao rotulo="Adicionar suporte" rotuloAcessivel={`Adicionar suporte no lado ${nome}`} tipo="acao" tamanho="pequeno" Icone={Plus} aoTocar={() => mudar({ [chave]: [...suportes, suporteNovo(suportes)] })} />
          </View>
        ) : null}
        <Texto numerico variante="rotulo" accessibilityLiveRegion="polite">Subtotal do lado {nome}: {subtotal == null ? '—' : textoDaCarga(subtotal, unidade)}</Texto>
      </View>
    );
  };
  // A soma fica junto do "Usar na série" e não depende do apelido; com um lado só o total é ausente, nunca o dobro.
  const resumo = f.comAnilhas ? resumoDasAnilhas({ aparelhoId: '', apelido: '', ajustes: [], esquerdo: f.esquerdo, direito: f.direito }, unidade) : null;
  const somaDoExtra = leitura.mudanca?.cargaExtra ? unidadeColada(textoDaCarga(leitura.mudanca.carga, unidade)) : '—';
  const status = f.comAnilhas ? (resumo ? `${resumo.texto}${resumo.total == null ? ' • total —' : ''}` : 'Total: —')
    : comExtra && leitura.adicional.valor != null ? `Soma: ${somaDoExtra}` : null;
  const opcoes = [...lista.map((a) => ({ valor: a.id, rotulo: a.apelido })), ...(doServidor ? [{ valor: doServidor.aparelhoId, rotulo: doServidor.apelido }] : [])];

  return (
    <Folha visivel lateral detalhe titulo="Montagem" subtitulo={exercicio} aoFechar={fechar}
      statusDoRodape={status ? <Texto numerico variante="rotulo" accessibilityLiveRegion="polite">{status}</Texto> : null}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Usar na série" rotuloAcessivel={`Usar na série ${numero}`} aoTocar={usar} />
      </>}>
      {exercicioId ? <>
      {aparelhos.filter((a) => a.conflito).map((a) => (
        <View key={a.id} style={estilos.secao}>
          <Alerta tom="atencao" titulo={`"${a.apelido}" mudou em outro aparelho`} texto="Escolha qual versão do cadastro fica. As séries registradas não mudam.">
            {diferencasDoConflito(a).map((d) => (
              <View key={d.campo}>
                <Texto variante="rotulo">{d.campo}</Texto>
                <Texto variante="pequeno">Neste aparelho: {d.aqui}</Texto>
                <Texto variante="pequeno">No servidor: {d.servidor}</Texto>
              </View>
            ))}
            <View style={estilos.chips}>
              <Botao rotulo="Ficar com o deste aparelho" rotuloAcessivel={`Ficar com o ${a.apelido} deste aparelho`} tipo="secundario" tamanho="pequeno" aoTocar={() => escolherVersao(a, 'APARELHO')} />
              <Botao rotulo="Ficar com o do servidor" rotuloAcessivel={`Ficar com o ${a.apelido} do servidor`} tipo="secundario" tamanho="pequeno" aoTocar={() => escolherVersao(a, 'SERVIDOR')} />
            </View>
          </Alerta>
        </View>
      ))}
      <View style={estilos.secao}>
        {opcoes.length ? (
          <ChipsDeUmaOpcao rotulo="Qual aparelho" opcoes={[...opcoes, { valor: NOVO, rotulo: 'Novo aparelho' }]} valor={id} aoMudar={escolher} />
        ) : null}
        <Campo ref={campoDoApelido} rotulo="Apelido do aparelho" valor={f.apelido} maxLength={APELIDO_MAXIMO} placeholder="Ex.: Inclinado A" aoMudar={(v) => mudar({ apelido: v })} erro={tentou ? erros.apelido ?? null : null} />
        {lista.some((a) => a.id === id) ? (
          <View style={estilos.chips}>
            <Botao rotulo="Arquivar aparelho" tipo="fantasma" tamanho="pequeno" aoTocar={() => { aoArquivar(id); escolher(NOVO); }} />
          </View>
        ) : null}
      </View>

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Ajustes</Texto>
        {f.ajustes.map((a, i) => {
          const trocar = (parcial: Partial<typeof a>) => mudar({ ajustes: f.ajustes.map((x, j) => (j === i ? { ...x, ...parcial } : x)) });
          const qual = a.nome.trim() || `ajuste ${i + 1}`;
          return (
            <View key={i} style={estilos.linha}>
              <View style={estilos.campo}>
                <Campo rotulo="Ajuste" rotuloAcessivel={`Nome do ajuste ${i + 1}`} valor={a.nome} maxLength={NOME_DO_AJUSTE_MAXIMO} aoMudar={(v) => trocar({ nome: v })} />
              </View>
              <View style={estilos.numero}>
                <CampoNumerico rotulo="Posição" rotuloAcessivel={`Posição de ${qual}`} inteiro valor={a.posicao} aoMudar={(v) => trocar({ posicao: v })} />
              </View>
              <View style={estilos.numero}>
                <CampoNumerico rotulo="De" rotuloAcessivel={`Total de posições de ${qual}`} inteiro valor={a.limite} aoMudar={(v) => trocar({ limite: v })} />
              </View>
              <IconeBotao Icone={X} rotulo={`Remover ${qual}`} aoTocar={() => mudar({ ajustes: f.ajustes.filter((_, j) => j !== i) })} />
            </View>
          );
        })}
        {tentou && erros.ajustes ? <MensagemDeErro erro={erros.ajustes} /> : null}
        {f.ajustes.length < AJUSTES_MAXIMO ? (
          <View style={estilos.chips}>
            {[...AJUSTES_COMUNS.filter((n) => !f.ajustes.some((a) => a.nome === n)), ''].map((n) => (
              <Botao key={n} rotulo={n || 'Outro ajuste'} rotuloAcessivel={`Adicionar ajuste ${n || 'de outro nome'}`} tipo="acao" tamanho="pequeno" Icone={Plus}
                aoTocar={() => mudar({ ajustes: [...f.ajustes, { nome: n, posicao: null, limite: null }] })} />
            ))}
          </View>
        ) : null}
      </View>

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Seletor de resistência</Texto>
        {f.perfis.length ? null : <Texto variante="pequeno">Só em máquina com posições (came). Use a numeração ou o nome que está nela.</Texto>}
        {perfis.length ? (
          <ChipsDeUmaOpcao rotulo="Posição nesta série" opcoes={[...perfis.map((p) => ({ valor: p.id, rotulo: p.rotulo })), { valor: SEM_POSICAO, rotulo: 'Não informar' }]}
            valor={f.perfilId ?? SEM_POSICAO} aoMudar={(v) => mudar({ perfilId: v === SEM_POSICAO ? null : v })} />
        ) : null}
        {editandoPosicoes ? f.perfis.map((p, i) => (
          <View key={p.id} style={estilos.linha}>
            <View style={estilos.campo}>
              <Campo rotulo={`Nome da posição ${i + 1}`} valor={p.rotulo} maxLength={ROTULO_DO_PERFIL_MAXIMO}
                aoMudar={(v) => mudar({ perfis: f.perfis.map((x) => (x.id === p.id ? { ...x, rotulo: v } : x)) })} />
            </View>
            <IconeBotao Icone={X} rotulo={`Remover a posição ${i + 1}`} aoTocar={() => mudar({ perfis: f.perfis.filter((x) => x.id !== p.id) })} />
          </View>
        )) : null}
        <View style={estilos.chips}>
          {f.perfis.length < PERFIS_MAXIMO ? (
            <Botao rotulo="Adicionar posição" tipo="acao" tamanho="pequeno" Icone={Plus}
              aoTocar={() => { setEditandoPosicoes(true); mudar({ perfis: [...f.perfis, perfilNovo(f.perfis, novoUid())] }); }} />
          ) : null}
          {f.perfis.length && !editandoPosicoes ? <Botao rotulo="Editar posições" tipo="fantasma" tamanho="pequeno" aoTocar={() => setEditandoPosicoes(true)} /> : null}
        </View>
      </View>

      </> : null}

      {semAnilhas ? null : (
        <View style={estilos.secao}>
          <Escolha rotulo="Como é a carga" distribuida opcoes={[{ valor: 'pino' as const, rotulo: 'Pino + extra' }, { valor: 'anilhas' as const, rotulo: 'Anilhas por lado' }]}
            valor={f.comAnilhas ? 'anilhas' : 'pino'} aoMudar={(v) => { setCargaInvalida(false); mudar({ comAnilhas: v === 'anilhas' }); }} />
          {f.comAnilhas ? <Texto variante="pequeno">A carga da série é a soma dos dois lados, em kg. O peso da máquina ou da barra fica fora.</Texto>
            : comExtra ? null : <Texto variante="pequeno">A carga você digita na série, como sempre.</Texto>}
        </View>
      )}
      {comExtra ? (
        <View style={estilos.secao}>
          {semAnilhas ? <Texto variante="bloco" nivel={3}>Carga extra</Texto> : null}
          <CamposDaCargaExtra de={`da série ${numero}`} carga={digitada} pesoDaPlacaKg={pesoDaPlacaKg} anterior={carga.extraAnterior} aoMudar={setDigitada} aoValidade={(ok) => setCargaInvalida(!ok)} />
        </View>
      ) : null}
      {f.comAnilhas ? (
        <>
          {lado('esquerdo', 'esquerdo')}
          <View style={estilos.chips}>
            <Botao rotulo="Copiar o esquerdo para o direito" tipo="secundario" tamanho="pequeno" Icone={Copy} aoTocar={() => mudar({ direito: copiarLado(f.esquerdo) })} />
          </View>
          {lado('direito', 'direito')}
          {tentou && erros.anilhas ? <MensagemDeErro erro={erros.anilhas} /> : null}
        </>
      ) : null}
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1.5), marginBottom: espaco(2) },
  suporte: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  campo: { flex: 1, minWidth: 0 },
  numero: { width: 72 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
