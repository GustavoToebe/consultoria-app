import { router } from 'expo-router';
import { useRef, useState } from 'react';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { hojeDoCiclo } from '../../dominio/cicloMenstrual';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { camposDoTipo, erroDaData, lerCampos, ritmoDoRegistro, unidadeDaDistancia, type CampoDoCardio } from '../../dominio/registroDeCardio';
import { novoUid } from '../../dominio/uid';
import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useAviso } from '../../ui/Aviso';
import { focarPrimeiroComErro } from '../../ui/erros';
import { caminhoDaImagem, pedidoDosCampos, type AlvoDoCardio } from './alvoDoCardio';

type Focavel = { focus: () => void };
type CampoDaTela = CampoDoCardio | 'tipo' | 'data';
/** A ordem da tela. */
const ORDEM_DO_FOCO: readonly CampoDaTela[] = ['tipo', 'data', 'duracao', 'distancia', 'inclinacao', 'nivel', 'andares'];

/**
 * Estado do resumo do cardio, o mesmo na tela e na folha. Digitar "40" ou vir do cronômetro dá no mesmo formulário (D6). O
 * erro de um campo aparece ao sair dele (se tem algo escrito) ou ao salvar; ao salvar, o foco vai ao primeiro com erro.
 */
export function useFormularioDoCardio(alvo: AlvoDoCardio, aoSalvo: () => void) {
  const { salvarCardio, definirCardioEmAndamento } = useAluno();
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
  const problemaDaData = dataIso ? erroDaData(dataIso, hojeDoCiclo()) : 'Informe a data (DD/MM/AAAA).';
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
    } catch {
      setSalvando(false);
      setFalha('Não foi possível salvar neste aparelho. O que você digitou continua aqui: tente de novo.');
      return;
    }
    avisar('Cardio salvo.', 'sucesso', { rotulo: 'Criar imagem', aoTocar: () => router.push(caminhoDaImagem(salvo)) });
    aoSalvo();
  };

  const alterado = tipo !== alvo.tipo || (alvo.dataEditavel && data !== dataParaTela(alvo.data)) || campos.some((c) => (textos[c] ?? '') !== (alvo.textos[c] ?? ''));
  return {
    alvo, tipo, data, textos, campos, erros, salvando, alterado,
    /** Erro que não é de um campo à vista (a data travada fora do prazo, a gravação que falhou). */
    falha: falha ?? (tentou && !alvo.dataEditavel ? problemaDaData : null),
    pedido: pedidoDosCampos(alvo.pedido, tipo),
    /** Nulo no tipo que não mostra ritmo; "—" sem distância. */
    ritmo: tipo && lido.valores ? ritmoDoRegistro(tipo, lido.valores.duracaoSeg, lido.valores.distanciaM) : tipo ? ritmoDoRegistro(tipo, 0, null) : null,
    mudarTipo: (novo: TipoDeRegistroDeCardio) => {
      // "5" em km viraria 5 m: com outra unidade, a distância digitada sai.
      if (tipo && unidadeDaDistancia(novo) !== unidadeDaDistancia(tipo)) setTextos((antes) => ({ ...antes, distancia: '' }));
      setTipo(novo);
    },
    mudarData: setData,
    mudar: (campo: CampoDoCardio, texto: string) => setTextos((antes) => ({ ...antes, [campo]: texto })),
    conferir,
    salvar: () => void salvar(),
    /** `ref` de cada campo, para o foco ir ao primeiro com erro. */
    guardar: (campo: CampoDaTela, no: Focavel | null) => { alvosDoFoco.current[campo] = no; },
  };
}

export type FormularioDoCardio = ReturnType<typeof useFormularioDoCardio>;
