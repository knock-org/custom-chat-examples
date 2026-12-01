// The Ask bar, as one inline script: for Webflow's MCP (add_inline_site_script, 2,000 characters at most) or any
// "custom code" field. Long answers go in the Designer (data-knock-answer), not here.
window.KnockAskBarConfig = {
  magicLinkId: 'YOUR_MAGIC_LINK_ID', // leave out to use your Knock tag's own chat link
  title: 'Ask Acme',
  agentName: 'Acme AI',
  brandName: 'Acme',
  links: { sales: 'SALES_MAGIC_LINK_ID' }, // buttons: data-knock-chat-link="sales"
  answers: {
    pricing: { question: 'How does pricing work?', answer: 'Acme is priced **per seat**, billed yearly.' },
  },
};
(function (s) {
  s.src = 'https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.4.0/ask-bar/dist/ask-bar.js';
  s.defer = true;
  document.head.appendChild(s);
})(document.createElement('script'));
