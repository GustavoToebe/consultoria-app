import { Redirect } from 'expo-router';
import { Settings } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { alterarRegistroDeCiclo, apagarRegistroDeCiclo, gravarRegistroDeCiclo } from '../../api/rotas';
import type { CicloDaAluna, RegistroDeCicloApi } from '../../api/tipos';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import { AVISO_DA_ESTIMATIVA, configDoCiclo, ehCicloNatural, type TipoDeMomento } from '../../dominio/cicloMenstrual';
import { colunasPorCelula } from '../../dominio/colunasPorCelula';
import { botaoDoCiclo, diaMarcado, diasDaTela, sugereInicio } from '../../dominio/registroDoDiaDoCiclo';
import { resumoDoCiclo } from '../../dominio/resumoDoCiclo';
import { novoUid } from '../../dominio/uid';
import { espaco } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { ciclosDoResumo, ResumoDoCiclo } from '../../ui/ResumoDoCiclo';
import { useRolagem } from '../../ui/RolagemComTopo';
import { useFaixaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { ColunasMedidas, type PecaMedida } from '../inicio/ColunasMedidas';
import { TelaDoAluno } from '../TelaDoAluno';
import { useCicloDaAluna } from '../useCicloDaAluna';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { CalendarioDaAluna } from './CalendarioDaAluna';
import { CartaoDoAnel, Nota } from './CartaoDoAnel';
import { FolhaDeConfiguracoes } from './FolhaDeConfiguracoes';
import { FolhaDeLigar, textoDoNivelAtual } from './FolhaDeLigar';
import { FolhaRegistro, HistoricoDoCiclo } from './HistoricoDoCiclo';
import { CUIDADO_DO_MOMENTO, OferecerCuidado } from './OferecerCuidado';
import { RegistroDoDia } from './RegistroDoDia';
import { useFilaDoDia } from './useFilaDoDia';

const VAO = espaco(3);
const CELULA_MINIMA = 420;
const ALVO_DO_REGISTRO = 'registro-do-dia';

/**
 * O ciclo da aluna numa tela só: em que dia está, o registro do dia em toques, o calendário e o histórico. `revisar` abre a revisão do que o
 * treinador vê (o aviso do Início). Com o módulo desligado na plataforma ou outro sexo no cadastro a tela não existe: volta para a Conta.
 */
export function TelaDoCiclo({ revisar }: { revisar: boolean }) {
  const ciclo = useCicloDaAluna();
  const [configurar, setConfigurar] = useState(false);
  const [oferecer, setOferecer] = useState<string | null>(null);
  // A nova consulta que falha apaga os dados do `useCarregar`: com o último, a tela fica e o registro que não salvou não se perde.
  const [ultimo, setUltimo] = useState(ciclo.dados);
  if (ciclo.dados && ciclo.dados !== ultimo) setUltimo(ciclo.dados);
  const dados = ciclo.dados ?? ultimo;
  if (!ciclo.habilitado || (dados && !dados.disponivel)) return <Redirect href="/aluno/conta" />;
  const aoLigar = (novo: CicloDaAluna) => { ciclo.definir(novo); ciclo.recarregar(); };
  const ligado = dados?.ativo === true;
  // Gestante ou pós-parto recém-escolhido: a pergunta abre sozinha, no lugar da folha de onde veio.
  const aoEscolherMomento = (tipo: TipoDeMomento) => {
    const oQue = CUIDADO_DO_MOMENTO[tipo];
    if (!oQue) return;
    setConfigurar(false);
    setOferecer(oQue);
  };
  return (
    <TelaDoAluno bordas={['top']}>
      <Cabecalho titulo="Ciclo menstrual" voltar="/aluno/conta"
        acoes={ligado && ciclo.online ? <IconeBotao Icone={Settings} rotulo="Configurações do ciclo" moldura aoTocar={() => setConfigurar(true)} /> : undefined} />
      {/* Já aberta, a tela fica: o dia que ela acabou de marcar e não salvou não pode sumir com a conexão. */}
      {!ciclo.online ? <Alerta tom="atencao" texto={ligado ? 'Precisa de conexão. Sem internet nada é salvo.' : 'Precisa de conexão.'} /> : null}
      {ciclo.online && dados && ciclo.erro ? <MensagemErro texto={textoDoErro(ciclo.erro)} tentarDeNovo={ciclo.recarregar} /> : null}
      {ciclo.online && !dados ? (ciclo.erro ? <MensagemErro texto={textoDoErro(ciclo.erro)} tentarDeNovo={ciclo.recarregar} /> : <Esqueleto texto="Carregando seu ciclo" cartoes={2} />) : null}
      {ciclo.online && dados && !ligado ? <Ativar dados={dados} aoSalvar={aoLigar} aoEscolherMomento={aoEscolherMomento} /> : null}
      {ligado && dados.revisaoPendente ? <AvisoDeRevisao dados={dados} abrir={revisar} aoSalvar={aoLigar} aoEscolherMomento={aoEscolherMomento} /> : null}
      {ligado ? <Conteudo dados={dados} aoRecarregar={ciclo.recarregar} aoConfigurar={() => setConfigurar(true)} /> : null}
      {ligado && configurar ? <FolhaDeConfiguracoes dados={dados} aoFechar={() => setConfigurar(false)} aoMudar={ciclo.recarregar} aoEscolherMomento={aoEscolherMomento} /> : null}
      {oferecer ? <OferecerCuidado oQue={oferecer} aoFechar={() => setOferecer(null)} /> : null}
    </TelaDoAluno>
  );
}

type AoEscolherMomento = (tipo: TipoDeMomento) => void;

function Ativar({ dados, aoSalvar, aoEscolherMomento }: { dados: CicloDaAluna; aoSalvar: (dados: CicloDaAluna) => void; aoEscolherMomento: AoEscolherMomento }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Cartao titulo="Acompanhamento desligado">
      <Texto>O acompanhamento é opcional, e você escolhe o que o seu treinador vê. Dá para desligar e apagar quando quiser.</Texto>
      <Botao rotulo="Ativar acompanhamento" aoTocar={() => setAberto(true)} />
      {aberto ? <FolhaDeLigar dados={dados} aoFechar={() => setAberto(false)} aoSalvar={(d) => { setAberto(false); aoSalvar(d); }} aoEscolherMomento={aoEscolherMomento} /> : null}
    </Cartao>
  );
}

