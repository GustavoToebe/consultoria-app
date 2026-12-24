import { Plus } from 'lucide-react-native';
import { useId, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref, type RefObject } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import {
  CANAL, codigosDaMensagem, DIAS_DA_SEMANA, EVENTOS, HORAS, inserirNoTexto, MAXIMO_DO_TEXTO, MODOS, nomeDoEvento, PUBLICOS, type CampoDaRegra, type Rascunho,
} from '../../dominio/automacoes';
import type { EventoDaAutomacao } from '../../api/automacoes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { useRolagem } from '../../ui/RolagemComTopo';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { Texto } from '../../ui/Texto';

type Opcoes = { valor: string; rotulo: string }[];
interface Lista { dados: Opcoes | undefined; erro: unknown; recarregar: () => void }
export type IrAoErro = (erros: Partial<Record<CampoDaRegra, string>>) => void;

interface Props {
  r: Rascunho;
  mudar: (parte: Partial<Rascunho>) => void;
  mudarEvento: (evento: EventoDaAutomacao) => void;
  erros: Partial<Record<CampoDaRegra, string>>;
  /** Editando: o evento é só leitura. */
  eventoFixo: boolean;
  tags: Lista;
  alunos: Lista;
  /** Celular: a prévia logo abaixo do campo Mensagem. */
  previa: ReactNode;
  /** Leva a tela e o foco ao primeiro campo com erro, na ordem da tela. */
  irAoErro: Ref<IrAoErro>;
}

const ORDEM: readonly CampoDaRegra[] = ['dias', 'tagId', 'alunos', 'texto', 'nome'];

