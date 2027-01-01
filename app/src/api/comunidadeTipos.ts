import type { EstiloDoElo, FaceDoEmblema, MolduraDaTemporada, PatenteDoAluno, PeriodoDoRanking, TemporadaDoHistorico } from './gamificacaoTipos';
import type { IniciarVideoRequest, RedeDaConsultoria } from './tipos';


/**
 * Tipos da Comunidade (aulões, mural e conquistas; XP e ranking em `gamificacaoTipos`): espelham `comunidade/dto/ComunidadeDtos.java` da API.
 */

export interface AulaDaComunidade {
  id: string;
  titulo: string;
  descricao: string | null;
  /** Link https do vídeo; a API já omite o que não passa na regra de links. */
  videoUrl: string | null;
  /** Capa enviada pela equipe (bytes por `baixarCapa*`, com o token); nula = sem capa. */
  capaId: string | null;
  /** Coleção do vídeo (V088); nula = sem coleção. A API agrupa pelo id: a ordem dos grupos vem de `GET .../playlists`. */
  playlistId: string | null;
  /** Posição na coleção (0 sem coleção), com buracos possíveis: numere pela posição na lista, nunca por `ordem + 1`. */
  ordem: number;
  publicada: boolean;
  criadaEm: string;
  totalComentarios: number;
}

/**
 * Coleção de vídeos (`PlaylistResumo`; "Coleção" na tela). `totalAulas` conta todos os vídeos para a equipe e só os
 * publicados para o aluno, que só recebe as que têm vídeo publicado.
 */
export interface PlaylistDaComunidade { id: string; nome: string; ordem: number; totalAulas: number }

/**
 * Corpo do `POST` e do `PUT /comunidade/aulas[/{id}]` (`CriarAulaRequest`). O `PUT` substitui tudo: campo ausente vira
 * nulo e `publicada` ausente vira `true`; por isso a edição manda os seis (`dominio/comunidade.corpoDaAula`). A posição
 * na coleção não vai: vídeo novo ou movido vai para o fim.
 */
export interface NovaAula {
  titulo: string;
  descricao?: string | null;
  videoUrl: string;
  /** Obrigatório: o `PUT` sem ele tira o vídeo da coleção. Nulo = sem coleção; id de outra consultoria = 422 no campo. */
  playlistId: string | null;
  publicada?: boolean;
  /** Id de `POST /comunidade/capas`. No `PUT`, ausente ou nulo REMOVE a capa: a edição manda sempre a do rascunho. */
  capaId?: string | null;
}

/** Tipo da publicação do mural (`TipoDePost` da API). */
export type TipoDePost = 'AVISO' | 'VIDEO' | 'DUVIDA' | 'RESULTADO' | 'CONVERSA' | 'ENQUETE';

/** Reação por código (D6, lista fechada da API); o emoji é só desenho no app (`dominio/comunidade.REACOES`). */
export type CodigoDeReacao = 'CURTIR' | 'FORCA' | 'FOGO' | 'PALMAS' | 'RISO';

/**
 * Votante da amostra do cartão (até 3, mais recentes primeiro). `nome` já vem montado pelo servidor; `apelido` só vem para a
 * equipe (para o aluno o apelido, se o colega escolheu, já entrou no nome).
 */
export interface VotanteDaAmostra { autorId: string; nome: string; apelido?: string; temFoto: boolean }

export interface OpcaoDaEnquete { id: string; texto: string; votos: number; votantesAmostra: VotanteDaAmostra[] }

/**
 * Enquete do post `ENQUETE` (`EnqueteResponse`). `encerrada` já considera `encerraEm`; `participantes` são pessoas distintas
 * (não a soma dos votos); `meusVotos` são as opções do usuário da sessão. Sem total de elegíveis.
 */
export interface EnqueteDoMural {
  variasRespostas: boolean;
  encerrada: boolean;
  encerraEm: string | null;
  opcoes: OpcaoDaEnquete[];
  meusVotos: string[];
  participantes: number;
}

/** Uma linha por voto, mais recente primeiro; `ehVoce` = o próprio usuário (a tela escreve "Você"). */
export interface VotanteDaEnquete {
  autorId: string;
  opcaoId: string;
  /** Já montado pelo servidor: para o aluno, pela escolha do colega; para a equipe, o nome completo. */
  nome: string;
  /** Só para a equipe, à parte do nome; para o aluno nunca vem. */
  apelido?: string;
  temFoto: boolean;
  votadoEm: string;
  ehVoce: boolean;
}

