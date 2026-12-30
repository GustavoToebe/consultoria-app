import { ArrowLeft, ChevronRight, Plus, SlidersHorizontal, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import type { PontoDaDivisao } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import {
  comAnilha, formularioDaMontagem, NOME_DO_AJUSTE_MAXIMO, perfisDoFormulario, pesoDoSuporte, SUPORTES_MAXIMO, suporteNovo, temAnilhas,
  type FormularioDaMontagem, type MontagemDoAparelho, type PerfilDeResistencia, type SuporteDeAnilhas,
} from '../dominio/aparelho';
import type { AparelhoLocal } from '../dominio/aparelhoSincronizado';
import {
  aoLigarLadosIguais, contaDoPino, contaDosLados, ladosIguais, maquinaNova, maquinasDoExercicio, mesmosLados, montagemDaFolha, nosDoisLados, partesDaFolha, resumoDosAjustes, rodapeDaFolha,
  semAjustesIntocados, usaSuportes,
} from '../dominio/cargaEAjustes';
import { cargaDigitada, leituraDaCarga, type CargaDigitada, type MudancaDaCarga } from '../dominio/cargaDigitada';
import type { TipoDeEquipamento } from '../dominio/cargasPossiveis';
import { temDesenho } from '../dominio/perfilDeResistencia';
import { anilhasDisponiveis, cabeNosPontos, dividirPelosPontos, ladoComPesos, ladoNosPontos } from '../dominio/pesoPorPonto';
import { novoUid } from '../dominio/uid';
import { numeroDaCarga, type CargaExtra } from '../dominio/unidadeDeCarga';
import { useAparelhosDoAluno } from '../offline/AlunoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { Escolha } from '../ui/Escolha';
import { Folha } from '../ui/Folha';
import { AvisoSairSemSalvar } from '../ui/GuardaDeSaida';
import { IconeBotao } from '../ui/IconeBotao';
import { InterruptorComMotivo } from '../ui/InterruptorComMotivo';
import { useRolagem } from '../ui/RolagemComTopo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { TresPontos } from '../ui/TresPontos';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { AjustesDaMaquina } from './AjustesDaMaquina';
import { AlvoDoFoco } from './AlvoDoFoco';
import type { CargaDaMontagem } from './AparelhoDaSerie';
import { CamposDoPino } from './CargaExtraDaSerie';
import { DesenhoDasAnilhas } from './DesenhoDasAnilhas';
import { EscolhaDeAnilhas } from './EscolhaDeAnilhas';
import { OndePesaMais, PontosDoLado } from './PesoPorPonto';

const ABAS = [{ valor: 'pino' as const, rotulo: 'Pino da máquina' }, { valor: 'anilhas' as const, rotulo: 'Anilhas dos lados' }];

type Lados = Pick<FormularioDaMontagem, 'esquerdo' | 'direito'>;
const ladosDe = ({ esquerdo, direito }: Lados): Lados => ({ esquerdo, direito });
const iguais = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** O que a carga digitada vale; a unidade do campo vazio não é mudança. */
const valorDoPino = (c: CargaDigitada, pesoDaPlacaKg: number | null) => {
  const { mudanca, erro, faltaABase } = leituraDaCarga(c, pesoDaPlacaKg);
  return { mudanca, erro, faltaABase };
};

/** Os lados de uma montagem arrumados nos pontos do treinador, um suporte para cada. */
const nosPontos = ({ esquerdo, direito }: Lados, pontos: readonly PontoDaDivisao[]): Lados => ({ esquerdo: ladoNosPontos(esquerdo, pontos), direito: ladoNosPontos(direito, pontos) });
/** Como a folha abre por ponto: o que está montado ou, sem isso, o peso da série dividido pela porcentagem do treinador. */
const ladosDaPartida = ({ montagem, valor }: PartidaDaFolha, pontos: readonly PontoDaDivisao[], pesosKg: readonly number[]): Lados =>
  montadaNosPontos(montagem, pontos) ? nosPontos(montagem!, pontos) : nosDoisLados(ladoComPesos(pontos, dividirPelosPontos((valor ?? 0) / 2, pontos), pesosKg));
/** Há anilhas e todas estão nos pontos pedidos (o treinador pode ter renomeado um ponto depois do registro). */
const montadaNosPontos = (m: MontagemDoAparelho | null, pontos: readonly PontoDaDivisao[]) => !!m && temAnilhas(m) && cabeNosPontos(m, pontos);

/** Trocar de tela dentro da folha: volta ao começo e leva o foco, porque o que foi tocado deixou de existir. */
function InicioDaTela({ rotulo }: { rotulo: string }) {
  const { rolarAoInicio } = useRolagem();
  const alvo = useRef<View>(null);
  useEffect(() => {
    rolarAoInicio();
    (alvo.current as unknown as { focus?: (o?: object) => void } | null)?.focus?.({ preventScroll: true });
  }, [rolarAoInicio]);
  return <AlvoDoFoco ref={alvo} rotulo={rotulo} />;
}

/** O que a folha mostra ao abrir: a carga da série ou, com ela vazia, o registro do cartão "Da última vez". */
export interface PartidaDaFolha {
  montagem: MontagemDoAparelho | null;
  /** Em kg ou, em placas, em placas. */
  valor: number | null;
  extra: CargaExtra | null;
}

/**
 * "Carga e ajustes" da série (`docs/planos/carga-e-ajustes.md`): o total e a conta no topo, "Pino da máquina" ou "Anilhas dos
 * lados" conforme o equipamento, e a linha "Ajustes da máquina", que abre a segunda tela na mesma folha (o voltar volta para
 * cá). Nada muda na série antes do botão do rodapé, que grava o número que mostra; só com ajustes mudados ele é "Salvar
 * ajustes" e não leva carga. O X avisa se há mudança. As regras são de `dominio/cargaEAjustes`.
 * Com `pontos` (o treinador dividiu o peso, `dominio/pesoPorPonto`) a carga se lança só por ponto, um suporte para cada: sem o
 * pino, sem os outros suportes e com a tela "Onde pesa mais" na mesma folha.
 */
export function FolhaDoAparelho({ numero, exercicioId, exercicio, tipo, modalidade, passoKg, partida: aoAbrir, daSerie, carga, pontos = null, aoUsar, aoTirar, aoArquivar, aoFechar }: {
  numero: number;
  /** Nulo = sem memória de máquina (fora da biblioteca ou prévia): só o pino. */
  exercicioId: string | null;
  exercicio: string;
  tipo: TipoDeEquipamento | null;
  modalidade: string | null | undefined;
  passoKg: number;
  partida: PartidaDaFolha;
  /** A montagem gravada na série (a `partida` pode ser só a sugestão do cartão). */
  daSerie: MontagemDoAparelho | null;
  /** A carga que a série tem agora. */
  carga: CargaDaMontagem;
  /** Os pontos da máquina com a porcentagem do treinador; nulo = o peso não é dividido por ponto. */
  pontos?: readonly PontoDaDivisao[] | null;
  /** Carga nula = a da série não muda. */
  aoUsar: (m: MontagemDoAparelho | null, carga: MudancaDaCarga | null, perfis: PerfilDeResistencia[]) => void;
  /** Nulo = a série não tem montagem nem adicional. */
  aoTirar: (() => void) | null;
  aoArquivar: (aparelhoId: string) => void;
  aoFechar: () => void;
}) {
  const { cores, preferencias } = useTema();
  const { aparelhos, resolverConflito } = useAparelhosDoAluno();
  const unidade = useUnidadeDeCarga();
  const { pesoDaPlacaKg } = carga;
  const semAnilhas = pesoDaPlacaKg != null || !exercicioId;
  // Tudo aqui parte do que havia ao abrir: a gravação que chega com a folha aberta não mexe no que o aluno está montando.
  const [partida] = useState(aoAbrir);
  const [partes] = useState(() => partesDaFolha({
    tipo, modalidade, salva: partida.montagem, extraSalva: partida.extra, ultima: null, temAparelho: !!exercicioId, emPlacas: pesoDaPlacaKg != null, semCampoDePeso: false, podeExtra: carga.podeExtra, porPonto: !!pontos,
  }));
  const [tela, setTela] = useState<'carga' | 'ajustes' | 'onde'>(partes.aba ? 'carga' : 'ajustes');
  const [trocouDeTela, setTrocouDeTela] = useState(false);
  const [aba, setAba] = useState(partes.aba);
  const [abertura, setAbertura] = useState(() => {
    const guardada = aparelhos.find((a) => a.id === partida.montagem?.aparelhoId);
    const inicial = formularioDaMontagem(partida.montagem, semAnilhas, guardada?.perfis);
    return { id: partida.montagem?.aparelhoId ?? null, f: pontos ? { ...inicial, ...ladosDaPartida(partida, pontos, anilhasDisponiveis(preferencias.academia)) } : inicial };
  });
  const [id, setId] = useState(abertura.id);
  const [f, setF] = useState(abertura.f);
  // "Outra máquina" tocado: ela existe mesmo sem nome e sem ajuste.
  const [outra, setOutra] = useState(false);
  const [uid] = useState(novoUid);
  // Os lados da última máquina escolhida: enquanto o aluno não mexer neles, trocar de máquina traz os dela.
  const [ladosCarregados, setLadosCarregados] = useState(() => ladosDe(abertura.f));
  const [juntos, setJuntos] = useState(() => ladosIguais(partida.montagem));
  // Por ponto: o peso que veio da conta fica apagado até o aluno mexer nele ("esquerdo-1"); o que não é número trava o "Usar".
  const daConta = !!pontos && !montadaNosPontos(partida.montagem, pontos);
  const todosApagados = daConta ? pontos.flatMap((_, i) => [`esquerdo-${i}`, `direito-${i}`]) : [];
  const [apagados, setApagados] = useState<readonly string[]>(todosApagados);
  const [pontosInvalidos, setPontosInvalidos] = useState<readonly string[]>([]);
  const [comSuportes, setComSuportes] = useState(() => usaSuportes(partida.montagem));
  const [pinoDaAbertura] = useState(() => cargaDigitada(partida.valor, partida.extra, unidade, pesoDaPlacaKg));
  const [pino, setPino] = useState(pinoDaAbertura);
  const [pinoInvalido, setPinoInvalido] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [tentou, setTentou] = useState(false);
  const [avisandoDaCarga, setAvisandoDaCarga] = useState(false);
  const campoDoPino = useRef<TextInput>(null);
  const camposDosPontos = useRef<Record<string, TextInput | null>>({});
  const campoDoAjuste = useRef<TextInput>(null);

  const mudar = (parcial: Partial<FormularioDaMontagem>) => { setTentou(false); setF((antes) => ({ ...antes, ...parcial })); };

  const conta = aba === 'pino' ? contaDoPino(pino, unidade, pesoDaPlacaKg)
    : aba === 'anilhas' ? contaDosLados({ ...ladosDe(f), unidade, tipo: pontos ? null : tipo, atual: { carga: carga.valor, cargaExtra: carga.extra, montagem: daSerie } }) : null;
  const mexeuNoPino = pinoInvalido || !iguais(valorDoPino(pino, pesoDaPlacaKg), valorDoPino(pinoDaAbertura, pesoDaPlacaKg));
  const mexeuNosLados = !mesmosLados(f, abertura.f);
  const prontos = semAjustesIntocados(f);
  const dosAjustes = (qual: string | null, x: FormularioDaMontagem) => [qual, x.apelido, x.ajustes, x.perfis, x.perfilId];
  const mexeuNosAjustes = outra || !iguais(dosAjustes(id, prontos), dosAjustes(abertura.id, abertura.f));
  const rodape = rodapeDaFolha({ conta, mexeuNaCarga: aba === 'pino' ? mexeuNoPino : mexeuNosLados, mexeuNosAjustes, numero });
  const alterado = mexeuNosAjustes || (partes.pino && mexeuNoPino) || (partes.anilhas && mexeuNosLados);
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);

  const doExercicio = exercicioId ? maquinasDoExercicio(aparelhos, exercicioId) : [];
  const daPartida = partida.montagem;
  // A da série continua na escolha mesmo sem ter sido usada neste exercício neste celular (veio do servidor).
  const foraDaLista = daPartida && !doExercicio.some((a) => a.id === daPartida.aparelhoId)
    && (id === daPartida.aparelhoId || !aparelhos.some((a) => a.arquivado && a.id === daPartida.aparelhoId));
  const maquinas = [...doExercicio, ...(foraDaLista ? [{ id: daPartida.aparelhoId, apelido: aparelhos.find((a) => a.id === daPartida.aparelhoId)?.apelido ?? daPartida.apelido }] : [])];
  const nova = maquinaNova(aparelhos, exercicioId ?? '', uid, daPartida?.aparelhoId ?? null);
  // Digitar o nome de uma arquivada deste exercício a traz de volta (é a mesma máquina); o nome automático nunca passa por aqui.
  const arquivada = id || !exercicioId ? undefined : aparelhos.find((a) => a.arquivado && !!a.ultimas[exercicioId] && !!f.apelido.trim() && a.apelido.toLowerCase() === f.apelido.trim().toLowerCase());
  const maquina = id ? { id, apelido: maquinas.find((m) => m.id === id)?.apelido ?? abertura.f.apelido } : { id: arquivada?.id ?? nova.id, apelido: nova.apelido };

  // Só os ajustes: os lados que valem são os que a série já tem, não os da aba em que a folha parou nem os da sugestão.
  const soAjustes = rodape.mudanca === null && !rodape.bloqueado && mexeuNosAjustes && rodape.rotulo === 'Salvar ajustes';
  const aGravar = { ...prontos, ...(outra && !f.apelido.trim() && { apelido: nova.apelido }), ...(soAjustes && { esquerdo: daSerie?.esquerdo ?? [], direito: daSerie?.direito ?? [] }) };
  const { montagem, erros } = exercicioId ? montagemDaFolha(aGravar, soAjustes ? 'anilhas' : aba, maquina) : { montagem: null, erros: {} };
  const nadaASalvar = !montagem && !rodape.mudanca && !(aoTirar && mexeuNosAjustes);

  // O texto inválido do peso some com o campo: não pode travar a volta.
  const irPara = (qual: typeof tela) => { setTrocouDeTela(true); setPinoInvalido(false); setPontosInvalidos([]); setTela(qual); };
  // O botão que não leva peso nenhum: o que o aluno montou na outra aba não some sem ele saber.
  const cargaNaOutraAba = rodape.mudanca?.carga == null && (aba === 'pino' ? partes.anilhas && mexeuNosLados : aba === 'anilhas' && partes.pino && mexeuNoPino);
  const usar = (semACarga = false) => {
    setTentou(true);
    if (pontosInvalidos.length) return camposDosPontos.current[pontosInvalidos[0]!]?.focus();
    if (rodape.bloqueado || pinoInvalido && aba === 'pino') return void setTimeout(() => campoDoPino.current?.focus(), 0);
    if (erros.ajustes) {
      setEditando(f.ajustes.findIndex((a) => prontos.ajustes.includes(a) && (!a.nome.trim() || a.posicao == null || (a.limite != null && a.limite < a.posicao))));
      if (tela !== 'ajustes') irPara('ajustes');
      return void setTimeout(() => campoDoAjuste.current?.focus(), 50);
    }
    if (Object.keys(erros).length || nadaASalvar) return;
    if (cargaNaOutraAba && !semACarga) return setAvisandoDaCarga(true);
    aoUsar(montagem, rodape.mudanca, perfisDoFormulario(f));
  };

  const mudarLados = (lados: Lados) => mudar(lados);
  // As anilhas de uma máquina valem enquanto o aluno não montou nem digitou a carga; daí em diante a escolha é dele.
  const ladosIntocados = !mexeuNoPino && mesmosLados(f, ladosCarregados);
  /** Os lados que vieram de outra máquina saem com ela: voltam os da abertura. */
  const ladosDaAbertura = (): Lados | null => {
    if (!ladosIntocados || mesmosLados(ladosCarregados, abertura.f)) return null;
    const dela = ladosDe(abertura.f);
    setLadosCarregados(dela);
    setApagados(todosApagados);
    setJuntos(ladosIguais(partida.montagem));
    setComSuportes(usaSuportes(partida.montagem));
    setAba(partes.aba);
    return dela;
  };
  const escolher = (novo: string) => {
    const a = aparelhos.find((x) => x.id === novo);
    // A da abertura volta como estava nela, não como a memória a guardou depois.
    const daqui = novo === daPartida?.aparelhoId ? daPartida : (exercicioId ? a?.ultimas[exercicioId]?.montagem : null) ?? null;
    const dela = { ...formularioDaMontagem(daqui, semAnilhas, a?.perfis), apelido: a?.apelido ?? daqui?.apelido ?? '' };
    const digitada = carga.digitada && !(daPartida && temAnilhas(daPartida));
    const trazLados = partes.anilhas && !!daqui && temAnilhas(daqui) && ladosIntocados && !digitada && (!pontos || cabeNosPontos(daqui, pontos));
    if (trazLados && pontos) Object.assign(dela, nosPontos(daqui, pontos));
    setId(novo);
    setOutra(false);
    setTentou(false);
    setF({ ...dela, ...(!trazLados && (ladosDaAbertura() ?? ladosDe(f))) });
    if (!trazLados) return;
    setLadosCarregados(ladosDe(dela));
    setApagados([]);
    setJuntos(ladosIguais(daqui));
    setComSuportes(usaSuportes(daqui));
    setAba('anilhas');
  };
  const novaMaquina = (escolhida: boolean) => {
    setId(null);
    setOutra(escolhida);
    setTentou(false);
    setF({ ...formularioDaMontagem(null), ...(ladosDaAbertura() ?? ladosDe(f)) });
  };
  const resolver = (a: AparelhoLocal, escolha: 'APARELHO' | 'SERVIDOR') => {
    void resolverConflito(a.id, escolha);
    const c = a.conflito;
    if (escolha !== 'SERVIDOR' || !c || a.id !== id) return;
    if (c.arquivado) return novaMaquina(false);
    // O formulário aberto passa a mostrar a cópia escolhida: "Usar" não pode devolver o nome antigo à fila.
    const deLa = formularioDaMontagem({ aparelhoId: a.id, apelido: c.apelido, ajustes: c.ajustes, esquerdo: [], direito: [] }, semAnilhas, c.perfis);
    const aplicar = (x: FormularioDaMontagem): FormularioDaMontagem => ({
      ...x, apelido: deLa.apelido, ajustes: deLa.ajustes, perfis: deLa.perfis, perfilId: deLa.perfis.some((p) => p.id === x.perfilId) ? x.perfilId : null,
    });
    setF(aplicar);
    setAbertura((x) => ({ ...x, f: aplicar(x.f) }));
  };
  const conflitos = exercicioId ? aparelhos.filter((a) => a.conflito) : [];

  /** Um lado (ou os dois, com a chave ligada): a grade ou, com suportes, uma por suporte. */
  const lado = (qual: 'esquerdo' | 'direito' | 'ambos') => {
    const suportes = f[qual === 'ambos' ? 'esquerdo' : qual];
    const gravar = (novos: SuporteDeAnilhas[]) => mudarLados(qual === 'ambos' ? nosDoisLados(novos) : { ...ladosDe(f), [qual]: novos });
    const trocar = (i: number, s: SuporteDeAnilhas) => gravar(suportes.map((x, j) => (j === i ? s : x)));
    const de = qual === 'ambos' ? 'de cada lado' : `do lado ${qual}`;
    if (pontos) {
      const lados = qual === 'ambos' ? ['esquerdo', 'direito'] : [qual];
      const chaves = (i: number) => lados.map((l) => `${l}-${i}`);
      return (
        <PontosDoLado key={qual} titulo={qual === 'ambos' ? 'Peso de cada lado, em cada ponto' : `Lado ${qual}, em cada ponto`} de={de} divisao={pontos} suportes={suportes}
          apagados={pontos.map((_, i) => apagados.includes(`${lados[0]}-${i}`))}
          aoMudar={(i, s) => { setApagados(apagados.filter((c) => !chaves(i).includes(c))); trocar(i, s); }}
          aoValidade={(i, ok) => setPontosInvalidos((antes) => [...antes.filter((c) => c !== `${qual}-${i}`), ...(ok ? [] : [`${qual}-${i}`])])}
          aoMontarCampo={(i, campo) => { camposDosPontos.current[`${qual}-${i}`] = campo; }}
          aoAbrirExplicacao={qual !== 'direito' && temDesenho(pontos) ? () => irPara('onde') : undefined} />
      );
    }
    const titulo = qual === 'ambos' ? 'Anilhas de cada lado' : `Lado ${qual}`;
    const grade = (s: SuporteDeAnilhas, i: number, rotulo: string, deQual: string) => (
      <EscolhaDeAnilhas rotulo={rotulo} de={deQual} anilhas={s.anilhas} aoTocar={(kg, delta) => trocar(i, comAnilha(s, kg, delta))} aoLimpar={() => trocar(i, { ...s, anilhas: [] })} />
    );
    if (!comSuportes) return <View key={qual}>{grade(suportes[0]!, 0, titulo, de)}</View>;
    return (
      <View key={qual} role="group" aria-label={titulo} style={estilos.suportes}>
        <Texto variante="bloco" nivel={3}>{titulo}</Texto>
        {suportes.map((s, i) => (
          <View key={i} style={estilos.suporte}>
            <View style={estilos.linhaDoSuporte}>
              <View style={estilos.cresce}>
                <Campo rotulo={`Nome do suporte ${i + 1}`} rotuloAcessivel={`Nome do suporte ${i + 1}, ${de}`} valor={s.nome} maxLength={NOME_DO_AJUSTE_MAXIMO} aoMudar={(v) => trocar(i, { ...s, nome: v })} />
              </View>
              {suportes.length > 1 ? <IconeBotao Icone={X} rotulo={`Remover o suporte ${i + 1}, ${de}`} aoTocar={() => gravar(suportes.filter((_, j) => j !== i))} /> : null}
            </View>
            {grade(s, i, 'Anilhas', `do suporte ${i + 1}, ${de}`)}
          </View>
        ))}
        {suportes.length < SUPORTES_MAXIMO ? (
          <View style={estilos.naLinha}>
            <Botao rotulo="Adicionar suporte" rotuloAcessivel={`Adicionar suporte, ${de}`} tipo="acao" tamanho="pequeno" Icone={Plus} aoTocar={() => gravar([...suportes, suporteNovo(suportes)])} />
          </View>
        ) : null}
      </View>
    );
  };

  const tirar = aoTirar ? (
    <View style={estilos.naLinha}>
      <Botao rotulo="Tirar anilhas e ajustes" rotuloAcessivel={`Tirar anilhas e ajustes da série ${numero}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={aoTirar} />
    </View>
  ) : null;
  const botaoDeUsar = <Botao cheio rotulo={rodape.rotulo} aoTocar={() => usar()} />;
  const naTelaDeAjustes = tela === 'ajustes';
  const nome = { carga: 'Carga e ajustes', ajustes: 'Ajustes da máquina', onde: 'Onde pesa mais' }[tela];
  /** Segunda tela da mesma folha: o voltar leva para a carga, não fecha. */
  const segundaTela = tela !== 'carga' && !!partes.aba;
  const subtitulo = tela === 'onde' ? 'A máquina gira e o ponto mais pesado muda' : segundaTela ? 'Ficam salvos para a próxima vez' : `Série ${numero} · ${exercicio}`;

  return (
    <Folha visivel lateral detalhe titulo={nome}
      subtitulo={subtitulo}
      iconeDoTitulo={segundaTela ? <IconeBotao Icone={ArrowLeft} rotulo="Voltar para a carga" moldura aoTocar={() => irPara('carga')} /> : undefined}
      aoFechar={segundaTela ? () => irPara('carga') : fechar} aoFecharNoX={fechar}
      rodape={segundaTela ? <Botao cheio rotulo={tela === 'onde' ? 'Entendi' : 'Pronto'} aoTocar={() => irPara('carga')} /> : botaoDeUsar}>
      {trocouDeTela ? <InicioDaTela key={tela} rotulo={nome} /> : null}
      {tela === 'onde' ? <OndePesaMais /> : naTelaDeAjustes ? (
        <>
          <AjustesDaMaquina f={f} aoMudar={mudar} maquinas={maquinas} maquinaId={id} nomeAutomatico={nova.apelido} editando={editando} aoEditar={setEditando}
            erro={tentou ? erros.ajustes ?? null : null} campoComErro={campoDoAjuste} conflitos={conflitos} aoEscolher={escolher} aoAdicionar={() => novaMaquina(true)}
            aoArquivar={id && doExercicio.some((a) => a.id === id) ? () => { aoArquivar(id); novaMaquina(false); } : null} aoResolver={resolver} podeTerAlavanca={!!partes.aba} />
          {partes.aba ? null : tirar}
          {tentou && nadaASalvar && !partes.aba ? <MensagemDeErro erro="Anote pelo menos um ajuste." /> : null}
        </>
      ) : (
        <View style={estilos.corpo}>
          <View style={estilos.topo}>
            <View style={estilos.cresce} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Total: ${conta!.total ?? 'não informado'}${conta!.conta ? `. ${conta!.conta}` : ''}`}>
              <View style={estilos.total}>
                <Texto variante="destaque" style={estilos.numero}>{conta!.numero}</Texto>
                {conta!.totalKg == null ? null : <Texto variante="suave" style={estilos.unidade}>{unidade}</Texto>}
              </View>
              {/* A linha fica reservada: a conta que aparece no primeiro toque não empurra a grade. */}
              <Texto variante="suave" style={estilos.conta}>{conta!.conta ?? ' '}</Texto>
            </View>
            {pontos && juntos && temDesenho(pontos) ? (
              <TresPontos pesos={f.esquerdo.map(pesoDoSuporte)} textos={f.esquerdo.map((s) => numeroDaCarga(pesoDoSuporte(s), unidade))} rotulo="Desenho da máquina com o peso de cada ponto" />
            ) : null}
          </View>
          {partes.pino && partes.anilhas ? (
            <Escolha descricao="Onde está o peso" segmentosIguais opcoes={ABAS} valor={aba} aoMudar={(v) => { setTentou(false); setPinoInvalido(false); setAba(v); }} />
          ) : null}
          {aba === 'pino' ? (
            <CamposDoPino de={`da série ${numero}`} carga={pino} pesoDaPlacaKg={pesoDaPlacaKg} passoKg={passoKg} comAnilhas={partes.anilhasNaPilha} campo={campoDoPino}
              aoMudar={(c) => { setTentou(false); setPino(c); }} aoValidade={(ok) => setPinoInvalido(!ok)} />
          ) : (
            <>
              {pontos ? null : <DesenhoDasAnilhas {...ladosDe(f)} />}
              <InterruptorComMotivo rotulo="Os dois lados iguais" valor={juntos}
                aoMudar={(v) => { setJuntos(v); setPontosInvalidos([]); if (v) mudarLados(aoLigarLadosIguais(f.esquerdo, f.direito)); }} />
              {juntos ? lado('ambos') : [lado('esquerdo'), lado('direito')]}
              {comSuportes || pontos ? null : (
                <View style={estilos.naLinha}>
                  <Botao rotulo="Mais de um suporte por lado" tipo="fantasma" tamanho="pequeno" aoTocar={() => setComSuportes(true)} />
                </View>
              )}
              {erros.anilhas ? <MensagemDeErro erro={erros.anilhas} /> : null}
            </>
          )}
          {partes.ajustes ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Ajustes da máquina: ${resumoDosAjustes(f.ajustes, perfisDoFormulario(f).find((p) => p.id === f.perfilId))}${conflitos.length ? '. Uma máquina tem duas versões' : ''}`}
              onPress={() => irPara('ajustes')} style={(estado) => [estilos.linhaDosAjustes, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.divisor }]}>
              <SlidersHorizontal size={20} color={cores.texto} strokeWidth={2} />
              <View style={estilos.cresce}>
                <Texto style={estilos.titulo}>Ajustes da máquina</Texto>
                <Texto variante="pequeno">{resumoDosAjustes(f.ajustes, perfisDoFormulario(f).find((p) => p.id === f.perfilId))}</Texto>
                {conflitos.length ? <Texto variante="pequeno" cor={cores.atencao}>Uma máquina tem duas versões: escolha qual fica.</Texto> : null}
              </View>
              <ChevronRight size={20} color={cores.textoSuave} />
            </Pressable>
          ) : null}
          {tirar}
          {tentou && nadaASalvar && !rodape.bloqueado ? <MensagemDeErro erro="Informe o peso ou anote um ajuste." /> : null}
        </View>
      )}
      {aviso}
      <AvisoSairSemSalvar visivel={avisandoDaCarga} aoContinuar={() => setAvisandoDaCarga(false)} aoSair={() => { setAvisandoDaCarga(false); usar(true); }}
        textos={{
          titulo: 'Salvar sem esse peso?', sair: 'Salvar sem esse peso',
          mensagem: aba === 'pino' ? 'O que você mudou em "Anilhas dos lados" não entra na série. Para usar, volte para essa aba.' : 'O que você mudou em "Pino da máquina" não entra na série. Para usar, volte para essa aba.',
        }} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  total: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(0.75) },
  numero: { fontFamily: fontes.negrito, fontSize: 40, lineHeight: 46 },
  unidade: { fontSize: 18, lineHeight: 24 },
  conta: { minHeight: 20 },
  suportes: { gap: espaco(1.5) },
  suporte: { gap: espaco(1) },
  linhaDoSuporte: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  naLinha: { flexDirection: 'row' },
  cresce: { flex: 1, minWidth: 0 },
  linhaDosAjustes: { minHeight: espaco(7), flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  titulo: { fontFamily: fontes.semi },
});
