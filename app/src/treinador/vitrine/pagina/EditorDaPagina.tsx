import { router } from 'expo-router';
import { Copy, ExternalLink } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  baixarCapaDaPagina, paginaDaEquipe, publicarPaginaDaEquipe, removerCapaDaPagina, salvarPaginaDaEquipe, trocarCapaDaPagina, type PaginaDaEquipe,
  type SecaoDaPagina,
} from '../../../api/paginaDaConsultoria';
import {
  caminhoDaConsultoria, corpoDaPagina, erroDoAno, faltaParaPublicarPagina, LIMITES_DA_PAGINA, linkDaConsultoria, moverNaLista, paginaMudou,
  rascunhoDaPagina, rotuloDaSecao, SECOES, type RascunhoDaPagina,
} from '../../../dominio/paginaDaConsultoria';
import { useLinkDaPagina } from '../../../publico/profissionais/linkDaPagina';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { Interruptor } from '../../../ui/Campos';
import { CamposEmLinha } from '../../../ui/CamposEmLinha';
import { Cartao } from '../../../ui/Cartao';
import { ColunasLivres } from '../../../ui/ColunasLivres';
import { errosPorCampo, textoDoErro } from '../../../ui/erros';
import { EscolhaEmFolha } from '../../../ui/EscolhaEmFolha';
import { MensagemErro } from '../../../ui/Estados';
import { useGuardaDeSaida, useSaidaGuardada } from '../../../ui/GuardaDeSaida';
import { ImagemProtegida } from '../../../ui/ImagemProtegida';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import { ehConflito } from '../../financeiro/comum';
import { ComAvisoDeTelefone } from '../perfil/ComAvisoDeTelefone';
import { OPCOES_UF } from '../perfil/EditorDoPerfil';
import { ImagemDoPerfil } from '../perfil/ImagemDoPerfil';
import { BotoesDeMover } from './BotoesDeMover';

/** Dois blocos lado a lado a partir daqui, como no perfil profissional. */
const AREA_DE_DUAS_COLUNAS = 980;
type Bloco = 'SOBRE' | 'ATENDIMENTO' | 'SECOES' | 'CAPA';
const BLOCOS: { chave: Bloco; peso: number }[] = [
  { chave: 'SOBRE', peso: 7 }, { chave: 'ATENDIMENTO', peso: 8 }, { chave: 'SECOES', peso: 7 }, { chave: 'CAPA', peso: 5 },
];

