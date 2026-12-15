import {
  contarVariaveisTemplateMeta,
  htmlParaWhatsapp,
  montarLinkWaMe,
  removerEmojisForaDoBmp,
  renderizarPreviaDeExemplo,
  renderizarTags,
  renderizarTemplateMetaComTags,
  ROTULO_TIPO_ENVIO,
  ROTULO_TIPO_LAYOUT,
  tagsDesconhecidas,
  tagsDoTipoLayout,
  whatsappParaEmail,
  whatsappParaHtml,
  type TipoLayout,
} from './tagsDeLayout';

describe('tagsDeLayout', () => {
  it('expõe rótulos em português para todos os tipos de layout e envio', () => {
    expect(ROTULO_TIPO_LAYOUT.ANIVERSARIO).toBe('Aniversário');
    expect(ROTULO_TIPO_LAYOUT.INTERESSADO).toBe('Interessados e proposta');
    expect(ROTULO_TIPO_LAYOUT.INADIMPLENCIA).toBe('Inadimplência');
    expect(ROTULO_TIPO_ENVIO.EMAIL).toBe('E-mail');
    expect(ROTULO_TIPO_ENVIO.WHATSAPP).toBe('WhatsApp');
    expect(ROTULO_TIPO_ENVIO.WHATSAPP_OFICIAL).toBe('WhatsApp Oficial');
    expect(ROTULO_TIPO_ENVIO.IMPRESSAO).toBe('Impressão');
  });

  it('catálogo de tags respeita LGPD (sem peso, dieta, CPF ou idade)', () => {
    const todosTipos: TipoLayout[] = [
      'ANIVERSARIO',
      'INTERESSADO',
      'BOAS_VINDAS_ACESSO',
      'ANAMNESE',
      'CONTRATO',
      'COBRANCA',
      'INADIMPLENCIA',
      'AGENDA',
      'REENGAJAMENTO',
      'SATISFACAO',
      'ALUNO_GERAL',
    ];
    for (const tipo of todosTipos) {
      const codigos = tagsDoTipoLayout(tipo).map((t) => t.codigo);
      expect(codigos).toContain('#CONSULTORIA.NOME#');
      expect(codigos).toContain('#PESSOA.PRIMEIRO_NOME#');
      for (const codigo of codigos) {
        expect(codigo).not.toMatch(/PESO|DIETA|CPF|IDADE|ENDERECO/);
      }
    }
    expect(tagsDoTipoLayout('ANIVERSARIO').map((t) => t.codigo)).toContain('#ANIVERSARIO.DIA_MES#');
    expect(tagsDoTipoLayout('INADIMPLENCIA').map((t) => t.codigo)).toContain('#COBRANCA.DIAS_ATRASO#');
  });

  it('renderizarTags substitui valores e escapa HTML quando solicitado', () => {
    const texto = 'Olá, #PESSOA.PRIMEIRO_NOME#! Bem-vindo à #CONSULTORIA.NOME#.';
    expect(
      renderizarTags(texto, {
        '#PESSOA.PRIMEIRO_NOME#': '<b>João</b>',
        '#CONSULTORIA.NOME#': 'Equipe & Força',
      }, true),
    ).toBe('Olá, &lt;b&gt;João&lt;/b&gt;! Bem-vindo à Equipe &amp; Força.');

    expect(
      renderizarTags(texto, {
        '#PESSOA.PRIMEIRO_NOME#': 'João',
        '#CONSULTORIA.NOME#': null,
      }, false),
    ).toBe('Olá, João! Bem-vindo à .');
  });

  it('renderizarPreviaDeExemplo usa o nome da consultoria e escapa HTML em e-mail', () => {
    const html = renderizarPreviaDeExemplo(
      '<p>Oi, #PESSOA.PRIMEIRO_NOME# da #CONSULTORIA.NOME#!</p>',
      'EMAIL',
      'A & B <Treinos>',
    );
    expect(html).toContain('Mariana');
    expect(html).toContain('A &amp; B &lt;Treinos&gt;');

    const whats = renderizarPreviaDeExemplo(
      'Olá, #PESSOA.PRIMEIRO_NOME#!\nEquipe #CONSULTORIA.NOME#',
      'WHATSAPP',
      'Saraiva Team',
    );
    expect(whats).toBe('Olá, Mariana!\nEquipe Saraiva Team');
  });

  it('renderizarTemplateMetaComTags e contarVariaveisTemplateMeta lidam com {{1}}..{{N}}', () => {
    const corpo = 'Oi {{1}}, sua cobrança de {{2}} vence em {{3}}. Repetindo {{1}}.';
    expect(contarVariaveisTemplateMeta(corpo)).toBe(3);
    expect(renderizarTemplateMetaComTags(corpo, ['#PESSOA.PRIMEIRO_NOME#', '', '#COBRANCA.VENCIMENTO#'])).toBe(
      'Oi #PESSOA.PRIMEIRO_NOME#, sua cobrança de {{2}} vence em #COBRANCA.VENCIMENTO#. Repetindo #PESSOA.PRIMEIRO_NOME#.',
    );
    expect(contarVariaveisTemplateMeta('Sem variáveis')).toBe(0);
  });

  it('tagsDesconhecidas retorna somente tags fora da lista permitida sem duplicar', () => {
    const permitidas = tagsDoTipoLayout('ANIVERSARIO');
    expect(
      tagsDesconhecidas(
        'Oi #PESSOA.PRIMEIRO_NOME#, #FOO.BAR#, #COBRANCA.VALOR# e #FOO.BAR#',
        permitidas,
      ),
    ).toEqual(['#FOO.BAR#', '#COBRANCA.VALOR#']);
  });

  it('whatsappParaHtml escapa HTML e converte negrito, itálico, tachado, código e quebras', () => {
    const html = whatsappParaHtml('Oi <script>x</script> *negrito* _itálico_ ~riscado~\n```codigo *cru*```');
    expect(html).toBe(
      'Oi &lt;script&gt;x&lt;/script&gt; <b>negrito</b> <i>itálico</i> <s>riscado</s><br><code>codigo *cru*</code>',
    );
  });

  it('htmlParaWhatsapp e whatsappParaEmail convertem nos dois sentidos', () => {
    const whats = htmlParaWhatsapp('<p>Olá <strong>Mariana</strong>, confira <em>seu plano</em>!</p><p>Até já.</p>');
    expect(whats).toBe('Olá *Mariana*, confira _seu plano_!\n\nAté já.');

    const email = whatsappParaEmail('Olá *Mariana*\nTudo _certo_?\n\nAté já!');
    expect(email).toBe('<p>Olá <strong>Mariana</strong><br>Tudo <em>certo</em>?</p>\n<p>Até já!</p>');
  });

  it('removerEmojisForaDoBmp remove 🎉 e colapsa espaços duplos preservando acentos', () => {
    expect(removerEmojisForaDoBmp('Feliz aniversário, João! 🎉 Tudo de bom 🚀💪')).toBe(
      'Feliz aniversário, João! Tudo de bom',
    );
    expect(removerEmojisForaDoBmp('Parabéns 🎉 , atenção!')).toBe('Parabéns, atenção!');
  });

  it('montarLinkWaMe normaliza telefone brasileiro e limpa emojis fora do BMP', () => {
    expect(montarLinkWaMe('(41) 99999-8888', 'Parabéns 🎉 João!')).toBe(
      `https://wa.me/5541999998888?text=${encodeURIComponent('Parabéns João!')}`,
    );
    expect(montarLinkWaMe('5541999998888', 'Oi!')).toBe(
      `https://wa.me/5541999998888?text=${encodeURIComponent('Oi!')}`,
    );
    expect(montarLinkWaMe('123', 'Oi!')).toBeNull();
    expect(montarLinkWaMe('41999998888', '🎉')).toBeNull();
  });

  it('montarLinkWaMe não põe 55 na frente de número de outro país (revisão de 15/12)', () => {
    const link = (t: string) => montarLinkWaMe(t, 'Oi!');
    const com = (n: string) => `https://wa.me/${n}?text=${encodeURIComponent('Oi!')}`;
    expect(link('+598 91234567')).toBe(com('59891234567'));
    expect(link('+56 9 1234 5678')).toBe(com('56912345678'));
    expect(link('+1 202 555 0100')).toBe(com('12025550100'));
    expect(link('+7 916 123 4567')).toBe(com('79161234567'));
    expect(link('+55 41 99999-8888')).toBe(com('5541999998888'));
  });

  it('montarLinkWaMe tira a vírgula que sobra quando a tag do nome vem vazia', () => {
    const texto = (link: string | null) => decodeURIComponent(link!.split('?text=')[1]);
    expect(texto(montarLinkWaMe('41999998888', renderizarTags('Feliz aniversário, #PESSOA.PRIMEIRO_NOME#! Tudo de bom.', { '#PESSOA.PRIMEIRO_NOME#': '' }))))
      .toBe('Feliz aniversário! Tudo de bom.');
    expect(texto(montarLinkWaMe('41999998888', 'Oi, Ana! Valor R$ 450,00.'))).toBe('Oi, Ana! Valor R$ 450,00.');
  });

  it('tipo com tela de envio só oferece o que a tela preenche; os sem tela ficam com o catálogo largo', () => {
    const codigos = (tipo: Parameters<typeof tagsDoTipoLayout>[0]) => tagsDoTipoLayout(tipo).map((t) => t.codigo).sort();
    const base = ['#CONSULTORIA.NOME#', '#PESSOA.NOME#', '#PESSOA.PRIMEIRO_NOME#'];
    expect(codigos('SATISFACAO')).toEqual([...base].sort());
    expect(codigos('ANIVERSARIO')).toEqual([...base, '#ANIVERSARIO.DIA_MES#'].sort());
    expect(codigos('ANAMNESE')).toEqual([...base, '#LINK.ANAMNESE#'].sort());
    expect(codigos('BOAS_VINDAS_ACESSO')).toEqual([...base, '#LINK.APP#', '#LINK.ANAMNESE#', '#PESSOA.EMAIL#'].sort());
    expect(codigos('INTERESSADO')).toEqual([...base, '#PROPOSTA.PLANO#', '#PROPOSTA.VALOR#'].sort());
    expect(codigos('COBRANCA')).toEqual(expect.arrayContaining(['#DATA.HOJE#', '#LINK.VITRINE#', '#PLANO.NOME#', '#COBRANCA.VALOR#']));
  });
});
