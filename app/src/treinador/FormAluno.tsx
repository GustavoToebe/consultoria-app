import { useSessao } from '../sessao/SessaoProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import type { AlunoDetalhe, AlunoRequest } from '../api/tipos';
import { responsaveisEquipe } from '../api/rotas';
import {
  CAMPOS_DO_ENDERECO, CPF_EM_USO, ENDERECO_VAZIO, MENSAGEM_CPF_EM_USO, enderecoParaEnvio, enderecoParaForm, erroDoCpf, erroDoTelefone, errosDoEndereco,
  mascaraCpf, mascaraTelefone, nascimentoParaEnvio, SECOES_DO_ALUNO,
} from '../dominio/cadastroDoAluno';
import { lugarDasRedes, type ArranjoDoFormulario, type MedidaDaColuna } from '../dominio/colunasDaFicha';
import { hojeEmBrasilia } from '../dominio/agendaPresencial';
import { dataDaTela, dataParaTela } from '../dominio/formatos';
import { idadeEmAnos, textoDaIdade } from '../dominio/idade';
import { cicloDoAluno, periodoInicial } from '../dominio/periodo';
import { CamposDeEndereco, GRADE_A_PARTIR_DE } from '../ui/CamposDeEndereco';
import { Escolha } from '../ui/Escolha';
import { useCarregar } from '../ui/useCarregar';
import {
  erroDaRedeDigitada, redesAdicionadas, redesDoAlunoParaEnvio, REDES_SOCIAIS_DO_ALUNO, valoresDasRedesDoAluno, type RedeSocialDoAluno, type ValoresDasRedes,
} from '../dominio/redesSociais';
import { OPCOES_DE_SEXO, sexoDoCampo } from '../dominio/sexo';
import { metaParaEnvio, OPCOES_DA_META_DO_ALUNO, opcaoDaMeta, type OpcaoDaMeta } from '../dominio/metaDoPesoNaFicha';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { EscolhaEmFolha } from '../ui/EscolhaEmFolha';
import { RodapeDeAcoes } from '../ui/LinhaDeAcoes';
import { Campo } from '../ui/Campo';
import { CampoDeTelefone } from '../ui/CampoDeTelefone';
import { CampoData } from '../ui/Campos';
import { RotuloDoCampo, SeloDaHora, SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { DICA_DAS_TAGS } from './tags/textosDasTags';
import { MensagemErro } from '../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../ui/erros';
import { RedesSociais } from '../ui/RedesSociais';
import { Texto } from '../ui/Texto';
import { useAvisoDoPlano } from '../ui/useAvisoDoPlano';
import { useGuardaDeSaida } from '../ui/GuardaDeSaida';

interface Props {
  inicial?: AlunoDetalhe;
  rotuloSalvar: string;
  aoSalvar: (dados: AlunoRequest) => Promise<void>;
  aoCancelar?: () => void;
  /** Ciclo padrão da consultoria: aparece na ajuda do campo ("Padrão: 30 dias."), para o vazio não parecer "sem prazo". */
  diasPadrao?: number | null;
  /**
   * Na ficha, o que grava na hora na "Configuração do acompanhamento" (lote F, 15/12): o questionário (ao lado do responsável)
   * e as tags (na largura toda), já sem rótulo próprio; o rótulo, o selo "Salva na hora" e o "✓ Salvo" (`salvoAgora`, o
   * campo que acabou de gravar) ficam aqui.
   */
  noAcompanhamento?: { questionario?: ReactNode; tags?: ReactNode; salvoAgora?: 'questionario' | 'tags' | null };
  /** Nível dos títulos das seções: 2 no Novo aluno (logo abaixo do h1), 3 na ficha (abaixo de "Dados do aluno"). */
  nivel?: 2 | 3;
  /**
   * As duas colunas na medida das da leitura (ficha em colunas, `colunasDoFormulario`): lado a lado, sem quebrar, com o vão no
   * mesmo x. Sem ela (Novo aluno, faixa compacta), as colunas dividem a largura e descem quando não cabem.
   */
  colunas?: readonly [MedidaDaColuna, MedidaDaColuna];
  /**
   * Tela larga (aba da ficha em três colunas, 08/12): os cinco cartões em linhas que ocupam a largura toda, com a mesma altura
   * por linha: `duasLinhas` (Identificação, Contato e Redes | Acompanhamento e Objetivo) ou `umaLinha` (os cinco lado a lado).
   * A árvore é a mesma de `colunas` (só o estilo muda): trocar de arranjo não remonta nenhum campo.
   */
  arranjo?: ArranjoDoFormulario;
  /**
   * Cabeçalho da tela com o mesmo botão de salvar do rodapé (Novo aluno, 21/12): o estado do envio continua aqui, um dono só.
   */
  topo?: (salvar: ReactNode) => ReactNode;
}

/** Texto do campo em número de 1 a 365; vazio = sem prazo (undefined → null no envio) e inválido = null. */
/** Objetivo e observações são dados sensíveis (LGPD): a nota é a mesma nos dois campos. */
const SENSIVEL = 'Dado sensível: só membros com permissão de dados sensíveis veem.';
/** A explicação inteira da data de nascimento, no ⓘ do rótulo; embaixo do campo vai a linha curta. */
const AJUDA_DO_NASCIMENTO = 'Ajuda a definir o perfil do aluno na comunidade. Só a equipe vê.';
/** A partir desta largura (do cartão) a Identificação tem duas colunas. */
const LARGURA_DA_GRADE_DUPLA = 480;

/** O cartão próprio das redes do aluno (26/11), logo abaixo do Contato, aqui e na leitura (`DadosDoAluno`). */
export const TITULO_DAS_REDES = 'Redes sociais';

function diasDoCampo(texto: string): number | null {
  const n = Number(texto.trim());
  return Number.isInteger(n) && n >= 1 && n <= 365 ? n : null;
}

/**
 * Dados do aluno nas quatro seções da ficha (`SECOES_DO_ALUNO`, a mesma ordem da leitura): Identificação (nome,
 * nascimento, sexo, CPF), Contato e endereço (com o cartão "Redes sociais" logo abaixo, `ui/RedesSociais` em edição, 26/11), Configuração do acompanhamento (responsável, questionário na ficha, dias) e
 * Objetivo e observações (objetivo, meta, observações). CPF, endereço e a seção 4 inteira só com permissão de alterar
 * dado sensível; seção sem campo não aparece. O e-mail é opcional (o aluno escolhe o dele ao aceitar o convite).
 * Objetivo, observações, CPF e endereço são dado sensível: ficam só no banco, nunca em log.
 */
export function FormAluno({ inicial, rotuloSalvar, aoSalvar, aoCancelar, diasPadrao = null, noAcompanhamento, nivel = 2, colunas, arranjo = 'colunas', topo }: Props) {
  const {pode,usuario}=useSessao();
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  // Na edição, vazio continua vazio: salvar sem mexer não grava quem está editando. No aluno novo, começa com quem cadastra.
  const [responsavelId,setResponsavelId]=useState(inicial ? (inicial.responsavelId ?? '') : (usuario?.id ?? ''));
  const {dados:responsaveis,erro:erroResponsaveis,recarregar}=useCarregar('responsaveis-form',()=>responsaveisEquipe());
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [sexo, setSexo] = useState(inicial?.sexo ?? '');
  const [nascimento, setNascimento] = useState(dataParaTela(inicial?.dataNascimento ?? null));
  // A idade ao lado da data, no "hoje" de Brasília: só exibição, da data que está no campo (completa e válida).
  const idade = idadeEmAnos(dataDaTela(nascimento) ?? null, hojeEmBrasilia());
  const [larguraDaIdentificacao, setLarguraDaIdentificacao] = useState(0);
  const [larguraDoAcompanhamento, setLarguraDoAcompanhamento] = useState(0);
  const duasNoAcompanhamento = larguraDoAcompanhamento >= LARGURA_DA_GRADE_DUPLA;
  const duasNaIdentificacao = larguraDaIdentificacao >= LARGURA_DA_GRADE_DUPLA;
  const [email, setEmail] = useState(inicial?.email ?? '');
  const [telefone, setTelefone] = useState(inicial?.telefone ?? '');
  // `?campo=telefone` ("cadastrar telefone" do cartão Acesso ao app, 11/12): foco no telefone, aberto agora ou já aberto; sai do endereço.
  const { campo } = useLocalSearchParams<{ campo?: string }>();
  const refTelefone = useRef<TextInput>(null);
  useEffect(() => {
    if (campo !== 'telefone' || !refTelefone.current) return;
    refTelefone.current.focus();
    router.setParams({ campo: undefined });
  }, [campo]);
  // As seis redes (26/11): só as que têm valor abrem adicionadas (Instagram e TikTok com o `@`); as iniciais ficam como abriram,
  // para o envio mandar só o que mudou.
  const [redes, setRedes] = useState<ValoresDasRedes<RedeSocialDoAluno>>(() => valoresDasRedesDoAluno(inicial ?? {}));
  const [redesIniciais] = useState(redes);
  const [objetivo, setObjetivo] = useState(inicial?.objetivo ?? '');
  const [cpf, setCpf] = useState(inicial?.cpf ?? '');
  const [endereco, setEndereco] = useState(() => (inicial ? enderecoParaForm(inicial.endereco) : ENDERECO_VAZIO));
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? '');
  const [meta, setMeta] = useState<OpcaoDaMeta>(opcaoDaMeta(inicial?.metaDoPeso));
  const [dias, setDias] = useState(inicial?.diasAtualizacao ? String(inicial.diasAtualizacao) : '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const avisarDoPlano = useAvisoDoPlano();
  const campos = errosPorCampo(erro);
  const diasInvalidos = dias.trim() !== '' && diasDoCampo(dias) === null;
  // A próxima atualização sugerida (só exibição, a regra de sempre: o fim de uma pasta que começasse hoje, `periodoInicial`).
  const cicloAgora = diasInvalidos ? null : cicloDoAluno(dias.trim() ? diasDoCampo(dias) : null, diasPadrao);
  const proximaAtualizacao = cicloAgora ? periodoInicial(hojeEmBrasilia(), cicloAgora).fim.slice(0, 5) : null;
  // Sem acesso, o telefone fica no cadastro e passa ao usuário quando o aluno entrar; CPF e endereço seguem a permissão de dados sensíveis.
  const comTelefone = !inicial?.anonimizado;
  const comSensivel = pode('ALUNO_SENSIVEL_ALTERAR');
  // Só com a leitura também: sem ela a meta lida não vem e o campo abriria em "Padrão" por engano.
  const comMeta = comSensivel && pode('ALUNO_SENSIVEL_LER');
  const erroTelefone = comTelefone ? erroDoTelefone(telefone) : undefined;
  // O erro local vence o da API (422 `ALUNO_INVALIDO` no campo da rede), que vale até o próximo Salvar, como nos outros campos.
  const adicionadas = comTelefone ? redesAdicionadas(redes, REDES_SOCIAIS_DO_ALUNO) : [];
  const redeComErroLocal = adicionadas.some((r) => erroDaRedeDigitada(r, redes[r] ?? ''));
  const errosRedes = Object.fromEntries(adicionadas.map((r) => [r, erroDaRedeDigitada(r, redes[r] ?? '') ?? campos[r]]));
  const erroCpf = comSensivel ? erroDoCpf(cpf) : undefined;
  const errosEndereco = comSensivel ? errosDoEndereco(endereco) : {};
  const nascimentoEnvio = nascimentoParaEnvio(nascimento, !!inicial?.dataNascimento);
  // O campo de data já avisa a data impossível ou fora da faixa; a incompleta é avisada aqui, para o botão não travar sem motivo à vista.
  const nascimentoIncompleto = nascimento.trim().length > 0 && nascimento.trim().length < 10;
  const dadosInvalidos = !!erroTelefone || redeComErroLocal || !!erroCpf || Object.keys(errosEndereco).length > 0 || nascimentoEnvio === undefined;
  const cpfEmUso = codigoApi(erro) === CPF_EM_USO ? MENSAGEM_CPF_EM_USO : undefined;
  // C7: qualquer campo diferente do que abriu deixa a saída guardada ("Sair sem salvar?"). O retrato é o da primeira
  // renderização; o questionário da ficha grava na hora e não entra. Quem salva e sai usa `useSairSemPerguntar`.
  // As redes pelo valor de cada uma (rede vazia = sem rede): remover e adicionar de novo, ou adicionar sem escrever, não muda nada.
  const retrato = JSON.stringify([nome, sexo, nascimento, email, telefone, REDES_SOCIAIS_DO_ALUNO.map((r) => (redes[r] ?? '').trim()), objetivo, cpf, endereco, observacoes, meta, dias, responsavelId]);
  const [retratoInicial] = useState(retrato);
  useGuardaDeSaida(retrato !== retratoInicial);

  const salvar = () => {
    if (!nome.trim() || diasInvalidos || dadosInvalidos) {
      setErro(null);
      return;
    }
    setSalvando(true);
    setErro(null);
    aoSalvar({
      nome: nome.trim(),
      email: email.trim() || null,
      ...(comTelefone ? { telefone: telefone.trim() ? mascaraTelefone(telefone) : '' } : {}),
      // Só o que mudou (ausente não mexe; removida ou em branco apaga); no cadastro novo, só o preenchido.
      ...(comTelefone ? redesDoAlunoParaEnvio(redes, redesIniciais, !!inicial) : {}),
      ...(comSensivel ? {
        objetivo: objetivo.trim() || null, observacoes: observacoes.trim() || null,
        cpf: cpf.trim() ? mascaraCpf(cpf) : null, endereco: enderecoParaEnvio(endereco),
      } : {}),
      // Na edição vai sempre o escolhido ("Padrão" = PADRAO_DA_CONSULTORIA); no cadastro novo, "Padrão" não vai (nasce nulo).
      ...(comMeta && (inicial || meta !== 'PADRAO') ? { metaDoPeso: metaParaEnvio(meta) } : {}),
      versao: inicial?.versao ?? null,
      sexo: sexoDoCampo(sexo),
      dataNascimento: nascimentoEnvio ?? null,
      diasAtualizacao: diasDoCampo(dias),
      responsavelId:responsavelId||null,
    }).then(
      () => setSalvando(false),
      (e: unknown) => {
        setSalvando(false);
        // Limite do plano: o aviso explica (com "Ver assinatura e faturas") e o formulário fica como está, sem erro de campo.
        if (!avisarDoPlano(e)) setErro(e);
      },
    );
  };

  const motivo = !nome.trim() ? 'Informe o nome do aluno.' : diasInvalidos ? 'Os dias de atualização vão de 1 a 365.' : 'Corrija os campos marcados.';
  // Duas colunas (1 e 2 à esquerda, 3 e 4 à direita) que descem uma embaixo da outra quando não cabem, pelo `flexWrap`, ou
  // nas medidas da leitura (`colunas`): a ordem de leitura e de foco é 1, 2, 3, 4 em qualquer largura, e mudar a janela
  // não remonta nenhum campo (só o estilo muda).
  // Em linhas (tela larga): cada "coluna" vira uma linha de cartões da mesma altura; numa linha só, as duas ficam lado a lado
  // (3 cartões : 2 cartões) e os cinco saem com a mesma largura. Os campos largos ocupam o cartão (sem o teto de 560).
  const emLinhas = arranjo !== 'colunas';
  const coluna = (i: 0 | 1) => (emLinhas ? [estilos.linhaDeCartoes, arranjo === 'umaLinha' ? { flex: i === 0 ? 3 : 2 } : null]
    : colunas ? [estilos.colunaMedida, 'largura' in colunas[i] ? { width: colunas[i].largura } : { flex: colunas[i].flex }] : estilos.coluna);
  const cartao = emLinhas ? estilos.cartaoNaLinha : undefined;
  // Em linhas, cada linha de cartões também é de colunas livres: os cartões lado a lado acabam em alturas diferentes.
  const livresNaLinha = (emLinhas ? { dataSet: { colunasLivres: 'sim' } } : {}) as object;
  const largo = emLinhas ? estilos.semTeto : null;
  // Redes depois do Contato, na segunda coluna depois do Acompanhamento ou abaixo das duas (`lugarDasRedes`, 09/12): as colunas
  // ficam com alturas parecidas e Identificação e Acompanhamento seguem lado a lado no topo. O último de cada coluna estica.
  const lugar = lugarDasRedes(arranjo, !!colunas, comSensivel);
  const cartaoDasRedes = comTelefone ? (
    <Cartao titulo={TITULO_DAS_REDES} nivel={nivel} style={cartao}>
      <View style={[estilos.redes, largo]}>
        <RedesSociais modo="edicao" redesPermitidas={REDES_SOCIAIS_DO_ALUNO} valores={redes} aoMudar={setRedes} erros={errosRedes} />
      </View>
    </Cartao>
  ) : null;
  const botaoSalvar = (
    <Botao rotulo={rotuloSalvar} aoTocar={salvar} carregando={salvando} desabilitado={!nome.trim() || diasInvalidos || dadosInvalidos} motivo={motivo} />
  );
  const formulario = (
    <View style={estilos.form}>
      {/* `colunasLivres` (15/12, 4.10): cada cartão na altura do conteúdo; a diferença entre as colunas fica no fim da mais curta. */}
      <View style={arranjo === 'umaLinha' ? estilos.umaLinha : arranjo === 'duasLinhas' ? estilos.duasLinhas : colunas ? estilos.colunasMedidas : estilos.colunas}
        {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
        <View style={coluna(0)} {...livresNaLinha}>
          <Cartao titulo={SECOES_DO_ALUNO.identificacao} nivel={nivel} style={cartao}>
            {/* Grade de 2 colunas na largura do cartão (lote E, 15/12): Nome; Data de nascimento · Sexo; CPF · (nada). Uma coluna no estreito. */}
            <View style={[estilos.gradeDaIdentificacao, largo]} onLayout={(e) => setLarguraDaIdentificacao(e.nativeEvent.layout.width)}>
              <Campo rotulo="Nome" valor={nome} aoMudar={setNome} erro={campos.nome} autoComplete="off" maxLength={120} />
              <View style={duasNaIdentificacao ? estilos.linhaDaGrade : estilos.pilhaDaGrade}>
                <View style={estilos.celulaDaGrade}>
                  <RotuloDoCampo rotulo="Data de nascimento (opcional)" dica={AJUDA_DO_NASCIMENTO} />
                  <CampoData rotulo="Data de nascimento (opcional)" rotuloOculto nome="Data de nascimento" regra="REGISTRO" valor={nascimento} aoMudar={setNascimento}
                    erro={campos.dataNascimento ?? (nascimentoIncompleto ? 'Complete a data: DD/MM/AAAA.' : null)}
                    acaoExtra={idade === null ? undefined : <Texto variante="suave" testID="idade-do-aluno">{textoDaIdade(idade)}</Texto>} />
                  <Texto variante="pequeno" numberOfLines={1}>Para o perfil na comunidade · só a equipe vê.</Texto>
                </View>
                <View style={estilos.celulaDaGrade}>
                  <Escolha rotulo="Sexo" valor={sexo} aoMudar={setSexo} opcoes={[{ valor: '', rotulo: 'Não informado' }, ...OPCOES_DE_SEXO]} />
                </View>
              </View>
              {comSensivel ? (
                <View style={duasNaIdentificacao ? estilos.linhaDaGrade : estilos.pilhaDaGrade}>
                  <View style={estilos.celulaDaGrade}>
                    <RotuloDoCampo rotulo="CPF (opcional)" extras={<SeloDePrivacidade texto="Dado sensível" dica="Só membros com permissão de dados sensíveis veem." />} />
                    <Campo rotulo="CPF (opcional)" rotuloOculto valor={cpf} aoMudar={(t) => setCpf(mascaraCpf(t))} erro={erroCpf ?? cpfEmUso ?? campos.cpf} keyboardType="number-pad"
                      inputMode="numeric" maxLength={14} />
                  </View>
                  {/* Não há outro campo neste cartão: a direita fica livre (o CPF não estica). */}
                  {duasNaIdentificacao ? <View style={estilos.celulaDaGrade} /> : null}
                </View>
              ) : null}
            </View>
          </Cartao>
          <Cartao titulo={SECOES_DO_ALUNO.contato} nivel={nivel} style={cartao}>
            {/* E-mail e Telefone dividem a largura do cartão (as duas metades da grade de 4 colunas do endereço, 14/12): o
                Telefone vai até a borda direita; sem espaço para os dois, um por linha. */}
            <View style={estilos.linhaDoContato}>
              <View style={estilos.metade}>
                <Campo rotulo="E-mail (opcional)" valor={email} aoMudar={setEmail} erro={campos.email} keyboardType="email-address" autoCapitalize="none"
                  autoComplete="off" maxLength={254} />
              </View>
              {comTelefone ? (
                <View style={estilos.metade}>
                  {/* `off` como o Nome e o E-mail: é o dado do aluno, não o de quem digita. */}
                  <CampoDeTelefone ref={refTelefone} rotulo="Telefone (opcional)" valor={telefone} aoMudar={setTelefone}
                    erro={erroTelefone ?? campos.telefone} autoComplete="off" />
                </View>
              ) : null}
            </View>
            {comSensivel ? (
              <CamposDeEndereco valor={endereco} aoMudar={setEndereco}
                erros={Object.fromEntries(CAMPOS_DO_ENDERECO.map((c) => [c, errosEndereco[c] ?? campos[`endereco.${c}`]]))} />
            ) : null}
          </Cartao>
          {/* Logo abaixo do Contato, na mesma coluna, como na leitura: uma linha por rede adicionada e o "Adicionar rede". */}
          {lugar === 'contato' ? cartaoDasRedes : null}
        </View>
        <View style={coluna(1)} {...livresNaLinha}>
          <Cartao titulo={SECOES_DO_ALUNO.acompanhamento} nivel={nivel} style={cartao}>
            {/* Grade de 2 colunas (lote F, 15/12): Responsável · Questionário; Tags; Dias · próxima data. Rótulos todos em cima. */}
            <View testID="grade-do-acompanhamento" style={[estilos.gradeDaIdentificacao, largo]} onLayout={(e) => setLarguraDoAcompanhamento(e.nativeEvent.layout.width)}>
              {responsaveis || noAcompanhamento?.questionario ? (
                <View style={duasNoAcompanhamento ? [estilos.linhaDaGrade, estilos.alinhadaPeloCampo] : estilos.pilhaDaGrade}>
                  <View style={estilos.celulaDaGrade}>
                    {responsaveis ? <RotuloDoCampo rotulo="Treinador responsável" /> : null}
                    {responsaveis ? (
                      <EscolhaEmFolha rotulo="Treinador responsável" rotuloFora valor={responsavelId} aoMudar={setResponsavelId} rotuloDoValor="Membro inativo"
                        opcoes={[{ valor: '', rotulo: 'Sem responsável' }, ...responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }))]} />
                    ) : null}
                    {erroResponsaveis ? <MensagemErro texto={textoDoErro(erroResponsaveis)} tentarDeNovo={recarregar} /> : null}
                  </View>
                  {noAcompanhamento?.questionario ? (
                    <View style={estilos.celulaDaGrade}>
                      <RotuloDoCampo rotulo="Questionário de atualização" extras={<SeloDaHora salvo={noAcompanhamento.salvoAgora === 'questionario'} />} />
                      {noAcompanhamento.questionario}
                    </View>
                  ) : duasNoAcompanhamento ? <View style={estilos.celulaDaGrade} /> : null}
                </View>
              ) : null}
              {noAcompanhamento?.tags ? (
                <View>
                  <RotuloDoCampo rotulo="Tags" extras={(
                    <>
                      <SeloDaHora salvo={noAcompanhamento.salvoAgora === 'tags'} />
                      <SeloDePrivacidade texto="Só a equipe vê" dica={DICA_DAS_TAGS} />
                    </>
                  )} />
                  {noAcompanhamento.tags}
                </View>
              ) : null}
              <View style={duasNoAcompanhamento ? estilos.linhaDaGrade : estilos.pilhaDaGrade}>
                <View style={estilos.celulaDaGrade}>
                  <RotuloDoCampo rotulo="Dias para nova atualização (opcional)"
                    dica={`Vazio usa o padrão da consultoria${diasPadrao ? ` (${diasPadrao} dias)` : ''}. Sugere o fim da próxima pasta de plano.`} />
                  <Campo
                    numerico
                    rotulo="Dias para nova atualização (opcional)"
                    rotuloOculto
                    valor={dias}
                    aoMudar={(t) => setDias(t.replace(/\D/g, '').slice(0, 3))}
                    erro={diasInvalidos ? 'Use de 1 a 365 dias.' : campos.diasAtualizacao}
                    placeholder={diasPadrao ? `Padrão: ${diasPadrao} dias` : undefined}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={3}
                  />
                </View>
                <View style={[estilos.celulaDaGrade, duasNoAcompanhamento ? estilos.proximaAoLado : null]}>
                  {proximaAtualizacao ? <Texto variante="suave" testID="proxima-atualizacao">Próxima atualização sugerida: {proximaAtualizacao}</Texto> : null}
                </View>
              </View>
            </View>
          </Cartao>
          {lugar === 'segunda' ? cartaoDasRedes : null}
          {comSensivel ? (
            <Cartao titulo={SECOES_DO_ALUNO.objetivo} nivel={nivel} style={cartao}>
              <View style={estilos.linha}><View style={[estilos.medio, largo]}>
                <Campo rotulo="Objetivo (opcional)" valor={objetivo} aoMudar={setObjetivo} erro={campos.objetivo} maxLength={200} ajuda={SENSIVEL} />
              </View></View>
              {comMeta ? (
                <View style={estilos.meta}>
                  <Escolha rotulo="Meta do peso" valor={meta} aoMudar={setMeta} opcoes={OPCOES_DA_META_DO_ALUNO} />
                  <Texto variante="pequeno">Pinta a variação do peso: verde na direção da meta, vermelho contra. O padrão é o de Configurações › Padrões do acompanhamento.</Texto>
                </View>
              ) : null}
              <View style={[estilos.leitura, largo]}>
                <Campo rotulo="Observações (opcional)" valor={observacoes} aoMudar={setObservacoes} erro={campos.observacoes} linhas={4} maxLength={4000} ajuda={SENSIVEL} />
              </View>
            </Cartao>
          ) : null}
        </View>
      </View>
      {lugar === 'abaixo' ? cartaoDasRedes : null}
      {/* Barra no fim do formulário, no fluxo (não fixa): nunca cobre o último campo e não disputa o canto com o
          "Voltar ao início" da rolagem. Erro geral à esquerda; no celular em cima, com os botões em coluna. */}
      <View style={[estilos.barra, { borderTopColor: cores.divisor }]}>
        <RodapeDeAcoes empilhar={width < LARGURA_MENU_LATERAL}
          status={erro && Object.keys(campos).length === 0 && !cpfEmUso ? <MensagemErro texto={textoDoErro(erro)} /> : null}>
          {aoCancelar ? <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} /> : null}
          {botaoSalvar}
        </RodapeDeAcoes>
      </View>
    </View>
  );
  return topo ? <>{topo(botaoSalvar)}{formulario}</> : formulario;
}

