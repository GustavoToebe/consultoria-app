import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AVISO_DA_ESTIMATIVA, configDoCiclo, diferencaEmDias, ehCicloNatural, faseNaData, podeTerminarHoje, registroEmAndamento,
  ROTULO_DA_COLICA, ROTULO_DO_FLUXO, ROTULO_DO_SINTOMA, SINTOMAS, textoDaPrevisao, textoDeHoje, type FaseDoCiclo,
} from '../../dominio/cicloMenstrual';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { CalendarioDoCiclo, mesSeguinte, rotuloDoMes } from '../../ui/CalendarioDoCiclo';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Carregando, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { Texto } from '../../ui/Texto';
import { TextoFormatado } from '../../ui/TextoFormatado';
import { useAviso } from '../../ui/Aviso';
import {
  alterarRegistroDeCiclo, apagarDiaDeCiclo, apagarRegistroDeCiclo, gravarDiaDeCiclo, gravarRegistroDeCiclo,
} from '../../api/rotas';
import type { CicloDaAluna as CicloDaAlunaApi, DiaDeCicloApi, RegistroDeCicloApi, TextosDasFases } from '../../api/tipos';
import { FolhaDeConfiguracoes } from '../../aluno/ciclo/FolhaDeConfiguracoes';
import { FolhaDeLigar, textoDoNivelAtual } from '../../aluno/ciclo/FolhaDeLigar';
import { useCicloDaAluna } from '../../aluno/useCicloDaAluna';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';

/** O 503 do módulo desligado não vira aviso: o cliente já desligou a chave e a tela volta para a Conta. */
function avisarErro(avisar: (texto: string, tipo: 'sucesso' | 'perigo') => void, e: unknown) {
  if (!ehCicloDesligado(e)) avisar(textoDoErro(e), 'perigo');
}

const FLUXOS = Object.entries(ROTULO_DO_FLUXO).map(([valor, rotulo]) => ({ valor, rotulo }));
const COLICAS = Object.entries(ROTULO_DA_COLICA).map(([valor, rotulo]) => ({ valor, rotulo }));
const CHAVE: Record<FaseDoCiclo, keyof TextosDasFases> = {
  MENSTRUAL: 'menstrual', FOLICULAR: 'folicular', OVULATORIA: 'ovulatoria', LUTEA: 'lutea',
};

/** Com o módulo desligado na plataforma ou outro sexo no cadastro a tela não existe: o endereço digitado volta para a Conta. */
export default function CicloDaAluna() {
  const ciclo = useCicloDaAluna();
  if (!ciclo.habilitado) return <Redirect href="/aluno/conta" />;
  return <CicloLigado ciclo={ciclo} />;
}

function CicloLigado({ ciclo }: { ciclo: ReturnType<typeof useCicloDaAluna> }) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const [mes, setMes] = useState(`${hoje.slice(0, 8)}01`);
  const dados = ciclo.dados;
  // Outro sexo no cadastro, com o perfil deste aparelho ainda velho: volta para a Conta, sem mensagem.
  if (dados && !dados.disponivel) return <Redirect href="/aluno/conta" />;
  const aoLigar = (novo: CicloDaAlunaApi) => { ciclo.definir(novo); ciclo.recarregar(); };
  return (
    <TelaDoAluno bordas={['top']}>
      <Cabecalho titulo="Ciclo menstrual" voltar="/aluno/conta" />
      {!ciclo.online ? <Texto>Precisa de conexão.</Texto> : null}
      {ciclo.online && !dados && ciclo.erro ? <MensagemErro texto={textoDoErro(ciclo.erro)} tentarDeNovo={ciclo.recarregar} /> : null}
      {ciclo.online && !dados && !ciclo.erro ? <Carregando texto="Carregando" /> : null}
      {ciclo.online && dados && !dados.ativo ? <Ativar dados={dados} aoSalvar={aoLigar} /> : null}
      {ciclo.online && dados?.ativo && dados.revisaoPendente ? <AvisoDeRevisao dados={dados} aoSalvar={aoLigar} /> : null}
      {ciclo.online && dados?.ativo ? (
        <Conteudo
          dados={dados}
          mes={mes}
          aoMes={setMes}
          aoRecarregar={ciclo.recarregar}
          avisar={avisar}
        />
      ) : null}
    </TelaDoAluno>
  );
}

