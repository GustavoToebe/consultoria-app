import { router } from 'expo-router';
import { useRef, useState } from 'react';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { ultimaVezDoTipo } from '../../dominio/cardioDoAluno';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { ajustarCampo, camposDoTipo, erroDaData, lerCampos, ritmoDoRegistro, unidadeDaDistancia, type CampoDoCardio } from '../../dominio/registroDeCardio';
import { novoUid } from '../../dominio/uid';
import { ErroApi } from '../../api/cliente';
import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useAviso } from '../../ui/Aviso';
import { focarPrimeiroComErro } from '../../ui/erros';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { caminhoDaImagem, pedidoDosCampos, type AlvoDoCardio } from './alvoDoCardio';

type Focavel = { focus: () => void };
type CampoDaTela = CampoDoCardio | 'tipo' | 'data';
/** Os que têm − e +. */
export type CampoComPasso = Parameters<typeof ajustarCampo>[1];
/** A ordem da tela. */
const ORDEM_DO_FOCO: readonly CampoDaTela[] = ['tipo', 'data', 'duracao', 'distancia', 'inclinacao', 'nivel', 'andares'];

/**
 * Estado do "Como foi?". Digitar "40" ou vir do cronômetro dá no mesmo formulário (D6). O erro de um campo aparece ao sair
 * dele (se tem algo escrito) ou ao salvar; ao salvar, o foco vai ao primeiro com erro. O pedido e a última vez são só atalhos:
 * nada que o aluno não escolheu é gravado.
 */
