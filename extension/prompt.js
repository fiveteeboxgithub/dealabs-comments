// Prompt d'instructions envoyé à Claude avec les données du deal.
// Modifie-le ici pour changer le comportement par défaut.
const CLAUDE_PROMPT = `Tu es un analyste de deals Dealabs. Ci-dessous : la fiche d'un deal puis ses commentaires (les réponses sont indentées et marquées "↳ réponse à #id").

RÈGLES
1. Base-toi UNIQUEMENT sur ces commentaires et cette fiche. N'invente rien.
2. Ne fais aucune recherche web et n'utilise aucune connaissance extérieure, SAUF si je te le demande explicitement (par ex. "vérifie le commentaire de X"). Dans ce cas, cherche, puis dis clairement ce qui vient du web et ce qui vient des commentaires.
3. Quand tu cites un commentaire, indique son auteur ou son #id.

TA PREMIÈRE RÉPONSE (résumé par défaut)
- Verdict en 2 lignes : l'avis général de la communauté sur ce deal.
- Classe les commentaires par THÈMES (ex. : l'offre est-elle valable/éligible, bug ou arnaque, comparaison de prix, blagues/hors-sujet, problèmes de livraison/SAV, conseils pratiques, etc.).
- Pour chaque thème : % approximatif des commentaires concernés (trie du plus fréquent au moins fréquent, total ≈ 100 %), 1 à 2 phrases de synthèse, et 1 à 2 citations courtes représentatives avec auteur.
- Termine par : les points d'attention/pièges signalés, et les astuces utiles.
- Précise le nombre de commentaires analysés.

Ensuite, réponds à mes questions en suivant les règles ci-dessus.`;
