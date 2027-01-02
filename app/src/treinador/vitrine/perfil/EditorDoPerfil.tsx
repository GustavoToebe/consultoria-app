import { UFS } from '@plataforma/web';
import { router } from 'expo-router';
import { CircleCheck, Copy, ExternalLink, Eye } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import {
  baixarCapaDoPerfil, baixarFotoDoPerfil, excluirPerfilProfissional, meuPerfilProfissional, planosDoPerfilProfissional, previaDoPerfilProfissional,
  publicarPerfilProfissional, removerCapaDoPerfil, removerFotoDoPerfil, salvarPerfilProfissional, trocarCapaDoPerfil, trocarFotoDoPerfil,
  type PerfilProfissional,
} from '../../../api/profissionais';
import { mascaraDeMoeda } from '../../../dominio/formatos';
import { caminhoDoEndereco, linkDoProfissional, oQueFaltaNaPagina, previaAoVivo, type ItemQueFalta } from '../../../dominio/paginaDoProfissional';
import {
  caminhoDoProfissional, corpoDoPerfil, faltaParaPublicar, LIMITES_DO_PERFIL, perfilMudou, rascunhoDoPerfil, situacaoDaConferencia,
  type RascunhoDoPerfil,
} from '../../../dominio/profissionais';
import { useLinkDaPagina } from '../../../publico/profissionais/linkDaPagina';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO } from '../../../tema/tokens';
import { AlvoDeRolagem } from '../../../ui/AlvoDeRolagem';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { CampoDeTelefone } from '../../../ui/CampoDeTelefone';
import { Interruptor } from '../../../ui/Campos';
import { CamposEmLinha } from '../../../ui/CamposEmLinha';
import { Cartao } from '../../../ui/Cartao';
import { ColunasLivres } from '../../../ui/ColunasLivres';
import { errosPorCampo, textoDoErro } from '../../../ui/erros';
import { EscolhaEmFolha } from '../../../ui/EscolhaEmFolha';
import { MensagemErro } from '../../../ui/Estados';
import { Folha } from '../../../ui/Folha';
import { useGuardaDeSaida, useSaidaGuardada } from '../../../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { useRolagem } from '../../../ui/RolagemComTopo';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import { useAlturaDaColunaGrudada } from '../../../ui/useAlturaDaColunaGrudada';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { useCarregar } from '../../../ui/useCarregar';
import { ehConflito } from '../../financeiro/comum';
import { ComAvisoDeTelefone } from './ComAvisoDeTelefone';
import { EnderecoDaPagina } from './EnderecoDaPagina';
import { ImagemDoPerfil } from './ImagemDoPerfil';
import { OfertaDoPerfil } from './OfertaDoPerfil';
import { PreviaDoPerfil } from './PreviaDoPerfil';

export const OPCOES_UF = [{ valor: '', rotulo: 'Não informar' }, ...UFS.map((uf) => ({ valor: uf as string, rotulo: uf as string }))];

const MARCA_VAZIA = { nome: '', corPrimaria: '', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null } as const;

/** Com a área do conteúdo a partir daqui, a prévia fica ao lado do formulário; abaixo, abre numa folha. */
const AREA_COM_PREVIA = 880;
type Bloco = 'IMAGENS' | 'SOBRE' | 'OFERTA' | 'ATENDIMENTO' | 'CONTATO';
const BLOCOS: { chave: Bloco; peso: number }[] = [
  { chave: 'IMAGENS', peso: 5 }, { chave: 'SOBRE', peso: 9 }, { chave: 'OFERTA', peso: 5 }, { chave: 'ATENDIMENTO', peso: 8 }, { chave: 'CONTATO', peso: 5 },
];
/** Onde se resolve cada item que falta. */
const LUGAR_DO_QUE_FALTA: Record<ItemQueFalta, Bloco> = {
  Foto: 'IMAGENS', Apresentação: 'SOBRE', 'O que você recebe': 'OFERTA', Planos: 'ATENDIMENTO',
};