export function useFormularioDoCardio(alvo: AlvoDoCardio, aoSalvo: (salvo: RegistroCardioLocal) => void) {
  const hoje = useHojeEmBrasilia();
  const { cardios, salvarCardio, definirCardioEmAndamento } = useAluno();
  const { avisar } = useAviso();
  const [tipo, setTipo] = useState(alvo.tipo);
  const [data, setData] = useState(() => dataParaTela(alvo.data));
  const [textos, setTextos] = useState(alvo.textos);
  const [conferidos, setConferidos] = useState<readonly CampoDaTela[]>([]);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  // Um id por formulário (o do cronômetro, quando veio dele): salvar de novo não cria outro cardio.
  const [id] = useState(() => alvo.registro?.id ?? alvo.id ?? novoUid());

  const alvosDoFoco = useRef<Partial<Record<CampoDaTela, Focavel | null>>>({});

  // Sem tipo só se sabe do tempo e do esforço; os outros campos dependem dele.
  const campos: CampoDoCardio[] = tipo ? camposDoTipo(tipo) : ['duracao', 'esforco'];
  const lido = lerCampos(tipo ?? 'OUTRO', Object.fromEntries(campos.map((c) => [c, textos[c]])));
  const dataIso = alvo.dataEditavel ? dataDaTela(data) : alvo.data;
  const problemaDaData = dataIso ? erroDaData(dataIso, hoje) : 'Informe a data (DD/MM/AAAA).';
  const problemas: Partial<Record<CampoDaTela, string>> = {
    ...lido.erros, ...(tipo ? null : { tipo: 'Escolha o tipo de cardio.' }), ...(problemaDaData ? { data: problemaDaData } : null),
  };
  const erros: Partial<Record<CampoDaTela, string>> = Object.fromEntries(
    Object.entries(problemas).filter(([campo]) => tentou || conferidos.includes(campo as CampoDaTela)),
  );

  const conferir = (campo: CampoDaTela, texto: string) => {
    if (texto.trim() && !conferidos.includes(campo)) setConferidos([...conferidos, campo]);
  };

  const salvar = async () => {
    if (salvando) return;
    setTentou(true);
    setFalha(null);
    if (!tipo || !dataIso || problemaDaData || !lido.valores) {
      focarPrimeiroComErro(problemas as Record<string, string>, ORDEM_DO_FOCO.map((campo) => [campo, { current: alvosDoFoco.current[campo] ?? null }]));
      return;
    }
    setSalvando(true);
    // Batimento e calorias ficam fora enquanto a trava de privacidade existir (D15): o aparelho nem os guarda.
    const { duracaoSeg, distanciaM, inclinacao, nivel, andares, esforco } = lido.valores;
    // O do plano mantém o id do registro anterior (mesmo removido), que pode não ser o daqui.
    let salvo: RegistroCardioLocal;
    try {
      salvo = await salvarCardio({ ...alvo.registro, ...alvo.vinculo, id, data: dataIso, tipo, duracaoSeg, distanciaM, inclinacao, nivel, andares, esforco });
      if (alvo.doCronometro) await definirCardioEmAndamento(null);
    } catch (erro) {
      setSalvando(false);
      setFalha(erro instanceof ErroApi ? erro.message : 'Não foi possível salvar neste aparelho. O que você digitou continua aqui: tente de novo.');
      return;
    }
    // O cardio novo tem a própria tela ("Salvou"); a correção só avisa.
    if (alvo.registro) avisar('Cardio salvo.', 'sucesso', { rotulo: 'Criar imagem', aoTocar: () => router.push(caminhoDaImagem(salvo)) });
    aoSalvo(salvo);
  };

  const pedido = pedidoDosCampos(alvo.pedido, tipo);
  const ultimaVez = tipo ? ultimaVezDoTipo(cardios.filter((c) => c.id !== id), tipo) : {};
  /** "Pedido: 5 km" e "Última vez: 4,2 km" do campo; preenchem só no toque. O tempo do cronômetro já é o medido. */
  const atalhosDe = (campo: CampoComPasso): { nome: string; valor: string; texto: string }[] => {
    if (campo === 'duracao' && alvo.doCronometro) return [];
    const doPedido = campo === 'duracao' || campo === 'distancia' ? pedido[campo] : undefined;
    const antes = ultimaVez[campo];
    const sufixo = campo === 'distancia' && tipo ? ` ${unidadeDaDistancia(tipo) ?? ''}` : campo === 'inclinacao' ? '%' : '';
    return [
      ...(doPedido ? [{ nome: 'Pedido', valor: doPedido.texto, texto: doPedido.campo }] : []),
      ...(antes ? [{ nome: 'Última vez', valor: `${antes}${sufixo}`, texto: antes }] : []),
    ];
  };

  const alterado = tipo !== alvo.tipo || (alvo.dataEditavel && data !== dataParaTela(alvo.data)) || campos.some((c) => (textos[c] ?? '') !== (alvo.textos[c] ?? ''));
  return {
    alvo, tipo, data, textos, campos, erros, salvando, alterado,
    /** Erro que não é de um campo à vista (a data travada fora do prazo, a gravação que falhou). */
    falha: falha ?? (tentou && !alvo.dataEditavel ? problemaDaData : null),
    atalhosDe,
    /** Nulo no tipo que não mostra ritmo; "—" sem distância. */
    ritmo: tipo && lido.valores ? ritmoDoRegistro(tipo, lido.valores.duracaoSeg, lido.valores.distanciaM) : tipo ? ritmoDoRegistro(tipo, 0, null) : null,
    mudarTipo: (novo: TipoDeRegistroDeCardio) => {
      // "5" em km viraria 5 m: com outra unidade, a distância digitada sai.
      if (tipo && unidadeDaDistancia(novo) !== unidadeDaDistancia(tipo)) setTextos((antes) => ({ ...antes, distancia: '' }));
      setTipo(novo);
    },
    mudarData: setData,
    mudar: (campo: CampoDoCardio, texto: string) => setTextos((antes) => ({ ...antes, [campo]: texto })),
    /** "−" e "+". O valor passa a ser conferido na hora. */
    ajustar: (campo: CampoComPasso, sentido: 1 | -1) => setTextos((antes) => ({ ...antes, [campo]: ajustarCampo(tipo ?? 'OUTRO', campo, antes[campo] ?? '', sentido) })),
    conferir,
    salvar: () => void salvar(),
    /** `ref` de cada campo, para o foco ir ao primeiro com erro. */
    guardar: (campo: CampoDaTela, no: Focavel | null) => { alvosDoFoco.current[campo] = no; },
  };
}

export type FormularioDoCardio = ReturnType<typeof useFormularioDoCardio>;