/** "Mostrar votos" (`GET .../mural/{id}/votos`): `votantes.total` conta os votos do filtro, não os participantes. */
export interface VotosDaEnquete {
  pergunta: string;
  participantes: number;
  opcoes: { opcaoId: string; texto: string; votos: number }[];
  votantes: { total: number; itens: VotanteDaEnquete[] };
}

/** Motivo de uma denúncia (`MotivoDeDenuncia` da API, lista fechada). */
export type MotivoDeDenuncia = 'OFENSIVO' | 'SPAM' | 'IMPROPRIO' | 'OUTRO';

export interface MedidaDaFoto { id: string; largura: number | null; altura: number | null }

export interface PostDoMural {
  id: string;
  autorId: string;
  /** Já montado pelo servidor (V085): para o aluno, pela escolha do autor; para a equipe, o nome completo. */
  autorNome: string;
  /** Só para a equipe: o apelido atual do aluno autor, à parte. Para o aluno vem sempre nulo (já entrou no nome). */
  autorApelido: string | null;
  /** `true` só quando o autor é aluno ativo (a API decide): só então o perfil abre; equipe nunca vira link. */
  autorEhAluno: boolean;
  autorFotoUrl: string | null;
  texto: string;
  tipo: TipoDePost;
  /** Link https; só no tipo `VIDEO`. */
  videoUrl: string | null;
  /** Capa do vídeo enviada pela equipe; nula fora do `VIDEO` ou sem capa. */
  capaId: string | null;
  /** Ids das fotos, na ordem (bytes por `baixarFotoDoMural`, com o token). Só posts do aluno têm. */
  fotos: string[];
  /** Medidas em px de cada foto, para a tela reservar o espaço antes de ela chegar; nulas em foto antiga. */
  medidasDasFotos?: MedidaDaFoto[];
  /** Só no tipo `ENQUETE` (a pergunta é o `texto`); nula nos outros. */
  enquete: EnqueteDoMural | null;
  /** Só vale em `DUVIDA`: já há comentário da equipe. */
  respondida: boolean;
  fixado: boolean;
  criadoEm: string;
  /** Contagem por código (código sem reação pode faltar). */
  reacoes: Partial<Record<CodigoDeReacao, number>>;
  /** Pod do post; nulo = mural geral (`podNome` vem junto). */
  podId: string | null;
  podNome: string | null;
  /** Códigos que o usuário da sessão marcou neste post. */
  minhasReacoes: CodigoDeReacao[];
  totalComentarios: number;
  /** Quantidade de denúncias: só na rota da equipe; o aluno nunca recebe (o campo some). */
  denuncias?: number | null;
}

/**
 * Corpo do `POST` do mural. `tipo` ausente = `CONVERSA`; `videoUrl` e `capaId` só em `VIDEO`; `fotoIds` do aluno e da equipe (0 a 4, enviadas antes pela rota do papel);
 * `opcoes`, `variasRespostas` e `encerraEm` só em `ENQUETE` (da equipe).
 */
export interface CriarPostRequest {
  tipo?: TipoDePost;
  texto: string;
  videoUrl?: string;
  fotoIds?: string[];
  capaId?: string;
  opcoes?: string[];
  variasRespostas?: boolean;
  /** Instante ISO futuro, no máximo 1 ano à frente; ausente = sem prazo. */
  encerraEm?: string;
  /** Publica no pod (o aluno só no próprio; a API confere no banco); ausente = mural geral. */
  podId?: string;
}

/**
 * Pod da comunidade (`PodResumo`): `membros` é contagem (nula com a trava "só os próprios alunos") e `temMenor` só diz se algum nasceu há menos de 18 anos; nunca lista de gente.
 * `publicacoes` é a contagem de posts do grupo, que saem todos com ele ao excluir.
 */
export interface PodResumo { id: string; nome: string; membros: number | null; temMenor: boolean; publicacoes: number; criadoEm: string }

/** O pod do próprio aluno (`PodDoAluno`): só id e nome. */
export interface PodDoAluno { id: string; nome: string }

/** Chaves da Comunidade da equipe (`GET`/`PUT /comunidade/configuracao`). */
export interface ConfiguracaoDaComunidade { alunosPublicam: boolean; alunosAnexamFotos: boolean }

/** O que o aluno vê (`GET /aluno/comunidade/configuracao`): sem o motivo, que pode ser a idade. */
export interface ConfiguracaoDoAluno { alunosPublicam: boolean; podeAnexarFoto: boolean; pod: PodDoAluno | null }

