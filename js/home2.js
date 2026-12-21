/* Andaluz AI – personal-brand homepage: the hero's texts in the visitor's language and the hero chat box,
   which opens the full conversation with the Andaluz AI Personal Assistant (js/main.js). */
(function () {
  var T = {
    en: { t1: 'I’m here to', t2: 'solve your', t3: 'problems.',
      text: 'Tell me what you need, and let’s find the best solution together — quickly, practically and personalized.',
      c1: 'Fast answers', c2: 'Practical solutions', c3: 'Support across multiple areas', sub: 'Personal Assistant', ph: 'Type your message...',
      hello: 'Hello! I’m your Andaluz AI assistant. Tell me <b>your problem</b> or what you need to solve, and I’ll help you find the <b>best solution</b>.' },
    pt: { t1: 'Estou aqui para', t2: 'resolver os seus', t3: 'problemas.',
      text: 'Diga-me o que precisa e vamos encontrar juntos a melhor solução — de forma rápida, prática e personalizada.',
      c1: 'Respostas rápidas', c2: 'Soluções práticas', c3: 'Apoio em várias áreas', sub: 'Assistente Pessoal', ph: 'Escreva a sua mensagem...',
      hello: 'Olá! Sou o seu assistente Andaluz AI. Conte-me <b>o seu problema</b> ou o que precisa de resolver, e eu ajudo a encontrar a <b>melhor solução</b>.' },
    es: { t1: 'Estoy aquí para', t2: 'resolver tus', t3: 'problemas.',
      text: 'Dime qué necesitas y encontremos juntos la mejor solución: rápida, práctica y personalizada.',
      c1: 'Respuestas rápidas', c2: 'Soluciones prácticas', c3: 'Apoyo en muchas áreas', sub: 'Asistente personal', ph: 'Escribe tu mensaje...',
      hello: '¡Hola! Soy tu asistente de Andaluz AI. Cuéntame <b>tu problema</b> o lo que necesitas resolver y te ayudaré a encontrar la <b>mejor solución</b>.' },
    fr: { t1: 'Je suis là pour', t2: 'résoudre vos', t3: 'problèmes.',
      text: 'Dites-moi ce dont vous avez besoin et trouvons ensemble la meilleure solution — rapidement, concrètement et sur mesure.',
      c1: 'Réponses rapides', c2: 'Solutions pratiques', c3: 'Aide dans de nombreux domaines', sub: 'Assistant personnel', ph: 'Écrivez votre message...',
      hello: 'Bonjour ! Je suis votre assistant Andaluz AI. Parlez-moi de <b>votre problème</b> ou de ce que vous devez résoudre, et je vous aiderai à trouver la <b>meilleure solution</b>.' },
    de: { t1: 'Ich bin hier, um', t2: 'Ihre Probleme', t3: 'zu lösen.',
      text: 'Sagen Sie mir, was Sie brauchen, und wir finden gemeinsam die beste Lösung — schnell, praktisch und persönlich.',
      c1: 'Schnelle Antworten', c2: 'Praktische Lösungen', c3: 'Hilfe in vielen Bereichen', sub: 'Persönlicher Assistent', ph: 'Nachricht eingeben...',
      hello: 'Hallo! Ich bin Ihr Andaluz-AI-Assistent. Erzählen Sie mir von <b>Ihrem Problem</b> oder davon, was Sie lösen möchten, und ich helfe Ihnen, die <b>beste Lösung</b> zu finden.' },
    it: { t1: 'Sono qui per', t2: 'risolvere i tuoi', t3: 'problemi.',
      text: 'Dimmi di cosa hai bisogno e troviamo insieme la soluzione migliore — in modo rapido, pratico e personalizzato.',
      c1: 'Risposte rapide', c2: 'Soluzioni pratiche', c3: 'Supporto in molti ambiti', sub: 'Assistente personale', ph: 'Scrivi il tuo messaggio...',
      hello: 'Ciao! Sono il tuo assistente Andaluz AI. Raccontami <b>il tuo problema</b> o cosa devi risolvere e ti aiuterò a trovare la <b>soluzione migliore</b>.' }
  };
  function apply() {
    var l = (document.documentElement.getAttribute('lang') || window.AZ_LANG || 'en').slice(0, 2);
    var d = T[l] || T.en;
    var i, els = document.querySelectorAll('[data-t]');
    for (i = 0; i < els.length; i++) els[i].textContent = d[els[i].getAttribute('data-t')] || T.en[els[i].getAttribute('data-t')];
    els = document.querySelectorAll('[data-t-html]');
    for (i = 0; i < els.length; i++) els[i].innerHTML = d[els[i].getAttribute('data-t-html')];
    els = document.querySelectorAll('[data-t-ph]');
    for (i = 0; i < els.length; i++) els[i].setAttribute('placeholder', d[els[i].getAttribute('data-t-ph')]);
  }
  function start() {
    apply();
    // home-i18n.js sets <html lang> when the language is known or chosen: follow it.
    if (window.MutationObserver) new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

    var form = document.getElementById('heroChat'), box = document.getElementById('heroMessage');
    if (!form) return;
    function open(then) {
      if (!window.AZ_openAssistant) return;
      window.AZ_openAssistant(then);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = (box.value || '').trim();
      box.value = '';
      open({ text: text });
    });
    document.getElementById('heroAttach').addEventListener('click', function () { open({ attach: true }); });
    document.getElementById('heroMic').addEventListener('click', function () { open({ mic: true }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