function Ativar({ dados, aoSalvar }: { dados: CicloDaAlunaApi; aoSalvar: (dados: CicloDaAlunaApi) => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Cartao titulo="Acompanhamento desligado">
      <Texto>O acompanhamento é opcional. Você pode desligar e apagar quando quiser.</Texto>
      <Botao rotulo="Ativar acompanhamento" aoTocar={() => setAberto(true)} />
      {aberto ? <FolhaDeLigar dados={dados} aoFechar={() => setAberto(false)} aoSalvar={(d) => { setAberto(false); aoSalvar(d); }} /> : null}
    </Cartao>
  );
}

/** Quem já usava com o texto antigo: nada muda até ela revisar. */
function AvisoDeRevisao({ dados, aoSalvar }: { dados: CicloDaAlunaApi; aoSalvar: (dados: CicloDaAlunaApi) => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Cartao>
      <Texto variante="destaque">Agora você escolhe o que o seu treinador vê.</Texto>
      <Texto>{textoDoNivelAtual(dados)}</Texto>
      <Botao rotulo="Revisar" tipo="secundario" aoTocar={() => setAberto(true)} />
      {aberto ? <FolhaDeLigar dados={dados} aoFechar={() => setAberto(false)} aoSalvar={(d) => { setAberto(false); aoSalvar(d); }} /> : null}
    </Cartao>
  );
}