/**
 * Filtros do mural: `tipo` (`undefined` = todos), `busca` livre, só na equipe `denunciados` e `podId` (ausente = mural geral;
 * o aluno só pede o próprio pod, senão 404).
 */
export interface FiltrosDoMural { tipo?: TipoDePost; busca?: string; denunciados?: boolean; podId?: string }

/**
 * O mural página a página. `tipos` vai repetido na query (nenhum = todos); a rota do aluno aceita um só, e nela `ordem`, `ate`
 * e `desde` não existem. `RECENTES`:
 * fixado primeiro, depois o mais novo; `REACOES`: mais reações primeiro. `ate` congela a lista no instante da primeira
 * leitura (`lidoEm`): a publicação que chega depois não empurra as páginas. `desde` traz só o que veio depois dele.
 */
export interface FiltrosDoMuralEmPaginas extends Omit<FiltrosDoMural, 'tipo'> {
  tipos?: readonly TipoDePost[];
  ordem?: 'RECENTES' | 'REACOES';
  ate?: string;
  desde?: string;
  pagina?: number;
  tamanho?: number;
}

/** Comentário de um post do mural ou de uma aula (`ComentarioResponse`): autor como no post, sem ocultos, mais antigo primeiro. */
export interface ComentarioDoMural {
  id: string;
  autorId: string;
  /** Como no post: montado pelo servidor; `autorApelido` só para a equipe. */
  autorNome: string;
  autorApelido: string | null;
  /** `true` só para aluno ativo: só então o perfil abre; equipe e conta encerrada nunca viram link. */
  autorEhAluno: boolean;
  autorFotoUrl: string | null;
  texto: string;
  criadoEm: string;
  /** O autor comentou como equipe (a resposta da dúvida). */
  daEquipe: boolean;
}

/** De onde são os comentários: um post do mural ou uma aula (aulão). */
export interface AlvoDosComentarios { tipo: 'post' | 'aula'; id: string }

/** Uma página dos comentários (`?pagina=&tamanho=`, como `GET /atualizacoes/pagina`); `total` é o do post ou da aula. */
export interface PaginaDeComentarios { itens: ComentarioDoMural[]; total: number }

/** Página do Spring (`Page`): só o que o app usa. */
export interface PaginaDoMural {
  content: PostDoMural[];
  totalElements: number;
  /** Só no mural da equipe: o instante do servidor em que a lista foi lida (o `ate` e o `desde` das próximas). */
  lidoEm?: string;
}

export interface ConquistaDoAluno extends FaceDoEmblema {
  id: string;
  descricao: string;
  conquistadaEm: string;
}

/**
 * Conquista no perfil de um colega: para outro aluno a API não manda `id` nem o instante (ele mostraria
 * quando o colega abriu o app); os dois só vêm no próprio perfil. A tela chaveia por `tipo` e nunca mostra hora.
 */
export type ConquistaDoColega = Omit<ConquistaDoAluno, 'id' | 'conquistadaEm'> & { id?: string; conquistadaEm?: string };

/** Destaque escolhido pelo colega (até 4, já na ordem dele). */
export type DestaqueDoColega = FaceDoEmblema;

/** Conquista recente da atividade: só o dia (`AAAA-MM-DD`), nunca a hora. */
export interface ConquistaRecente extends DestaqueDoColega { data: string }

/** Maior carga (kg) de um exercício; nunca data, série nem treino. */
export interface RecordeDoColega { exercicio: string; carga: number }

/**
 * Perfil de um colega (`GET /aluno/comunidade/perfis/{autorId}`, `@JsonInclude(NON_NULL)`). Sempre: `autorId`, `nome` (já
 * montado pela escolha do colega), `ehVoce` e `reservado`; `apelido` vem sempre nulo (já entrou no nome). Reservado e visto por outro aluno, só isso; aberto (ou o próprio aluno, que vê tudo),
 * o resto. Nunca contato, peso corporal, medidas, dieta nem saúde.
 */