/** Quem já usava com o texto antigo: para ela nada muda; o treinador não vê nada até ela escolher. */
function AvisoDeRevisao({ dados, abrir, aoSalvar, aoEscolherMomento }: {
  dados: CicloDaAluna; abrir: boolean; aoSalvar: (dados: CicloDaAluna) => void; aoEscolherMomento: AoEscolherMomento;
}) {
  const [aberto, setAberto] = useState(abrir);
  return (
    <Cartao>
      <Texto variante="bloco" nivel={2}>Agora você escolhe o que o seu treinador vê.</Texto>
      <Texto>{textoDoNivelAtual(dados)}</Texto>
      <Botao rotulo="Revisar" tipo="secundario" aoTocar={() => setAberto(true)} />
      {aberto ? <FolhaDeLigar dados={dados} aoFechar={() => setAberto(false)} aoSalvar={(d) => { setAberto(false); aoSalvar(d); }} aoEscolherMomento={aoEscolherMomento} /> : null}
    </Cartao>
  );
}

/** Só com o acompanhamento ligado: "Desligar" e "Apagar tudo" desmontam, e a fila do dia nasce de novo se ela voltar a ligar. */
function Conteudo({ dados, aoRecarregar, aoConfigurar }: { dados: CicloDaAluna; aoRecarregar: () => void; aoConfigurar: () => void }) {
  const { avisar } = useAviso();
  const faixa = useFaixaDaTela();
  const { largura, aoMedir } = useFaixaDeLargura();
  const { rolarAte } = useRolagem();
  // Pelo relógio do app: a tela aberta vira o dia na volta ao app. O mesmo `hoje` vale para as fases.
  const hoje = useHojeEmBrasilia();
  const config = { ...configDoCiclo(dados), hoje };
  const registros = dados.registros ?? [];
  const natural = ehCicloNatural(config.momentos, hoje);
  const semComoSeSentiu = !!dados.revisaoPendente;
  const fila = useFilaDoDia(dados.dias ?? [], aoRecarregar);
  const dias = diasDaTela(dados.dias ?? [], fila.marcados);
  // Nulo = hoje: a tela aberta na virada do dia passa para o dia novo.
  const [outroDia, setOutroDia] = useState<string | null>(null);
  const [outraData, setOutraData] = useState(false);
  const [editando, setEditando] = useState<RegistroDeCicloApi | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const data = outroDia ?? hoje;
  const dia = diaMarcado(dias.find((d) => d.data === data));

  const agir = (pedido: Promise<unknown>, ok: string): Promise<boolean> => {
    setOcupado(true);
    return pedido.then(
      () => { setOcupado(false); avisar(ok, 'sucesso'); aoRecarregar(); return true; },
      // O 503 do módulo desligado não vira aviso: o cliente já desligou a chave e a tela volta para a Conta.
      (e: unknown) => { setOcupado(false); if (!ehCicloDesligado(e)) avisar(textoDoErro(e), 'perigo'); return false; },
    );
  };
  const comecar = (inicio: string) => void agir(gravarRegistroDeCiclo(novoUid(), inicio, null), 'Menstruação registrada.');
  const terminar = () => {
    const botao = botaoDoCiclo(registros, config);
    if (!botao || botao.acao === 'COMECOU') return;
    // Depois de 15 dias a API recusa o fim de hoje: ela informa o fim pela edição do período.
    if (botao.acao === 'INFORMAR_FIM') setEditando(registros.find((r) => r.id === botao.registro.id) ?? null);
    else if (botao.registro.id) void agir(alterarRegistroDeCiclo(botao.registro.id, botao.registro.inicio, hoje), 'Fim da menstruação registrado.');
  };
  const fecharRegistro = () => { setOutraData(false); setEditando(null); };

  // Computador largo: três colunas (anel, registro, calendário e histórico); no comum, duas; no celular, na ordem de leitura.
  const tres = faixa === 'larga' || faixa === 'ultralarga';
  const colunas = colunasPorCelula(largura, CELULA_MINIMA, VAO, tres ? 3 : 2);
  const escolherDia = (d: string, tocou?: boolean) => {
    setOutroDia(d === hoje ? null : d);
    // Numa coluna só, o registro do dia tocado está acima, fora da vista.
    if (tocou && colunas === 1) rolarAte([ALVO_DO_REGISTRO]);
  };
  const resumo = resumoDoCiclo(registros, dias, config);
  const quantosCiclos = ciclosDoResumo(resumo);
  const pecas: PecaMedida[] = [
    { chave: 'anel', coluna: 0, conteudo: (
      <CartaoDoAnel dados={dados} config={config} ocupado={ocupado} aoComecar={comecar} aoTerminar={terminar} aoOutraData={() => setOutraData(true)} aoMudarMomento={aoConfigurar} />
    ) },
    { chave: 'registro', coluna: tres ? 1 : 0, conteudo: (
      <AlvoDeRolagem chave={ALVO_DO_REGISTRO}>
        <RegistroDoDia data={data} hoje={hoje} dia={dia} salvamento={fila.marcados[data]} semComoSeSentiu={semComoSeSentiu} aoMudar={(mudanca) => fila.mudar(data, mudanca)}
          aoDesfazer={() => fila.desfazer(data)} aoTentarDeNovo={() => fila.tentarDeNovo(data)} aoVoltarParaHoje={() => setOutroDia(null)}
          aoMarcarInicio={sugereInicio(registros, config, data, dia) ? () => comecar(data) : undefined} />
      </AlvoDeRolagem>
    ) },
    ...(natural ? [{ chave: 'aviso', coluna: 0, conteudo: <Nota>{AVISO_DA_ESTIMATIVA}</Nota> }] : []),
    { chave: 'calendario', coluna: tres ? 2 : 1, conteudo: (
      <CalendarioDaAluna registros={registros} dias={dias} config={config} dia={data} aoEscolherDia={escolherDia}
        aoSalvarPeriodo={(pedido) => agir(pedido, 'Período registrado.')} />
    ) },
    // Nas três colunas o resumo fica sob o anel, que é o bloco mais curto.
    { chave: 'resumo', coluna: tres ? 0 : 1, conteudo: (
      <Cartao titulo="Resumo" acoes={quantosCiclos ? <Texto variante="suave">{quantosCiclos}</Texto> : undefined}>
        <ResumoDoCiclo resumo={resumo} voz="ALUNA" />
      </Cartao>
    ) },
    { chave: 'historico', coluna: tres ? 2 : 1, conteudo: (
      <HistoricoDoCiclo registros={registros} aoEditar={setEditando} aoExcluir={(id) => void agir(apagarRegistroDeCiclo(id), 'Ciclo excluído.')}
        aoRegistrar={natural ? undefined : () => setOutraData(true)} />
    ) },
  ];
  return (
    <>
      <View onLayout={aoMedir}><ColunasMedidas idDasPecas="ciclo" vao={VAO} colunas={() => colunas} pecas={pecas} /></View>
      {outraData || editando ? (
        <FolhaRegistro registro={editando} exigeFim={!natural} ocupado={ocupado} aoFechar={fecharRegistro}
          aoSalvar={(inicio, fim) => void agir(editando ? alterarRegistroDeCiclo(editando.id, inicio, fim) : gravarRegistroDeCiclo(novoUid(), inicio, fim), 'Ciclo registrado.')
            .then((ok) => { if (ok) fecharRegistro(); })} />
      ) : null}
    </>
  );
}
