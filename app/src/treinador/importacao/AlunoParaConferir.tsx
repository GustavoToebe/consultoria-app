import { Check, FileText, Merge, Split } from 'lucide-react-native';
import { useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { normalizarDieta } from '../../dominio/dieta';
import { normalizarTreino } from '../../dominio/editorTreino';
import { dataParaTela, numeroParaTela, SEM_DADO } from '../../dominio/formatos';
import {
  avisoDoNome,
  cadastroDoGrupo,
  errosDoCadastro,
  MOTIVO_DO_NOME_TRAVADO,
  nomeNoCampo,
  nomeTravado,
  linhasDoGrupo,
  motivoDoErroDoGrupo,
  mudancasDoCadastro,
  opcoesDoDestino,
  precisaEscolherAluno,
  seloDoAluno,
  seloDoGrupo,
  tituloDoGrupoResumido,
  valorDoDestino,
  grupoResumido,
  type CadastroEditavel,
  type ValorDoDestino,
} from '../../dominio/importacaoAssistida';
import { linhaDaAvaliacao, paginasDoGrupo, sinaisDoGrupo } from '../../dominio/importacaoDaFicha';
import type { DecisaoImportacao, DuvidaImportacao, GrupoImportavel } from '../../servicos/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { FolhaVerComoAluno, type PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { DestinoDoAluno } from './DestinoDoAluno';
import type { Focavel } from './useFocoAoEntrar';
import { Dieta, Treino } from './planilhaCompleta/EtapaDaAmostra';

type Pode = (codigo: string) => boolean;

/** Aluno gravado ou ignorado no fim: uma linha com o selo, sem ações. */
export function LinhaResumida({ grupo }: { grupo: GrupoImportavel }) {
  const { cores } = useTema();
  const selo = seloDoGrupo(grupo.estado);
  return (
    <View style={[estilos.resumida, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.cabecalho}>
        <Texto style={estilos.encolher}>{tituloDoGrupoResumido(grupo)}</Texto>
        <Selo texto={selo.texto} tipo={selo.tipo} />
      </View>
    </View>
  );
}

/**
 * Caixa "Incluir na gravação" do cabeçalho do cartão (10/12): só a caixa, com o nome do aluno no nome acessível; o nome à
 * vista é o título ao lado. As cores da `CaixaSelecao` (marcada em `texto` com ✓ em `fundo`; desabilitada cinza), sem a
 * moldura de linha, que pesava no cabeçalho. Desabilitada, o motivo vai na dica do leitor de tela e no selo "Falta: …".
 */
function CaixaDaGravacao({ nome, marcado, aoMudar, desabilitado, motivo }: {
  nome: string; marcado: boolean; aoMudar: (v: boolean) => void; desabilitado?: boolean; motivo?: string;
}) {
  const { cores } = useTema();
  const cinza = coresDoDesabilitado(cores);
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={`Incluir na gravação: ${nome}`} accessibilityState={{ checked: marcado, disabled: !!desabilitado }}
      aria-checked={marcado} aria-disabled={!!desabilitado} accessibilityHint={desabilitado ? motivo : undefined} disabled={desabilitado}
      onPress={() => aoMudar(!marcado)} style={estilos.alvoDaCaixa}
      // Espaço marca e desmarca, como a caixa nativa (o react-native-web só o leva ao `onPress` em botão).
      {...({ onKeyDown: (e: { key: string; preventDefault: () => void }) => {
        if (e.key !== ' ' || desabilitado) return;
        e.preventDefault();
        aoMudar(!marcado);
      } } as object)}>
      {({ pressed }) => (
        <View style={[estilos.caixa, {
          backgroundColor: desabilitado ? cinza.fundo : marcado ? cores.texto : pressed ? cores.sobre : cores.campo,
          borderColor: desabilitado ? cinza.borda : marcado ? cores.texto : cores.bordaCampo,
        }]}>
          {marcado && !desabilitado ? <Check size={18} color={cores.fundo} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Aluno ainda não gravado (também o que deu erro na gravação, 2.3, com o motivo no topo), 10/12: no cabeçalho a caixa
 * "Incluir na gravação", o nome, a origem e, à direita, o estado ("Pronto" ou "Falta: …", `seloDoAluno`); o resumo em
 * selos (peso, treino, dieta); "O que foi lido" recolhível (treino e dieta só leitura, 2.2); o cadastro em três colunas;
 * "Juntar com…" quando pode ser o mesmo aluno de outro arquivo; o destino em cartões, com o aviso do aluno parecido dentro.
 * 3A: o que o documento deixou sem informação, e as páginas separadas ou reunidas (só no toque, com confirmação).
 * O cadastro editado fica aqui até salvar.
 */
export function AlunoParaConferir({ grupo, grupos, duvidas, decisoes, numero, pode, conferidos, selecionado, aoSelecionar, aoMudarDestino, aoSalvarCadastro, aoJuntar, partes, aoJuntarPartes, juntandoPartes, aoSeparar, aoReunir, ocupado, salvando, juntando, erro, refDoDestino }: {
  grupo: GrupoImportavel;
  /** Os outros alunos e os termos da sessão: o selo conta os termos abertos do arquivo quando o arquivo é só dele. */
  grupos: readonly GrupoImportavel[];
  duvidas: readonly DuvidaImportacao[];
  decisoes?: readonly DecisaoImportacao[];
  /** Posição na lista: identifica a prévia do "Ver como o aluno". */
  numero: number;
  pode: Pode;
  conferidos: ReadonlySet<string>;
  selecionado: boolean;
  aoSelecionar?: (marcado: boolean) => void;
  aoMudarDestino: (valor: ValorDoDestino) => void;
  /** `true` = gravado na sessão. */
  aoSalvarCadastro: (mudancas: Partial<CadastroEditavel>) => Promise<boolean>;
  aoJuntar: (comGrupoId: string) => void;
  /** Só na primeira parte de um arquivo sem nome lido: as outras partes, para o "Juntar as N partes". */
  partes?: string[];
  aoJuntarPartes?: () => void;
  juntandoPartes?: boolean;
  /** Desfaz a reunião: cada página volta a ser uma ficha. */
  aoSeparar: () => void;
  /** Páginas da mesma ficha que ficaram em outro cartão: treino e dieta se somam. */
  aoReunir: (comGrupoId: string) => void;
  /** Outra ação em andamento: os botões daqui esperam. */
  ocupado: boolean;
  salvando: boolean;
  juntando: string | null;
  /** Erro da última ação neste aluno (destino, cadastro, juntar), perto dela. */
  erro?: ReactNode;
  /** Só no aluno parecido que recebe o foco ao entrar na tela (T-206). */
  refDoDestino?: Ref<Focavel | null>;
}) {
  const { cores } = useTema();
  const selos = seloDoAluno(grupo, grupos, duvidas, pode, conferidos);
  const lido = { ...cadastroDoGrupo(grupo), nome: nomeNoCampo(grupo) };
  const aviso = avisoDoNome(grupo);
  const travado = nomeTravado(grupo);
  const [editado, setEditado] = useState<CadastroEditavel | null>(null);
  const [tentou, setTentou] = useState(false);
  const [previa, setPrevia] = useState<PreviaDoPlano | null>(null);
  const [reunirCom, setReunirCom] = useState<GrupoImportavel | null>(null);
  const valores = editado ?? lido;
  const mudancas = editado ? mudancasDoCadastro(lido, editado) : null;
  const erros = tentou ? errosDoCadastro(valores) : {};
  const editaCadastro = grupo.destino === 'CRIAR_ALUNO' || grupo.destino === 'VINCULAR_EXISTENTE';
  const nome = grupo.nomeDetectado || 'Aluno do arquivo';
  const parceiros = grupo.possivelMesmoAluno ? grupo.possiveisParceiros ?? [] : [];

  const mudar = (campo: keyof CadastroEditavel, texto: string) => setEditado({ ...valores, [campo]: texto });
  const salvar = async () => {
    setTentou(true);
    if (!mudancas || Object.keys(errosDoCadastro(valores)).length) return;
    if (await aoSalvarCadastro(mudancas)) {
      setEditado(null);
      setTentou(false);
    }
  };

  const treino = pode('TREINO_LER') && grupo.treino ? normalizarTreino(grupo.treino) : null;
  const dieta = pode('DIETA_LER') && grupo.dieta ? normalizarDieta(grupo.dieta) : null;
  const pesos = pode('ALUNO_SENSIVEL_LER') ? grupo.pesos ?? [] : [];
  const avaliacoes = grupo.avaliacoes ?? [];
  const anamnese = grupo.anamnese ?? [];
  const sinais = pode('TREINO_LER') ? sinaisDoGrupo(grupo, duvidas, decisoes) : [];
  const paginas = paginasDoGrupo(grupo);
  const outras = grupos.filter((g) => g.id !== grupo.id && !grupoResumido(g));
  const rotuloDaOutra = (g: GrupoImportavel) => `${g.nomeDetectado || 'Aluno do arquivo'} · ${g.arquivosOrigem.join(', ') || SEM_DADO}`;

  return (
    <View style={[estilos.item, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.cabecalhoDoAluno}>
        {aoSelecionar ? (
          <CaixaDaGravacao nome={nome} marcado={selecionado && !travado} aoMudar={aoSelecionar} desabilitado={travado} motivo={MOTIVO_DO_NOME_TRAVADO} />
        ) : null}
        <View style={estilos.nomeEOrigem}>
          <Texto variante="bloco" nivel={3}>{nome}</Texto>
          <Texto variante="suave">Origem: {grupo.arquivosOrigem.join(', ') || SEM_DADO}{paginas ? ` · ${paginas}` : ''}</Texto>
        </View>
        <View style={estilos.selosDoEstado}>{selos.map((s) => <Selo key={s.texto} texto={s.texto} tipo={s.tipo} />)}</View>
      </View>
      {grupo.estado === 'ERRO' ? <Alerta tom="perigo" texto={`Não foi gravado: ${motivoDoErroDoGrupo(grupo.erroCodigo)}`} /> : null}
      {aviso ? <Alerta tom="atencao" texto={aviso.texto ? `${aviso.titulo}. ${aviso.texto}` : `${aviso.titulo}.`} /> : null}
      {partes?.length && aoJuntarPartes ? (
        <View style={estilos.lista}>
          <ListaComIcones itens={[
            { icone: FileText, texto: `Este arquivo foi lido em ${partes.length + 1} partes sem o nome do aluno.` },
            { icone: Merge, texto: 'Se for um aluno só, junte as partes: as divisões e refeições de todas ficam neste.' },
          ]} />
          <LinhaDeAcoes>
            <Botao rotulo={`Juntar as ${partes.length + 1} partes`} tipo="secundario" Icone={Merge} carregando={juntandoPartes}
              desabilitado={ocupado && !juntandoPartes} motivo="Aguarde a ação em andamento terminar." aoTocar={aoJuntarPartes} />
          </LinhaDeAcoes>
        </View>
      ) : null}

      <View role="list" aria-label={`O que foi lido de ${nome}`} style={estilos.resumo}>
        {linhasDoGrupo(grupo, pode).map((l) => <View key={l.rotulo} role="listitem"><Selo texto={`${l.rotulo} · ${l.valor}`} pilula /></View>)}
      </View>

      {sinais.length ? (
        <Alerta tom="atencao" titulo="Confira antes de gravar">
          {sinais.map((s) => <Texto key={s}>{s}</Texto>)}
        </Alerta>
      ) : null}

      {treino || dieta || pesos.length || avaliacoes.length || anamnese.length ? (
        <SecaoRecolhivel titulo="O que foi lido" nivel={4}>
          <View style={estilos.lista}>
            {pesos.length ? (
              <View style={estilos.bloco}>
                <Texto variante="bloco">Pesos</Texto>
                <View role="list" aria-label={`Pesos de ${nome}`}>
                  {pesos.map((p, i) => (
                    <Texto key={`${i}-${p.data}`} role="listitem" numerico>
                      {`${p.data ? dataParaTela(p.data) : 'Sem data'} · ${numeroParaTela(Number(p.kg), 1)} kg`}
                    </Texto>
                  ))}
                </View>
              </View>
            ) : null}
            {avaliacoes.length ? (
              <View style={estilos.bloco}>
                <Texto variante="bloco">Avaliações físicas</Texto>
                <View role="list" aria-label={`Avaliações de ${nome}`}>
                  {avaliacoes.map((a, i) => <Texto key={`${i}-${a.data}`} role="listitem" numerico>{linhaDaAvaliacao(a)}</Texto>)}
                </View>
              </View>
            ) : null}
            {anamnese.length ? (
              <View style={estilos.bloco}>
                <Texto variante="bloco">Anamnese</Texto>
                <View role="list" aria-label={`Respostas de ${nome}`} style={estilos.bloco}>
                  {anamnese.map((r, i) => (
                    <View key={`${i}-${r.pergunta}`} role="listitem">
                      <Texto variante="suave">{r.pergunta}</Texto>
                      <Texto>{r.resposta}</Texto>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {treino ? <View style={estilos.bloco}><Texto variante="bloco">Treino</Texto><Treino treino={treino} nome={nome} numero={numero} aoVer={setPrevia} /></View> : null}
            {dieta ? <View style={estilos.bloco}><Texto variante="bloco">Dieta</Texto><Dieta dieta={dieta} nome={nome} numero={numero} aoVer={setPrevia} /></View> : null}
          </View>
        </SecaoRecolhivel>
      ) : null}

      {editaCadastro ? (
        <View style={estilos.lista}>
          <View style={estilos.grade}>
            <View style={estilos.campo}>
              <Campo rotulo="Nome" valor={valores.nome} aoMudar={(t) => mudar('nome', t)} erro={erros.nome} rotuloAcessivel={`Nome de ${nome}`} autoCapitalize="words" />
            </View>
            <View style={estilos.campo}>
              <Campo rotulo="E-mail (opcional)" valor={valores.email} aoMudar={(t) => mudar('email', t)} erro={erros.email} rotuloAcessivel={`E-mail de ${nome}`}
                keyboardType="email-address" autoCapitalize="none" autoComplete="off" spellCheck={false} />
            </View>
            <View style={estilos.campo}>
              <CampoDeTelefone rotulo="WhatsApp (opcional)" valor={valores.telefone} aoMudar={(t) => mudar('telefone', t)} erro={erros.telefone}
                rotuloAcessivel={`WhatsApp de ${nome}`} rotuloDoPais={`País do WhatsApp de ${nome}`} autoComplete="off" />
            </View>
          </View>
          {travado && grupo.origemDoNome === 'NOME_DO_ARQUIVO' && !mudancas ? (
            <LinhaDeAcoes>
              <Botao rotulo="Usar este nome" rotuloAcessivel={`Usar ${valores.nome} como nome do aluno`} tipo="secundario" carregando={salvando}
                desabilitado={ocupado && !salvando} motivo="Aguarde a ação em andamento terminar." aoTocar={() => void aoSalvarCadastro({ nome: valores.nome })} />
            </LinhaDeAcoes>
          ) : null}
          {mudancas ? (
            <LinhaDeAcoes>
              <Botao rotulo="Salvar cadastro" rotuloAcessivel={`Salvar o cadastro de ${nome}`} tipo="secundario" carregando={salvando}
                desabilitado={ocupado && !salvando} motivo="Aguarde a ação em andamento terminar." aoTocar={() => void salvar()} />
              <Botao rotulo="Desfazer" rotuloAcessivel={`Desfazer as mudanças no cadastro de ${nome}`} tipo="fantasma" desabilitado={salvando}
                motivo="Salvando o cadastro…" aoTocar={() => { setEditado(null); setTentou(false); }} />
            </LinhaDeAcoes>
          ) : null}
        </View>
      ) : null}

      {(grupo.avisos ?? []).map((aviso) => <Alerta key={aviso} tom="atencao" texto={aviso} />)}

      {parceiros.length ? (
        <View style={estilos.lista}>
          <Alerta tom="atencao" texto="Pode ser o mesmo aluno de outro arquivo, com dados diferentes. Se for a mesma pessoa, junte os dois." />
          <LinhaDeAcoes>
            {parceiros.map((p) => (
              <Botao key={p.grupoId} rotulo={`Juntar com ${p.nome}`} rotuloAcessivel={`Juntar ${nome} com ${p.nome}`} tipo="secundario" Icone={Merge}
                carregando={juntando === p.grupoId} desabilitado={ocupado && juntando !== p.grupoId} motivo="Aguarde a ação em andamento terminar."
                aoTocar={() => aoJuntar(p.grupoId)} />
            ))}
          </LinhaDeAcoes>
        </View>
      ) : null}

      {paginas || outras.length ? (
        <LinhaDeAcoes>
          {paginas ? (
            <Botao rotulo={`Separar as ${paginas}`} rotuloAcessivel={`Separar as ${paginas} de ${nome}`} tipo="secundario" Icone={Split}
              desabilitado={ocupado} motivo="Aguarde a ação em andamento terminar." aoTocar={aoSeparar} />
          ) : null}
          {outras.length ? (
            <EscolhaSuspensa<string> rotulo="Reunir páginas com outra ficha" titulo={`Reunir ${nome} com`} valor="" rotuloDaBusca="Buscar ficha"
              textoVazio="Nenhuma ficha encontrada." opcoes={outras.map((g) => ({ valor: g.id, rotulo: rotuloDaOutra(g) }))}
              aoMudar={(id) => setReunirCom(outras.find((g) => g.id === id) ?? null)}
              gatilho={({ abrir }) => (
                <Botao rotulo="Reunir com outra ficha" rotuloAcessivel={`Reunir ${nome} com outra ficha`} tipo="fantasma" Icone={Merge}
                  desabilitado={ocupado} motivo="Aguarde a ação em andamento terminar." aoTocar={abrir} />
              )} />
          ) : null}
        </LinhaDeAcoes>
      ) : null}
      <PainelConfirmacao
        visivel={!!reunirCom}
        titulo="Reunir as páginas?"
        mensagem={reunirCom ? `${rotuloDaOutra(reunirCom)} entra em ${nome}: as divisões e refeições se somam. Só reúna se for a mesma pessoa.` : ''}
        rotuloConfirmar="Reunir"
        aoConfirmar={() => { if (reunirCom) aoReunir(reunirCom.id); setReunirCom(null); }}
        aoCancelar={() => setReunirCom(null)}
      />

      <DestinoDoAluno
        ref={refDoDestino}
        valor={valorDoDestino(grupo, conferidos)}
        aoMudar={aoMudarDestino}
        opcoes={opcoesDoDestino(grupo, pode)}
        podeVerFicha={pode('ALUNO_LER')}
        aviso={precisaEscolherAluno(grupo, conferidos) ? 'Já existe aluno cadastrado parecido. Diga se é a mesma pessoa ou escolha outro destino.' : null}
      />
      {erro}
      {previa ? <FolhaVerComoAluno previa={previa} aoFechar={() => setPrevia(null)} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  bloco: { gap: espaco(0.5) },
  item: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(2) },
  resumida: { borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2), gap: espaco(0.5) },
  cabecalho: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espaco(1) },
  cabecalhoDoAluno: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', columnGap: espaco(1.5), rowGap: espaco(1) },
  nomeEOrigem: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 2, paddingTop: espaco(1) },
  selosDoEstado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), paddingTop: espaco(1) },
  // A caixa de 24 num alvo de 44, alinhada ao nome.
  alvoDaCaixa: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', marginLeft: -espaco(1.25) },
  caixa: { width: 24, height: 24, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  resumo: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  encolher: { flex: 1, minWidth: 0 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1.5) },
  campo: { flexGrow: 1, flexBasis: 220, minWidth: 0 },
});