export interface PerfilDaComunidade {
  autorId: string;
  nome: string;
  ehVoce: boolean;
  reservado: boolean;
  treinosConcluidos?: number;
  /** Ausente com a gamificação desligada. Nunca vem extrato de outro aluno; XP, só o de `ranking`. */
  patente?: PatenteDoAluno;
  /** O desenho do elo do colega; vem junto da `patente`. */
  estiloDoElo?: EstiloDoElo;
  /** Semanas seguidas; só com a gamificação ligada. */
  semanasSeguidas?: number;
  /** XP e posição do ranking em vigor: só se o dono participa e quem olha também (ou é o próprio). `posicao` nula sem XP. */
  ranking?: { periodo: PeriodoDoRanking; xp: number; posicao?: number | null; preTemporada?: boolean };
  /** Até 3: os escolhidos pelo dono, completados pelas maiores cargas. */
  maisFortes?: RecordeDoColega[];
  /** Os ranks das temporadas passadas, da mais nova para a mais antiga, sem XP; ausente sem nenhuma. */
  temporadas?: Pick<TemporadaDoHistorico, 'codigo' | 'nome' | 'rank'>[];
  /** O rank da temporada anterior como moldura, no lugar de `moldura`; ausente se o colega não a usa. */
  molduraDaTemporada?: Omit<MolduraDaTemporada, 'emUso'>;
  conquistas?: ConquistaDoColega[];
  destaques?: DestaqueDoColega[];
  cor?: string;
  moldura?: string;
  temFoto?: boolean;
  /** `diasTreinadosUltimos30`: `AAAA-MM-DD` de Brasília, de hoje−29 a hoje, sem repetir, do mais antigo ao mais novo. */
  atividade?: { diasTreinadosUltimos30: string[]; ultimasConquistas: ConquistaRecente[] };
  /** A lista inteira (sem corte). */
  recordes?: RecordeDoColega[];
  /** V129: as redes do colega, só quando ele ligou a opção em Meus dados e o perfil não está reservado (formato em `redesNaComunidade`). */
  redes?: RedesDoColega;
  /** Medalhas de campeonato; ausente quando não há ou o perfil está reservado para quem vê. */
  medalhas?: MedalhaDoCampeonato[];
}

/** Os recordes em destaque do próprio perfil (`GET /aluno/comunidade/perfil/recordes`); `escolhidos` vazio = automático. */
export interface RecordesDoPerfil {
  escolhidos: string[];
  opcoes: { exercicioId: string; nome: string; carga: number }[];
}

/** Colega na lista (`GET /aluno/comunidade/perfis`): só quem não reservou o perfil, `nome` já montado pela escolha dele. Sem cor nem moldura. */
export interface ColegaDaLista { autorId: string; nome: string; patente?: PatenteDoAluno; temFoto: boolean; estiloDoElo?: EstiloDoElo }

/** Uma página da lista de colegas; `total` conta só os visíveis. */
export interface PaginaDeColegas { itens: ColegaDaLista[]; total: number }

/**
 * Preferências do próprio perfil (`GET`/`PUT /aluno/comunidade/perfil`). `perfilReservado` nulo = o aluno não escolheu (vale o
 * padrão da idade, que a API resolve em `reservadoEfetivo`). `destaques` são `tipo`s de conquista; `cor` e `moldura` vêm
 * sempre preenchidas.
 */
export interface PreferenciasDoPerfil {
  perfilReservado: boolean | null;
  reservadoEfetivo: boolean;
  destaques: string[];
  cor: string;
  moldura: string;
  opcoesDeDestaque: ConquistaDoAluno[];
  /** Como o nome aparece para os colegas (`NOME`, `NOME_COMPLETO`, `APELIDO`, `NOME_E_APELIDO`): sempre o efetivo (não escolheu = `NOME`). */
  exibicaoDoNome: string;
}

/**
 * Redes de outro aluno no `GET /aluno/comunidade/perfis/{autorId}` (`redes`), no formato de Meus dados: Instagram e TikTok
 * só o usuário, as outras o link https normalizado; só as preenchidas. Vem só quando o dono ligou a opção e o perfil não
 * está reservado; senão o campo fica ausente. Dado pessoal: nunca em log.
 */
export type RedesDoColega = Partial<Record<Exclude<RedeDaConsultoria, 'x' | 'site'>, string | null>>;

// ---- Desafios (`DesafiosController`) ----

export type SituacaoDoDesafio = 'RASCUNHO' | 'AGENDADO' | 'EM_ANDAMENTO' | 'EM_VALIDACAO' | 'PROVISORIO' | 'ENCERRADO' | 'CANCELADO';

/** `CONSTANCIA` (o desafio de hoje) ou `MARCA` (campeonato de marca com vídeo). */
export type TipoDoDesafio = 'CONSTANCIA' | 'MARCA';

/** `voce`: a linha é de quem pediu (só no aluno). Os campos de marca vêm só no campeonato de marca. */
export interface ColocadoNoDesafio {
  posicao: number; nome: string; treinos: number | null; voce: boolean;
  cargaKg?: number; repeticoes?: number; categoria?: CategoriaDaMedalha; posicaoCategoria?: number; videoTentativaId?: string;
}

