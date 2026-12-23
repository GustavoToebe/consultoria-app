import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Switch } from '../../../components/ui/switch';
import { coresDoDestaque, definir, PALETA_DE_DESTAQUE, restaurarGrupo, type ConfigPdf, type ModeloPdf, type ValoresPdf } from '../../../dominio/configuracaoPdf';
import { GRUPOS_DO_ESTILO, mesmaConfig, NOME_DO_GRUPO, OPCOES_DO_PDF, resumoDoGrupo, VAO_DO_PAINEL, type GrupoDoEditor } from '../../../dominio/editorDoPdf';
import { DOCUMENTOS_DO_PDF, type DocumentoDoPdf } from '../../../dominio/secoesDoPdf';
import type { ContatoDoPdf } from '../../../pdf/secoes';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../../tema/tokens';
import { CabecalhoDeGrupo } from '../../../ui/CabecalhoDeGrupo';
import { Cartao } from '../../../ui/Cartao';
import { Escolha } from '../../../ui/Escolha';
import { GradeDeOpcoes } from '../../../ui/GradeDeOpcoes';
import { LinhaDeConfiguracao } from '../../../ui/LinhaDeConfiguracao';
import { LinkTexto } from '../../../ui/LinkTexto';
import { OpcaoCartao } from '../../../ui/OpcaoCartao';
import { Texto } from '../../../ui/Texto';
import { Linhas } from './Linhas';
import { MiniaturasDosModelos } from './MiniaturasDosModelos';
import { OpcoesDoRodape } from './OpcoesDoRodape';
import { SecoesDoDocumento } from './SecoesDoDocumento';

interface Props {
  config: ConfigPdf;
  valores: ValoresPdf;
  /** Cor da marca (`#RRGGBB`), a cor principal dos PDFs: só leitura aqui (D-F8). */
  corDaMarca: string;
  /** WhatsApp e redes da consultoria: o que o rodapé pode mostrar. */
  contato: ContatoDoPdf;
  /**
   * Colunas do painel (`colunasDoEditorDoPdf`): com 2 (o painel recebeu a sobra da prévia), "Modelo" e "Cores" ficam à esquerda e as
   * outras opções de estilo à direita, todas abertas e sem recolher (cabem lado a lado: não há o que esconder); os documentos se
   * dividem em três e três e continuam recolhíveis (as seis listas abertas dariam metros de rolagem). Padrão 1.
   */
  colunas?: 1 | 2;
  /** Grupo aberto (só um por vez: o painel não vira uma lista sem fim) ou `null`. Com duas colunas só vale para os documentos. */
  aberto: GrupoDoEditor | null;
  aoAbrir: (grupo: GrupoDoEditor | null) => void;
  aoMudar: (config: ConfigPdf) => void;
  aoTrocarModelo: (modelo: ModeloPdf) => void;
  /** "Voltar ao padrão" de um documento: a tela aplica e mostra o Desfazer. */
  aoRestaurar: (config: ConfigPdf, documento: DocumentoDoPdf) => void;
}

const COLUNA_DA_ESQUERDA = ['modelo', 'cores'] as const;
const COLUNA_DA_DIREITA = ['texto', 'cabecalho', 'tabelas', 'rodape'] as const;

/**
 * Painel de opções do editor dos PDFs (D-F5, D-F6): "Estilo de todos os documentos" e "Seções de cada documento", um cartão recolhível
 * por grupo com o valor escolhido no cabeçalho fechado. O `Cartao recolhivel` guarda o aberto por dentro e não deixa a tela fechar os
 * outros; por isso o cabeçalho é a `CabecalhoDeGrupo` controlada (o padrão da Ajuda), e só um grupo fica aberto.
 * Nada aqui grava: cada mudança volta à tela como rascunho.
 */
