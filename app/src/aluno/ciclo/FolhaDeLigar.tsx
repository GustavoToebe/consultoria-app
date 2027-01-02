import { CalendarHeart, EyeOff, HandHeart, Sparkles, ToggleRight, Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { alterarRegistroDeCiclo, ativarCiclo, configurarCiclo } from '../../api/rotas';
import type { CicloDaAluna } from '../../api/tipos';
import { ehCicloDesligado } from '../../dominio/cicloDesligado';
import {
  faltaNoMomento, NIVEIS_DO_CICLO, registroEmAndamento, TEXTO_DO_CONSENTIMENTO, VERSAO_CONSENTIMENTO, type CompartilhamentoDoCiclo,
  type TipoDeMomento,
} from '../../dominio/cicloMenstrual';
import { dataDaTela, dataParaTela } from '../../dominio/formatos';
import { novoUid } from '../../dominio/uid';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoNumerico } from '../../ui/Campos';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { Folha } from '../../ui/Folha';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { CamposDoMomento, fimAGravar, type FormDoMomento } from './CamposDoMomento';

const COMO_FUNCIONA = comIcones(TEXTO_DO_CONSENTIMENTO, [ToggleRight, CalendarHeart, EyeOff, HandHeart, Sparkles, Trash2]);
const OPCOES_DO_NIVEL = NIVEIS_DO_CICLO.map((n) => ({ ...n }));

/**
 * Ligar o acompanhamento, ou revisar (quem já usava com o texto antigo): o aceite do texto atual, o momento e o que o treinador
 * vê. Momento e nível abrem sem nada marcado, inclusive na revisão, e o botão diz o que falta. Monte só com a folha aberta.
 */
export function FolhaDeLigar({ dados, aoFechar, aoSalvar, aoEscolherMomento }: {
  dados: CicloDaAluna; aoFechar: () => void; aoSalvar: (dados: CicloDaAluna) => void; aoEscolherMomento: (tipo: TipoDeMomento) => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const revisar = dados.ativo === true;
  const aberta = registroEmAndamento(dados.registros ?? []);
  // Um id por folha aberta: tentar de novo não cria outro momento.
  const [id] = useState(novoUid);
  const [form, setForm] = useState<FormDoMomento>({ tipo: null, desde: dataParaTela(hoje), fimDaAberta: '' });
  const [duracao, setDuracao] = useState<number | null>(dados.duracaoHabitual ?? null);
  const [nivel, setNivel] = useState<CompartilhamentoDoCiclo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Já ligada no servidor: desde antes (revisão) ou porque o ligar passou e só o fim da menstruação falhou.
  const [ligada, setLigada] = useState(revisar);
  const natural = form.tipo === 'CICLO_NATURAL';
  const duracaoInvalida = natural && duracao != null && (duracao < 21 || duracao > 45);
  const falta = faltaNoMomento(form, aberta, hoje)
    ?? (duracaoInvalida ? 'A duração habitual vai de 21 a 45 dias.' : null)
    ?? (nivel ? null : 'Escolha o que o seu treinador vê.');

  const salvar = async () => {
    if (falta || !form.tipo || !nivel) return;
    setOcupado(true);
    const fim = fimAGravar(form, aberta);
    const fecharAberta = async () => { if (fim && aberta?.id) await alterarRegistroDeCiclo(aberta.id, aberta.inicio, fim); };
    try {
      // Ligada, a API recusa a troca com a menstruação aberta; desligada, ela só aceita o fim depois de ligar.
      if (ligada) await fecharAberta();
      let novo = await ativarCiclo({
        consentimentoVersao: VERSAO_CONSENTIMENTO, duracaoHabitual: natural ? duracao : null, compartilhamento: nivel,
        momento: { id, tipo: form.tipo, inicio: dataDaTela(form.desde)! },
      });
      if (!ligada) {
        setLigada(true);
        await fecharAberta();
      }
      // Sem duração no pedido a API mantém a gravada: apagar o campo na revisão é outro pedido.
      if (natural && duracao == null && novo.duracaoHabitual != null) novo = await configurarCiclo(null, novo.mostrarFases !== false);
      avisar(revisar ? 'Escolhas salvas.' : 'Acompanhamento ligado.', 'sucesso');
      aoSalvar(novo);
      aoEscolherMomento(form.tipo);
    } catch (e) {
      setOcupado(false);
      if (!ehCicloDesligado(e)) avisar(textoDoErro(e), 'perigo');
    }
  };

  return (
    <Folha visivel titulo={revisar ? 'Revisar o acompanhamento' : 'Acompanhar meu ciclo'} aoFechar={aoFechar}
      rodape={<Botao rotulo={revisar ? 'Aceitar e salvar' : 'Aceitar e ligar'} desabilitado={!!falta} motivo={falta ?? undefined} carregando={ocupado}
        aoTocar={() => void salvar()} />}>
      <ListaComIcones itens={COMO_FUNCIONA} compacta />
      <CamposDoMomento form={form} aoMudar={setForm} aberta={aberta} />
      {natural ? (
        <CampoNumerico rotulo="Duração habitual do ciclo (opcional)" inteiro valor={duracao} aoMudar={setDuracao} sufixo="dias"
          erro={duracaoInvalida ? 'Use de 21 a 45 dias.' : null} />
      ) : null}
      {revisar ? <Texto variante="suave">{textoDoNivelAtual(dados)}</Texto> : null}
      <EscolhaEmCartoes rotulo="O que meu treinador vê" opcoes={OPCOES_DO_NIVEL} valor={nivel} aoMudar={setNivel} />
    </Folha>
  );
}

/** "Hoje: Tudo". */
export function textoDoNivelAtual(dados: CicloDaAluna): string {
  return `Hoje: ${NIVEIS_DO_CICLO.find((n) => n.valor === dados.compartilhamento)?.titulo ?? '—'}`;
}
