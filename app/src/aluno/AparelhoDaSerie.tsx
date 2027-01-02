import { ChevronRight, SlidersHorizontal } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { arquivarAparelho, comCadastro, comSemDivisao, lembrarMontagem, temAnilhas, totalDaMontagem, type MontagemDoAparelho } from '../dominio/aparelho';
import { cargaDigitada, leituraDaCarga, semAdicional, type MudancaDaCarga } from '../dominio/cargaDigitada';
import { daUltimaVez, registroParaRepetir, resumoDaLinha, resumoDosAjustes, soOsAjustes } from '../dominio/cargaEAjustes';
import type { TipoDeEquipamento } from '../dominio/cargasPossiveis';
import { soNosPontos, type PesoPorPonto } from '../dominio/pesoPorPonto';
import type { CargaExtra } from '../dominio/unidadeDeCarga';
import { useAparelhosDoAluno } from '../offline/AlunoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { FaixaDosPontos } from './FaixaDosPontos';
import { FolhaDoAparelho, type PartidaDaFolha } from './FolhaDoAparelho';

/** O que o exercício sabe de cada série: o equipamento, o que repetir e a memória de máquinas. */
export interface CargaEAjustesDoExercicio {
  tipo: TipoDeEquipamento | null;
  /** O registro do cartão, inteiro de uma fonte só. */
  anterior: ReturnType<typeof registroParaRepetir>;
  /** Nulo = exercício fora da biblioteca ou prévia: só a carga. */
  aparelho: {
    exercicioId: string;
    /** Data do treino: a confirmação de uma data anterior não substitui a mais recente. */
    data: string;
  } | null;
}

/** A carga da série que a folha lê e pode trocar. */
export interface CargaDaMontagem {
  /** O exercício aceita carga extra (`podeTerCargaExtra`). */
  podeExtra: boolean;
  /** Em kg ou, com `pesoDaPlacaKg`, em placas; pode ser a sugestão (`digitada` falso). */
  valor: number | null;
  digitada: boolean;
  /** Série em placas: o peso da placa que vale nela (sem anilhas dos lados); nulo = kg. */
  pesoDaPlacaKg: number | null;
  extra: CargaExtra | null;
  /** A carga fixa do treinador, em kg (nulo em placas). */
  fixaKg: number | null;
}

/**
 * "Carga e ajustes" na série, a única entrada da máquina, das anilhas e da carga extra. Sem nada, um botão; com registro para
 * repetir e a série vazia, o cartão "Da última vez" ("Usar" põe tudo num toque, como carga digitada pelo aluno; tocar no resto
 * abre a folha nele); depois de usar, uma linha com o resumo. Peso digitado à mão fica no campo: o cartão
 * passa a oferecer só os ajustes ("Usar ajustes"), que não mexem nele.
 * Na máquina de três pontos (`porPonto`) quem fala é a `FaixaDosPontos`.
 */