export function PainelDeOpcoes({ config, valores, corDaMarca, contato, colunas = 1, aberto, aoAbrir, aoMudar, aoTrocarModelo, aoRestaurar }: Props) {
  const lado = colunas === 2;
  // A mesma árvore nos dois arranjos (cartão › cabeçalho › corpo): trocar de coluna não remonta o grupo que está aberto.
  // `ultimo`: com duas colunas, o último cartão de cada uma cresce até a base da mais alta (sem faixa vazia embaixo, 09/12).
  const grupo = (g: GrupoDoEditor, corpo: ReactNode, sempreAberto = false, ultimo = false) => (
    <Cartao key={g} style={ultimo ? estilos.cresce : null} cabecalho={<CabecalhoDeGrupo titulo={NOME_DO_GRUPO[g]} resumo={resumoDoGrupo(g, config, valores)} aberto={sempreAberto || aberto === g}
      aoAlternar={sempreAberto ? undefined : () => aoAbrir(aberto === g ? null : g)} acoesJuntas />}>
      {sempreAberto || aberto === g ? corpo : null}
    </Cartao>
  );
  const corpos: Record<Exclude<GrupoDoEditor, DocumentoDoPdf>, ReactNode> = {
    modelo: <MiniaturasDosModelos escolhido={config.modelo} destaque={valores.cores.destaque} corDaMarca={corDaMarca} aoEscolher={aoTrocarModelo} />,
    cores: <Cores config={config} valores={valores} corDaMarca={corDaMarca} aoMudar={aoMudar} />,
    texto: (
      <Linhas>
        <LinhaDeConfiguracao nome="Fonte" descricao="Só fontes do sistema: no celular a letra pode sair um pouco diferente." forma="grade">
          <Escolha descricao="Fonte" segmentosIguais opcoes={[...OPCOES_DO_PDF.fonte]} valor={valores.texto.fonte} aoMudar={(v) => aoMudar(definir(config, 'texto', 'fonte', v))} />
        </LinhaDeConfiguracao>
        <LinhaDeConfiguracao nome="Tamanho do texto" forma="grade">
          <Escolha descricao="Tamanho do texto" segmentosIguais opcoes={[...OPCOES_DO_PDF.tamanhoDoTexto]} valor={valores.texto.tamanho} aoMudar={(v) => aoMudar(definir(config, 'texto', 'tamanho', v))} />
        </LinhaDeConfiguracao>
      </Linhas>
    ),
    cabecalho: (
      <Linhas>
        <LinhaDeConfiguracao nome="Estilo do cabeçalho" descricao="O topo do documento, com a logo e o nome." forma="grade">
          <Escolha descricao="Estilo do cabeçalho" segmentosIguais opcoes={[...OPCOES_DO_PDF.estiloDoCabecalho]} valor={valores.cabecalho.estilo} aoMudar={(v) => aoMudar(definir(config, 'cabecalho', 'estilo', v))} />
        </LinhaDeConfiguracao>
        <LinhaDeConfiguracao nome="Posição da logo" forma="grade">
          <Escolha descricao="Posição da logo" segmentosIguais opcoes={[...OPCOES_DO_PDF.logo]} valor={valores.cabecalho.logo} aoMudar={(v) => aoMudar(definir(config, 'cabecalho', 'logo', v))} />
        </LinhaDeConfiguracao>
        <LinhaDeConfiguracao nome="Tamanho da logo" forma="grade">
          <Escolha descricao="Tamanho da logo" segmentosIguais opcoes={[...OPCOES_DO_PDF.tamanhoDaLogo]} valor={valores.cabecalho.tamanhoLogo} aoMudar={(v) => aoMudar(definir(config, 'cabecalho', 'tamanhoLogo', v))} />
        </LinhaDeConfiguracao>
        <LinhaDeConfiguracao nome="Nome da consultoria" descricao="Ao lado da logo, no topo." forma="interruptor">
          <Switch checked={valores.cabecalho.mostrarNome} onCheckedChange={(v) => aoMudar(definir(config, 'cabecalho', 'mostrarNome', v))} accessibilityLabel="Nome da consultoria" />
        </LinhaDeConfiguracao>
      </Linhas>
    ),
    tabelas: (
      <Linhas>
        <LinhaDeConfiguracao nome="Estilo das tabelas" forma="grade">
          <Escolha descricao="Estilo das tabelas" segmentosIguais opcoes={[...OPCOES_DO_PDF.estiloDasTabelas]} valor={valores.tabelas.estilo} aoMudar={(v) => aoMudar(definir(config, 'tabelas', 'estilo', v))} />
        </LinhaDeConfiguracao>
        <LinhaDeConfiguracao nome="Densidade" descricao="O espaço entre as linhas das tabelas." forma="grade">
          <Escolha descricao="Densidade" segmentosIguais opcoes={[...OPCOES_DO_PDF.densidade]} valor={valores.tabelas.densidade} aoMudar={(v) => aoMudar(definir(config, 'tabelas', 'densidade', v))} />
        </LinhaDeConfiguracao>
      </Linhas>
    ),
    rodape: <OpcoesDoRodape config={config} valores={valores} contato={contato} aoMudar={aoMudar} />,
  };
  const documento = (d: DocumentoDoPdf) => {
    const padrao = restaurarGrupo(config, d);
    return grupo(d, <SecoesDoDocumento documento={d} config={config} valores={valores} aoMudar={aoMudar} aoRestaurar={mesmaConfig(padrao, config) ? null : () => aoRestaurar(padrao, d)} />);
  };
  return (
    <View style={estilos.painel}>
      <View style={estilos.titulo}>
        <Texto variante="bloco" nivel={2}>Estilo de todos os documentos</Texto>
        <Texto variante="suave">Vale para os seis PDFs da consultoria.</Texto>
      </View>
      {lado ? (
        <View style={estilos.duasColunas}>
          {/* Modelo e Cores (as duas grades) à esquerda; texto, cabeçalho e tabelas (as linhas de escolha) à direita: alturas
              parecidas. Com o Modelo sozinho, a coluna dele acabava ~1360 px antes da outra. */}
          <View style={estilos.coluna}>{COLUNA_DA_ESQUERDA.map((g, i) => grupo(g, corpos[g], true, i === COLUNA_DA_ESQUERDA.length - 1))}</View>
          <View style={estilos.coluna}>{COLUNA_DA_DIREITA.map((g, i) => grupo(g, corpos[g], true, i === COLUNA_DA_DIREITA.length - 1))}</View>
        </View>
      ) : GRUPOS_DO_ESTILO.map((g) => grupo(g, corpos[g]))}
      <View style={[estilos.titulo, estilos.outraParte]}>
        <Texto variante="bloco" nivel={2}>Seções de cada documento</Texto>
        <Texto variante="suave">A ordem, o que aparece e um texto livre em cada PDF.</Texto>
      </View>
      {lado ? (
        <View style={estilos.duasColunas}>
          <View style={estilos.coluna}>{DOCUMENTOS_DO_PDF.slice(0, 3).map(documento)}</View>
          <View style={estilos.coluna}>{DOCUMENTOS_DO_PDF.slice(3).map(documento)}</View>
        </View>
      ) : DOCUMENTOS_DO_PDF.map(documento)}
    </View>
  );
}

