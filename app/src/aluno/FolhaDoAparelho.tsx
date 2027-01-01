import { ArrowLeft, Ban, Pencil, Plus, SlidersHorizontal, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { PontoDaDivisao } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { montagemPronta, textoDoPedido, type Lados, type MontagemPronta } from '../dominio/anilhasMontadas';
import {
  comAnilha, comPesos, formularioDaMontagem, maquinaDoExercicio, NOME_DO_AJUSTE_MAXIMO, nomeDaMaquinaNaLista, pesoDoSuporte, semPosicao, SUPORTES_MAXIMO, suporteNovo, temAnilhas, SEM_VAGA_DE_MAQUINA, SEM_VAGA_PARA_A_ESCOLHA, semVagaDeMaquina,
  type Aparelho, type FormularioDaMontagem, type MontagemDoAparelho, type SuporteDeAnilhas,
} from '../dominio/aparelho';
import type { AparelhoLocal } from '../dominio/aparelhoSincronizado';
import {
  aoLigarLadosIguais, contaDoPino, contaDosLados, erroDoNovoAjuste, ladosIguais, maquinaNova, maquinasDoExercicio, mesmosLados, montagemDaFolha, nosDoisLados, partesDaFolha, resumoDosAjustes, rodapeDaFolha,
  semAjustesIntocados, usaSuportes, type NovoAjuste, type PesoMontado,
} from '../dominio/cargaEAjustes';
import { cargaDigitada, leituraDaCarga, type CargaDigitada, type MudancaDaCarga } from '../dominio/cargaDigitada';
import { ANILHAS_SUGERIDAS, type Academia, type TipoDeEquipamento } from '../dominio/cargasPossiveis';
import { ajustesGuardados } from '../dominio/maquinaSemDivisao';
import { comAnilhasDaAcademia } from '../dominio/minhaAcademia';
import { temDesenho } from '../dominio/perfilDeResistencia';
import { anilhasDisponiveis, cabeNosPontos, dividirPelosPontos, ladoComPesos, ladoNosPontos } from '../dominio/pesoPorPonto';
import { indiceDaPlaca, kgDasPlacas, pesosDoRascunho, rascunhoDaPilha, type RascunhoDaPilha } from '../dominio/pilhaDaMaquina';
import { todasAsSessoes } from '../dominio/semanasDoTreino';
import { novoUid } from '../dominio/uid';
import { numeroDaCarga, telaParaKg, type CargaExtra } from '../dominio/unidadeDeCarga';
import { useAviso } from '../ui/Aviso';
import { useAparelhosDoAluno } from '../offline/AlunoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { Folha } from '../ui/Folha';
import { AvisoSairSemSalvar } from '../ui/GuardaDeSaida';
import { IconeBotao } from '../ui/IconeBotao';
import { InterruptorComMotivo } from '../ui/InterruptorComMotivo';
import { useRolagem } from '../ui/RolagemComTopo';
import { Texto } from '../ui/Texto';
import { TresPontos } from '../ui/TresPontos';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { AjustesDaMaquina } from './AjustesDaMaquina';
import { AlvoDoFoco } from './AlvoDoFoco';
import type { CargaDaMontagem } from './AparelhoDaSerie';
import { CamposDoPino } from './CargaExtraDaSerie';
import { DesenhoDasAnilhas } from './DesenhoDasAnilhas';
import { useEscolherEquipamento } from './EquipamentoDoExercicio';
import { EscolhaDeAnilhas } from './EscolhaDeAnilhas';
import { LinhaQueAbre } from './LinhaQueAbre';
import { ConviteDasAnilhas, JaMontado, LinhaDoEquipamento, MinhasAnilhas, OndeFicaOPeso, PesoQueNaoFecha } from './PartesDaCarga';
import { PesosDaMaquina } from './PesosDaMaquina';
import { OndePesaMais, PontosDoLado } from './PesoPorPonto';
import { PilhaDaMaquina } from './PilhaDaMaquina';
import { OutroAjuste } from './TelasDosAjustes';

const ladosDe = ({ esquerdo, direito }: Lados): Lados => ({ esquerdo, direito });
/** Os lados para editar: o vazio ganha um suporte para receber as anilhas. */
const paraEditar = (lados: Lados | null): Lados => ladosDe(formularioDaMontagem(lados && { aparelhoId: '', apelido: '', ajustes: [], ...lados }));
const SEM_AJUSTE: NovoAjuste = { nome: '', posicao: null };
const SEM_PESO: PesoMontado = { montagem: null, extra: null };
const emOrdem = (kg: readonly number[]) => [...kg].sort((a, b) => a - b);
const iguais = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** O que a carga digitada vale; a unidade do campo vazio não é mudança. */
const valorDoPino = (c: CargaDigitada, pesoDaPlacaKg: number | null) => {
  const { mudanca, erro, faltaABase } = leituraDaCarga(c, pesoDaPlacaKg);
  return { mudanca, erro, faltaABase };
};

/** Os lados de uma montagem arrumados nos pontos do treinador, um suporte para cada. */
const nosPontos = ({ esquerdo, direito }: Lados, pontos: readonly PontoDaDivisao[]): Lados => ({ esquerdo: ladoNosPontos(esquerdo, pontos), direito: ladoNosPontos(direito, pontos) });
/** Há anilhas e todas estão nos pontos pedidos (o treinador pode ter renomeado um ponto depois do registro). */
const montadaNosPontos = (m: MontagemDoAparelho | null, pontos: readonly PontoDaDivisao[]) => !!m && temAnilhas(m) && cabeNosPontos(m, pontos);
/** Como a folha abre por ponto: o que está montado ou, sem isso, o peso da série dividido pela porcentagem do treinador. */
const ladosDaPartida = ({ montagem, valor }: PartidaDaFolha, pontos: readonly PontoDaDivisao[], pesosKg: readonly number[]): Lados =>
  montadaNosPontos(montagem, pontos) ? nosPontos(montagem!, pontos) : nosDoisLados(ladoComPesos(pontos, dividirPelosPontos((valor ?? 0) / 2, pontos), pesosKg));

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

type Tela = 'inicio' | 'ajustes' | 'equipamento' | 'anilhas' | 'pesos' | 'outro' | 'onde';

/**
 * "Carga e ajustes" da série (`docs/planos/carga-e-ajustes.md` e `carga-e-bateria.md`): o total e a conta no topo, o equipamento
 * com "Trocar" (é ele que diz se o peso é no pino ou nas anilhas dos lados) e a linha "Ajustes da máquina". Ajustes (com "Outro
 * ajuste"), "Onde fica o peso?" e "Minhas anilhas" são outras telas da mesma folha: o voltar sobe um nível e nada se perde. Com a
 * academia informada as anilhas já vêm montadas (`dominio/anilhasMontadas`); depois que o aluno mexe, o app não monta por cima.
 * Nada muda na série antes do botão do rodapé, que grava o número que mostra; só com ajustes mudados ele é "Salvar ajustes" e
 * não leva carga. O X avisa se há mudança. As regras são de `dominio/cargaEAjustes`.
 * Com `pontos` (o treinador dividiu o peso, `dominio/pesoPorPonto`) a carga se lança só por ponto, um suporte para cada: sem o
 * equipamento, sem os outros suportes, sem as anilhas prontas e com a tela "Onde pesa mais".
 */
export function FolhaDoAparelho({ numero, exercicioId, exercicio, tipo, modalidade, passoKg, partida: aoAbrir, ultima, daSerie, carga, pontos = null, aoUsar, aoNaoDividir, aoTirar, aoArquivar, aoFechar }: {
  numero: number;
  /** Nulo = sem memória de máquina (fora da biblioteca ou prévia): só o pino. */
  exercicioId: string | null;
  exercicio: string;
  tipo: TipoDeEquipamento | null;
  modalidade: string | null | undefined;
  passoKg: number;
  partida: PartidaDaFolha;
  /** O registro da última vez (ou da série anterior de hoje), inteiro: a montagem e o peso, em kg. */
  ultima: { montagem: MontagemDoAparelho | null; kg: number | null };
  /** A montagem gravada na série (a `partida` pode ser só a sugestão do cartão). */
  daSerie: MontagemDoAparelho | null;
  /** A carga que a série tem agora. */
  carga: CargaDaMontagem;
  /** Os pontos da máquina com a porcentagem do treinador; nulo = o peso não é dividido por ponto. */
  pontos?: readonly PontoDaDivisao[] | null;
  /** Carga nula = a da série não muda. */
  aoUsar: (m: MontagemDoAparelho | null, carga: MudancaDaCarga | null) => void;
  /** "Minha máquina não divide o peso" (só com `pontos`), com a máquina que a folha mostra, sem anilhas. */
  aoNaoDividir: (m: MontagemDoAparelho) => void;
  /** Nulo = a série não tem montagem nem adicional. */
  aoTirar: (() => void) | null;
  aoArquivar: (aparelhoId: string) => void;
  aoFechar: () => void;
}) {
  const { cores, preferencias, escolherPreferencia } = useTema();
  const academia = preferencias.academia;
  const guardarEquipamento = useEscolherEquipamento();
  const { aparelhos, alterar, resolverConflito, painel } = useAparelhosDoAluno();
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const { pesoDaPlacaKg } = carga;
  const semAnilhas = pesoDaPlacaKg != null || !exercicioId;
  // Tudo aqui parte do que havia ao abrir: a gravação que chega com a folha aberta não mexe no que o aluno está montando.
  const [partida] = useState(aoAbrir);
  // O que a série e a última vez trazem diz onde fica o peso até o aluno tocar em "Trocar".
  const [conteudo, setConteudo] = useState<{ salva: PesoMontado; ultima: PesoMontado }>({ salva: { montagem: daSerie, extra: carga.extra }, ultima: partida });
  // O de antes de outra máquina trazer as anilhas dela.
  const [conteudoAntes, setConteudoAntes] = useState(conteudo);
  const partesCom = (c: typeof conteudo, t: TipoDeEquipamento | null) => partesDaFolha({ ...c, tipo: t, modalidade, temAparelho: !!exercicioId, emPlacas: pesoDaPlacaKg != null, podeExtra: carga.podeExtra, porPonto: !!pontos });
  const partes = partesCom(conteudo, tipo);
  const { aba } = partes;
  /** As anilhas que a folha traz prontas; `serieKg` = o peso que o aluno acabou de pôr no pino. */
  const prontaCom = ({ salva = daSerie, daUltima = ultima.montagem, anilhasDe = academia, serieKg = null }: {
    salva?: MontagemDoAparelho | null; daUltima?: MontagemDoAparelho | null; anilhasDe?: Academia | null; serieKg?: number | null;
  } = {}): MontagemPronta => montagemPronta({
    salva: serieKg == null ? salva : null, ultima: daUltima, academia: anilhasDe,
    pesos: { serieKg: serieKg ?? (carga.digitada ? carga.valor : null), fixaKg: carga.fixaKg, sugestaoKg: carga.digitada ? null : carga.valor, ultimaKg: ultima.kg },
  });
  const [pronta, setPronta] = useState(() => (aba === 'anilhas' && !pontos ? prontaCom() : null));
  const [tela, setTela] = useState<Tela>(partes.pergunta ? 'equipamento' : 'inicio');
  const [trocouDeTela, setTrocouDeTela] = useState(false);
  /** A máquina como está guardada, para escolhê-la sem contar como mudança. */
  const formularioDaMaquina = (a: Aparelho) => {
    const dela = formularioDaMontagem(semPosicao(a.ultimas[exercicioId!]?.montagem ?? null), semAnilhas);
    return { ...dela, apelido: a.apelido, ajustes: dela.ajustes.length ? dela.ajustes : (a.ajustes ?? []).map((x) => ({ ...x })) };
  };
  const [abertura, setAbertura] = useState(() => {
    // Sem montagem na série, abre na máquina usada por último neste exercício, se os pesos dela são conhecidos.
    const daVez = !partida.montagem && exercicioId && aba === 'pino' && pesoDaPlacaKg == null ? maquinaDoExercicio(aparelhos, exercicioId) : null;
    if (daVez?.pesos) return { id: daVez.id as string | null, f: formularioDaMaquina(daVez) };
    const f = formularioDaMontagem(partida.montagem, semAnilhas);
    return { id: partida.montagem?.aparelhoId ?? null, f: pontos ? { ...f, ...ladosDaPartida(partida, pontos, anilhasDisponiveis(academia)) } : pronta ? { ...f, ...paraEditar(pronta.lados) } : f };
  });
  const [id, setId] = useState(abertura.id);
  const [f, setF] = useState(abertura.f);
  // "Outra máquina" tocado: ela existe mesmo sem nome e sem ajuste.
  const [outra, setOutra] = useState(false);
  const [uid, setUid] = useState(novoUid);
  /** Máquinas que ganharam os pesos com a folha aberta: seguem na escolha mesmo sem série ainda. */
  const [criadas, setCriadas] = useState<readonly string[]>([]);
  // Os lados da última máquina escolhida: enquanto o aluno não mexer neles, trocar de máquina traz os dela.
  const [ladosCarregados, setLadosCarregados] = useState(() => ladosDe(abertura.f));
  const [juntos, setJuntos] = useState(() => ladosIguais(abertura.f));
  // Por ponto: o peso que veio da conta fica apagado até o aluno mexer nele ("esquerdo-1"); o que não é número trava o "Usar".
  const daConta = !!pontos && !montadaNosPontos(partida.montagem, pontos);
  const todosApagados = daConta ? pontos.flatMap((_, i) => [`esquerdo-${i}`, `direito-${i}`]) : [];
  const [apagados, setApagados] = useState<readonly string[]>(todosApagados);
  const [pontosInvalidos, setPontosInvalidos] = useState<readonly string[]>([]);
  const [comSuportes, setComSuportes] = useState(() => usaSuportes(abertura.f));
  const [pinoDaAbertura] = useState(() => cargaDigitada(partida.valor, partida.extra, unidade, pesoDaPlacaKg));
  const [pino, setPino] = useState(pinoDaAbertura);
  const [pinoInvalido, setPinoInvalido] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [tentou, setTentou] = useState(false);
  /** "Minhas anilhas" ainda sem salvar: voltar à carga não perde o que foi marcado. */
  const [marcadas, setMarcadas] = useState<number[] | null>(null);
  /** "Outro ajuste" ainda sem "Adicionar". */
  const [novo, setNovo] = useState<NovoAjuste>(SEM_AJUSTE);
  const [tentouAdicionar, setTentouAdicionar] = useState(false);
  /** "Pesos da máquina" ainda sem salvar, com a máquina de quem é. */
  const [rascunhoDosPesos, setRascunhoDosPesos] = useState<{ id: string; r: RascunhoDaPilha } | null>(null);
  /** O que ficaria para trás ao gravar: o peso do outro equipamento ou o ajuste sem "Adicionar". */
  const [avisando, setAvisando] = useState<{ de: 'carga' | 'ajuste'; semACarga: boolean } | null>(null);
  const campoDoPino = useRef<TextInput>(null);
  const campoDoAjuste = useRef<TextInput>(null);
  const camposDosPontos = useRef<Record<string, TextInput | null>>({});

  const mudar = (parcial: Partial<FormularioDaMontagem>) => { setTentou(false); setF((antes) => ({ ...antes, ...parcial })); };

  const conta = aba === 'pino' ? contaDoPino(pino, unidade, pesoDaPlacaKg)
    : aba === 'anilhas' ? contaDosLados({ ...ladosDe(f), unidade, tipo: pontos ? null : tipo, atual: { carga: carga.valor, cargaExtra: carga.extra, montagem: daSerie } }) : null;
  const mexeuNoPino = pinoInvalido || !iguais(valorDoPino(pino, pesoDaPlacaKg), valorDoPino(pinoDaAbertura, pesoDaPlacaKg));
  const mexeuNosLados = !mesmosLados(f, abertura.f);
  const prontos = semAjustesIntocados(f);
  const dosAjustes = (qual: string | null, x: FormularioDaMontagem) => [qual, x.apelido, x.ajustes];
  const mexeuNosAjustes = outra || !iguais(dosAjustes(id, prontos), dosAjustes(abertura.id, abertura.f));
  const daAcademia = academia?.anilhasKg ?? [];
  const mexeuNasMinhas = marcadas != null && !iguais(emOrdem(marcadas), emOrdem(daAcademia.length ? daAcademia : ANILHAS_SUGERIDAS));
  const rodape = rodapeDaFolha({ conta, mexeuNaCarga: aba === 'pino' ? mexeuNoPino : aba === 'anilhas' && mexeuNosLados, mexeuNosAjustes, numero });
  const temNovo = !!novo.nome.trim() || novo.posicao != null;
  const pesosGuardadosDe = (qual: string | null) => aparelhos.find((a) => a.id === qual)?.pesos;
  const mexeuNosPesos = rascunhoDosPesos != null && !iguais(rascunhoDosPesos.r, rascunhoDaPilha(pesosGuardadosDe(rascunhoDosPesos.id), unidade));
  const alterado = mexeuNosAjustes || temNovo || mexeuNoPino || mexeuNosLados || mexeuNasMinhas || mexeuNosPesos;
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);

  const doExercicio = exercicioId ? maquinasDoExercicio(aparelhos, exercicioId) : [];
  const daPartida = partida.montagem;
  // A da série continua na escolha mesmo sem ter sido usada neste exercício neste celular (veio do servidor).
  const foraDaLista = daPartida && !doExercicio.some((a) => a.id === daPartida.aparelhoId)
    && (id === daPartida.aparelhoId || !aparelhos.some((a) => a.arquivado && a.id === daPartida.aparelhoId));
  const maquinas = [...doExercicio, ...(foraDaLista ? [{ id: daPartida.aparelhoId, apelido: aparelhos.find((a) => a.id === daPartida.aparelhoId)?.apelido ?? daPartida.apelido }] : [])];
  // A escolhida por ter os pesos, ou a que os ganhou aqui, pode não ter registro neste exercício.
  for (const qual of [id, ...criadas]) {
    const a = maquinas.some((m) => m.id === qual) ? undefined : aparelhos.find((x) => x.id === qual && !x.arquivado);
    if (a) maquinas.push({ id: a.id, apelido: a.apelido });
  }
  const nova = maquinaNova(aparelhos, exercicioId ?? '', uid, daPartida?.aparelhoId ?? null, criadas);
  // Digitar o nome de uma arquivada deste exercício a traz de volta (é a mesma máquina); o nome automático nunca passa por aqui.
  const arquivada = id || !exercicioId ? undefined : aparelhos.find((a) => a.arquivado && !!a.ultimas[exercicioId] && !!f.apelido.trim() && a.apelido.toLowerCase() === f.apelido.trim().toLowerCase());
  const maquina = id ? { id, apelido: maquinas.find((m) => m.id === id)?.apelido ?? abertura.f.apelido } : { id: arquivada?.id ?? nova.id, apelido: nova.apelido };

  // A pilha é da máquina: só em kg ou lb no pino, com o equipamento conhecido.
  const podeTerPilha = aba === 'pino' && pesoDaPlacaKg == null && !!partes.equipamento;
  // Sem máquina escolhida (o peso veio digitado), os pesos são os da que o aluno já usa aqui, não de uma "Máquina 2" nova.
  const jaUsada = !id && !outra && exercicioId ? maquinaDoExercicio(aparelhos, exercicioId) : null;
  const destino = jaUsada ?? maquina;
  const pesos = podeTerPilha ? pesosGuardadosDe(destino.id) : undefined;
  const kgNoPino = telaParaKg(pino.base.valor, pino.base.unidade);
  const escolherPlaca = (i: number) => {
    const placa = pesos!.placas[i]!;
    const base = unidade === 'lb' && pesos!.unidade === 'lb' ? { valor: placa.escrito, unidade: 'lb' as const } : { valor: placa.kg, unidade: 'kg' as const };
    setTentou(false);
    setPinoInvalido(false);
    setPino((antes) => ({ ...antes, base }));
  };
  const doRascunho = rascunhoDosPesos?.id === destino.id ? rascunhoDosPesos.r : rascunhoDaPilha(pesosGuardadosDe(destino.id), unidade);
  const pesosNovos = pesosDoRascunho(doRascunho);
  const nomesDosExercicios = new Map((painel?.treino ? todasAsSessoes(painel.treino.conteudo) : []).flatMap((s) => s.exercicios).flatMap((e) => (e.exercicioId ? [[e.exercicioId, e.nome] as const] : [])));
  const outrasComPesos = aparelhos.flatMap((a) => (a.id !== destino.id && !a.arquivado && a.pesos ? [{ id: a.id, nome: nomeDaMaquinaNaLista(a, nomesDosExercicios), pesos: a.pesos }] : []));

  // Só os ajustes: os lados que valem são os que a série já tem, não os da aba em que a folha parou nem os da sugestão.
  const soAjustes = rodape.mudanca === null && !rodape.bloqueado && mexeuNosAjustes && rodape.rotulo === 'Salvar ajustes';
  const aGravar = { ...prontos, ...(outra && !f.apelido.trim() && { apelido: nova.apelido }), ...(soAjustes && { esquerdo: daSerie?.esquerdo ?? [], direito: daSerie?.direito ?? [] }) };
  const { montagem, erros } = exercicioId ? montagemDaFolha(aGravar, soAjustes ? 'anilhas' : aba, maquina) : { montagem: null, erros: {} };
  const nadaASalvar = !montagem && !rodape.mudanca && !(aoTirar && mexeuNosAjustes);

  // O texto inválido do peso some com o campo: não pode travar a volta.
  const irPara = (qual: Tela) => { setTrocouDeTela(true); setPinoInvalido(false); setPontosInvalidos([]); setTela(qual); };
  // O botão que não leva peso nenhum: o que o aluno pôs antes de trocar de equipamento não some sem ele saber.
  const cargaNoOutro = rodape.mudanca?.carga != null ? null : aba !== 'anilhas' && mexeuNosLados ? 'anilhas' : aba !== 'pino' && mexeuNoPino ? 'pino' : null;
  const naTelaDeAjustes = tela === 'ajustes' || (tela === 'inicio' && !aba);
  /** Com "Ajustes da máquina" no lugar da carga (sem peso na folha), ela é o começo. */
  const telaDosAjustes: Tela = aba ? 'ajustes' : 'inicio';
  const usar = (semACarga = false, semONovo = false) => {
    setTentou(true);
    if (pontosInvalidos.length) return camposDosPontos.current[pontosInvalidos[0]!]?.focus();
    if (rodape.bloqueado || pinoInvalido && aba === 'pino') return void setTimeout(() => campoDoPino.current?.focus(), 0);
    if (erros.ajustes) {
      setEditando(f.ajustes.findIndex((a) => prontos.ajustes.includes(a) && (!a.nome.trim() || a.posicao == null || (a.limite != null && a.limite < a.posicao))));
      if (!naTelaDeAjustes) irPara('ajustes');
      return void setTimeout(() => campoDoAjuste.current?.focus(), 50);
    }
    if (temNovo && !semONovo) return setAvisando({ de: 'ajuste', semACarga });
    if (Object.keys(erros).length || nadaASalvar) return;
    if (cargaNoOutro && !semACarga) return setAvisando({ de: 'carga', semACarga });
    aoUsar(montagem, rodape.mudanca);
  };

  const erroDoNovo = erroDoNovoAjuste(novo, f.ajustes.length);
  const adicionar = () => {
    if (erroDoNovo) {
      setTentouAdicionar(true);
      if (erroDoNovo.campo === 'nome') setTimeout(() => campoDoAjuste.current?.focus(), 0);
      return;
    }
    mudar({ ajustes: [...f.ajustes, { nome: novo.nome.trim(), posicao: novo.posicao, limite: null }] });
    setNovo(SEM_AJUSTE);
    setTentouAdicionar(false);
    irPara(telaDosAjustes);
  };
  const mudarLados = (lados: Lados) => mudar(lados);
  const mostrarLados = (lados: Lados) => { setLadosCarregados(lados); setJuntos(ladosIguais(lados)); setComSuportes(usaSuportes(lados)); };
  /** O app montou: passa a ser o ponto de partida, como se a folha tivesse aberto assim (nada a perder ao fechar). */
  const montar = (p: MontagemPronta) => {
    const lados = paraEditar(p.lados);
    setPronta(p);
    setAbertura((x) => ({ ...x, f: { ...x.f, ...lados } }));
    mostrarLados(lados);
    mudarLados(lados);
  };
  const semMexerNosLados = mesmosLados(f, ladosCarregados);
  const pesoNoPino = mexeuNoPino && !pinoInvalido ? contaDoPino(pino, unidade, pesoDaPlacaKg).totalKg : null;
  const trocarEquipamento = (t: TipoDeEquipamento) => {
    if (!exercicioId) return;
    guardarEquipamento(exercicioId, t);
    const semConteudo = { salva: SEM_PESO, ultima: SEM_PESO };
    setConteudo(semConteudo);
    setConteudoAntes(semConteudo);
    setTentou(false);
    setPinoInvalido(false);
    if (aba !== 'anilhas' && partesCom(semConteudo, t).aba === 'anilhas' && semMexerNosLados) montar(prontaCom({ serieKg: pesoNoPino }));
  };
  const minhas = marcadas ?? (daAcademia.length ? daAcademia : ANILHAS_SUGERIDAS);
  const comMinhas = comAnilhasDaAcademia(academia, minhas);
  const prontaComMinhas = tela === 'anilhas' ? prontaCom({ anilhasDe: comMinhas, serieKg: pesoNoPino }) : null;
  const vaiMontar = semMexerNosLados && prontaComMinhas?.origem === 'CALCULADA';
  const salvarMinhas = () => {
    if (!prontaComMinhas) return;
    escolherPreferencia({ academia: comMinhas });
    setMarcadas(null);
    // O que já está montado (pelo aluno ou copiado) fica; só as opções do peso que não fecha mudam.
    if (vaiMontar) montar(prontaComMinhas);
    else setPronta({ ...prontaComMinhas, origem: 'COPIA' });
    irPara('inicio');
  };
  // As anilhas de uma máquina valem enquanto o aluno não montou nem digitou a carga; daí em diante a escolha é dele.
  const ladosIntocados = !mexeuNoPino && semMexerNosLados;
  /** Os lados que vieram de outra máquina saem com ela: voltam os da abertura. */
  const ladosDaAbertura = (): Lados | null => {
    if (!ladosIntocados || mesmosLados(ladosCarregados, abertura.f)) return null;
    const dela = ladosDe(abertura.f);
    mostrarLados(dela);
    setApagados(todosApagados);
    if (pontos) return dela;
    setConteudo(conteudoAntes);
    setPronta(prontaCom());
    return dela;
  };
  const salvarPesos = () => {
    if (!pesosNovos || !exercicioId) return;
    if (semVagaDeMaquina(aparelhos, destino.id)) { avisar(SEM_VAGA_DE_MAQUINA, 'perigo'); return; }
    const apelido = jaUsada?.apelido ?? (f.apelido.trim() || maquina.apelido);
    void alterar((atuais) => comPesos(atuais, { id: destino.id, apelido }, pesosNovos));
    if (id !== destino.id) {
      // Fica escolhida com o que já guardava: sem isso o "Usar" apagaria os ajustes dela.
      const dela = jaUsada ? formularioDaMaquina(jaUsada) : { ...formularioDaMontagem(null), apelido };
      const escolhida = (x: FormularioDaMontagem) => ({ ...x, apelido: dela.apelido });
      setId(destino.id);
      setF((x) => ({ ...escolhida(x), ajustes: x.ajustes.length ? x.ajustes : dela.ajustes }));
      setAbertura((x) => ({ id: destino.id, f: { ...escolhida(x.f), ajustes: dela.ajustes } }));
      setOutra(false);
    }
    // O id novo foi gasto: a próxima "Outra máquina" é outra.
    if (destino.id === uid) setUid(novoUid());
    setCriadas((antes) => [...antes, destino.id]);
    if (partes.equipamento && partes.equipamento !== tipo) guardarEquipamento(exercicioId, partes.equipamento);
    setRascunhoDosPesos(null);
    irPara('inicio');
  };
  const naoDivide = () => {
    // Nome digitado sem máquina escolhida é outra máquina, não a de sempre.
    const alvo = f.apelido.trim() ? maquina : destino;
    if (semVagaDeMaquina(aparelhos, alvo.id)) { avisar(SEM_VAGA_PARA_A_ESCOLHA, 'perigo'); return; }
    const guardados = ajustesGuardados(aparelhos.find((a) => a.id === alvo.id), exercicioId);
    const apelido = f.apelido.trim() || alvo.apelido;
    // Só a máquina e os ajustes que estão na folha; ajuste pela metade não trava a escolha.
    const daFolha = montagemDaFolha({ ...prontos, apelido }, null, { id: alvo.id, apelido }).montagem;
    aoNaoDividir({ aparelhoId: alvo.id, apelido, ajustes: daFolha?.ajustes.length ? daFolha.ajustes : guardados, esquerdo: [], direito: [] });
  };
  const escolher = (novo: string) => {
    setRascunhoDosPesos(null);
    const a = aparelhos.find((x) => x.id === novo);
    // A da abertura volta como estava nela, não como a memória a guardou depois.
    const daqui = novo === daPartida?.aparelhoId ? daPartida : semPosicao((exercicioId ? a?.ultimas[exercicioId]?.montagem : null) ?? null);
    const dela = { ...formularioDaMontagem(daqui, semAnilhas), apelido: a?.apelido ?? daqui?.apelido ?? '' };
    const digitada = carga.digitada && !(daPartida && temAnilhas(daPartida));
    const trazLados = !semAnilhas && aba !== null && !!daqui && temAnilhas(daqui) && ladosIntocados && !digitada && (!pontos || cabeNosPontos(daqui, pontos));
    // O peso pedido continua valendo: a montagem dela só entra como estava se der o mesmo peso (ou se não há como calcular).
    const nova = trazLados && !pontos ? prontaCom({ salva: null, daUltima: daqui }) : null;
    const lados = nova?.origem === 'CALCULADA' ? paraEditar(nova.lados) : trazLados && pontos ? nosPontos(daqui, pontos) : ladosDe(dela);
    setId(novo);
    setOutra(false);
    setTentou(false);
    setF({ ...dela, ...(trazLados ? lados : ladosDaAbertura() ?? ladosDe(f)) });
    if (!trazLados) return;
    setPronta(nova);
    setApagados([]);
    mostrarLados(lados);
    if (aba === 'anilhas') return;
    setConteudoAntes(conteudo);
    setConteudo({ salva: { montagem: daqui, extra: null }, ultima: SEM_PESO });
  };
  const novaMaquina = (escolhida: boolean) => {
    setRascunhoDosPesos(null);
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
    const aplicar = (x: FormularioDaMontagem): FormularioDaMontagem => ({ ...x, apelido: c.apelido, ajustes: c.ajustes.map((y) => ({ ...y })) });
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
    // Uma vez só, na primeira grade.
    const abrirMinhas = qual === 'direito' ? null : <Botao rotulo="Minhas anilhas" tipo="fantasma" tamanho="pequeno" Icone={Pencil} aoTocar={() => irPara('anilhas')} />;
    const grade = (s: SuporteDeAnilhas, i: number, rotulo: string, deQual: string) => (
      <EscolhaDeAnilhas rotulo={rotulo} acao={comSuportes ? null : abrirMinhas} de={deQual} anilhas={s.anilhas} aoTocar={(kg, delta) => trocar(i, comAnilha(s, kg, delta))} aoLimpar={() => trocar(i, { ...s, anilhas: [] })} />
    );
    if (!comSuportes) return <View key={qual}>{grade(suportes[0]!, 0, titulo, de)}</View>;
    return (
      <View key={qual} role="group" aria-label={titulo} style={estilos.suportes}>
        <View style={estilos.tituloDosSuportes}>
          <Texto variante="bloco" nivel={3} style={estilos.encolhe}>{titulo}</Texto>
          {abrirMinhas}
        </View>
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
  // Na pergunta não há para onde voltar: sem saber onde fica o peso a folha não tem o que mostrar.
  const podeVoltar = tela !== 'inicio' && !partes.pergunta;
  const pai: Tela = tela === 'outro' ? telaDosAjustes : 'inicio';
  const voltar = () => irPara(pai);
  const nomeDaMaquina = f.apelido.trim() || maquina.apelido;
  const titulo = naTelaDeAjustes ? 'Ajustes da máquina' : { inicio: 'Carga e ajustes', ajustes: '', equipamento: 'Onde fica o peso?', anilhas: 'Minhas anilhas', pesos: 'Pesos da máquina', outro: 'Outro ajuste', onde: 'Onde pesa mais' }[tela];
  const subtitulo = tela === 'inicio' ? `Série ${numero} · ${exercicio}` : { ajustes: 'Ficam salvos para a próxima vez', equipamento: exercicio, anilhas: 'Vale para todos os exercícios', pesos: exercicio, outro: nomeDaMaquina, onde: 'A máquina gira e o ponto mais pesado muda' }[tela];
  const acaoDaTela = tela === 'inicio' ? botaoDeUsar
    : tela === 'anilhas' ? <Botao cheio rotulo={vaiMontar ? 'Salvar e montar' : 'Salvar anilhas'} aoTocar={salvarMinhas} desabilitado={!minhas.length} motivo={minhas.length ? undefined : 'Marque pelo menos uma anilha.'} />
      : tela === 'pesos' ? <Botao cheio rotulo="Salvar pesos" aoTocar={salvarPesos} desabilitado={!pesosNovos} motivo={pesosNovos ? undefined : 'Informe a primeira placa, de quanto em quanto e a última.'} />
      : tela === 'outro' ? <Botao cheio rotulo="Adicionar" aoTocar={adicionar} />
      : <Botao cheio rotulo={tela === 'onde' ? 'Entendi' : 'Pronto'} aoTocar={voltar} desabilitado={partes.pergunta} motivo={partes.pergunta ? 'Escolha onde fica o peso.' : undefined} />;
  const equipamento = partes.equipamento ? <LinhaDoEquipamento tipo={partes.equipamento} aoTrocar={() => irPara('equipamento')} /> : null;
  const naoFecha = aba === 'anilhas' ? pronta?.naoFecha : null;
  const doTreino = carga.fixaKg != null ? { kg: carga.fixaKg, origem: 'TREINO' as const } : null;
  const pedido = aba === 'anilhas' ? pronta?.pedido : doTreino;

  return (
    <Folha visivel lateral detalhe titulo={titulo} subtitulo={subtitulo}
      iconeDoTitulo={podeVoltar ? <IconeBotao Icone={ArrowLeft} rotulo={pai === 'ajustes' || !aba ? 'Voltar para os ajustes' : 'Voltar para a carga'} moldura aoTocar={voltar} /> : undefined}
      aoFechar={podeVoltar ? voltar : fechar} aoFecharNoX={fechar} rodape={acaoDaTela}>
      {trocouDeTela ? <InicioDaTela key={tela} rotulo={titulo} /> : null}
      {tela === 'equipamento' ? (
        <OndeFicaOPeso tipo={partes.equipamento} academia={academia} aoEscolher={trocarEquipamento} />
      ) : tela === 'anilhas' ? (
        <MinhasAnilhas marcadas={minhas} aoMudar={setMarcadas} />
      ) : tela === 'pesos' ? (
        <PesosDaMaquina rascunho={doRascunho} aoMudar={(r) => setRascunhoDosPesos({ id: destino.id, r })} outras={outrasComPesos} />
      ) : tela === 'outro' ? (
        <OutroAjuste novo={novo} erro={tentouAdicionar ? erroDoNovo : null} campoDoNome={campoDoAjuste} aoMudar={setNovo} />
      ) : tela === 'onde' ? (
        <OndePesaMais />
      ) : naTelaDeAjustes ? (
        <>
          {aba ? null : equipamento}
          <AjustesDaMaquina f={f} aoMudar={mudar} maquinas={maquinas} maquinaId={id} nomeAutomatico={nova.apelido} editando={editando} aoEditar={setEditando}
            erro={tentou ? erros.ajustes ?? null : null} campoComErro={campoDoAjuste} conflitos={conflitos} aoEscolher={escolher} aoAdicionar={() => novaMaquina(true)}
            aoArquivar={id && doExercicio.some((a) => a.id === id) ? () => { aoArquivar(id); novaMaquina(false); } : null} aoResolver={resolver}
            aoAbrirOutro={() => irPara('outro')} />
          {aba ? null : tirar}
          {tentou && nadaASalvar && !aba ? <MensagemDeErro erro="Anote pelo menos um ajuste." /> : null}
        </>
      ) : (
        <View style={estilos.corpo}>
          <View style={pontos ? estilos.topo : null}>
            <View style={pontos ? estilos.cresce : null} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Total: ${conta!.total ?? 'não informado'}${conta!.conta ? `. ${conta!.conta}` : ''}`}>
              <View style={estilos.total}>
                <Texto variante="destaque" style={estilos.numero}>{conta!.numero}</Texto>
                {conta!.totalKg == null ? null : <Texto variante="suave" style={estilos.unidade}>{unidade}</Texto>}
              </View>
              {/* A linha nunca some (com lados diferentes, cabem as duas linhas da conta): o primeiro toque não empurra a grade. */}
              <Texto variante="suave" style={aba === 'anilhas' && !juntos ? estilos.contaDosDoisLados : null}>{conta!.conta ?? (pontos ? 'Informe o peso de cada ponto' : aba === 'anilhas' ? 'Toque nas anilhas para montar' : 'Informe o peso no pino')}</Texto>
            </View>
            {pontos && juntos && temDesenho(pontos) ? (
              <TresPontos pesos={f.esquerdo.map(pesoDoSuporte)} textos={f.esquerdo.map((s) => numeroDaCarga(pesoDoSuporte(s), unidade))} rotulo="Desenho da máquina com o peso de cada ponto" />
            ) : null}
            {pedido ? <Texto numerico variante="suave">{textoDoPedido(pedido, unidade)}</Texto> : null}
          </View>
          {equipamento}
          {aba === 'pino' ? (
            <CamposDoPino de={`da série ${numero}`} carga={pino} pesoDaPlacaKg={pesoDaPlacaKg} passoKg={passoKg} comAnilhas={partes.anilhasNaPilha} campo={campoDoPino}
              aoMudar={(c) => { setTentou(false); setPino(c); }} aoValidade={(ok) => setPinoInvalido(!ok)}
              pilha={pesos && {
                desenho: <PilhaDaMaquina rotulo={`Peso no pino da série ${numero}`} pesos={pesos} kg={kgNoPino} anilhas={pino.anilhas ?? []} aoEscolher={escolherPlaca} />,
                foraDela: kgNoPino != null && indiceDaPlaca(kgDasPlacas(pesos, unidade), kgNoPino) < 0,
                aoCorrigir: () => irPara('pesos'),
              }}
              convite={podeTerPilha && !pesos ? (
                <View style={estilos.naLinha}>
                  <Botao rotulo="Informar os pesos da máquina" tipo="fantasma" tamanho="pequeno" Icone={Plus} aoTocar={() => irPara('pesos')} />
                </View>
              ) : null} />
          ) : (
            <>
              {pontos ? null : <DesenhoDasAnilhas {...ladosDe(f)} />}
              {naoFecha ? <PesoQueNaoFecha peso={naoFecha} totalKg={conta!.totalKg} aoEscolher={(o) => { mudarLados(paraEditar(o.lados)); setJuntos(true); setComSuportes(false); }} />
                : pronta?.origem === 'CALCULADA' ? <JaMontado visivel={!mexeuNosLados} /> : null}
              {daAcademia.length || pontos ? null : <ConviteDasAnilhas aoInformar={() => irPara('anilhas')} />}
              <InterruptorComMotivo rotulo="Os dois lados iguais" valor={juntos}
                aoMudar={(v) => { setJuntos(v); setPontosInvalidos([]); if (v) mudarLados(aoLigarLadosIguais(f.esquerdo, f.direito)); }} />
              {juntos ? lado('ambos') : [lado('esquerdo'), lado('direito')]}
              {pontos ? (
                <View style={estilos.naLinha}>
                  <Botao rotulo="Minha máquina não divide o peso" tipo="fantasma" tamanho="pequeno" Icone={Ban} aoTocar={naoDivide} />
                </View>
              ) : null}
              {comSuportes || pontos ? null : (
                <View style={estilos.naLinha}>
                  <Botao rotulo="Mais de um suporte por lado" tipo="fantasma" tamanho="pequeno" aoTocar={() => setComSuportes(true)} />
                </View>
              )}
              {erros.anilhas ? <MensagemDeErro erro={erros.anilhas} /> : null}
            </>
          )}
          {partes.ajustes ? (
            <LinhaQueAbre Icone={SlidersHorizontal} titulo="Ajustes da máquina" resumo={resumoDosAjustes(f.ajustes, f.perfil)}
              rotulo={`Ajustes da máquina: ${resumoDosAjustes(f.ajustes, f.perfil)}${conflitos.length ? '. Uma máquina tem duas versões' : ''}`} aoTocar={() => irPara('ajustes')}>
              {conflitos.length ? <Texto variante="pequeno" cor={cores.atencao}>Uma máquina tem duas versões: escolha qual fica.</Texto> : null}
            </LinhaQueAbre>
          ) : null}
          {tirar}
          {tentou && nadaASalvar && !rodape.bloqueado ? <MensagemDeErro erro="Informe o peso ou anote um ajuste." /> : null}
        </View>
      )}
      {aviso}
      <AvisoSairSemSalvar visivel={!!avisando} aoContinuar={() => { setAvisando(null); if (avisando?.de === 'ajuste') irPara('outro'); }}
        aoSair={() => { setAvisando(null); usar(avisando?.de === 'carga' || !!avisando?.semACarga, true); }}
        textos={avisando?.de === 'ajuste' ? {
          titulo: 'Salvar sem esse ajuste?', sair: 'Salvar sem esse ajuste', mensagem: 'Você começou um ajuste em "Outro ajuste" e não tocou em "Adicionar".',
        } : {
          titulo: 'Salvar sem esse peso?', sair: 'Salvar sem esse peso',
          mensagem: cargaNoOutro === 'anilhas' ? 'As anilhas que você montou não entram na série. Para usar, toque em "Trocar" e volte para o equipamento com anilhas.' : 'O peso que você pôs no pino não entra na série. Para usar, toque em "Trocar" e volte para "Máquina de pino".',
        }} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  total: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(0.75) },
  numero: { fontFamily: fontes.negrito, fontSize: 40, lineHeight: 46 },
  unidade: { fontSize: 18, lineHeight: 24 },
  contaDosDoisLados: { minHeight: 40 },
  tituloDosSuportes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  encolhe: { flexShrink: 1 },
  suportes: { gap: espaco(1.5) },
  suporte: { gap: espaco(1) },
  linhaDoSuporte: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  naLinha: { flexDirection: 'row' },
  cresce: { flex: 1, minWidth: 0 },
});
