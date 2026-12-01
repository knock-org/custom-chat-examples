// The embedded chat, as one inline script: for Webflow's MCP (add_inline_site_script, 2,000 characters at most) or any
// "custom code" field. The page also needs a Div with the custom attribute data-knock-embed, and a height.
window.KnockEmbedConfig = {
  magicLinkId: 'YOUR_MAGIC_LINK_ID', // leave out to use your Knock tag's own chat link
  brandName: 'Acme',
  agentName: 'Acme AI',
  title: 'Acme',
  starters: ['What does Acme do?', 'Can I see a demo?'],
  links: { sales: 'SALES_MAGIC_LINK_ID' }, // buttons: data-knock-chat-link="sales"
};
(function (s) {
  s.src = 'https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.5.0/embedded/dist/embed.js';
  s.defer = true;
  document.head.appendChild(s);
})(document.createElement('script'));
