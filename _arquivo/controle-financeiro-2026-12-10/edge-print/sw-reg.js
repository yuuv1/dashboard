/* Registro do service worker do Edge Print (escopo ./edge-print/). */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(reg => { /* Edge Print SW ativo */ })
      .catch(err => { /* registro falhou, app ainda funciona pela rede */ });
  });
}