/** Cor principal só leitura (a da marca, D-F8) e a paleta de destaque de 8 cores, com o nome sempre à vista (D23). */
function Cores({ config, valores, corDaMarca, aoMudar }: Pick<Props, 'config' | 'valores' | 'corDaMarca' | 'aoMudar'>) {
  const { cores } = useTema();
  return (
    <Linhas>
      <LinhaDeConfiguracao nome="Cor principal" descricao="A cor da marca da consultoria. Muda na tela da Marca." forma="grade">
        <View style={estilos.principal}>
          <View aria-hidden style={[estilos.amostra, { backgroundColor: corDaMarca, borderColor: cores.divisor }]} />
          <Texto cor={cores.texto} style={estilos.nomeDaCor}>Cor da marca</Texto>
          <LinkTexto href="/treinador/marca" texto="Alterar na Marca" />
        </View>
      </LinhaDeConfiguracao>
      <View style={estilos.paleta}>
        <GradeDeOpcoes rotulo="Cor de destaque" descricao="Faixas, linhas e cabeçalhos das tabelas.">
          {PALETA_DE_DESTAQUE.map((p) => (
            <OpcaoCartao key={p.id} titulo={p.nome} selecionada={valores.cores.destaque === p.id} aoEscolher={() => aoMudar(definir(config, 'cores', 'destaque', p.id))}
              amostra={<View aria-hidden style={[estilos.amostra, { backgroundColor: coresDoDestaque(p.id, corDaMarca).fundo, borderColor: cores.divisor }]} />} />
          ))}
        </GradeDeOpcoes>
      </View>
    </Linhas>
  );
}

const estilos = StyleSheet.create({
  painel: { gap: espaco(1.5) },
  // `flex-start`: cada coluna tem a altura dos seus cartões (o "Modelo" não estica até a das outras opções).
  // `stretch`: as duas colunas com a altura da mais alta (o último cartão de cada uma cresce, `cresce`).
  duasColunas: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DO_PAINEL },
  cresce: { flexGrow: 1 },
  coluna: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  titulo: { gap: 2, paddingBottom: espaco(0.5) },
  // Mais espaço entre as duas partes do que entre os cartões de cada uma.
  outraParte: { paddingTop: espaco(2) },
  principal: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5) },
  nomeDaCor: { flexGrow: 1 },
  // 34 px dentro da caixa de 40 da `OpcaoCartao`: o alvo (a opção inteira) continua com mais de 44.
  amostra: { width: 34, height: 34, borderRadius: RAIO_CONTROLE, borderWidth: 1 },
  paleta: { paddingVertical: espaco(1.5) },
});
