$(function () {
  // Message box: a text area that grows with the text (typed or dictated), so the whole message
  // can be read and corrected before sending. Desktop: Enter sends, Shift+Enter adds a line.
  // Phones: Enter adds a line and the Send button sends, as in other messaging apps.
  (function () {
    var old = document.getElementById('chatMessage');
    if (!old || old.tagName !== 'INPUT') return;
    var ta = document.createElement('textarea');
    ['class', 'id', 'placeholder', 'aria-label', 'autocomplete'].forEach(function (a) {
      if (old.hasAttribute(a)) ta.setAttribute(a, old.getAttribute(a));
    });
    ta.rows = 1;
    ta.setAttribute('autocapitalize', 'sentences');
    old.parentNode.replaceChild(ta, old);
  })();
  var IS_TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function growBox(el) {
    el = el || document.getElementById('chatMessage');
    if (!el || el.tagName !== 'TEXTAREA') return;
    var vh = (window.visualViewport ? window.visualViewport.height : window.innerHeight) || 600;
    var max = Math.max(110, Math.round(vh * (IS_TOUCH ? 0.35 : 0.4)));
    var $bar = $(el).closest('.chat__bar');
    function fit() {
      el.style.height = 'auto';
      var h = Math.min(el.scrollHeight, max);
      el.style.height = h + 'px';
      el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
      return h;
    }
    if (!el.value) {   // empty: back to one line (the placeholder text must not count as content)
      $bar.removeClass('is-multi');
      el.style.height = ''; el.style.overflowY = 'hidden';
      return;
    }
    // A longer message gets the full width, with the buttons in a row underneath.
    if (fit() > 44 && !$bar.hasClass('is-multi')) { $bar.addClass('is-multi'); fit(); }
  }
  $.valHooks.textarea = { set: function (el, v) { el.value = v; setTimeout(function () { growBox(el); }, 0); return true; } };
  $(document).on('input', '#chatMessage', function () { growBox(this); });
  $(window).on('resize', function () { growBox(); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { growBox(); });
  $(document).on('keydown', '#chatMessage', function (e) {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229 || IS_TOUCH) return;
    e.preventDefault();
    var send = document.getElementById('chatSend');
    if (send) send.click();
  });
  $('#chatMessage').attr('enterkeyhint', IS_TOUCH ? 'enter' : 'send');
  $('<style>').text(
    'textarea.chat__text{resize:none;overflow-y:hidden;min-height:0;height:40px;padding:8px 2px !important;line-height:1.5;' +
    'white-space:pre-wrap;overflow-wrap:anywhere;align-self:flex-end;scrollbar-width:thin}' +
    '.chat__bar{align-items:flex-end;transition:border-radius .15s}.chat__bar.is-multi{flex-wrap:wrap;row-gap:4px;border-radius:22px}' +
    '.chat__bar.is-multi textarea.chat__text{order:-1;flex:1 0 100%;width:100%;padding:8px 10px 4px !important}.chat__bar.is-multi .chat__mic{margin-left:auto}' +
    '.chat__bar .chat__mic{margin-bottom:3px}' +
    '.bubble--user>div{white-space:pre-wrap;overflow-wrap:anywhere}' +
    '@media (pointer:coarse){textarea.chat__text{font-size:16px}}'
  ).appendTo('head');

  var $chips = $('.chip');
  var $cards = $('#grid [data-category]');
  var $mobileAgents = $('.mobile-agent[data-category]');
  var $search = $('#search');
  var $mobileSearch = $('#mobileSearch');
  var filter = 'all';

  function apply() {
    var qDesktop = $search.length ? $.trim($search.val()).toLowerCase() : '';
    var qMobile = $mobileSearch.length ? $.trim($mobileSearch.val()).toLowerCase() : '';

    $cards.each(function () {
      var $card = $(this);
      var okCat = filter === 'all' || $card.data('category') === filter;
      // Search in every site language, ignoring accents (js/page-agents.js); plain text match as a fallback.
      var okText = !qDesktop || (window.AZ_searchMatch ? window.AZ_searchMatch(this, qDesktop) : $card.text().toLowerCase().indexOf(qDesktop) > -1);
      $card.prop('hidden', !(okCat && okText));
    });

    $mobileAgents.each(function () {
      var $agent = $(this);
      var okCat = filter === 'all' || $agent.data('category') === filter;
      var okText = !qMobile || (window.AZ_searchMatch ? window.AZ_searchMatch(this, qMobile) : $agent.text().toLowerCase().indexOf(qMobile) > -1);
      $agent.prop('hidden', !(okCat && okText));
    });
    // Nothing found: a short message in the page language (agents.html #azNoResults).
    $('#azNoResults').prop('hidden', !$cards.length || $cards.filter(function () { return !this.hidden; }).length > 0);
  }

  $chips.on('click', function () {
    var $chip = $(this);
    var next = $chip.data('filter');
    $chips.removeClass('is-active');
    $chips.filter('[data-filter="' + next + '"]').addClass('is-active');
    filter = next;
    apply();
  });

  $search.on('input', apply);
  $(document).on('az:lang', function () { apply(); });   // the visitor changed the page language
  $mobileSearch.on('input', apply);

  var $chat = $('#chat');
  var $chatBubble = $('#chatBubble');
  var $chatSuggest = $('#chatSuggest');
  var $chatThread = $('#chatThread');
  var $suggestForm = $('#suggestForm');
  var $chatAttach = $('#chatAttach');
  var $chatAttachToggle = $('#chatAttachToggle');
  var $chatBody = $('#chatBody');

  // ---- Live AI agents (only the Chemist is connected for now) ----
  var LIVE_AGENTS = { 'chemist': 'api/chemist.php', 'naturopath': 'api/naturopath.php', 'accountant': 'api/accountant.php', 'scientist': 'api/scientist.php' };
  // Legal Advocate: prepared, switched on for everyone once the client's guidelines are in (test: ?legaltest=1).
  try {
    if (/[?&]legaltest=1\b/.test(location.search)) localStorage.setItem('az_legal_test', '1');
    if (/[?&]legaltest=0\b/.test(location.search)) localStorage.removeItem('az_legal_test');
    if (localStorage.getItem('az_legal_test') === '1') { LIVE_AGENTS.lawyer = 'api/lawyer.php'; LIVE_AGENTS['legal advocate'] = 'api/lawyer.php'; }
  } catch (e) {}
  // Andaluz AI Personal Assistant (homepage): one chat; each message goes to the right expert behind the scenes.
  LIVE_AGENTS['andaluz ai'] = 'api/assistant.php';
  var lastExpert = '';
  // Administrator window (admin.html): every agent talks through the protected administrator endpoint.
  var AZ_ADMIN = window.AZ_ADMIN || null;
  function azAdminAgents(list) {
    LIVE_AGENTS = {};
    (list || []).forEach(function (a) { LIVE_AGENTS[String(a.name).toLowerCase()] = 'api/admin-chat.php?agent=' + encodeURIComponent(a.key); });
  }
  if (AZ_ADMIN) azAdminAgents(AZ_ADMIN.agents);
  // Agents page: cards for the agents created in the administrator window (agents.html builds them from api/agent.php?list=1).
  window.AZ_addLiveAgent = function (name, endpoint) { if (!AZ_ADMIN) LIVE_AGENTS[String(name).toLowerCase()] = endpoint; };
  window.AZ_openPublicAgent = function (name) { openAgentChat(name); };
  window.AZ_refreshCards = function () { $cards = $('#grid [data-category]'); apply(); };
  function apiHeaders() {
    var h = { 'Content-Type': 'application/json' };
    if (AZ_ADMIN && AZ_ADMIN.csrf) h['X-AZ-CSRF'] = AZ_ADMIN.csrf;
    return h;
  }
  var currentAgent = '';
  var history = [];          // [{role, content}] sent to the API
  var pending = [];          // attachments waiting for the next message
  var busy = false;

  // Chat avatar per agent (others keep the default avatar)
  var AGENT_AVATARS = { 'naturopath': 'images/naturopath.jpg', 'andaluz ai': 'images/favicon.png' };
  function avatarFor() {
    return AGENT_AVATARS[String(currentAgent).toLowerCase()] || 'images/avatar.jpg';
  }
  function applyAvatar() {
    $('#chat .chat__avatar, #chatBody .chat__mini').attr('src', avatarFor());
  }
  // page-agents.js: the chat uses the picture the administrator gave the agent (its card photo), for every agent, also future ones.
  window.AZ_setAvatar = function (url) {
    if (!url || !currentAgent) return;
    AGENT_AVATARS[String(currentAgent).toLowerCase()] = url;
    applyAvatar();
  };

  function liveEndpoint() {
    return LIVE_AGENTS[String(currentAgent).toLowerCase()] || null;
  }

  // ---------------------------------------------------------------------------
  // Chat text in the visitor's language (live agents). The AI answers in the
  // user's language; this keeps the chat's own messages and labels in it too.
  // ---------------------------------------------------------------------------
  var I18N = {
    en: {
      hello_naturopath: 'Hello! I am your expert Naturopath. What can I do for you?',
      hello_chemist: 'Hello! I am your expert Chemist. What can I do for you?',
      aiAgent: 'AI agent', placeholder: 'Type a message...',
      attachTitle: 'Add an attachment', photo: 'Photo', video: 'Video', document: 'Document',
      thinking: 'Thinking', searching: 'Searching the web', readingSources: 'Reading sources',
      looking: 'Looking at your image', lookingVideo: 'Watching the video', lookingLink: 'Looking at the pictures from the link', writing: 'Writing the answer',
      searched: 'Searched the web', source: 'source', sources: 'sources', thought: 'Thought', done: 'Done', stopped: 'Stopped',
      sourcesTitle: 'Sources', prayerTitle: 'Prayer', prayerListen: 'Listen to the prayer', prayerStop: 'Stop',
      stepSearch: 'Searching “{q}”', stepResults: '{n} results', stepRead: 'Reading', stepFind: 'Looking for “{q}” on the page',
      noteSearchBusy: 'Web search is busy — answering from my own knowledge',
      noteHighDemand: 'High demand — answering in a few seconds',
      searchBusy: 'Web search was busy, so this answer comes from my own knowledge. Ask again in a minute to search the web.',
      errBusy: 'Your Andaluz AI agent is busy right now. Please wait a minute and send again.',
      errImage: 'This image could not be read. Please try another photo.',
      errTooMany: 'Your Andaluz AI agent is busy right now. Please wait a few minutes and try again.',
      errTooLarge: 'The attachments are too large. Please send smaller files.',
      errConn: 'Connection problem. Please try again.',
      errInterrupted: 'The connection was interrupted. Please try again.',
      fileReading: 'Reading…', fileError: 'Could not read', stillReading: 'Still reading your file… one moment',
      listening: 'Listening… {t} — tap the mic to stop', transcribing: 'Transcribing…',
      micUnsupported: 'Voice input is not supported in this browser',
      micDenied: 'Please allow microphone access to use voice',
      micNotUnderstood: 'Could not understand the recording',
      micNoServer: 'Could not reach the server. Try again.',
      fileUnsupported: 'This file type can’t be read. Please send a PDF, Word, Excel or PowerPoint file, a text file or an image.',
      errTooLong: 'This message is too long. Please send a shorter text or document.'
    },
    pt: {
      hello_naturopath: 'Olá! Sou a sua naturopata especialista. Em que posso ajudar?',
      hello_chemist: 'Olá! Sou o seu químico especialista. Em que posso ajudar?',
      aiAgent: 'Agente de IA', placeholder: 'Escreva uma mensagem...',
      attachTitle: 'Adicionar um anexo', photo: 'Foto', video: 'Vídeo', document: 'Documento',
      thinking: 'Em análise', searching: 'Pesquisa na web', readingSources: 'Leitura das fontes',
      looking: 'Análise da sua imagem', lookingVideo: 'A ver o vídeo', lookingLink: 'Análise das imagens do link', writing: 'Redação da resposta',
      searched: 'Pesquisa na web', source: 'fonte', sources: 'fontes', thought: 'Concluído', done: 'Concluído', stopped: 'Interrompido',
      sourcesTitle: 'Fontes', prayerTitle: 'Oração', prayerListen: 'Ouvir a oração', prayerStop: 'Parar',
      stepSearch: 'Pesquisa: “{q}”', stepResults: '{n} resultados', stepRead: 'Leitura de', stepFind: 'Procura de “{q}” na página',
      noteSearchBusy: 'Pesquisa na web indisponível — resposta com o meu próprio conhecimento',
      noteHighDemand: 'Muitos pedidos neste momento — a resposta chega em segundos',
      searchBusy: 'A pesquisa na web estava ocupada, por isso esta resposta vem do meu próprio conhecimento. Pergunte novamente dentro de um minuto para pesquisar na web.',
      errBusy: 'O seu agente Andaluz AI está ocupado neste momento. Aguarde um minuto e envie novamente.',
      errImage: 'Não foi possível ler esta imagem. Experimente outra foto.',
      errTooMany: 'O seu agente Andaluz AI está ocupado. Aguarde alguns minutos e tente novamente.',
      errTooLarge: 'Os anexos são muito grandes. Envie anexos menores.',
      errConn: 'Problema de conexão. Tente novamente.',
      errInterrupted: 'A conexão foi interrompida. Tente novamente.',
      fileReading: 'Em leitura…', fileError: 'Não foi possível ler', stillReading: 'O seu anexo ainda está em leitura… um momento',
      listening: 'Gravação… {t} — toque no microfone para parar', transcribing: 'Em transcrição…',
      micUnsupported: 'Este navegador não suporta entrada de voz',
      micDenied: 'Permita o acesso ao microfone para usar a voz',
      micNotUnderstood: 'Não foi possível entender a gravação',
      micNoServer: 'Sem resposta do servidor. Tente novamente.',
      fileUnsupported: 'Este tipo de anexo não pode ser lido. Envie PDF, Word, Excel, PowerPoint, texto ou imagem.',
      errTooLong: 'Esta mensagem é muito longa. Envie um texto ou documento mais curto.'
    },
    es: {
      hello_naturopath: '¡Hola! Soy tu naturópata experta. ¿En qué puedo ayudarte?',
      hello_chemist: '¡Hola! Soy tu químico experto. ¿En qué puedo ayudarte?',
      aiAgent: 'Agente de IA', placeholder: 'Escribe un mensaje...',
      attachTitle: 'Añadir un archivo adjunto', photo: 'Foto', video: 'Vídeo', document: 'Documento',
      thinking: 'Pensando', searching: 'Buscando en la web', readingSources: 'Leyendo las fuentes',
      looking: 'Analizando tu imagen', lookingVideo: 'Viendo el vídeo', lookingLink: 'Analizando las imágenes del enlace', writing: 'Escribiendo la respuesta',
      searched: 'Búsqueda en la web', source: 'fuente', sources: 'fuentes', thought: 'Listo', done: 'Listo', stopped: 'Detenido',
      sourcesTitle: 'Fuentes', prayerTitle: 'Oración', prayerListen: 'Escuchar la oración', prayerStop: 'Detener',
      stepSearch: 'Buscando “{q}”', stepResults: '{n} resultados', stepRead: 'Leyendo', stepFind: 'Buscando “{q}” en la página',
      noteSearchBusy: 'La búsqueda web está ocupada — respondo con mi propio conocimiento',
      noteHighDemand: 'Mucha demanda — respondo en unos segundos',
      searchBusy: 'La búsqueda web estaba ocupada, así que esta respuesta viene de mi propio conocimiento. Vuelve a preguntar en un minuto para buscar en la web.',
      errBusy: 'Tu agente de Andaluz AI está ocupado en este momento. Espera un minuto y vuelve a enviarla.',
      errImage: 'No se pudo leer esta imagen. Prueba con otra foto.',
      errTooMany: 'Tu agente de Andaluz AI está ocupado. Espera unos minutos y vuelve a intentarlo.',
      errTooLarge: 'Los archivos adjuntos son demasiado grandes. Envía archivos más pequeños.',
      errConn: 'Problema de conexión. Inténtalo de nuevo.',
      errInterrupted: 'La conexión se interrumpió. Inténtalo de nuevo.',
      fileReading: 'Leyendo…', fileError: 'No se pudo leer', stillReading: 'Todavía estoy leyendo tu archivo… un momento',
      listening: 'Escuchando… {t} — toca el micrófono para parar', transcribing: 'Transcribiendo…',
      micUnsupported: 'Este navegador no admite entrada de voz',
      micDenied: 'Permite el acceso al micrófono para usar la voz',
      micNotUnderstood: 'No se pudo entender la grabación',
      micNoServer: 'No se pudo contactar con el servidor. Inténtalo de nuevo.',
      fileUnsupported: 'No se puede leer este tipo de archivo. Envía un PDF, Word, Excel, PowerPoint, texto o una imagen.',
      errTooLong: 'Este mensaje es demasiado largo. Envía un texto o documento más corto.'
    },
    fr: {
      hello_naturopath: 'Bonjour ! Je suis votre naturopathe experte. Que puis-je faire pour vous ?',
      hello_chemist: 'Bonjour ! Je suis votre chimiste expert. Que puis-je faire pour vous ?',
      aiAgent: 'Agent IA', placeholder: 'Écrivez un message...',
      attachTitle: 'Ajouter une pièce jointe', photo: 'Photo', video: 'Vidéo', document: 'Document',
      thinking: 'Réflexion', searching: 'Recherche sur le web', readingSources: 'Lecture des sources',
      looking: 'Analyse de votre image', lookingVideo: 'Visionnage de la vidéo', lookingLink: 'Analyse des images du lien', writing: 'Rédaction de la réponse',
      searched: 'Recherche sur le web', source: 'source', sources: 'sources', thought: 'Terminé', done: 'Terminé', stopped: 'Interrompu',
      sourcesTitle: 'Sources', prayerTitle: 'Prière', prayerListen: 'Écouter la prière', prayerStop: 'Arrêter',
      stepSearch: 'Recherche « {q} »', stepResults: '{n} résultats', stepRead: 'Lecture de', stepFind: 'Recherche de « {q} » dans la page',
      noteSearchBusy: 'Recherche web occupée — réponse fondée sur mes propres connaissances',
      noteHighDemand: 'Forte demande — réponse dans quelques secondes',
      searchBusy: 'La recherche web était occupée : cette réponse provient de mes propres connaissances. Reposez la question dans une minute pour lancer une recherche web.',
      errBusy: 'Votre agent Andaluz AI est occupé en ce moment. Patientez une minute et renvoyez votre message.',
      errImage: 'Impossible de lire cette image. Essayez une autre photo.',
      errTooMany: 'Votre agent Andaluz AI est occupé. Patientez quelques minutes et réessayez.',
      errTooLarge: 'Les pièces jointes sont trop volumineuses. Envoyez des fichiers plus petits.',
      errConn: 'Problème de connexion. Veuillez réessayer.',
      errInterrupted: 'La connexion a été interrompue. Veuillez réessayer.',
      fileReading: 'Lecture…', fileError: 'Lecture impossible', stillReading: 'Je lis encore votre fichier… un instant',
      listening: 'Écoute… {t} — touchez le micro pour arrêter', transcribing: 'Transcription…',
      micUnsupported: 'La saisie vocale n’est pas prise en charge par ce navigateur',
      micDenied: 'Autorisez l’accès au micro pour utiliser la voix',
      micNotUnderstood: 'Impossible de comprendre l’enregistrement',
      micNoServer: 'Impossible de joindre le serveur. Réessayez.',
      fileUnsupported: 'Ce type de fichier ne peut pas être lu. Envoyez un PDF, Word, Excel, PowerPoint, un texte ou une image.',
      errTooLong: 'Ce message est trop long. Envoyez un texte ou un document plus court.'
    },
    de: {
      hello_naturopath: 'Hallo! Ich bin Ihre Expertin für Naturheilkunde. Wie kann ich Ihnen helfen?',
      hello_chemist: 'Hallo! Ich bin Ihr Chemie-Experte. Wie kann ich Ihnen helfen?',
      aiAgent: 'KI-Agent', placeholder: 'Nachricht schreiben...',
      attachTitle: 'Anhang hinzufügen', photo: 'Foto', video: 'Video', document: 'Dokument',
      thinking: 'Denke nach', searching: 'Suche im Web', readingSources: 'Lese Quellen',
      looking: 'Analysiere Ihr Bild', lookingVideo: 'Ich sehe mir das Video an', lookingLink: 'Analysiere die Bilder des Links', writing: 'Schreibe die Antwort',
      searched: 'Websuche', source: 'Quelle', sources: 'Quellen', thought: 'Fertig', done: 'Fertig', stopped: 'Abgebrochen',
      sourcesTitle: 'Quellen', prayerTitle: 'Gebet', prayerListen: 'Gebet anhören', prayerStop: 'Stopp',
      stepSearch: 'Suche „{q}“', stepResults: '{n} Ergebnisse', stepRead: 'Lese', stepFind: 'Suche „{q}“ auf der Seite',
      noteSearchBusy: 'Websuche ausgelastet — Antwort aus meinem eigenen Wissen',
      noteHighDemand: 'Hohe Auslastung — Antwort in wenigen Sekunden',
      searchBusy: 'Die Websuche war ausgelastet, daher stammt diese Antwort aus meinem eigenen Wissen. Fragen Sie in einer Minute erneut, um im Web zu suchen.',
      errBusy: 'Ihr Andaluz-AI-Agent ist gerade ausgelastet. Bitte warten Sie eine Minute und senden Sie erneut.',
      errImage: 'Dieses Bild konnte nicht gelesen werden. Bitte versuchen Sie ein anderes Foto.',
      errTooMany: 'Ihr Andaluz-AI-Agent ist ausgelastet. Bitte warten Sie einige Minuten und versuchen Sie es erneut.',
      errTooLarge: 'Die Anhänge sind zu groß. Bitte senden Sie kleinere Dateien.',
      errConn: 'Verbindungsproblem. Bitte versuchen Sie es erneut.',
      errInterrupted: 'Die Verbindung wurde unterbrochen. Bitte versuchen Sie es erneut.',
      fileReading: 'Wird gelesen…', fileError: 'Nicht lesbar', stillReading: 'Ihre Datei wird noch gelesen… einen Moment',
      listening: 'Aufnahme… {t} — zum Beenden auf das Mikrofon tippen', transcribing: 'Wird transkribiert…',
      micUnsupported: 'Spracheingabe wird von diesem Browser nicht unterstützt',
      micDenied: 'Bitte erlauben Sie den Mikrofonzugriff, um die Spracheingabe zu nutzen',
      micNotUnderstood: 'Die Aufnahme konnte nicht verstanden werden',
      micNoServer: 'Server nicht erreichbar. Bitte erneut versuchen.',
      fileUnsupported: 'Dieser Dateityp kann nicht gelesen werden. Bitte senden Sie PDF, Word, Excel, PowerPoint, Text oder ein Bild.',
      errTooLong: 'Diese Nachricht ist zu lang. Bitte senden Sie einen kürzeren Text oder ein kürzeres Dokument.'
    },
    it: {
      hello_naturopath: 'Ciao! Sono la tua naturopata esperta. Come posso aiutarti?',
      hello_chemist: 'Ciao! Sono il tuo chimico esperto. Come posso aiutarti?',
      aiAgent: 'Agente IA', placeholder: 'Scrivi un messaggio...',
      attachTitle: 'Aggiungi un allegato', photo: 'Foto', video: 'Video', document: 'Documento',
      thinking: 'Sto pensando', searching: 'Ricerca sul web', readingSources: 'Lettura delle fonti',
      looking: 'Analisi della tua immagine', lookingVideo: 'Visione del video', lookingLink: 'Analisi delle immagini del link', writing: 'Scrittura della risposta',
      searched: 'Ricerca sul web', source: 'fonte', sources: 'fonti', thought: 'Fatto', done: 'Fatto', stopped: 'Interrotto',
      sourcesTitle: 'Fonti', prayerTitle: 'Preghiera', prayerListen: 'Ascolta la preghiera', prayerStop: 'Ferma',
      stepSearch: 'Ricerca “{q}”', stepResults: '{n} risultati', stepRead: 'Lettura di', stepFind: 'Ricerca di “{q}” nella pagina',
      noteSearchBusy: 'Ricerca web occupata — rispondo con le mie conoscenze',
      noteHighDemand: 'Molte richieste — rispondo tra pochi secondi',
      searchBusy: 'La ricerca web era occupata, quindi questa risposta si basa sulle mie conoscenze. Chiedi di nuovo tra un minuto per cercare sul web.',
      errBusy: 'Il tuo agente Andaluz AI è occupato in questo momento. Attendi un minuto e invia di nuovo.',
      errImage: 'Impossibile leggere questa immagine. Prova con un’altra foto.',
      errTooMany: 'Il tuo agente Andaluz AI è occupato. Attendi qualche minuto e riprova.',
      errTooLarge: 'Gli allegati sono troppo grandi. Invia file più piccoli.',
      errConn: 'Problema di connessione. Riprova.',
      errInterrupted: 'La connessione si è interrotta. Riprova.',
      fileReading: 'Lettura…', fileError: 'Impossibile leggere', stillReading: 'Sto ancora leggendo il tuo file… un momento',
      listening: 'In ascolto… {t} — tocca il microfono per fermare', transcribing: 'Trascrizione…',
      micUnsupported: 'L’input vocale non è supportato da questo browser',
      micDenied: 'Consenti l’accesso al microfono per usare la voce',
      micNotUnderstood: 'Impossibile capire la registrazione',
      micNoServer: 'Impossibile raggiungere il server. Riprova.',
      fileUnsupported: 'Questo tipo di file non può essere letto. Invia un PDF, Word, Excel, PowerPoint, un testo o un’immagine.',
      errTooLong: 'Questo messaggio è troppo lungo. Invia un testo o un documento più breve.'
    }
  };
  // Greeting for agents without their own greeting (created in the administrator window), in the page language.
  var HELLO_GENERIC = {
    en: 'Hello! I am {name}. How can I help you?',
    pt: 'Olá! Sou {name}. Em que posso ajudar?',
    es: '¡Hola! Soy {name}. ¿En qué puedo ayudarte?',
    fr: 'Bonjour ! Je suis {name}. Comment puis-je vous aider ?',
    de: 'Hallo! Ich bin {name}. Wie kann ich Ihnen helfen?',
    it: 'Ciao! Sono {name}. Come posso aiutarti?'
  };
  var convLang = 'en';

  function tr(key, vars) {
    var s = (I18N[convLang] && I18N[convLang][key]) || I18N.en[key] || '';
    if (vars) for (var k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }

  function browserLang() {
    if (window.AZ_LANG && I18N[window.AZ_LANG]) return window.AZ_LANG;   // the homepage language (visitor's country or own choice)
    var langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    for (var i = 0; i < langs.length; i++) {
      var b = String(langs[i] || '').slice(0, 2).toLowerCase();
      if (I18N[b]) return b;
    }
    return 'en';
  }

  // The visitor's language for the AI (used when a message has no words of its own: greeting, attachments, "ok").
  // Follows the page language (country by IP, or the visitor's own choice) instead of only the browser setting.
  function visitorLangTag() {
    var nav = String(navigator.language || '');
    var l = window.AZ_LANG;
    if (!l || !I18N[l]) return nav;
    if (nav.slice(0, 2).toLowerCase() === l) return nav;            // same language: keep the regional variant (pt-BR, pt-PT…)
    var cc = '';
    try { var g = JSON.parse(window.localStorage.getItem('az_geo') || 'null'); if (g && /^[A-Z]{2}$/.test(g.c || '')) cc = g.c; } catch (e) {}
    return cc ? l + '-' + cc : l;
  }

  // Rough language guess from the user's own words (only used for the chat's labels).
  var LANG_WORDS = {
    pt: 'olá ola obrigado obrigada você voce vocês não nao sim estou tenho quero posso muito também tambem isso uma umas uns com pelo pela meu minha dor saúde saude bom boa dia tarde noite qual quais quando porquê ajuda ajudar fazer tomar água agua chá pele cabelo e o os ao do da dos das na em',
    es: 'hola gracias usted ustedes sí estoy tengo quiero puedo muy también eso esto es un unos unas con por el los las mi mis su sus dolor salud buenos buenas días tardes noches cómo qué cuál cuáles cuándo ayuda ayudar hacer tomar agua té piel cabello pelo y del al dame dime',
    fr: 'bonjour bonsoir salut merci vous je tu est suis ai veux peux très aussi ça cela une des les le du pour avec mon ma mes votre vos douleur santé comment quel quelle quels quand pourquoi aide aider faire prendre eau thé peau cheveux et au aux dans sur pas',
    de: 'hallo guten tag morgen abend danke sie ich du ist bin habe möchte will kann sehr auch das die der den dem ein eine einen mit für mein meine ihr ihre schmerzen gesundheit wie was welche wann warum hilfe helfen machen nehmen wasser tee haut haare und nicht zu im',
    it: 'ciao buongiorno buonasera grazie lei io è sono ho voglio posso molto anche questo questa una uno gli il lo con per mio mia suo sua dolore salute come cosa quale quando perché aiuto aiutare fare prendere acqua pelle capelli e non di del della nel che',
    en: 'hello hi hey thanks thank you i am is are have want can could very also this that the an with for my your pain health how what which when why help take water tea skin hair and not of to it',
    ur: 'assalam alaikum salam kya mujhe mujhay nahi nahin hai hain aap ap mera meri mere kaise kaisay karun karoon kar karo batao bataen shukriya'
  };
  var LANG_STRONG = { 'olá': 'pt', ola: 'pt', obrigado: 'pt', obrigada: 'pt', hola: 'es', gracias: 'es', bonjour: 'fr', bonsoir: 'fr', merci: 'fr',
    hallo: 'de', danke: 'de', ciao: 'it', grazie: 'it', buongiorno: 'it', hello: 'en', hi: 'en', hey: 'en', thanks: 'en', assalam: 'ur', shukriya: 'ur' };
  var LANG_SETS = {};
  $.each(LANG_WORDS, function (l, w) { LANG_SETS[l] = {}; $.each(w.split(' '), function (_, x) { LANG_SETS[l][x] = 1; }); });

  function detectLang(text) {
    var t = String(text || '').toLowerCase();
    var words = t.match(/[a-zà-öø-ÿœß]+/g) || [];
    if (!words.length) return null;
    var score = { pt: 0, es: 0, fr: 0, de: 0, it: 0, en: 0, ur: 0 };
    $.each(words, function (_, w) {
      if (LANG_STRONG[w]) score[LANG_STRONG[w]] += 2;
      $.each(LANG_SETS, function (l, set) { if (set[w]) score[l] += 1; });
    });
    if (/[ãõ]|ção|ções/.test(t)) score.pt += 3;
    if (/[ñ¿¡]|ción|ciones/.test(t)) score.es += 3;
    if (/[äöüß]/.test(t)) score.de += 3;
    if (/œ|[êë]/.test(t)) score.fr += 2;
    if (/zion[ei]\b/.test(t)) score.it += 3;
    var best = null, top = 0, second = 0;
    $.each(score, function (l, v) { if (v > top) { second = top; top = v; best = l; } else if (v > second) { second = v; } });
    return top >= 2 && top > second ? best : null;
  }

  var UI_DEFAULTS = {
    subtitle: $('#chatThread .chat__who span').first().text(),
    placeholder: $('#chatMessage').attr('placeholder') || 'Type a message...',
    attachTitle: $('.chat-attach__title').first().text()
  };
  $('.chat-attach__item').each(function () { $(this).data('defaultLabel', $(this).find('.chat-attach__label').text()); });

  function currentPlaceholder() {
    return liveEndpoint() ? tr('placeholder') : UI_DEFAULTS.placeholder;
  }

  function refreshChatTexts() {
    var live = !!liveEndpoint();
    $('#chatThread .chat__who span').first().text(live ? tr(String(currentAgent).toLowerCase() === 'andaluz ai' ? 'personalAssistant' : 'aiAgent') : UI_DEFAULTS.subtitle);
    if (!recorder) $('#chatMessage').attr('placeholder', currentPlaceholder());
    $('.chat-attach__title').first().text(live ? tr('attachTitle') : UI_DEFAULTS.attachTitle);
    $('.chat-attach__item').each(function () {
      var $it = $(this), k = $it.data('attach');
      $it.find('.chat-attach__label').text(live && I18N.en[k] ? tr(k) : $it.data('defaultLabel'));
    });
  }

  function setConvLang(lang) {
    if (!lang || lang === convLang) return;
    convLang = lang;
    refreshChatTexts();
  }

  function applyChatLanguage() {
    var live = !!liveEndpoint();
    convLang = live ? browserLang() : 'en';
    $('#chatBody .chat__badge').prop('hidden', live);   // live agents are not demos
    refreshChatTexts();
  }


  // The first bubble of the chat: the agent's own greeting, or a general one, always in the page language.
  function setGreeting() {
    var name = String(currentAgent), helloKey = 'hello_' + name.toLowerCase();
    var shown = $.trim($('#chatName').text()) || name;
    if (liveEndpoint() && I18N.en[helloKey]) $('#chatBotMsg').text(tr(helloKey));
    else if (liveEndpoint()) $('#chatBotMsg').text((HELLO_GENERIC[convLang] || HELLO_GENERIC.en).split('{name}').join(shown));
    else $('#chatBotMsg').text('Hello! What ' + name.toLowerCase() + ' task can I help you with?');
  }
  // page-agents.js calls this after it puts the card's (translated) name in the chat header.
  window.AZ_greet = function () { if (liveEndpoint()) { setGreeting(); addStarters(); } };

  // Page language found or changed (country by IP arrived late, or the visitor picked one): a chat that has not
  // started yet switches its labels and greeting language too.
  document.addEventListener('az:lang', function () {
    if (liveEndpoint()) { applyChatLanguage(); setGreeting(); addStarters(); }   // greeting and labels follow the page language
  });

  function setAttachOpen(open) {
    if ($chatAttach.length) $chatAttach.prop('hidden', !open);
    if ($chatAttachToggle.length) $chatAttachToggle.attr('aria-expanded', open ? 'true' : 'false');
  }

  function showPanel() {
    $chat.removeAttr('hidden').prop('hidden', false);
    $chatBubble.attr('hidden', true).prop('hidden', true);
  }

  function showSuggest() {
    if ($chatSuggest.length) $chatSuggest.prop('hidden', false);
    if ($chatThread.length) $chatThread.prop('hidden', true);
    setAttachOpen(false);
  }

  function showThread() {
    if ($chatSuggest.length) $chatSuggest.prop('hidden', true);
    if ($chatThread.length) $chatThread.prop('hidden', false);
    setAttachOpen(false);
  }

  function resetConversation() {
    history = [];
    lastExpert = '';
    transcript = [];
    lastUserText = '';
    stopAllAudio();
    pending = [];
    busy = false;
    if ($chatBody.length) {
      $chatBody.find('.bubble--user, .chat__note, .chat__row--ai').remove();
    }
    $('.az-tray').empty();
  }

  function openSuggest(prefillAgent) {
    showSuggest();
    if ($suggestForm.length && $suggestForm[0]) $suggestForm[0].reset();
    $('#suggestIdea').removeClass('is-invalid');
    if (prefillAgent) {
      $('#suggestName').val(prefillAgent);
    }
    showPanel();
  }

  function openAgentChat(agent) {
    var name = agent || 'Andaluz Agent';
    currentAgent = name;
    $chat.toggleClass('chat--wide', String(name).toLowerCase() === 'andaluz ai');
    $('#chatName').text(name);
    resetConversation();
    applyAvatar();
    applyChatLanguage();
    setGreeting();
    $('#chatMessage').val('');
    addStarters();
    showThread();
    azMemOffer(name);
    azRestoreChat(name);
    showPanel();
  }

  function closeChat() {
    stopAllAudio();
    if (isRecording()) stopRecording('discard');
    $chat.attr('hidden', true).prop('hidden', true);
    $chatBubble.removeAttr('hidden').prop('hidden', false);
    setAttachOpen(false);
    showSuggest();
  }

  function startChatFromIdea(agentName, idea) {
    var name = agentName || 'Andaluz Agent';
    currentAgent = name;
    $('#chatName').text(name);
    $('#chatBotMsg').text(
      'Thanks for your idea' + (agentName ? ' for “' + agentName + '”' : '') +
      '. I can help you explore this: “' + idea + '”. What would you like to refine first?'
    );
    resetConversation();
    applyAvatar();
    applyChatLanguage();
    showThread();
  }

  // Homepage with the Personal Assistant: the chat button and the header button open it; otherwise the suggest flow.
  var HAS_ASSISTANT = !!document.getElementById('heroChat');
  // Opens the Personal Assistant (from the hero box): optionally sends a message, opens attachments or starts the mic.
  window.AZ_openAssistant = function (o) {
    o = o || {};
    if (String(currentAgent).toLowerCase() !== 'andaluz ai' || $chat.prop('hidden')) {
      if (String(currentAgent).toLowerCase() === 'andaluz ai' && history.length) { showThread(); showPanel(); }
      else openAgentChat('Andaluz AI');
    }
    setTimeout(function () {
      if (o.text) {
        $('#chatMessage').val(o.text);
        var send = document.getElementById('chatSend');
        if (send) send.click();
      } else if (o.attach) {
        setAttachOpen(true);
      } else if (o.mic) {
        $('#chatMic').trigger('click');
      } else {
        $('#chatMessage').trigger('focus');
      }
    }, 60);
  };
  $chatBubble.on('click', function () { if (HAS_ASSISTANT) window.AZ_openAssistant(); else openSuggest(); });

  // Suggest CTAs → suggest popup
  $('#openChatCta, #mobileSuggestBtn, #headerChatCta').on('click', function () {
    if (HAS_ASSISTANT) window.AZ_openAssistant(); else openSuggest();
  });

  $('#chatClose, #chatSuggestClose, #chatSuggestBack').on('click', closeChat);

  // Talk to the agent → chat popup for that agent
  $('[data-agent]').on('click', function () {
    openAgentChat($(this).data('agent'));
  });
  // Legal Advocate test mode (?legaltest=1) opens its chat directly; the public card stays "Coming soon".
  if (!AZ_ADMIN && LIVE_AGENTS.lawyer && /[?&]legaltest=1\b/.test(location.search)) setTimeout(function () { openAgentChat('Lawyer'); }, 700);
  if (AZ_ADMIN) {
    window.AZ_openAgentChat = openAgentChat;
    window.AZ_setAdminAgents = azAdminAgents;
    window.AZ_setCsrf = function (t) { AZ_ADMIN.csrf = t; };
  }

  $suggestForm.on('submit', function (e) {
    e.preventDefault();
    var $idea = $('#suggestIdea');
    var idea = $.trim($idea.val());
    var name = $.trim($('#suggestName').val());

    if (!idea) {
      $idea.addClass('is-invalid').focus();
      return;
    }

    $idea.removeClass('is-invalid');
    startChatFromIdea(name, idea);
  });

  $('#suggestIdea').on('input', function () {
    $(this).removeClass('is-invalid');
  });

  $chatAttachToggle.on('click', function (e) {
    e.stopPropagation();
    setAttachOpen($chatAttach.prop('hidden'));
  });

  $chatAttach.on('click', function (e) {
    e.stopPropagation();
  });

  $(document).on('click', function (e) {
    if (!$chatAttach.prop('hidden') && !$(e.target).closest('.chat__composer').length) {
      setAttachOpen(false);
    }
  });

  $chat.on('click', function (e) {
    if (!$chatAttach.prop('hidden') && !$(e.target).closest('.chat__composer').length) {
      setAttachOpen(false);
    }
  });

  // ---------------------------------------------------------------------------
  // Chat helpers
  // ---------------------------------------------------------------------------
  function scrollChat() {
    if ($chatBody.length) $chatBody.scrollTop($chatBody[0].scrollHeight);
  }

  function addNote(text) {
    $chatBody.append($('<span/>', { 'class': 'chat__note', text: text }));
    scrollChat();
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Minimal, safe markdown → HTML (bold, italics, headings, lists, code, line breaks)
  // A prayer from the answer: shown in its own box with a Listen button (read aloud in the conversation language).
  function prayerHtml(text, inline) {
    var body = $.map(String(text).split(/\r?\n/), function (l) {
      l = $.trim(l).replace(/^[-*•]\s+/, '');
      return l ? inline(escapeHtml(l)) : null;
    }).join('<br>');
    return '<div class="az-prayer"><div class="az-prayer__head">&#128591;&#xFE0E; <strong>' + escapeHtml(tr('prayerTitle')) +
      '</strong></div><div class="az-prayer__text">' + body + '</div>' +
      '<button type="button" class="az-pray" aria-label="' + escapeHtml(tr('prayerListen')) + '"><span class="az-pray__ic">&#9654;&#xFE0E;</span> <span class="az-pray__lb">' +
      escapeHtml(tr('prayerListen')) + '</span></button></div>';
  }
  function renderMarkdown(md) {
    var prayers = [];
    md = String(md).replace(/\[\[PRAYER\]\]([\s\S]*?)\[\[\/PRAYER\]\]/gi, function (m, t) {
      t = $.trim(t);
      if (!t) return '';
      prayers.push(t);
      return '\n@@AZPRAYER' + (prayers.length - 1) + '@@\n';
    });
    md = md.replace(/\[\[\/?PRAYER\]\]/gi, '')   // an unfinished block while the answer is still streaming
      .replace(/\[\[(THERAPY|MUSIC)[^\]]*\]\]/gi, '').replace(/\[\[[A-Za-z0-9:.,_\/ -]*$/, '');
    var lines = escapeHtml(md).split(/\r?\n/);
    var TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
    var html = '';
    var list = null;
    function closeList() { if (list) { html += '</' + list + '>'; list = null; } }
    function inline(t) {
      return t
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    }
    var afterPrayer = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var m;
      if (afterPrayer && $.trim(line) !== '') afterPrayer = false;
      if ((m = line.match(/^\s*@@AZPRAYER(\d+)@@\s*$/)) && prayers[+m[1]] != null) {
        closeList();
        html = html.replace(/(<br>)+$/, '') + prayerHtml(prayers[+m[1]], inline);
        afterPrayer = true;
        continue;
      } else if (afterPrayer && $.trim(line) === '') {
        continue;
      } else if ((m = line.match(/^\s*#{1,6}\s+(.*)$/))) {
        closeList();
        html += '<strong>' + inline(m[1]) + '</strong><br>';
      } else if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
        if (list !== 'ul') { closeList(); html += '<ul style="margin:.25rem 0;padding-left:1.1rem">'; list = 'ul'; }
        html += '<li>' + inline(m[1]) + '</li>';
      } else if ((m = line.match(/^\s*(\d+)[.)]\s+(.*)$/))) {
        if (list !== 'ol') { closeList(); html += '<ol start="' + m[1] + '" style="margin:.25rem 0;padding-left:1.2rem">'; list = 'ol'; }
        html += '<li>' + inline(m[2]) + '</li>';
      } else if (/^\s*\|.*\|\s*$/.test(line)) {
        // Markdown table row → bullet item (tables don't fit the small chat window)
        if (TABLE_SEP.test(line)) continue;                                   // |---|---|
        if (i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) continue;   // header row
        var cells = $.map(line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|'), function (c) {
          c = $.trim(c); return c ? c : null;
        });
        if (!cells.length) continue;
        if (list !== 'ul') { closeList(); html += '<ul style="margin:.25rem 0;padding-left:1.1rem">'; list = 'ul'; }
        html += '<li><strong>' + inline(cells[0]) + '</strong>' +
          (cells.length > 1 ? ' – ' + $.map(cells.slice(1), inline).join(' · ') : '') + '</li>';
      } else if (/^\s*(-{3,}|\|?\s*:?-{3,})/.test(line)) {
        closeList();
      } else if ($.trim(line) === '') {
        closeList();
        html += '<br>';
      } else {
        closeList();
        html += inline(line) + '<br>';
      }
    }
    closeList();
    return html.replace(/(<br>)+$/, '').replace(/(<br>){3,}/g, '<br><br>');
  }

  // Frequencies in answers ("528 Hz") get a play button: a pure tone generated in the browser.
  // Below 20 Hz (e.g. Schumann 7.83 Hz) it plays as a binaural beat on a 200 Hz carrier (headphones).
  function addToneButtons(html) {
    return html.replace(/(^|[^\d.,])(\d{1,5}(?:[.,]\d{1,2})?)(\s?Hz)\b/g, function (m, pre, num, unit) {
      var hz = parseFloat(num.replace(',', '.'));
      if (!(hz >= 0.5 && hz <= 20000)) return m;
      return pre + num + unit + ' <button type="button" class="az-tone" data-hz="' + hz + '" title="' +
        (hz < 20 ? 'Play (binaural beat, use headphones)' : 'Play') + '" aria-label="Play ' + hz + ' Hz">' +
        (hz < 20 ? '&#127911;&#xFE0E;' : '') + '<span class="az-tone__ic">&#9654;&#xFE0E;</span></button>';
    });
  }
  var tone = { ctx: null, nodes: null, btn: null, timer: null };
  function stopTone() {
    if (tone.nodes) {
      var g = tone.nodes.gain, t = tone.ctx.currentTime, oscs = tone.nodes.oscs;
      try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.4); } catch (e) {}
      setTimeout(function () { $.each(oscs, function (_, o) { try { o.stop(); } catch (e) {} }); }, 450);
    }
    if (tone.btn) $(tone.btn).removeClass('is-playing').find('.az-tone__ic').html('&#9654;&#xFE0E;');
    clearTimeout(tone.timer);
    tone.nodes = null; tone.btn = null;
  }
  function playTone(btn, hz) {
    if (typeof stopAmb === 'function') stopAmb();
    $('audio').each(function () { if (!this.paused) this.pause(); });
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!tone.ctx) tone.ctx = new AC();
    if (tone.ctx.state === 'suspended') tone.ctx.resume();
    var ctx = tone.ctx, t = ctx.currentTime, gain = ctx.createGain(), oscs = [];
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.15, t + 1.5);
    gain.connect(ctx.destination);
    function osc(f, pan) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      if (pan !== undefined && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = pan; o.connect(p); p.connect(gain); }
      else o.connect(gain);
      o.start(); oscs.push(o);
    }
    if (hz < 20) { osc(200, -1); osc(200 + hz, 1); } else osc(hz);
    tone.nodes = { gain: gain, oscs: oscs }; tone.btn = btn;
    $(btn).addClass('is-playing').find('.az-tone__ic').html('&#9632;&#xFE0E;');
    tone.timer = setTimeout(stopTone, 10 * 60 * 1000);   // stops by itself after 10 minutes
  }

  // Searching / thinking animation and source links (styles injected once)
  var SEARCH_RE = /\b(search|look\s*(it\s*)?up|google|browse|online|internet|web|website|latest|newest|recent(ly)?|news|today|currently|current|this (week|month|year)|20(2[4-9]|3\d)|sources?|references?|citations?|links?|pubmed|find (me )?(studies|research|papers))\b|talash|dhoond|dhund|تلاش|سرچ|انٹرنیٹ|buscar|busca|recherche|pesquis[ae]r?|procur[ae]r?|fontes|refer[eê]ncias|not[ií]cias/i;

  $('<style>').text(
    '@keyframes azDot{0%,80%,100%{opacity:.2;transform:translateY(0)}40%{opacity:1;transform:translateY(-2px)}}' +
    '@keyframes azSpin{to{transform:rotate(360deg)}}' +
    '@keyframes azFade{from{opacity:.35}to{opacity:1}}' +
    '.az-status{display:flex;align-items:center;gap:.5rem;color:rgba(11,26,69,.78);font-weight:500}' +
    '.az-status__text{animation:azFade .6s ease}' +
    '.az-dots{display:inline-flex;gap:3px}' +
    '.az-dots i{width:5px;height:5px;border-radius:50%;background:#00C853;animation:azDot 1.2s infinite}' +
    '.az-dots i:nth-child(2){animation-delay:.2s}.az-dots i:nth-child(3){animation-delay:.4s}' +
    '.az-spin{width:14px;height:14px;flex:none;border:2px solid #00C853;border-top-color:transparent;border-radius:50%;animation:azSpin .8s linear infinite}' +
    '.az-sources{margin-top:.55rem;padding-top:.45rem;border-top:1px solid rgba(11,26,69,.12);font-size:.74rem;line-height:1.35}' +
    '.az-sources ol{margin:.2rem 0 0;padding-left:1.1rem}.az-sources li{margin:.15rem 0}' +
    '.az-sources a{color:#0B1A45;text-decoration:underline;word-break:break-word}' +
    '.az-sources span{color:rgba(11,26,69,.55)}' +
    '.az-prayer{margin:.55rem 0;padding:.6rem .75rem;border-radius:12px;background:linear-gradient(135deg,rgba(0,200,83,.08),rgba(11,26,69,.05));border:1px solid rgba(0,200,83,.28)}' +
    '.az-prayer__head{font-size:.8rem;color:#0B1A45;margin-bottom:.3rem}' +
    '.az-prayer__text{font-style:italic;line-height:1.5}' +
    '.az-pray{margin-top:.5rem;display:inline-flex;align-items:center;gap:.35rem;padding:.35rem .8rem;border-radius:999px;border:1px solid #00C853;background:#fff;color:#0B1A45;font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}' +
    '.az-pray.is-playing{background:#00C853;color:#fff}' +
    '.az-act{margin:-.1rem 0 .35rem}' +
    '.az-act__head{display:flex;align-items:center;gap:.45rem;width:100%;padding:0;border:0;background:none;color:rgba(11,26,69,.78);font:inherit;font-weight:600;text-align:left;cursor:pointer}' +
    '.az-act__time{color:rgba(11,26,69,.5);font-weight:500}' +
    '.az-act__chev{margin-left:auto;color:rgba(11,26,69,.45);transition:transform .2s}' +
    '.az-act.is-open .az-act__chev{transform:rotate(180deg)}' +
    '.az-act__body{display:none;margin:.4rem 0 .1rem .25rem;padding-left:.6rem;border-left:2px solid rgba(0,200,83,.35)}' +
    '.az-act.is-open .az-act__body{display:block}' +
    '.az-steps{list-style:none;margin:0;padding:0}' +
    '.az-steps li{display:flex;gap:.4rem;align-items:flex-start;margin:.2rem 0;font-size:.76rem;color:rgba(11,26,69,.8);animation:azFade .4s ease}' +
    '.az-steps svg{flex:none;margin-top:.1rem}' +
    '.az-steps a{color:#0B1A45;text-decoration:underline}' +
    '.az-think{max-height:92px;overflow:auto;margin-top:.3rem;font-size:.74rem;font-style:italic;line-height:1.35;color:rgba(11,26,69,.6);white-space:pre-wrap}' +
    '.az-think:empty{display:none}' +
    '.az-check{width:14px;height:14px;flex:none;border-radius:50%;background:#00C853;display:inline-grid;place-items:center}' +
    '.az-tone{display:inline-flex;align-items:center;gap:2px;border:0;background:#E8F8EE;color:#00A846;border-radius:999px;padding:1px 8px;margin:0 2px;font-size:.72em;line-height:1.6;vertical-align:.1em;cursor:pointer}' +
    '.az-tone:hover{background:#00C853;color:#fff}.az-tone.is-playing{background:#00C853;color:#fff;animation:azFade 1s ease-in-out infinite alternate}' +
    '.az-cursor::after{content:"";display:inline-block;width:6px;height:.9em;margin-left:2px;vertical-align:-.1em;background:#00C853;animation:azDot 1s infinite}' +
    '@keyframes azPulse{0%{box-shadow:0 0 0 0 rgba(229,57,53,.5)}70%{box-shadow:0 0 0 9px rgba(229,57,53,0)}100%{box-shadow:0 0 0 0 rgba(229,57,53,0)}}' +
    '.chat__mic.az-mic--rec{background:#e53935 !important;color:#fff;animation:azPulse 1.3s infinite}' +
    '.chat__mic.az-mic--rec svg{stroke:#fff}' +
    '.chat__mic.az-mic--busy{opacity:.55;pointer-events:none}' +
    '.az-tray{display:flex;flex-wrap:wrap;gap:.45rem;padding:0 .15rem .5rem}' +
    '.az-tray:empty{display:none}' +
    '.az-tile{position:relative;flex:none;width:58px;height:58px;border-radius:10px;overflow:hidden;background:#f3f6f4;border:1px solid rgba(11,26,69,.12);display:grid;place-items:center;animation:azFade .3s ease}' +
    '.az-tile img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.az-tile--doc{width:auto;max-width:190px;height:58px;display:flex;align-items:center;gap:.45rem;padding:0 1.6rem 0 .55rem}' +
    '.az-tile__icon{flex:none;width:30px;height:36px;border-radius:6px;background:#e6f7ec;display:grid;place-items:center}' +
    '.az-tile__meta{min-width:0;line-height:1.15}' +
    '.az-tile__name{display:block;font-size:.72rem;font-weight:600;color:#0B1A45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px}' +
    '.az-tile__type{display:block;font-size:.66rem;color:rgba(11,26,69,.55);text-transform:uppercase}' +
    '.az-tile__play{position:absolute;left:50%;top:50%;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:rgba(11,26,69,.65);display:grid;place-items:center}' +
    '.az-tile__x{position:absolute;top:3px;right:3px;width:18px;height:18px;padding:0;border:0;border-radius:50%;background:rgba(11,26,69,.78);color:#fff;font-size:12px;line-height:18px;text-align:center;cursor:pointer}' +
    '.az-tile__x:hover{background:#e53935}' +
    '.az-tile.is-error{border-color:#e53935}' +
    '.az-tile.is-error .az-tile__type{color:#e53935}' +
    '.az-msg-files{display:flex;flex-wrap:wrap;gap:.35rem;margin-bottom:.35rem}' +
    '.az-msg-files .az-tile{width:64px;height:64px;background:#fff}' +
    '.az-msg-files .az-tile--doc{width:auto;height:46px;padding:0 .55rem;background:#fff}'
  ).appendTo('head');

  // Attachment tray (small previews above the text box)
  var $tray = $('<div class="az-tray" aria-live="polite"></div>');
  $('#chatForm').before($tray);
  var DOC_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#00A844" stroke-width="2.2" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>';
  var PLAY_ICON = '<svg width="9" height="9" viewBox="0 0 24 24" fill="#fff"><path d="M7 4l13 8-13 8z"/></svg>';
  var tileSeq = 0;

  function fileTile(att, removable) {
    var isMedia = !!att.preview;
    var $t = $('<div/>', { 'class': 'az-tile' + (isMedia ? '' : ' az-tile--doc'), title: att.name });
    if (isMedia) {
      $t.append($('<img/>', { src: att.preview, alt: att.name }));
      if (att.kind === 'video') $t.append($('<span class="az-tile__play"></span>').html(PLAY_ICON));
    } else {
      var ext = (att.name.split('.').pop() || 'file').slice(0, 5);
      $t.append($('<span class="az-tile__icon"></span>').html(att.loading ? '<span class="az-spin"></span>' : DOC_ICON));
      $t.append($('<span class="az-tile__meta"></span>')
        .append($('<span class="az-tile__name"></span>').text(att.name))
        .append($('<span class="az-tile__type"></span>').text(att.error ? tr('fileError') : (att.loading ? tr('fileReading') : ext))));
    }
    if (att.loading) $t.attr('data-loading', '1');
    if (att.error) $t.addClass('is-error');
    if (removable) {
      $t.append($('<button type="button" class="az-tile__x" aria-label="Remove attachment">×</button>').on('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        pending = pending.filter(function (p) { return p.id !== att.id; });
        att.removed = true;
        $t.remove();
      }));
    }
    return $t;
  }

  function sourcesHtml(sources) {
    return '';   // client instruction: the answer itself is the solution - no list of links under it
  }
  function sourcesHtmlUnused(sources) {
    var items = $.map(sources || [], function (s) {
      if (!s || !/^https?:\/\//i.test(s.url || '')) return null;
      var host = (s.url.match(/^https?:\/\/(?:www\.)?([^\/]+)/i) || [])[1] || '';
      return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener nofollow">' +
        escapeHtml(s.title || host) + '</a> <span>' + escapeHtml(host) + '</span></li>';
    });
    if (!items.length) return '';
    return '<div class="az-sources"><strong>' + escapeHtml(tr('sourcesTitle')) + '</strong><ol>' + items.join('') + '</ol></div>';
  }

  function addBotMessage(text, isHtml) {
    var $row = $('<div/>', { 'class': 'chat__row chat__row--ai' });
    $row.append($('<img/>', { 'class': 'chat__mini', src: avatarFor(), alt: '' }));
    var $msg = $('<div/>', { 'class': 'bubble bubble--bot' });
    if (isHtml) $msg.html(text); else $msg.text(text);
    $row.append($msg);
    $chatBody.append($row);
    scrollChat();
    return $row;
  }

  // ---------------------------------------------------------------------------
  // Attachments (Photo / Video / Document) – uses the existing attach menu
  // ---------------------------------------------------------------------------
  var $fileInput = $('<input/>', { type: 'file', multiple: true }).css('display', 'none').appendTo('body');
  var ACCEPT = {
    photo: 'image/*',
    video: 'video/*',
    document: '.pdf,.txt,.md,.csv,.json,.docx,.odt,.rtf,.html,.xml,.xlsx,.xls,.ods,.pptx,image/*'
  };

  $('.chat-attach__item').on('click', function () {
    setAttachOpen(false);
    if (!liveEndpoint()) return; // other agents are still demos
    var kind = $(this).data('attach');
    $fileInput.attr('accept', ACCEPT[kind] || '*/*').val('');
    $fileInput.data('kind', kind);
    $fileInput[0].click();
  });

  // Paste an image (Ctrl/Cmd+V) into the message box
  $('#chatMessage').on('paste', function (e) {
    if (!liveEndpoint()) return;
    var cd = e.originalEvent && e.originalEvent.clipboardData;
    var files = cd && cd.files ? Array.prototype.slice.call(cd.files) : [];
    files = files.filter(function (f) { return (f.type || '').indexOf('image/') === 0; });
    if (!files.length) return;
    e.preventDefault();
    files.forEach(function (f) { handleFile(f); });
  });

  // Drag & drop photos or files onto the chat window
  $chat.on('dragover', function (e) {
    if (liveEndpoint()) e.preventDefault();
  }).on('drop', function (e) {
    if (!liveEndpoint()) return;
    var dt = e.originalEvent && e.originalEvent.dataTransfer;
    var files = dt && dt.files ? Array.prototype.slice.call(dt.files) : [];
    if (!files.length) return;
    e.preventDefault();
    files.forEach(function (f) { handleFile(f); });
  });

  $fileInput.on('change', function () {
    var files = Array.prototype.slice.call(this.files || []);
    files.forEach(function (file) { handleFile(file); });
  });

  function readAsDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }

  function readAsText(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = reject;
      fr.readAsText(blob);
    });
  }

  function readAsArrayBuffer(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = reject;
      fr.readAsArrayBuffer(blob);
    });
  }

  // Resize to keep uploads small (max 1280px, JPEG)
  function imageToJpeg(src, maxSide) {
    maxSide = maxSide || 1280;
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      setTimeout(function () { reject(new Error('timeout')); }, 20000);
      img.src = src;
    });
  }

  function videoFrames(file, count) {
    count = count || 3;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var v = document.createElement('video');
      v.muted = true;
      v.preload = 'auto';
      v.src = url;
      var frames = [];
      var times = [];
      v.onloadedmetadata = function () {
        var d = v.duration || 1;
        for (var i = 0; i < count; i++) times.push(d * (i + 1) / (count + 1));
        v.currentTime = times[0];
      };
      v.onseeked = function () {
        var scale = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * scale);
        c.height = Math.round(v.videoHeight * scale);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        frames.push(c.toDataURL('image/jpeg', 0.8));
        if (frames.length < times.length) {
          v.currentTime = times[frames.length];
        } else {
          URL.revokeObjectURL(url);
          resolve(frames);
        }
      };
      v.onerror = function () { URL.revokeObjectURL(url); reject(new Error('video')); };
    });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function pdfToContent(file) {
    var base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
    var ready = window.pdfjsLib ? Promise.resolve() : loadScript(base + 'pdf.min.js');
    return ready.then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
      return readAsArrayBuffer(file);
    }).then(function (buf) {
      return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false, enableXfa: false }).promise;
    }).then(function (pdf) {
      var pages = Math.min(pdf.numPages, 40);
      var text = '';
      var chain = Promise.resolve();
      for (var p = 1; p <= pages; p++) {
        (function (n) {
          chain = chain.then(function () {
            return pdf.getPage(n).then(function (page) {
              return page.getTextContent().then(function (tc) {
                text += '\n[Page ' + n + ']\n' + tc.items.map(function (it) { return it.str; }).join(' ');
              });
            });
          });
        })(p);
      }
      return chain.then(function () {
        // Scanned PDF (little text) → send the first pages as images instead
        if ($.trim(text.replace(/\[Page \d+\]/g, '')).length > 200) return { text: text };
        var imgs = [];
        var c2 = Promise.resolve();
        for (var q = 1; q <= Math.min(pdf.numPages, 3); q++) {
          (function (n) {
            c2 = c2.then(function () {
              return pdf.getPage(n).then(function (page) {
                var vp = page.getViewport({ scale: 1.5 });
                var c = document.createElement('canvas');
                c.width = vp.width; c.height = vp.height;
                return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
                  return imageToJpeg(c.toDataURL('image/png'), 1400).then(function (d) { imgs.push(d); });
                });
              });
            });
          })(q);
        }
        return c2.then(function () { return { images: imgs }; });
      });
    });
  }

  function docxToText(file) {
    var ready = window.mammoth ? Promise.resolve() : loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js');
    return ready.then(function () { return readAsArrayBuffer(file); })
      .then(function (buf) { return window.mammoth.extractRawText({ arrayBuffer: buf }); })
      .then(function (r) { return r.value; });
  }

  // Spreadsheets, presentations, OpenDocument text and RTF
  var SHEET_EXT = { xlsx: 1, xlsm: 1, xls: 1, ods: 1 };
  var BLOCKED_EXT = { doc: 1, dot: 1, ppt: 1, pps: 1, pages: 1, key: 1, numbers: 1, zip: 1, rar: 1, '7z': 1, gz: 1,
    exe: 1, dmg: 1, apk: 1, iso: 1, mp3: 1, wav: 1, m4a: 1, aac: 1, ogg: 1, flac: 1 };

  function sheetToText(file) {
    var ready = window.XLSX ? Promise.resolve() : loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
    return ready.then(function () { return readAsArrayBuffer(file); }).then(function (buf) {
      var wb = window.XLSX.read(new Uint8Array(buf), { type: 'array' });
      return $.map(wb.SheetNames.slice(0, 10), function (n) {
        return '[Sheet: ' + n + ']\n' + window.XLSX.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false });
      }).join('\n\n');
    });
  }

  function xmlToText(xml) {
    return String(xml)
      .replace(/<\/(a:p|text:p|text:h|w:p)>/g, '\n')
      .replace(/<(text:line-break|text:tab|a:br)\b[^>]*\/?>/g, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function zipToText(file, pick) {
    var ready = window.JSZip ? Promise.resolve() : loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js');
    return ready.then(function () { return readAsArrayBuffer(file); })
      .then(function (buf) { return window.JSZip.loadAsync(buf); })
      .then(pick);
  }

  function pptxToText(file) {
    return zipToText(file, function (zip) {
      var slides = Object.keys(zip.files).filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); })
        .sort(function (a, b) { return parseInt(a.match(/(\d+)\.xml$/)[1], 10) - parseInt(b.match(/(\d+)\.xml$/)[1], 10); });
      if (!slides.length) throw new Error('unsupported');
      return Promise.all(slides.map(function (n) { return zip.file(n).async('string'); })).then(function (xmls) {
        return $.map(xmls, function (x, i) { return '[Slide ' + (i + 1) + ']\n' + xmlToText(x); }).join('\n\n');
      });
    });
  }

  function odtToText(file) {
    return zipToText(file, function (zip) {
      var f = zip.file('content.xml');
      if (!f) throw new Error('unsupported');
      return f.async('string').then(xmlToText);
    });
  }

  function rtfToText(rtf) {
    return String(rtf)
      .replace(/\{\\(fonttbl|colortbl|stylesheet|info|\*)[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '')
      .replace(/\\par[d]?\b/g, '\n').replace(/\\line\b/g, '\n').replace(/\\tab\b/g, '\t')
      .replace(/\\'([0-9a-f]{2})/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/\\u(-?\d+)\??/g, function (m, n) { n = parseInt(n, 10); return String.fromCharCode(n < 0 ? n + 65536 : n); })
      .replace(/\\[a-z]+-?\d* ?/gi, '').replace(/\\([{}\\])/g, '$1').replace(/[{}]/g, '')
      .replace(/\n{3,}/g, '\n\n').trim();
  }

  // A "text" file that is really binary (old .doc, archives...) would only send garbage.
  function looksBinary(t) {
    var s = String(t).slice(0, 4000), bad = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) bad++;
    }
    return s.length > 0 && bad / s.length > 0.01;
  }

  // Security: only these document types are read; images and videos are re-drawn on a canvas,
  // so nothing hidden inside them is ever sent. Files are read in the browser, never stored.
  var ALLOWED_DOC = { pdf: 1, txt: 1, md: 1, csv: 1, json: 1, docx: 1, odt: 1, rtf: 1, html: 1, htm: 1, xml: 1, xlsx: 1, xls: 1, ods: 1, pptx: 1 };
  var ZIP_EXT = { docx: 1, xlsx: 1, pptx: 1, odt: 1, ods: 1 };
  function fileHead(file, n) {
    return readAsArrayBuffer(file.slice(0, n)).then(function (b) { return new Uint8Array(b); });
  }
  var AUDIO_EXT = { mp3: 1, m4a: 1, wav: 1, ogg: 1, oga: 1, opus: 1, aac: 1, flac: 1, weba: 1, mpga: 1 };
  function checkFile(file, ext, isImg, isVid, isAud) {
    var mb = file.size / 1048576;
    if (isAud) return mb > 24 ? Promise.reject(new Error('tooBig')) : Promise.resolve();
    if (isVid ? mb > 300 : isImg ? mb > 20 : mb > 25) return Promise.reject(new Error('tooBig'));
    if (isImg || isVid) return Promise.resolve();
    if (!ALLOWED_DOC[ext]) return Promise.reject(new Error('unsupported'));
    return fileHead(file, 8).then(function (h) {
      var s = String.fromCharCode.apply(null, h);
      var ok = ext === 'pdf' ? s.indexOf('%PDF') === 0
        : ZIP_EXT[ext] ? (h[0] === 0x50 && h[1] === 0x4B && h[2] === 3 && h[3] === 4)
        : ext === 'xls' ? (h[0] === 0xD0 && h[1] === 0xCF && h[2] === 0x11 && h[3] === 0xE0) || /^\s*</.test(s)
        : !(h[0] === 0x4D && h[1] === 0x5A) && !(h[0] === 0x7F && s.indexOf('ELF') === 1) && !(h[0] === 0x50 && h[1] === 0x4B);   // no programs or archives disguised as text
      if (!ok) throw new Error('unsupported');
    });
  }

  function handleFile(file) {
    var name = file.name || 'file';
    var type = file.type || '';
    var ext = (name.split('.').pop() || '').toLowerCase();
    var isImg = type.indexOf('image/') === 0 && !/svg/i.test(type) && ext !== 'svg';
    var isVid = type.indexOf('video/') === 0;
    var isAud = !isVid && (type.indexOf('audio/') === 0 || !!AUDIO_EXT[ext]);
    if ($tray.children().length >= 5) { addNote(tr('fileTooMany')); return; }
    var placeholder = { id: ++tileSeq, name: name, loading: true };
    var $tile = fileTile(placeholder, true);
    $tray.append($tile);

    var job;
    if (!isImg && !isVid && /^(image|video)\//.test(type) || ext === 'svg') {
      job = Promise.reject(new Error('unsupported'));
    } else job = checkFile(file, ext, isImg, isVid, isAud).then(function () { return isAud ? readAudioJob(file, name) : readFileJob(file, name, type, ext); });
    finishFileJob(job, placeholder, $tile, name);
  }

  function readFileJob(file, name, type, ext) {
    var job;
    if (type.indexOf('image/') === 0) {
      job = readAsDataURL(file).then(function (d) { return imageToJpeg(d); })
        .then(function (d) { return { name: name, images: [d], preview: d, kind: 'photo' }; });
    } else if (type.indexOf('video/') === 0) {
      var canHear = file.size <= 24 * 1048576 && /mp4|webm|ogg|mpeg/.test(type);
      job = Promise.all([videoFrames(file, 3), canHear ? transcribeFile(file, name).catch(function () { return null; }) : Promise.resolve(null)])
        .then(function (r) {
          var frames = r[0], said = r[1];
          var speech = said ? ' Speech in the video (transcript): ' + said.slice(0, 30000)
            : said === '' ? ' No speech was found in the video.' : canHear ? '' : ' (The sound was not transcribed: the video is too large or in an unsupported format.)';
          return { name: name, images: frames, preview: frames[0], kind: 'video', text: '(Video "' + name + '": 3 frames taken from the beginning, middle and end.' + speech + ')' };
        });
    } else if (ext === 'pdf' || type === 'application/pdf') {
      job = pdfToContent(file).then(function (r) {
        return r.text
          ? { name: name, text: 'Content of document "' + name + '":\n' + r.text.slice(0, 50000) }
          : { name: name, images: r.images, text: '(Scanned document "' + name + '", first pages as images.)' };
      });
    } else if (ext === 'docx') {
      job = docxToText(file).then(function (t) {
        return { name: name, text: 'Content of document "' + name + '":\n' + t.slice(0, 50000) };
      });
    } else if (SHEET_EXT[ext]) {
      job = sheetToText(file).then(function (t) {
        return { name: name, text: 'Content of spreadsheet "' + name + '":\n' + t.slice(0, 50000) };
      });
    } else if (ext === 'pptx') {
      job = pptxToText(file).then(function (t) {
        return { name: name, text: 'Content of presentation "' + name + '":\n' + t.slice(0, 50000) };
      });
    } else if (ext === 'odt') {
      job = odtToText(file).then(function (t) {
        return { name: name, text: 'Content of document "' + name + '":\n' + t.slice(0, 50000) };
      });
    } else if (BLOCKED_EXT[ext]) {
      job = Promise.reject(new Error('unsupported'));
    } else {
      job = readAsText(file).then(function (t) {
        if (looksBinary(t)) throw new Error('unsupported');
        if (ext === 'rtf' || /^\{\\rtf/.test(t)) t = rtfToText(t);
        return { name: name, text: 'Content of file "' + name + '":\n' + String(t).slice(0, 50000) };
      });
    }

    return job;
  }

  function finishFileJob(job, placeholder, $tile, name) {
    job.then(function (att) {
      if (placeholder.removed) return;
      att.id = placeholder.id;
      pending.push(att);
      $tile.replaceWith($tile = fileTile(att, true));
      $('#chatMessage').trigger('focus');
    }).catch(function (err) {
      if (placeholder.removed) return;
      placeholder.loading = false; placeholder.error = true;
      var why = tr(err && err.message === 'unsupported' ? 'fileUnsupported' : err && err.message === 'tooBig' ? 'fileTooBig' : 'fileError');
      $tile.replaceWith($tile = fileTile(placeholder, true).attr('title', name + ' — ' + why));
      var $box = $('#chatMessage');
      $box.attr('placeholder', why);
      setTimeout(function () { if (!recorder) $box.attr('placeholder', currentPlaceholder()); }, 6000);
    });
  }

  // ---------------------------------------------------------------------------
  // Live activity panel (thinking, web search steps, answer streaming in)
  // ---------------------------------------------------------------------------
  var ICONS = {
    search: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#00A844" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    open: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#00A844" stroke-width="2.2" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
    find: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#00A844" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="17.5" cy="16.5" r="3"/></svg>',
    look: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#00A844" stroke-width="2.2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    note: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#e59c00" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>'
  };
  var CHECK = '<span class="az-check"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L19 7"/></svg></span>';
  var CHEV = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';

  function hostOf(url) { return ((url || '').match(/^https?:\/\/(?:www\.)?([^\/]+)/i) || [])[1] || ''; }
  function stripMarkers(t) { return String(t).replace(/【[^】]*】/g, ''); }

  function createLive(searching) {
    var $row = $('<div/>', { 'class': 'chat__row chat__row--ai' });
    $row.append($('<img/>', { 'class': 'chat__mini', src: avatarFor(), alt: '' }));
    var $msg = $('<div/>', { 'class': 'bubble bubble--bot' });
    var $act = $('<div class="az-act is-open"></div>');
    var $head = $('<button type="button" class="az-act__head" aria-expanded="true"></button>');
    var $icon = $('<span class="az-spin"></span>');
    var $label = $('<span class="az-act__label"></span>').text(searching ? tr('searching') : tr('thinking'));
    var $time = $('<span class="az-act__time">0s</span>');
    $head.append($icon, $label, $time, $('<span class="az-act__chev"></span>').html(CHEV));
    var $body = $('<div class="az-act__body"></div>');
    var $steps = $('<ul class="az-steps"></ul>');
    var $think = $('<div class="az-think"></div>');
    $body.append($steps, $think);
    $act.append($head, $body);
    var $answer = $('<div class="az-answer"></div>');
    $msg.append($act, $answer);
    $row.append($msg);
    $chatBody.append($row);
    scrollChat();

    $head.on('click', function () {
      $act.toggleClass('is-open');
      $head.attr('aria-expanded', $act.hasClass('is-open') ? 'true' : 'false');
    });

    var t0 = Date.now(), thinking = '', answer = '', nSteps = 0, nResults = 0, finished = false;
    var timer = setInterval(function () { $time.text(Math.round((Date.now() - t0) / 1000) + 's'); }, 1000);
    function nearBottom() { var el = $chatBody[0]; return el.scrollHeight - el.scrollTop - el.clientHeight < 80; }

    return {
      thinking: function (t) {
        var stick = nearBottom();
        thinking += t;
        $think.text(thinking.length > 900 ? '…' + thinking.slice(-900) : thinking);
        $think.scrollTop($think[0].scrollHeight);
        if (stick) scrollChat();
      },
      step: function (d) {
        var stick = nearBottom();
        var $li = $('<li/>').append($(ICONS[d.kind] || ICONS.note));
        var $txt = $('<span/>');
        if (d.kind === 'search') {
          $txt.text(tr('stepSearch', { q: d.text }) + (d.count ? ' · ' + tr('stepResults', { n: d.count }) : ''));
          $label.text(tr('searching')); nResults += d.count || 0;
        } else if (d.kind === 'open') {
          $txt.append(tr('stepRead') + ' ', $('<a/>', { href: d.url, target: '_blank', rel: 'noopener nofollow', text: hostOf(d.url) }));
          if (d.text && d.text !== hostOf(d.url)) $txt.append(' — ', $('<span/>').text(d.text.slice(0, 80)));
          $label.text(tr('readingSources'));
        } else if (d.kind === 'find') {
          $txt.text(tr('stepFind', { q: d.text }));
        } else {
          var lookKey = d.code === 'video' ? 'lookingVideo' : (d.code === 'link' ? 'lookingLink' : 'looking');
          var noteKey = d.kind === 'look' ? lookKey
            : ({ search_busy: 'noteSearchBusy', high_demand: 'noteHighDemand' }[d.code] || '');
          $txt.text(noteKey ? tr(noteKey) : (d.text || ''));
          if (d.kind === 'look') $label.text(tr(lookKey));
        }
        $li.append($txt);
        $steps.append($li);
        nSteps++;
        if (stick) scrollChat();
      },
      content: function (t) {
        var stick = nearBottom();
        if (!answer) {
          $label.text(tr('writing'));
          $act.removeClass('is-open'); $head.attr('aria-expanded', 'false');
        }
        answer += t;
        $answer.html(renderMarkdown(stripMarkers(answer))).addClass('az-cursor');
        if (stick) scrollChat();
      },
      reset: function () {
        answer = ''; thinking = '';
        $answer.empty().removeClass('az-cursor'); $think.text('');
      },
      done: function (res) {
        finished = true;
        clearInterval(timer);
        var secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
        var nSrc = (res.sources || []).length;
        $icon.replaceWith($(CHECK));
        $label.text(res.searched
          ? tr('searched')
          : (nSteps ? tr('done') : tr('thought')));
        $time.text(secs + 's');
        $act.removeClass('is-open'); $head.attr('aria-expanded', 'false');
        if (!thinking && !nSteps) $head.off('click').css('cursor', 'default').find('.az-act__chev').remove();
        var html = addToneButtons(renderMarkdown(res.reply || answer || '')) + sourcesHtml(res.sources);
        if (res.search_failed) {
          html += '<div class="az-sources"><span>' + escapeHtml(tr('searchBusy')) + '</span></div>';
        }
        $answer.removeClass('az-cursor').html(html);
        onAnswerDone(res, $answer);
        scrollChat();
      },
      error: function (msg) {
        if (finished) return;
        finished = true;
        clearInterval(timer);
        $icon.replaceWith($(ICONS.note));
        $label.text(tr('stopped'));
        $act.removeClass('is-open');
        $answer.removeClass('az-cursor').text(msg || tr('errConn'));
        scrollChat();
      }
    };
  }

  function streamAnswer(endpoint, payload, searching) {
    var live = createLive(searching);
    var finalReply = null;

    function finish(ok, msg) {
      busy = false;
      if (!ok) { history.pop(); live.error(msg); }
    }
    function errText(code, msg) {
      // The administrator sees the server's exact reason (e.g. which AI plan limit was reached).
      if (AZ_ADMIN && msg && code !== 'auth' && code !== 'paused') return msg;
      var key = { busy: 'errBusy', image: 'errImage', too_many: 'errTooMany', too_large: 'errTooLarge', too_long: 'errTooLong' }[code];
      if (key) return tr(key);
      if ((code === 'paused' || code === 'auth') && msg) {
        if (code === 'auth' && AZ_ADMIN && window.AZ_onAuthLost) setTimeout(window.AZ_onAuthLost, 1500);
        return msg;
      }
      return convLang === 'en' && msg ? msg : tr('errConn');
    }
    function gotReply(text) {
      var l = detectLang(text);          // the answer is in the conversation language
      if (l) setConvLang(l);
      try { document.dispatchEvent(new CustomEvent('az:answer', { detail: { text: text, lang: convLang } })); } catch (e) {}
    }

    fetch(endpoint, {
      method: 'POST',
      headers: apiHeaders(),
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    }).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('text/event-stream') === -1) {
        return r.json().then(function (j) {
          if (j && j.expert) lastExpert = j.expert;
          if (j && j.reply) { finalReply = j.reply; history.push({ role: 'assistant', content: j.reply }); live.done(j); finish(true); gotReply(j.reply); }
          else finish(false, errText(j && j.code, j && j.error));
        });
      }
      var reader = r.body.getReader();
      var dec = new TextDecoder();
      var buf = '';
      function handle(block) {
        var ev = 'message', data = '';
        block.split('\n').forEach(function (line) {
          if (line.indexOf('event:') === 0) ev = $.trim(line.slice(6));
          else if (line.indexOf('data:') === 0) data += line.slice(5);
        });
        if (!data) return;
        var d; try { d = JSON.parse(data); } catch (e) { return; }
        if (ev === 'thinking') live.thinking(d.t || '');
        else if (ev === 'step') live.step(d);
        else if (ev === 'content') live.content(d.t || '');
        else if (ev === 'reset') live.reset();
        else if (ev === 'done') { if (d.expert) lastExpert = d.expert; finalReply = d.reply || ''; history.push({ role: 'assistant', content: finalReply }); live.done(d); finish(true); gotReply(finalReply); }
        else if (ev === 'error') finish(false, errText(d.code, d.message));
      }
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            if (buf) handle(buf);
            if (finalReply === null) finish(false, tr('errInterrupted'));
            return;
          }
          buf += dec.decode(res.value, { stream: true });
          var i;
          while ((i = buf.indexOf('\n\n')) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 2); }
          return pump();
        });
      }
      return pump();
    }).catch(function () {
      if (finalReply === null) finish(false, tr('errConn'));
    });
  }

  // ---------------------------------------------------------------------------
  // Microphone: record → Groq Whisper → text in the message box
  // ---------------------------------------------------------------------------
  var $mic = $('#chatMic');
  var $msgInput = $('#chatMessage');
  var recorder = null, recChunks = [], recTimer = null, recStart = 0;
  var recSendAfter = false;   // Send pressed while recording: stop, transcribe, then send automatically
  var recDiscard = false;     // chat closed while recording: stop and throw the recording away

  // Stops the recording and the "Listening… 0:00" timer. then: 'send' | 'discard' | undefined (just transcribe).
  function stopRecording(then) {
    recSendAfter = then === 'send';
    recDiscard = then === 'discard';
    clearInterval(recTimer); recTimer = null;
    if (recorder && recorder.state === 'recording') {
      micState('busy', tr('transcribing'));
      try { recorder.stop(); } catch (e) { recorder = null; micState('idle'); }
    } else {
      recorder = null;
      micState('idle');
    }
  }
  function isRecording() { return !!(recorder && recorder.state === 'recording'); }

  function micState(state, text) {
    $mic.removeClass('az-mic--rec az-mic--busy');
    if (state === 'rec') $mic.addClass('az-mic--rec').attr('aria-label', 'Stop recording');
    else if (state === 'busy') $mic.addClass('az-mic--busy');
    else $mic.attr('aria-label', 'Voice message');
    $msgInput.attr('placeholder', text || currentPlaceholder());
  }
  function micNotice(text) {
    micState('idle', text);
    setTimeout(function () { if (!recorder) $msgInput.attr('placeholder', currentPlaceholder()); }, 3500);
  }

  $mic.on('click', function () {
    if (isRecording()) { stopRecording(); return; }
    if (recorder || $mic.hasClass('az-mic--busy')) return;   // still finishing the last recording
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      micNotice(tr('micUnsupported'));
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      var mime = '';
      for (var i = 0; i < types.length; i++) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) { mime = types[i]; break; }
      }
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recChunks = [];
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      recorder.onstop = function () {
        clearInterval(recTimer); recTimer = null;
        stream.getTracks().forEach(function (t) { t.stop(); });
        var type = ((recorder && recorder.mimeType) || mime || 'audio/webm').split(';')[0];
        var blob = new Blob(recChunks, { type: type });
        recorder = null;
        var discard = recDiscard;
        recDiscard = false;
        if (discard) { recSendAfter = false; micState('idle'); return; }
        if (blob.size < 1500) {
          micState('idle');
          var sendNow = recSendAfter; recSendAfter = false;
          if (sendNow && $.trim($msgInput.val())) $('#chatForm').trigger('submit');
          return;
        }
        micState('busy', tr('transcribing'));
        var fd = new FormData();
        fd.append('audio', blob, 'voice.' + (type.indexOf('mp4') > -1 ? 'm4a' : type.indexOf('ogg') > -1 ? 'ogg' : 'webm'));
        fetch('api/transcribe.php', { method: 'POST', body: fd })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (j && j.text) {
              var cur = $.trim($msgInput.val());
              $msgInput.val(cur ? cur + ' ' + j.text : j.text);
              micState('idle');
              var sendNow = recSendAfter; recSendAfter = false;
              if (sendNow) { $('#chatForm').trigger('submit'); return; }
              $msgInput.trigger('focus');
              // Show the whole transcription, ready to correct: caret at the end, box grown to fit.
              var el = $msgInput[0];
              growBox(el);
              try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {}
              el.scrollTop = el.scrollHeight;
            } else {
              recSendAfter = false;
              micNotice(convLang === 'en' && j && j.error ? j.error : tr('micNotUnderstood'));
            }
          })
          .catch(function () { recSendAfter = false; micNotice(tr('micNoServer')); });
      };
      recorder.start();
      recStart = Date.now();
      micState('rec', tr('listening', { t: '0:00' }));
      clearInterval(recTimer);
      recTimer = setInterval(function () {
        if (!isRecording()) { clearInterval(recTimer); recTimer = null; return; }   // never tick after the mic stopped
        var s = Math.floor((Date.now() - recStart) / 1000);
        $msgInput.attr('placeholder', tr('listening', { t: Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2) }));
        if (s >= 120 && recorder && recorder.state === 'recording') recorder.stop();
      }, 500);
    }).catch(function () {
      micNotice(tr('micDenied'));
    });
  });

  // ---------------------------------------------------------------------------
  // Share chat (read-only link) and emotional-therapy audio
  // ---------------------------------------------------------------------------
  var EXTRA_I18N = {
    en: {
      shareChat: 'Share chat', shareReady: 'Share this link. Anyone who has it can read this chat:',
      shareCopy: 'Copy', shareCopiedBtn: 'Copied', shareFail: 'Could not create the link. Please try again.',
      shareEmpty: 'Send a message first, then share the chat.', sharedBanner: 'Shared conversation · read only',
      sharedNew: 'Start your own chat', sharedMissing: 'This shared chat could not be found.',
      thChoose: 'Choose a therapy to listen to:', thOther: 'Other therapies', thPlay: 'Play', thStop: 'Stop',
      th_islamic: 'Islamic · Quran', th_christian: 'Christian · Psalms', th_music: 'Music therapy',
      th_nature: 'Nature sounds', th_healing: 'Sound healing',
      psalm: 'Psalm', psalmSub: 'Read in English (King James and classic translations)',
      thGenSub: 'Created live on your device',
      g_rain: 'Rain', g_ocean: 'Ocean waves', g_wind: 'Gentle wind', g_bowl: 'Singing bowl', g_bell: 'Church bell',
      g_purr: 'Cat purr', g_528: '528 Hz tone', g_432: '432 Hz tone', g_schumann: 'Schumann 7.83 Hz (headphones)'
    },
    pt: {
      shareChat: 'Partilhar conversa', shareReady: 'Partilhe este link. Quem o tiver pode ler esta conversa:',
      shareCopy: 'Copiar', shareCopiedBtn: 'Copiado', shareFail: 'Não foi possível criar o link. Tente novamente.',
      shareEmpty: 'Envie primeiro uma mensagem e depois partilhe a conversa.', sharedBanner: 'Conversa partilhada · apenas leitura',
      sharedNew: 'Começar a minha conversa', sharedMissing: 'Não foi possível encontrar esta conversa partilhada.',
      thChoose: 'Escolha uma terapia para ouvir:', thOther: 'Outras terapias', thPlay: 'Ouvir', thStop: 'Parar',
      th_islamic: 'Islâmica · Alcorão', th_christian: 'Cristã · Salmos', th_music: 'Musicoterapia',
      th_nature: 'Sons da natureza', th_healing: 'Cura pelo som',
      psalm: 'Salmo', psalmSub: 'Lido em inglês (King James e traduções clássicas)',
      thGenSub: 'Criado ao vivo no seu dispositivo',
      g_rain: 'Chuva', g_ocean: 'Ondas do mar', g_wind: 'Vento suave', g_bowl: 'Taça tibetana', g_bell: 'Sino de igreja',
      g_purr: 'Ronronar de gato', g_528: 'Tom de 528 Hz', g_432: 'Tom de 432 Hz', g_schumann: 'Schumann 7,83 Hz (auscultadores)'
    },
    es: {
      shareChat: 'Compartir chat', shareReady: 'Comparte este enlace. Quien lo tenga puede leer este chat:',
      shareCopy: 'Copiar', shareCopiedBtn: 'Copiado', shareFail: 'No se pudo crear el enlace. Inténtalo de nuevo.',
      shareEmpty: 'Envía primero un mensaje y luego comparte el chat.', sharedBanner: 'Conversación compartida · solo lectura',
      sharedNew: 'Empezar mi propio chat', sharedMissing: 'No se encontró esta conversación compartida.',
      thChoose: 'Elige una terapia para escuchar:', thOther: 'Otras terapias', thPlay: 'Escuchar', thStop: 'Detener',
      th_islamic: 'Islámica · Corán', th_christian: 'Cristiana · Salmos', th_music: 'Musicoterapia',
      th_nature: 'Sonidos de la naturaleza', th_healing: 'Sanación con sonido',
      psalm: 'Salmo', psalmSub: 'Leído en inglés (King James y traducciones clásicas)',
      thGenSub: 'Creado en directo en tu dispositivo',
      g_rain: 'Lluvia', g_ocean: 'Olas del mar', g_wind: 'Viento suave', g_bowl: 'Cuenco tibetano', g_bell: 'Campana de iglesia',
      g_purr: 'Ronroneo de gato', g_528: 'Tono de 528 Hz', g_432: 'Tono de 432 Hz', g_schumann: 'Schumann 7,83 Hz (auriculares)'
    },
    fr: {
      shareChat: 'Partager la conversation', shareReady: 'Partagez ce lien. Toute personne qui l’a peut lire cette conversation :',
      shareCopy: 'Copier', shareCopiedBtn: 'Copié', shareFail: 'Impossible de créer le lien. Veuillez réessayer.',
      shareEmpty: 'Envoyez d’abord un message, puis partagez la conversation.', sharedBanner: 'Conversation partagée · lecture seule',
      sharedNew: 'Commencer ma conversation', sharedMissing: 'Cette conversation partagée est introuvable.',
      thChoose: 'Choisissez une thérapie à écouter :', thOther: 'Autres thérapies', thPlay: 'Écouter', thStop: 'Arrêter',
      th_islamic: 'Islamique · Coran', th_christian: 'Chrétienne · Psaumes', th_music: 'Musicothérapie',
      th_nature: 'Sons de la nature', th_healing: 'Guérison par le son',
      psalm: 'Psaume', psalmSub: 'Lu en anglais (King James et traductions classiques)',
      thGenSub: 'Créé en direct sur votre appareil',
      g_rain: 'Pluie', g_ocean: 'Vagues de l’océan', g_wind: 'Vent doux', g_bowl: 'Bol chantant', g_bell: 'Cloche d’église',
      g_purr: 'Ronronnement de chat', g_528: 'Son de 528 Hz', g_432: 'Son de 432 Hz', g_schumann: 'Schumann 7,83 Hz (casque)'
    },
    de: {
      shareChat: 'Chat teilen', shareReady: 'Teilen Sie diesen Link. Jeder, der ihn hat, kann diesen Chat lesen:',
      shareCopy: 'Kopieren', shareCopiedBtn: 'Kopiert', shareFail: 'Der Link konnte nicht erstellt werden. Bitte erneut versuchen.',
      shareEmpty: 'Senden Sie zuerst eine Nachricht und teilen Sie dann den Chat.', sharedBanner: 'Geteilter Chat · nur lesen',
      sharedNew: 'Eigenen Chat starten', sharedMissing: 'Dieser geteilte Chat wurde nicht gefunden.',
      thChoose: 'Wählen Sie eine Therapie zum Anhören:', thOther: 'Weitere Therapien', thPlay: 'Abspielen', thStop: 'Stopp',
      th_islamic: 'Islamisch · Koran', th_christian: 'Christlich · Psalmen', th_music: 'Musiktherapie',
      th_nature: 'Naturklänge', th_healing: 'Klangheilung',
      psalm: 'Psalm', psalmSub: 'Auf Englisch gelesen (King James und klassische Übersetzungen)',
      thGenSub: 'Live auf Ihrem Gerät erzeugt',
      g_rain: 'Regen', g_ocean: 'Meereswellen', g_wind: 'Sanfter Wind', g_bowl: 'Klangschale', g_bell: 'Kirchenglocke',
      g_purr: 'Katzenschnurren', g_528: '528-Hz-Ton', g_432: '432-Hz-Ton', g_schumann: 'Schumann 7,83 Hz (Kopfhörer)'
    },
    it: {
      shareChat: 'Condividi chat', shareReady: 'Condividi questo link. Chi lo ha può leggere questa chat:',
      shareCopy: 'Copia', shareCopiedBtn: 'Copiato', shareFail: 'Impossibile creare il link. Riprova.',
      shareEmpty: 'Invia prima un messaggio, poi condividi la chat.', sharedBanner: 'Conversazione condivisa · sola lettura',
      sharedNew: 'Inizia la mia chat', sharedMissing: 'Questa conversazione condivisa non è stata trovata.',
      thChoose: 'Scegli una terapia da ascoltare:', thOther: 'Altre terapie', thPlay: 'Ascolta', thStop: 'Ferma',
      th_islamic: 'Islamica · Corano', th_christian: 'Cristiana · Salmi', th_music: 'Musicoterapia',
      th_nature: 'Suoni della natura', th_healing: 'Guarigione con il suono',
      psalm: 'Salmo', psalmSub: 'Letto in inglese (King James e traduzioni classiche)',
      thGenSub: 'Creato dal vivo sul tuo dispositivo',
      g_rain: 'Pioggia', g_ocean: 'Onde del mare', g_wind: 'Vento leggero', g_bowl: 'Campana tibetana', g_bell: 'Campana di chiesa',
      g_purr: 'Fusa del gatto', g_528: 'Tono a 528 Hz', g_432: 'Tono a 432 Hz', g_schumann: 'Schumann 7,83 Hz (cuffie)'
    }
  };
  for (var xl in EXTRA_I18N) if (I18N[xl]) $.extend(I18N[xl], EXTRA_I18N[xl]);
  var EXTRA_I18N2 = {
    en: { th_hindu: 'Hindu · Bhagavad Gita', th_buddhist: 'Buddhist · Dhammapada', th_jewish: 'Jewish · Psalms', th_breathing: 'Breathing & meditation', th_sleep: 'Sleep sounds',
      g_tanpura: 'Tanpura drone (Om meditation)', g_breathe46: 'Calm breathing 4-6', g_box: 'Box breathing 4-4-4-4', g_478: 'Breathing 4-7-8',
      g_brown: 'Deep brown noise', g_delta: 'Delta 2 Hz (headphones)', g_softrain: 'Soft rain', inhale: 'Breathe in', hold: 'Hold', exhale: 'Breathe out', readSub: 'Read in English · LibriVox' },
    pt: { th_hindu: 'Hindu · Bhagavad Gita', th_buddhist: 'Budista · Dhammapada', th_jewish: 'Judaica · Salmos', th_breathing: 'Respiração e meditação', th_sleep: 'Sons para dormir',
      g_tanpura: 'Tanpura (meditação Om)', g_breathe46: 'Respiração calma 4-6', g_box: 'Respiração quadrada 4-4-4-4', g_478: 'Respiração 4-7-8',
      g_brown: 'Ruído castanho profundo', g_delta: 'Delta 2 Hz (auscultadores)', g_softrain: 'Chuva suave', inhale: 'Inspire', hold: 'Segure', exhale: 'Expire', readSub: 'Lido em inglês · LibriVox' },
    es: { th_hindu: 'Hindú · Bhagavad Gita', th_buddhist: 'Budista · Dhammapada', th_jewish: 'Judía · Salmos', th_breathing: 'Respiración y meditación', th_sleep: 'Sonidos para dormir',
      g_tanpura: 'Tanpura (meditación Om)', g_breathe46: 'Respiración tranquila 4-6', g_box: 'Respiración cuadrada 4-4-4-4', g_478: 'Respiración 4-7-8',
      g_brown: 'Ruido marrón profundo', g_delta: 'Delta 2 Hz (auriculares)', g_softrain: 'Lluvia suave', inhale: 'Inhala', hold: 'Mantén', exhale: 'Exhala', readSub: 'Leído en inglés · LibriVox' },
    fr: { th_hindu: 'Hindoue · Bhagavad Gita', th_buddhist: 'Bouddhiste · Dhammapada', th_jewish: 'Juive · Psaumes', th_breathing: 'Respiration et méditation', th_sleep: 'Sons pour dormir',
      g_tanpura: 'Tanpura (méditation Om)', g_breathe46: 'Respiration calme 4-6', g_box: 'Respiration carrée 4-4-4-4', g_478: 'Respiration 4-7-8',
      g_brown: 'Bruit brun profond', g_delta: 'Delta 2 Hz (casque)', g_softrain: 'Pluie douce', inhale: 'Inspirez', hold: 'Retenez', exhale: 'Expirez', readSub: 'Lu en anglais · LibriVox' },
    de: { th_hindu: 'Hinduistisch · Bhagavad Gita', th_buddhist: 'Buddhistisch · Dhammapada', th_jewish: 'Jüdisch · Psalmen', th_breathing: 'Atmung & Meditation', th_sleep: 'Schlafklänge',
      g_tanpura: 'Tanpura (Om-Meditation)', g_breathe46: 'Ruhige Atmung 4-6', g_box: 'Box-Atmung 4-4-4-4', g_478: 'Atmung 4-7-8',
      g_brown: 'Tiefes braunes Rauschen', g_delta: 'Delta 2 Hz (Kopfhörer)', g_softrain: 'Sanfter Regen', inhale: 'Einatmen', hold: 'Halten', exhale: 'Ausatmen', readSub: 'Auf Englisch gelesen · LibriVox' },
    it: { th_hindu: 'Induista · Bhagavad Gita', th_buddhist: 'Buddhista · Dhammapada', th_jewish: 'Ebraica · Salmi', th_breathing: 'Respirazione e meditazione', th_sleep: 'Suoni per dormire',
      g_tanpura: 'Tanpura (meditazione Om)', g_breathe46: 'Respirazione calma 4-6', g_box: 'Respirazione quadrata 4-4-4-4', g_478: 'Respirazione 4-7-8',
      g_brown: 'Rumore marrone profondo', g_delta: 'Delta 2 Hz (cuffie)', g_softrain: 'Pioggia leggera', inhale: 'Inspira', hold: 'Trattieni', exhale: 'Espira', readSub: 'Letto in inglese · LibriVox' }
  };
  for (var xl2 in EXTRA_I18N2) if (I18N[xl2]) $.extend(I18N[xl2], EXTRA_I18N2[xl2]);
  var EXTRA_I18N3 = {
    en: { st_emotional: 'Emotional therapy', st_remedies: 'Natural remedies', st_detox: 'Detox plan', st_recipes: 'Healthy recipes', st_sleep: 'Better sleep',
      st_emotional_q: 'I need emotional therapy. Can you help me?', st_remedies_q: 'What natural remedies do you recommend for me?', st_detox_q: 'Can you give me a detox plan?', st_recipes_q: 'Give me some healthy recipes for my health, please.', st_sleep_q: 'How can I sleep better?' },
    pt: { st_emotional: 'Terapia emocional', st_remedies: 'Remédios naturais', st_detox: 'Plano de desintoxicação', st_recipes: 'Receitas saudáveis', st_sleep: 'Dormir melhor',
      st_emotional_q: 'Preciso de terapia emocional. Pode ajudar-me?', st_remedies_q: 'Quais remédios naturais me recomenda para a minha saúde?', st_detox_q: 'Pode dar-me um plano de desintoxicação?', st_recipes_q: 'Quero receitas saudáveis para a minha saúde.', st_sleep_q: 'Como posso dormir melhor? Preciso de ajuda.' },
    es: { st_emotional: 'Terapia emocional', st_remedies: 'Remedios naturales', st_detox: 'Plan de desintoxicación', st_recipes: 'Recetas saludables', st_sleep: 'Dormir mejor',
      st_emotional_q: 'Necesito terapia emocional. ¿Puedes ayudarme?', st_remedies_q: '¿Qué remedios naturales me recomiendas?', st_detox_q: '¿Puedes darme un plan de desintoxicación?', st_recipes_q: 'Dame recetas saludables, por favor.', st_sleep_q: '¿Cómo puedo dormir mejor?' },
    fr: { st_emotional: 'Thérapie émotionnelle', st_remedies: 'Remèdes naturels', st_detox: 'Plan détox', st_recipes: 'Recettes saines', st_sleep: 'Mieux dormir',
      st_emotional_q: 'J’ai besoin d’une thérapie émotionnelle. Pouvez-vous m’aider ?', st_remedies_q: 'Quels remèdes naturels me conseillez-vous ?', st_detox_q: 'Je voudrais un plan détox, pouvez-vous m’aider ?', st_recipes_q: 'Je voudrais des recettes saines pour ma santé.', st_sleep_q: 'Comment puis-je mieux dormir ?' },
    de: { st_emotional: 'Emotionale Therapie', st_remedies: 'Natürliche Heilmittel', st_detox: 'Entgiftungsplan', st_recipes: 'Gesunde Rezepte', st_sleep: 'Besser schlafen',
      st_emotional_q: 'Ich brauche eine emotionale Therapie. Können Sie mir helfen?', st_remedies_q: 'Welche natürlichen Heilmittel empfehlen Sie mir?', st_detox_q: 'Ich möchte einen Entgiftungsplan.', st_recipes_q: 'Ich möchte gesunde Rezepte für meine Gesundheit.', st_sleep_q: 'Wie kann ich besser schlafen?' },
    it: { st_emotional: 'Terapia emotiva', st_remedies: 'Rimedi naturali', st_detox: 'Piano detox', st_recipes: 'Ricette sane', st_sleep: 'Dormire meglio',
      st_emotional_q: 'Ho bisogno di una terapia emotiva. Puoi aiutarmi?', st_remedies_q: 'Quali rimedi naturali mi consigli per la mia salute?', st_detox_q: 'Vorrei un piano detox per la mia salute.', st_recipes_q: 'Vorrei delle ricette sane per la mia salute.', st_sleep_q: 'Come posso dormire meglio? Ho bisogno di aiuto.' }
  };
  for (var xl3 in EXTRA_I18N3) if (I18N[xl3]) $.extend(I18N[xl3], EXTRA_I18N3[xl3]);
  var EXTRA_I18N4 = {
    en: { st_intro: 'I can help you with {st_emotional}, {st_remedies}, {st_detox}, {st_recipes} and {st_sleep}.',
      st_emotional_w: 'emotional therapy', st_remedies_w: 'natural remedies', st_detox_w: 'detox plans', st_recipes_w: 'healthy recipes', st_sleep_w: 'better sleep' },
    pt: { st_intro: 'Posso ajudar com {st_emotional}, {st_remedies}, {st_detox}, {st_recipes} e {st_sleep}.',
      st_emotional_w: 'terapia emocional', st_remedies_w: 'remédios naturais', st_detox_w: 'planos de desintoxicação', st_recipes_w: 'receitas saudáveis', st_sleep_w: 'dormir melhor' },
    es: { st_intro: 'Puedo ayudarte con {st_emotional}, {st_remedies}, {st_detox}, {st_recipes} y {st_sleep}.',
      st_emotional_w: 'terapia emocional', st_remedies_w: 'remedios naturales', st_detox_w: 'planes de desintoxicación', st_recipes_w: 'recetas saludables', st_sleep_w: 'dormir mejor' },
    fr: { st_intro: 'Je peux vous aider : {st_emotional}, {st_remedies}, {st_detox}, {st_recipes} et {st_sleep}.',
      st_emotional_w: 'thérapie émotionnelle', st_remedies_w: 'remèdes naturels', st_detox_w: 'plans détox', st_recipes_w: 'recettes saines', st_sleep_w: 'mieux dormir' },
    de: { st_intro: 'Ich helfe Ihnen bei {st_emotional}, {st_remedies}, {st_detox}, {st_recipes} und {st_sleep}.',
      st_emotional_w: 'emotionaler Therapie', st_remedies_w: 'natürlichen Heilmitteln', st_detox_w: 'Entgiftungsplänen', st_recipes_w: 'gesunden Rezepten', st_sleep_w: 'besserem Schlaf' },
    it: { st_intro: 'Posso aiutarti con {st_emotional}, {st_remedies}, {st_detox}, {st_recipes} e {st_sleep}.',
      st_emotional_w: 'terapia emotiva', st_remedies_w: 'rimedi naturali', st_detox_w: 'piani detox', st_recipes_w: 'ricette sane', st_sleep_w: 'dormire meglio' }
  };
  for (var xl4 in EXTRA_I18N4) if (I18N[xl4]) $.extend(I18N[xl4], EXTRA_I18N4[xl4]);

  // Suggestion buttons under the Naturopath's first message; tapping one asks it.
  var STARTERS = { naturopath: ['st_emotional', 'st_remedies', 'st_detox', 'st_recipes', 'st_sleep'],
    'andaluz ai': ['st_a_health', 'st_a_stress', 'st_a_work', 'st_a_money', 'st_a_plan'] };
  var STARTER_INTRO = { 'andaluz ai': 'st_a_intro' };
  var EXTRA_I18N5 = {
    en: { 'hello_andaluz ai': 'Hello! I’m your Andaluz AI assistant. Tell me your problem or what you need to solve, and I’ll help you find the best solution.',
      personalAssistant: 'Personal Assistant', st_a_intro: 'For example: {st_a_health}, {st_a_stress}, {st_a_work}, {st_a_money} or {st_a_plan}.',
      st_a_health_w: 'a health problem', st_a_stress_w: 'stress and sleep', st_a_work_w: 'work', st_a_money_w: 'money', st_a_plan_w: 'a plan for my goals',
      st_a_health_q: 'I have a health problem and I need a natural solution.', st_a_stress_q: 'I feel stressed and I can’t sleep well. What can I do?',
      st_a_work_q: 'I have a problem at work. Can you help me solve it?', st_a_money_q: 'I need help organising my money. Where do I start?',
      st_a_plan_q: 'Help me make a plan to reach my goals.' },
    pt: { 'hello_andaluz ai': 'Olá! Sou o seu assistente Andaluz AI. Conte-me o seu problema ou o que precisa de resolver, e eu ajudo a encontrar a melhor solução.',
      personalAssistant: 'Assistente Pessoal', st_a_intro: 'Por exemplo: {st_a_health}, {st_a_stress}, {st_a_work}, {st_a_money} ou {st_a_plan}.',
      st_a_health_w: 'um problema de saúde', st_a_stress_w: 'stress e sono', st_a_work_w: 'trabalho', st_a_money_w: 'dinheiro', st_a_plan_w: 'um plano para os meus objetivos',
      st_a_health_q: 'Tenho um problema de saúde e preciso de uma solução natural.', st_a_stress_q: 'Sinto-me stressado e não durmo bem. O que posso fazer?',
      st_a_work_q: 'Tenho um problema no trabalho. Pode ajudar-me a resolvê-lo?', st_a_money_q: 'Preciso de ajuda para organizar o meu dinheiro. Por onde começo?',
      st_a_plan_q: 'Ajude-me a fazer um plano para alcançar os meus objetivos.' },
    es: { 'hello_andaluz ai': '¡Hola! Soy tu asistente de Andaluz AI. Cuéntame tu problema o lo que necesitas resolver y te ayudaré a encontrar la mejor solución.',
      personalAssistant: 'Asistente personal', st_a_intro: 'Por ejemplo: {st_a_health}, {st_a_stress}, {st_a_work}, {st_a_money} o {st_a_plan}.',
      st_a_health_w: 'un problema de salud', st_a_stress_w: 'estrés y sueño', st_a_work_w: 'trabajo', st_a_money_w: 'dinero', st_a_plan_w: 'un plan para mis metas',
      st_a_health_q: 'Tengo un problema de salud y necesito una solución natural.', st_a_stress_q: 'Estoy estresado y no duermo bien. ¿Qué puedo hacer?',
      st_a_work_q: 'Tengo un problema en el trabajo. ¿Me ayudas a resolverlo?', st_a_money_q: 'Necesito ayuda para organizar mi dinero. ¿Por dónde empiezo?',
      st_a_plan_q: 'Ayúdame a hacer un plan para alcanzar mis metas.' },
    fr: { 'hello_andaluz ai': 'Bonjour ! Je suis votre assistant Andaluz AI. Parlez-moi de votre problème ou de ce que vous devez résoudre, et je vous aiderai à trouver la meilleure solution.',
      personalAssistant: 'Assistant personnel', st_a_intro: 'Par exemple : {st_a_health}, {st_a_stress}, {st_a_work}, {st_a_money} ou {st_a_plan}.',
      st_a_health_w: 'un problème de santé', st_a_stress_w: 'stress et sommeil', st_a_work_w: 'travail', st_a_money_w: 'argent', st_a_plan_w: 'un plan pour mes objectifs',
      st_a_health_q: 'J’ai un problème de santé et je cherche une solution naturelle.', st_a_stress_q: 'Je suis stressé et je dors mal. Que puis-je faire ?',
      st_a_work_q: 'J’ai un problème au travail. Pouvez-vous m’aider à le résoudre ?', st_a_money_q: 'J’ai besoin d’aide pour organiser mon argent. Par où commencer ?',
      st_a_plan_q: 'Aidez-moi à faire un plan pour atteindre mes objectifs.' },
    de: { 'hello_andaluz ai': 'Hallo! Ich bin Ihr Andaluz-AI-Assistent. Erzählen Sie mir von Ihrem Problem oder davon, was Sie lösen möchten, und ich helfe Ihnen, die beste Lösung zu finden.',
      personalAssistant: 'Persönlicher Assistent', st_a_intro: 'Zum Beispiel: {st_a_health}, {st_a_stress}, {st_a_work}, {st_a_money} oder {st_a_plan}.',
      st_a_health_w: 'ein Gesundheitsproblem', st_a_stress_w: 'Stress und Schlaf', st_a_work_w: 'Arbeit', st_a_money_w: 'Geld', st_a_plan_w: 'ein Plan für meine Ziele',
      st_a_health_q: 'Ich habe ein Gesundheitsproblem und suche eine natürliche Lösung.', st_a_stress_q: 'Ich bin gestresst und schlafe schlecht. Was kann ich tun?',
      st_a_work_q: 'Ich habe ein Problem bei der Arbeit. Können Sie mir helfen, es zu lösen?', st_a_money_q: 'Ich brauche Hilfe, um mein Geld zu ordnen. Wo fange ich an?',
      st_a_plan_q: 'Helfen Sie mir, einen Plan für meine Ziele zu machen.' },
    it: { 'hello_andaluz ai': 'Ciao! Sono il tuo assistente Andaluz AI. Raccontami il tuo problema o cosa devi risolvere e ti aiuterò a trovare la soluzione migliore.',
      personalAssistant: 'Assistente personale', st_a_intro: 'Per esempio: {st_a_health}, {st_a_stress}, {st_a_work}, {st_a_money} o {st_a_plan}.',
      st_a_health_w: 'un problema di salute', st_a_stress_w: 'stress e sonno', st_a_work_w: 'lavoro', st_a_money_w: 'soldi', st_a_plan_w: 'un piano per i miei obiettivi',
      st_a_health_q: 'Ho un problema di salute e cerco una soluzione naturale.', st_a_stress_q: 'Sono stressato e dormo male. Cosa posso fare?',
      st_a_work_q: 'Ho un problema al lavoro. Puoi aiutarmi a risolverlo?', st_a_money_q: 'Ho bisogno di aiuto per organizzare i miei soldi. Da dove comincio?',
      st_a_plan_q: 'Aiutami a fare un piano per raggiungere i miei obiettivi.' }
  };
  for (var xl5 in EXTRA_I18N5) if (I18N[xl5]) $.extend(I18N[xl5], EXTRA_I18N5[xl5]);
  function addStarters() {
    $('.az-starters').remove();
    var list = STARTERS[String(currentAgent).toLowerCase()];
    if (!list || !liveEndpoint()) return;
    // The topics are written into the greeting as a sentence; each topic can be tapped.
    var html = escapeHtml(tr(STARTER_INTRO[String(currentAgent).toLowerCase()] || 'st_intro'));
    list.forEach(function (k) {
      html = html.split('{' + k + '}').join('<a href="#" class="az-topic" data-k="' + k + '">' + escapeHtml(tr(k + '_w')) + '</a>');
    });
    var $msg = $('#chatBotMsg');
    $msg.html(escapeHtml($msg.text()) + '<br>' + html);
  }
  $(document).on('click', '.az-topic', function (e) {
    e.preventDefault();
    if (busy) return;
    // A full sentence, so the agent can tell which language the visitor speaks.
    $('#chatMessage').val(tr($(this).attr('data-k') + '_q') || $(this).text());
    var send = document.getElementById('chatSend');
    if (send) send.click();
  });

  var transcript = [];       // what a shared link shows: [{r:'u'|'a', t, f?, s?, th?}]
  var lastUserText = '';
  var sharedMode = false;

  // ---- Therapy catalogue (files verified to stream; generated sounds need no files) ----
  var QURAN = 'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/';
  var PSALMS = 'https://archive.org/download/somepsalms_2412_librivox/psalms_';
  var CHOPIN = 'https://archive.org/download/musopen-chopin-complete-works-flac/';
  var LV = 'https://archive.org/download/';
  var THERAPY_ORDER = ['islamic', 'christian', 'hindu', 'buddhist', 'jewish', 'music', 'nature', 'healing', 'breathing', 'sleep'];
  var THERAPY = {
    islamic: { credit: 'Mishary Rashid Alafasy · Al Quran Cloud', items: [
      { t: 'Surah Ar-Rahman', s: 'سورة الرحمن', url: QURAN + '55.mp3' },
      { t: 'Surah Ya-Sin', s: 'سورة يس', url: QURAN + '36.mp3' },
      { t: 'Surah Al-Mulk', s: 'سورة الملك', url: QURAN + '67.mp3' },
      { t: 'Surah Al-Fatiha', s: 'سورة الفاتحة', url: QURAN + '1.mp3' }] },
    christian: { credit: 'LibriVox · public domain', items: [
      { psalm: 23, url: PSALMS + '23_various_64kb.mp3' },
      { psalm: 46, url: PSALMS + '46_various_64kb.mp3' },
      { psalm: 27, url: PSALMS + '27_various_64kb.mp3' },
      { psalm: 34, url: PSALMS + '34_various_64kb.mp3' }] },
    music: { credit: 'Frédéric Chopin · Musopen · CC0 public domain', items: [
      { t: 'Chopin · Nocturne Op. 9 No. 2', url: CHOPIN + encodeURIComponent('Nocturne in E flat major, Op. 9 no. 2.mp3') },
      { t: 'Chopin · Berceuse Op. 57', url: CHOPIN + encodeURIComponent('Berceuse in D-flat major, Op. 57 .mp3') },
      { t: 'Chopin · Prelude “Raindrop”', url: CHOPIN + encodeURIComponent("Preludes, Op. 28 - No. 15 'Raindrop'.mp3") },
      { t: 'Chopin · Nocturne Op. 27 No. 2', url: CHOPIN + encodeURIComponent('Nocturne in D flat major, Op. 27 no. 2.mp3') }] },
    hindu: { credit: 'Bhagavad Gita, Edwin Arnold translation · LibriVox · public domain', items: [
      { t: 'Bhagavad Gita · Chapter 2', read: true, url: LV + 'bhagavad-gita_1502_librivox/songcelestialorbhagavadgita_02__64kb.mp3' },
      { t: 'Bhagavad Gita · Chapter 6 (meditation)', read: true, url: LV + 'bhagavad-gita_1502_librivox/songcelestialorbhagavadgita_06__64kb.mp3' },
      { t: 'Bhagavad Gita · Chapter 12 (faith)', read: true, url: LV + 'bhagavad-gita_1502_librivox/songcelestialorbhagavadgita_12__64kb.mp3' },
      { t: 'Isha Upanishad', read: true, url: LV + 'ishaupanishad_1503_librivox/ishaupanishad_01_unknown_64kb.mp3' },
      { g: 'tanpura' }] },
    buddhist: { credit: 'The Dhammapada · LibriVox · public domain', items: [
      { t: 'Dhammapada · The Twin-Verses', read: true, url: LV + 'dhammapada_2105_librivox/dhammapada_01_unknown_64kb.mp3' },
      { t: 'Dhammapada · Happiness', read: true, url: LV + 'dhammapada_2105_librivox/dhammapada_15_unknown_64kb.mp3' },
      { t: 'Dhammapada · Anger', read: true, url: LV + 'dhammapada_2105_librivox/dhammapada_17_unknown_64kb.mp3' },
      { g: 'bowl' }] },
    jewish: { credit: 'JPS 1917 Tanakh and World English Bible · LibriVox · public domain', items: [
      { t: 'Hallel · Psalms 113-118', read: true, url: LV + 'tanakh_jps_14_hallel_0712_librivox/thehallel_kg_64kb.mp3' },
      { t: 'Hallel · Psalms 113-118 (second reader)', read: true, url: LV + 'tanakh_jps_14_hallel_0712_librivox/thehallel_dew_64kb.mp3' },
      { t: 'Psalm 23', read: true, url: LV + 'psalms_selections_librivox/psalm_023_web_sjs_64kb.mp3' },
      { t: 'Psalm 131', read: true, url: LV + 'psalms_selections_librivox/psalm_131_web_apc_64kb.mp3' }] },
    nature: { items: [{ g: 'rain' }, { g: 'ocean' }, { g: 'wind' }] },
    healing: { items: [{ g: 'bowl' }, { g: 'bell' }, { g: 'purr' }, { g: '528' }, { g: '432' }, { g: 'schumann' }] },
    breathing: { items: [{ g: 'breathe46' }, { g: 'box' }, { g: '478' }, { g: 'tanpura' }] },
    sleep: { items: [{ g: 'brown' }, { g: 'softrain' }, { g: 'delta' }, { g: 'ocean' }] }
  };
  var THERAPY_RE = /\[\[THERAPY(?::([a-z]+))?\]\]/i;
  // Fallback when the model forgets the marker: the user clearly asked for therapy audio.
  var THERAPY_INTENT = /(therap|terapi|thérapie|surah|surat|\bsura\b|qur'?an|alcor[aã]o|cor[aá]n|coran\b|koran|psalm|salmo|psaume|rahman|recitation|tilawat|music ?therapy|musicoterap|musicothérap|musikthera|sound healing|nature sounds|bhagavad|\bgita\b|mantra|bhajan|dhammapada|hallel|guided breathing|breathing exercise|sleep sounds|sleep music)/i;

  function itemTitle(cat, it) { return it.g ? tr('g_' + it.g) : (it.psalm ? tr('psalm') + ' ' + it.psalm : it.t); }
  function itemSub(cat, it) { return it.g ? tr('thGenSub') : (it.psalm ? tr('psalmSub') : (it.read ? tr('readSub') : (it.s || ''))); }

  // ---- Generated sounds (Web Audio) ----
  var amb = { nodes: [], timers: [], out: null, $p: null, t0: 0, tick: null, stopT: null };
  function audioCtx() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!tone.ctx) tone.ctx = new AC();
    if (tone.ctx.state === 'suspended') tone.ctx.resume();
    return tone.ctx;
  }
  function noiseBuf(ctx, kind) {
    var len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    var last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else d[i] = w;
    }
    return b;
  }
  function noise(ctx, kind) { var s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx, kind); s.loop = true; s.start(); amb.nodes.push(s); return s; }
  function filt(ctx, type, f, q) { var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; }
  function gainN(ctx, v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function lfo(ctx, f, depth, param) { var o = ctx.createOscillator(), g = gainN(ctx, depth); o.frequency.value = f; o.connect(g); g.connect(param); o.start(); amb.nodes.push(o); return o; }
  function sine(ctx, f, dest, pan) {
    var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    if (pan !== undefined && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = pan; o.connect(p); p.connect(dest); }
    else o.connect(dest);
    o.start(); amb.nodes.push(o); return o;
  }
  function strike(ctx, dest, f0, partials, decay, level) {
    var t = ctx.currentTime;
    partials.forEach(function (p) {
      [1, 1.0025].forEach(function (det) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f0 * p[0] * det;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(level * p[1] / 2, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay * (p[2] || 1));
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + decay * (p[2] || 1) + 0.1);
      });
    });
  }
  var GEN = {
    rain: function (ctx, out) {
      var a = noise(ctx, 'white'), hp = filt(ctx, 'highpass', 1100), lp = filt(ctx, 'lowpass', 7500), g = gainN(ctx, 0.32);
      a.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
      var r = noise(ctx, 'brown'), lp2 = filt(ctx, 'lowpass', 320), g2 = gainN(ctx, 0.35);
      r.connect(lp2); lp2.connect(g2); g2.connect(out);
    },
    ocean: function (ctx, out) {
      var a = noise(ctx, 'brown'), lp = filt(ctx, 'lowpass', 650), g = gainN(ctx, 0.55);
      a.connect(lp); lp.connect(g); g.connect(out); lfo(ctx, 0.09, 0.45, g.gain);
      var b = noise(ctx, 'pink'), hp = filt(ctx, 'bandpass', 1800, 0.6), g2 = gainN(ctx, 0.06);
      b.connect(hp); hp.connect(g2); g2.connect(out); lfo(ctx, 0.09, 0.05, g2.gain);
    },
    wind: function (ctx, out) {
      var a = noise(ctx, 'pink'), bp = filt(ctx, 'bandpass', 520, 0.9), g = gainN(ctx, 0.7);
      a.connect(bp); bp.connect(g); g.connect(out); lfo(ctx, 0.05, 280, bp.frequency); lfo(ctx, 0.03, 0.3, g.gain);
    },
    bowl: function (ctx, out) {
      var hit = function () { strike(ctx, out, 196, [[1, 0.9, 1], [2.71, 0.45, 0.8], [5.15, 0.2, 0.55], [8.4, 0.08, 0.4]], 14, 0.5); };
      hit(); amb.timers.push(setInterval(hit, 11000));
    },
    bell: function (ctx, out) {
      var hit = function () { strike(ctx, out, 233, [[0.5, 0.6, 1.4], [1, 0.8, 1], [1.19, 0.5, 0.8], [1.5, 0.35, 0.7], [2, 0.45, 0.6], [2.5, 0.15, 0.45], [3, 0.12, 0.4]], 7, 0.45); };
      hit(); amb.timers.push(setInterval(hit, 6500));
    },
    purr: function (ctx, out) {
      var a = noise(ctx, 'brown'), lp = filt(ctx, 'lowpass', 220), am = gainN(ctx, 0.5), br = gainN(ctx, 0.7);
      a.connect(lp); lp.connect(am); am.connect(br); br.connect(out);
      var o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 26; var d = gainN(ctx, 0.5); o.connect(d); d.connect(am.gain); o.start(); amb.nodes.push(o);
      lfo(ctx, 0.45, 0.3, br.gain);
    },
    tanpura: function (ctx, out) {
      var lp = filt(ctx, 'lowpass', 1100), g = gainN(ctx, 0.55); lp.connect(g); g.connect(out); lfo(ctx, 0.12, 0.2, g.gain);
      [[130.81, 0.09], [196, 0.07], [261.63, 0.07], [130.81 * 1.003, 0.06]].forEach(function (n) {
        var o = ctx.createOscillator(), og = gainN(ctx, n[1]); o.type = 'sawtooth'; o.frequency.value = n[0]; o.connect(og); og.connect(lp); o.start(); amb.nodes.push(o);
      });
      var sub = gainN(ctx, 0.18); sub.connect(out); sine(ctx, 65.41, sub);
    },
    breathe46: function (ctx, out) { breathing(ctx, out, [4, 0, 6, 0]); },
    box: function (ctx, out) { breathing(ctx, out, [4, 4, 4, 4]); },
    '478': function (ctx, out) { breathing(ctx, out, [4, 7, 8, 0]); },
    brown: function (ctx, out) { var a = noise(ctx, 'brown'), lp = filt(ctx, 'lowpass', 480), g = gainN(ctx, 0.75); a.connect(lp); lp.connect(g); g.connect(out); },
    softrain: function (ctx, out) {
      var a = noise(ctx, 'pink'), hp = filt(ctx, 'highpass', 700), lp = filt(ctx, 'lowpass', 3800), g = gainN(ctx, 0.3);
      a.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
      var r = noise(ctx, 'brown'), lp2 = filt(ctx, 'lowpass', 260), g2 = gainN(ctx, 0.3); r.connect(lp2); lp2.connect(g2); g2.connect(out);
    },
    delta: function (ctx, out) {
      var g = gainN(ctx, 0.28); g.connect(out); sine(ctx, 150, g, -1); sine(ctx, 152, g, 1);
      var a = noise(ctx, 'brown'), lp = filt(ctx, 'lowpass', 400), g2 = gainN(ctx, 0.2); a.connect(lp); lp.connect(g2); g2.connect(out);
    },
    '528': function (ctx, out) { var g = gainN(ctx, 0.25); g.connect(out); sine(ctx, 528, g); },
    '432': function (ctx, out) { var g = gainN(ctx, 0.25); g.connect(out); sine(ctx, 432, g); },
    schumann: function (ctx, out) { var g = gainN(ctx, 0.3); g.connect(out); sine(ctx, 200, g, -1); sine(ctx, 207.83, g, 1); }
  };
  // Guided breathing: the tone rises while breathing in and falls while breathing out.
  function breathing(ctx, out, pat) {
    var o = ctx.createOscillator(), g = gainN(ctx, 0.0001), total = pat[0] + pat[1] + pat[2] + pat[3];
    o.type = 'sine'; o.connect(g); g.connect(out); o.start(); amb.nodes.push(o);
    var start = ctx.currentTime + 0.05, n = 0;
    function cycle() {
      var t = start + n * total; n++;
      o.frequency.setValueAtTime(196, t); g.gain.setValueAtTime(0.03, t);
      o.frequency.linearRampToValueAtTime(294, t + pat[0]); g.gain.linearRampToValueAtTime(0.22, t + pat[0]);
      o.frequency.setValueAtTime(294, t + pat[0] + pat[1]); g.gain.setValueAtTime(0.22, t + pat[0] + pat[1]);
      o.frequency.linearRampToValueAtTime(196, t + pat[0] + pat[1] + pat[2]); g.gain.linearRampToValueAtTime(0.03, t + pat[0] + pat[1] + pat[2]);
    }
    cycle(); cycle();
    amb.timers.push(setInterval(cycle, total * 1000));
    amb.phase = function (sec) {
      var x = sec % total;
      return x < pat[0] ? tr('inhale') : x < pat[0] + pat[1] ? tr('hold') : x < pat[0] + pat[1] + pat[2] ? tr('exhale') : tr('hold');
    };
  }
  function fmtTime(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function stopAmb() {
    if (amb.out && tone.ctx) {
      var o = amb.out, nodes = amb.nodes, t = tone.ctx.currentTime;
      try { o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + 0.5); } catch (e) {}
      setTimeout(function () { nodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); try { o.disconnect(); } catch (e) {} }, 600);
    }
    amb.timers.forEach(clearInterval); clearInterval(amb.tick); clearTimeout(amb.stopT);
    if (amb.$p) { amb.$p.removeClass('is-playing').find('.az-gen-btn').html('&#9654;&#xFE0E; ' + escapeHtml(tr('thPlay'))); }
    amb = { nodes: [], timers: [], out: null, $p: null, t0: 0, tick: null, stopT: null };
  }
  function pauseAudios(except) {
    $('audio').each(function () { if (this !== except && !this.paused) this.pause(); });
  }
  function stopAllAudio() { stopAmb(); pauseAudios(); if (typeof stopTone === 'function') stopTone(); if (typeof stopPrayer === 'function' && !stopAllAudio.keepPrayer) stopPrayer(); }
  function startAmb($p, key) {
    stopAllAudio();
    var ctx = audioCtx(); if (!ctx || !GEN[key]) return;
    var out = ctx.createGain(); out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2); out.connect(ctx.destination);
    amb.out = out; amb.$p = $p; amb.t0 = Date.now();
    GEN[key](ctx, out);
    $p.addClass('is-playing').find('.az-gen-btn').html('&#9632;&#xFE0E; ' + escapeHtml(tr('thStop')));
    var $time = $p.find('.az-gen-time');
    var show = function () { var s = (Date.now() - amb.t0) / 1000; $time.text(fmtTime(s) + (amb.phase ? ' · ' + amb.phase(s) : '')); };
    show(); amb.tick = setInterval(show, 250);
    amb.stopT = setTimeout(stopAmb, 20 * 60 * 1000);   // stops by itself after 20 minutes
  }

  // ---- Therapy UI ----
  function therapyChooser(title) {
    var $c = $('<div class="az-therapy"></div>');
    $c.append($('<div class="az-therapy__title"></div>').text(title || tr('thChoose')));
    var $o = $('<div class="az-therapy__opts"></div>');
    THERAPY_ORDER.forEach(function (k) {
      $o.append($('<button type="button" class="az-th-cat"></button>').attr('data-cat', k).text(tr('th_' + k)));
    });
    return $c.append($o);
  }
  function therapyPlayer(cat, idx, autoplay) {
    var c = THERAPY[cat];
    var $p = $('<div class="az-player"></div>').attr('data-cat', cat);
    var $ctl = $('<div class="az-player__ctl"></div>').append(
      $('<div class="az-player__gen"><button type="button" class="az-gen-btn"></button><span class="az-gen-time">0:00</span></div>'),
      $('<audio controls preload="none"></audio>'));
    var $list = $('<div class="az-player__list"></div>');
    c.items.forEach(function (it, i) {
      $list.append($('<button type="button" class="az-chip"></button>').attr('data-i', i).text(itemTitle(cat, it)));
    });
    $p.append($('<div class="az-player__cat"></div>').text(tr('th_' + cat)),
      $('<div class="az-player__title"></div>'), $('<div class="az-player__sub"></div>'), $ctl, $list);
    if (c.credit) $p.append($('<div class="az-player__credit"></div>').text(c.credit));
    $p.append(therapyChooser(tr('thOther')).addClass('az-therapy--small'));
    $p.find('.az-therapy--small .az-th-cat[data-cat="' + cat + '"]').remove();
    selectTrack($p, idx || 0, autoplay);
    return $p;
  }
  function selectTrack($p, i, autoplay) {
    var cat = $p.attr('data-cat'), c = THERAPY[cat], it = c.items[i] || c.items[0];
    $p.attr('data-i', i);
    $p.find('.az-chip').removeClass('is-on').eq(i).addClass('is-on');
    $p.find('.az-player__title').text(itemTitle(cat, it));
    $p.find('.az-player__sub').text(itemSub(cat, it));
    var item = $p.data('titem'); if (item) item.th = cat + ':' + i;
    var $gen = $p.find('.az-player__gen'), a = $p.find('audio')[0];
    if (amb.$p && amb.$p[0] === $p[0]) stopAmb();
    if (it.g) {
      $gen.show(); $(a).hide(); if (!a.paused) a.pause();
      $p.find('.az-gen-btn').html('&#9654;&#xFE0E; ' + escapeHtml(tr('thPlay')));
      $p.find('.az-gen-time').text('0:00');
      if (autoplay) startAmb($p, it.g);
    } else {
      $gen.hide(); $(a).show();
      a.src = it.url;
      if (autoplay) { var pr = a.play(); if (pr && pr.catch) pr.catch(function () {}); }
    }
  }
  function chooseTherapy(cat) {
    if (!THERAPY[cat]) return;
    var label = tr('th_' + cat);
    $('.az-starters').remove();
    $chatBody.append($('<div/>', { 'class': 'bubble bubble--user' }).append($('<div/>').text(label)));
    var $row = addBotMessage('');
    var $p = therapyPlayer(cat, 0, true);
    $row.find('.bubble--bot').empty().append($p);
    if (!sharedMode) {
      var item = { r: 'a', t: '', th: cat + ':0' };
      transcript.push({ r: 'u', t: label }, item);
      $p.data('titem', item);
      history.push({ role: 'user', content: label });
      history.push({ role: 'assistant', content: '[The app is now playing ' + label + ' audio for the user: ' + itemTitle(cat, THERAPY[cat].items[0]) + '.]' });
    }
    scrollChat();
  }
  // Called when an answer has finished: therapy buttons and the shareable transcript.
  function onAnswerDone(res, $answer) {
    var reply = res.reply || '';
    var m = reply.match(THERAPY_RE);
    var cat = m ? (m[1] || '').toLowerCase() : null;
    if (cat === null && THERAPY_INTENT.test(lastUserText)) cat = '';
    var item = { r: 'a', t: reply.replace(/\[\[THERAPY[^\]]*\]\]/gi, '').trim(), s: res.sources || [] };
    if (cat !== null && liveEndpoint()) {
      if (cat && THERAPY[cat]) { var $p = therapyPlayer(cat, 0, false); $p.data('titem', item); item.th = cat + ':0'; $answer.append($p); }
      else { $answer.append(therapyChooser()); item.th = 'choose'; }
      scrollChat();
    }
    if (!sharedMode) { transcript.push(item); azSaveChat(); }
  }

  // ---- Each visitor's conversation with each agent is kept in their browser: closing the chat, reloading the page or
  // coming back later continues the same conversation (last 40 messages, 7 days). "Start a new conversation" clears it. ----
  function azKeepKey(agent) { return 'az_chat_v1:' + String(agent || '').toLowerCase(); }
  function azSaveChat() {
    if (sharedMode || AZ_ADMIN || !currentAgent) return;
    try {
      var h = history.slice(-40).map(function (x) {
        var c = x.content;
        if (typeof c !== 'string') c = (c || []).filter(function (p) { return p && p.type === 'text'; }).map(function (p) { return p.text; }).join('\n');
        return { role: x.role, content: String(c).slice(0, 8000) };
      });
      localStorage.setItem(azKeepKey(currentAgent), JSON.stringify({ at: Date.now(), history: h, items: transcript.slice(-40) }));
    } catch (e) {}
  }
  function azForgetChat(agent) { try { localStorage.removeItem(azKeepKey(agent)); } catch (e) {} }
  function azRestoreChat(agent) {
    if (sharedMode || AZ_ADMIN) return;
    var d = null;
    try { d = JSON.parse(localStorage.getItem(azKeepKey(agent)) || 'null'); } catch (e) {}
    if (!d || !d.items || !d.items.length) return;
    if (Date.now() - (d.at || 0) > 7 * 864e5) { azForgetChat(agent); return; }
    var T = { en: ['Your previous conversation', 'Start a new conversation'], pt: ['A sua conversa anterior', 'Começar uma nova conversa'],
      es: ['Tu conversación anterior', 'Empezar una nueva conversación'], fr: ['Votre conversation précédente', 'Commencer une nouvelle conversation'],
      de: ['Ihr bisheriges Gespräch', 'Neues Gespräch beginnen'], it: ['La tua conversazione precedente', 'Inizia una nuova conversazione'] };
    var L = T[convLang] || T[String(window.AZ_LANG || 'en')] || T.en;
    $('.az-starters').remove();
    $chatBody.append($('<div class="chat__note az-kept" style="text-align:center;font-size:.85rem;opacity:.85;margin:6px 0"></div>').append(
      document.createTextNode(L[0] + ' · '),
      $('<a href="#"></a>').text(L[1]).on('click', function (e) { e.preventDefault(); azForgetChat(agent); azFreshNext = String(agent).toLowerCase(); openAgentChat(agent); })));
    d.items.forEach(function (it) {
      try {
        if (it.r === 'u') {
          var $u = $('<div/>', { 'class': 'bubble bubble--user' });
          (it.f || []).forEach(function (n) { $u.append($('<div class="az-shared-file"></div>').text('📎 ' + n)); });
          if (it.t) $u.append($('<div/>').text(it.t));
          $chatBody.append($u);
        } else {
          var $b = addBotMessage('').find('.bubble--bot').empty();
          if (it.t) $b.append($('<div class="az-answer"></div>').html(addToneButtons(renderMarkdown(it.t)) + sourcesHtml(it.s || [])));
          if (it.th === 'choose') $b.append(therapyChooser());
          else if (it.th) { var p = String(it.th).split(':'); if (THERAPY[p[0]]) $b.append(therapyPlayer(p[0], +p[1] || 0, false)); }
        }
      } catch (e) {}
    });
    history = (d.history || []).slice();
    transcript = d.items.slice();
    scrollChat();
  }


  // ---- Task 4: memory on the server, only with the visitor's permission (api/memory.php + api/lib-memory.php) ----
  // Asked once in the chat: "Remember my conversations?". Yes = the server keeps the visitor's conversations, preferences
  // and unfinished tasks for 7 days after their last message, so every agent can continue without the visitor repeating
  // themselves. "Forget me" deletes everything at once. The administrator window never shows this.
  var azFreshNext = '';   // "Start a new conversation": the next message starts fresh on the server too
  function azTakeFresh() { var f = !!azFreshNext && azFreshNext === String(currentAgent).toLowerCase(); azFreshNext = ''; return f; }
  var AZ_MEM_T = {
    en: { q: 'Remember my conversations?', d: 'Andaluz AI can remember your conversations, preferences and unfinished tasks on our server for 7 days after your last message, so you never have to repeat yourself. You can delete everything at any time.', yes: 'Yes, remember', no: 'No, thanks', on: 'Memory on', off: 'Memory off', turnOn: 'Turn on', forget: 'Forget me', gone: 'Done. Everything Andaluz AI remembered about you has been deleted.', privacy: 'Privacy' },
    pt: { q: 'Lembrar as minhas conversas?', d: 'A Andaluz AI pode lembrar as suas conversas, preferências e tarefas por terminar no nosso servidor durante 7 dias após a sua última mensagem, para que nunca tenha de se repetir. Pode apagar tudo a qualquer momento.', yes: 'Sim, lembrar', no: 'Não, obrigado', on: 'Memória ligada', off: 'Memória desligada', turnOn: 'Ligar', forget: 'Esquecer-me', gone: 'Feito. Tudo o que a Andaluz AI lembrava sobre si foi apagado.', privacy: 'Privacidade' },
    es: { q: '¿Recordar mis conversaciones?', d: 'Andaluz AI puede recordar tus conversaciones, preferencias y tareas pendientes en nuestro servidor durante 7 días después de tu último mensaje, para que nunca tengas que repetirte. Puedes borrarlo todo en cualquier momento.', yes: 'Sí, recordar', no: 'No, gracias', on: 'Memoria activada', off: 'Memoria desactivada', turnOn: 'Activar', forget: 'Olvidarme', gone: 'Hecho. Se ha borrado todo lo que Andaluz AI recordaba sobre ti.', privacy: 'Privacidad' },
    fr: { q: 'Se souvenir de mes conversations ?', d: 'Andaluz AI peut garder en mémoire vos conversations, vos préférences et vos tâches en cours sur notre serveur pendant 7 jours après votre dernier message, pour que vous n’ayez jamais à vous répéter. Vous pouvez tout effacer à tout moment.', yes: 'Oui, s’en souvenir', no: 'Non, merci', on: 'Mémoire activée', off: 'Mémoire désactivée', turnOn: 'Activer', forget: 'M’oublier', gone: 'C’est fait. Tout ce qu’Andaluz AI avait retenu sur vous a été effacé.', privacy: 'Confidentialité' },
    de: { q: 'Meine Gespräche merken?', d: 'Andaluz AI kann sich Ihre Gespräche, Vorlieben und offenen Aufgaben bis 7 Tage nach Ihrer letzten Nachricht auf unserem Server merken, damit Sie sich nie wiederholen müssen. Sie können jederzeit alles löschen.', yes: 'Ja, merken', no: 'Nein, danke', on: 'Gedächtnis an', off: 'Gedächtnis aus', turnOn: 'Einschalten', forget: 'Mich vergessen', gone: 'Erledigt. Alles, was Andaluz AI über Sie gespeichert hatte, wurde gelöscht.', privacy: 'Datenschutz' },
    it: { q: 'Ricordare le mie conversazioni?', d: 'Andaluz AI può ricordare le tue conversazioni, preferenze e attività in sospeso sul nostro server per 7 giorni dopo il tuo ultimo messaggio, così non dovrai mai ripeterti. Puoi cancellare tutto in qualsiasi momento.', yes: 'Sì, ricorda', no: 'No, grazie', on: 'Memoria attiva', off: 'Memoria disattivata', turnOn: 'Attiva', forget: 'Dimenticami', gone: 'Fatto. Tutto ciò che Andaluz AI ricordava di te è stato cancellato.', privacy: 'Privacy' }
  };
  function azMemT() { return AZ_MEM_T[convLang] || AZ_MEM_T[String(window.AZ_LANG || 'en')] || AZ_MEM_T.en; }
  function azMemState() { try { return localStorage.getItem('az_mem') || ''; } catch (e) { return ''; } }
  function azMemSet(v) { try { localStorage.setItem('az_mem', v); } catch (e) {} }
  function azMemCall(action) {
    return fetch('api/memory.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: action }) })
      .then(function (r) { return r.json(); }).catch(function () { return {}; });
  }
  function azMemPlace($box) {
    var $s = $chatBody.find('.az-starters').last();
    if ($s.length) $s.after($box); else { var $g = $chatBody.children().first(); if ($g.length) $g.after($box); else $chatBody.append($box); }
  }
  var azMemAgent = '';   // the agent name the chat was opened with (used to reopen it after "Forget me")
  function azMemOffer(name) {
    if (name) azMemAgent = name;
    if (sharedMode || AZ_ADMIN || !liveEndpoint()) return;
    $chatBody.find('.az-mem').remove();
    var t = azMemT(), st = azMemState(), $box = $('<div class="az-mem"></div>');
    if (st === 'yes') {
      $box.addClass('az-mem--line').append(document.createTextNode(t.on + ' · '), $('<a href="#" class="az-mem__forget"></a>').text(t.forget));
    } else if (st === 'no') {
      $box.addClass('az-mem--line').append(document.createTextNode(t.off + ' · '), $('<a href="#" class="az-mem__yes"></a>').text(t.turnOn));
    } else {
      $box.append($('<div class="az-mem__q"></div>').text(t.q), $('<div class="az-mem__d"></div>').text(t.d),
        $('<div class="az-mem__btns"></div>').append(
          $('<button type="button" class="az-mem__yes az-mem__btn--yes"></button>').text(t.yes),
          $('<button type="button" class="az-mem__no"></button>').text(t.no),
          $('<a href="privacy.html#memory" target="_blank" rel="noopener" class="az-mem__pv"></a>').text(t.privacy)));
    }
    azMemPlace($box);
  }
  $(document).on('click', '#chat .az-mem__yes', function (e) {
    e.preventDefault();
    azMemCall('consent').then(function (j) { if (j && j.ok) { azMemSet('yes'); azMemOffer(); } });
  });
  $(document).on('click', '#chat .az-mem__no', function (e) {
    e.preventDefault();
    azMemSet('no'); azMemOffer();
    azMemCall('forget');   // nothing is kept on the server
  });
  $(document).on('click', '#chat .az-mem__forget', function (e) {
    e.preventDefault();
    var t = azMemT();
    azMemCall('forget').then(function () {
      azMemSet('no');
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('az_chat_v1:') === 0) localStorage.removeItem(k); }); } catch (er) {}
      // Reopen the same chat, empty; keep the name and greeting the page showed (some agents are relabelled by page-agents.js).
      var nm = $.trim($('#chatName').text()), $greet = $chatBody.children().not('.az-mem, .az-starters').first().clone(true);
      openAgentChat(azMemAgent || currentAgent);
      if (nm) $('#chatName').text(nm);
      if ($greet.length) $chatBody.children().not('.az-mem, .az-starters').first().replaceWith($greet);
      $chatBody.append($('<div class="az-mem az-mem--line az-mem--gone"></div>').text(t.gone));
      scrollChat();
    });
  });
  $('<style>').text(
    '.az-mem{margin:8px 0 6px;padding:12px 14px;border:1px solid #CFE8D8;background:#F4FBF6;border-radius:14px;color:#0B1A45;font-size:.88rem;line-height:1.45}' +
    '.az-mem__q{font-weight:700;margin-bottom:4px}.az-mem__d{color:#3E4A63}' +
    '.az-mem__btns{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}' +
    '.az-mem__btns button{border:0;border-radius:999px;padding:7px 14px;font-weight:600;cursor:pointer;font-size:.85rem}' +
    '.az-mem__btn--yes{background:#00C853;color:#fff}.az-mem__no{background:#fff;color:#0B1A45;box-shadow:inset 0 0 0 1px #CFD8E3}' +
    '.az-mem__pv{font-size:.8rem;color:#5B6478;margin-left:4px}' +
    '.az-mem--line{background:none;border:0;padding:0;text-align:center;font-size:.8rem;color:#5B6478;margin:4px 0}' +
    '.az-mem--line a{color:#00A846;font-weight:600}.az-mem--gone{color:#0B1A45;font-weight:600;margin:10px 0}'
  ).appendTo('head');


  $(document).on('click', '.az-th-cat', function () { chooseTherapy($(this).attr('data-cat')); });
  $(document).on('click', '.az-player .az-chip', function () {
    selectTrack($(this).closest('.az-player'), +$(this).attr('data-i'), true);
  });
  $(document).on('click', '.az-gen-btn', function () {
    var $p = $(this).closest('.az-player');
    if (amb.$p && amb.$p[0] === $p[0]) { stopAmb(); return; }
    var c = THERAPY[$p.attr('data-cat')]; var it = c.items[+$p.attr('data-i') || 0];
    startAmb($p, it.g);
  });
  document.addEventListener('play', function (e) {
    if (e.target && e.target.tagName === 'AUDIO') { stopAmb(); if (typeof stopTone === 'function') stopTone(); pauseAudios(e.target); }
  }, true);

  // ---- Share ----
  var SHARE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>';
  $('#chatClose').before($('<button type="button" class="chat__share" id="chatShare"></button>').html(SHARE_ICON)
    .attr({ 'aria-label': 'Share chat', title: 'Share chat' }));
  function offerLink(url) {
    $('.az-sharebox').remove();   // only one link box at a time
    var $box = $('<div class="az-sharebox"></div>');
    $box.append($('<button type="button" class="az-sharebox__close" aria-label="Close" title="Close">&times;</button>')
      .on('click', function () { $box.remove(); }));
    $box.append($('<p class="az-sharebox__text"></p>').text(tr('shareReady')));
    var $row = $('<div class="az-sharebox__row"></div>');
    var $url = $('<input type="text" readonly class="az-sharebox__url">').val(url);
    var $copy = $('<button type="button" class="az-sharebox__btn"></button>').text(tr('shareCopy'));
    $row.append($url, $copy);
    if (navigator.share) {
      $row.append($('<button type="button" class="az-sharebox__btn az-sharebox__btn--alt"></button>').html(SHARE_ICON)
        .attr('aria-label', tr('shareChat')).on('click', function () { navigator.share({ title: document.title, url: url }).catch(function () {}); }));
    }
    // After copying: show "Copied" for a moment, then the link box disappears.
    function copied() {
      $copy.text(tr('shareCopiedBtn')).prop('disabled', true);
      setTimeout(function () { $box.fadeOut(200, function () { $box.remove(); }); }, 900);
    }
    $copy.on('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(copied, function () { $url[0].select(); document.execCommand('copy'); copied(); });
      else { $url[0].select(); document.execCommand('copy'); copied(); }
    });
    $url.on('focus click', function () { this.select(); });
    $box.append($row);
    $chatBody.append($box);
    scrollChat();
  }
  function shareChat() {
    if (AZ_ADMIN) return;   // administrator conversations are never shared
    if (sharedMode) { offerLink(location.href); return; }
    if (!transcript.some(function (x) { return x.r === 'u'; })) { addNote(tr('shareEmpty')); return; }
    var $b = $('#chatShare').prop('disabled', true);
    fetch('api/share.php', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent: currentAgent, lang: convLang, items: transcript })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.id) throw new Error('no id');
      offerLink(location.origin + location.pathname + '?chat=' + j.id);
    }).catch(function () { addNote(tr('shareFail')); }).then(function () { $b.prop('disabled', false); });
  }
  $(document).on('click', '#chatShare', shareChat);

  // ---- Opening a shared link: ?chat=<id> shows the conversation read-only ----
  (function () {
    var m = location.search.match(/[?&]chat=([a-f0-9]{20})(?:&|$)/);
    if (!m) return;
    fetch('api/share.php?id=' + m[1]).then(function (r) { return r.ok ? r.json() : null; }).then(function (doc) {
      var agent = (doc && doc.agent) || 'Naturopath';
      openAgentChat(agent);
      sharedMode = true;
      $('.az-starters').remove();
      if (doc && doc.lang && I18N[doc.lang]) { convLang = doc.lang; refreshChatTexts(); }
      var hk = 'hello_' + String(agent).toLowerCase();
      if (I18N.en[hk]) $('#chatBotMsg').text(tr(hk));
      $chatBody.prepend($('<div class="az-shared-banner"></div>').text(tr('sharedBanner')));
      if (!doc || !doc.items) { addNote(tr('sharedMissing')); }
      else doc.items.forEach(function (it) {
        if (it.r === 'u') {
          var $u = $('<div/>', { 'class': 'bubble bubble--user' });
          (it.f || []).forEach(function (n) { $u.append($('<div class="az-shared-file"></div>').text('📎 ' + n)); });
          if (it.t) $u.append($('<div/>').text(it.t));
          $chatBody.append($u);
        } else {
          var $b = addBotMessage('').find('.bubble--bot').empty();
          if (it.t) $b.append($('<div class="az-answer"></div>').html(addToneButtons(renderMarkdown(it.t)) + sourcesHtml(it.s || [])));
          var smi = !it.th && /naturopath/i.test(agent) && musicInfo(it.t);
          if (smi) $b.append(musicPanel(smi));
          if (it.th === 'choose') $b.append(therapyChooser());
          else if (it.th) { var p = String(it.th).split(':'); if (THERAPY[p[0]]) $b.append(therapyPlayer(p[0], +p[1] || 0, false)); }
        }
      });
      $('#chatForm').hide(); setAttachOpen(false);
      var $bar = $('<div class="az-shared-bar"></div>').append(
        $('<button type="button" class="az-shared-bar__btn"></button>').text(tr('sharedNew')).on('click', function () {
          sharedMode = false; $bar.remove(); $('#chatForm').show();
          try { window.history.replaceState(null, '', location.pathname); } catch (e) {}
          openAgentChat(agent);
        }));
      $('#chatForm').after($bar);
      $chatBody.scrollTop(0);
    }).catch(function () {});
  })();

  $('<style>').text(
    '.chat__share{background:transparent;border:0;color:#0B1A45;padding:4px;margin-right:2px;display:grid;place-items:center;cursor:pointer;border-radius:8px}' +
    '.chat__share:hover{background:#EEF2F7}.chat__share[disabled]{opacity:.5}' +
    '.az-sharebox{position:relative;align-self:stretch;background:#F2F8F4;border:1px solid #CFE8D8;border-radius:14px;padding:10px 12px;margin:6px 0;font-size:.9rem;color:#0B1A45}' +
    '.az-sharebox__text{margin:0 0 8px;padding:0 24px}' +
    '.az-sharebox__close{position:absolute;top:4px;right:6px;border:0;background:transparent;color:#5B6478;font-size:1.35rem;line-height:1;padding:4px 7px;cursor:pointer;border-radius:8px}' +
    '.az-sharebox__close:hover{background:#E3EFE7;color:#0B1A45}.az-sharebox__row{display:flex;gap:6px;align-items:center}' +
    '.az-sharebox__url{flex:1;min-width:0;border:1px solid #CFD8E3;border-radius:10px;padding:6px 8px;font-size:.85rem;background:#fff;color:#0B1A45}' +
    '.az-sharebox__btn{border:0;border-radius:10px;background:#00C853;color:#fff;font-weight:600;padding:6px 12px;font-size:.85rem;white-space:nowrap;cursor:pointer}' +
    '.az-sharebox__btn--alt{background:#0B1A45;display:grid;place-items:center;padding:6px 9px}' +
    '.az-shared-banner{align-self:center;background:#0B1A45;color:#fff;border-radius:999px;padding:4px 14px;font-size:.8rem;font-weight:600;margin:2px 0 8px}' +
    '.az-shared-bar{padding:10px 12px;border-top:1px solid #E6EBF1}' +
    '.az-shared-bar__btn{width:100%;border:0;border-radius:999px;background:#00C853;color:#fff;font-weight:700;padding:10px 16px;cursor:pointer}' +
    '.az-shared-file{font-size:.8rem;opacity:.8;margin-bottom:4px}' +
    '.az-therapy{margin-top:10px}.az-therapy__title{font-weight:600;font-size:.9rem;margin-bottom:6px;color:#0B1A45}' +
    '.az-therapy__opts{display:flex;flex-wrap:wrap;gap:6px}' +
    '.az-th-cat{border:1.5px solid #00C853;background:#fff;color:#0B1A45;border-radius:999px;padding:6px 12px;font-size:.85rem;font-weight:600;cursor:pointer}' +
    '.az-th-cat:hover{background:#00C853;color:#fff}' +
    '.az-therapy--small{margin-top:10px;padding-top:8px;border-top:1px solid #E1EAE4}.az-therapy--small .az-therapy__title{font-size:.8rem;opacity:.75}' +
    '.az-therapy--small .az-th-cat{padding:4px 10px;font-size:.78rem;border-width:1px}' +
    '.az-player{margin-top:6px;background:#fff;border:1px solid #D7EBDD;border-radius:14px;padding:12px;min-width:min(100%,260px)}' +
    '.az-player__cat{font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#00A846}' +
    '.az-player__title{font-weight:700;font-size:1rem;color:#0B1A45;margin-top:2px}.az-player__sub{font-size:.8rem;color:#5B6478;margin-bottom:8px}' +
    '.az-player audio{width:100%;height:40px;display:block}' +
    '.az-player__gen{display:flex;align-items:center;gap:10px}' +
    '.az-gen-btn{border:0;border-radius:999px;background:#00C853;color:#fff;font-weight:700;padding:8px 18px;cursor:pointer}' +
    '.az-player.is-playing .az-gen-btn{background:#0B1A45}.az-gen-time{font-variant-numeric:tabular-nums;color:#5B6478;font-size:.85rem}' +
    '.az-player__list{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
    '.az-chip{border:1px solid #CFD8E3;background:#F7F9FB;color:#0B1A45;border-radius:999px;padding:4px 10px;font-size:.78rem;cursor:pointer}' +
    '.az-chip.is-on{background:#0B1A45;border-color:#0B1A45;color:#fff}' +
    '.az-player__credit{font-size:.7rem;color:#8A93A6;margin-top:8px}' +
    '.az-topic{color:inherit;font-weight:600;text-decoration:underline;text-decoration-color:#00C853;text-decoration-thickness:2px;text-underline-offset:3px;cursor:pointer}' +
    '.az-topic:hover{color:#00A846}'
  ).appendTo('head');

  // ---------------------------------------------------------------------------
  // Healing music: a one-minute melody created in the browser in the chosen
  // musical style (no religious or traditional elements). The whole piece is tuned to the
  // healing (chakra) frequency, that exact frequency sounds through the music,
  // and the Earth's natural frequency (Schumann resonance, 7.83 Hz) pulses
  // inside it (binaural beat in headphones, a slow pulse on speakers).
  // ---------------------------------------------------------------------------
  var EARTH_HZ = 7.83;
  var MUSIC_SECS = 60;
  var CHAKRAS = { root: 396, sacral: 417, solar: 528, heart: 639, throat: 741, thirdeye: 852, crown: 963 };
  var STYLES = ['meditative', 'melodic', 'bells', 'rest', 'nature'];
  // One neutral musical mode for every piece (open pentatonic, soft piano, warm pad, singing-bowl tone):
  // no religious or traditional elements. The musical style changes the rhythm, instrument and sounds.
  var MUSIC_MODE = 'universal';
  var MODE = {
    universal: { scale: [0, 2, 4, 7, 9], lead: 'piano', drone: 'pad', accent: 'bowl', glide: 0 }
  };
  var STYLE = {
    meditative: { beat: 1.25, durs: [1, 1, 2, 1.5, 2], harmony: false, verb: 0.32 },
    melodic:    { beat: 0.62, durs: [1, 0.5, 0.5, 1, 1, 2, 1.5], harmony: true, verb: 0.28 },
    bells:      { beat: 1.4, durs: [1, 1, 2, 1], harmony: false, verb: 0.36 },
    rest:       { beat: 1.9, durs: [2, 1.5, 2, 3], harmony: false, verb: 0.4, low: true },
    nature:     { beat: 1.35, durs: [1, 1, 2, 1.5, 2], harmony: false, verb: 0.3, nature: true }
  };

  function musicSeed(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function musicRand(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function musicImpulse(ctx, secs) {
    var sr = ctx.sampleRate, len = Math.floor(sr * secs), b = ctx.createBuffer(2, len, sr), rnd = musicRand(7);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
    }
    return b;
  }

  // Builds the whole piece on the audio timeline (works for live playback and for the download).
  // o = { hz: healing frequency, earth: Earth frequency (7.83), style }
  // Returns { srcs, events (melody notes: t, d, f), center (key note), out (master gain) }.
  function composeMusic(ctx, dest, t0, o) {
    var R = o.hz, earth = o.earth || EARTH_HZ;
    var M = MODE[MUSIC_MODE], S = STYLE[o.style] || STYLE.meditative;
    var rnd = musicRand(musicSeed(R + '|' + o.style));
    var srcs = [], events = [], end = t0 + MUSIC_SECS;
    // The melody's key note is the healing frequency itself, moved by whole octaves into the singing range.
    var center = R; while (center > 560) center /= 2; while (center < 250) center *= 2;
    if (S.low) center /= 2;
    var bassF = center / 2; while (bassF > 180) bassF /= 2;

    // ---- Mixing: dry + reverb → gentle compressor → master fade in / out ----
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(0.8, t0 + 3);
    master.gain.setValueAtTime(0.8, end - 6);
    master.gain.linearRampToValueAtTime(0.0001, end);
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    comp.connect(master); master.connect(dest);
    var dry = ctx.createGain(); dry.gain.value = 0.9; dry.connect(comp);
    var verb = ctx.createConvolver(); verb.buffer = musicImpulse(ctx, 3);
    var wet = ctx.createGain(); wet.gain.value = S.verb;
    verb.connect(wet); wet.connect(comp);
    var bus = ctx.createGain(); bus.connect(dry); bus.connect(verb);

    function gain(v, to) { var g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    function osc(type, f, t, t2, to) {
      var x = ctx.createOscillator(); x.type = type; x.frequency.setValueAtTime(f, t);
      x.connect(to); x.start(t); x.stop(t2); srcs.push(x); return x;
    }
    function env(t, a, hold, r, peak, to) {
      var g = ctx.createGain(); hold = Math.max(0.02, hold);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setValueAtTime(peak, t + a + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
      g.connect(to || bus); return g;
    }
    function vib(x, f, t, t2, rate, depth, delay) {
      var l = ctx.createOscillator(), g = ctx.createGain();
      l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0, t + delay);
      g.gain.linearRampToValueAtTime(f * depth, t + delay + 0.35);
      l.connect(g); g.connect(x.frequency); l.start(t); l.stop(t2); srcs.push(l);
    }
    function glide(x, from, to, t, secs) { x.frequency.setValueAtTime(from, t); x.frequency.exponentialRampToValueAtTime(to, t + secs); }
    function formants(input, list, boost, to) {
      var sum = gain(boost, to);
      list.forEach(function (fm) { var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fm[0]; bp.Q.value = fm[0] / fm[2]; input.connect(bp); bp.connect(gain(fm[1], sum)); });
      return sum;
    }
    var breathBuf = (function () { var n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0), r = musicRand(3); for (var i = 0; i < n; i++) d[i] = r() * 2 - 1; return b; })();
    function breath(f, t, d, level) {
      var s = ctx.createBufferSource(); s.buffer = breathBuf; s.loop = true;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 2); bp.Q.value = 1.5;
      s.connect(bp); bp.connect(env(t, 0.06, d * 0.5, d * 0.5 + 0.2, level));
      s.start(t); s.stop(t + d + 0.5); srcs.push(s);
    }
    // Struck sounds (church bell, temple bell, singing bowl, carillon): partials of the real instruments.
    var BELL = [[0.5, 0.35, 1.6], [1, 0.5, 1.2], [1.19, 0.32, 0.9], [1.5, 0.18, 0.7], [2, 0.45, 0.6], [2.5, 0.1, 0.4], [3, 0.12, 0.35], [4, 0.05, 0.25]];
    var BOWL = [[1, 0.9, 1], [2.71, 0.45, 0.8], [5.15, 0.2, 0.55], [8.4, 0.08, 0.4]];
    function strikeAt(base, partials, t, decay, level) {
      partials.forEach(function (p) {
        [1, 1.0028].forEach(function (det) {
          var f = base * p[0] * det; if (f > 16000) return;
          var len = decay * p[2], g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level * p[1] / 2, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(bus);
          osc('sine', f, t, t + len + 0.05, g);
        });
      });
    }
    function accent(kind, t, strong) {
      if (kind === 'church') strikeAt(center / 2, BELL, t, strong ? 9 : 6, strong ? 0.34 : 0.24);   // big bronze bell: strike note = key note
      else if (kind === 'temple') strikeAt(center, BELL, t, 3, 0.16);
      else if (kind === 'bowl') strikeAt(center / 2, BOWL, t, 13, strong ? 0.4 : 0.3);
    }

    var L = M.scale.length;
    function degHz(d, base) { var oc = Math.floor(d / L), i = d - oc * L; return base * Math.pow(2, (M.scale[i] + 12 * oc) / 12); }

    // ---- Voices that sing the melody ----
    var VOICE = {
      voice: function (f, t, d, pf) {      // humming voice ("oo"), no instruments
        var t2 = t + d + 0.6, e = gain(1);
        formants(e, [[330, 1, 70], [820, 0.32, 90], [2300, 0.1, 120]], 3.2, env(t, 0.18, d - 0.2, 0.45, 0.2));
        [-5, 5].forEach(function (c) { var x = osc('sawtooth', f, t, t2, e); x.detune.value = c; if (pf) glide(x, pf, f, t, 0.14); vib(x, f, t, t2, 5, 0.006, 0.25); });
      },
      choir: function (f, t, d) {           // choir singing "ah"
        var t2 = t + d + 0.9, e = gain(1);
        formants(e, [[730, 1, 80], [1090, 0.5, 90], [2440, 0.22, 120]], 2.6, env(t, 0.35, d - 0.3, 0.7, 0.17));
        [-9, 0, 9].forEach(function (c) { var x = osc('sawtooth', f, t, t2, e); x.detune.value = c; vib(x, f, t, t2, 5.2, 0.004, 0.3); });
      },
      flute: function (f, t, d, pf) {       // bansuri / bamboo flute
        var t2 = t + d + 0.5, e = env(t, 0.08, d - 0.1, 0.3, 0.22);
        var x = osc('sine', f, t, t2, e), y = osc('triangle', f * 2, t, t2, gain(0.08, e));
        if (pf) { glide(x, pf, f, t, 0.2); glide(y, pf * 2, f * 2, t, 0.2); }
        vib(x, f, t, t2, 5.4, 0.005, 0.3);
        breath(f, t, d, 0.025);
      },
      strings: function (f, t, d, pf) {     // violin-like strings
        var t2 = t + d + 0.7, lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.8;
        lp.connect(env(t, 0.22, d - 0.2, 0.5, 0.11));
        [-6, 6].forEach(function (c) {
          var x = osc('sawtooth', f, t, t2, lp); x.detune.value = c;
          if (pf) glide(x, pf, f, t, 0.1);
          vib(x, f, t, t2, 6, 0.007, 0.25);
        });
      },
      piano: function (f, t, d) {           // soft piano
        var len = Math.max(1.2, 2.6 * Math.pow(300 / f, 0.3));
        [[1, 0.2], [2, 0.07], [3, 0.025], [4, 0.01]].forEach(function (p) {
          var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p[1], t + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + len / p[0]); g.connect(bus);
          osc('sine', f * p[0], t, t + len + 0.05, g);
        });
      },
      bell: function (f, t, d) { strikeAt(f / 2, BELL, t, 3.6, 0.15); }   // carillon of small bells
    };
    function lead(f, t, d, pf) {
      (VOICE[o.style === 'bells' ? 'bell' : (S.nature ? 'flute' : M.lead)])(f, t, d, pf);
      events.push({ t: t - t0, d: d, f: f });
    }

    // ---- The healing frequency itself, with the Earth frequency pulsing inside it ----
    var hl = R > 2000 ? 0.012 : (R < 80 ? 0.05 : 0.03);
    var hg = ctx.createGain(); hg.gain.setValueAtTime(0.0001, t0); hg.gain.linearRampToValueAtTime(hl, t0 + 5); hg.connect(bus);
    osc('sine', R, t0, end, hg);
    osc('sine', earth, t0, end, gain(hl * 0.45, hg.gain));
    // ---- Earth frequency as a binaural beat: bass note on the left, bass + 7.83 Hz on the right ----
    var merge = ctx.createChannelMerger(2), bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t0); bg.gain.linearRampToValueAtTime(S.low ? 0.2 : 0.15, t0 + 4);
    merge.connect(bg); bg.connect(dry);
    var lg = gain(1), rg = gain(1); lg.connect(merge, 0, 0); rg.connect(merge, 0, 1);
    osc('sine', bassF, t0, end, lg); osc('sine', bassF + earth, t0, end, rg);

    // ---- Drone under the music ----
    if (M.drone === 'tanpura') {
      var sa = bassF * 2, cyc = [sa * 0.75, sa, sa, sa / 2];
      for (var tp = t0 + 0.5, k = 0; tp < end - 2; tp += 1.15, k++) {
        var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, tp); lp.frequency.exponentialRampToValueAtTime(500, tp + 3);
        lp.connect(env(tp, 0.01, 0.05, 3.2, 0.045));
        osc('sawtooth', cyc[k % 4], tp, tp + 3.4, lp);
      }
    } else if (M.drone === 'plain' || M.drone === 'pad') {
      var dg = ctx.createGain(); dg.gain.setValueAtTime(0.0001, t0); dg.gain.linearRampToValueAtTime(0.05, t0 + 6); dg.connect(bus);
      osc('sine', bassF * 1.5, t0, end, dg); osc('triangle', bassF * 2, t0, end, gain(0.6, dg));
    }

    // ---- Nature sounds: a flowing stream with soft swells and distant birdsong under the music ----
    if (S.nature) {
      var nsr = ctx.sampleRate, nn = nsr * 4, nbuf = ctx.createBuffer(2, nn, nsr), nr = musicRand(11);
      for (var nc = 0; nc < 2; nc++) {
        var nd = nbuf.getChannelData(nc), last = 0;
        for (var ni = 0; ni < nn; ni++) { last = (last + 0.02 * (nr() * 2 - 1)) / 1.02; nd[ni] = last * 3.5; }
        var drift = nd[nn - 1] - nd[0];
        for (ni = 0; ni < nn; ni++) nd[ni] -= drift * ni / (nn - 1);   // seamless loop
      }
      var stream = ctx.createBufferSource(); stream.buffer = nbuf; stream.loop = true;
      var slp = ctx.createBiquadFilter(); slp.type = 'lowpass'; slp.frequency.value = 1100;
      var shp = ctx.createBiquadFilter(); shp.type = 'highpass'; shp.frequency.value = 140;
      var sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t0); sg.gain.linearRampToValueAtTime(0.16, t0 + 4);
      var swell = ctx.createOscillator(), swg = ctx.createGain(); swell.frequency.value = 0.11; swg.gain.value = 0.05;
      swell.connect(swg); swg.connect(sg.gain); swell.start(t0); swell.stop(end); srcs.push(swell);
      stream.connect(shp); shp.connect(slp); slp.connect(sg); sg.connect(dry);
      stream.start(t0); stream.stop(end); srcs.push(stream);
      for (var tb = t0 + 3 + rnd() * 2; tb < end - 5; tb += 3 + rnd() * 4) {
        var calls = 2 + Math.floor(rnd() * 3), fb = 2600 + rnd() * 1400;
        for (var cb = 0; cb < calls; cb++) {
          var tc = tb + cb * (0.13 + rnd() * 0.06), bg2 = env(tc, 0.01, 0.03, 0.07, 0.022 + rnd() * 0.012);
          var bx = osc('sine', fb, tc, tc + 0.16, bg2); glide(bx, fb, fb * (1.25 + rnd() * 0.3), tc, 0.09);
        }
      }
    }

    // ---- Melody: four phrases (opening, answer, rise, release) ----
    var FIFTH = L === 7 ? 4 : 3, TOP = L;
    var PHRASES = [[0, FIFTH, 0, 0], [2, 0, 0, 3], [FIFTH, FIFTH, 1, FIFTH], [FIFTH + 1, 0, 0, 0]];   // start, end, arch, chord root
    var pStart = t0 + 5, pLen = 11.5, prevF = null, chordBase = center / 2;
    PHRASES.forEach(function (ph, pi) {
      var tp = pStart + pi * pLen, room = pLen - S.beat, durs = [], used = 0;
      while (used < room - 0.5 * S.beat) {
        var dd = S.beat * S.durs[Math.floor(rnd() * S.durs.length)];
        if (used + dd > room) dd = room - used;
        durs.push(dd); used += dd;
      }
      if (M.accent) accent(M.accent, tp, pi === 0);
      else if (o.style === 'bells') accent('church', tp, pi === 0);
      // Chords under the melody (organ, warm pad, or the melodic style)
      if (S.harmony || M.drone === 'organ' || M.drone === 'pad') {
        var organ = M.drone === 'organ', cg = env(tp, organ ? 0.9 : 1.4, pLen - 1.6, 1.6, organ ? 0.05 : 0.045);
        [0, 2, 4].forEach(function (s) {
          var f = degHz(ph[3] + s, chordBase);
          osc(organ ? 'triangle' : 'sine', f, tp, tp + pLen + 0.2, cg);
          osc('sine', f * (organ ? 2 : 1.003), tp, tp + pLen + 0.2, gain(organ ? 0.35 : 0.7, cg));
        });
      }
      var n = durs.length, prev = ph[0], t = tp;
      durs.forEach(function (d, i) {
        var x = n > 1 ? i / (n - 1) : 1;
        var ideal = ph[2] ? (x < 0.5 ? ph[0] + (TOP - ph[0]) * x * 2 : TOP + (ph[1] - TOP) * (x - 0.5) * 2) : ph[0] + (ph[1] - ph[0]) * x;
        var deg = i === n - 1 ? ph[1] : Math.round(ideal + (rnd() - 0.5) * 2.2);
        if (Math.abs(deg - prev) > 3) deg = prev + (deg > prev ? 3 : -3);
        deg = Math.max(-2, Math.min(TOP + 2, deg));
        var f = degHz(deg, center);
        lead(f, t, d, prevF && M.glide && rnd() < M.glide ? prevF : null);
        prevF = f; prev = deg; t += d;
      });
    });
    // ---- Release: the key note held, with the bowl or bell, while the music fades ----
    var tEnd = pStart + PHRASES.length * pLen;
    lead(center, tEnd, MUSIC_SECS - (tEnd - t0) - 1.2, prevF && M.glide ? prevF : null);
    if (M.accent) accent(M.accent, tEnd, true); else if (o.style === 'bells') accent('church', tEnd, true);
    return { srcs: srcs, events: events, center: center, out: master };
  }

  // 16-bit stereo WAV of a rendered piece, for the download button.
  function musicWav(buf) {
    var ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate, bytes = len * ch * 2;
    var ab = new ArrayBuffer(44 + bytes), v = new DataView(ab), p = 0, c, i;
    function s(str) { for (var k = 0; k < str.length; k++) v.setUint8(p++, str.charCodeAt(k)); }
    function u32(x) { v.setUint32(p, x, true); p += 4; }
    function u16(x) { v.setUint16(p, x, true); p += 2; }
    s('RIFF'); u32(36 + bytes); s('WAVE'); s('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16); s('data'); u32(bytes);
    var data = []; for (c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    for (i = 0; i < len; i++) for (c = 0; c < ch; c++) {
      var x = Math.max(-1, Math.min(1, data[c][i])); v.setInt16(p, x < 0 ? x * 0x8000 : x * 0x7FFF, true); p += 2;
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  var EXTRA_I18N5 = {
    en: {
      mu_cat: 'Healing music · 1 minute', mu_title: 'Forgiveness melody with natural frequencies',
      mu_heal: 'Healing frequency', mu_natural: 'Natural frequency',
      mu_earth: 'Earth frequency {hz} Hz (Schumann resonance) pulsing inside the music',
      mu_freq: 'Frequency', mu_trad: 'Choose your religion or tradition', mu_style: 'Musical style',
      mu_play: 'Play music', mu_stop: 'Stop', mu_dl: 'Download', mu_prep: 'Creating…',
      mu_pick: 'Choose your religion or tradition first – the melody is created for it.',
      mu_ready: 'Ready', mu_now: 'Now playing', mu_base: 'healing', mu_note: 'melody note', mu_earthS: 'Earth',
      mu_phones: '🎧 Use headphones to feel the {hz} Hz Earth pulse.', mu_more: 'Forgiveness melody with natural frequencies',
      mu_noise: 'Natural sound (many frequencies)',
      tr_islamic: 'Islamic', tr_christian: 'Christian', tr_hindu: 'Hindu', tr_buddhist: 'Buddhist', tr_jewish: 'Jewish', tr_universal: 'Universal',
      ti_islamic: 'Inspired by maqam Bayati, the mode of Quran recitation – humming voice and drone, no instruments',
      ti_christian: 'Inspired by Gregorian chant – choir, organ and an ancient church bell',
      ti_hindu: 'Inspired by raga Bhairav, the morning devotional raga – bansuri flute, tanpura and temple bell',
      ti_buddhist: 'Inspired by temple meditation – bamboo flute and singing bowl',
      ti_jewish: 'Inspired by the Ahava Rabbah prayer mode – strings over a soft drone',
      ti_universal: 'Open to every belief – soft piano, warm pad and singing bowl',
      sy_meditative: 'Meditative', sy_melodic: 'Melodic', sy_bells: 'Ancient bells', sy_rest: 'Deep rest', sy_nature: 'Nature sounds',
      ch_root: 'Root chakra', ch_sacral: 'Sacral chakra', ch_solar: 'Solar plexus chakra', ch_heart: 'Heart chakra',
      ch_throat: 'Throat chakra', ch_thirdeye: 'Third eye chakra', ch_crown: 'Crown chakra',
      fileTooBig: 'This file is too large. Please send a smaller file.', fileTooMany: 'Up to 5 files per message.'
    },
    pt: {
      mu_cat: 'Música de cura · 1 minuto', mu_title: 'Melodia do perdão com frequências naturais',
      mu_heal: 'Frequência de cura', mu_natural: 'Frequência natural',
      mu_earth: 'Frequência da Terra {hz} Hz (ressonância de Schumann) a pulsar dentro da música',
      mu_freq: 'Frequência', mu_trad: 'Escolha a sua religião ou tradição', mu_style: 'Estilo musical',
      mu_play: 'Tocar música', mu_stop: 'Parar', mu_dl: 'Descarregar', mu_prep: 'A criar…',
      mu_pick: 'Escolha primeiro a sua religião ou tradição – a melodia é criada para ela.',
      mu_ready: 'Pronta', mu_now: 'A tocar', mu_base: 'cura', mu_note: 'nota da melodia', mu_earthS: 'Terra',
      mu_phones: '🎧 Use auscultadores para sentir o pulso da Terra de {hz} Hz.', mu_more: 'Melodia do perdão com frequências naturais',
      mu_noise: 'Som natural (muitas frequências)',
      tr_islamic: 'Islâmica', tr_christian: 'Cristã', tr_hindu: 'Hindu', tr_buddhist: 'Budista', tr_jewish: 'Judaica', tr_universal: 'Universal',
      ti_islamic: 'Inspirada no maqam Bayati, o modo da recitação do Alcorão – voz em murmúrio e bordão, sem instrumentos',
      ti_christian: 'Inspirada no canto gregoriano – coro, órgão e um sino de igreja antigo',
      ti_hindu: 'Inspirada no raga Bhairav, o raga devocional da manhã – flauta bansuri, tanpura e sino de templo',
      ti_buddhist: 'Inspirada na meditação dos templos – flauta de bambu e taça tibetana',
      ti_jewish: 'Inspirada no modo de oração Ahava Rabbah – cordas sobre um bordão suave',
      ti_universal: 'Aberta a todas as crenças – piano suave, fundo quente e taça tibetana',
      sy_meditative: 'Meditativa', sy_melodic: 'Melódica', sy_bells: 'Sinos antigos', sy_rest: 'Descanso profundo', sy_nature: 'Sons da natureza',
      ch_root: 'Chakra da raiz', ch_sacral: 'Chakra sacral', ch_solar: 'Chakra do plexo solar', ch_heart: 'Chakra do coração',
      ch_throat: 'Chakra da garganta', ch_thirdeye: 'Chakra do terceiro olho', ch_crown: 'Chakra da coroa',
      fileTooBig: 'Este ficheiro é demasiado grande. Envie um ficheiro mais pequeno.', fileTooMany: 'No máximo 5 ficheiros por mensagem.'
    },
    es: {
      mu_cat: 'Música de sanación · 1 minuto', mu_title: 'Melodía del perdón con frecuencias naturales',
      mu_heal: 'Frecuencia de sanación', mu_natural: 'Frecuencia natural',
      mu_earth: 'Frecuencia de la Tierra {hz} Hz (resonancia Schumann) latiendo dentro de la música',
      mu_freq: 'Frecuencia', mu_trad: 'Elige tu religión o tradición', mu_style: 'Estilo musical',
      mu_play: 'Reproducir música', mu_stop: 'Detener', mu_dl: 'Descargar', mu_prep: 'Creando…',
      mu_pick: 'Elige primero tu religión o tradición: la melodía se crea para ella.',
      mu_ready: 'Lista', mu_now: 'Sonando', mu_base: 'sanación', mu_note: 'nota de la melodía', mu_earthS: 'Tierra',
      mu_phones: '🎧 Usa auriculares para sentir el pulso de la Tierra de {hz} Hz.', mu_more: 'Melodía del perdón con frecuencias naturales',
      mu_noise: 'Sonido natural (muchas frecuencias)',
      tr_islamic: 'Islámica', tr_christian: 'Cristiana', tr_hindu: 'Hindú', tr_buddhist: 'Budista', tr_jewish: 'Judía', tr_universal: 'Universal',
      ti_islamic: 'Inspirada en el maqam Bayati, el modo de la recitación del Corán: voz en murmullo y bordón, sin instrumentos',
      ti_christian: 'Inspirada en el canto gregoriano: coro, órgano y una campana de iglesia antigua',
      ti_hindu: 'Inspirada en el raga Bhairav, el raga devocional de la mañana: flauta bansuri, tanpura y campana de templo',
      ti_buddhist: 'Inspirada en la meditación de los templos: flauta de bambú y cuenco tibetano',
      ti_jewish: 'Inspirada en el modo de oración Ahava Rabbah: cuerdas sobre un bordón suave',
      ti_universal: 'Abierta a todas las creencias: piano suave, fondo cálido y cuenco tibetano',
      sy_meditative: 'Meditativa', sy_melodic: 'Melódica', sy_bells: 'Campanas antiguas', sy_rest: 'Descanso profundo', sy_nature: 'Sonidos de la naturaleza',
      ch_root: 'Chakra raíz', ch_sacral: 'Chakra sacro', ch_solar: 'Chakra del plexo solar', ch_heart: 'Chakra del corazón',
      ch_throat: 'Chakra de la garganta', ch_thirdeye: 'Chakra del tercer ojo', ch_crown: 'Chakra de la corona',
      fileTooBig: 'Este archivo es demasiado grande. Envía un archivo más pequeño.', fileTooMany: 'Máximo 5 archivos por mensaje.'
    },
    fr: {
      mu_cat: 'Musique de guérison · 1 minute', mu_title: 'Mélodie du pardon aux fréquences naturelles',
      mu_heal: 'Fréquence de guérison', mu_natural: 'Fréquence naturelle',
      mu_earth: 'Fréquence de la Terre {hz} Hz (résonance de Schumann) qui pulse dans la musique',
      mu_freq: 'Fréquence', mu_trad: 'Choisissez votre religion ou tradition', mu_style: 'Style musical',
      mu_play: 'Écouter la musique', mu_stop: 'Arrêter', mu_dl: 'Télécharger', mu_prep: 'Création…',
      mu_pick: 'Choisissez d’abord votre religion ou tradition : la mélodie est créée pour elle.',
      mu_ready: 'Prête', mu_now: 'En lecture', mu_base: 'guérison', mu_note: 'note de la mélodie', mu_earthS: 'Terre',
      mu_phones: '🎧 Utilisez un casque pour sentir la pulsation de la Terre à {hz} Hz.', mu_more: 'Mélodie du pardon aux fréquences naturelles',
      mu_noise: 'Son naturel (nombreuses fréquences)',
      tr_islamic: 'Islamique', tr_christian: 'Chrétienne', tr_hindu: 'Hindoue', tr_buddhist: 'Bouddhiste', tr_jewish: 'Juive', tr_universal: 'Universelle',
      ti_islamic: 'Inspirée du maqam Bayati, le mode de la récitation du Coran – voix fredonnée et bourdon, sans instruments',
      ti_christian: 'Inspirée du chant grégorien – chœur, orgue et une ancienne cloche d’église',
      ti_hindu: 'Inspirée du raga Bhairav, le raga dévotionnel du matin – flûte bansuri, tanpura et cloche de temple',
      ti_buddhist: 'Inspirée de la méditation des temples – flûte de bambou et bol chantant',
      ti_jewish: 'Inspirée du mode de prière Ahava Rabbah – cordes sur un bourdon doux',
      ti_universal: 'Ouverte à toutes les croyances – piano doux, nappe chaleureuse et bol chantant',
      sy_meditative: 'Méditative', sy_melodic: 'Mélodique', sy_bells: 'Cloches anciennes', sy_rest: 'Repos profond', sy_nature: 'Sons de la nature',
      ch_root: 'Chakra racine', ch_sacral: 'Chakra sacré', ch_solar: 'Chakra du plexus solaire', ch_heart: 'Chakra du cœur',
      ch_throat: 'Chakra de la gorge', ch_thirdeye: 'Chakra du troisième œil', ch_crown: 'Chakra couronne',
      fileTooBig: 'Ce fichier est trop volumineux. Envoyez un fichier plus petit.', fileTooMany: '5 fichiers maximum par message.'
    },
    de: {
      mu_cat: 'Heilmusik · 1 Minute', mu_title: 'Melodie der Vergebung mit natürlichen Frequenzen',
      mu_heal: 'Heilfrequenz', mu_natural: 'Natürliche Frequenz',
      mu_earth: 'Erdfrequenz {hz} Hz (Schumann-Resonanz) pulsiert in der Musik',
      mu_freq: 'Frequenz', mu_trad: 'Wählen Sie Ihre Religion oder Tradition', mu_style: 'Musikstil',
      mu_play: 'Musik abspielen', mu_stop: 'Stopp', mu_dl: 'Herunterladen', mu_prep: 'Wird erstellt…',
      mu_pick: 'Wählen Sie zuerst Ihre Religion oder Tradition – die Melodie wird dafür erschaffen.',
      mu_ready: 'Bereit', mu_now: 'Es spielt', mu_base: 'Heilung', mu_note: 'Melodieton', mu_earthS: 'Erde',
      mu_phones: '🎧 Mit Kopfhörern spüren Sie den Erdpuls von {hz} Hz.', mu_more: 'Melodie der Vergebung mit natürlichen Frequenzen',
      mu_noise: 'Naturklang (viele Frequenzen)',
      tr_islamic: 'Islamisch', tr_christian: 'Christlich', tr_hindu: 'Hinduistisch', tr_buddhist: 'Buddhistisch', tr_jewish: 'Jüdisch', tr_universal: 'Universell',
      ti_islamic: 'Inspiriert vom Maqam Bayati, dem Modus der Koranrezitation – summende Stimme und Bordun, ohne Instrumente',
      ti_christian: 'Inspiriert vom Gregorianischen Choral – Chor, Orgel und eine alte Kirchenglocke',
      ti_hindu: 'Inspiriert vom Raga Bhairav, dem Andachtsraga des Morgens – Bansuri-Flöte, Tanpura und Tempelglocke',
      ti_buddhist: 'Inspiriert von der Tempelmeditation – Bambusflöte und Klangschale',
      ti_jewish: 'Inspiriert vom Gebetsmodus Ahava Rabbah – Streicher über einem sanften Bordun',
      ti_universal: 'Offen für jeden Glauben – sanftes Klavier, warmer Klangteppich und Klangschale',
      sy_meditative: 'Meditativ', sy_melodic: 'Melodisch', sy_bells: 'Alte Glocken', sy_rest: 'Tiefe Ruhe', sy_nature: 'Naturklänge',
      ch_root: 'Wurzelchakra', ch_sacral: 'Sakralchakra', ch_solar: 'Solarplexus-Chakra', ch_heart: 'Herzchakra',
      ch_throat: 'Halschakra', ch_thirdeye: 'Stirnchakra (drittes Auge)', ch_crown: 'Kronenchakra',
      fileTooBig: 'Diese Datei ist zu groß. Bitte senden Sie eine kleinere Datei.', fileTooMany: 'Höchstens 5 Dateien pro Nachricht.'
    },
    it: {
      mu_cat: 'Musica di guarigione · 1 minuto', mu_title: 'Melodia del perdono con frequenze naturali',
      mu_heal: 'Frequenza di guarigione', mu_natural: 'Frequenza naturale',
      mu_earth: 'Frequenza della Terra {hz} Hz (risonanza di Schumann) che pulsa nella musica',
      mu_freq: 'Frequenza', mu_trad: 'Scegli la tua religione o tradizione', mu_style: 'Stile musicale',
      mu_play: 'Ascolta la musica', mu_stop: 'Stop', mu_dl: 'Scarica', mu_prep: 'Creazione…',
      mu_pick: 'Scegli prima la tua religione o tradizione: la melodia viene creata per essa.',
      mu_ready: 'Pronta', mu_now: 'In riproduzione', mu_base: 'guarigione', mu_note: 'nota della melodia', mu_earthS: 'Terra',
      mu_phones: '🎧 Usa le cuffie per sentire il battito della Terra a {hz} Hz.', mu_more: 'Melodia del perdono con frequenze naturali',
      mu_noise: 'Suono naturale (molte frequenze)',
      tr_islamic: 'Islamica', tr_christian: 'Cristiana', tr_hindu: 'Induista', tr_buddhist: 'Buddhista', tr_jewish: 'Ebraica', tr_universal: 'Universale',
      ti_islamic: 'Ispirata al maqam Bayati, il modo della recitazione del Corano – voce a bocca chiusa e bordone, senza strumenti',
      ti_christian: 'Ispirata al canto gregoriano – coro, organo e un’antica campana di chiesa',
      ti_hindu: 'Ispirata al raga Bhairav, il raga devozionale del mattino – flauto bansuri, tanpura e campana del tempio',
      ti_buddhist: 'Ispirata alla meditazione nei templi – flauto di bambù e campana tibetana',
      ti_jewish: 'Ispirata al modo di preghiera Ahava Rabbah – archi su un bordone dolce',
      ti_universal: 'Aperta a ogni fede – pianoforte dolce, tappeto caldo e campana tibetana',
      sy_meditative: 'Meditativa', sy_melodic: 'Melodica', sy_bells: 'Campane antiche', sy_rest: 'Riposo profondo', sy_nature: 'Suoni della natura',
      ch_root: 'Chakra della radice', ch_sacral: 'Chakra sacrale', ch_solar: 'Chakra del plesso solare', ch_heart: 'Chakra del cuore',
      ch_throat: 'Chakra della gola', ch_thirdeye: 'Chakra del terzo occhio', ch_crown: 'Chakra della corona',
      fileTooBig: 'Questo file è troppo grande. Invia un file più piccolo.', fileTooMany: 'Massimo 5 file per messaggio.'
    }
  };
  for (var xl5 in EXTRA_I18N5) if (I18N[xl5]) $.extend(I18N[xl5], EXTRA_I18N5[xl5]);

  function fmtHz(hz) { return (Math.round(hz * 100) / 100).toString().replace(/\.0+$/, '') + ' Hz'; }
  function chakraOf(hz) { for (var k in CHAKRAS) if (Math.abs(CHAKRAS[k] - hz) < 0.6) return k; return ''; }
  function chakraKey(s) {
    s = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!s) return '';
    if (CHAKRAS[s]) return s;
    if (/^(solar|manipura|plexus)/.test(s)) return 'solar';
    if (/^(third|ajna|brow)/.test(s)) return 'thirdeye';
    if (/^(muladhara|base)/.test(s)) return 'root';
    if (/^svadhi/.test(s)) return 'sacral';
    if (/^anahata/.test(s)) return 'heart';
    if (/^vishuddh/.test(s)) return 'throat';
    if (/^sahasrar/.test(s)) return 'crown';
    return '';
  }
  // Healing frequency of an answer: the [[MUSIC:528:solar]] marker, else the frequencies it mentions.
  function musicInfo(text) {
    text = String(text || '');
    var m = text.match(/\[\[MUSIC:\s*([\d.,]+)?\s*(?:Hz)?\s*(?::\s*([^\]]*))?\]\]/i);
    var list = [], earth = EARTH_HZ;
    text.replace(/(^|[^\d.,])(\d{1,5}(?:[.,]\d{1,2})?)\s?Hz\b/g, function (x, p, n) {
      var hz = parseFloat(n.replace(',', '.'));
      if (hz >= 20 && hz <= 20000 && list.indexOf(hz) < 0) list.push(hz);
    });
    var ch = m ? chakraKey(m[2]) : '';
    var base = m && m[1] ? parseFloat(m[1].replace(',', '.')) : NaN;
    if (!(base >= 20 && base <= 20000)) base = ch ? CHAKRAS[ch] : (m ? (list[0] || CHAKRAS.heart) : list[0]);
    if (!base) return null;
    if (!ch) ch = chakraOf(base);
    if (list.indexOf(base) < 0) list.unshift(base);
    return { hz: base, ch: ch, earth: earth, list: list.slice(0, 5) };
  }

  var mus = { $p: null, srcs: [], out: null, ctx: null, t0: 0, tick: null, stopT: null, events: [] };
  function stopMusic() {
    if (mus.out && mus.ctx) {
      var o = mus.out, srcs = mus.srcs, t = mus.ctx.currentTime;
      try { o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0.0001, t + 0.4); } catch (e) {}
      setTimeout(function () { srcs.forEach(function (s) { try { s.stop(); } catch (e) {} }); try { o.disconnect(); } catch (e) {} }, 500);
    }
    clearInterval(mus.tick); clearTimeout(mus.stopT);
    if (mus.$p) {
      mus.$p.removeClass('is-playing').find('.az-music__play').html('&#9654;&#xFE0E; ' + escapeHtml(tr('mu_play')));
      musicShowIdle(mus.$p);
    }
    mus = { $p: null, srcs: [], out: null, ctx: null, t0: 0, tick: null, stopT: null, events: [] };
  }
  // Every other sound stops when the music starts, and the music stops when another sound starts.
  var stopAllAudioBase = stopAllAudio;
  stopAllAudio = function () { stopMusic(); stopAllAudioBase(); };
  document.addEventListener('play', function (e) { if (e.target && e.target.tagName === 'AUDIO') stopMusic(); }, true);

  function musicShowIdle($p) {
    var st = $p.data('mu');
    $p.find('.az-music__bar i').css('width', '0%');
    $p.find('.az-music__time').text('0:00 / ' + fmtTime(MUSIC_SECS));
    $p.find('.az-music__live').text(tr('mu_ready') + ': ' + fmtHz(st.hz) + ' + ' + fmtHz(st.earth) + ' (' + tr('mu_earthS') + ')');
  }
  function musicRefresh($p) {
    var st = $p.data('mu');
    $p.find('.az-music__hz').text(fmtHz(st.hz));
    $p.find('.az-music__hzl').text(tr('mu_heal') + ' · ' + (st.ch ? tr('ch_' + st.ch) : tr('mu_natural')));
    $p.find('.az-music__earth').text(tr('mu_earth', { hz: String(st.earth).replace(/\.0+$/, '') }));
    $p.find('.az-music__phones').text(tr('mu_phones', { hz: String(st.earth) }));
    $p.find('.az-mu-f').each(function () { $(this).toggleClass('is-on', +$(this).attr('data-hz') === st.hz); });
    $p.find('.az-mu-s').each(function () { $(this).toggleClass('is-on', $(this).attr('data-k') === st.style); });
    if (!mus.$p || mus.$p[0] !== $p[0]) musicShowIdle($p);
  }
  function musicPanel(info) {
    var $p = $('<div class="az-music"></div>').data('mu', { hz: info.hz, ch: info.ch || '', earth: info.earth || EARTH_HZ, style: 'meditative' });
    var $f = $('<div class="az-music__freq"></div>').append(
      $('<div class="az-music__hz"></div>'), $('<div class="az-music__hzl"></div>'), $('<div class="az-music__earth"></div>'));
    $p.append($('<div class="az-music__cat"></div>').text('♫ ' + tr('mu_cat')), $('<div class="az-music__title"></div>').text(tr('mu_title')), $f);
    if (info.list && info.list.length > 1) {
      var $fr = $('<div class="az-music__opts"></div>');
      info.list.forEach(function (hz) { $fr.append($('<button type="button" class="az-mu-f"></button>').attr('data-hz', hz).text(fmtHz(hz))); });
      $p.append($('<div class="az-music__lbl"></div>').text(tr('mu_freq')), $fr);
    }
    var $s = $('<div class="az-music__opts"></div>');
    STYLES.forEach(function (k) { $s.append($('<button type="button" class="az-mu-s"></button>').attr('data-k', k).text(tr('sy_' + k))); });
    $p.append($('<div class="az-music__lbl"></div>').text(tr('mu_style')), $s,
      $('<div class="az-music__ctl"></div>').append(
        $('<button type="button" class="az-music__play"></button>').html('&#9654;&#xFE0E; ' + escapeHtml(tr('mu_play'))),
        $('<span class="az-music__time"></span>'),
        $('<button type="button" class="az-music__dl"></button>').html('&#8615;&#xFE0E; ' + escapeHtml(tr('mu_dl')))),
      $('<div class="az-music__bar"><i></i></div>'),
      $('<div class="az-music__live" aria-live="polite"></div>'),
      $('<div class="az-music__phones"></div>'));
    musicRefresh($p);
    return $p;
  }
  function musicPlay($p) {
    stopAllAudio();
    var ctx = audioCtx(); if (!ctx) return;
    var st = $p.data('mu'), t0 = ctx.currentTime + 0.1;
    var r = composeMusic(ctx, ctx.destination, t0, { hz: st.hz, earth: st.earth, style: st.style });
    mus = { $p: $p, srcs: r.srcs, out: r.out, ctx: ctx, t0: t0, events: r.events, tick: null, stopT: null };
    $p.addClass('is-playing').find('.az-music__play').html('&#9632;&#xFE0E; ' + escapeHtml(tr('mu_stop')));
    var $time = $p.find('.az-music__time'), $bar = $p.find('.az-music__bar i'), $live = $p.find('.az-music__live');
    var show = function () {
      var s = Math.max(0, ctx.currentTime - t0), note = null;
      for (var i = 0; i < mus.events.length; i++) { var ev = mus.events[i]; if (s >= ev.t && s < ev.t + ev.d) { note = ev; break; } }
      $time.text(fmtTime(Math.min(s, MUSIC_SECS)) + ' / ' + fmtTime(MUSIC_SECS));
      $bar.css('width', Math.min(100, s / MUSIC_SECS * 100) + '%');
      $live.text(tr('mu_now') + ': ' + tr('mu_base') + ' ' + fmtHz(st.hz) + (note ? ' · ' + tr('mu_note') + ' ' + fmtHz(note.f) : '') +
        ' · ' + tr('mu_earthS') + ' ' + fmtHz(st.earth));
    };
    show(); mus.tick = setInterval(show, 200);
    mus.stopT = setTimeout(stopMusic, (MUSIC_SECS + 0.5) * 1000);
  }
  function musicDownload($p) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return;
    var st = $p.data('mu'), $b = $p.find('.az-music__dl').prop('disabled', true).text(tr('mu_prep'));
    var sr = 44100, ctx = new OAC(2, sr * (MUSIC_SECS + 1), sr);
    composeMusic(ctx, ctx.destination, 0, { hz: st.hz, earth: st.earth, style: st.style });
    var done = function (buf) {
      var url = URL.createObjectURL(musicWav(buf));
      var a = document.createElement('a');
      a.href = url; a.download = 'andaluz-healing-' + String(st.hz).replace('.', '_') + 'Hz-' + st.style + '.wav';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    };
    var reset = function () { $b.prop('disabled', false).html('&#8615;&#xFE0E; ' + escapeHtml(tr('mu_dl'))); };
    var pr = ctx.startRendering();
    if (pr && pr.then) pr.then(done).catch(function () {}).then(reset);
    else ctx.oncomplete = function (e) { done(e.renderedBuffer); reset(); };
  }
  function musicSet($p, key, val) {
    var st = $p.data('mu'), playing = mus.$p && mus.$p[0] === $p[0];
    if (key === 'hz') {
      if (val < 20) st.earth = val; else { st.hz = val; st.ch = chakraOf(val); }
    } else st[key] = val;
    musicRefresh($p);
    if (playing) musicPlay($p);
  }
  $(document).on('click', '.az-music__play', function () {
    var $p = $(this).closest('.az-music');
    if (mus.$p && mus.$p[0] === $p[0]) { stopMusic(); return; }
    musicPlay($p);
  });
  $(document).on('click', '.az-music__dl', function () { musicDownload($(this).closest('.az-music')); });
  $(document).on('click', '.az-mu-s', function () { musicSet($(this).closest('.az-music'), 'style', $(this).attr('data-k')); });
  $(document).on('click', '.az-mu-f', function () { musicSet($(this).closest('.az-music'), 'hz', +$(this).attr('data-hz')); });
  // The ▶ next to a frequency in an answer opens the music with that frequency and plays it.
  // ---- Prayer read aloud in the conversation language (browser speech; nothing is sent anywhere) ----
  var SPEECH_LANG = { en: 'en-US', pt: 'pt-PT', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
  var pray = { btn: null };
  function prayLang(text) {
    if (/[\u0600-\u06FF]/.test(text)) return /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(text) ? 'ur-PK' : 'ar-SA';
    if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
    if (/[\u0590-\u05FF]/.test(text)) return 'he-IL';
    var c = convLang;
    if (c === 'pt' && /\b(voc[eê]|seu corpo|tá)\b/i.test(text)) return 'pt-BR';
    return SPEECH_LANG[c] || 'en-US';
  }
  // The calmest natural voice for the language (skips the novelty voices some systems ship, e.g. "Bells", "Zarvox").
  var NOVELTY_VOICE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
  var GOOD_VOICE = /(Google|Microsoft|Natural|Neural|Premium|Enhanced|Siri|Joana|Luciana|Catarina|Felipe|M[oó]nica|Paulina|Marisol|Samantha|Ava|Allison|Am[eé]lie|Audrey|Thomas|Anna|Petra|Alice|Federica|Majed|Maged|Lekha)/i;
  function pickVoice(lang) {
    var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    var base = lang.slice(0, 2).toLowerCase(), best = null, bestScore = -1e9;
    for (var i = 0; i < vs.length; i++) {
      var vl = String(vs[i].lang || '').replace('_', '-').toLowerCase();
      if (vl.slice(0, 2) !== base) continue;
      var name = String(vs[i].name || ''), sc = 0;
      if (vl === lang.toLowerCase()) sc += 5;
      if (GOOD_VOICE.test(name)) sc += 4;
      if (NOVELTY_VOICE.test(name)) sc -= 8;
      if (vs[i].localService) sc += 1;
      if (sc > bestScore) { best = vs[i]; bestScore = sc; }
    }
    return best;
  }
  // The prayer is read aloud (browser voice in the conversation language) over soft melodic music tuned to the
  // answer's healing frequency. It starts by itself when an answer with a prayer arrives; the button stops / replays it.
  function stopPrayer() {
    if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
    if (pray.bed) {
      var bed = pray.bed, t = bed.ctx.currentTime;
      try { bed.gain.gain.cancelScheduledValues(t); bed.gain.gain.setValueAtTime(bed.gain.gain.value, t); bed.gain.gain.linearRampToValueAtTime(0.0001, t + 0.6); } catch (e) {}
      setTimeout(function () { bed.srcs.forEach(function (x) { try { x.stop(); } catch (e) {} }); try { bed.gain.disconnect(); } catch (e) {} }, 700);
    }
    clearTimeout(pray.endT);
    if (pray.btn) {
      $(pray.btn).removeClass('is-playing').find('.az-pray__ic').html('&#9654;&#xFE0E;');
      $(pray.btn).find('.az-pray__lb').text(tr('prayerListen'));
    }
    pray.btn = null; pray.bed = null; pray.run = (pray.run || 0) + 1;
  }
  if (window.speechSynthesis) { try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = function () { speechSynthesis.getVoices(); }; } catch (e) {} }
  function voicesReady(cb) {
    var vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    if (vs.length) { cb(); return; }
    var done = false, go = function () { if (!done) { done = true; cb(); } };
    try { speechSynthesis.addEventListener('voiceschanged', go, { once: true }); } catch (e) {}
    setTimeout(go, 1500);
  }
  // Short pieces: browsers stop long texts after ~15 seconds.
  function prayerChunks(text) {
    var out = [];
    String(text).split(/\r?\n+/).forEach(function (line) {
      line = $.trim(line); if (!line) return;
      while (line.length > 180) {
        var cut = line.lastIndexOf(' ', 180); if (cut < 60) cut = 180;
        out.push(line.slice(0, cut)); line = $.trim(line.slice(cut));
      }
      if (line) out.push(line);
    });
    return out;
  }
  function prayerBed(btn) {
    var ctx = audioCtx(); if (!ctx || typeof composeMusic !== 'function') return null;
    var $panel = $(btn).closest('.bubble--bot, .bubble').find('.az-music').first(), st = $panel.length ? $panel.data('mu') : null;
    var hz = st && st.hz ? st.hz : CHAKRAS.heart;
    var gain = ctx.createGain(), t0 = ctx.currentTime + 0.05;
    gain.gain.setValueAtTime(0.0001, t0); gain.gain.linearRampToValueAtTime(0.42, t0 + 2.5);
    gain.connect(ctx.destination);
    var r = composeMusic(ctx, gain, t0, { hz: hz, earth: EARTH_HZ, style: 'melodic' });
    return { ctx: ctx, gain: gain, srcs: r.srcs || [] };
  }
  function playPrayer(btn) {
    stopPrayer();
    stopAllAudio.keepPrayer = true;
    if (typeof stopAllAudio === 'function') stopAllAudio();
    stopAllAudio.keepPrayer = false;
    var text = $.trim($(btn).closest('.az-prayer').find('.az-prayer__text').text());
    if (!text) return;
    var run = pray.run;
    pray.btn = btn;
    $(btn).addClass('is-playing').find('.az-pray__ic').html('&#9632;&#xFE0E;');
    $(btn).find('.az-pray__lb').text(tr('prayerStop'));
    pray.bed = prayerBed(btn);
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { pray.endT = setTimeout(function () { if (pray.run === run) stopPrayer(); }, 45000); return; }
    voicesReady(function () {
      if (pray.run !== run) return;
      var lang = prayLang(text), v = pickVoice(lang), parts = prayerChunks(text);
      // The music plays alone for a moment, then the prayer is read; the music fades out after the last line.
      setTimeout(function () {
        if (pray.run !== run) return;
        try { speechSynthesis.cancel(); } catch (e) {}
        parts.forEach(function (part, i) {
          var u = new SpeechSynthesisUtterance(part);
          u.lang = lang; if (v) u.voice = v;
          u.rate = 0.82; u.pitch = 1; u.volume = 1;
          if (i === parts.length - 1) u.onend = function () { if (pray.run === run) pray.endT = setTimeout(function () { if (pray.run === run) stopPrayer(); }, 3500); };
          u.onerror = function (e) { if (pray.run === run && e && e.error !== 'interrupted' && e.error !== 'canceled' && i === parts.length - 1) stopPrayer(); };
          speechSynthesis.speak(u);
        });
        // Safety net: never keep the music running if the browser does not report the end of the speech.
        pray.endT = setTimeout(function () { if (pray.run === run && !speechSynthesis.speaking) stopPrayer(); }, 4000 + text.length * 120);
      }, pray.bed ? 2200 : 100);
    });
  }
  $(document).on('click', '.az-pray', function (e) {
    e.preventDefault();
    if (pray.btn === this) { stopPrayer(); return; }
    playPrayer(this);
  });
  // A new answer with a prayer: read it aloud automatically (once). Browsers allow this because the person just sent a message.
  $(document).on('az:answer', function () {
    var tries = 0;
    (function look() {
      var $b = $('.bubble--bot').last().find('.az-pray').not('[data-auto]').first();
      if (!$b.length) { if (++tries < 6) setTimeout(look, 500); return; }
      $b.attr('data-auto', '1');
      playPrayer($b[0]);
    })();
  });

  $(document).on('click', '.az-tone', function (e) {
    e.preventDefault();
    var hz = parseFloat($(this).attr('data-hz'));
    var $bubble = $(this).closest('.bubble--bot');
    if (!$bubble.length) $bubble = $(this).parent();
    var $p = $bubble.find('.az-music').first();
    if (!$p.length) {
      $p = musicPanel({ hz: hz >= 20 ? hz : CHAKRAS.heart, ch: hz >= 20 ? chakraOf(hz) : 'heart', earth: hz < 20 ? hz : EARTH_HZ, list: [] });
      $bubble.append($p);
    } else musicSet($p, 'hz', hz);
    if (mus.$p && mus.$p[0] === $p[0]) return;
    musicPlay($p);
    $p[0].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // Frequencies of the generated therapy sounds, always shown while they play.
  var GEN_HZ = {
    bowl: '196 Hz', bell: '233 Hz · 116.5 Hz', purr: '26 Hz', tanpura: '130.81 Hz · 196 Hz · 261.63 Hz',
    breathe46: '196 Hz ↔ 294 Hz', box: '196 Hz ↔ 294 Hz', '478': '196 Hz ↔ 294 Hz',
    delta: '2 Hz (150 Hz + 152 Hz)', '528': '528 Hz', '432': '432 Hz', schumann: '7.83 Hz (200 Hz + 207.83 Hz)'
  };
  var RELIGIOUS = { islamic: 1, christian: 1, hindu: 1, buddhist: 1, jewish: 1 };
  var selectTrackBase = selectTrack;
  selectTrack = function ($p, i, autoplay) {
    selectTrackBase($p, i, autoplay);
    var cat = $p.attr('data-cat'), it = (THERAPY[cat].items[i] || THERAPY[cat].items[0]);
    var $hz = $p.find('.az-player__hz');
    if (!$hz.length) $hz = $('<div class="az-player__hz"></div>').insertAfter($p.find('.az-player__sub'));
    if (it.g) $hz.text(tr('mu_freq') + ': ' + (GEN_HZ[it.g] || tr('mu_noise'))).show(); else $hz.hide();
    if (RELIGIOUS[cat] && !$p.find('.az-player__music').length) {
      $p.find('.az-player__list').after($('<button type="button" class="az-player__music"></button>').text('♫ ' + tr('mu_more') + ' · 639 Hz'));
    }
  };
  $(document).on('click', '.az-player__music', function () {
    var $pl = $(this).closest('.az-player'), $m = $pl.next('.az-music');
    if (!$m.length) { $m = musicPanel({ hz: CHAKRAS.heart, ch: 'heart', earth: EARTH_HZ, list: [] }); $pl.after($m); }
    musicPlay($m);
    $m[0].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  $('<style>').text(
    '.az-music{margin-top:12px;background:linear-gradient(180deg,#F4FBF6,#fff);border:1px solid #CFE8D8;border-radius:16px;padding:12px 12px 10px;min-width:min(100%,270px);color:#0B1A45}' +
    '.az-music__cat{font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#00A846}' +
    '.az-music__title{font-weight:700;font-size:1rem;margin:2px 0 8px}' +
    '.az-music__freq{background:#0B1A45;color:#fff;border-radius:12px;padding:10px 12px;margin-bottom:10px}' +
    '.az-music__hz{font-size:1.6rem;font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums}' +
    '.az-music__hzl{font-size:.82rem;opacity:.9;margin-top:2px}.az-music__earth{font-size:.78rem;color:#7CF0A8;margin-top:4px}' +
    '.az-music__lbl{font-size:.8rem;font-weight:700;margin:8px 0 5px}' +
    '.az-music__opts{display:flex;flex-wrap:wrap;gap:6px}' +
    '.az-music__opts button{border:1.5px solid #00C853;background:#fff;color:#0B1A45;border-radius:999px;padding:5px 11px;font-size:.82rem;font-weight:600;cursor:pointer}' +
    '.az-music__opts button.is-on{background:#00C853;color:#fff}' +
    '.az-music__trads.is-asking button{animation:azPulse 1s ease-in-out 3}' +
    '@keyframes azPulse{50%{box-shadow:0 0 0 4px rgba(0,200,83,.3)}}' +
    '.az-music__insp{font-size:.78rem;color:#5B6478;margin-top:8px;font-style:italic}' +
    '.az-music__ctl{display:flex;align-items:center;gap:10px;margin-top:12px;flex-wrap:wrap}' +
    '.az-music__play{border:0;border-radius:999px;background:#00C853;color:#fff;font-weight:700;padding:9px 18px;cursor:pointer}' +
    '.az-music.is-playing .az-music__play{background:#0B1A45}' +
    '.az-music__time{font-variant-numeric:tabular-nums;color:#5B6478;font-size:.85rem}' +
    '.az-music__dl{margin-left:auto;border:1px solid #CFD8E3;background:#fff;color:#0B1A45;border-radius:999px;padding:6px 12px;font-size:.8rem;cursor:pointer}' +
    '.az-music__dl[disabled]{opacity:.6}' +
    '.az-music__bar{height:4px;background:#E1EAE4;border-radius:4px;margin-top:10px;overflow:hidden}.az-music__bar i{display:block;height:100%;width:0;background:#00C853;transition:width .2s linear}' +
    '.az-music__live{font-size:.82rem;font-weight:600;margin-top:8px;font-variant-numeric:tabular-nums}' +
    '.az-music__pick{font-size:.82rem;color:#B45309;font-weight:600;margin-top:6px}' +
    '.az-music__phones{font-size:.75rem;color:#5B6478;margin-top:6px}' +
    '.az-player__hz{font-size:.8rem;font-weight:700;color:#0B1A45;margin:-4px 0 8px;font-variant-numeric:tabular-nums}' +
    '.az-player__music{margin-top:10px;border:0;background:#0B1A45;color:#fff;border-radius:999px;padding:6px 12px;font-size:.8rem;font-weight:600;cursor:pointer}'
  ).appendTo('head');

  // Healing answers get the music player right under the recipe.
  var onAnswerDoneBase = onAnswerDone;
  onAnswerDone = function (res, $answer) {
    onAnswerDoneBase(res, $answer);
    if (!liveEndpoint() || !/naturopath/i.test(String(currentAgent)) || $answer.find('.az-therapy, .az-player').length) return;
    var mi = musicInfo(res.reply || '');
    if (mi) { $answer.append(musicPanel(mi)); scrollChat(); }
  };


  // ---------------------------------------------------------------------------
  // More formats: audio files (speech → text), the sound of videos, and links
  // (web pages, social media posts and comments, YouTube / TikTok pages).
  // ---------------------------------------------------------------------------
  var EXTRA_I18N6 = {
    en: { readingLink: 'Reading the link…' }, pt: { readingLink: 'A ler o link…' }, es: { readingLink: 'Leyendo el enlace…' },
    fr: { readingLink: 'Lecture du lien…' }, de: { readingLink: 'Link wird gelesen…' }, it: { readingLink: 'Lettura del link…' }
  };
  for (var xl6 in EXTRA_I18N6) if (I18N[xl6]) $.extend(I18N[xl6], EXTRA_I18N6[xl6]);

  function transcribeFile(file, name) {
    if (file.size > 24 * 1048576) return Promise.reject(new Error('tooBig'));
    var fd = new FormData();
    fd.append('audio', file, name);
    return fetch('api/transcribe.php', { method: 'POST', body: fd })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || typeof j.text !== 'string') throw new Error((j && j.error) || 'error');
        return $.trim(j.text);
      });
  }
  function readAudioJob(file, name) {
    return transcribeFile(file, name).then(function (t) {
      return { name: name, kind: 'audio', text: 'Content of file "' + name + '" (audio recording – what is said in it):\n' + (t ? t.slice(0, 50000) : '[No speech was found in this recording.]') };
    });
  }

  var LINK_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
  function findLinks(text) {
    var seen = {}, out = [];
    (String(text || '').match(LINK_RE) || []).forEach(function (u) {
      u = u.replace(/[.,;:!?)\]]+$/, '');
      if (!seen[u] && out.length < 3) { seen[u] = 1; out.push(u); }
    });
    return out;
  }
  // Pictures from a video the link reader downloaded (social media posts): taken here in the browser.
  function linkVideoFrames(token) {
    if (!token) return Promise.resolve([]);
    // Never let the pictures hold up the answer: after 45 seconds the agent answers without them.
    var ctl = window.AbortController ? new AbortController() : null;
    var work = fetch('api/media.php?t=' + encodeURIComponent(token), { credentials: 'same-origin', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('media'); return r.blob(); })
      .then(function (b) {
        return Promise.race([videoFrames(b, 3), new Promise(function (res, rej) { setTimeout(function () { rej(new Error('timeout')); }, 25000); })]);
      })
      .catch(function () { return []; });
    var stop = new Promise(function (res) { setTimeout(function () { if (ctl) { try { ctl.abort(); } catch (e) {} } res([]); }, 45000); });
    return Promise.race([work, stop]);
  }
  // Reads the shared links: their text (post, transcript, comments) and their pictures (max 3 in all).
  function readLinks(urls) {
    if (!urls.length) return Promise.resolve({ text: '', images: [] });
    var pics = [];
    return Promise.all(urls.map(function (u) {
      var ctl = window.AbortController ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, 210000) : null;
      return fetch('api/link.php', { method: 'POST', headers: apiHeaders(), credentials: 'same-origin', body: JSON.stringify({ url: u }), signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          clearTimeout(timer);
          if (!(j && j.ok)) return '[The link ' + u + ' could not be read' + (j && j.reason ? ': ' + j.reason : '') + '.]';
          var text = 'Content of document "' + u + '" (' + (j.kind || 'web page') + (j.title ? ': ' + j.title : '') + '):\n' + j.text;
          return linkVideoFrames(j.video).then(function (frames) {
            var imgs = frames && frames.length ? frames : (j.images || []);
            imgs.forEach(function (d) { if (pics.length < 3 && /^data:image\//.test(d)) pics.push(d); });
            if (frames && frames.length) text += '\n[Pictures taken from the video at the beginning, middle and end are attached.]';
            return text;
          });
        })
        .catch(function () { clearTimeout(timer); return '[The link ' + u + ' could not be read.]'; });
    })).then(function (list) {
      return {
        text: list.join('\n\n') + '\n\n[Analyse the shared content together with the user\'s message: what it says and shows (from the post text, the spoken words, the pictures), its main claims, what the comments say if any are included, and how reliable it is. Never say you cannot open links, watch videos or see pictures.]',
        images: pics
      };
    });
  }
  $('<style>').text('.az-reading{align-self:flex-start;margin:4px 0 4px 44px;font-size:.85rem;color:#5B6478;font-style:italic;animation:azBlink 1.2s ease-in-out infinite}@keyframes azBlink{50%{opacity:.45}}').appendTo('head');

  // ---------------------------------------------------------------------------
  // Sending messages
  // ---------------------------------------------------------------------------
  $('#chatForm').on('submit', function () {
    // Send pressed while the mic is on: stop recording, transcribe, and send the message once the text is in.
    if (isRecording()) { stopRecording('send'); return; }
    if ($mic.hasClass('az-mic--busy')) { recSendAfter = true; return; }   // transcription in progress: send when it lands
    var text = $.trim($('#chatMessage').val());
    var endpoint = liveEndpoint();

    // Demo agents: keep the original behaviour
    if (!endpoint) {
      if (!text) return;
      $chatBody.append($('<p/>', { 'class': 'bubble bubble--user', text: text }));
      $('#chatMessage').val('');
      setAttachOpen(false);
      return;
    }

    if (busy) return;
    if ($tray.find('.az-tile[data-loading="1"]').length) {
      var $box = $('#chatMessage'), ph = $box.attr('placeholder');
      $box.attr('placeholder', tr('stillReading'));
      setTimeout(function () { $box.attr('placeholder', ph); }, 2500);
      return;
    }
    if (!text && !pending.length) return;

    var $userMsg = $('<div/>', { 'class': 'bubble bubble--user' });
    if (pending.length) {
      var $files = $('<div class="az-msg-files"></div>');
      pending.forEach(function (a) { $files.append(fileTile(a, false)); });
      $userMsg.append($files);
    }
    if (text) $userMsg.append($('<div/>').text(text));
    $chatBody.append($userMsg);
    $tray.empty();
    $('#chatMessage').val('');
    setAttachOpen(false);
    scrollChat();

    lastUserText = text;
    $('.az-starters').remove();
    transcript.push({ r: 'u', t: text, f: pending.map(function (a) { return a.name; }) });

    // Build the user message (text + documents + images + the content of any links)
    var spoken = detectLang(text);       // keep the chat's labels in the language the user writes in
    if (spoken) setConvLang(spoken);
    var fullText = text || '[Attachment sent without text]';
    pending.forEach(function (a) { if (a.text) fullText += '\n\n' + a.text; });
    var images = [];
    pending.forEach(function (a) {
      (a.images || []).forEach(function (img) {
        images.push({ type: 'image_url', image_url: { url: img } });
      });
    });
    pending = [];

    busy = true;
    var wantSearch = SEARCH_RE.test(text);
    var urls = findLinks(text);
    var $reading = urls.length ? $('<div class="az-reading"></div>').text(tr('readingLink')).appendTo($chatBody) : null;
    if ($reading) scrollChat();
    readLinks(urls).then(function (res) {
      if ($reading) $reading.remove();
      var linkText = res.text;
      if (linkText) { fullText += '\n\n' + linkText; wantSearch = false; }
      res.images.forEach(function (img) {
        if (images.length < 3) images.push({ type: 'image_url', image_url: { url: img } });
      });
      var parts = [{ type: 'text', text: fullText }].concat(images);
      history.push({ role: 'user', content: parts.length === 1 ? fullText : parts });
      streamAnswer(endpoint, { messages: history, search: wantSearch, stream: true, lang: visitorLangTag(), expert: lastExpert, fresh: azTakeFresh() }, wantSearch);
    });
  });
});