const estilos = StyleSheet.create({
  gradeDaIdentificacao: { gap: espaco(2) },
  linhaDaGrade: { flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' },
  pilhaDaGrade: { gap: espaco(2) },
  // Os dois campos ficam na mesma linha mesmo se o rótulo de um deles quebrar (o "Salva na hora" mal cabe ao lado).
  alinhadaPeloCampo: { alignItems: 'flex-end' },
  celulaDaGrade: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  // Alinha a frase da próxima data com a caixa do campo ao lado (abaixo da altura do rótulo).
  proximaAoLado: { alignSelf: 'stretch', justifyContent: 'flex-end', paddingBottom: espaco(1.25) },
  form: { gap: espaco(3) },
  // 24 px entre as seções, como as do "Editar alimento"; 420 é o mínimo de uma coluna (cabe o endereço com número e
  // complemento lado a lado): abaixo de ~864 px úteis as colunas descem.
  // As duas colunas da altura da mais alta (09/12): o Objetivo, o último da segunda, cresce até a base.
  colunas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { flexGrow: 1, flexShrink: 1, flexBasis: 420, minWidth: 0, gap: espaco(3) },
  // Nas medidas da leitura: o mesmo vão do `ColunasDaFicha` (`espaco(3)`) e sem quebra (a direita estreita não desce).
  colunasMedidas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaMedida: { minWidth: 0, gap: espaco(3) },
  // Tela larga (08/12): linhas de cartões que ocupam a aba; cada cartão na altura do conteúdo (15/12, 4.10).
  duasLinhas: { gap: espaco(3) },
  umaLinha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  linhaDeCartoes: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3), minWidth: 0 },
  cartaoNaLinha: { flex: 1, minWidth: 0 },
  // O campo largo (nome, endereço, redes, objetivo, observações) ocupa o cartão da linha, que já tem largura de formulário.
  semTeto: { maxWidth: '100%' },
  // Campos de uma seção: largura pelo tamanho da resposta, lado a lado quando cabem, topos alinhados. `medio` e `curto`
  // só valem dentro de uma `linha` (fora dela o `flexBasis` vira altura, no corpo em coluna do cartão).
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(2) },
  inteiro: { flexBasis: '100%', maxWidth: 560 },
  medio: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, maxWidth: 420 },
  curto: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0, maxWidth: 240 },
  conteudo: { flexShrink: 1, maxWidth: '100%' },
  comAjuda: { gap: espaco(0.5) },
  // O vão da grade do endereço (`CamposDeEndereco`, 12): o meio da linha E-mail · Telefone cai no meio da grade de 4 colunas.
  linhaDoContato: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1.5) },
  // Metade da linha (E-mail · Telefone), sem teto: as duas juntas ocupam o cartão e quebram na mesma largura do endereço
  // (`GRADE_A_PARTIR_DE`): lado a lado quando ele está em grade, um por linha quando ele está empilhado.
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: (GRADE_A_PARTIR_DE - espaco(1.5)) / 2, minWidth: 0 },
  // A largura do endereço: o campo do @ não estica pela coluna larga.
  redes: { maxWidth: 560 },
  leitura: { maxWidth: 640 },
  meta: { gap: espaco(0.5) },
  barra: { borderTopWidth: 1, paddingTop: espaco(2) },
});