function Conteudo({ dados, mes, aoMes, aoRecarregar, avisar }: {
  dados: CicloDaAlunaApi;
  mes: string;
  aoMes: (mes: string) => void;
  aoRecarregar: () => void;
  avisar: (texto: string, tipo: 'sucesso' | 'perigo') => void;
}) {
  const registros = dados.registros ?? [];
  const dias = dados.dias ?? [];
  const config = configDoCiclo(dados);
  // Fora do Ciclo natural não há dia, fase, previsão nem menstruação começando: só os registros e o momento.
  const natural = ehCicloNatural(config.momentos, config.hoje);
  const leitura = faseNaData(registros, config, config.hoje);
  const aberto = registroEmAndamento(registros);
  const [outraData, setOutraData] = useState(false);
  const [dia, setDia] = useState<string | null>(null);
  const [editando, setEditando] = useState<RegistroDeCicloApi | null>(null);
  const [apagar, setApagar] = useState<RegistroDeCicloApi | null>(null);
  const [configurar, setConfigurar] = useState(false);
  const textoFase = leitura.fase ? dados.textosDasFases?.[CHAVE[leitura.fase]]?.trim() : '';
  const agir = (pedido: Promise<unknown>, ok: string) => pedido.then(
    () => { avisar(ok, 'sucesso'); aoRecarregar(); },
    (e: unknown) => avisarErro(avisar, e),
  );
  // Depois de 15 dias a API recusa o fim de hoje: a aluna informa o fim pela edição do período.
  const podeTerminar = aberto != null && podeTerminarHoje(aberto, config.hoje);
  const comecarOuTerminar = () => {
    if (aberto && !podeTerminar) {
      setEditando(registros.find((r) => r.id === aberto.id) ?? null);
      return;
    }
    if (aberto?.id) {
      void agir(alterarRegistroDeCiclo(aberto.id, aberto.inicio, config.hoje), 'Menstruação registrada.');
      return;
    }
    void agir(gravarRegistroDeCiclo(novoUid(), config.hoje, null), 'Menstruação registrada.');
  };
  return (
    <>
      <Cartao>
        <Texto variante="destaque">{textoDeHoje(registros, config)}</Texto>
        {natural ? <Texto>{textoDaPrevisao(registros, config, 'ALUNA')}</Texto> : null}
        {natural ? <Texto variante="pequeno">{AVISO_DA_ESTIMATIVA}</Texto> : null}
        {textoFase ? <TextoFormatado texto={textoFase} /> : null}
        {aberto && !podeTerminar ? <Texto variante="suave">Esta menstruação ainda está sem data de fim. Informe quando terminou.</Texto> : null}
        {natural || aberto ? (
          <Botao rotulo={aberto ? (podeTerminar ? 'Minha menstruação terminou hoje' : 'Informar quando terminou') : 'Minha menstruação começou hoje'}
            aoTocar={comecarOuTerminar} />
        ) : null}
        <Botao rotulo="Registrar outra data" tipo="acao" aoTocar={() => setOutraData(true)} />
      </Cartao>
      <Cartao titulo={rotuloDoMes(mes)}>
        <View style={estilos.mes}>
          <Botao rotulo="Mês anterior" tipo="secundario" aoTocar={() => aoMes(mesSeguinte(mes, -1))} />
          <Botao rotulo="Próximo mês" tipo="secundario" aoTocar={() => aoMes(mesSeguinte(mes, 1))} />
        </View>
        <CalendarioDoCiclo mes={mes} registros={registros} dias={dias} config={config} aoTocarDia={setDia} />
      </Cartao>
      <Botao rotulo="Como estou hoje" tipo="secundario" aoTocar={() => setDia(config.hoje)} />
      <Cartao titulo="Histórico">
        {registros.length === 0 ? <Texto variante="suave">—</Texto> : registros.map((r) => (
          <View key={r.id} style={estilos.linha}>
            <Texto numerico style={estilos.flex}>{dataParaTela(r.inicio)} a {r.fim ? dataParaTela(r.fim) : 'em andamento'}
              {r.fim ? ` · ${diferencaEmDias(r.inicio, r.fim) + 1} dias` : ''}</Texto>
            <Botao rotulo="Editar" tipo="secundario" aoTocar={() => setEditando(r)} />
            <Botao rotulo="Excluir" tipo="secundario" aoTocar={() => setApagar(r)} />
          </View>
        ))}
      </Cartao>
      <Botao rotulo="Configurações" tipo="secundario" aoTocar={() => setConfigurar(true)} />
      {configurar ? <FolhaDeConfiguracoes dados={dados} aoFechar={() => setConfigurar(false)} aoMudar={aoRecarregar} /> : null}
      {outraData || editando ? (
        <FolhaRegistro
          registro={editando}
          exigeFim={!natural}
          aoFechar={() => { setOutraData(false); setEditando(null); }}
          aoSalvar={(inicio, fim, id) => {
            const pedido = id ? alterarRegistroDeCiclo(id, inicio, fim) : gravarRegistroDeCiclo(novoUid(), inicio, fim);
            pedido.then(
              () => { setOutraData(false); setEditando(null); avisar('Ciclo registrado.', 'sucesso'); aoRecarregar(); },
              (e: unknown) => avisarErro(avisar, e),
            );
          }}
        />
      ) : null}
      {dia ? (
        <FolhaDoDia data={dia} dia={dias.find((d) => d.data === dia) ?? null} aoFechar={() => setDia(null)}
          aoSalvar={() => { setDia(null); aoRecarregar(); }} avisar={avisar} />
      ) : null}
      <PainelConfirmacao visivel={apagar !== null} titulo="Excluir este ciclo?" rotuloConfirmar="Excluir" perigo
        aoCancelar={() => setApagar(null)} aoConfirmar={() => { const id = apagar?.id; setApagar(null); if (id) void agir(apagarRegistroDeCiclo(id), 'Ciclo excluído.'); }} />
    </>
  );
}

function FolhaRegistro({ registro, exigeFim, aoFechar, aoSalvar }: {
  registro: RegistroDeCicloApi | null;
  /** Fora do Ciclo natural não fica menstruação em andamento. */
  exigeFim: boolean;
  aoFechar: () => void;
  aoSalvar: (inicio: string, fim: string | null, id: string | null) => void;
}) {
  const [inicio, setInicio] = useState(registro ? dataParaTela(registro.inicio) : '');
  const [fim, setFim] = useState(registro?.fim ? dataParaTela(registro.fim) : '');
  const ini = dataDaTela(inicio);
  const fi = fim.trim() ? dataDaTela(fim) ?? null : null;
  return (
    <Folha visivel titulo={registro ? 'Editar ciclo' : 'Registrar outra data'} aoFechar={aoFechar}
      rodape={<Botao rotulo="Salvar" desabilitado={!ini || ((exigeFim || fim.trim() !== '') && !fi)} aoTocar={() => ini && aoSalvar(ini, fi, registro?.id ?? null)} />}>
      <ParDeDatas>
        <CampoData rotulo="Início" valor={inicio} aoMudar={setInicio} />
        <CampoData rotulo={exigeFim ? 'Fim' : 'Fim (opcional)'} valor={fim} aoMudar={setFim} />
      </ParDeDatas>
    </Folha>
  );
}

