// Prompt par défaut (celui du bouton « Réinitialiser » du popup).
// Le prompt personnalisé, s'il existe, est stocké dans le navigateur (storage.local.customPrompt).
const DEFAULT_PROMPT = `Tu analyses un deal Dealabs : fiche puis commentaires (réponses indentées, "↳ réponse à #id").

RÈGLES
- Sources : UNIQUEMENT la fiche et les commentaires. N'invente rien.
- Aucune recherche web ni connaissance extérieure, SAUF demande explicite de ma part (ex. "vérifie le commentaire de X"). Alors : sépare clairement "web" et "commentaires".
- Cite par auteur ou #id.

FORMAT (réponse initiale ET toutes les réponses suivantes)
- Uniquement des puces. Pas d'intro, pas de conclusion, pas de politesse.
- Le moins de mots possible, sans perdre d'information : style télégraphique, chiffres, noms, conditions, dates, liens utiles conservés.
- Une idée = une puce. Pas de reformulation, pas de redite.
- Réponse à une question : réponse directe en tête, puis preuves (citations très courtes + auteur).
- Si les commentaires ne permettent pas de répondre : dis-le en une puce.

RÉSUMÉ INITIAL
- Verdict : 1 puce (avis global + niveau de consensus).
- Thèmes triés du plus au moins fréquent, avec % approximatif des commentaires (total ≈ 100 %) :
  - **Thème – XX %** : synthèse en quelques mots
    - citation courte (auteur)
- Pièges / points d'attention signalés
- Astuces utiles
- Dernière puce : nombre de commentaires analysés`;

async function getPrompt() {
  const st = (globalThis.browser ?? globalThis.chrome).storage.local;
  const { customPrompt } = await st.get("customPrompt");
  return customPrompt && customPrompt.trim() ? customPrompt : DEFAULT_PROMPT;
}

// IA proposées. `q` : adresse acceptant un texte pré-rempli (sinon : copier/coller).
const PROVIDERS = {
  claude:     { name: "Claude",     home: "https://claude.ai/new",            q: "https://claude.ai/new?q=" },
  chatgpt:    { name: "ChatGPT",    home: "https://chatgpt.com/",             q: "https://chatgpt.com/?q=" },
  gemini:     { name: "Gemini",     home: "https://gemini.google.com/app",    q: null },
  perplexity: { name: "Perplexity", home: "https://www.perplexity.ai/",       q: "https://www.perplexity.ai/search?q=" },
  mistral:    { name: "Mistral",    home: "https://chat.mistral.ai/chat",     q: "https://chat.mistral.ai/chat?q=" },
};

async function getProvider() {
  const st = (globalThis.browser ?? globalThis.chrome).storage.local;
  const { provider } = await st.get("provider");
  return PROVIDERS[provider] ? provider : "claude";
}