/** Treino fora do placar por não haver o horário da conclusão (registro antigo); a equipe confere. */
export interface TreinoParaConferir { nome: string; data: string }

/** `placar` vazio para o aluno que não aderiu; `sincronizaAte` é o prazo para o treino feito sem internet contar. */
export interface Desafio {
  id: string; titulo: string; descricao: string | null; premio: string; empate: string; inicio: string; fim: string; sincronizaAte: string;
  podId: string | null; podNome: string | null; situacao: SituacaoDoDesafio; participantes: number; participando: boolean;
  placar: ColocadoNoDesafio[]; premioEntregueEm: string | null; revisao: string | null;
  /** Sempre vazio para o aluno. */
  paraConferir: TreinoParaConferir[];
  tipo: TipoDoDesafio;
  /** Campos abaixo só no campeonato de marca; `paraValidar` e `semSexo` só para a equipe, e os três de aluno só para o aluno. */
  marca?: MarcaDoDesafio; podeParticipar?: boolean; mostrarVideo?: boolean; minhasTentativas?: TentativaDoCampeonato[];
  paraValidar?: number; semSexo?: number;
}

/** `podId` nulo = todos os alunos. Sem `tipo` = `CONSTANCIA`; os campos de marca só valem com `tipo: 'MARCA'`. */
export interface DesafioPedido {
  titulo: string; descricao: string; premio: string; empate: string; inicio: string | null; fim: string | null; podId: string | null;
  tipo?: TipoDoDesafio; exercicioId?: string | null; criterio?: CriterioDaMarca | null; cargaDefinidaKg?: number | null;
  tentativasMaximas?: number | null; placarEscondido?: boolean; separaPorSexo?: boolean;
}

// ---- Campeonato de marca (`DesafiosController`, `AlunoComunidadeController`, V245 e V246) ----

/** `CARGA` = maior carga; `REPETICOES` = mais repetições com `cargaDefinidaKg` (0 = peso corporal). */
export type CriterioDaMarca = 'CARGA' | 'REPETICOES';

export interface MarcaDoDesafio {
  exercicioId: string; exercicioNome: string; criterio: CriterioDaMarca; cargaDefinidaKg: number | null;
  tentativasMaximas: number; placarEscondido: boolean; separaPorSexo: boolean;
}

/** `ENVIANDO` (ainda sobe o vídeo), `AGUARDANDO` (para validar), `VALIDADA` ou `RECUSADA`. */
export type SituacaoDaTentativa = 'ENVIANDO' | 'AGUARDANDO' | 'VALIDADA' | 'RECUSADA';

/** O que o aluno enviou fica; a correção (`cargaValidadaKg`, `repeticoesValidadas`) vem nas validadas. */
export interface TentativaDoCampeonato {
  id: string; situacao: SituacaoDaTentativa; cargaKg: number; repeticoes: number; cargaValidadaKg: number | null;
  repeticoesValidadas: number | null; motivo: string | null; observacao: string | null; enviadaEm: string; decididaEm: string | null;
  temVideo: boolean;
}

/** Uma tentativa na fila "Para validar". `lesaoAtiva` só para quem lê dado sensível (ausente para os demais). */
export interface TentativaParaValidar {
  id: string; desafioId: string; titulo: string; regras: string; exercicioNome: string; criterio: CriterioDaMarca;
  cargaDefinidaKg: number | null; alunoId: string; alunoNome: string; cargaKg: number; repeticoes: number; enviadaEm: string;
  lesaoAtiva?: boolean; anteriores: TentativaDoCampeonato[];
}

/** `total` é o contador âmbar e o do Início. */
export interface FilaDeValidacao { total: number; itens: TentativaParaValidar[] }

/** Envio da tentativa; `video` nulo = sem vídeo. O vídeo vai depois, direto ao bucket (`IniciarVideoResponse`). */
export interface EnvioDeTentativa { cargaKg: number; repeticoes: number; video?: IniciarVideoRequest | null }

/** Corrigir e validar: campo ausente = como o aluno enviou. */
export interface CorrecaoDeTentativa { cargaKg?: number; repeticoes?: number }

export interface RecusaDeTentativa { motivo: string; observacao?: string | null }

/** Medalha de campeonato; `GERAL`, `MASCULINO` ou `FEMININO`. */
export type CategoriaDaMedalha = 'GERAL' | 'MASCULINO' | 'FEMININO';

export interface MedalhaDoCampeonato { titulo: string; data: string; posicao: number; categoria: CategoriaDaMedalha }