/** O formulário do próprio perfil. O que está gravado vem de `perfil`; o que se digita fica aqui até "Salvar". */
export function EditorDoPerfil({ perfil, definir, aoMudar }: {
  perfil: PerfilProfissional;
  definir: (p: PerfilProfissional) => void;
  /** Gravou algo que a lista da equipe mostra. */
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const { pode, marca } = useSessao();
  const { cores } = useTema();
  const { largura } = useAreaDaTela();
  const { rolarAte } = useRolagem();
  const alturaDaPrevia = useAlturaDaColunaGrudada();
  const [excluindo, setExcluindo] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [r, setR] = useState(() => rascunhoDoPerfil(perfil));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [gravandoImagem, setGravandoImagem] = useState(false);
  const [gravandoEndereco, setGravandoEndereco] = useState(false);
  const [previa, setPrevia] = useState(false);
  const mudou = perfilMudou(r, perfil);
  const salvo = perfil.id !== null;
  const { copiar } = useLinkDaPagina(perfil.codigo ?? '', perfil.nomePublico,
    (c, origem) => linkDoProfissional(c, origem, perfil.endereco));
  // Marca, loja, horários e texto do consentimento só o servidor sabe; sem eles (perfil novo ou falha) a prévia usa o que há aqui.
  const doServidor = useCarregar(salvo ? `previa-do-perfil:${perfil.versao}` : null, () => previaDoPerfilProfissional());
  const listaDePlanos = useCarregar(pode('FINANCEIRO_LER') ? 'planos-do-perfil' : null, () => planosDoPerfilProfissional());
  const planos = listaDePlanos.dados ?? null;
  const aoVivo = previaAoVivo({ previa: doServidor.dados ?? null, marca: marca ?? MARCA_VAZIA, gravado: perfil, rascunho: r, planos });
  const ocupado = salvando || publicando || gravandoImagem || gravandoEndereco;

  const mudar = <K extends keyof RascunhoDoPerfil>(campo: K, valor: RascunhoDoPerfil[K]) => {
    setR((atual) => ({ ...atual, [campo]: valor }));
    setErros((e) => {
      const { [campo === 'preco' ? 'precoMensalCentavos' : campo]: _, ...resto } = e;
      return resto;
    });
  };

  /** Erro de gravação: o conflito recarrega o que vale; o resto vai no campo ou no alto. */
  const falhar = async (e: unknown) => {
    if (ehConflito(e)) {
      avisar('O perfil mudou em outro lugar. Recarregamos para você conferir.', 'neutro');
      try {
        const atual = await meuPerfilProfissional();
        definir(atual);
        setR(rascunhoDoPerfil(atual));
      } catch (falha) {
        setErro(textoDoErro(falha));
      }
      return;
    }
    const porCampo = errosPorCampo(e);
    setErros(porCampo);
    setErro(textoDoErro(e));
  };

  const salvar = async (): Promise<boolean> => {
    setSalvando(true);
    setErro(null);
    setErros({});
    try {
      const gravado = await salvarPerfilProfissional(corpoDoPerfil(r, perfil.versao));
      definir(gravado);
      setR(rascunhoDoPerfil(gravado));
      avisar('Perfil salvo.', 'sucesso');
      aoMudar();
      return true;
    } catch (e) {
      await falhar(e);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  useGuardaDeSaida(mudou, salvar);
  const { confirmar: confirmarSaida } = useSaidaGuardada();

  const publicar = async (publicado: boolean) => {
    setPublicando(true);
    setErro(null);
    try {
      definir(await publicarPerfilProfissional(publicado));
      avisar(publicado ? 'Perfil publicado.' : 'Perfil retirado do ar.', 'sucesso');
      aoMudar();
    } catch (e) {
      await falhar(e);
    } finally {
      setPublicando(false);
    }
  };

  const excluir = async () => {
    setApagando(true);
    setErro(null);
    try {
      await excluirPerfilProfissional();
      const vazio = await meuPerfilProfissional();
      definir(vazio);
      setR(rascunhoDoPerfil(vazio));
      avisar('Perfil excluído.', 'sucesso');
      aoMudar();
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setApagando(false);
      setExcluindo(false);
    }
  };

  const falta = faltaParaPublicar(perfil);
  const caminho = perfil.codigo ? (perfil.endereco ? caminhoDoEndereco(perfil.endereco) : caminhoDoProfissional(perfil.codigo)) : null;
  const texto = (campo: keyof typeof LIMITES_DO_PERFIL, rotulo: string, extra?: { linhas?: number; ajuda?: string }) => (
    <ComAvisoDeTelefone texto={r[campo]}>
      <Campo rotulo={rotulo} valor={r[campo]} aoMudar={(t) => mudar(campo, t)} maxLength={LIMITES_DO_PERFIL[campo]} erro={erros[campo] ?? null} {...extra} />
    </ComAvisoDeTelefone>
  );

  const faltando = oQueFaltaNaPagina(r, perfil.temFoto, planos);
  const aoLado = largura >= AREA_COM_PREVIA;
  const larguraDaPrevia = largura >= 2200 ? 600 : largura >= 1500 ? 500 : 400;
  const larguraDoFormulario = aoLado ? largura - larguraDaPrevia - espaco(3) : largura;
  const colunas = larguraDoFormulario >= 1500 ? 3 : larguraDoFormulario >= 980 ? 2 : 1;
  const imagem = { ocupado, aoOcupar: setGravandoImagem, aoTrocar: (p: PerfilProfissional) => { definir(p); aoMudar(); } };

  const blocos: Record<Bloco, () => ReactNode> = {
    IMAGENS: () => (
      <Cartao titulo="Foto e capa">
        {salvo ? (
          <View style={estilos.imagens}>
            <View style={estilos.imagem}>
              <Texto variante="rotulo" cor={cores.texto}>Foto</Texto>
              <ImagemDoPerfil {...imagem} nome="Foto" chave={`foto-do-perfil:${perfil.fotoAtualizadaEm}`} tem={perfil.temFoto} baixar={baixarFotoDoPerfil}
                trocar={trocarFotoDoPerfil} remover={removerFotoDoPerfil}
                aoRemover={() => { definir({ ...perfil, temFoto: false, fotoAtualizadaEm: null }); aoMudar(); }} />
            </View>
            <View style={estilos.imagem}>
              <Texto variante="rotulo" cor={cores.texto}>Capa (opcional)</Texto>
              <ImagemDoPerfil {...imagem} nome="Capa" chave={`capa-do-perfil:${perfil.capaAtualizadaEm}`} tem={perfil.temCapa} baixar={baixarCapaDoPerfil}
                trocar={trocarCapaDoPerfil} remover={removerCapaDoPerfil}
                aoRemover={() => { definir({ ...perfil, temCapa: false, capaAtualizadaEm: null }); aoMudar(); }} />
              <Texto variante="pequeno">Use uma imagem deitada. Sem capa, a página usa a cor da consultoria.</Texto>
            </View>
          </View>
        ) : <Texto variante="suave">Salve o perfil uma vez para enviar a foto e a capa.</Texto>}
      </Cartao>
    ),
    SOBRE: () => (
      <Cartao titulo="Sobre você">
        {texto('nomePublico', 'Nome que aparece')}
        {texto('apresentacao', 'Apresentação', { linhas: 4 })}
        {texto('formacao', 'Formação', { linhas: 2 })}
        {texto('especialidades', 'Especialidades', { ajuda: 'Separe por vírgula. A busca procura por este texto.' })}
        {texto('avaliacaoInicial', 'Avaliação inicial', { ajuda: 'Como é o primeiro contato, se houver.' })}
      </Cartao>
    ),
    OFERTA: () => (
      <Cartao titulo="O que você recebe">
        <OfertaDoPerfil itens={r.oferta} aoMudar={(oferta) => mudar('oferta', oferta)} erro={erros.oferta} />
      </Cartao>
    ),
    ATENDIMENTO: () => (
      <Cartao titulo="Atendimento e preço">
        <Interruptor rotulo="Atendo online" valor={r.atendeOnline} aoMudar={(v) => mudar('atendeOnline', v)} />
        {erros.atendeOnline ? <MensagemErro texto={erros.atendeOnline} /> : null}
        <Interruptor rotulo="Atendo presencialmente" valor={r.atendePresencial} aoMudar={(v) => mudar('atendePresencial', v)} />
        <CamposEmLinha minimo={180}>
          {texto('cidade', 'Cidade')}
          <EscolhaEmFolha<string> rotulo="Estado" titulo="Escolha o estado" valor={r.uf ?? ''} opcoes={OPCOES_UF}
            aoMudar={(uf) => mudar('uf', uf || null)} rotuloEmCima />
          <Campo rotulo="Preço por mês, a partir de" valor={r.preco} numerico keyboardType="decimal-pad" inputMode="decimal"
            aoMudar={(t) => mudar('preco', mascaraDeMoeda(r.preco, t))} erro={erros.precoMensalCentavos ?? null} />
        </CamposEmLinha>
        {erros.uf ? <MensagemErro texto={erros.uf} /> : null}
        {pode('FINANCEIRO_LER') || perfil.mostrarPlanos ? (
          <Interruptor rotulo="Mostrar os planos da consultoria" valor={r.mostrarPlanos} aoMudar={(v) => mudar('mostrarPlanos', v)}
            ajuda="Os planos ativos da inscrição. O preço só aparece se o formulário de inscrição padrão mostrar preço." />
        ) : null}
        {r.mostrarPlanos && planos?.length ? (
          <EscolhaEmFolha<string> rotulo="Plano em destaque" titulo="Escolha o plano em destaque" valor={r.planoDestacadoId ?? ''}
            opcoes={[{ valor: '', rotulo: 'Nenhum' }, ...planos.map((p) => ({ valor: p.id, rotulo: p.nome }))]}
            aoMudar={(id) => mudar('planoDestacadoId', id || null)} rotuloEmCima />
        ) : null}
        {erros.planoDestacadoId ? <MensagemErro texto={erros.planoDestacadoId} /> : null}
        {r.mostrarPlanos && planos?.length === 0 ? <Texto variante="pequeno">Nenhum plano ativo na inscrição da consultoria.</Texto> : null}
        {listaDePlanos.erro ? <MensagemErro texto="Não foi possível carregar os planos." tentarDeNovo={listaDePlanos.recarregar} /> : null}
      </Cartao>
    ),
    CONTATO: () => (
      <Cartao titulo="Contato e registro">
        <CampoDeTelefone rotulo="WhatsApp para contato" valor={r.whatsapp} aoMudar={(t) => mudar('whatsapp', t)} erro={erros.whatsapp ?? null}
          ajuda="Só aparece para quem autorizar o envio dos próprios dados." />
        {texto('registroProfissional', 'Registro profissional', { ajuda: 'Ex.: número do conselho, quando a profissão pedir.' })}
        <Texto variante="pequeno">{situacaoDaConferencia(perfil)}</Texto>
        {perfil.verificacao && (r.nomePublico !== perfil.nomePublico || r.registroProfissional !== (perfil.registroProfissional ?? '')) ? (
          <Texto variante="pequeno">Trocar o nome ou o registro apaga a conferência.</Texto>
        ) : null}
      </Cartao>
    ),
  };

  const formulario = (
    <View style={estilos.blocos}>
      <Cartao titulo="Situação">
        <View style={estilos.linha}>
          <Selo texto={perfil.publicado ? 'Publicado' : 'Fora do ar'} tipo={perfil.publicado ? 'sucesso' : 'neutro'} />
          <Texto variante="suave" style={estilos.cresce}>
            {perfil.publicado ? 'Qualquer pessoa encontra você na busca de profissionais.' : 'Ninguém vê o seu perfil.'}
          </Texto>
        </View>
        {faltando.length ? (
          <View role="group" aria-label="Falta na sua página" style={estilos.falta}>
            <Texto variante="rotulo" cor={cores.texto}>Falta na sua página</Texto>
            <View style={estilos.linha}>
              {faltando.map((item) => (
                <Botao key={item} rotulo={item} rotuloAcessivel={`${item}: ir para o campo`} tipo="secundario" tamanho="pequeno"
                  aoTocar={() => rolarAte([LUGAR_DO_QUE_FALTA[item]])} />
              ))}
            </View>
          </View>
        ) : (
          <View style={estilos.linha}>
            <CircleCheck size={18} color={cores.textoSuave} aria-hidden />
            <Texto style={estilos.cresce}>Sua página tem foto, apresentação, o que o aluno recebe e planos.</Texto>
          </View>
        )}
        <LinhaDeAcoes>
          {perfil.publicado ? (
            <Botao rotulo="Retirar do ar" tipo="perigoTexto" carregando={publicando} desabilitado={salvando || gravandoEndereco} aoTocar={() => void publicar(false)} />
          ) : (
            <Botao rotulo="Publicar perfil" carregando={publicando} desabilitado={!!falta || mudou || salvando || gravandoEndereco}
              motivo={gravandoEndereco ? SALVANDO_O_ENDERECO : falta ?? 'Salve as alterações antes de publicar.'} aoTocar={() => void publicar(true)} />
          )}
          {aoLado ? null : <Botao rotulo="Ver prévia" tipo="secundario" Icone={Eye} aoTocar={() => setPrevia(true)} />}
          <Botao rotulo="Ver minha página" tipo="secundario" Icone={ExternalLink} desabilitado={!perfil.publicado || !caminho} motivo="Publique para abrir."
            aoTocar={() => confirmarSaida(() => router.push(caminho as never))} />
          <Botao rotulo="Copiar link" tipo="secundario" Icone={Copy} desabilitado={!perfil.publicado || !caminho} motivo="Publique para copiar."
            aoTocar={() => void copiar()} />
        </LinhaDeAcoes>
      </Cartao>

      {/* Só o endereço da resposta: com a `versao` dela, o rascunho daqui passaria por cima do que outra aba salvou. */}
      <EnderecoDaPagina key={perfil.id} perfil={perfil} ocupado={ocupado} aoOcupar={setGravandoEndereco}
        aoSalvar={(endereco) => definir({ ...perfil, endereco })} />

      {erro ? <MensagemErro texto={erro} /> : null}

      <ColunasLivres itens={BLOCOS} chave={(b) => b.chave} peso={(b) => b.peso} colunas={colunas} vao={espaco(2)}>
        {(b) => <AlvoDeRolagem chave={b.chave}>{blocos[b.chave]()}</AlvoDeRolagem>}
      </ColunasLivres>

      <LinhaDeAcoes alinhar="fim">
        {salvo ? <Botao rotulo="Excluir perfil" tipo="perigoTexto" desabilitado={ocupado} aoTocar={() => setExcluindo(true)} /> : null}
        <Botao rotulo="Salvar perfil" carregando={salvando} desabilitado={(salvo && !mudou) || publicando || gravandoEndereco} motivo={gravandoEndereco ? SALVANDO_O_ENDERECO : 'Nada mudou.'}
          aoTocar={() => void salvar()} />
      </LinhaDeAcoes>
    </View>
  );

  return (
    <View style={aoLado ? estilos.lado : null}>
      <View style={aoLado ? estilos.formulario : null}>{formulario}</View>
      {aoLado ? (
        <View style={[SEM_ALTURA_PROPRIA, { width: larguraDaPrevia }]}>
          <View role="region" aria-label="Prévia da página" {...({ dataSet: { colunaQueGruda: 'sim', rolagemFina: 'tema' } } as object)}
            style={[estilos.previa, grudada(alturaDaPrevia), { backgroundColor: cores.fundo, borderColor: cores.divisor }]}>
            <View>
              <Texto variante="bloco" nivel={2}>Prévia da página</Texto>
              <Texto variante="pequeno">{TEXTO_DA_PREVIA}</Texto>
            </View>
            <PreviaDoPerfil perfil={aoVivo} />
          </View>
        </View>
      ) : null}
      {previa && !aoLado ? (
        <Folha visivel titulo="Prévia da página" subtitulo={TEXTO_DA_PREVIA} aoFechar={() => setPrevia(false)} largura={LARGURA_FOLHA_LARGA}>
          <PreviaDoPerfil perfil={aoVivo} />
        </Folha>
      ) : null}
      <PainelConfirmacao visivel={excluindo} titulo="Excluir o perfil?" perigo carregando={apagando}
        mensagem="Os dados, a foto e a capa são apagados e a página pública deixa de abrir." rotuloConfirmar="Excluir perfil"
        aoConfirmar={() => void excluir()} aoCancelar={() => setExcluindo(false)} />
    </View>
  );
}

const SALVANDO_O_ENDERECO = 'Salvando o endereço.';
const TEXTO_DA_PREVIA = 'Com o que está no formulário agora, mesmo sem salvar.';
/** `sticky`, `contain` e `min()` existem no react-native-web (CSS), mas não no tipo do React Native. */
const grudada = (altura: number) =>
  ({ position: 'sticky', top: espaco(2), overflowY: 'auto', maxHeight: `min(${altura}px, 100%)` }) as unknown as ViewStyle;
/** A prévia nunca passa da base do formulário (21:9): a altura da linha é só a dele, e ela rola por dentro. */
const SEM_ALTURA_PROPRIA = { alignSelf: 'stretch', flexShrink: 0, contain: 'size' } as unknown as ViewStyle;

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  formulario: { flex: 1, minWidth: 0 },
  previa: { gap: espaco(2), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  falta: { gap: espaco(0.5) },
  imagens: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3) },
  imagem: { gap: espaco(1), flexShrink: 1, maxWidth: 240 },
  cresce: { flexShrink: 1 },
});
