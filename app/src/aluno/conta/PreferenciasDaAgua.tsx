import { CupSoda, Pencil, Plus, Undo2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput, type TextStyle } from 'react-native';

import type { RecipienteDeAgua } from '../../api/tipos';
import { volumeDeAgua } from '../../dominio/aguaDoDia';
import {
  COMO_FUNCIONA_A_AGUA,
  metaQueVale,
  NOME_MAXIMO,
  recipienteDaAgua,
  rotuloDoRecipiente,
  validarMeta,
  validarRecipiente,
  type ErrosDoRecipiente,
} from '../../dominio/preferenciaDeAgua';
import { useAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const COMO_FUNCIONA = comIcones(COMO_FUNCIONA_A_AGUA, [CupSoda, Plus, Undo2]);
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

/** O recipiente em edição: o que foi digitado e os erros por campo. */
interface Edicao {
  nome: string;
  tamanho: string;
  erros: ErrosDoRecipiente;
}

/** Litros com vírgula para o campo da meta ("2,5"), sem zeros à toa. */
const litrosNoCampo = (ml: number) => String(ml / 1000).replace('.', ',');

/**
 * Bloco "Água" em Aparência e preferências da Conta do aluno (18/12, `docs/planos/agua-recipientes-18-12.md`; um recipiente
 * só desde 19/12): o recipiente que o botão da água soma (nome e tamanho; padrão "Copo · 250 ml"), com "Editar"; e a meta
 * do aluno, que só vale quando o treinador não definiu uma (aí o bloco diz que a do treinador vale, sem campo). Dado
 * antigo com vários recipientes vale pelo primeiro, e salvar grava só ele. Cada mudança grava na hora e vai pela fila
 * (`definirPreferenciaDeAgua`), também sem internet. A meta do treinador (21/12) é a "Água por dia" da dieta guardada no
 * aparelho ou, sem ela, a do cadastro (`metaDoTreinadorMl`, só leitura, que vem com a preferência e fica na cópia local).
 */
export function PreferenciasDaAgua() {
  const { preferenciaDeAgua: p, definirPreferenciaDeAgua, repositorio } = useAluno();
  const dietaSalva = useCarregar('dieta-salva-para-agua', () => repositorio.lerDieta());
  const vale = metaQueVale(dietaSalva.dados?.conteudo.aguaLitros, p.metaDoTreinadorMl, null);
  const metaDoTreinador = vale?.ml ?? null;
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const recipiente = recipienteDaAgua(p);
  const gravar = (recipientes: RecipienteDeAgua[], metaMl = p.metaMl) => definirPreferenciaDeAgua({ recipientes, metaMl });

  return (
    <Cartao titulo="Água">
      <ListaComIcones itens={COMO_FUNCIONA} compacta />
      <View style={estilos.grupo}>
        <Texto variante="secao" nivel={3}>Recipiente</Texto>
        {edicao ? (
          <FormularioDoRecipiente edicao={edicao} aoMudar={setEdicao} aoCancelar={() => setEdicao(null)}
            aoSalvar={(valor) => { gravar([{ id: recipiente.id, ...valor }]); setEdicao(null); }} />
        ) : (
          <LinhaDoRecipiente recipiente={recipiente} aoEditar={() => setEdicao({ nome: recipiente.nome, tamanho: String(recipiente.ml), erros: {} })} />
        )}
      </View>
      {dietaSalva.dados === undefined && !dietaSalva.erro ? null : (
        <MetaDoAluno key={String(p.metaMl)} metaMl={p.metaMl} metaDoTreinador={metaDoTreinador} aoMudar={(metaMl) => gravar([recipiente], metaMl)} />
      )}
    </Cartao>
  );
}

function LinhaDoRecipiente({ recipiente: r, aoEditar }: { recipiente: RecipienteDeAgua; aoEditar: () => void }) {
  const { cores } = useTema();
  const rotulo = rotuloDoRecipiente(r);
  return (
    <View style={[estilos.linha, { borderColor: cores.borda }]}>
      <Texto style={[estilos.nome, TABULAR]}>{rotulo}</Texto>
      <View style={estilos.acoes}>
        <IconeBotao Icone={Pencil} compacto rotulo={`Editar ${rotulo}`} aoTocar={aoEditar} />
      </View>
    </View>
  );
}

/** Nome e tamanho: confere ao sair do campo e ao salvar; com erro, o foco vai ao primeiro campo errado. */
function FormularioDoRecipiente({ edicao, aoMudar, aoSalvar, aoCancelar }: {
  edicao: Edicao;
  aoMudar: (e: Edicao) => void;
  aoSalvar: (valor: { nome: string; ml: number }) => void;
  aoCancelar: () => void;
}) {
  const { cores } = useTema();
  const nome = useRef<TextInput>(null);
  const tamanho = useRef<TextInput>(null);
  const conferirCampo = (campo: keyof ErrosDoRecipiente) => {
    if (!edicao[campo].trim()) return;
    aoMudar({ ...edicao, erros: { ...edicao.erros, [campo]: validarRecipiente(edicao).erros[campo] } });
  };
  const salvar = () => {
    const { erros, valor } = validarRecipiente(edicao);
    if (valor) return aoSalvar(valor);
    aoMudar({ ...edicao, erros });
    (erros.nome ? nome : tamanho).current?.focus();
  };
  return (
    <View style={[estilos.formulario, { borderColor: cores.bordaCampo }]}>
      <View style={estilos.campos}>
        <View style={estilos.campoNome}>
          <Campo ref={nome} rotulo="Nome" valor={edicao.nome} erro={edicao.erros.nome} autoFocus maxLength={NOME_MAXIMO + 10}
            aoMudar={(t) => aoMudar({ ...edicao, nome: t, erros: { ...edicao.erros, nome: undefined } })}
            onBlur={() => conferirCampo('nome')} returnKeyType="next" onSubmitEditing={() => tamanho.current?.focus()} />
        </View>
        <View style={estilos.campoTamanho}>
          <Campo ref={tamanho} rotulo="Tamanho em ml" valor={edicao.tamanho} erro={edicao.erros.tamanho} numerico keyboardType="decimal-pad"
            ajuda="Também aceita litros, como 0,5 L."
            aoMudar={(t) => aoMudar({ ...edicao, tamanho: t, erros: { ...edicao.erros, tamanho: undefined } })}
            onBlur={() => conferirCampo('tamanho')} returnKeyType="done" onSubmitEditing={salvar} />
        </View>
      </View>
      <View style={estilos.acoesDoFormulario}>
        <Botao rotulo="Salvar" tipo="primario" aoTocar={salvar} />
        <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoCancelar} />
      </View>
    </View>
  );
}

