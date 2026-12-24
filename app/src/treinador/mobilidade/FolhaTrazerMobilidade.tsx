import { CircleAlert, ListPlus, ListX, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { listarReceitas } from '../../api/rotas';
import { RecusaDaLeitura } from '../../dominio/arquivoNoEditor';
import { chaveDoTermo } from '../../dominio/chaveDoTermo';
import {
  comNomesDoDicionario, conferirMobilidade, mobilidadeDaProposta, mobilidadeLida, mudarItemLido, nomesDosModelos, secoesConferidas, type MobilidadeLida,
} from '../../dominio/conferirMobilidade';
import { lerMobilidadeDeTexto, modoDeTrazer, SECOES_MAXIMAS, secoesQueCabem, textoDoResumo } from '../../dominio/importarMobilidadeDeTexto';
import type { ConteudoMobilidade, SecaoMobilidade } from '../../dominio/mobilidade';
import { comOrigem, contarConferencia } from '../../dominio/trazerPronto';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { CampoComSugestoes } from '../../exames/CampoComSugestoes';
import { Campo } from '../../ui/Campo';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaTrazerPronto } from '../importacao/trazerPronto/FolhaTrazerPronto';
import { PassoConferir } from '../importacao/trazerPronto/PassoConferir';
import { useDicionarioDoColar } from '../importacao/useDicionarioDoColar';

const EXEMPLO = 'Aquecimento\n1. Gato-camelo – 2x10\n2. Rotação torácica: 10 repetições cada lado\n\nMobilidade de quadril\n- 90/90 de quadril 2x8\nhttps://youtu.be/…';
const NADA_NO_TEXTO = 'Nenhum item reconhecido. Ponha o nome da seção numa linha e os itens nas seguintes (ex.: “Alongamento de posterior 3x30s”).';
/** A mobilidade não tem biblioteca: o Dicionário guarda o nome padrão. */
const SEM_BIBLIOTECA: readonly { id: string; nome: string }[] = [];
const nomePadrao = (nome: string) => ({ id: '', nome });
const chaveDaMobilidade = (termo: string) => chaveDoTermo('MOBILIDADE', termo);

/**
 * "Trazer pronto" do editor de mobilidade: a janela é a `FolhaTrazerPronto`; aqui, a mobilidade lida e o que se corrige nela.
 * O arquivo vai à leitura única (IA quando ligada); sem ela, o texto extraído passa pelo mesmo leitor do texto colado.
 */
