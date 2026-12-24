import { Check, Pencil, Save } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { OfertaDoLink as Oferta, OfertaPublica, PlanoDaPagina } from '../../api/inscricoesTipos';
import { listarPlanosComerciais, listarReceitas, ofertaDoLink, opcoesDeQuestionario, salvarOfertaDoLink } from '../../api/rotas';
import { dataDaTela, dataParaTela, plural } from '../../dominio/formatos';
import { apareceNaInscricao } from '../../dominio/planosDaInscricao';
import { linhasDaOferta } from '../../dominio/prazoDeAcesso';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData, Interruptor } from '../../ui/Campos';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/**
 * "Oferta do link" no editor da Inscrição (V248): plano, teste, treino, anamnese, validade e limite de quem entra por este
 * link, com o resumo do que a pessoa vê. Cada salvar vale na hora e não muda quem já se inscreveu.
 */
export function OfertaDoLink({ id, editavel }: { id: string; editavel: boolean }) {
  const { pode, pagamentosHabilitados } = useSessao();
  const ler = pode('INSCRICAO_LER');
  const podeAlterar = editavel && pode('INSCRICAO_ALTERAR');
  const oferta = useCarregar(ler ? `oferta-do-link:${id}` : null, () => ofertaDoLink(id));
  const lerPlanos = ler && pagamentosHabilitados && pode('FINANCEIRO_LER');
  const planos = useCarregar(lerPlanos ? 'planos-da-oferta' : null, () => listarPlanosComerciais(false));
  const [editando, setEditando] = useState(false);

  if (!ler) return null;
  const titulo = 'Oferta do link';
  const descricao = 'O que recebe quem entra por este link. Vale na hora e não muda quem já se inscreveu.';
  if (oferta.erro) {
    return <Cartao titulo={titulo}><MensagemErro texto={textoDoErro(oferta.erro)} erro={oferta.erro} tentarDeNovo={oferta.recarregar} /></Cartao>;
  }
  if (!oferta.dados) return <Cartao titulo={titulo} descricao={descricao}><Esqueleto texto="Carregando a oferta do link" cartoes={1} /></Cartao>;
  const o = oferta.dados;
  const disponiveis: PlanoDaPagina[] = (planos.dados ?? []).filter(apareceNaInscricao)
    .map((p) => ({ id: p.id, nome: p.nome, periodicidade: p.periodicidade, valorCentavos: p.valorCentavos }));

  return (
    <Cartao titulo={titulo} descricao={descricao}>
      <View style={estilos.bloco}>
        <View style={estilos.situacao}>
          <Selo texto={o.ativa ? 'Oferta ativa' : 'Sem oferta'} tipo={o.ativa ? 'sucesso' : 'neutro'} />
          {o.entradas > 0 ? <Texto variante="pequeno">{`${plural(o.entradas, 'inscrição', 'inscrições')} por oferta`}</Texto> : null}
        </View>
        {editando ? (
          <FormDaOferta id={id} oferta={o} planos={lerPlanos ? disponiveis : null}
            aoFechar={() => setEditando(false)}
            aoSalvar={(nova) => { oferta.definir(nova); setEditando(false); }}
            aoConflitar={() => { setEditando(false); oferta.recarregar(); }} />
        ) : (
          <>
            {o.ativa ? <Previa oferta={publicaDe(o, disponiveis)} limite={o.limiteEntradas} /> : null}
            {o.ativa && o.modeloDesatualizado
              ? <Texto variante="suave">O modelo mudou depois de aprovado. A oferta segue com a cópia anterior.</Texto> : null}
            {podeAlterar ? (
              <LinhaDeAcoes>
                <Botao rotulo={o.ativa ? 'Editar oferta' : 'Criar oferta'} tipo="secundario" Icone={Pencil} aoTocar={() => setEditando(true)} />
              </LinhaDeAcoes>
            ) : null}
          </>
        )}
      </View>
    </Cartao>
  );
}

/** A oferta gravada no formato da página pública (sem o plano quando a pessoa não vê o Financeiro). */
function publicaDe(o: Oferta, planos: readonly PlanoDaPagina[]): OfertaPublica {
  return {
    categoria: o.categoria, descricao: o.descricao, diasDeTeste: o.diasDeTeste, validaAte: o.validaAte,
    plano: planos.find((p) => p.id === o.planoComercialId) ?? null,
    temTreino: !!o.modeloReceitaId, temAnamnese: !!o.anamneseQuestionarioId,
  };
}

