/* Configuração da landing. O pixel do Meta fica vazio por decisão (04/12/2026) e, para religá-lo, veja
   docs/planos/landing-lista-de-espera.md (ID, CSP e texto do aviso).
   O modo da página (WhatsApp ou criar conta) vem da API: o index.html nasce no WhatsApp (data-estado="whatsapp") e o site.js
   troca para "conta" só quando a configuração pública responde cadastroAberto: true. */
window.OT_CONFIG = {
  // Configuração pública da API (GET, CORS só do www): só o campo cadastroAberto é lido. Vazio: a página fica no WhatsApp.
  configuracao: 'https://overtraining.app/api/publico/configuracao',
  // Contador da página de download (GET, CORS só do www): {treinadores, alunos}. Vazio ou com falha: o bloco não aparece.
  numeros: 'https://overtraining.app/api/publico/numeros',
  // ID de medição do GA4, no formato G-XXXXXXXXXX. Vazio: o GA4 não é carregado.
  ga4: 'G-9BF3WKKYS7',
  // ID do pixel do Meta, só números. Vazio: o pixel não é carregado.
  metaPixel: ''
};