export function FolhaTrazerMobilidade({ conteudo, alunoId, chaveDaLeitura, aoTrazer, aoFechar }: {
  /** Só no editor do plano de um aluno. */
  alunoId: string | null;
  chaveDaLeitura: string;
  conteudo: ConteudoMobilidade;
  aoTrazer: (secoes: SecaoMobilidade[]) => void;
  aoFechar: () => void;
}) {
  const { pode, migracaoAssistidaHabilitada } = useSessao();
  const [lida, setLida] = useState<MobilidadeLida | null>(null);
  // Os campos abertos: os itens sem prescrição já nascem abertos; o resto, pelo "Editar".
  const [abertos, setAbertos] = useState<string[]>([]);
  const mudar = (fn: (l: MobilidadeLida) => MobilidadeLida) => setLida((l) => l && fn(l));
  const dicionario = useDicionarioDoColar('MOBILIDADE', chaveDaMobilidade, SEM_BIBLIOTECA, nomePadrao);
  const nomes = new Map([...dicionario.dicionario].map(([k, v]) => [k, v.nome] as const));
  // Sem a permissão de ver modelos (ou se a lista falhar) o nome segue texto livre.
  const modelos = useCarregar(`mobilidade-nomes:${pode('MODELO_LER')}`, () => (pode('MODELO_LER') ? listarReceitas('MOBILIDADE') : Promise.resolve([])));
  const usados = nomesDosModelos(modelos.dados ?? []);
  /** O nome que a pessoa corrigiu vira o padrão para o termo escrito. */
  const corrigirNome = (uid: string, nome: string) => {
    const termo = lida?.termos[uid];
    if (termo && nome.trim()) dicionario.corrigir(termo, nomePadrao(nome.trim()));
    mudar((l) => mudarItemLido(l, uid, { nome }));
  };

  const grupos = lida ? comOrigem(conferirMobilidade(lida), { doDicionario: (termo) => nomes.has(chaveDaMobilidade(termo)), comIa: lida.comIa }) : [];
  const ignorados = lida?.ignorados ?? [];
  const contagem = contarConferencia(grupos, ignorados);
  const prontas = lida ? secoesConferidas(lida) : [];
  const resumo = textoDoResumo({ secoes: prontas.length, itens: contagem.entram });
  const cabem = secoesQueCabem(conteudo, prontas.length);
  const sobram = prontas.length - cabem;
  const naoReconhecidas = lida?.ignoradas.length ?? 0;

  return (
    <FolhaTrazerPronto<MobilidadeLida>
      titulo="Trazer mobilidade pronta"
      rotuloDoTexto="Texto da mobilidade"
      exemplo={EXEMPLO}
      // A mesma regra de `/leituras`.
      comArquivo={migracaoAssistidaHabilitada && (pode('TREINO_ALTERAR') || pode('MODELO_ALTERAR'))}
      espera={dicionario.carregando ? 'Carregando o dicionário…' : null}
      avisoDaBiblioteca={null}
      lerTexto={(texto) => {
        const leitura = lerMobilidadeDeTexto(texto);
        return leitura.resumo.itens > 0 ? comNomesDoDicionario(mobilidadeLida(leitura), nomes) : null;
      }}
      nadaNoTexto={NADA_NO_TEXTO}
      alvo="MOBILIDADE"
      alunoId={alunoId}
      chaveDaLeitura={chaveDaLeitura}
      daProposta={(proposta) => {
        const l = mobilidadeDaProposta(proposta, nomes);
        if (!l.secoes.some((s) => s.itens.length > 0)) throw new RecusaDaLeitura('Não encontramos itens de mobilidade nesta leitura. Tente colar o texto.');
        return l;
      }}
      sobrou={(l) => l.ignoradas.length > 0}
      aoLer={(l) => { setLida(l); setAbertos(l.secoes.flatMap((s) => s.itens).filter((i) => !i.prescricao).map((i) => i.uid)); }}
      contagem={contagem}
      resumo={resumo}
      comoEntra={[
        { icone: ListPlus, texto: modoDeTrazer(conteudo) === 'SUBSTITUIR' ? 'O editor está vazio: vira o conteúdo.' : 'As seções entram no fim das que já existem.' },
        ...(sobram > 0 ? [{ icone: ListX, tom: 'aviso' as const, texto: `O limite é de ${SECOES_MAXIMAS} seções: ${sobram === 1 ? 'a última fica' : `as últimas ${sobram} ficam`} de fora.` }] : []),
        ...(contagem.pendentes ? [{ icone: CircleAlert, tom: 'aviso' as const, texto: contagem.pendentes === 1 ? '1 item ainda tem dúvida: dá para acertar no editor.' : `${contagem.pendentes} itens ainda têm dúvida: dá para acertar no editor.` }] : []),
        ...(naoReconhecidas ? [{ icone: ListX, texto: naoReconhecidas === 1 ? '1 linha não reconhecida fica de fora.' : `${naoReconhecidas} linhas não reconhecidas ficam de fora.` }] : []),
        { icone: Undo2, texto: 'Dá para desfazer. Nada é publicado: confira e salve.' },
      ]}
      impedimento={prontas.length > 0 && cabem === 0 ? `Já há ${SECOES_MAXIMAS} seções, o máximo.` : null}
      conferencia={(
        <PassoConferir resumo={resumo} grupos={grupos} ignorados={ignorados} avisos={lida?.avisos ?? []} naoReconhecidas={lida?.ignoradas ?? []}
          sugestaoDe={() => null}
          campos={(item) => {
            const i = abertos.includes(item.uid) ? lida?.secoes.flatMap((s) => s.itens).find((x) => x.uid === item.uid) : null;
            return i ? (
              <View style={estilos.campos}>
                <CampoComSugestoes rotulo="Nome" rotuloAcessivel={`Nome: ${item.termo}`} valor={i.nome} maxLength={120} nomes={[...usados.keys()]}
                  aoMudar={(nome) => corrigirNome(i.uid, nome)}
                  aoConfirmar={(nome) => {
                    corrigirNome(i.uid, nome);
                    // O vídeo do modelo vem junto, sem trocar o que o item já tem.
                    const video = usados.get(nome);
                    if (video && !i.videoUrl) mudar((l) => mudarItemLido(l, i.uid, { videoUrl: video }));
                  }} />
                <Campo rotulo="Prescrição" rotuloAcessivel={`Prescrição: ${item.termo}`} valor={i.prescricao} maxLength={120} ajuda="Ex.: 2x10 cada lado"
                  autoCapitalize="none" autoCorrect={false} aoMudar={(prescricao) => mudar((l) => mudarItemLido(l, i.uid, { prescricao }))} />
              </View>
            ) : null;
          }}
          editar={(item) => (abertos.includes(item.uid) ? null : { rotulo: 'Editar', aoTocar: () => setAbertos((a) => [...a, item.uid]) })}
          aoEscolher={null}
          aoIgnorar={(uid) => mudar((l) => ({ ...l, ignorados: l.ignorados.includes(uid) ? l.ignorados.filter((u) => u !== uid) : [...l.ignorados, uid] }))}
          lembrar={dicionario.corrigiu && dicionario.podeEnsinar ? { valor: dicionario.lembrar, aoMudar: dicionario.setLembrar } : null} />
      )}
      aoTrazer={() => { aoTrazer(prontas.slice(0, cabem)); dicionario.ensinarCorrecoes(); }}
      aoFechar={aoFechar} />
  );
}

const estilos = StyleSheet.create({
  campos: { width: 240, maxWidth: '100%', gap: espaco(1) },
});
