import { aparenciaDoChip, superficiesDoChip } from '../dominio/corDaTag';
import { coresComBordasReforcadas, coresComContraste } from '../dominio/preferencias';
import { COR_DAS_TAGS } from '../dominio/tagsDeAluno';
import { coresDaFase } from './coresDaFase';
import { aparenciaDoIndicador } from './aparenciaDoIndicador';
import { coresDoBotaoDePerigo } from './botaoDePerigo';
import { superficiePintada } from './superficiePintada';
import { coresDoDesabilitado } from './desabilitado';
import { aparenciaDoNumero } from './destaqueDoNumero';
import { FUNCOES_DE_DESTAQUE } from '../dominio/destaque';
import { coresDoInterruptor } from './interruptor';
import { coresDoMarcar } from './marcar';
import { coresDoCartaoNeutro } from './selecao';
import { CORES_DO_PERFIL } from '../dominio/perfilDaComunidade';
import { CORES_DO_BALAO } from './editor/coresDoBalao';
import { CAMADA_DA_FOTO, MARCA_NEUTRA, CODIGOS_DA_COR_DE_ACAO, PALETAS, contraste, coresDaAcao, coresDeDestaque, coresDoBotaoDeAcao, coresDoBotaoPrincipal, corDoTomDoPerfil, marcaParaTexto, tingido, tingidoDaPilula, type Cores, type VarianteDoTema } from '../tema/tokens';

/**
 * Pares de cor que as peças comuns de `ui/` usam depois do passo 1 da atualização visual (30/10), conferidos em todos os
 * temas, com contraste alto e com "Bordas reforçadas": texto ≥ 4,5:1 e borda de controle ≥ 3:1 (WCAG 1.4.3 e 1.4.11).
 * O Jest não monta as peças (o lucide é ESM); quem mudar uma cor nelas atualiza o par aqui.
 */
const BASES: [string, Cores, boolean, VarianteDoTema][] = Object.entries(PALETAS).map(([codigo, p]) => [codigo, p.cores, p.modo === 'ESCURO', p.variante]);
const VARIANTES: [string, Cores][] = BASES.flatMap(([nome, base, escuro]) => [false, true].flatMap((alto) => [false, true].map((reforcadas): [string, Cores] => [
  `${nome}${alto ? ', contraste alto' : ''}${reforcadas ? ', bordas reforçadas' : ''}`,
  coresComBordasReforcadas(coresComContraste(base, alto ? 'ALTO' : 'PADRAO', escuro), reforcadas),
])));