function Previa({ oferta, limite }: { oferta: OfertaPublica; limite?: number | null }) {
  const linhas = linhasDaOferta(oferta);
  return (
    <View style={estilos.grupo}>
      <Texto variante="secao">O que a pessoa vê</Texto>
      {oferta.categoria ? <Texto variante="rotulo">{oferta.categoria}</Texto> : null}
      {oferta.descricao ? <Texto variante="suave">{oferta.descricao}</Texto> : null}
      {linhas.length ? <ListaComIcones itens={linhas.map((texto) => ({ icone: Check, texto }))} />
        : <Texto variante="suave">Só o formulário de inscrição.</Texto>}
      {limite ? <Texto variante="pequeno">{`O link fecha depois de ${plural(limite, 'inscrição', 'inscrições')}.`}</Texto> : null}
    </View>
  );
}

const soDigitos = (t: string) => t.replace(/\D/g, '');

// shortcut: sem guarda de saída (o editor já tem a dele, e duas fariam duas entradas no histórico); pôr se alguém perder o digitado.
function FormDaOferta({ id, oferta: o, planos, aoFechar, aoSalvar, aoConflitar }: {
  id: string;
  oferta: Oferta;
  /** `null` = sem acesso ao Financeiro: o plano gravado continua. */
  planos: readonly PlanoDaPagina[] | null;
  aoFechar: () => void;
  aoSalvar: (nova: Oferta) => void;
  aoConflitar: () => void;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const escolheModelo = pode('MODELO_LER') && pode('TREINO_ALTERAR');
  const modelos = useCarregar(escolheModelo ? 'oferta:modelos' : null, () => listarReceitas('PLANO_TREINO'));
  const anamneses = useCarregar(pode('ANAMNESE_LER') ? 'aceite:anamneses' : null, () => opcoesDeQuestionario('ANAMNESE'));

  const [planoId, setPlano] = useState(o.planoComercialId ?? '');
  const [categoria, setCategoria] = useState(o.categoria ?? '');
  const [descricao, setDescricao] = useState(o.descricao ?? '');
  const [dias, setDias] = useState(o.diasDeTeste ? String(o.diasDeTeste) : '');
  const [modeloId, setModelo] = useState(o.modeloReceitaId ?? '');
  const [atualizarModelo, setAtualizarModelo] = useState(false);
  const [publicar, setPublicar] = useState(o.publicarModelo);
  const [anamneseId, setAnamnese] = useState(o.anamneseQuestionarioId ?? '');
  const [validade, setValidade] = useState(o.validaAte ? dataParaTela(o.validaAte) : '');
  const [limite, setLimite] = useState(o.limiteEntradas ? String(o.limiteEntradas) : '');
  const [salvando, setSalvando] = useState<'salvar' | 'tirar' | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  const porCampo = errosPorCampo(erro);
  const validaAte = dataDaTela(validade);
  const mesmoModelo = modeloId === (o.modeloReceitaId ?? '');
  const podePublicar = pode('TREINO_PUBLICAR');
  // Sem a permissão, só continua publicando a cópia que já publicava (a API recusa o resto com 403).
  const publicarNoEnvio = !!modeloId && (podePublicar ? publicar : o.publicarModelo && mesmoModelo && !atualizarModelo);
  const nomeDoModelo = (modelos.dados ?? []).find((m) => m.id === modeloId)?.nome ?? (mesmoModelo ? o.modeloNome : null);

  const gravar = (ativa: boolean) => {
    setSalvando(ativa ? 'salvar' : 'tirar');
    setErro(null);
    salvarOfertaDoLink(id, {
      versao: o.versao, ativa, planoComercialId: planoId || null, categoria: categoria.trim() || null,
      descricao: descricao.trim() || null, diasDeTeste: dias ? Number(dias) : null, modeloReceitaId: modeloId || null,
      atualizarModelo, publicarModelo: publicarNoEnvio, anamneseQuestionarioId: anamneseId || null,
      validaAte: validaAte ?? null, limiteEntradas: limite ? Number(limite) : null,
    }).then(
      (nova) => { avisar(ativa ? 'Oferta salva.' : 'Oferta tirada do link.', 'sucesso'); aoSalvar(nova); },
      (e: unknown) => {
        setSalvando(null);
        if (codigoApi(e) === 'CONFLITO_EDICAO') {
          avisar('A oferta foi alterada em outro lugar. Recarregamos para você conferir.', 'neutro');
          aoConflitar();
          return;
        }
        setErro(e);
      },
    );
  };

  const planoEscolhido = planos?.find((p) => p.id === planoId) ?? null;
  return (
    <View style={estilos.formulario}>
      {planos ? (
        <EscolhaEmFolha rotulo="Plano" titulo="Plano da oferta" valor={planoId} aoMudar={setPlano}
          opcoes={[{ valor: '', rotulo: 'Sem plano fixo' }, ...planos.map((p) => ({ valor: p.id, rotulo: p.nome }))]}
          rotuloDoValor={planoId ? planoEscolhido?.nome ?? 'Plano fora da inscrição' : 'Sem plano fixo'} />
      ) : (
        <CampoLeitura rotulo="Plano" valor={o.planoComercialId ? 'Plano fixo (só quem vê o Financeiro troca)' : 'Sem plano fixo'} />
      )}
      {porCampo.planoComercialId ? <MensagemErro texto={porCampo.planoComercialId} /> : null}
      <Campo rotulo="Categoria (opcional)" valor={categoria} aoMudar={setCategoria} maxLength={60} placeholder="Ex.: Consultoria on-line" />
      <Campo rotulo="Descrição (opcional)" valor={descricao} aoMudar={setDescricao} linhas={3} maxLength={500} />
      <Campo rotulo="Dias de teste (opcional)" valor={dias} aoMudar={(t) => setDias(soDigitos(t))} keyboardType="number-pad" inputMode="numeric"
        maxLength={2} erro={porCampo.diasDeTeste} ajuda="De 1 a 90, contando o dia da aprovação. Vencido o teste, nada é devido." />
      {escolheModelo ? (
        <EscolhaEmFolha rotulo="Modelo de treino" titulo="Modelo de treino da oferta" valor={modeloId}
          aoMudar={(v) => { setModelo(v); setAtualizarModelo(false); }}
          opcoes={[{ valor: '', rotulo: 'Sem treino' }, ...(modelos.dados ?? []).map((m) => ({ valor: m.id, rotulo: m.nome }))]}
          rotuloDoValor={modeloId ? nomeDoModelo ?? 'Carregando…' : 'Sem treino'} />
      ) : (
        <CampoLeitura rotulo="Modelo de treino" valor={o.modeloNome ?? 'Sem treino'} />
      )}
      {porCampo.modeloReceitaId ? <MensagemErro texto={porCampo.modeloReceitaId} /> : null}
      {escolheModelo && modeloId && mesmoModelo && o.modeloDesatualizado ? (
        <Interruptor rotulo="Usar a versão atual do modelo" valor={atualizarModelo} aoMudar={setAtualizarModelo}
          ajuda="Desligado, a oferta segue com a cópia aprovada antes." />
      ) : null}
      {escolheModelo && modeloId ? (
        podePublicar ? (
          <Interruptor rotulo="Publicar o treino ao aprovar" valor={publicar} aoMudar={setPublicar}
            ajuda="Ligado, o aluno já vê o treino quando for aprovado. Desligado, fica em rascunho até você publicar." />
        ) : (
          <Texto variante="suave">{publicarNoEnvio ? 'O treino é publicado para o aluno na aprovação.'
            : 'O treino fica em rascunho na aprovação: publicar sozinho exige a permissão de publicar treino.'}</Texto>
        )
      ) : null}
      {porCampo.publicarModelo ? <MensagemErro texto={porCampo.publicarModelo} /> : null}
      {anamneses.dados ? (
        <EscolhaEmFolha rotulo="Anamnese" titulo="Anamnese da oferta" valor={anamneseId} aoMudar={setAnamnese}
          opcoes={[{ valor: '', rotulo: 'A padrão, na aprovação' }, ...anamneses.dados.map((a) => ({ valor: a.id, rotulo: a.nome }))]}
          rotuloDoValor={anamneseId ? anamneses.dados.find((a) => a.id === anamneseId)?.nome ?? 'Anamnese indisponível' : 'A padrão, na aprovação'} />
      ) : null}
      <CampoData rotulo="Inscrições até (opcional)" valor={validade} aoMudar={setValidade} erro={porCampo.validaAte} />
      <Campo rotulo="Limite de inscrições (opcional)" valor={limite} aoMudar={(t) => setLimite(soDigitos(t))} keyboardType="number-pad"
        inputMode="numeric" maxLength={5} erro={porCampo.limiteEntradas} />

      <Previa limite={limite ? Number(limite) : null} oferta={{
        categoria: categoria.trim() || null, descricao: descricao.trim() || null, diasDeTeste: Number(dias) || null,
        validaAte: validaAte ?? null, plano: planoEscolhido, temTreino: !!modeloId, temAnamnese: !!anamneseId,
      }} />

      {erro && Object.keys(porCampo).length === 0 ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      <LinhaDeAcoes alinhar="fim">
        <Botao rotulo="Cancelar" tipo="fantasma" desabilitado={salvando !== null} aoTocar={aoFechar} />
        {o.ativa ? <Botao rotulo="Tirar a oferta" tipo="secundario" carregando={salvando === 'tirar'} desabilitado={salvando !== null} aoTocar={() => gravar(false)} /> : null}
        <Botao rotulo="Salvar oferta" tipo="secundario" Icone={Save} carregando={salvando === 'salvar'}
          desabilitado={salvando !== null || validaAte === undefined} motivo="Confira a data." aoTocar={() => gravar(true)} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  situacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  formulario: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
});
