import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import {
  alterarMomentoDoCiclo, alterarRegistroDeCiclo, apagarCiclo, apagarMomentoDoCiclo, compartilharCiclo, configurarCiclo, desativarCiclo,
  exportarMeuCiclo, gravarMomentoDoCiclo,
} from '../../api/rotas';
import type { CicloDaAluna, MomentoDoCicloApi } from '../../api/tipos';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import {
  AJUDA_MOSTRAR_FASES, comoMudarMomento, configDoCiclo, ehCicloNatural, faltaNoMomento, NIVEIS_DO_CICLO, registroEmAndamento, textoDoMomento,
  type CompartilhamentoDoCiclo,
} from '../../dominio/cicloMenstrual';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { textoDaExportacao } from '../../dominio/privacidade';
import { novoUid } from '../../dominio/uid';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { baixarJson } from '../../treinador/privacidade/baixarJson';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoNumerico, Interruptor } from '../../ui/Campos';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { InterruptorDoLembrete } from '../push/InterruptorDeAvisoNoCelular';
import { CamposDoMomento, fimAGravar, type FormDoMomento } from './CamposDoMomento';

type Agir = (pedido: Promise<unknown>, ok: string) => Promise<boolean>;

/** Momento e histórico, o que o treinador vê, duração, fases, lembrete, baixar, desligar e apagar. Monte só com a folha aberta. */
export function FolhaDeConfiguracoes({ dados, aoFechar, aoMudar }: { dados: CicloDaAluna; aoFechar: () => void; aoMudar: () => void }) {
  const { avisar } = useAviso();
  const config = configDoCiclo(dados);
  const natural = ehCicloNatural(config.momentos, config.hoje);
  const [duracao, setDuracao] = useState<number | null>(config.duracaoHabitual);
  const [confirmar, setConfirmar] = useState<'DESLIGAR' | 'APAGAR' | null>(null);
  const [baixando, setBaixando] = useState(false);
  const agir: Agir = (pedido, ok) => pedido.then(
    () => { avisar(ok, 'sucesso'); aoMudar(); return true; },
    (e: unknown) => { if (!ehCicloDesligado(e)) avisar(textoDoErro(e), 'perigo'); return false; },
  );
  const baixar = () => {
    setBaixando(true);
    exportarMeuCiclo().then((tudo) => baixarJson(`meu-ciclo-${config.hoje}.json`, textoDaExportacao(tudo))).then(
      () => { setBaixando(false); avisar('Arquivo gerado. Guarde com cuidado: ele tem dados de saúde.', 'sucesso'); },
      (e: unknown) => { setBaixando(false); if (!ehCicloDesligado(e)) avisar(textoDoErro(e), 'perigo'); },
    );
  };
  return (
    <Folha visivel titulo="Configurações do ciclo" aoFechar={aoFechar}>
      {dados.revisaoPendente ? null : <MeuMomento dados={dados} hoje={config.hoje} agir={agir} />}
      <OQueOTreinadorVe dados={dados} agir={agir} />
      {natural ? (
        <View style={estilos.bloco}>
          <CampoNumerico rotulo="Duração habitual do ciclo (opcional)" inteiro valor={duracao} aoMudar={setDuracao} sufixo="dias" />
          <Botao rotulo="Salvar duração" tipo="secundario" aoTocar={() => void agir(configurarCiclo(duracao, config.mostrarFases), 'Configuração salva.')} />
          <Interruptor rotulo="Mostrar fases estimadas" valor={config.mostrarFases} ajuda={AJUDA_MOSTRAR_FASES}
            aoMudar={(mostrarFases) => void agir(configurarCiclo(config.duracaoHabitual, mostrarFases), 'Configuração salva.')} />
        </View>
      ) : null}
      <Lembrete />
      <View style={estilos.bloco}>
        <Botao rotulo="Baixar meus registros" tipo="secundario" carregando={baixando} aoTocar={baixar} />
        <Botao rotulo="Desligar acompanhamento" tipo="secundario" aoTocar={() => setConfirmar('DESLIGAR')} />
        <Botao rotulo="Apagar todos os registros" tipo="perigo" aoTocar={() => setConfirmar('APAGAR')} />
      </View>
      <PainelConfirmacao visivel={confirmar === 'DESLIGAR'} titulo="Desligar o acompanhamento?"
        mensagem="Os registros deixam de aparecer para o treinador. Eles continuam guardados até você apagar. Para ligar de novo, você escolhe outra vez o que ele vê."
        rotuloConfirmar="Desligar" aoCancelar={() => setConfirmar(null)}
        aoConfirmar={() => { setConfirmar(null); void agir(desativarCiclo(), 'Acompanhamento desligado.').then((ok) => { if (ok) aoFechar(); }); }} />
      <PainelConfirmacao visivel={confirmar === 'APAGAR'} titulo="Apagar todos os registros?" mensagem="Momentos, datas, sintomas e o acompanhamento saem. Esta ação não volta."
        rotuloConfirmar="Apagar tudo" perigo aoCancelar={() => setConfirmar(null)}
        aoConfirmar={() => { setConfirmar(null); void agir(apagarCiclo(), 'Registros apagados.').then((ok) => { if (ok) aoFechar(); }); }} />
    </Folha>
  );
}