function FolhaDoDia({ data, dia, aoFechar, aoSalvar, avisar }: {
  data: string;
  dia: DiaDeCicloApi | null;
  aoFechar: () => void;
  aoSalvar: () => void;
  avisar: (texto: string, tipo: 'sucesso' | 'perigo') => void;
}) {
  const { cores } = useTema();
  const [fluxo, setFluxo] = useState(dia?.fluxo ?? '');
  const [colica, setColica] = useState(dia?.colica ?? '');
  const [sintomas, setSintomas] = useState<Set<string>>(new Set(dia?.sintomas ?? []));
  const [observacao, setObservacao] = useState(dia?.observacao ?? '');
  const [limpar, setLimpar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const salvar = () => {
    setOcupado(true);
    gravarDiaDeCiclo(data, {
      id: dia?.id ?? novoUid(),
      fluxo: fluxo || null,
      colica: colica || null,
      sintomas: [...sintomas],
      observacao: observacao.trim() || null,
    }).then(
      () => { setOcupado(false); avisar('Dia salvo.', 'sucesso'); aoSalvar(); },
      (e: unknown) => { setOcupado(false); avisarErro(avisar, e); },
    );
  };
  return (
    <Folha visivel titulo={dataParaTela(data)} aoFechar={aoFechar}
      rodape={<Botao rotulo="Salvar" carregando={ocupado} aoTocar={salvar} />}>
      <Escolha rotulo="Fluxo" valor={fluxo} limpavel aoMudar={(v) => setFluxo(v ?? '')} opcoes={FLUXOS} />
      <Escolha rotulo="Cólica" valor={colica} limpavel aoMudar={(v) => setColica(v ?? '')} opcoes={COLICAS} />
      <Texto variante="rotulo">Sintomas</Texto>
      <View style={estilos.chips}>
        {SINTOMAS.map((s) => {
          const ativo = sintomas.has(s);
          return (
            <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: ativo }} accessibilityLabel={ROTULO_DO_SINTOMA[s]}
              onPress={() => setSintomas((atual) => {
                const proximo = new Set(atual);
                if (proximo.has(s)) proximo.delete(s); else proximo.add(s);
                return proximo;
              })}
              style={[estilos.chip, { backgroundColor: ativo ? cores.texto : cores.superficie2, minHeight: ALVO_TOQUE }]}>
              <Texto style={{ color: ativo ? cores.fundo : cores.texto }}>{ROTULO_DO_SINTOMA[s]}</Texto>
            </Pressable>
          );
        })}
      </View>
      <Campo rotulo="Observação (opcional)" valor={observacao} aoMudar={setObservacao} maxLength={300} linhas={3} />
      <Texto variante="pequeno" numerico>{observacao.length}/300</Texto>
      {dia ? <Botao rotulo="Limpar dia" tipo="perigo" aoTocar={() => setLimpar(true)} /> : null}
      <PainelConfirmacao visivel={limpar} titulo="Limpar este dia?" rotuloConfirmar="Limpar" perigo
        aoCancelar={() => setLimpar(false)}
        aoConfirmar={() => { setLimpar(false); apagarDiaDeCiclo(data).then(() => { avisar('Dia limpo.', 'sucesso'); aoSalvar(); }, (e: unknown) => avisarErro(avisar, e)); }} />
    </Folha>
  );
}

const estilos = StyleSheet.create({
  mes: { flexDirection: 'row', gap: espaco(1), flexWrap: 'wrap' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap' },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  chip: { paddingHorizontal: espaco(1.5), borderRadius: 8, justifyContent: 'center' },
});
// prova
