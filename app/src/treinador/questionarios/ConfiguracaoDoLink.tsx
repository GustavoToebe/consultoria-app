import * as Clipboard from 'expo-clipboard';
import { ChevronUp, Copy, Save, Settings } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alterarConfiguracaoLinkQuestionario, configuracaoLinkQuestionario, esconderCamposDoLinkQuestionario } from '../../api/fichaRapida';
import type { CampoDaInscricao, ConfiguracaoInscricao, PlanoDaPagina } from '../../api/inscricoesTipos';
import { listarPlanosComerciais, responsaveisEquipe } from '../../api/rotas';
import { alternarCampoOculto, CAMPOS_DA_INSCRICAO, LIMITES_INSCRICAO } from '../../dominio/inscricoes';
import { apareceNaInscricao, MOTIVO_PRECO_SEM_PERGUNTAR_PLANO, resumoDoPlanoNoLink } from '../../dominio/planosDaInscricao';
import { camposFixosDaPrevia } from '../../dominio/resumoDoQuestionario';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import type { CamposFixos } from './CamposFixosNaPrevia';

const SEM_RESPONSAVEL = '';

/** O que se edita no bloco (o resto da configuração, como o código, só se lê). */
interface Valores { aberta: boolean; perguntarPlano: boolean; mostrarPreco: boolean; ocultos: CampoDaInscricao[]; responsavelId: string; texto: string }

const valoresDe = (c: ConfiguracaoInscricao): Valores => ({
  aberta: c.aberta, perguntarPlano: c.perguntarPlano !== false, mostrarPreco: !!c.mostrarPrecoDosPlanos, ocultos: c.camposOcultos,
  responsavelId: c.responsavelId ?? SEM_RESPONSAVEL, texto: c.texto ?? '',
});
const mesmosCampos = (a: readonly CampoDaInscricao[], b: readonly CampoDaInscricao[]) => a.length === b.length && a.every((c) => b.includes(c));

/**
 * Configuração do link público DESTE questionário de inscrição (`/questionarios/{id}/link*`, as mesmas rotas da folha
 * "Configurar" de Interessados), lida uma vez no editor e repartida entre o bloco e a Prévia ao vivo: a prévia mostra o
 * que está no formulário, salvo ou não. O formulário mora aqui e volta ao gravado quando a `versao` do link muda (salvou,
 * recarregou depois de um 409). `ativo` falso (não é Inscrição, ou o rascunho ainda não chegou): nada é buscado.
 */
export function useLinkDoQuestionario(id: string, ativo: boolean) {
  const { pode, pagamentosHabilitados } = useSessao();
  const ler = ativo && pode('INSCRICAO_LER');
  const config = useCarregar(ler ? `questionario-link:${id}` : null, () => configuracaoLinkQuestionario(id));
  // Planos do Financeiro que aparecem na inscrição, a mesma regra do servidor (`PlanosDaInscricao.ativos`: não arquivados e
  // `mostrarNaInscricao`). Sem `FINANCEIRO_LER` a prévia não tem como saber quais aparecem e diz isso.
  const lerPlanos = ler && pagamentosHabilitados && pode('FINANCEIRO_LER');
  const planos = useCarregar(lerPlanos ? 'planos-da-inscricao' : null, () => listarPlanosComerciais(false));
  const [local, setLocal] = useState<{ versao: number; valores: Valores } | null>(null);
  const gravado = config.dados ? valoresDe(config.dados) : null;
  const valores = config.dados && local?.versao === config.dados.versao ? local.valores : gravado;
  const mudou = !!(valores && gravado) && (valores.aberta !== gravado.aberta || valores.perguntarPlano !== gravado.perguntarPlano
    || valores.mostrarPreco !== gravado.mostrarPreco || !mesmosCampos(valores.ocultos, gravado.ocultos)
    || valores.responsavelId !== gravado.responsavelId || valores.texto.trim() !== gravado.texto.trim());

  const fixos: CamposFixos = !ler
    ? { campos: camposFixosDaPrevia([]), nota: 'Alguns destes campos podem estar escondidos no link de inscrição.', carregando: false }
    : { campos: camposFixosDaPrevia(valores?.ocultos ?? []), carregando: !config.dados && config.carregando,
      nota: config.dados || config.carregando ? null : 'Não foi possível ler quais campos estão escondidos; a prévia mostra todos.' };
  const planosDaPrevia: { planos: readonly PlanoDaPagina[]; nota: string | null } = !pagamentosHabilitados ? { planos: [], nota: null }
    : !lerPlanos ? { planos: [], nota: 'Sem acesso ao Financeiro, a prévia não mostra os planos que aparecem na página.' }
    : { planos: (planos.dados ?? []).filter(apareceNaInscricao).map((p) => ({ id: p.id, nome: p.nome, periodicidade: p.periodicidade, valorCentavos: p.valorCentavos })),
      nota: planos.erro ? 'Não foi possível ler os planos do Financeiro.' : null };

  return {
    ler,
    config,
    valores,
    mudou,
    fixos,
    /** O que a Prévia desenha na seção do plano (com o que está no formulário, salvo ou não). */
    plano: { perguntar: valores?.perguntarPlano ?? true, mostrarPreco: !!valores?.mostrarPreco, ...planosDaPrevia },
    mudar: (parcial: Partial<Valores>) => { if (config.dados && valores) setLocal({ versao: config.dados.versao, valores: { ...valores, ...parcial } }); },
    descartar: () => setLocal(null),
  };
}

