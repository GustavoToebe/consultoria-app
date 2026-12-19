import { ArrowDown, ArrowUp, CupSoda, Pencil, Plus, Trash2, Undo2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput, type TextStyle } from 'react-native';

import type { RecipienteDeAgua } from '../../api/tipos';
import { metaEmMl, volumeDeAgua } from '../../dominio/aguaDoDia';
import {
  COMO_FUNCIONA_A_AGUA,
  motivoParaNaoAdicionar,
  moverRecipiente,
  NOME_MAXIMO,
  rotuloDoRecipiente,
  validarMeta,
  validarRecipiente,
  type ErrosDoRecipiente,
} from '../../dominio/preferenciaDeAgua';
import { novoUid } from '../../dominio/uid';
import { useAluno } from '../../offline/AlunoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const COMO_FUNCIONA = comIcones(COMO_FUNCIONA_A_AGUA, [CupSoda, Plus, Undo2]);
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

/** O recipiente em edição: um existente (pelo id) ou o novo, com o que foi digitado e os erros por campo. */
interface Edicao {
  id: string | null;
  nome: string;
  tamanho: string;
  erros: ErrosDoRecipiente;
}

/** Litros com vírgula para o campo da meta ("2,5"), sem zeros à toa. */
const litrosNoCampo = (ml: number) => String(ml / 1000).replace('.', ',');

/**
 * Bloco "Água" em Aparência e preferências da Conta do aluno (18/12, `docs/planos/agua-recipientes-18-12.md`): até 3
 * recipientes (nome e tamanho), com editar, remover (com `PainelConfirmacao`) e ↑/↓ para a ordem dos botões na água; e a
 * meta do aluno, que só vale quando o treinador não pôs "Água por dia" na dieta (aí o bloco diz que a do treinador vale).
 * Cada mudança grava na hora e vai pela fila (`definirPreferenciaDeAgua`), também sem internet. A meta do treinador vem da
 * dieta guardada no aparelho (sem buscar a API daqui): quem nunca abriu a dieta vê o campo, e o cartão da água continua
 * usando a do treinador.
 */
export function PreferenciasDaAgua() {
  const { preferenciaDeAgua: p, definirPreferenciaDeAgua, repositorio } = useAluno();
  const dietaSalva = useCarregar('dieta-salva-para-agua', () => repositorio.lerDieta());
  const metaDoTreinador = metaEmMl(dietaSalva.dados?.conteudo.aguaLitros);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [removendo, setRemovendo] = useState<RecipienteDeAgua | null>(null);
  const motivoDoNovo = motivoParaNaoAdicionar(p.recipientes);
  const gravar = (recipientes: RecipienteDeAgua[], metaMl = p.metaMl) => definirPreferenciaDeAgua({ recipientes, metaMl });

  return (
    <Cartao titulo="Água">
      <ListaComIcones itens={COMO_FUNCIONA} compacta />
      <View style={estilos.grupo}>
        <Texto variante="secao" nivel={3}>Recipientes</Texto>
        {p.recipientes.length === 0 ? <Texto variante="suave">Nenhum recipiente. Na água fica só o “Outro valor”.</Texto> : null}
        <View role="list" style={estilos.lista}>
          {p.recipientes.map((r, i) =>
            edicao?.id === r.id ? (
              <FormularioDoRecipiente key={r.id} edicao={edicao} aoMudar={setEdicao} aoCancelar={() => setEdicao(null)}
                aoSalvar={(valor) => { gravar(p.recipientes.map((x) => (x.id === r.id ? { ...x, ...valor } : x))); setEdicao(null); }} />
            ) : (
              <LinhaDoRecipiente key={r.id} recipiente={r} primeiro={i === 0} ultimo={i === p.recipientes.length - 1}
                aoSubir={() => gravar(moverRecipiente(p.recipientes, i, i - 1))}
                aoDescer={() => gravar(moverRecipiente(p.recipientes, i, i + 1))}
                aoEditar={() => setEdicao({ id: r.id, nome: r.nome, tamanho: String(r.ml), erros: {} })}
                aoRemover={() => setRemovendo(r)} />
            ),
          )}
          {edicao && edicao.id === null ? (
            <FormularioDoRecipiente edicao={edicao} aoMudar={setEdicao} aoCancelar={() => setEdicao(null)}
              aoSalvar={(valor) => { gravar([...p.recipientes, { id: novoUid(), ...valor }]); setEdicao(null); }} />
          ) : null}
        </View>
        {edicao?.id === null ? null : (
          <View style={estilos.inicio}>
            <Botao rotulo="Adicionar recipiente" tipo="acao" Icone={Plus} desabilitado={!!motivoDoNovo} motivo={motivoDoNovo ?? undefined}
              aoTocar={() => setEdicao({ id: null, nome: '', tamanho: '', erros: {} })} />
          </View>
        )}
      </View>
      {dietaSalva.dados === undefined && !dietaSalva.erro ? null : (
        <MetaDoAluno key={String(p.metaMl)} metaMl={p.metaMl} metaDoTreinador={metaDoTreinador} aoMudar={(metaMl) => gravar(p.recipientes, metaMl)} />
      )}
      <PainelConfirmacao
        visivel={removendo !== null}
        titulo={removendo ? `Remover ${rotuloDoRecipiente(removendo)}?` : ''}
        mensagem="O botão some da água. O que você já registrou continua."
        rotuloConfirmar="Remover"
        perigo
        aoCancelar={() => setRemovendo(null)}
        aoConfirmar={() => {
          if (removendo) gravar(p.recipientes.filter((x) => x.id !== removendo.id));
          setRemovendo(null);
        }}
      />
    </Cartao>
  );
}

