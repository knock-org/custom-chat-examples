// The Eagle, as one inline script: for Webflow's MCP (add_inline_site_script, 2,000 characters at most) or any
// "custom code" field.
import('https://cdn.jsdelivr.net/gh/knock-org/custom-chat-examples@v0.4.0/eagle/src/loader.js').then(function (m) {
  m.startEagle({
    magicLinkId: 'YOUR_MAGIC_LINK_ID', // leave out to use your Knock tag's own chat link
    brandName: 'Acme',
    agentName: 'Acme AI',
    links: { sales: 'SALES_MAGIC_LINK_ID' }, // buttons: data-knock-chat-link="sales"
  });
});
