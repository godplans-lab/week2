/* Andaluz AI – homepage language from the visitor's country (Portugal → Portuguese, Spain → Spanish, ...).
   Only the page text is translated here; the chat keeps its own language handling and always answers
   in the language the user writes in. The visitor can also pick a language in the header. */
(function () {
  var SUPPORTED = { en: 1, pt: 1, es: 1, fr: 1, de: 1, it: 1 };
  var COUNTRY = {
    PT: 'pt', BR: 'pt', AO: 'pt', MZ: 'pt', CV: 'pt', GW: 'pt', ST: 'pt', TL: 'pt',
    ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es', EC: 'es', GT: 'es', CU: 'es', BO: 'es', DO: 'es',
    HN: 'es', PY: 'es', SV: 'es', NI: 'es', CR: 'es', PA: 'es', UY: 'es', PR: 'es', GQ: 'es', AD: 'es',
    FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr', SN: 'fr', CI: 'fr', CM: 'fr', ML: 'fr', BF: 'fr', NE: 'fr', TG: 'fr', BJ: 'fr',
    GA: 'fr', CG: 'fr', CD: 'fr', MG: 'fr', HT: 'fr', GN: 'fr', TD: 'fr', DJ: 'fr', RE: 'fr', GP: 'fr', MQ: 'fr', GF: 'fr', PF: 'fr', NC: 'fr',
    DE: 'de', AT: 'de', LI: 'de', CH: 'de',
    IT: 'it', SM: 'it', VA: 'it'
  };
  var MULTI = { BE: 1, CH: 1, LU: 1, CA: 1, US: 1 };   // several languages: the browser's language decides when it is one of ours

  var T = {
    pt: {
      'Agents': 'Agentes', 'Why Andaluz': 'Porquê a Andaluz', 'Contact': 'Contacto', 'Privacy': 'Privacidade',
      'Talk to an agent': 'Falar com um agente',
      'Knowledge that turns into action.': 'Conhecimento que se transforma em ação.',
      'Specialized AI agents for accounting, science, research, and legal questions — ready when you need them.':
        'Agentes de IA especializados em contabilidade, ciência, investigação e questões jurídicas — prontos quando precisar deles.',
      'Explore agents': 'Explorar agentes', 'Contact us': 'Contacte-nos',
      'All': 'Todos', 'Accounting': 'Contabilidade', 'Science & research': 'Ciência e investigação', 'Legal': 'Jurídico',
      'Health & wellness': 'Saúde e bem-estar',
      'Naturopath': 'Naturopata', 'Accountant': 'Contabilista', 'Scientist': 'Cientista', 'Lawyer': 'Advogada', 'Chemist': 'Químico',
      'Support with natural and integrative health, prevention and wellness.': 'Apoio em saúde natural e integrativa, prevenção e bem-estar.',
      'Talk to the agent': 'Falar com o agente', 'Coming soon': 'Brevemente',
      'Support with financial organization, accounting, taxes and financial analysis.': 'Apoio na organização financeira, contabilidade, impostos e análise financeira.',
      'Support with scientific concepts, analyses and research development.': 'Apoio em conceitos científicos, análises e desenvolvimento de investigação.',
      'Support with legal advice, rights, contracts and regulatory guidance.': 'Apoio em aconselhamento jurídico, direitos, contratos e orientação regulamentar.',
      'Support with chemical concepts, formulations, materials and laboratory guidance.': 'Apoio em conceitos químicos, formulações, materiais e orientação laboratorial.',
      'Intelligent agents for every task': 'Agentes inteligentes para cada tarefa',
      'Search and filter the agents below, then start a conversation.': 'Pesquise e filtre os agentes abaixo e comece uma conversa.',
      'Support with organizing financial information and answering accounting questions.': 'Apoio na organização de informação financeira e em questões de contabilidade.',
      'Support with exploring scientific concepts, structuring questions and developing ideas.': 'Apoio na exploração de conceitos científicos, na estruturação de questões e no desenvolvimento de ideias.',
      'Support with understanding chemistry concepts and exploring research questions.': 'Apoio na compreensão de conceitos de química e na exploração de questões de investigação.',
      'Built for the community': 'Criado para a comunidade',
      'Knowledge should be accessible to': 'O conhecimento deve ser acessível a', 'everyone.': 'todos.',
      'Andaluz is built to serve the community. Your support helps us keep our AI agents free and available to everyone.':
        'A Andaluz foi criada para servir a comunidade. O seu apoio ajuda-nos a manter os nossos agentes de IA gratuitos e disponíveis para todos.',
      'Donate Now': 'Doar agora', 'Help us keep our AI tools free for everyone.': 'Ajude-nos a manter as nossas ferramentas de IA gratuitas para todos.',
      'Focused agents that turn domain knowledge into clear next steps.': 'Agentes especializados que transformam conhecimento em próximos passos claros.',
      'Structure complex questions faster': 'Estruture questões complexas mais depressa',
      'Explore scientific concepts, organize research questions, and develop ideas with an agent built for clarity — not generic chat.':
        'Explore conceitos científicos, organize questões de investigação e desenvolva ideias com um agente feito para a clareza — não um chat genérico.',
      'Organize legal questions with confidence': 'Organize questões jurídicas com confiança',
      'Get support understanding legal concepts and structuring questions about legal matters before you take the next step.':
        'Obtenha apoio para compreender conceitos jurídicos e estruturar as suas questões legais antes de dar o próximo passo.',
      'Knowledge that turns into action — specialized AI agents for real work.': 'Conhecimento que se transforma em ação — agentes de IA especializados para trabalho real.',
      'Explore': 'Explorar', 'Company': 'Empresa',
      'Toggle navigation': 'Abrir menu', 'Search agents or tasks…': 'Pesquisar agentes ou tarefas…', 'Filter agents': 'Filtrar agentes',
      'No agents match your search.': 'Nenhum agente corresponde à sua pesquisa.', 'AI agent': 'Agente de IA', 'Specialized AI agent of Andaluz AI.': 'Agente de IA especializado da Andaluz AI.',
      'Discover Andaluz AI’s AI agents and find the ideal solution for your needs.': 'Descubra os agentes de IA da Andaluz AI e encontre a solução ideal para as suas necessidades.', 'Type a keyword for the agent’s function…': 'Escreva uma palavra-chave da função do agente…', 'Find your ideal agent. Type a keyword about the function you need and discover the right agent for you.': 'Encontre o seu agente ideal. Escreva uma palavra-chave sobre a função de que precisa e descubra o agente certo para si.', 'Examples:': 'Exemplos:', 'Health': 'Saúde', 'Wellbeing': 'Bem-estar', 'Prevention': 'Prevenção', 'Search agents': 'Pesquisar agentes', 'Search': 'Pesquisar',
      'AI agents': 'Agentes de IA', 'Footer': 'Rodapé', 'Language': 'Idioma'
    },
    es: {
      'Agents': 'Agentes', 'Why Andaluz': 'Por qué Andaluz', 'Contact': 'Contacto', 'Privacy': 'Privacidad',
      'Talk to an agent': 'Hablar con un agente',
      'Knowledge that turns into action.': 'Conocimiento que se convierte en acción.',
      'Specialized AI agents for accounting, science, research, and legal questions — ready when you need them.':
        'Agentes de IA especializados en contabilidad, ciencia, investigación y cuestiones legales, listos cuando los necesites.',
      'Explore agents': 'Explorar agentes', 'Contact us': 'Contáctanos',
      'All': 'Todos', 'Accounting': 'Contabilidad', 'Science & research': 'Ciencia e investigación', 'Legal': 'Legal',
      'Health & wellness': 'Salud y bienestar',
      'Naturopath': 'Naturópata', 'Accountant': 'Contador', 'Scientist': 'Científica', 'Lawyer': 'Abogada', 'Chemist': 'Químico',
      'Support with natural and integrative health, prevention and wellness.': 'Apoyo en salud natural e integrativa, prevención y bienestar.',
      'Talk to the agent': 'Hablar con el agente', 'Coming soon': 'Próximamente',
      'Support with financial organization, accounting, taxes and financial analysis.': 'Apoyo en organización financiera, contabilidad, impuestos y análisis financiero.',
      'Support with scientific concepts, analyses and research development.': 'Apoyo en conceptos científicos, análisis y desarrollo de investigaciones.',
      'Support with legal advice, rights, contracts and regulatory guidance.': 'Apoyo en asesoramiento legal, derechos, contratos y orientación normativa.',
      'Support with chemical concepts, formulations, materials and laboratory guidance.': 'Apoyo en conceptos químicos, formulaciones, materiales y orientación de laboratorio.',
      'Intelligent agents for every task': 'Agentes inteligentes para cada tarea',
      'Search and filter the agents below, then start a conversation.': 'Busca y filtra los agentes a continuación y empieza una conversación.',
      'Support with organizing financial information and answering accounting questions.': 'Apoyo para organizar información financiera y resolver dudas contables.',
      'Support with exploring scientific concepts, structuring questions and developing ideas.': 'Apoyo para explorar conceptos científicos, estructurar preguntas y desarrollar ideas.',
      'Support with understanding chemistry concepts and exploring research questions.': 'Apoyo para entender conceptos de química y explorar preguntas de investigación.',
      'Built for the community': 'Creado para la comunidad',
      'Knowledge should be accessible to': 'El conocimiento debe ser accesible para', 'everyone.': 'todos.',
      'Andaluz is built to serve the community. Your support helps us keep our AI agents free and available to everyone.':
        'Andaluz nació para servir a la comunidad. Tu apoyo nos ayuda a mantener nuestros agentes de IA gratuitos y disponibles para todos.',
      'Donate Now': 'Donar ahora', 'Help us keep our AI tools free for everyone.': 'Ayúdanos a mantener nuestras herramientas de IA gratuitas para todos.',
      'Focused agents that turn domain knowledge into clear next steps.': 'Agentes especializados que convierten el conocimiento en próximos pasos claros.',
      'Structure complex questions faster': 'Estructura preguntas complejas más rápido',
      'Explore scientific concepts, organize research questions, and develop ideas with an agent built for clarity — not generic chat.':
        'Explora conceptos científicos, organiza preguntas de investigación y desarrolla ideas con un agente creado para la claridad, no un chat genérico.',
      'Organize legal questions with confidence': 'Organiza tus cuestiones legales con confianza',
      'Get support understanding legal concepts and structuring questions about legal matters before you take the next step.':
        'Recibe apoyo para entender conceptos legales y estructurar tus preguntas antes de dar el siguiente paso.',
      'Knowledge that turns into action — specialized AI agents for real work.': 'Conocimiento que se convierte en acción: agentes de IA especializados para el trabajo real.',
      'Explore': 'Explorar', 'Company': 'Empresa',
      'Toggle navigation': 'Abrir menú', 'Search agents or tasks…': 'Buscar agentes o tareas…', 'Filter agents': 'Filtrar agentes',
      'No agents match your search.': 'Ningún agente coincide con tu búsqueda.', 'AI agent': 'Agente de IA', 'Specialized AI agent of Andaluz AI.': 'Agente de IA especializado de Andaluz AI.',
      'Discover Andaluz AI’s AI agents and find the ideal solution for your needs.': 'Descubre los agentes de IA de Andaluz AI y encuentra la solución ideal para tus necesidades.', 'Type a keyword for the agent’s function…': 'Escribe una palabra clave de la función del agente…', 'Find your ideal agent. Type a keyword about the function you need and discover the right agent for you.': 'Encuentra tu agente ideal. Escribe una palabra clave sobre la función que necesitas y descubre el agente adecuado para ti.', 'Examples:': 'Ejemplos:', 'Health': 'Salud', 'Wellbeing': 'Bienestar', 'Prevention': 'Prevención', 'Search agents': 'Buscar agentes', 'Search': 'Buscar',
      'AI agents': 'Agentes de IA', 'Footer': 'Pie de página', 'Language': 'Idioma'
    },
    fr: {
      'Agents': 'Agents', 'Why Andaluz': 'Pourquoi Andaluz', 'Contact': 'Contact', 'Privacy': 'Confidentialité',
      'Talk to an agent': 'Parler à un agent',
      'Knowledge that turns into action.': 'Le savoir qui se transforme en action.',
      'Specialized AI agents for accounting, science, research, and legal questions — ready when you need them.':
        'Des agents d’IA spécialisés en comptabilité, sciences, recherche et questions juridiques — prêts quand vous en avez besoin.',
      'Explore agents': 'Découvrir les agents', 'Contact us': 'Nous contacter',
      'All': 'Tous', 'Accounting': 'Comptabilité', 'Science & research': 'Sciences et recherche', 'Legal': 'Juridique',
      'Health & wellness': 'Santé et bien-être',
      'Naturopath': 'Naturopathe', 'Accountant': 'Comptable', 'Scientist': 'Scientifique', 'Lawyer': 'Avocate', 'Chemist': 'Chimiste',
      'Support with natural and integrative health, prevention and wellness.': 'Accompagnement en santé naturelle et intégrative, prévention et bien-être.',
      'Talk to the agent': 'Parler à l’agent', 'Coming soon': 'Bientôt disponible',
      'Support with financial organization, accounting, taxes and financial analysis.': 'Accompagnement pour l’organisation financière, la comptabilité, les impôts et l’analyse financière.',
      'Support with scientific concepts, analyses and research development.': 'Accompagnement sur les concepts scientifiques, les analyses et le développement de la recherche.',
      'Support with legal advice, rights, contracts and regulatory guidance.': 'Accompagnement en conseil juridique, droits, contrats et réglementation.',
      'Support with chemical concepts, formulations, materials and laboratory guidance.': 'Accompagnement sur les concepts chimiques, les formulations, les matériaux et le travail en laboratoire.',
      'Intelligent agents for every task': 'Des agents intelligents pour chaque tâche',
      'Search and filter the agents below, then start a conversation.': 'Recherchez et filtrez les agents ci-dessous, puis lancez une conversation.',
      'Support with organizing financial information and answering accounting questions.': 'Aide pour organiser vos informations financières et répondre à vos questions comptables.',
      'Support with exploring scientific concepts, structuring questions and developing ideas.': 'Aide pour explorer des concepts scientifiques, structurer des questions et développer des idées.',
      'Support with understanding chemistry concepts and exploring research questions.': 'Aide pour comprendre les concepts de chimie et explorer des questions de recherche.',
      'Built for the community': 'Conçu pour la communauté',
      'Knowledge should be accessible to': 'Le savoir doit être accessible à', 'everyone.': 'tous.',
      'Andaluz is built to serve the community. Your support helps us keep our AI agents free and available to everyone.':
        'Andaluz est conçu pour servir la communauté. Votre soutien nous aide à garder nos agents d’IA gratuits et accessibles à tous.',
      'Donate Now': 'Faire un don', 'Help us keep our AI tools free for everyone.': 'Aidez-nous à garder nos outils d’IA gratuits pour tous.',
      'Focused agents that turn domain knowledge into clear next steps.': 'Des agents spécialisés qui transforment le savoir en prochaines étapes claires.',
      'Structure complex questions faster': 'Structurez plus vite les questions complexes',
      'Explore scientific concepts, organize research questions, and develop ideas with an agent built for clarity — not generic chat.':
        'Explorez des concepts scientifiques, organisez vos questions de recherche et développez vos idées avec un agent conçu pour la clarté — pas un chat générique.',
      'Organize legal questions with confidence': 'Organisez vos questions juridiques en toute confiance',
      'Get support understanding legal concepts and structuring questions about legal matters before you take the next step.':
        'Obtenez de l’aide pour comprendre les notions juridiques et structurer vos questions avant de passer à l’étape suivante.',
      'Knowledge that turns into action — specialized AI agents for real work.': 'Le savoir qui se transforme en action — des agents d’IA spécialisés pour un vrai travail.',
      'Explore': 'Explorer', 'Company': 'Entreprise',
      'Toggle navigation': 'Ouvrir le menu', 'Search agents or tasks…': 'Rechercher des agents ou des tâches…', 'Filter agents': 'Filtrer les agents',
      'No agents match your search.': 'Aucun agent ne correspond à votre recherche.', 'AI agent': 'Agent IA', 'Specialized AI agent of Andaluz AI.': 'Agent IA spécialisé d’Andaluz AI.',
      'Discover Andaluz AI’s AI agents and find the ideal solution for your needs.': 'Découvrez les agents IA d’Andaluz AI et trouvez la solution idéale à vos besoins.', 'Type a keyword for the agent’s function…': 'Tapez un mot-clé sur la fonction de l’agent…', 'Find your ideal agent. Type a keyword about the function you need and discover the right agent for you.': 'Trouvez votre agent idéal. Tapez un mot-clé sur la fonction dont vous avez besoin et découvrez l’agent qu’il vous faut.', 'Examples:': 'Exemples :', 'Health': 'Santé', 'Wellbeing': 'Bien-être', 'Prevention': 'Prévention', 'Search agents': 'Rechercher des agents', 'Search': 'Rechercher',
      'AI agents': 'Agents d’IA', 'Footer': 'Pied de page', 'Language': 'Langue'
    },
    de: {
      'Agents': 'Agenten', 'Why Andaluz': 'Warum Andaluz', 'Contact': 'Kontakt', 'Privacy': 'Datenschutz',
      'Talk to an agent': 'Mit einem Agenten sprechen',
      'Knowledge that turns into action.': 'Wissen, das zu Taten wird.',
      'Specialized AI agents for accounting, science, research, and legal questions — ready when you need them.':
        'Spezialisierte KI-Agenten für Buchhaltung, Wissenschaft, Forschung und Rechtsfragen – bereit, wenn Sie sie brauchen.',
      'Explore agents': 'Agenten entdecken', 'Contact us': 'Kontakt aufnehmen',
      'All': 'Alle', 'Accounting': 'Buchhaltung', 'Science & research': 'Wissenschaft & Forschung', 'Legal': 'Recht',
      'Health & wellness': 'Gesundheit & Wohlbefinden',
      'Naturopath': 'Naturheilkundlerin', 'Accountant': 'Buchhalter', 'Scientist': 'Wissenschaftlerin', 'Lawyer': 'Anwältin', 'Chemist': 'Chemiker',
      'Support with natural and integrative health, prevention and wellness.': 'Unterstützung bei natürlicher und integrativer Gesundheit, Vorbeugung und Wohlbefinden.',
      'Talk to the agent': 'Mit dem Agenten sprechen', 'Coming soon': 'Demnächst',
      'Support with financial organization, accounting, taxes and financial analysis.': 'Unterstützung bei Finanzorganisation, Buchhaltung, Steuern und Finanzanalyse.',
      'Support with scientific concepts, analyses and research development.': 'Unterstützung bei wissenschaftlichen Konzepten, Analysen und Forschungsentwicklung.',
      'Support with legal advice, rights, contracts and regulatory guidance.': 'Unterstützung bei Rechtsberatung, Rechten, Verträgen und regulatorischen Fragen.',
      'Support with chemical concepts, formulations, materials and laboratory guidance.': 'Unterstützung bei chemischen Konzepten, Formulierungen, Materialien und Laborfragen.',
      'Intelligent agents for every task': 'Intelligente Agenten für jede Aufgabe',
      'Search and filter the agents below, then start a conversation.': 'Suchen und filtern Sie die Agenten unten und starten Sie ein Gespräch.',
      'Support with organizing financial information and answering accounting questions.': 'Unterstützung beim Ordnen von Finanzinformationen und bei Buchhaltungsfragen.',
      'Support with exploring scientific concepts, structuring questions and developing ideas.': 'Unterstützung beim Erkunden wissenschaftlicher Konzepte, Strukturieren von Fragen und Entwickeln von Ideen.',
      'Support with understanding chemistry concepts and exploring research questions.': 'Unterstützung beim Verstehen chemischer Konzepte und beim Erkunden von Forschungsfragen.',
      'Built for the community': 'Für die Gemeinschaft gemacht',
      'Knowledge should be accessible to': 'Wissen sollte zugänglich sein für', 'everyone.': 'alle.',
      'Andaluz is built to serve the community. Your support helps us keep our AI agents free and available to everyone.':
        'Andaluz ist für die Gemeinschaft da. Ihre Unterstützung hilft uns, unsere KI-Agenten kostenlos und für alle verfügbar zu halten.',
      'Donate Now': 'Jetzt spenden', 'Help us keep our AI tools free for everyone.': 'Helfen Sie uns, unsere KI-Tools für alle kostenlos zu halten.',
      'Focused agents that turn domain knowledge into clear next steps.': 'Spezialisierte Agenten, die Fachwissen in klare nächste Schritte verwandeln.',
      'Structure complex questions faster': 'Komplexe Fragen schneller strukturieren',
      'Explore scientific concepts, organize research questions, and develop ideas with an agent built for clarity — not generic chat.':
        'Erkunden Sie wissenschaftliche Konzepte, ordnen Sie Forschungsfragen und entwickeln Sie Ideen mit einem Agenten, der auf Klarheit ausgelegt ist – kein beliebiger Chat.',
      'Organize legal questions with confidence': 'Rechtsfragen sicher ordnen',
      'Get support understanding legal concepts and structuring questions about legal matters before you take the next step.':
        'Erhalten Sie Unterstützung beim Verstehen rechtlicher Begriffe und beim Strukturieren Ihrer Fragen, bevor Sie den nächsten Schritt gehen.',
      'Knowledge that turns into action — specialized AI agents for real work.': 'Wissen, das zu Taten wird – spezialisierte KI-Agenten für echte Arbeit.',
      'Explore': 'Entdecken', 'Company': 'Unternehmen',
      'Toggle navigation': 'Menü öffnen', 'Search agents or tasks…': 'Agenten oder Aufgaben suchen…', 'Filter agents': 'Agenten filtern',
      'No agents match your search.': 'Kein Agent passt zu Ihrer Suche.', 'AI agent': 'KI-Agent', 'Specialized AI agent of Andaluz AI.': 'Spezialisierter KI-Agent von Andaluz AI.',
      'Discover Andaluz AI’s AI agents and find the ideal solution for your needs.': 'Entdecken Sie die KI-Agenten von Andaluz AI und finden Sie die ideale Lösung für Ihre Bedürfnisse.', 'Type a keyword for the agent’s function…': 'Geben Sie ein Stichwort zur Funktion des Agenten ein…', 'Find your ideal agent. Type a keyword about the function you need and discover the right agent for you.': 'Finden Sie Ihren idealen Agenten. Geben Sie ein Stichwort zur gewünschten Funktion ein und entdecken Sie den passenden Agenten.', 'Examples:': 'Beispiele:', 'Health': 'Gesundheit', 'Wellbeing': 'Wohlbefinden', 'Prevention': 'Vorbeugung', 'Search agents': 'Agenten suchen', 'Search': 'Suchen',
      'AI agents': 'KI-Agenten', 'Footer': 'Fußzeile', 'Language': 'Sprache'
    },
    it: {
      'Agents': 'Agenti', 'Why Andaluz': 'Perché Andaluz', 'Contact': 'Contatti', 'Privacy': 'Privacy',
      'Talk to an agent': 'Parla con un agente',
      'Knowledge that turns into action.': 'La conoscenza che diventa azione.',
      'Specialized AI agents for accounting, science, research, and legal questions — ready when you need them.':
        'Agenti di IA specializzati in contabilità, scienza, ricerca e questioni legali, pronti quando ne hai bisogno.',
      'Explore agents': 'Esplora gli agenti', 'Contact us': 'Contattaci',
      'All': 'Tutti', 'Accounting': 'Contabilità', 'Science & research': 'Scienza e ricerca', 'Legal': 'Legale',
      'Health & wellness': 'Salute e benessere',
      'Naturopath': 'Naturopata', 'Accountant': 'Contabile', 'Scientist': 'Scienziata', 'Lawyer': 'Avvocata', 'Chemist': 'Chimico',
      'Support with natural and integrative health, prevention and wellness.': 'Supporto per la salute naturale e integrativa, la prevenzione e il benessere.',
      'Talk to the agent': 'Parla con l’agente', 'Coming soon': 'Prossimamente',
      'Support with financial organization, accounting, taxes and financial analysis.': 'Supporto per organizzazione finanziaria, contabilità, tasse e analisi finanziaria.',
      'Support with scientific concepts, analyses and research development.': 'Supporto su concetti scientifici, analisi e sviluppo della ricerca.',
      'Support with legal advice, rights, contracts and regulatory guidance.': 'Supporto per consulenza legale, diritti, contratti e normative.',
      'Support with chemical concepts, formulations, materials and laboratory guidance.': 'Supporto su concetti chimici, formulazioni, materiali e attività di laboratorio.',
      'Intelligent agents for every task': 'Agenti intelligenti per ogni attività',
      'Search and filter the agents below, then start a conversation.': 'Cerca e filtra gli agenti qui sotto, poi inizia una conversazione.',
      'Support with organizing financial information and answering accounting questions.': 'Supporto per organizzare le informazioni finanziarie e rispondere a domande di contabilità.',
      'Support with exploring scientific concepts, structuring questions and developing ideas.': 'Supporto per esplorare concetti scientifici, strutturare domande e sviluppare idee.',
      'Support with understanding chemistry concepts and exploring research questions.': 'Supporto per comprendere concetti di chimica ed esplorare domande di ricerca.',
      'Built for the community': 'Creato per la comunità',
      'Knowledge should be accessible to': 'La conoscenza dovrebbe essere accessibile a', 'everyone.': 'tutti.',
      'Andaluz is built to serve the community. Your support helps us keep our AI agents free and available to everyone.':
        'Andaluz è nato per servire la comunità. Il tuo sostegno ci aiuta a mantenere i nostri agenti di IA gratuiti e disponibili per tutti.',
      'Donate Now': 'Dona ora', 'Help us keep our AI tools free for everyone.': 'Aiutaci a mantenere i nostri strumenti di IA gratuiti per tutti.',
      'Focused agents that turn domain knowledge into clear next steps.': 'Agenti specializzati che trasformano la conoscenza in passi successivi chiari.',
      'Structure complex questions faster': 'Struttura più velocemente le domande complesse',
      'Explore scientific concepts, organize research questions, and develop ideas with an agent built for clarity — not generic chat.':
        'Esplora concetti scientifici, organizza domande di ricerca e sviluppa idee con un agente pensato per la chiarezza, non una chat generica.',
      'Organize legal questions with confidence': 'Organizza le questioni legali con sicurezza',
      'Get support understanding legal concepts and structuring questions about legal matters before you take the next step.':
        'Ricevi supporto per comprendere i concetti legali e strutturare le domande prima di fare il passo successivo.',
      'Knowledge that turns into action — specialized AI agents for real work.': 'La conoscenza che diventa azione: agenti di IA specializzati per il lavoro reale.',
      'Explore': 'Esplora', 'Company': 'Azienda',
      'Toggle navigation': 'Apri menu', 'Search agents or tasks…': 'Cerca agenti o attività…', 'Filter agents': 'Filtra agenti',
      'No agents match your search.': 'Nessun agente corrisponde alla tua ricerca.', 'AI agent': 'Agente IA', 'Specialized AI agent of Andaluz AI.': 'Agente IA specializzato di Andaluz AI.',
      'Discover Andaluz AI’s AI agents and find the ideal solution for your needs.': 'Scopri gli agenti IA di Andaluz AI e trova la soluzione ideale per le tue esigenze.', 'Type a keyword for the agent’s function…': 'Scrivi una parola chiave sulla funzione dell’agente…', 'Find your ideal agent. Type a keyword about the function you need and discover the right agent for you.': 'Trova il tuo agente ideale. Scrivi una parola chiave sulla funzione che ti serve e scopri l’agente giusto per te.', 'Examples:': 'Esempi:', 'Health': 'Salute', 'Wellbeing': 'Benessere', 'Prevention': 'Prevenzione', 'Search agents': 'Cerca agenti', 'Search': 'Cerca',
      'AI agents': 'Agenti di IA', 'Footer': 'Piè di pagina', 'Language': 'Lingua'
    }
  };
  window.AZ_I18N = T;   // used by the agent search (js/page-agents.js): it searches in every site language
  // More page texts: Agents page, the "Suggest an agent" form, Contact and Privacy pages, page titles.
  var MORE = {
    pt: {
      "Andaluz AI – I’m here to solve your problems": "Andaluz AI – Estou aqui para resolver os seus problemas",
      "Our AI Agents – Andaluz AI": "Os nossos agentes de IA – Andaluz AI",
      "Contact — Andaluz AI Agents": "Contacto — Andaluz AI Agents",
      "Privacy — Andaluz AI Agents": "Privacidade — Andaluz AI Agents",
      "Our AI agents": "Os nossos agentes de IA",
      "← Back to home": "← Voltar ao início",
      "Suggest an agent": "Sugerir um agente",
      "What should we build next?": "O que devemos criar a seguir?",
      "Tell us what you need help with. Your idea could inspire our next free AI agent.": "Diga-nos em que precisa de ajuda. A sua ideia pode inspirar o nosso próximo agente de IA gratuito.",
      "Agent name (optional)": "Nome do agente (opcional)",
      "What should this agent help with?": "Em que deve este agente ajudar?",
      "Email (optional)": "Email (opcional)",
      "Only if you would like us to contact you.": "Apenas se quiser que o contactemos.",
      "Send suggestion": "Enviar sugestão",
      "Thank you for helping us build useful tools for everyone.": "Obrigado por nos ajudar a criar ferramentas úteis para todos.",
      "e.g. Travel Planner": "ex.: Planeador de viagens",
      "Describe the task or problem you would like it to solve...": "Descreva a tarefa ou o problema que gostaria que resolvesse...",
      "For updates about your suggestion": "Para receber novidades sobre a sua sugestão",
      "Close": "Fechar",
      "Questions about Andaluz AI Agents? Send us a message.": "Tem perguntas sobre a Andaluz AI Agents? Envie-nos uma mensagem.",
      "Website": "Website",
      "Name": "Nome",
      "Please enter your name.": "Introduza o seu nome.",
      "Email": "Email",
      "Please enter a valid email address.": "Introduza um endereço de email válido.",
      "Subject": "Assunto",
      "Please enter a subject.": "Introduza um assunto.",
      "Message": "Mensagem",
      "Please enter your message.": "Escreva a sua mensagem.",
      "Send message": "Enviar mensagem",
      "Sending…": "A enviar…",
      "Reach us": "Fale connosco",
      "We usually reply within 1–2 business days.": "Normalmente respondemos em 1–2 dias úteis.",
      "Support": "Suporte",
      "Please fix the highlighted fields and try again.": "Corrija os campos assinalados e tente novamente.",
      "Sending your message…": "A enviar a sua mensagem…",
      "Thanks — your message was sent successfully.": "Obrigado — a sua mensagem foi enviada com sucesso.",
      "Something went wrong while sending. Please try again.": "Ocorreu um erro ao enviar. Tente novamente.",
      "Could not reach the server. Check your connection and try again.": "Não foi possível contactar o servidor. Verifique a sua ligação e tente novamente.",
      "Please fill in all fields.": "Preencha todos os campos.",
      "The message is too long. Please shorten it.": "A mensagem é demasiado longa. Encurte-a, por favor.",
      "Too many messages were sent. Please try again later.": "Foram enviadas demasiadas mensagens. Tente novamente mais tarde.",
      "How Andaluz AI Agents collects, uses, and protects your information.": "Como a Andaluz AI Agents recolhe, utiliza e protege as suas informações.",
      "Last updated: November 11, 2026": "Última atualização: 11 de novembro de 2026",
      "Overview": "Visão geral",
      "Andaluz AI Agents (“we”, “us”, or “our”) provides AI-assisted tools for accounting, science, research, and legal workflows. This Privacy Policy explains what information we collect when you use our website and services, how we use it, and the choices you have.": "A Andaluz AI Agents (“nós”) disponibiliza ferramentas assistidas por IA para contabilidade, ciência, investigação e trabalho jurídico. Esta Política de Privacidade explica que informações recolhemos quando utiliza o nosso website e serviços, como as utilizamos e as opções de que dispõe.",
      "Information we collect": "Informações que recolhemos",
      "Account and contact details": "Dados de conta e de contacto",
      "— such as your name, email address, and messages you send through our contact form.": "— como o seu nome, endereço de email e as mensagens que envia através do nosso formulário de contacto.",
      "Usage data": "Dados de utilização",
      "— pages visited, device type, browser, and approximate location derived from IP address.": "— páginas visitadas, tipo de dispositivo, navegador e localização aproximada obtida a partir do endereço IP.",
      "Conversation content": "Conteúdo das conversas",
      "— prompts and responses exchanged with AI agents when you use the product, so we can operate and improve the service.": "— pedidos e respostas trocados com os agentes de IA quando utiliza o produto, para que possamos operar e melhorar o serviço.",
      "Cookies and similar technologies": "Cookies e tecnologias semelhantes",
      "— used for basic site functionality, preferences, and analytics.": "— utilizados para o funcionamento básico do site, preferências e análise.",
      "How we use information": "Como utilizamos as informações",
      "Provide, maintain, and improve Andaluz AI Agents": "Disponibilizar, manter e melhorar a Andaluz AI Agents",
      "Respond to support requests and contact form submissions": "Responder a pedidos de suporte e mensagens do formulário de contacto",
      "Monitor reliability, security, and abuse prevention": "Monitorizar a fiabilidade, a segurança e a prevenção de abusos",
      "Analyze aggregated usage to improve agent quality": "Analisar dados de utilização agregados para melhorar a qualidade dos agentes",
      "Comply with legal obligations": "Cumprir obrigações legais",
      "AI processing": "Processamento por IA",
      "When you interact with an agent, your prompts may be processed by AI systems to generate responses. Do not submit sensitive personal data, confidential client information, or regulated health data unless you have a separate written agreement with us that covers that use.": "Quando interage com um agente, os seus pedidos podem ser processados por sistemas de IA para gerar respostas. Não envie dados pessoais sensíveis, informações confidenciais de clientes ou dados de saúde regulamentados, a menos que tenha connosco um acordo escrito separado que cubra essa utilização.",
      "Demo conversations shown on this website are illustrative and are not stored as live product sessions.": "As conversas de demonstração apresentadas neste website são ilustrativas e não são guardadas como sessões reais do produto.",
      "Sharing": "Partilha de informações",
      "We do not sell your personal information. We may share information with:": "Não vendemos as suas informações pessoais. Podemos partilhar informações com:",
      "Service providers that help us host, operate, secure, or analyze the service": "Prestadores de serviços que nos ajudam a alojar, operar, proteger ou analisar o serviço",
      "Professional advisors when needed for legal or compliance reasons": "Consultores profissionais, quando necessário por motivos legais ou de conformidade",
      "Authorities when required by law or to protect rights and safety": "Autoridades, quando exigido por lei ou para proteger direitos e a segurança",
      "Data retention": "Conservação de dados",
      "We keep information only as long as needed for the purposes described above, including legal, accounting, or security requirements. Contact-form messages are retained for support follow-up and then deleted or anonymized when no longer needed.": "Conservamos as informações apenas durante o tempo necessário para os fins acima descritos, incluindo requisitos legais, contabilísticos ou de segurança. As mensagens do formulário de contacto são conservadas para acompanhamento do suporte e depois eliminadas ou anonimizadas quando deixam de ser necessárias.",
      "Security": "Segurança",
      "We use administrative, technical, and organizational measures designed to protect information. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.": "Utilizamos medidas administrativas, técnicas e organizacionais concebidas para proteger as informações. Nenhum método de transmissão ou armazenamento é totalmente seguro, pelo que não podemos garantir segurança absoluta.",
      "Your choices": "As suas opções",
      "Request access to or correction of personal information we hold about you": "Pedir acesso às informações pessoais que temos sobre si ou a sua correção",
      "Ask us to delete contact or account information where applicable": "Pedir-nos que eliminemos dados de contacto ou de conta, quando aplicável",
      "Opt out of non-essential cookies where controls are available": "Recusar cookies não essenciais quando existirem opções para tal",
      "Depending on where you live, you may have additional rights under local privacy laws.": "Consoante o local onde vive, poderá ter direitos adicionais ao abrigo da legislação local de privacidade.",
      "Children": "Crianças",
      "Our services are not directed to children under 16, and we do not knowingly collect personal information from them.": "Os nossos serviços não se destinam a menores de 16 anos e não recolhemos intencionalmente informações pessoais sobre eles.",
      "Changes": "Alterações",
      "We may update this Privacy Policy from time to time. We will post the updated version on this page and revise the “Last updated” date.": "Podemos atualizar esta Política de Privacidade periodicamente. Publicaremos a versão atualizada nesta página e alteraremos a data da “Última atualização”.",
      "For privacy questions or requests, email": "Para questões ou pedidos relacionados com privacidade, envie um email para",
      "or visit our": "ou visite a nossa",
      "Contact page": "página de Contacto"
    },
    es: {
      "Andaluz AI – I’m here to solve your problems": "Andaluz AI – Estoy aquí para resolver tus problemas",
      "Our AI Agents – Andaluz AI": "Nuestros agentes de IA – Andaluz AI",
      "Contact — Andaluz AI Agents": "Contacto — Andaluz AI Agents",
      "Privacy — Andaluz AI Agents": "Privacidad — Andaluz AI Agents",
      "Our AI agents": "Nuestros agentes de IA",
      "← Back to home": "← Volver al inicio",
      "Suggest an agent": "Sugerir un agente",
      "What should we build next?": "¿Qué deberíamos crear a continuación?",
      "Tell us what you need help with. Your idea could inspire our next free AI agent.": "Cuéntanos con qué necesitas ayuda. Tu idea podría inspirar nuestro próximo agente de IA gratuito.",
      "Agent name (optional)": "Nombre del agente (opcional)",
      "What should this agent help with?": "¿En qué debería ayudar este agente?",
      "Email (optional)": "Correo electrónico (opcional)",
      "Only if you would like us to contact you.": "Solo si quieres que te contactemos.",
      "Send suggestion": "Enviar sugerencia",
      "Thank you for helping us build useful tools for everyone.": "Gracias por ayudarnos a crear herramientas útiles para todos.",
      "e.g. Travel Planner": "p. ej.: Planificador de viajes",
      "Describe the task or problem you would like it to solve...": "Describe la tarea o el problema que te gustaría que resolviera...",
      "For updates about your suggestion": "Para recibir novedades sobre tu sugerencia",
      "Close": "Cerrar",
      "Questions about Andaluz AI Agents? Send us a message.": "¿Tienes preguntas sobre Andaluz AI Agents? Envíanos un mensaje.",
      "Website": "Sitio web",
      "Name": "Nombre",
      "Please enter your name.": "Introduce tu nombre.",
      "Email": "Correo electrónico",
      "Please enter a valid email address.": "Introduce una dirección de correo electrónico válida.",
      "Subject": "Asunto",
      "Please enter a subject.": "Introduce un asunto.",
      "Message": "Mensaje",
      "Please enter your message.": "Escribe tu mensaje.",
      "Send message": "Enviar mensaje",
      "Sending…": "Enviando…",
      "Reach us": "Contáctanos",
      "We usually reply within 1–2 business days.": "Normalmente respondemos en 1–2 días laborables.",
      "Support": "Soporte",
      "Please fix the highlighted fields and try again.": "Corrige los campos marcados e inténtalo de nuevo.",
      "Sending your message…": "Enviando tu mensaje…",
      "Thanks — your message was sent successfully.": "Gracias — tu mensaje se ha enviado correctamente.",
      "Something went wrong while sending. Please try again.": "Algo salió mal al enviar. Inténtalo de nuevo.",
      "Could not reach the server. Check your connection and try again.": "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
      "Please fill in all fields.": "Rellena todos los campos.",
      "The message is too long. Please shorten it.": "El mensaje es demasiado largo. Acórtalo, por favor.",
      "Too many messages were sent. Please try again later.": "Se han enviado demasiados mensajes. Inténtalo más tarde.",
      "How Andaluz AI Agents collects, uses, and protects your information.": "Cómo Andaluz AI Agents recopila, utiliza y protege tu información.",
      "Last updated: November 11, 2026": "Última actualización: 11 de noviembre de 2026",
      "Overview": "Resumen",
      "Andaluz AI Agents (“we”, “us”, or “our”) provides AI-assisted tools for accounting, science, research, and legal workflows. This Privacy Policy explains what information we collect when you use our website and services, how we use it, and the choices you have.": "Andaluz AI Agents (“nosotros”) ofrece herramientas asistidas por IA para contabilidad, ciencia, investigación y trabajo jurídico. Esta Política de Privacidad explica qué información recopilamos cuando utilizas nuestro sitio web y nuestros servicios, cómo la usamos y qué opciones tienes.",
      "Information we collect": "Información que recopilamos",
      "Account and contact details": "Datos de cuenta y de contacto",
      "— such as your name, email address, and messages you send through our contact form.": "— como tu nombre, dirección de correo electrónico y los mensajes que envías a través de nuestro formulario de contacto.",
      "Usage data": "Datos de uso",
      "— pages visited, device type, browser, and approximate location derived from IP address.": "— páginas visitadas, tipo de dispositivo, navegador y ubicación aproximada obtenida a partir de la dirección IP.",
      "Conversation content": "Contenido de las conversaciones",
      "— prompts and responses exchanged with AI agents when you use the product, so we can operate and improve the service.": "— mensajes y respuestas intercambiados con los agentes de IA cuando usas el producto, para que podamos operar y mejorar el servicio.",
      "Cookies and similar technologies": "Cookies y tecnologías similares",
      "— used for basic site functionality, preferences, and analytics.": "— utilizados para el funcionamiento básico del sitio, las preferencias y la analítica.",
      "How we use information": "Cómo utilizamos la información",
      "Provide, maintain, and improve Andaluz AI Agents": "Ofrecer, mantener y mejorar Andaluz AI Agents",
      "Respond to support requests and contact form submissions": "Responder a solicitudes de soporte y mensajes del formulario de contacto",
      "Monitor reliability, security, and abuse prevention": "Supervisar la fiabilidad, la seguridad y la prevención de abusos",
      "Analyze aggregated usage to improve agent quality": "Analizar el uso agregado para mejorar la calidad de los agentes",
      "Comply with legal obligations": "Cumplir con las obligaciones legales",
      "AI processing": "Procesamiento por IA",
      "When you interact with an agent, your prompts may be processed by AI systems to generate responses. Do not submit sensitive personal data, confidential client information, or regulated health data unless you have a separate written agreement with us that covers that use.": "Cuando interactúas con un agente, tus mensajes pueden ser procesados por sistemas de IA para generar respuestas. No envíes datos personales sensibles, información confidencial de clientes ni datos de salud regulados, salvo que tengas con nosotros un acuerdo escrito independiente que cubra ese uso.",
      "Demo conversations shown on this website are illustrative and are not stored as live product sessions.": "Las conversaciones de demostración que aparecen en este sitio web son ilustrativas y no se guardan como sesiones reales del producto.",
      "Sharing": "Compartir información",
      "We do not sell your personal information. We may share information with:": "No vendemos tu información personal. Podemos compartir información con:",
      "Service providers that help us host, operate, secure, or analyze the service": "Proveedores de servicios que nos ayudan a alojar, operar, proteger o analizar el servicio",
      "Professional advisors when needed for legal or compliance reasons": "Asesores profesionales cuando sea necesario por motivos legales o de cumplimiento",
      "Authorities when required by law or to protect rights and safety": "Autoridades cuando lo exija la ley o para proteger derechos y la seguridad",
      "Data retention": "Conservación de datos",
      "We keep information only as long as needed for the purposes described above, including legal, accounting, or security requirements. Contact-form messages are retained for support follow-up and then deleted or anonymized when no longer needed.": "Conservamos la información solo durante el tiempo necesario para los fines descritos anteriormente, incluidos los requisitos legales, contables o de seguridad. Los mensajes del formulario de contacto se conservan para el seguimiento del soporte y después se eliminan o se anonimizan cuando ya no son necesarios.",
      "Security": "Seguridad",
      "We use administrative, technical, and organizational measures designed to protect information. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.": "Utilizamos medidas administrativas, técnicas y organizativas diseñadas para proteger la información. Ningún método de transmisión o almacenamiento es completamente seguro, por lo que no podemos garantizar una seguridad absoluta.",
      "Your choices": "Tus opciones",
      "Request access to or correction of personal information we hold about you": "Solicitar el acceso a la información personal que tenemos sobre ti o su corrección",
      "Ask us to delete contact or account information where applicable": "Pedirnos que eliminemos la información de contacto o de cuenta cuando corresponda",
      "Opt out of non-essential cookies where controls are available": "Rechazar las cookies no esenciales cuando haya controles disponibles",
      "Depending on where you live, you may have additional rights under local privacy laws.": "Según dónde vivas, es posible que tengas derechos adicionales en virtud de las leyes locales de privacidad.",
      "Children": "Menores",
      "Our services are not directed to children under 16, and we do not knowingly collect personal information from them.": "Nuestros servicios no están dirigidos a menores de 16 años y no recopilamos a sabiendas información personal de ellos.",
      "Changes": "Cambios",
      "We may update this Privacy Policy from time to time. We will post the updated version on this page and revise the “Last updated” date.": "Podemos actualizar esta Política de Privacidad periódicamente. Publicaremos la versión actualizada en esta página y modificaremos la fecha de “Última actualización”.",
      "For privacy questions or requests, email": "Para preguntas o solicitudes sobre privacidad, escribe a",
      "or visit our": "o visita nuestra",
      "Contact page": "página de contacto"
    },
    fr: {
      "Andaluz AI – I’m here to solve your problems": "Andaluz AI – Je suis là pour résoudre vos problèmes",
      "Our AI Agents – Andaluz AI": "Nos agents IA – Andaluz AI",
      "Contact — Andaluz AI Agents": "Contact — Andaluz AI Agents",
      "Privacy — Andaluz AI Agents": "Confidentialité — Andaluz AI Agents",
      "Our AI agents": "Nos agents IA",
      "← Back to home": "← Retour à l’accueil",
      "Suggest an agent": "Suggérer un agent",
      "What should we build next?": "Que devrions-nous créer ensuite ?",
      "Tell us what you need help with. Your idea could inspire our next free AI agent.": "Dites-nous pour quoi vous avez besoin d’aide. Votre idée pourrait inspirer notre prochain agent IA gratuit.",
      "Agent name (optional)": "Nom de l’agent (facultatif)",
      "What should this agent help with?": "Pour quoi cet agent devrait-il aider ?",
      "Email (optional)": "E-mail (facultatif)",
      "Only if you would like us to contact you.": "Uniquement si vous souhaitez que nous vous contactions.",
      "Send suggestion": "Envoyer la suggestion",
      "Thank you for helping us build useful tools for everyone.": "Merci de nous aider à créer des outils utiles pour tous.",
      "e.g. Travel Planner": "ex. : Planificateur de voyages",
      "Describe the task or problem you would like it to solve...": "Décrivez la tâche ou le problème que vous aimeriez qu’il résolve...",
      "For updates about your suggestion": "Pour être informé de la suite de votre suggestion",
      "Close": "Fermer",
      "Questions about Andaluz AI Agents? Send us a message.": "Des questions sur Andaluz AI Agents ? Envoyez-nous un message.",
      "Website": "Site web",
      "Name": "Nom",
      "Please enter your name.": "Veuillez saisir votre nom.",
      "Email": "E-mail",
      "Please enter a valid email address.": "Veuillez saisir une adresse e-mail valide.",
      "Subject": "Objet",
      "Please enter a subject.": "Veuillez saisir un objet.",
      "Message": "Message",
      "Please enter your message.": "Veuillez saisir votre message.",
      "Send message": "Envoyer le message",
      "Sending…": "Envoi…",
      "Reach us": "Nous joindre",
      "We usually reply within 1–2 business days.": "Nous répondons généralement sous 1 à 2 jours ouvrés.",
      "Support": "Assistance",
      "Please fix the highlighted fields and try again.": "Veuillez corriger les champs signalés et réessayer.",
      "Sending your message…": "Envoi de votre message…",
      "Thanks — your message was sent successfully.": "Merci — votre message a bien été envoyé.",
      "Something went wrong while sending. Please try again.": "Une erreur est survenue lors de l’envoi. Veuillez réessayer.",
      "Could not reach the server. Check your connection and try again.": "Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.",
      "Please fill in all fields.": "Veuillez remplir tous les champs.",
      "The message is too long. Please shorten it.": "Le message est trop long. Veuillez le raccourcir.",
      "Too many messages were sent. Please try again later.": "Trop de messages ont été envoyés. Veuillez réessayer plus tard.",
      "How Andaluz AI Agents collects, uses, and protects your information.": "Comment Andaluz AI Agents collecte, utilise et protège vos informations.",
      "Last updated: November 11, 2026": "Dernière mise à jour : 11 novembre 2026",
      "Overview": "Aperçu",
      "Andaluz AI Agents (“we”, “us”, or “our”) provides AI-assisted tools for accounting, science, research, and legal workflows. This Privacy Policy explains what information we collect when you use our website and services, how we use it, and the choices you have.": "Andaluz AI Agents (« nous ») fournit des outils assistés par l’IA pour la comptabilité, la science, la recherche et le travail juridique. Cette Politique de confidentialité explique quelles informations nous collectons lorsque vous utilisez notre site web et nos services, comment nous les utilisons et les choix dont vous disposez.",
      "Information we collect": "Informations que nous collectons",
      "Account and contact details": "Coordonnées et informations de compte",
      "— such as your name, email address, and messages you send through our contact form.": "— comme votre nom, votre adresse e-mail et les messages que vous envoyez via notre formulaire de contact.",
      "Usage data": "Données d’utilisation",
      "— pages visited, device type, browser, and approximate location derived from IP address.": "— pages consultées, type d’appareil, navigateur et localisation approximative déduite de l’adresse IP.",
      "Conversation content": "Contenu des conversations",
      "— prompts and responses exchanged with AI agents when you use the product, so we can operate and improve the service.": "— demandes et réponses échangées avec les agents IA lorsque vous utilisez le produit, afin que nous puissions exploiter et améliorer le service.",
      "Cookies and similar technologies": "Cookies et technologies similaires",
      "— used for basic site functionality, preferences, and analytics.": "— utilisés pour le fonctionnement de base du site, les préférences et les statistiques.",
      "How we use information": "Comment nous utilisons les informations",
      "Provide, maintain, and improve Andaluz AI Agents": "Fournir, maintenir et améliorer Andaluz AI Agents",
      "Respond to support requests and contact form submissions": "Répondre aux demandes d’assistance et aux messages du formulaire de contact",
      "Monitor reliability, security, and abuse prevention": "Surveiller la fiabilité, la sécurité et la prévention des abus",
      "Analyze aggregated usage to improve agent quality": "Analyser l’utilisation agrégée pour améliorer la qualité des agents",
      "Comply with legal obligations": "Respecter nos obligations légales",
      "AI processing": "Traitement par l’IA",
      "When you interact with an agent, your prompts may be processed by AI systems to generate responses. Do not submit sensitive personal data, confidential client information, or regulated health data unless you have a separate written agreement with us that covers that use.": "Lorsque vous interagissez avec un agent, vos demandes peuvent être traitées par des systèmes d’IA afin de générer des réponses. N’envoyez pas de données personnelles sensibles, d’informations confidentielles sur vos clients ni de données de santé réglementées, sauf si vous avez conclu avec nous un accord écrit distinct couvrant cet usage.",
      "Demo conversations shown on this website are illustrative and are not stored as live product sessions.": "Les conversations de démonstration affichées sur ce site sont illustratives et ne sont pas enregistrées comme des sessions réelles du produit.",
      "Sharing": "Partage des informations",
      "We do not sell your personal information. We may share information with:": "Nous ne vendons pas vos informations personnelles. Nous pouvons partager des informations avec :",
      "Service providers that help us host, operate, secure, or analyze the service": "Des prestataires qui nous aident à héberger, exploiter, sécuriser ou analyser le service",
      "Professional advisors when needed for legal or compliance reasons": "Des conseillers professionnels lorsque cela est nécessaire pour des raisons juridiques ou de conformité",
      "Authorities when required by law or to protect rights and safety": "Les autorités lorsque la loi l’exige ou pour protéger des droits et la sécurité",
      "Data retention": "Conservation des données",
      "We keep information only as long as needed for the purposes described above, including legal, accounting, or security requirements. Contact-form messages are retained for support follow-up and then deleted or anonymized when no longer needed.": "Nous conservons les informations uniquement aussi longtemps que nécessaire aux fins décrites ci-dessus, y compris pour des exigences légales, comptables ou de sécurité. Les messages du formulaire de contact sont conservés pour le suivi de l’assistance, puis supprimés ou anonymisés lorsqu’ils ne sont plus nécessaires.",
      "Security": "Sécurité",
      "We use administrative, technical, and organizational measures designed to protect information. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.": "Nous mettons en œuvre des mesures administratives, techniques et organisationnelles destinées à protéger les informations. Aucune méthode de transmission ou de stockage n’est totalement sûre ; nous ne pouvons donc pas garantir une sécurité absolue.",
      "Your choices": "Vos choix",
      "Request access to or correction of personal information we hold about you": "Demander l’accès aux informations personnelles que nous détenons à votre sujet ou leur rectification",
      "Ask us to delete contact or account information where applicable": "Nous demander de supprimer vos coordonnées ou informations de compte, le cas échéant",
      "Opt out of non-essential cookies where controls are available": "Refuser les cookies non essentiels lorsque des réglages sont disponibles",
      "Depending on where you live, you may have additional rights under local privacy laws.": "Selon votre lieu de résidence, vous pouvez disposer de droits supplémentaires en vertu des lois locales sur la protection des données.",
      "Children": "Enfants",
      "Our services are not directed to children under 16, and we do not knowingly collect personal information from them.": "Nos services ne s’adressent pas aux enfants de moins de 16 ans et nous ne collectons pas sciemment d’informations personnelles les concernant.",
      "Changes": "Modifications",
      "We may update this Privacy Policy from time to time. We will post the updated version on this page and revise the “Last updated” date.": "Nous pouvons mettre à jour cette Politique de confidentialité de temps à autre. Nous publierons la version mise à jour sur cette page et modifierons la date de « Dernière mise à jour ».",
      "For privacy questions or requests, email": "Pour toute question ou demande relative à la confidentialité, écrivez à",
      "or visit our": "ou consultez notre",
      "Contact page": "page Contact"
    },
    de: {
      "Andaluz AI – I’m here to solve your problems": "Andaluz AI – Ich bin hier, um Ihre Probleme zu lösen",
      "Our AI Agents – Andaluz AI": "Unsere KI-Agenten – Andaluz AI",
      "Contact — Andaluz AI Agents": "Kontakt — Andaluz AI Agents",
      "Privacy — Andaluz AI Agents": "Datenschutz — Andaluz AI Agents",
      "Our AI agents": "Unsere KI-Agenten",
      "← Back to home": "← Zurück zur Startseite",
      "Suggest an agent": "Agenten vorschlagen",
      "What should we build next?": "Was sollen wir als Nächstes entwickeln?",
      "Tell us what you need help with. Your idea could inspire our next free AI agent.": "Sagen Sie uns, wobei Sie Hilfe brauchen. Ihre Idee könnte unseren nächsten kostenlosen KI-Agenten inspirieren.",
      "Agent name (optional)": "Name des Agenten (optional)",
      "What should this agent help with?": "Wobei soll dieser Agent helfen?",
      "Email (optional)": "E-Mail (optional)",
      "Only if you would like us to contact you.": "Nur wenn wir Sie kontaktieren sollen.",
      "Send suggestion": "Vorschlag senden",
      "Thank you for helping us build useful tools for everyone.": "Danke, dass Sie uns helfen, nützliche Werkzeuge für alle zu entwickeln.",
      "e.g. Travel Planner": "z. B. Reiseplaner",
      "Describe the task or problem you would like it to solve...": "Beschreiben Sie die Aufgabe oder das Problem, das er lösen soll...",
      "For updates about your suggestion": "Für Neuigkeiten zu Ihrem Vorschlag",
      "Close": "Schließen",
      "Questions about Andaluz AI Agents? Send us a message.": "Fragen zu Andaluz AI Agents? Schreiben Sie uns eine Nachricht.",
      "Website": "Website",
      "Name": "Name",
      "Please enter your name.": "Bitte geben Sie Ihren Namen ein.",
      "Email": "E-Mail",
      "Please enter a valid email address.": "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
      "Subject": "Betreff",
      "Please enter a subject.": "Bitte geben Sie einen Betreff ein.",
      "Message": "Nachricht",
      "Please enter your message.": "Bitte geben Sie Ihre Nachricht ein.",
      "Send message": "Nachricht senden",
      "Sending…": "Wird gesendet…",
      "Reach us": "So erreichen Sie uns",
      "We usually reply within 1–2 business days.": "Wir antworten in der Regel innerhalb von 1–2 Werktagen.",
      "Support": "Support",
      "Please fix the highlighted fields and try again.": "Bitte korrigieren Sie die markierten Felder und versuchen Sie es erneut.",
      "Sending your message…": "Ihre Nachricht wird gesendet…",
      "Thanks — your message was sent successfully.": "Danke — Ihre Nachricht wurde erfolgreich gesendet.",
      "Something went wrong while sending. Please try again.": "Beim Senden ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.",
      "Could not reach the server. Check your connection and try again.": "Der Server ist nicht erreichbar. Bitte prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
      "Please fill in all fields.": "Bitte füllen Sie alle Felder aus.",
      "The message is too long. Please shorten it.": "Die Nachricht ist zu lang. Bitte kürzen Sie sie.",
      "Too many messages were sent. Please try again later.": "Es wurden zu viele Nachrichten gesendet. Bitte versuchen Sie es später erneut.",
      "How Andaluz AI Agents collects, uses, and protects your information.": "Wie Andaluz AI Agents Ihre Daten erhebt, verwendet und schützt.",
      "Last updated: November 11, 2026": "Zuletzt aktualisiert: 11. November 2026",
      "Overview": "Überblick",
      "Andaluz AI Agents (“we”, “us”, or “our”) provides AI-assisted tools for accounting, science, research, and legal workflows. This Privacy Policy explains what information we collect when you use our website and services, how we use it, and the choices you have.": "Andaluz AI Agents („wir“) bietet KI-gestützte Werkzeuge für Buchhaltung, Wissenschaft, Forschung und juristische Arbeit. Diese Datenschutzerklärung erläutert, welche Daten wir erheben, wenn Sie unsere Website und Dienste nutzen, wie wir sie verwenden und welche Wahlmöglichkeiten Sie haben.",
      "Information we collect": "Welche Daten wir erheben",
      "Account and contact details": "Konto- und Kontaktdaten",
      "— such as your name, email address, and messages you send through our contact form.": "— etwa Ihr Name, Ihre E-Mail-Adresse und Nachrichten, die Sie über unser Kontaktformular senden.",
      "Usage data": "Nutzungsdaten",
      "— pages visited, device type, browser, and approximate location derived from IP address.": "— besuchte Seiten, Gerätetyp, Browser und ungefährer Standort anhand der IP-Adresse.",
      "Conversation content": "Gesprächsinhalte",
      "— prompts and responses exchanged with AI agents when you use the product, so we can operate and improve the service.": "— Eingaben und Antworten, die Sie bei der Nutzung mit den KI-Agenten austauschen, damit wir den Dienst betreiben und verbessern können.",
      "Cookies and similar technologies": "Cookies und ähnliche Technologien",
      "— used for basic site functionality, preferences, and analytics.": "— für grundlegende Funktionen der Website, Einstellungen und Analysen.",
      "How we use information": "Wie wir die Daten verwenden",
      "Provide, maintain, and improve Andaluz AI Agents": "Andaluz AI Agents bereitstellen, betreiben und verbessern",
      "Respond to support requests and contact form submissions": "Support-Anfragen und Nachrichten über das Kontaktformular beantworten",
      "Monitor reliability, security, and abuse prevention": "Zuverlässigkeit, Sicherheit und Missbrauchsschutz überwachen",
      "Analyze aggregated usage to improve agent quality": "Aggregierte Nutzung analysieren, um die Qualität der Agenten zu verbessern",
      "Comply with legal obligations": "Gesetzliche Pflichten erfüllen",
      "AI processing": "KI-Verarbeitung",
      "When you interact with an agent, your prompts may be processed by AI systems to generate responses. Do not submit sensitive personal data, confidential client information, or regulated health data unless you have a separate written agreement with us that covers that use.": "Wenn Sie mit einem Agenten interagieren, können Ihre Eingaben von KI-Systemen verarbeitet werden, um Antworten zu erzeugen. Übermitteln Sie keine sensiblen personenbezogenen Daten, vertraulichen Kundeninformationen oder regulierten Gesundheitsdaten, es sei denn, Sie haben mit uns eine gesonderte schriftliche Vereinbarung, die diese Nutzung abdeckt.",
      "Demo conversations shown on this website are illustrative and are not stored as live product sessions.": "Die auf dieser Website gezeigten Demo-Gespräche dienen der Veranschaulichung und werden nicht als echte Produktsitzungen gespeichert.",
      "Sharing": "Weitergabe von Daten",
      "We do not sell your personal information. We may share information with:": "Wir verkaufen Ihre personenbezogenen Daten nicht. Wir können Daten weitergeben an:",
      "Service providers that help us host, operate, secure, or analyze the service": "Dienstleister, die uns beim Hosten, Betreiben, Absichern oder Analysieren des Dienstes unterstützen",
      "Professional advisors when needed for legal or compliance reasons": "Professionelle Berater, wenn dies aus rechtlichen oder Compliance-Gründen erforderlich ist",
      "Authorities when required by law or to protect rights and safety": "Behörden, wenn dies gesetzlich vorgeschrieben ist oder zum Schutz von Rechten und Sicherheit",
      "Data retention": "Speicherdauer",
      "We keep information only as long as needed for the purposes described above, including legal, accounting, or security requirements. Contact-form messages are retained for support follow-up and then deleted or anonymized when no longer needed.": "Wir speichern Daten nur so lange, wie es für die oben beschriebenen Zwecke erforderlich ist, einschließlich rechtlicher, buchhalterischer oder sicherheitsbezogener Anforderungen. Nachrichten über das Kontaktformular werden für die Bearbeitung von Support-Anfragen aufbewahrt und anschließend gelöscht oder anonymisiert, wenn sie nicht mehr benötigt werden.",
      "Security": "Sicherheit",
      "We use administrative, technical, and organizational measures designed to protect information. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.": "Wir setzen administrative, technische und organisatorische Maßnahmen zum Schutz der Daten ein. Keine Übertragungs- oder Speichermethode ist vollständig sicher, daher können wir keine absolute Sicherheit garantieren.",
      "Your choices": "Ihre Wahlmöglichkeiten",
      "Request access to or correction of personal information we hold about you": "Auskunft über die bei uns gespeicherten personenbezogenen Daten oder deren Berichtigung verlangen",
      "Ask us to delete contact or account information where applicable": "Die Löschung von Kontakt- oder Kontodaten verlangen, soweit zutreffend",
      "Opt out of non-essential cookies where controls are available": "Nicht notwendige Cookies ablehnen, sofern Einstellungen verfügbar sind",
      "Depending on where you live, you may have additional rights under local privacy laws.": "Je nach Wohnort haben Sie möglicherweise zusätzliche Rechte nach den örtlichen Datenschutzgesetzen.",
      "Children": "Kinder",
      "Our services are not directed to children under 16, and we do not knowingly collect personal information from them.": "Unsere Dienste richten sich nicht an Kinder unter 16 Jahren, und wir erheben wissentlich keine personenbezogenen Daten von ihnen.",
      "Changes": "Änderungen",
      "We may update this Privacy Policy from time to time. We will post the updated version on this page and revise the “Last updated” date.": "Wir können diese Datenschutzerklärung von Zeit zu Zeit aktualisieren. Die aktualisierte Fassung veröffentlichen wir auf dieser Seite und passen das Datum „Zuletzt aktualisiert“ an.",
      "For privacy questions or requests, email": "Bei Fragen oder Anliegen zum Datenschutz schreiben Sie an",
      "or visit our": "oder besuchen Sie unsere",
      "Contact page": "Kontaktseite"
    },
    it: {
      "Andaluz AI – I’m here to solve your problems": "Andaluz AI – Sono qui per risolvere i tuoi problemi",
      "Our AI Agents – Andaluz AI": "I nostri agenti IA – Andaluz AI",
      "Contact — Andaluz AI Agents": "Contatti — Andaluz AI Agents",
      "Privacy — Andaluz AI Agents": "Privacy — Andaluz AI Agents",
      "Our AI agents": "I nostri agenti IA",
      "← Back to home": "← Torna alla home",
      "Suggest an agent": "Suggerisci un agente",
      "What should we build next?": "Cosa dovremmo creare adesso?",
      "Tell us what you need help with. Your idea could inspire our next free AI agent.": "Dicci in cosa ti serve aiuto. La tua idea potrebbe ispirare il nostro prossimo agente IA gratuito.",
      "Agent name (optional)": "Nome dell’agente (facoltativo)",
      "What should this agent help with?": "In cosa dovrebbe aiutare questo agente?",
      "Email (optional)": "Email (facoltativa)",
      "Only if you would like us to contact you.": "Solo se desideri essere contattato.",
      "Send suggestion": "Invia suggerimento",
      "Thank you for helping us build useful tools for everyone.": "Grazie per aiutarci a creare strumenti utili per tutti.",
      "e.g. Travel Planner": "es. Pianificatore di viaggi",
      "Describe the task or problem you would like it to solve...": "Descrivi l’attività o il problema che vorresti risolvesse...",
      "For updates about your suggestion": "Per ricevere aggiornamenti sul tuo suggerimento",
      "Close": "Chiudi",
      "Questions about Andaluz AI Agents? Send us a message.": "Domande su Andaluz AI Agents? Inviaci un messaggio.",
      "Website": "Sito web",
      "Name": "Nome",
      "Please enter your name.": "Inserisci il tuo nome.",
      "Email": "Email",
      "Please enter a valid email address.": "Inserisci un indirizzo email valido.",
      "Subject": "Oggetto",
      "Please enter a subject.": "Inserisci un oggetto.",
      "Message": "Messaggio",
      "Please enter your message.": "Scrivi il tuo messaggio.",
      "Send message": "Invia messaggio",
      "Sending…": "Invio in corso…",
      "Reach us": "Contattaci",
      "We usually reply within 1–2 business days.": "Di solito rispondiamo entro 1–2 giorni lavorativi.",
      "Support": "Assistenza",
      "Please fix the highlighted fields and try again.": "Correggi i campi evidenziati e riprova.",
      "Sending your message…": "Invio del messaggio in corso…",
      "Thanks — your message was sent successfully.": "Grazie — il tuo messaggio è stato inviato.",
      "Something went wrong while sending. Please try again.": "Si è verificato un errore durante l’invio. Riprova.",
      "Could not reach the server. Check your connection and try again.": "Impossibile raggiungere il server. Controlla la connessione e riprova.",
      "Please fill in all fields.": "Compila tutti i campi.",
      "The message is too long. Please shorten it.": "Il messaggio è troppo lungo. Accorcialo, per favore.",
      "Too many messages were sent. Please try again later.": "Sono stati inviati troppi messaggi. Riprova più tardi.",
      "How Andaluz AI Agents collects, uses, and protects your information.": "Come Andaluz AI Agents raccoglie, utilizza e protegge le tue informazioni.",
      "Last updated: November 11, 2026": "Ultimo aggiornamento: 11 novembre 2026",
      "Overview": "Panoramica",
      "Andaluz AI Agents (“we”, “us”, or “our”) provides AI-assisted tools for accounting, science, research, and legal workflows. This Privacy Policy explains what information we collect when you use our website and services, how we use it, and the choices you have.": "Andaluz AI Agents (“noi”) offre strumenti assistiti dall’IA per contabilità, scienza, ricerca e attività legali. La presente Informativa sulla privacy spiega quali informazioni raccogliamo quando utilizzi il nostro sito web e i nostri servizi, come le utilizziamo e quali scelte hai a disposizione.",
      "Information we collect": "Informazioni che raccogliamo",
      "Account and contact details": "Dati dell’account e di contatto",
      "— such as your name, email address, and messages you send through our contact form.": "— come il tuo nome, l’indirizzo email e i messaggi che invii tramite il nostro modulo di contatto.",
      "Usage data": "Dati di utilizzo",
      "— pages visited, device type, browser, and approximate location derived from IP address.": "— pagine visitate, tipo di dispositivo, browser e posizione approssimativa ricavata dall’indirizzo IP.",
      "Conversation content": "Contenuto delle conversazioni",
      "— prompts and responses exchanged with AI agents when you use the product, so we can operate and improve the service.": "— richieste e risposte scambiate con gli agenti IA quando utilizzi il prodotto, così da poter gestire e migliorare il servizio.",
      "Cookies and similar technologies": "Cookie e tecnologie simili",
      "— used for basic site functionality, preferences, and analytics.": "— utilizzati per le funzionalità di base del sito, le preferenze e le statistiche.",
      "How we use information": "Come utilizziamo le informazioni",
      "Provide, maintain, and improve Andaluz AI Agents": "Fornire, mantenere e migliorare Andaluz AI Agents",
      "Respond to support requests and contact form submissions": "Rispondere alle richieste di assistenza e ai messaggi del modulo di contatto",
      "Monitor reliability, security, and abuse prevention": "Monitorare affidabilità, sicurezza e prevenzione degli abusi",
      "Analyze aggregated usage to improve agent quality": "Analizzare l’utilizzo aggregato per migliorare la qualità degli agenti",
      "Comply with legal obligations": "Adempiere agli obblighi di legge",
      "AI processing": "Elaborazione tramite IA",
      "When you interact with an agent, your prompts may be processed by AI systems to generate responses. Do not submit sensitive personal data, confidential client information, or regulated health data unless you have a separate written agreement with us that covers that use.": "Quando interagisci con un agente, le tue richieste possono essere elaborate da sistemi di IA per generare risposte. Non inviare dati personali sensibili, informazioni riservate dei clienti o dati sanitari regolamentati, a meno che tu non abbia con noi un accordo scritto separato che copra tale utilizzo.",
      "Demo conversations shown on this website are illustrative and are not stored as live product sessions.": "Le conversazioni dimostrative mostrate su questo sito sono illustrative e non vengono salvate come sessioni reali del prodotto.",
      "Sharing": "Condivisione delle informazioni",
      "We do not sell your personal information. We may share information with:": "Non vendiamo le tue informazioni personali. Possiamo condividere informazioni con:",
      "Service providers that help us host, operate, secure, or analyze the service": "Fornitori di servizi che ci aiutano a ospitare, gestire, proteggere o analizzare il servizio",
      "Professional advisors when needed for legal or compliance reasons": "Consulenti professionali, quando necessario per motivi legali o di conformità",
      "Authorities when required by law or to protect rights and safety": "Autorità, quando richiesto dalla legge o per tutelare diritti e sicurezza",
      "Data retention": "Conservazione dei dati",
      "We keep information only as long as needed for the purposes described above, including legal, accounting, or security requirements. Contact-form messages are retained for support follow-up and then deleted or anonymized when no longer needed.": "Conserviamo le informazioni solo per il tempo necessario alle finalità sopra descritte, compresi gli obblighi legali, contabili o di sicurezza. I messaggi del modulo di contatto vengono conservati per il seguito dell’assistenza e poi eliminati o resi anonimi quando non sono più necessari.",
      "Security": "Sicurezza",
      "We use administrative, technical, and organizational measures designed to protect information. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.": "Adottiamo misure amministrative, tecniche e organizzative pensate per proteggere le informazioni. Nessun metodo di trasmissione o archiviazione è completamente sicuro, pertanto non possiamo garantire una sicurezza assoluta.",
      "Your choices": "Le tue scelte",
      "Request access to or correction of personal information we hold about you": "Richiedere l’accesso alle informazioni personali che conserviamo su di te o la loro rettifica",
      "Ask us to delete contact or account information where applicable": "Chiederci di eliminare i dati di contatto o dell’account, ove applicabile",
      "Opt out of non-essential cookies where controls are available": "Rifiutare i cookie non essenziali quando sono disponibili controlli",
      "Depending on where you live, you may have additional rights under local privacy laws.": "A seconda di dove vivi, potresti avere ulteriori diritti ai sensi delle leggi locali sulla privacy.",
      "Children": "Minori",
      "Our services are not directed to children under 16, and we do not knowingly collect personal information from them.": "I nostri servizi non sono rivolti a minori di 16 anni e non raccogliamo consapevolmente informazioni personali che li riguardano.",
      "Changes": "Modifiche",
      "We may update this Privacy Policy from time to time. We will post the updated version on this page and revise the “Last updated” date.": "Potremmo aggiornare periodicamente la presente Informativa sulla privacy. Pubblicheremo la versione aggiornata in questa pagina e modificheremo la data di “Ultimo aggiornamento”.",
      "For privacy questions or requests, email": "Per domande o richieste sulla privacy, scrivi a",
      "or visit our": "oppure visita la nostra",
      "Contact page": "pagina Contatti"
    }
  };
  Object.keys(MORE).forEach(function (l) { for (var k in MORE[l]) T[l][k] = MORE[l][k]; });

  var NAMES = { en: 'English', pt: 'Português', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano' };

  var root = document.documentElement;
  function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  // A language picked in the menu lasts for this visit only; every new visit follows the visitor's IP country again.
  function sget(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }
  try { window.localStorage.removeItem('az_lang'); } catch (e) {}   // older versions kept the pick forever
  function set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function browserLang() {
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < list.length; i++) { var l = String(list[i] || '').slice(0, 2).toLowerCase(); if (SUPPORTED[l]) return l; }
    return '';
  }
  function fromCountry(cc) {
    cc = String(cc || '').toUpperCase();
    if (MULTI[cc]) return browserLang() || COUNTRY[cc] || 'en';
    return COUNTRY[cc] || 'en';
  }

  // Language known right away: the visitor's own choice, else the country found on an earlier visit (7 days).
  var chosen = sget('az_lang'), geo = null, known = '';
  try { geo = JSON.parse(get('az_geo') || 'null'); } catch (e) {}
  if (SUPPORTED[chosen]) known = chosen;
  else if (geo && geo.c && Date.now() - geo.t < 7 * 864e5) known = fromCountry(geo.c);
  window.AZ_LANG = known || browserLang() || 'en';   // the chat's first greeting follows the page language

  // Avoid a flash of English while the translation is applied.
  var css = document.createElement('style');
  css.textContent = 'html.az-i18n-wait body{opacity:0}body{transition:opacity .15s ease}' +
    '.az-lang{position:relative;display:inline-flex;align-items:center}' +
    '.az-lang select{appearance:none;-webkit-appearance:none;border:1.5px solid #D8E2DC;border-radius:999px;background:#fff url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%230B1A45%27 stroke-width=%271.8%27%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%279%27/%3E%3Cpath d=%27M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18%27/%3E%3C/svg%3E") no-repeat 10px center/16px;' +
    'padding:6px 12px 6px 32px;font:600 .85rem/1.2 inherit;color:#0B1A45;cursor:pointer}' +
    '.az-lang select:focus{outline:2px solid #00C853;outline-offset:2px}';
  (document.head || root).appendChild(css);
  var revealed = false;
  function reveal() { if (!revealed) { revealed = true; root.classList.remove('az-i18n-wait'); } }
  if (known !== 'en') { root.classList.add('az-i18n-wait'); setTimeout(reveal, 1400); }

  var orig = typeof WeakMap === 'function' ? new WeakMap() : null;
  // The chat translates itself (js/main.js); its "Suggest an agent" form is translated here.
  function inChat(el) { return el.closest('#chat,#chatBubble') && !el.closest('#chatSuggest'); }
  function skip(el) { return !el || (el.closest && (el.closest('script,style,.az-lang') || inChat(el))); }
  function apply(l) {
    if (!SUPPORTED[l]) l = 'en';
    window.AZ_LANG = l;
    root.setAttribute('lang', l);
    var dict = T[l] || {};
    if (!root.hasAttribute('data-az-title')) root.setAttribute('data-az-title', document.title);   // the browser tab title too
    var t0 = root.getAttribute('data-az-title'); document.title = l === 'en' ? t0 : (dict[t0] || t0);
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false), n, nodes = [];
    while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      if (!orig || skip(node.parentElement)) return;
      var en = orig.has(node) ? orig.get(node) : node.nodeValue;
      var key = en.replace(/\s+/g, ' ').trim();
      if (!key || !(key in T.pt)) return;
      if (!orig.has(node)) orig.set(node, en);
      var tx = l === 'en' ? key : dict[key];
      if (tx == null) return;
      node.nodeValue = en.match(/^\s*/)[0] + tx + en.match(/\s*$/)[0];
    });
    var els = document.querySelectorAll('[placeholder],[aria-label]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (inChat(el)) continue;
      ['placeholder', 'aria-label'].forEach(function (a) {
        var v = el.getAttribute(a); if (v == null) return;
        var en = el.getAttribute('data-az-' + a) || v.trim();
        if (!(en in T.pt)) return;
        el.setAttribute('data-az-' + a, en);
        el.setAttribute(a, l === 'en' ? en : (dict[en] || en));
      });
    }
    var sel = document.querySelectorAll('.az-lang select');
    for (var j = 0; j < sel.length; j++) sel[j].value = l;
    reveal();
    try { document.dispatchEvent(new CustomEvent('az:lang', { detail: { lang: l } })); } catch (e) {}   // the chat follows
  }

  window.AZ_applyLang = apply;
  // Translate one English message (e.g. the contact form's status messages) into the page language.
  window.AZ_t = function (s) { var l = window.AZ_LANG; return l === 'en' || !T[l] ? s : (T[l][s] || s); };   // re-translates cards added later (js/page-agents.js)

  // Language picker in the header (mobile: next to the menu button; desktop: in the menu bar).
  function addPicker() {
    function make(short) {
      var box = document.createElement('div'), s = document.createElement('select');
      box.className = 'az-lang';
      s.setAttribute('aria-label', 'Language');
      s.setAttribute('data-az-aria-label', 'Language');
      Object.keys(NAMES).forEach(function (k) {
        var o = document.createElement('option'); o.value = k; o.textContent = short ? k.toUpperCase() : k.toUpperCase() + ' · ' + NAMES[k]; o.title = NAMES[k]; s.appendChild(o);
      });
      s.addEventListener('change', function () { sset('az_lang', s.value); apply(s.value); });
      box.appendChild(s);
      return box;
    }
    var toggler = document.querySelector('.site-header .navbar-toggler');
    if (toggler) { var m = make(true); m.className += ' d-lg-none ms-auto me-2'; toggler.parentNode.insertBefore(m, toggler); }
    var cta = document.getElementById('headerChatCta');
    var li = cta && cta.closest('li');
    if (li) { var d = document.createElement('li'); d.className = 'nav-item d-none d-lg-block ms-lg-2'; d.appendChild(make()); li.parentNode.insertBefore(d, li); }
  }

  function start() {
    addPicker();
    if (SUPPORTED[chosen]) { apply(chosen); return; }   // picked in the menu during this visit
    var settled = false;
    if (known) { settled = true; apply(known); }       // country from an earlier visit: shown at once, then checked again
    var fallback = function () { if (!settled) { settled = true; apply(browserLang() || 'en'); } };
    var timer = setTimeout(fallback, 1200);
    fetch('api/geo.php', { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        clearTimeout(timer);
        var cc = j && /^[A-Z]{2}$/.test(j.country || '') ? j.country : '';
        if (cc) set('az_geo', JSON.stringify({ c: cc, t: Date.now() }));
        var l = cc ? fromCountry(cc) : (browserLang() || 'en');
        if (!settled) { settled = true; apply(l); }
        else if (cc && l !== window.AZ_LANG && !SUPPORTED[sget('az_lang')]) apply(l);
      })
      .catch(fallback);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