describe.each(BASES)('cor de ação cheia no tema %s', (_nome, base, escuro, variante) => {
  // 22/12: o principal do treino do aluno na cor de ação cheia, com qualquer escolha (inclusive marca e personalizada extremas).
  it('Botao acaoCheia: rótulo ≥ 4,5:1 em repouso e com o mouse em cima, em toda cor de ação', () => {
    for (const cores of [base, coresComContraste(base, 'ALTO', escuro)]) {
      const escolhas = [
        ...CODIGOS_DA_COR_DE_ACAO.flatMap((c) => ['#C2185B', '#FFEB3B', '#0A0A0A'].map((marca) => coresDaAcao(c, cores, variante, marca))),
        ...['#FFF59D', '#0A0A0A', '#FFFFFF', '#777777'].map((hex) => coresDaAcao('INDIGO', cores, variante, '#C2185B', hex)),
      ];
      for (const acao of escolhas) {
        const p = coresDoBotaoDeAcao(acao);
        expect(contraste(p.texto, p.fundo)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(p.texto, p.fundoAoPassar)).toBeGreaterThanOrEqual(4.5);
        // O cartão da atualização: texto e ícone sobre o fundo suave, e o "Enviar" sobre o cartão.
        expect(contraste(cores.texto, acao.acaoSuave)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(acao.acao, acao.acaoSuave)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(acao.acao, cores.superficie)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe.each(VARIANTES)('peças comuns no tema %s', (_nome, cores) => {
  const superficies = [cores.fundo, cores.superficie, cores.superficie2, cores.superficie3];

  it('Campo: rótulo em `texto` sobre qualquer superfície e borda `bordaCampo` sobre o fundo `campo` e sobre o cartão em volta', () => {
    for (const s of superficies) expect(contraste(cores.texto, s)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.bordaCampo, cores.campo)).toBeGreaterThanOrEqual(3);
    // O contorno separa o campo do cartão onde ele está (fundo da tela, cartão e bloco dentro do cartão), não só do miolo.
    for (const s of [cores.fundo, cores.superficie, cores.superficie2]) expect(contraste(cores.bordaCampo, s)).toBeGreaterThanOrEqual(3);
    expect(contraste(cores.textoSuave, cores.campo)).toBeGreaterThanOrEqual(4.5);
  });

  it('ChipDeTag: nome ≥ 4,5:1 e a pílula (fundo ou contorno) ≥ 3:1 em qualquer superfície em volta, inclusive a linha marcada', () => {
    const atras = superficiesDoChip(cores);
    for (const cor of [...COR_DAS_TAGS.map((c) => c.valor), '#000000', '#FFFFFF', '#808080', '#FFFF00', '#0000FF', '#336699']) {
      for (const onde of [cores.superficie, cores.campo]) {
        const { fundo, texto, borda } = aparenciaDoChip(cor, onde, atras);
        expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
        for (const s of atras) expect(contraste(borda ?? fundo, s)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('AreaDeEnvio (23/12): título, formatos e erro legíveis em repouso, com o mouse em cima e com o arquivo por cima; contorno ≥ 3:1', () => {
    for (const s of [cores.superficie2, cores.sobre]) {
      for (const cor of [cores.texto, cores.textoSuave, cores.perigo]) expect(contraste(cor, s)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.bordaCampo, s)).toBeGreaterThanOrEqual(3);
    }
    for (const cor of [cores.acao, cores.textoSuave, cores.perigo]) expect(contraste(cor, cores.acaoSuave)).toBeGreaterThanOrEqual(4.5);
  });

  it('EscolhaEmFolha: o botão é um campo (fundo `campo`, borda `bordaCampo`, rótulo suave e valor em `texto`)', () => {
    expect(contraste(cores.bordaCampo, cores.campo)).toBeGreaterThanOrEqual(3);
    expect(contraste(cores.texto, cores.campo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.textoSuave, cores.campo)).toBeGreaterThanOrEqual(4.5);
    // Pressionado ou hover: `superficie3`.
    expect(contraste(cores.texto, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.textoSuave, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
  });

  it('EscolhaEmCartoes neutra: texto e gasto ≥ 4,5:1 nos dois estados; contorno do escolhido, círculo e ✓ ≥ 3:1', () => {
    for (const escolhido of [true, false]) {
      const { fundo, borda } = coresDoCartaoNeutro(cores, escolhido);
      // Sem escolha, o mouse em cima leva o fundo a `sobre`.
      for (const f of [fundo, cores.sobre]) {
        for (const cor of [cores.texto, cores.textoSuave]) expect(contraste(cor, f)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(escolhido ? cores.texto : cores.bordaCampo, f)).toBeGreaterThanOrEqual(3);
      }
      if (escolhido) for (const s of [fundo, cores.superficie]) expect(contraste(borda, s)).toBeGreaterThanOrEqual(3);
    }
    expect(contraste(cores.superficie, cores.texto)).toBeGreaterThanOrEqual(3);
  });

  it('Escolha e SeletorDeNota sem resposta: o contorno `bordaCampo` ≥ 3:1 contra o cartão e contra o próprio fundo (`superficie2`, que quase some no escuro)', () => {
    for (const s of [cores.superficie, cores.superficie2]) expect(contraste(cores.bordaCampo, s)).toBeGreaterThanOrEqual(3);
  });

  it('faixas (Tabela, Folha, PainelConfirmacao): título e cabeçalho de coluna sobre `superficie3`', () => {
    expect(contraste(cores.texto, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.textoSuave, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
  });

  it('Abas: rótulo da aba inativa (`textoSuave`) sobre o fundo e sobre o cartão', () => {
    expect(contraste(cores.textoSuave, cores.fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.textoSuave, cores.superficie)).toBeGreaterThanOrEqual(4.5);
  });

  it('Abas: contagem neutra (`texto` sobre `superficie3`) e ícone de problema em `perigo`/`atencao` ≥ 3:1 sobre o fundo e o cartão', () => {
    expect(contraste(cores.texto, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
    for (const cor of [cores.perigo, cores.atencao]) for (const s of [cores.fundo, cores.superficie]) expect(contraste(cor, s)).toBeGreaterThanOrEqual(3);
  });

  it('BuscaGlobal: estrela marcada (`atencao`) e desmarcada (`textoSuave`) ≥ 3:1 sobre a folha e o hover `superficie2`; "Buscar" e atalho em `textoSuave` sobre `campo` e `superficie2`', () => {
    for (const cor of [cores.atencao, cores.textoSuave]) for (const s of [cores.superficie, cores.superficie2]) expect(contraste(cor, s)).toBeGreaterThanOrEqual(3);
    for (const s of [cores.campo, cores.superficie2]) expect(contraste(cores.textoSuave, s)).toBeGreaterThanOrEqual(4.5);
  });

  it('Selo normal (`neutro`, sem pílula): texto secundário e o "●" do `ponto` direto sobre qualquer superfície, inclusive a `faixaForte` do exercício', () => {
    // O ponto do neutro usa a mesma `textoSuave` do texto: ≥ 4,5:1 já cobre o ≥ 3:1 de marca não textual.
    for (const s of [...superficies, cores.painel, cores.faixaForte]) expect(contraste(cores.textoSuave, s)).toBeGreaterThanOrEqual(4.5);
  });

  it('Selo de situação: texto e ponto na cor da situação sobre o fundo `*Suave` opaco', () => {
    for (const [tom, fundo] of [[cores.sucesso, cores.sucessoSuave], [cores.atencao, cores.atencaoSuave], [cores.perigo, cores.perigoSuave]]) {
      expect(contraste(tom, fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('Botao fantasma com o mouse em cima: `texto` sobre a superfície elevada (`superficie2`)', () => {
    expect(contraste(cores.texto, cores.superficie2)).toBeGreaterThanOrEqual(4.5);
  });

  it('Alerta: texto na cor do tom sobre o fundo opaco `tingido` (não depende de onde a caixa está)', () => {
    for (const tom of [cores.perigo, cores.atencao, cores.sucesso]) {
      expect(contraste(tom, tingido(tom, cores.superficie))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('IconeBotao moldura: borda `bordaCampo` ≥ 3:1 contra o cartão e contra a faixa onde fica (o ⋯ e o X da Folha)', () => {
    for (const s of [cores.fundo, cores.superficie, cores.superficie3]) expect(contraste(cores.bordaCampo, s)).toBeGreaterThanOrEqual(3);
  });

  // 26/11: o destrutivo é tonal (`perigo` e o nome antigo `perigoTexto`), o desenho do "Sair sem salvar" (antes, D7 de
  // 17/11: só contorno, sem fundo). O fundo é opaco, então o rótulo não depende de onde o botão está.
  it('Botao perigo tonal: rótulo e ícone `perigo` ≥ 4,5:1 sobre o fundo `perigoSuave`; contorno (repouso e hover) ≥ 3:1 contra o fundo e as superfícies', () => {
    const p = coresDoBotaoDePerigo(cores);
    expect(p).toMatchObject({ fundo: cores.perigoSuave, texto: cores.perigo, bordaAoPassar: cores.perigo });
    expect(p.fundo).toMatch(/^#[0-9A-F]{6}$/i);
    expect(contraste(p.texto, p.fundo)).toBeGreaterThanOrEqual(4.5);
    for (const s of superficies) {
      expect(contraste(p.borda, s)).toBeGreaterThanOrEqual(3);
      expect(contraste(p.bordaAoPassar, s)).toBeGreaterThanOrEqual(3);
    }
  });

  // 11/12: o "Sair sem salvar" da janela única (`PainelConfirmacao variante="saida"`) é o perigo discreto: rótulo e lixeira
  // `perigo` sem fundo sobre o painel (`superficie`); mouse em cima, o fundo `perigoSuave` do tonal (par conferido acima).
  it('"Sair sem salvar" discreto: rótulo `perigo` ≥ 4,5:1 sobre o painel e sobre o fundo do hover', () => {
    expect(contraste(cores.perigo, cores.superficie)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.perigo, cores.perigoSuave)).toBeGreaterThanOrEqual(4.5);
  });

  it('Botao primario neutro (D7): rótulo `fundo` sobre o fundo `texto` e sobre o hover ≥ 4,5:1; o botão ≥ 3:1 contra onde fica', () => {
    const p = coresDoBotaoPrincipal(cores);
    expect(p).toMatchObject({ fundo: cores.texto, texto: cores.fundo });
    expect(contraste(p.texto, p.fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(p.texto, p.fundoAoPassar)).toBeGreaterThanOrEqual(4.5);
    // Na pílula do Próximo passo também (tingido de atenção ou de perigo).
    for (const s of [cores.fundo, cores.superficie, cores.superficie2, cores.superficie3, cores.atencaoSuave, cores.perigoSuave]) {
      expect(contraste(p.fundo, s)).toBeGreaterThanOrEqual(3);
      expect(contraste(p.fundoAoPassar, s)).toBeGreaterThanOrEqual(3);
    }
  });

  // D12 (17/11): ação de apoio que precisa ser achada ("Usar receita", "Modelos prontos" e "Adicionar refeição" da dieta).
  // O fundo é o tingido de 12% **opaco**, composto sobre o cartão (`informacaoSuave`): o rótulo dá 4,89 no Claro e na
  // Areia e 5,04 no Escuro em qualquer lugar. Translúcido não serviria: 12% composto sobre a página dá 3,63 (Claro) e
  // 3,08 (Areia), e sobre o bloco dentro do cartão (`superficie2`) 4,33 e 4,30. Mouse em cima ou apertado: contorno `informacao`.
  // Visual-ponytail (17/11): o `destaque` virou o botão de AÇÃO, na cor de ação (índigo por padrão) sobre `acaoSuave`.
  it('Botao ação: rótulo e ícone `acao` ≥ 4,5:1 sobre o fundo opaco `acaoSuave`; contorno do hover ≥ 3:1 onde o botão fica', () => {
    expect(cores.acaoSuave).toMatch(/^#[0-9A-F]{6}$/i);
    expect(contraste(cores.acao, cores.acaoSuave)).toBeGreaterThanOrEqual(4.5);
    for (const s of [cores.fundo, cores.superficie, cores.superficie2, cores.acaoSuave]) expect(contraste(cores.acao, s)).toBeGreaterThanOrEqual(3);
  });

  // D9 (17/11): cinco papéis; texto e ícone informativo ≥ 4,5:1 sobre o cartão e sobre a própria pílula (12%), e o ponto,
  // a barra e a faixa lateral ≥ 3:1 sobre o poço e o hover (`CartaoMini`, `ExercicioAluno`).
  it.each(['sucesso', 'atencao', 'perigo', 'informacao', 'conquista'] as const)('situação %s: ≥ 4,5:1 sobre o cartão e o tingido de 12%%; marca ≥ 3:1 no poço e na faixa', (papel) => {
    const cor = cores[papel];
    const pilula = cores[`${papel}Suave`];
    expect(pilula).toBe(tingidoDaPilula(cor, cores.superficie));
    expect(contraste(cor, cores.superficie)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cor, pilula)).toBeGreaterThanOrEqual(4.5);
    for (const s of [cores.superficie2, cores.superficie3]) expect(contraste(cor, s)).toBeGreaterThanOrEqual(3);
  });

  it('anel dos créditos do Over (23/12): arco e trilho sem saldo ≥ 3:1 na janela, no topo da folha e com o mouse em cima; barra no balão', () => {
    for (const s of [cores.superficie, cores.superficie2, cores.superficie3, cores.sobreNaFaixa]) {
      for (const cor of [cores.sucesso, cores.atencao, cores.perigo]) expect(contraste(cor, s)).toBeGreaterThanOrEqual(3);
    }
    for (const s of [cores.superficie, cores.superficie3]) expect(contraste(cores.bordaCampo, s)).toBeGreaterThanOrEqual(3);
  });

  it('pílulas de situação: o número e o texto que ficam por cima seguem em `texto`/`textoSuave` ≥ 4,5:1 (Próximo passo, série em andamento)', () => {
    for (const fundo of [cores.sucessoSuave, cores.atencaoSuave, cores.perigoSuave, cores.informacaoSuave, cores.conquistaSuave]) {
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('item de perigo do menu ⋯ (`ItemDeLista perigo`, texto vermelho sem caixa) e Botao secundário: `perigo` e `texto` sobre o cartão, o hover (`superficie2`), a faixa e o fundo', () => {
    for (const s of [cores.fundo, cores.superficie, cores.superficie2, cores.superficie3]) {
      expect(contraste(cores.perigo, s)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.texto, s)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('QuadroKanban com movimento reduzido: borda `anelFoco` do cartão arrastado ≥ 3:1 sobre o cartão e a coluna', () => {
    for (const s of [cores.superficie, cores.superficie2]) expect(contraste(cores.anelFoco, s)).toBeGreaterThanOrEqual(3);
  });

  it('BotaoMarcar desabilitado (prévia e número inválido num já feito): faixa `superficie3`; o ✓ só no já feito, `textoSuave` ≥ 4,5:1 (sem opacidade)', () => {
    for (const feito of [false, true]) {
      const c = coresDoMarcar(cores, { feito, desabilitado: true, pressionado: false });
      expect(c.fundo).toBe(cores.superficie3);
      expect(c.icone).toBe(feito ? cores.textoSuave : null);
    }
    expect(contraste(cores.textoSuave, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
  });

  it('BotaoMarcar feito (neutro) e feito agora (verde): ✓ ≥ 3:1 sobre o fundo e o contorno ≥ 3:1 sobre o cartão', () => {
    const feito = coresDoMarcar(cores, { feito: true, desabilitado: false, pressionado: false });
    const agora = coresDoMarcar(cores, { feito: true, agora: true, desabilitado: false, pressionado: false });
    expect(feito).toEqual({ borda: cores.bordaCampo, fundo: cores.superficie3, icone: cores.textoSuave });
    expect(agora).toEqual({ borda: cores.sucesso, fundo: cores.sucessoSuave, icone: cores.sucesso });
    for (const c of [feito, agora]) {
      expect(contraste(c.icone!, c.fundo)).toBeGreaterThanOrEqual(3);
      for (const s of [cores.superficie, cores.superficie2]) expect(contraste(c.borda, s)).toBeGreaterThanOrEqual(3);
    }
  });

  it('desabilitado (D3): fundo `superficie3`, texto e ícone `textoSuave` ≥ 4,5:1, sem a marca nem opacidade', () => {
    const c = coresDoDesabilitado(cores);
    expect(c).toEqual({ fundo: cores.superficie3, borda: cores.borda, texto: cores.textoSuave });
    expect(contraste(c.texto, c.fundo)).toBeGreaterThanOrEqual(4.5);
    // O botão fantasma desabilitado fica sem fundo: o texto cai direto no cartão e no fundo da tela.
    for (const s of [cores.fundo, cores.superficie]) expect(contraste(c.texto, s)).toBeGreaterThanOrEqual(4.5);
  });

  it('Cabecalho: selo "Sem conexão" com ícone (neutro sobre `tingido`)', () => {
    expect(contraste(cores.neutro, tingido(cores.neutro, cores.superficie))).toBeGreaterThanOrEqual(4.5);
  });

  // Marcas de exemplo: a neutra e tons claros, escuros e saturados que um treinador pode escolher.
  it.each([MARCA_NEUTRA, '#E11D48', '#2563EB', '#FACC15', '#16A34A', '#F5F5F5', '#111111'])(
    'ListaDeExercicios: item escolhido com borda, número e chevron em `marcaTexto` (marca %s)',
    (marca) => {
      const m = marcaParaTexto(marca, cores.superficie3);
      // Fundo do item escolhido (`superficie`), dos outros itens (`superficie2`/`superficie3`) e da coluna em volta.
      expect(contraste(m, cores.superficie)).toBeGreaterThanOrEqual(4.5);
      for (const s of [cores.superficie2, cores.superficie3]) expect(contraste(m, s)).toBeGreaterThanOrEqual(3);
      // Item com erro: borda `perigo` sobre o item e a coluna.
      for (const s of [cores.superficie2, cores.superficie3]) expect(contraste(cores.perigo, s)).toBeGreaterThanOrEqual(3);
    },
  );

  it('botão do canto da foto na ficha: câmera em `texto` sobre `superficie`, borda `bordaCampo` ≥ 3:1 contra o cartão', () => {
    expect(contraste(cores.texto, cores.superficie)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.texto, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.bordaCampo, cores.superficie)).toBeGreaterThanOrEqual(3);
  });

  it.each([false, true])('Switch (ligado = %s): botão contra o trilho e trilho contra qualquer superfície ≥ 3:1', (ligado) => {
    const { trilho, botao } = coresDoInterruptor(cores, ligado);
    expect(contraste(botao, trilho)).toBeGreaterThanOrEqual(3);
    for (const s of superficies) expect(contraste(trilho, s)).toBeGreaterThanOrEqual(3);
  });

  it('Switch desabilitado: o cinza do desabilitado, sem a cor de ação; o botão `textoSuave` ≥ 4,5:1 sobre o trilho', () => {
    for (const ligado of [false, true]) {
      const { trilho, botao, borda } = coresDoInterruptor(cores, ligado, true);
      expect({ trilho, borda }).toEqual({ trilho: cores.superficie3, borda: cores.borda });
      expect(contraste(botao, trilho)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('camada da foto na ficha sobre as iniciais (`superficie2`): ícone branco ≥ 4,5:1 e hover ≥ 3:1', () => {
    const composta = sobreposta(...corDe(CAMADA_DA_FOTO.fundo), cores.superficie2);
    expect(contraste(CAMADA_DA_FOTO.icone, composta)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(CAMADA_DA_FOTO.icone, sobreposta(...corDe(CAMADA_DA_FOTO.sobre), composta))).toBeGreaterThanOrEqual(3);
  });

  it('treinos concluídos (11/12): nota e observação do aluno, selo de recordes e séries na cor', () => {
    // Bloco do aluno: rótulo em `atencao` e texto do corpo em `texto` sobre o `atencaoSuave`; a borda forte (`atencao`) ≥ 3:1 sobre ele.
    expect(contraste(cores.texto, cores.atencaoSuave)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.atencao, cores.atencaoSuave)).toBeGreaterThanOrEqual(4.5);
    // Selo de recordes: texto e troféu em `conquista` sobre o `conquistaSuave`.
    expect(contraste(cores.conquista, cores.conquistaSuave)).toBeGreaterThanOrEqual(4.5);
    // "8 de 9 séries" na linha da lista (cartão) e no quadro do registro (folha): verde e âmbar como texto.
    // Também com o mouse em cima da linha (`sobre`: opaco nas claras, translúcido sobre o cartão nas escuras).
    const sobreALinha = cores.sobre.startsWith('#') ? cores.sobre : sobreposta(...corDe(cores.sobre), cores.superficie);
    for (const s of [cores.superficie, cores.superficie2, sobreALinha]) for (const cor of [cores.sucesso, cores.atencao]) expect(contraste(cor, s)).toBeGreaterThanOrEqual(4.5);
  });
});

/** `rgba(r,g,b,a)` → [`#rrggbb`, a], para compor com `sobreposta`. */
function corDe(rgba: string): [string, number] {
  const [r, g, b, a] = (rgba.match(/[\d.]+/g) ?? []).map(Number);
  return [`#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`, a];
}

describe('camada da foto de perfil na ficha: a mesma nos temas, por cima de qualquer foto', () => {
  it.each(['#FFFFFF', '#F4D9C6', '#808080', '#000000'])('foto %s: ícone e anel de foco brancos ≥ 4,5:1, hover do botão ≥ 3:1', (foto) => {
    const composta = sobreposta(...corDe(CAMADA_DA_FOTO.fundo), foto);
    expect(contraste(CAMADA_DA_FOTO.icone, composta)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(CAMADA_DA_FOTO.icone, sobreposta(...corDe(CAMADA_DA_FOTO.sobre), composta))).toBeGreaterThanOrEqual(3);
  });
});

/**
 * Perfil da Comunidade (`comunidade/MolduraDaFoto`, amostras do `CartaoMeuPerfil`, dias treinados da `FolhaPerfilDoColega`):
 * as cinco cores do perfil pintam só anel, amostra e quadradinho (marcador ≥ 3:1, WCAG 1.4.11), nunca texto, em todos os
 * temas, com contraste alto e bordas reforçadas. O dia sem treino é só o contorno `borda`, e a forma (cheio × vazio) já distingue.
 */
describe.each(BASES.flatMap(([nome, base, escuro, variante]) => [false, true].map((alto): [string, Cores, VarianteDoTema] => [
  `${nome}${alto ? ', contraste alto e bordas reforçadas' : ''}`,
  alto ? coresComBordasReforcadas(coresComContraste(base, 'ALTO', escuro), true) : base,
  variante,
])))('cores do perfil no tema %s', (_nome, cores, variante) => {
  it.each(CORES_DO_PERFIL.map((c) => [c.nome, c.tom] as const))('%s: anel, amostra e dia treinado ≥ 3:1 sobre o fundo e as superfícies', (_cor, tom) => {
    for (const s of [cores.fundo, cores.superficie, cores.superficie2, cores.superficie3]) expect(contraste(corDoTomDoPerfil(tom, variante), s)).toBeGreaterThanOrEqual(3);
  });
});

/**
 * Cartão de indicador pintado (23/11): o `CartaoDeIndicador` com situação ou categoria leva o degradê e a borda da cor
 * (`ui/superficiePintada`); rótulo e número na cor só quando ela passa 4,5:1 sobre o ponto mais forte, senão `texto`.
 * Os pares do degradê nos 9 temas ficam em `tema/tokens.test.ts`; aqui, a regra da peça (lugar, zero, neutro).
 */
describe.each(BASES.flatMap(([nome, base, escuro, variante]) => [false, true].map((alto): [string, Cores, VarianteDoTema] => [
  `${nome}${alto ? ', contraste alto e bordas reforçadas' : ''}`,
  alto ? coresComBordasReforcadas(coresComContraste(base, 'ALTO', escuro), true) : base,
  variante,
])))('CartaoDeIndicador no tema %s', (_nome, cores, variante) => {
  it('RecadoDoTreinador (30/12): texto e título ≥ 4,5:1 e faixa e ícone ≥ 3:1 sobre o fundo opaco; o ícone do começo do recado sobre o cartão', () => {
    const { forte } = superficiePintada(cores.informacao, cores.superficie, variante, cores);
    expect(contraste(cores.texto, forte)).toBeGreaterThanOrEqual(4.5);
    for (const fundo of [forte, cores.superficie, cores.superficie2]) expect(contraste(cores.informacao, fundo)).toBeGreaterThanOrEqual(3);
  });

  it.each(['pagina', 'cartao'] as const)('%s: com cor, pintado sobre a base do lugar; rótulo, número e detalhe ≥ 4,5:1, ponto ≥ 3:1', (lugar) => {
    for (const tom of ['sucesso', 'atencao', 'perigo', 'informacao', 'conquista'] as const) {
      const a = aparenciaDoIndicador(cores[tom], 'valor', lugar, cores, variante);
      expect(a.fundo).toBe(lugar === 'cartao' ? cores.superficie2 : cores.superficie);
      expect(a.pintura?.base).toBe(a.fundo);
      const forte = a.pintura?.forte ?? '';
      expect(a.marca).toBe(cores[tom]);
      expect(contraste(a.marca ?? '', forte)).toBeGreaterThanOrEqual(3);
      for (const texto of [a.rotulo, a.valor, cores.textoSuave]) expect(contraste(texto, forte)).toBeGreaterThanOrEqual(4.5);
    }
  });

  // ficha: resumo em cartões (24/11): Treinos registrados (azul) e Atualização sem situação (ciano) usam o destaque de
  // indicador como cor de categoria, no poço do `Cartao` (`lugar="cartao"`); a paleta de destaque não acompanha o contraste alto.
  it.each(['azul', 'ciano'] as const)('Resumo da ficha: destaque %s como categoria no poço: marca ≥ 3:1, rótulo, número e detalhe ≥ 4,5:1, borda separa do poço', (funcao) => {
    const cor = coresDeDestaque(cores, variante)[funcao].cor;
    const a = aparenciaDoIndicador(cor, 'valor', 'cartao', cores, variante);
    const forte = a.pintura?.forte ?? '';
    expect(a.marca).toBe(cor);
    expect(contraste(cor, forte)).toBeGreaterThanOrEqual(3);
    for (const texto of [a.rotulo, a.valor, cores.textoSuave]) expect(contraste(texto, forte)).toBeGreaterThanOrEqual(4.5);
    expect(a.borda).toBe(cores.divisor); // borda neutra (26/11): a cor fica no ponto e no valor
  });

  it('zero, indisponível e neutro: sem pintura, contorno `divisor`, número legível', () => {
    for (const estado of ['zero', 'indisponivel'] as const) {
      const a = aparenciaDoIndicador(cores.perigo, estado, 'pagina', cores, variante);
      expect(a).toMatchObject({ pintura: null, marca: null, borda: cores.divisor, valor: cores.textoSuave });
      expect(contraste(a.valor, a.fundo)).toBeGreaterThanOrEqual(4.5);
    }
    expect(aparenciaDoIndicador(null, 'valor', 'cartao', cores, variante)).toMatchObject({ pintura: null, marca: null, borda: cores.divisor, valor: cores.texto, rotulo: cores.textoSuave });
  });
});

/**
 * Avisos pintados (24/11, sem a faixa lateral): o "Próximo passo" do Início (solto na página, `superficie`; âmbar, ou
 * `perigo` no atraso), a pergunta da duração curta do Concluir treino (no poço `superficie2` da Folha, âmbar) e o aviso
 * do rodapé (`ui/Aviso`: sucesso, atenção e erro sobre `superficie2`, com o ícone no lugar da bolinha). Rótulo na
 * cor (`p.texto`), texto da pendência (`texto`) e linha do aviso (`textoSuave`) ≥ 4,5:1 e a bolinha ≥ 3:1 sobre o ponto
 * mais forte do degradê, em todos os temas, com contraste alto e bordas reforçadas.
 */
describe.each(BASES.flatMap(([nome, base, escuro, variante]) => [false, true].map((alto): [string, Cores, VarianteDoTema] => [
  `${nome}${alto ? ', contraste alto e bordas reforçadas' : ''}`,
  alto ? coresComBordasReforcadas(coresComContraste(base, 'ALTO', escuro), true) : base,
  variante,
])))('avisos pintados no tema %s', (_nome, cores, variante) => {
  it.each([
    ['Próximo passo, pendência', 'atencao', 'superficie'],
    ['Próximo passo, atraso', 'perigo', 'superficie'],
    ['pergunta do Concluir treino', 'atencao', 'superficie2'],
    // Aviso da meta na série do aluno (`aluno/LinhaDaSerie`, C04 de 08/12): texto em `texto`, ícone na cor, sobre `superficie`.
    ['aviso da meta da série', 'atencao', 'superficie'],
    // Toast do rodapé (`ui/Aviso`): mensagem e ação em `texto`, fechar em `textoSuave`, ícone na cor, sobre `superficie2`.
    ['aviso do rodapé, sucesso', 'sucesso', 'superficie2'],
    ['aviso do rodapé, atenção', 'atencao', 'superficie2'],
    ['aviso do rodapé, erro', 'perigo', 'superficie2'],
  ] as const)('%s: rótulo, texto e aviso ≥ 4,5:1, bolinha ≥ 3:1', (_peca, tom, base) => {
    const p = superficiePintada(cores[tom], cores[base], variante, cores);
    for (const texto of [p.texto, cores.texto, cores.textoSuave]) {
      expect(contraste(texto, p.forte)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(texto, p.base)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contraste(cores[tom], p.forte)).toBeGreaterThanOrEqual(3);
  });
});

/** Cor com alfa sobre um fundo opaco (o que o aparelho pinta), para conferir o contraste de um fundo translúcido. */
function sobreposta(cor: string, alfa: number, base: string): string {
  const a = parseInt(cor.slice(1), 16);
  const b = parseInt(base.slice(1), 16);
  const canal = (d: number) => Math.round(((b >> d) & 255) * (1 - alfa) + ((a >> d) & 255) * alfa);
  return `#${[16, 8, 0].map((d) => canal(d).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Telas do aluno revistas na reunião de 30/10 (A8 a A12): série do exercício, dieta, lista de compras e variação do peso.
 * Achado: a lista de compras esmaecia o item comprado (opacidade 0,6), o que deixava o texto a 2,8–4,2:1; agora o item
 * fica com a cor cheia, riscado e no fim do grupo (o selo "Comprado" saiu em 25/11). Os pares abaixo são os que essas telas usam.
 */
describe.each(VARIANTES)('telas do aluno (reunião de 30/10) no tema %s', (_nome, cores) => {
  /** Fundo da série feita: `${sucesso}29` (alfa 0x29) sobre `superficie2` (`CartaoSerie`). */
  const serieFeita = sobreposta(cores.sucesso, 0x29 / 255, cores.superficie2);

  it('série: texto, texto suave e selos sobre a série a fazer (`superficie2`) e sobre a feita (verde translúcido)', () => {
    for (const fundo of [cores.superficie2, serieFeita]) {
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(4.5);
      // "Último registro", "Sugerido: … · origem", "Observação desta série", rótulos "Hoje".
      expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(4.5);
    }
    // "Ainda não registrado" (neutro) só na série a fazer; "Recorde" (sucesso) nas duas.
    expect(contraste(cores.neutro, cores.superficie2)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.sucesso, cores.superficie2)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.sucesso, serieFeita)).toBeGreaterThanOrEqual(4.5);
  });

  it('caixa da Meta e caixa da escolha da dieta: `texto` e `textoSuave` sobre `superficie3`, filete `bordaCampo` ≥ 3:1', () => {
    expect(contraste(cores.texto, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.textoSuave, cores.superficie3)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(cores.bordaCampo, cores.superficie3)).toBeGreaterThanOrEqual(3);
    expect(contraste(cores.bordaCampo, cores.superficie)).toBeGreaterThanOrEqual(3);
  });

  it('dieta: linhas rotuladas (Dose, Horário, Observação) e total da refeição sobre o cartão e o item', () => {
    for (const fundo of [cores.superficie, cores.superficie2]) {
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('lista de compras: item comprado com a cor cheia (riscado, sem selo) e a marca de origem (neutro) sobre o item', () => {
    for (const fundo of [cores.superficie2, cores.superficie3]) {
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.sucesso, fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.neutro, fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('variação do peso: seta e número em `texto`, "desde 12/10" e a legenda em `textoSuave`', () => {
    for (const fundo of [cores.superficie, cores.superficie2]) {
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe.each(BASES.flatMap(([nome, base, escuro, variante]) => [false, true].map((alto): [string, Cores, VarianteDoTema] => [
  `${nome}${alto ? ', contraste alto' : ''}`, coresComContraste(base, alto ? 'ALTO' : 'PADRAO', escuro), variante,
])))('NumeroDeDestaque no tema %s', (_nome, cores, variante) => {
  const destaques = coresDeDestaque(cores, variante);

  it('com destaque: número e faixa na cor da função, fundo tonalizado; o número passa 4,5:1 nele e no hover', () => {
    for (const f of FUNCOES_DE_DESTAQUE) {
      const a = aparenciaDoNumero(f, cores, destaques);
      expect(a).toEqual({ numero: destaques[f].cor, fundo: destaques[f].fundo, fundoSobre: destaques[f].fundoSobre, faixa: destaques[f].cor });
      expect(contraste(a.numero, a.fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(a.numero, a.fundoSobre)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.texto, a.fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('zero e sem dado: textoSuave legível, sem faixa nem tinta (D5); neutro em texto', () => {
    const apagado = aparenciaDoNumero('zero', cores, destaques);
    expect(aparenciaDoNumero('indisponivel', cores, destaques)).toEqual(apagado);
    expect(apagado).toEqual({ numero: cores.textoSuave, fundo: cores.superficie, fundoSobre: cores.superficie2, faixa: null });
    expect(contraste(apagado.numero, apagado.fundo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(apagado.numero, apagado.fundoSobre)).toBeGreaterThanOrEqual(4.5);
    expect(aparenciaDoNumero('neutro', cores, destaques).numero).toBe(cores.texto);
  });
});

describe.each(VARIANTES)('AreaDeFoto no tema %s', (_nome, cores) => {
  it('vazia: tracejado `bordaCampo` ≥ 3:1 e rótulo e dica ≥ 4,5:1 sobre `superficie2`', () => {
    expect(contraste(cores.bordaCampo, cores.superficie2)).toBeGreaterThanOrEqual(3);
    for (const texto of [cores.texto, cores.textoSuave]) expect(contraste(texto, cores.superficie2)).toBeGreaterThanOrEqual(4.5);
  });

  it('soltando: borda `acao` ≥ 3:1 e rótulo e dica ≥ 4,5:1 sobre `acaoSuave`', () => {
    expect(contraste(cores.acao, cores.acaoSuave)).toBeGreaterThanOrEqual(3);
    for (const texto of [cores.texto, cores.textoSuave]) expect(contraste(texto, cores.acaoSuave)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(Object.entries(CORES_DO_BALAO))('prévia do balão do WhatsApp (%s)', (_modo, c) => {
  it('texto, hora e o "Digite a mensagem…" ≥ 4,5:1 sobre o balão e sobre o trecho monoespaçado', () => {
    for (const fundo of [c.balao, c.codigo]) {
      expect(contraste(c.texto, fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(c.secundario, fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

// A exceção da 4.5 de `docs/design-e-front.md`: no intervalado, a cor é o esforço da fase (tiro, recuperação ou neutra).
describe.each(BASES)('fase do cardio intervalado no tema %s', (_nome, base, escuro, variante) => {
  it('texto e contagem ≥ 4,5:1 sobre a fase; contorno e barra ≥ 3:1 contra ela e contra a tela', () => {
    for (const cores of [base, coresComContraste(base, 'ALTO', escuro)]) {
      for (const fase of ['ESTIMULO', 'RECUPERACAO', 'AQUECIMENTO', null] as const) {
        const { pintada, contorno, destaque } = coresDaFase(fase, cores, variante);
        for (const fundo of pintada ? [pintada.forte, pintada.base] : [cores.superficie]) {
          for (const texto of [cores.texto, destaque]) expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
          expect(contraste(contorno, fundo)).toBeGreaterThanOrEqual(3);
        }
        expect(contraste(contorno, cores.fundo)).toBeGreaterThanOrEqual(3);
        // As barras do `DesenhoDoTreino`: no "Para o aluno" (`superficie2`) e na prévia da receita (`superficie`).
        for (const atras of [cores.superficie, cores.superficie2]) expect(contraste(contorno, atras)).toBeGreaterThanOrEqual(3);
      }
      // Pausado, o número fica em `textoSuave` no cartão neutro; o anel da meta e as barras da semana usam `informacao`.
      expect(contraste(cores.textoSuave, cores.superficie)).toBeGreaterThanOrEqual(4.5);
      for (const fundo of [cores.fundo, cores.superficie]) expect(contraste(cores.informacao, fundo)).toBeGreaterThanOrEqual(3);
    }
  });
});