/** Os dados da página. O que está gravado vem de `pagina`; o que se digita fica aqui até "Salvar página". A capa grava na hora. */
export function EditorDaPagina({ pagina, definir, podeAlterar }: { pagina: PaginaDaEquipe; definir: (p: PaginaDaEquipe) => void; podeAlterar: boolean }) {
  const { avisar } = useAviso();
  const { pode, marca } = useSessao();
  const { cores } = useTema();
  const { largura } = useAreaDaTela();
  const [r, setR] = useState(() => rascunhoDaPagina(pagina));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [gravandoCapa, setGravandoCapa] = useState(false);
  const mudou = paginaMudou(r, pagina);
  const { copiar } = useLinkDaPagina(pagina.codigo ?? '', marca?.nome ?? '', linkDaConsultoria);

  const mudar = (parte: Partial<RascunhoDaPagina>) => {
    setR((atual) => ({ ...atual, ...parte }));
    setErros((atual) => Object.fromEntries(Object.entries(atual).filter(([campo]) => !(campo in parte))));
  };
  /** O conflito recarrega o que vale; o resto vai no campo e, sempre, no alto. */
  const falhar = async (e: unknown) => {
    if (!ehConflito(e)) {
      setErros(errosPorCampo(e));
      setErro(textoDoErro(e));
      return;
    }
    avisar('A página mudou em outro lugar. Recarregamos para você conferir.', 'neutro');
    try {
      const atual = await paginaDaEquipe();
      definir(atual);
      setR(rascunhoDaPagina(atual));
    } catch (falha) {
      setErro(textoDoErro(falha));
    }
  };
  const salvar = async (): Promise<boolean> => {
    const doAno = erroDoAno(r.atendeDesde, new Date().getFullYear());
    if (doAno) { setErros({ atendeDesde: doAno }); return false; }
    setSalvando(true);
    setErro(null);
    setErros({});
    try {
      const gravada = await salvarPaginaDaEquipe(corpoDaPagina(r, pagina.versao));
      definir(gravada);
      setR(rascunhoDaPagina(gravada));
      avisar('Página salva.', 'sucesso');
      return true;
    } catch (e) {
      await falhar(e);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  useGuardaDeSaida(mudou, salvar, { nome: 'Página da consultoria' });
  const { confirmar: confirmarSaida } = useSaidaGuardada();

  const publicar = async (publicada: boolean) => {
    setPublicando(true);
    setErro(null);
    try {
      definir(await publicarPaginaDaEquipe(publicada));
      avisar(publicada ? 'Página publicada.' : 'Página retirada do ar.', 'sucesso');
    } catch (e) {
      await falhar(e);
    } finally {
      setPublicando(false);
    }
  };

  const falta = faltaParaPublicarPagina(pagina);
  const caminho = pagina.publicada && pagina.codigo ? caminhoDaConsultoria(pagina.codigo) : null;
  const texto = (campo: keyof typeof LIMITES_DA_PAGINA, rotulo: string, extra?: { linhas?: number; ajuda?: string }) => (
    <ComAvisoDeTelefone texto={r[campo]}>
      <Campo rotulo={rotulo} valor={r[campo]} aoMudar={(t) => mudar({ [campo]: t })} maxLength={LIMITES_DA_PAGINA[campo]} erro={erros[campo] ?? null} {...extra} />
    </ComAvisoDeTelefone>
  );
  const ligarSecao = (secao: SecaoDaPagina, ligada: boolean) =>
    mudar({ secoes: ligada ? [...r.secoes, secao] : r.secoes.filter((s) => s !== secao) });
  // As que aparecem primeiro, na ordem delas; as desligadas no fim.
  const secoes = [...r.secoes, ...SECOES.map((s) => s.valor).filter((s) => !r.secoes.includes(s))];

  const blocos: Record<Bloco, React.ReactNode> = {
    SOBRE: (
      <Cartao titulo="Sobre a consultoria">
        {texto('apresentacao', 'Apresentação', { linhas: 5 })}
        {texto('especialidades', 'Especialidades', { ajuda: 'Separe por vírgula. A busca procura por este texto.' })}
        <Campo rotulo="Atende desde (ano)" valor={r.atendeDesde} numerico keyboardType="number-pad" inputMode="numeric" maxLength={4}
          aoMudar={(t) => mudar({ atendeDesde: t.replace(/\D/g, '') })} erro={erros.atendeDesde ?? null} />
      </Cartao>
    ),
    ATENDIMENTO: (
      <Cartao titulo="Atendimento e números">
        <Interruptor rotulo="Atendemos online" valor={r.atendeOnline} aoMudar={(v) => mudar({ atendeOnline: v })} />
        {erros.atendeOnline ? <MensagemErro texto={erros.atendeOnline} /> : null}
        <Interruptor rotulo="Atendemos presencialmente" valor={r.atendePresencial} aoMudar={(v) => mudar({ atendePresencial: v })} />
        <CamposEmLinha minimo={180}>
          {texto('cidade', 'Cidade')}
          <EscolhaEmFolha<string> rotulo="Estado" titulo="Escolha o estado" valor={r.uf ?? ''} opcoes={OPCOES_UF}
            aoMudar={(uf) => mudar({ uf: uf || null })} rotuloEmCima />
        </CamposEmLinha>
        {erros.uf ? <MensagemErro texto={erros.uf} /> : null}
        <Interruptor rotulo="Mostrar a quantidade de alunos" valor={r.mostrarAlunos} aoMudar={(v) => mudar({ mostrarAlunos: v })}
          ajuda="A partir de 10, aparece arredondada para baixo: 37 alunos viram 30+." />
        {pode('FINANCEIRO_LER') ? (
          <Interruptor rotulo="Mostrar o preço" valor={r.mostrarPreco} aoMudar={(v) => mudar({ mostrarPreco: v })}
            ajuda="O menor preço por mês entre os planos da inscrição. Só aparece se o formulário de inscrição padrão mostrar preço." />
        ) : null}
      </Cartao>
    ),
    SECOES: (
      <Cartao titulo="Seções e ordem">
        <Texto variante="suave">Uma seção ligada só aparece quando tem conteúdo.</Texto>
        <View role="list" style={estilos.lista}>
          {secoes.map((s) => {
            const indice = r.secoes.indexOf(s);
            return (
              <View key={s} role="listitem" style={estilos.secao}>
                <View style={estilos.cresce}>
                  <Interruptor rotulo={rotuloDaSecao(s)} valor={indice >= 0} aoMudar={(v) => ligarSecao(s, v)} />
                </View>
                {indice >= 0 ? (
                  <BotoesDeMover nome={rotuloDaSecao(s)} indice={indice} total={r.secoes.length}
                    aoMover={(sentido) => mudar({ secoes: moverNaLista(r.secoes, indice, sentido) })} />
                ) : <View style={estilos.semBotoes} />}
              </View>
            );
          })}
        </View>
        {erros.secoes ? <MensagemErro texto={erros.secoes} /> : null}
      </Cartao>
    ),
    CAPA: (
      <Cartao titulo="Capa (opcional)">
        {pagina.versao === null ? <Texto variante="suave">Salve a página uma vez para enviar a capa.</Texto> : (
          <>
            <ImagemDoPerfil nome="Capa" dono="da página" chave={`capa-da-pagina:${pagina.capaAtualizadaEm}`} tem={pagina.temCapa} baixar={baixarCapaDaPagina}
              trocar={trocarCapaDaPagina} remover={removerCapaDaPagina} aoTrocar={definir} aoOcupar={setGravandoCapa}
              ocupado={salvando || publicando || gravandoCapa} aoRemover={() => definir({ ...pagina, temCapa: false, capaAtualizadaEm: null })} />
            <Texto variante="pequeno">Use uma imagem deitada. Sem capa, a página usa a cor da consultoria.</Texto>
          </>
        )}
      </Cartao>
    ),
  };

  const situacao = (
    <Cartao titulo="Situação">
      <View style={estilos.situacao}>
        <Selo texto={pagina.publicada ? 'Publicada' : 'Fora do ar'} tipo={pagina.publicada ? 'sucesso' : 'neutro'} />
        <Texto variante="suave" style={estilos.encolhe}>
          {pagina.publicada ? 'Qualquer pessoa encontra a sua consultoria na busca.' : 'Ninguém vê a página da consultoria.'}
        </Texto>
      </View>
      <LinhaDeAcoes>
        {!podeAlterar ? null : pagina.publicada ? (
          <Botao rotulo="Retirar do ar" tipo="perigoTexto" carregando={publicando} desabilitado={salvando} aoTocar={() => void publicar(false)} />
        ) : (
          <Botao rotulo="Publicar página" carregando={publicando} desabilitado={!!falta || mudou || salvando}
            motivo={mudou ? 'Salve as alterações antes de publicar.' : falta ?? undefined} aoTocar={() => void publicar(true)} />
        )}
        <Botao rotulo="Ver página" tipo="secundario" Icone={ExternalLink} desabilitado={!caminho} motivo="Publique para abrir."
          aoTocar={() => { if (caminho) confirmarSaida(() => router.push(caminho)); }} />
        <Botao rotulo="Copiar link" tipo="secundario" Icone={Copy} desabilitado={!caminho} motivo="Publique para copiar." aoTocar={() => void copiar()} />
      </LinhaDeAcoes>
    </Cartao>
  );

  // Só ver: o que está na página, sem formulário apagado.
  if (!podeAlterar) {
    return (
      <View style={estilos.blocos}>
        {situacao}
        <Cartao titulo="Sobre a consultoria">
          {pagina.temCapa ? <ImagemProtegida chave={`capa-da-pagina:${pagina.capaAtualizadaEm}`} carregar={baixarCapaDaPagina} descricao="Capa da página" tamanho={160} /> : null}
          <Texto>{pagina.apresentacao ?? 'Sem apresentação.'}</Texto>
          {pagina.especialidades ? <Texto variante="suave">{pagina.especialidades}</Texto> : null}
          <Texto variante="pequeno">Seu perfil de acesso só permite ver. Peça a um administrador da consultoria para mudar a página.</Texto>
        </Cartao>
      </View>
    );
  }
  return (
    <View style={estilos.blocos}>
      {situacao}
      {erro ? <MensagemErro texto={erro} /> : null}
      <ColunasLivres itens={BLOCOS} chave={(b) => b.chave} peso={(b) => b.peso} colunas={largura >= AREA_DE_DUAS_COLUNAS ? 2 : 1} vao={espaco(2)}>
        {(b) => blocos[b.chave]}
      </ColunasLivres>
      <View style={[estilos.salvar, { borderColor: cores.divisor }]}>
        <LinhaDeAcoes alinhar="fim">
          <Botao rotulo="Salvar página" carregando={salvando}
            desabilitado={(pagina.versao !== null && !mudou) || publicando || gravandoCapa} motivo={gravandoCapa ? 'Aguarde a capa.' : 'Nada mudou.'}
            aoTocar={() => void salvar()} />
        </LinhaDeAcoes>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  blocos: { gap: espaco(2) },
  lista: { gap: espaco(1) },
  secao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 44 },
  // O lugar dos dois botões: ligar e desligar não move o interruptor.
  semBotoes: { width: 88 },
  cresce: { flex: 1, minWidth: 0 },
  encolhe: { flexShrink: 1 },
  situacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  salvar: { borderBottomWidth: 1, paddingBottom: espaco(2) },
});
