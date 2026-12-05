/* Configuração da landing. A site key do Turnstile é a do widget do Overtraining (www liberado em 05/12/2026); o pixel do Meta fica vazio por decisão
   (04/12/2026) e, para religá-lo, veja docs/planos/landing-lista-de-espera.md (ID, CSP e texto do aviso).
   O estado da página (lista de espera ou criar conta) fica no index.html,
   no atributo data-estado da tag <html>: "espera" ou "conta". */
window.OT_CONFIG = {
  // Endpoint da lista de espera na API
  api: 'https://overtraining.app/api/publico/lista-de-espera',
  // Chave pública (site key) do Turnstile. Vazia: o formulário não envia.
  turnstileSiteKey: '0x4AAAAAAFpuasIkwWCymo-l',
  // ID de medição do GA4, no formato G-XXXXXXXXXX. Vazio: o GA4 não é carregado.
  ga4: 'G-9BF3WKKYS7',
  // ID do pixel do Meta, só números. Vazio: o pixel não é carregado.
  metaPixel: ''
};