function LinhaDoRecipiente({ recipiente: r, primeiro, ultimo, aoSubir, aoDescer, aoEditar, aoRemover }: {
  recipiente: RecipienteDeAgua;
  primeiro: boolean;
  ultimo: boolean;
  aoSubir: () => void;
  aoDescer: () => void;
  aoEditar: () => void;
  aoRemover: () => void;
}) {
  const { cores } = useTema();
  const rotulo = rotuloDoRecipiente(r);
  return (
    <View role="listitem" style={[estilos.linha, { borderColor: cores.borda }]}>
      <Texto style={[estilos.nome, TABULAR]}>{rotulo}</Texto>
      <View style={estilos.acoes}>
        <IconeBotao Icone={ArrowUp} compacto rotulo={`Subir ${rotulo}`} desabilitado={primeiro} motivo={primeiro ? 'Já é o primeiro.' : undefined} aoTocar={aoSubir} />
        <IconeBotao Icone={ArrowDown} compacto rotulo={`Descer ${rotulo}`} desabilitado={ultimo} motivo={ultimo ? 'Já é o último.' : undefined} aoTocar={aoDescer} />
        <IconeBotao Icone={Pencil} compacto rotulo={`Editar ${rotulo}`} aoTocar={aoEditar} />
        <IconeBotao Icone={Trash2} compacto rotulo={`Remover ${rotulo}`} aoTocar={aoRemover} />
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
    <View role="listitem" style={[estilos.formulario, { borderColor: cores.bordaCampo }]}>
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
        <Botao rotulo={edicao.id === null ? 'Adicionar' : 'Salvar'} tipo="primario" aoTocar={salvar} />
        <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoCancelar} />
      </View>
    </View>
  );
}

/**
 * A meta: com a do treinador, só a frase (ela vale no lugar da do aluno, que fica guardada); sem ela, o campo em litros
 * (salva ao tocar em "Salvar" ou com Enter) e "Tirar minha meta".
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
        <Texto variante="suave">Meta definida pelo seu treinador.</Texto>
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
  inicio: { alignItems: 'flex-start' },
});