/** Os três blocos, na ordem em que se pensa (Quando, Para quem, Mensagem), e o nome interno no fim. */
export function FormularioDaRegra({ r, mudar, mudarEvento, erros, eventoFixo, tags, alunos, previa, irAoErro }: Props) {
  const { rolarAte } = useRolagem();
  const dias = useRef<TextInput>(null);
  const tagId = useRef<View>(null);
  const alunosEscolhidos = useRef<View>(null);
  const texto = useRef<TextInput>(null);
  const nome = useRef<TextInput>(null);
  useImperativeHandle(irAoErro, () => (com) => {
    const primeiro = ORDEM.find((c) => com[c]);
    if (!primeiro) return;
    if (Platform.OS !== 'web') rolarAte([primeiro]);
    // O foco espera o clique no Salvar terminar. Na web ele já traz o campo à vista; a escolha suspensa foca o botão dela.
    setTimeout(() => {
      if (primeiro === 'dias' || primeiro === 'texto' || primeiro === 'nome') { ({ dias, texto, nome })[primeiro].current?.focus(); return; }
      const lista = (primeiro === 'tagId' ? tagId : alunosEscolhidos).current;
      if (Platform.OS === 'web') (lista as unknown as HTMLElement | null)?.querySelector<HTMLElement>('button, [role="button"]')?.focus();
    }, 0);
  }, [rolarAte]);

  return (
    <>
      <Bloco titulo="Quando" semLinha={eventoFixo}>
        <View style={estilos.linha}>
          <View style={estilos.evento}>
            {eventoFixo ? <CampoLeitura rotulo="Evento" valor={nomeDoEvento(r.evento)} /> : (
              <ComRotulo rotulo="Evento"><EscolhaSuspensa rotulo="Evento" rotuloFora semBusca valor={r.evento} opcoes={EVENTOS} aoMudar={mudarEvento} /></ComRotulo>
            )}
          </View>
          {r.evento === 'SEM_TREINO' ? (
            <View style={estilos.complemento}>
              <AlvoDeRolagem chave="dias">
                <Campo ref={dias} rotulo="Dias sem treinar" valor={r.dias} aoMudar={(novos) => mudar({ dias: novos })} numerico keyboardType="number-pad" maxLength={3} erro={erros.dias} />
              </AlvoDeRolagem>
            </View>
          ) : null}
          {r.evento === 'PERGUNTA_SEMANAL' ? (
            <View style={estilos.complemento}>
              <ComRotulo rotulo="Dia da semana">
                <EscolhaSuspensa rotulo="Dia da semana" rotuloFora semBusca valor={r.diaDaSemana} opcoes={DIAS_DA_SEMANA} aoMudar={(diaDaSemana) => mudar({ diaDaSemana })} />
              </ComRotulo>
            </View>
          ) : null}
        </View>
        {eventoFixo ? <Texto variante="pequeno">O evento não muda depois de criada.</Texto> : null}
        <ComRotulo rotulo="A partir de">
          <EscolhaSuspensa rotulo="A partir de" rotuloFora semBusca valor={r.hora} opcoes={HORAS} aoMudar={(hora) => mudar({ hora })} />
          <Texto variante="pequeno">Sai entre essa hora e 21h, horário de Brasília.</Texto>
        </ComRotulo>
      </Bloco>

      <Bloco titulo="Para quem">
        <ChipsDeUmaOpcao rotulo="Para quem" rotuloVisivel={false} valor={r.publico} opcoes={PUBLICOS} aoMudar={(publico) => mudar({ publico })} />
        {/* O lugar é o mesmo nas três opções: trocar o público não muda a altura da janela. */}
        <View style={estilos.lugarDaLista}>
          {r.publico === 'TODOS' ? <Texto variante="pequeno">Todos os alunos ativos, inclusive quem entrar depois.</Texto> : null}
          {r.publico === 'TAG' ? (
            <AlvoDeRolagem chave="tagId">
              <View ref={tagId} style={estilos.comErro}>
                <EscolhaSuspensa<string | null> rotulo="Turma (tag)" valor={r.tagId} aoMudar={(tag) => mudar({ tagId: tag })} opcoes={tags.dados ?? []}
                  rotuloDaBusca="Buscar turma" textoVazio={tags.dados ? 'Nenhuma tag encontrada.' : 'Carregando…'} />
                {erros.tagId ? <MensagemDeErro erro={erros.tagId} /> : null}
                {tags.erro ? <MensagemErro texto={textoDoErro(tags.erro)} erro={tags.erro} tentarDeNovo={tags.recarregar} /> : null}
              </View>
            </AlvoDeRolagem>
          ) : null}
          {r.publico === 'ALUNOS' ? (
            <AlvoDeRolagem chave="alunos">
              <View ref={alunosEscolhidos} style={estilos.comErro}>
                <SelecaoMultiplaSuspensa rotulo="Alunos" rotuloDeTodos={alunos.dados ? 'Nenhum escolhido' : 'Carregando…'} rotuloDaBusca="Buscar aluno"
                  opcoes={alunos.dados ?? []} marcados={new Set(r.alunos)} aoMudar={(m) => mudar({ alunos: [...m] })} style={estilos.larguraToda} />
                {erros.alunos ? <MensagemDeErro erro={erros.alunos} /> : null}
                {alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} erro={alunos.erro} tentarDeNovo={alunos.recarregar} /> : null}
              </View>
            </AlvoDeRolagem>
          ) : null}
        </View>
      </Bloco>

      <Bloco titulo="Mensagem">
        <AlvoDeRolagem chave="texto">
          <CampoDaMensagem r={r} mudar={mudar} erro={erros.texto} campo={texto} />
        </AlvoDeRolagem>
        {previa}
        <EscolhaEmCartoes rotulo="Como sai" valor={r.modo} opcoes={MODOS} aoMudar={(modo) => mudar({ modo })} />
        <Texto variante="pequeno">{`Canal: ${CANAL}`}</Texto>
      </Bloco>

      <Bloco>
        <AlvoDeRolagem chave="nome">
          <Campo ref={nome} rotulo="Nome (só a equipe vê)" valor={r.nome} aoMudar={(novo) => mudar({ nome: novo })} maxLength={80} erro={erros.nome} />
        </AlvoDeRolagem>
      </Bloco>
    </>
  );
}