export type LinkDoQuestionario = ReturnType<typeof useLinkDoQuestionario>;

/**
 * Bloco "Configuração da página e do link" no editor da Inscrição (D11 b): fechado, a faixa diz se o link recebe
 * inscrições, o endereço (com "Copiar link") e o resumo do que a página pergunta; "Editar configuração" abre o formulário
 * no lugar, com o "Salvar configuração" próprio. A configuração vale na hora para quem abre o link e não passa pelo
 * rascunho das perguntas (nem pelo "Publicar"). Quem só lê vê a faixa e copia o link.
 */
export function ConfiguracaoDoLink({ id, link, editavel, rascunhoPendente }: {
  id: string; link: LinkDoQuestionario; editavel: boolean;
  /** O rascunho das perguntas também está pendente: a guarda do editor já pergunta (duas guardas fariam duas entradas no histórico). */
  rascunhoPendente: boolean;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const podeAlterar = editavel && pode('INSCRICAO_ALTERAR');
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const responsaveis = useCarregar(aberto && podeAlterar ? 'responsaveis' : null, () => responsaveisEquipe());
  const { config, valores } = link;
  useGuardaDeSaida(link.mudou && !rascunhoPendente);

  if (!link.ler) return null;
  const titulo = 'Configuração da página e do link';
  const descricao = 'Vale na hora para quem abre o link, sem publicar as perguntas.';
  if (config.erro) {
    return <Cartao titulo={titulo}>
      <MensagemErro texto={textoDoErro(config.erro)} erro={config.erro} tentarDeNovo={config.recarregar} />
    </Cartao>;
  }
  if (!config.dados || !valores) return <Cartao titulo={titulo} descricao={descricao}><Esqueleto texto="Carregando a configuração do link" cartoes={1} /></Cartao>;
  const c = config.dados;

  const copiar = () => {
    if (!c.link) return;
    Clipboard.setStringAsync(c.link).then(() => avisar('Link copiado.', 'sucesso'), () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'));
  };

  // Duas escritas, como a folha de Interessados: a configuração (se mudou) e os campos escondidos (se mudaram), cada uma
  // com a `versao` que a anterior devolveu. 409 recarrega e avisa; o resto fica no bloco, sob o formulário.
  const salvar = () => {
    const g = valoresDe(c);
    const mudouConfig = valores.aberta !== g.aberta || valores.perguntarPlano !== g.perguntarPlano || valores.mostrarPreco !== g.mostrarPreco
      || valores.responsavelId !== g.responsavelId || valores.texto.trim() !== g.texto.trim();
    setSalvando(true);
    setErro(null);
    (async () => {
      let atual = c;
      if (mudouConfig) {
        atual = await alterarConfiguracaoLinkQuestionario(id, {
          aberta: valores.aberta, responsavelId: valores.responsavelId || null, texto: valores.texto.trim() || null, versao: atual.versao,
          perguntarPlano: valores.perguntarPlano, mostrarPrecoDosPlanos: valores.mostrarPreco,
        });
      }
      if (!mesmosCampos(valores.ocultos, g.ocultos)) atual = await esconderCamposDoLinkQuestionario(id, valores.ocultos, atual.versao);
      return atual;
    })().then((atual) => {
      setSalvando(false);
      config.definir(atual);
      link.descartar();
      setAberto(false);
      avisar(atual.aberta ? 'Configuração do link salva.' : 'Configuração do link salva (link desligado).', 'sucesso');
    }, (e: unknown) => {
      setSalvando(false);
      if (codigoApi(e) === 'CONFLITO_EDICAO') {
        avisar('O link foi alterado em outro lugar. Recarregamos para você conferir.', 'neutro');
        link.descartar();
        config.recarregar();
        return;
      }
      setErro(e);
    });
  };

  const escondidos = valores.ocultos.length;
  const nomeDoResponsavel = (responsaveis.dados ?? []).find((r) => r.id === valores.responsavelId)?.nome;
  const resumo = [resumoDoPlanoNoLink({ perguntarPlano: valores.perguntarPlano, mostrarPrecoDosPlanos: valores.mostrarPreco }),
    escondidos ? `${escondidos} ${escondidos === 1 ? 'campo escondido' : 'campos escondidos'}` : 'todos os campos à mostra',
    valores.texto.trim() ? 'com texto de apresentação' : null].filter(Boolean).join(' · ');

  return <Cartao titulo={titulo} descricao={descricao} acoes={c.link ? <Botao rotulo="Copiar link" tipo="secundario" Icone={Copy} aoTocar={copiar} /> : undefined}>
    <View style={estilos.situacao}>
      <Selo texto={c.aberta ? 'Recebendo inscrições' : 'Desligado'} tipo={c.aberta ? 'sucesso' : 'neutro'} />
      {link.mudou ? <Selo texto="Alterações não salvas" tipo="neutro" /> : null}
    </View>
    {c.link ? <Texto variante="suave" selectable numberOfLines={1}>{c.link}</Texto>
      : <Texto variante="suave">{podeAlterar ? 'Ligue "Receber inscrições pelo link" para gerar o endereço.' : 'O link ainda não foi gerado.'}</Texto>}
    <Texto variante="pequeno">{resumo.charAt(0).toUpperCase() + resumo.slice(1)}.</Texto>

    {!podeAlterar ? (editavel ? <Texto variante="pequeno">Só quem altera o link de inscrição muda esta configuração.</Texto> : null)
      : !aberto ? <LinhaDeAcoes><Botao rotulo="Editar configuração" tipo="secundario" Icone={Settings} aoTocar={() => setAberto(true)} /></LinhaDeAcoes>
      : <View style={estilos.formulario}>
        <Interruptor rotulo="Receber inscrições pelo link" valor={valores.aberta} aoMudar={(aberta) => link.mudar({ aberta })}
          ajuda="Desligado, o link mostra que a inscrição está encerrada." />
        <Interruptor rotulo="Perguntar o plano" valor={valores.perguntarPlano} aoMudar={(perguntarPlano) => link.mudar({ perguntarPlano })}
          ajuda="A pessoa escolhe entre os planos do Financeiro marcados para a inscrição. Desligado, a página não fala de plano." />
        {valores.perguntarPlano
          ? <Interruptor rotulo="Mostrar o preço dos planos" valor={valores.mostrarPreco} aoMudar={(mostrarPreco) => link.mudar({ mostrarPreco })}
            ajuda="Desligado, só o nome e o período de cada plano." />
          : <CampoLeitura rotulo="Mostrar o preço dos planos" valor={MOTIVO_PRECO_SEM_PERGUNTAR_PLANO} />}

        <View style={estilos.grupo} role="group" aria-label="Campos fixos visíveis">
          <Texto variante="secao">Campos fixos visíveis</Texto>
          <Texto variante="pequeno">Nome, WhatsApp e a ciência do texto sempre aparecem.</Texto>
          {CAMPOS_DA_INSCRICAO.map((campo) => <Interruptor key={campo.valor} rotulo={`Mostrar "${campo.rotulo}"`} ajuda={campo.uso}
            valor={!valores.ocultos.includes(campo.valor)} aoMudar={(mostrar) => link.mudar({ ocultos: alternarCampoOculto(valores.ocultos, campo.valor, !mostrar) })} />)}
        </View>

        <EscolhaEmFolha rotulo="Responsável pelas novas" titulo="Responsável padrão" valor={valores.responsavelId}
          aoMudar={(responsavelId) => link.mudar({ responsavelId })}
          opcoes={[{ valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }, ...(responsaveis.dados ?? []).map((r) => ({ valor: r.id, rotulo: r.nome }))]}
          rotuloDoValor={valores.responsavelId ? nomeDoResponsavel ?? (responsaveis.carregando ? 'Carregando…' : 'Membro inativo') : 'Sem responsável'} />
        <Campo rotulo="Texto de apresentação e privacidade (opcional)" valor={valores.texto} aoMudar={(texto) => link.mudar({ texto })} linhas={5}
          maxLength={LIMITES_INSCRICAO.texto}
          ajuda="Aparece no fim da página; com texto, a pessoa marca que leu antes de enviar. Diga como a consultoria usa os dados." />

        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
        <LinhaDeAcoes alinhar="fim">
          <Botao rotulo={link.mudou ? 'Descartar alterações' : 'Fechar'} tipo="fantasma" Icone={link.mudou ? undefined : ChevronUp}
            desabilitado={salvando} aoTocar={() => { link.descartar(); setErro(null); setAberto(false); }} />
          <Botao rotulo="Salvar configuração" tipo="secundario" Icone={Save} carregando={salvando} desabilitado={!link.mudou}
            motivo="Nada mudou desde o último salvar." aoTocar={salvar} />
        </LinhaDeAcoes>
      </View>}
  </Cartao>;
}

const estilos = StyleSheet.create({
  situacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  formulario: { gap: espaco(2), paddingTop: espaco(1) },
  grupo: { gap: espaco(1) },
});