function MeuMomento({ dados, hoje, agir }: { dados: CicloDaAluna; hoje: string; agir: Agir }) {
  const momentos = dados.momentos ?? [];
  const aberta = registroEmAndamento(dados.registros ?? []);
  const [form, setForm] = useState<(FormDoMomento & { id: string }) | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [apagar, setApagar] = useState<MomentoDoCicloApi | null>(null);
  const inicio = form ? dataDaTela(form.desde) : null;
  const como = form?.tipo && inicio ? comoMudarMomento(momentos, form.tipo, inicio) : null;
  const falta = form ? faltaNoMomento(form, aberta, hoje) ?? (como?.acao === 'RECUSAR' ? como.motivo : null) : null;
  const gravar = async () => {
    if (!form?.tipo || !inicio || falta || !como || como.acao === 'RECUSAR') return;
    const { tipo, id } = form;
    const fim = fimAGravar(form, aberta);
    setOcupado(true);
    const troca = async () => {
      if (fim && aberta?.id) await alterarRegistroDeCiclo(aberta.id, aberta.inicio, fim);
      await (como.acao === 'NOVO' ? gravarMomentoDoCiclo({ id, tipo, inicio }) : alterarMomentoDoCiclo({ id: como.id, tipo, inicio }));
    };
    const ok = await agir(troca(), 'Momento salvo.');
    setOcupado(false);
    if (ok) setForm(null);
  };
  return (
    <View style={estilos.bloco}>
      <Texto variante="secao">Meu momento</Texto>
      {momentos.map((m, i) => (
        <View key={m.id} style={estilos.linha}>
          <Texto variante={i === 0 ? undefined : 'suave'} style={estilos.flex}>{textoDoMomento(m)}</Texto>
          {momentos.length > 1 ? (
            <Botao rotulo="Excluir" rotuloAcessivel={`Excluir ${textoDoMomento(m)}`} tipo="secundario" tamanho="pequeno" aoTocar={() => setApagar(m)} />
          ) : null}
        </View>
      ))}
      {form ? (
        <>
          <CamposDoMomento form={form} aoMudar={(f) => setForm({ ...form, ...f })} aberta={aberta} />
          <View style={estilos.linha}>
            <Botao rotulo="Cancelar" tipo="secundario" aoTocar={() => setForm(null)} />
            <Botao rotulo="Salvar momento" desabilitado={!!falta} motivo={falta ?? undefined} carregando={ocupado} aoTocar={() => void gravar()} />
          </View>
        </>
      ) : (
        <Botao rotulo="Mudar momento" tipo="secundario" aoTocar={() => setForm({ id: novoUid(), tipo: null, desde: dataParaTela(hoje), fimDaAberta: '' })} />
      )}
      <PainelConfirmacao visivel={apagar !== null} titulo="Excluir este momento?" mensagem={apagar ? textoDoMomento(apagar) : undefined} rotuloConfirmar="Excluir" perigo
        aoCancelar={() => setApagar(null)}
        aoConfirmar={() => { const id = apagar?.id; setApagar(null); if (id) void agir(apagarMomentoDoCiclo(id), 'Momento excluído.'); }} />
    </View>
  );
}

/** Só grava no botão: as setas do teclado passam pelas opções, e passar por "Tudo" não pode liberar nada. */
function OQueOTreinadorVe({ dados, agir }: { dados: CicloDaAluna; agir: Agir }) {
  const atual = dados.compartilhamento ?? 'NADA';
  const [nivel, setNivel] = useState<CompartilhamentoDoCiclo>(atual);
  const [ocupado, setOcupado] = useState(false);
  // Sem aceitar o texto atual só dá para reduzir (a API recusa o resto).
  const opcoes = NIVEIS_DO_CICLO.slice(0, dados.revisaoPendente ? NIVEIS_DO_CICLO.findIndex((n) => n.valor === atual) + 1 : undefined);
  return (
    <View style={estilos.bloco}>
      <EscolhaEmCartoes rotulo="O que meu treinador vê" opcoes={opcoes} valor={nivel} aoMudar={setNivel} />
      <Botao rotulo="Salvar o que ele vê" tipo="secundario" desabilitado={nivel === atual} carregando={ocupado}
        aoTocar={() => { setOcupado(true); void agir(compartilharCiclo(nivel), 'Escolha salva.').then(() => setOcupado(false)); }} />
    </View>
  );
}

/** A mesma preferência da Conta. O aviso só chega no aplicativo, com o "Avisos no celular" ligado neste aparelho. */
function Lembrete() {
  const { pushHabilitado } = useSessao();
  const { preferencias } = useTema();
  if (!pushHabilitado) return null;
  const nota = Platform.OS === 'web' ? 'O lembrete chega no aplicativo do celular.'
    : preferencias.avisoNoCelular ? null : 'Para receber neste aparelho, ligue também "Avisos no celular" em Aparência e preferências.';
  return <InterruptorDoLembrete nota={nota} />;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  flex: { flex: 1 },
});