/**
 * A meta: com a do treinador, o valor e "Definida pelo seu treinador", sem campo (a do aluno fica guardada e volta a valer se
 * o treinador tirar a dele); sem ela, o campo em litros (salva ao tocar em "Salvar" ou com Enter) e "Tirar minha meta".
 */
function MetaDoAluno({ metaMl, metaDoTreinador, aoMudar }: { metaMl: number | null; metaDoTreinador: number | null; aoMudar: (ml: number | null) => void }) {
  const [texto, setTexto] = useState(metaMl === null ? '' : litrosNoCampo(metaMl));
  const [erro, setErro] = useState<string | null>(null);
  const campo = useRef<TextInput>(null);
  if (metaDoTreinador !== null) {
    return (
      <View style={estilos.grupo}>
        <Texto variante="secao" nivel={3}>Meta de água</Texto>
        <Texto style={TABULAR}>{volumeDeAgua(metaDoTreinador)} por dia</Texto>
        <Texto variante="suave">
          {metaMl === null ? 'Definida pelo seu treinador.' : `Definida pelo seu treinador. A sua, de ${volumeDeAgua(metaMl)}, volta a valer se ele tirar a dele.`}
        </Texto>
      </View>
    );
  }
  const salvar = () => {
    const r = validarMeta(texto);
    if ('erro' in r) {
      setErro(r.erro);
      campo.current?.focus();
      return;
    }
    setErro(null);
    setTexto(litrosNoCampo(r.ml));
    aoMudar(r.ml);
  };
  const mudou = texto.trim() !== (metaMl === null ? '' : litrosNoCampo(metaMl));
  return (
    <View style={estilos.grupo}>
      <Texto variante="secao" nivel={3}>Meta de água</Texto>
      <View style={estilos.campos}>
        <View style={estilos.campoTamanho}>
          <Campo ref={campo} rotulo="Minha meta por dia" valor={texto} erro={erro} numerico keyboardType="decimal-pad" sufixo="L"
            ajuda={metaMl === null ? 'Sem meta, a água mostra só o que você tomou.' : 'Seu treinador não definiu uma meta; vale a sua.'}
            aoMudar={(t) => { setTexto(t); setErro(null); }} returnKeyType="done" onSubmitEditing={salvar} />
        </View>
      </View>
      <View style={estilos.acoesDoFormulario}>
        <Botao rotulo="Salvar meta" tipo="secundario" desabilitado={!mudou} motivo={mudou ? undefined : 'Nada mudou.'} aoTocar={salvar} />
        {metaMl === null ? null : (
          <Botao rotulo="Tirar minha meta" tipo="fantasma" aoTocar={() => { setTexto(''); setErro(null); aoMudar(null); }} />
        )}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  lista: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1), borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: espaco(0.25) },
  nome: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, fontFamily: fontes.semi },
  acoes: { flexDirection: 'row', marginLeft: 'auto' },
  formulario: { gap: espaco(1.5), borderWidth: 1, borderRadius: 12, padding: espaco(1.5) },
  campos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  campoNome: { flexGrow: 2, flexBasis: 180, minWidth: 0 },
  campoTamanho: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
  acoesDoFormulario: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