/** Os botões colocam o código onde está o cursor (sem ter tocado no campo, no fim) e o foco volta ao texto, depois dele. */
function CampoDaMensagem({ r, mudar, erro, campo }: Pick<Props, 'r' | 'mudar'> & { erro?: string; campo: RefObject<TextInput | null> }) {
  const id = useId();
  const selecao = useRef<{ start: number; end: number } | null>(null);
  const cursorNovo = useRef<number | null>(null);

  const inserir = (codigo: string) => {
    // Na web a seleção de agora mora no próprio campo (o evento não vem em toda troca); no celular, no último evento.
    const naWeb = Platform.OS === 'web' && selecao.current ? (campo.current as unknown as HTMLTextAreaElement) : null;
    const inicio = Math.min(naWeb?.selectionStart ?? selecao.current?.start ?? r.texto.length, r.texto.length);
    const fim = Math.min(naWeb?.selectionEnd ?? selecao.current?.end ?? r.texto.length, r.texto.length);
    const novo = inserirNoTexto(r.texto, codigo, inicio, fim);
    cursorNovo.current = novo.cursor;
    mudar({ texto: novo.texto });
  };
  // Só depois de o texto novo estar no campo: antes, o cursor cairia fora dele.
  useLayoutEffect(() => {
    const cursor = cursorNovo.current;
    const no = campo.current;
    if (cursor === null || !no) return;
    cursorNovo.current = null;
    no.focus();
    if (Platform.OS === 'web') (no as unknown as HTMLTextAreaElement).setSelectionRange(cursor, cursor);
    else no.setSelection(cursor, cursor);
    selecao.current = { start: cursor, end: cursor };
  }, [r.texto, campo]);

  const contador = `${r.texto.length} de ${MAXIMO_DO_TEXTO}`;
  return (
    <View style={estilos.mensagem}>
      <View role="group" aria-label="Colocar na mensagem" style={estilos.botoes}>
        {codigosDaMensagem(r.evento).map((c) => <Botao key={c.codigo} rotulo={c.rotulo} tipo="secundario" tamanho="pequeno" Icone={Plus} aoTocar={() => inserir(c.codigo)} />)}
      </View>
      <Campo ref={campo} rotulo="Mensagem" rotuloOculto valor={r.texto} aoMudar={(texto) => mudar({ texto })} linhas={4}
        maxLength={MAXIMO_DO_TEXTO} erro={erro} ajudaForaDoCampo={{ id, texto: contador }}
        onFocus={() => { selecao.current ??= { start: r.texto.length, end: r.texto.length }; }}
        onSelectionChange={(e) => { selecao.current = e.nativeEvent.selection; }} />
      <Texto variante="pequeno" nativeID={id} style={estilos.contador}>{contador}</Texto>
    </View>
  );
}

/** `semLinha`: o primeiro da folha (na edição não há a linha do modelo em cima dele). */
function Bloco({ titulo, semLinha, children }: { titulo?: string; semLinha?: boolean; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.bloco, semLinha ? null : [estilos.comLinha, { borderTopColor: cores.divisor }]]}>
      {titulo ? <Texto variante="bloco" nivel={3}>{titulo}</Texto> : null}
      {children}
    </View>
  );
}

/** Rótulo em cima, como o do `Campo`, para a escolha suspensa alinhar com o campo vizinho (o botão já leva o nome). */
function ComRotulo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const { cores } = useTema();
  return <View style={estilos.comErro}><Texto aria-hidden variante="rotulo" cor={cores.texto}>{rotulo}</Texto>{children}</View>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  comLinha: { paddingTop: espaco(2), borderTopWidth: 1 },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  evento: { flex: 1.4, minWidth: 0 },
  complemento: { flex: 1, minWidth: 0 },
  comErro: { gap: espaco(0.5) },
  lugarDaLista: { minHeight: ALVO_TOQUE + 8 },
  larguraToda: { alignSelf: 'stretch' },
  mensagem: { gap: espaco(0.5) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1) },
  contador: { alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
});