export function AparelhoDaSerie({ numero, exercicio, modalidade, tipo, anterior, aparelho, montagem, passoKg, carga, porPonto, aoMudar }: CargaEAjustesDoExercicio & {
  numero: number;
  exercicio: string;
  modalidade: string | null | undefined;
  /** A da série (registro ou rascunho). */
  montagem: MontagemDoAparelho | null;
  passoKg: number;
  carga: CargaDaMontagem;
  /** O peso dividido entre os pontos da máquina; nulo = o de sempre. */
  porPonto: PesoPorPonto | null;
  /** `carga` ausente = a da série não muda. */
  aoMudar: (m: { montagem: MontagemDoAparelho | null; carga?: MudancaDaCarga }) => void;
}) {
  const { cores } = useTema();
  const { aparelhos, alterar } = useAparelhosDoAluno();
  const unidade = useUnidadeDeCarga();
  const [aberta, setAberta] = useState(false);
  const { pesoDaPlacaKg, extra } = carga;
  // O nome da máquina é o de agora: repetir uma série antiga não desfaz o renomear.
  const deAgora = (m: MontagemDoAparelho | null) => m && comCadastro(m, aparelhos);
  const gravada = montagem != null || extra != null;
  const repetir = !gravada && anterior ? daUltimaVez({ anterior: { ...anterior, montagem: deAgora(anterior.montagem) }, unidade, pesoDaPlacaKg, podeExtra: carga.podeExtra }) : null;
  const cartao = carga.digitada ? null : repetir;
  const emPlacas = pesoDaPlacaKg != null;
  const digitado = carga.digitada ? carga.valor : null;
  const linha = gravada ? resumoDaLinha({ montagem: deAgora(montagem), cargaExtra: extra, carga: emPlacas ? null : digitado, placas: emPlacas ? digitado : null, pesoDaPlacaKg }, unidade) ?? deAgora(montagem)?.apelido ?? '—' : null;
  const nome = `Carga e ajustes da série ${numero}`;

  // A folha abre no que a série mostra: o que está nela, o peso digitado (com a máquina da última vez, sem as anilhas dela) ou o cartão.
  const sugerida = repetir?.montagem ?? null;
  // Anilhas fora dos pontos do treinador ("Suporte 1") não têm onde aparecer: ficam a máquina e os ajustes.
  const guardada = soNosPontos(sugerida, porPonto?.divisao);
  const ajustes = carga.digitada && !gravada ? soOsAjustes(guardada) : null;
  const textoDosAjustes = ajustes && resumoDosAjustes(ajustes.ajustes);
  // Peso digitado à mão ou já montado: a divisão sugerida sai da faixa e da folha.
  const divisaoSugerida = porPonto?.sugestao && !carga.digitada && !(montagem && temAnilhas(montagem)) ? porPonto.sugestao : null;
  // Na máquina e nos ajustes que a série já tiver.
  const montagemSugerida = divisaoSugerida && { ...divisaoSugerida.montagem, ...deAgora(montagem), esquerdo: divisaoSugerida.montagem.esquerdo, direito: divisaoSugerida.montagem.direito };
  const partida: PartidaDaFolha = divisaoSugerida ? { montagem: montagemSugerida, valor: divisaoSugerida.totalKg, extra: null }
    : gravada ? { montagem: deAgora(montagem), valor: carga.valor, extra }
    : carga.digitada ? { montagem: guardada && { ...guardada, esquerdo: [], direito: [] }, valor: carga.valor, extra: null }
      : { montagem: guardada, valor: (emPlacas ? cartao?.mudanca?.placas : cartao?.mudanca?.carga) ?? carga.valor, extra: cartao?.mudanca?.cargaExtra ?? null };

  // As anilhas já montadas partem da última vez inteira, mesmo com outro peso digitado: se der o mesmo peso, é ela que vale.
  const ultima = { montagem: deAgora(anterior?.montagem ?? null), kg: anterior?.carga ?? (anterior?.montagem ? totalDaMontagem(anterior.montagem) : null) };

  const usar = (m: MontagemDoAparelho | null, nova: MudancaDaCarga | null) => {
    const instante = new Date().toISOString();
    if (m && aparelho) void alterar((atuais) => lembrarMontagem(atuais, aparelho.exercicioId, m, aparelho.data, instante));
    aoMudar({ montagem: m, ...(nova && { carga: nova }) });
    setAberta(false);
  };
  /** "Minha máquina não divide o peso": a máquina da folha passa a valer na série, sem as anilhas; o peso já posto fica como total. */
  const naoDivide = (m: MontagemDoAparelho) => {
    if (!aparelho) return;
    const instante = new Date().toISOString();
    // A série vem depois da máquina: a já feita grava na hora e leva a marca.
    void alterar((atuais) => comSemDivisao(lembrarMontagem(atuais, aparelho.exercicioId, m, aparelho.data, instante), { id: m.aparelhoId, apelido: m.apelido }, true))
      .then(() => aoMudar({ montagem: m }));
    setAberta(false);
  };
  const tirar = () => {
    const semExtra = extra ? leituraDaCarga(semAdicional(cargaDigitada(carga.valor, extra, unidade, pesoDaPlacaKg)), pesoDaPlacaKg).mudanca : null;
    aoMudar({ montagem: null, ...(semExtra && { carga: semExtra }) });
    setAberta(false);
  };
  const abrir = () => setAberta(true);
  const titulo = anterior?.deHoje ? `Da série ${numero - 1}` : 'Da última vez';

  const cartaoDaUltima = (texto: string, rotulo: string, aoUsar: () => void) => (
    <View style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${titulo}: ${texto}. Abrir ${nome.toLowerCase()}`} onPress={abrir}
        style={(estado) => [estilos.abrir, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
        <Texto variante="pequeno">{titulo}</Texto>
        <Texto style={estilos.texto}>{texto}</Texto>
      </Pressable>
      <Botao rotulo={rotulo} rotuloAcessivel={`${rotulo} ${texto} na série ${numero}`} tipo="secundario" aoTocar={aoUsar} />
    </View>
  );
  // Sem carga na mudança: o peso digitado fica como está.
  const cartaoDosAjustes = ajustes && textoDosAjustes ? cartaoDaUltima(textoDosAjustes, 'Usar ajustes', () => usar(ajustes, null)) : null;

  return (
    <View testID={`carga-e-ajustes-${numero}`} style={estilos.bloco}>
      {aparelho && aparelhos.some((a) => a.conflito) ? <Texto variante="pequeno">Uma máquina tem duas versões: abra para escolher qual fica.</Texto> : null}
      {porPonto ? (<>
        <FaixaDosPontos numero={numero} divisao={porPonto.divisao} sugestao={divisaoSugerida} montagem={deAgora(montagem)} aoAbrir={abrir}
          aoUsarSugestao={() => usar(montagemSugerida, { carga: divisaoSugerida!.totalKg, cargaExtra: null, placas: null })}
          anterior={cartao && guardada && temAnilhas(guardada) ? { titulo, montagem: guardada, aoUsar: () => usar(guardada, cartao.mudanca) } : null} />
        {cartaoDosAjustes}
      </>) : linha ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${nome}: ${linha}`} onPress={abrir}
          style={(estado) => [estilos.caixa, estilos.linha, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.divisor }]}>
          <SlidersHorizontal size={18} color={cores.texto} strokeWidth={2} />
          <Texto style={[estilos.texto, estilos.cresce]}>{linha}</Texto>
          <ChevronRight size={18} color={cores.textoSuave} />
        </Pressable>
      ) : cartao ? cartaoDaUltima(cartao.texto, 'Usar', () => usar(cartao.montagem, cartao.mudanca)) : cartaoDosAjustes ?? (
        <View style={estilos.botao}>
          <Botao rotulo="Carga e ajustes" rotuloAcessivel={nome} tipo="fantasma" tamanho="pequeno" Icone={SlidersHorizontal} aoTocar={abrir} />
        </View>
      )}
      {aberta ? (
        <FolhaDoAparelho numero={numero} exercicioId={aparelho?.exercicioId ?? null} exercicio={exercicio} tipo={tipo} modalidade={modalidade} passoKg={passoKg} partida={partida} ultima={ultima} daSerie={montagem} carga={carga} pontos={porPonto?.divisao}
          aoUsar={usar} aoNaoDividir={naoDivide} aoTirar={gravada ? tirar : null} aoArquivar={(id) => void alterar((atuais) => arquivarAparelho(atuais, id))} aoFechar={() => setAberta(false)} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
  caixa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(0.75) },
  linha: { minHeight: 48, paddingHorizontal: espaco(1.5) },
  abrir: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', borderRadius: espaco(0.75), paddingHorizontal: espaco(0.75) },
  texto: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  cresce: { flex: 1, minWidth: 0 },
  botao: { flexDirection: 'row' },
});
