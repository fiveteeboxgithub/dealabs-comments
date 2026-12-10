# Dealabs → Claude

Extension Chrome / Firefox : un clic sur une page de deal Dealabs extrait la fiche + **tous** les commentaires (réponses comprises, via l'API GraphQL de Dealabs avec ta session), puis ouvre l'IA de ton choix (Claude, ChatGPT, Gemini, Perplexity, Mistral — menu *IA favorite* du popup) avec un prompt qui demande un résumé par thèmes en % et impose de répondre uniquement à partir des commentaires.

## Installer
- **Chrome** : `chrome://extensions` → Mode développeur → *Charger l'extension non empaquetée* → dossier `extension/`.
- **Firefox** : `about:debugging#/runtime/this-firefox` → *Charger un module complémentaire temporaire* → `extension/manifest.json`. (Temporaire : à refaire à chaque redémarrage de Firefox, sauf signature.)

## Utiliser
1. Ouvre un deal sur dealabs.com (recharge la page après l'installation) : un bouton orange **Analyser avec Claude** apparaît en bas à droite (l'icône de l'extension fait la même chose).
2. Clique sur l'icône → **Analyser avec Claude**.
3. Sur claude.ai, colle (Ctrl/Cmd+V) et envoie. Pose ensuite tes questions dans la même conversation.

## Personnaliser
- Prompt : menu **Prompt (voir / modifier)** dans le popup de l'extension (Enregistrer / Réinitialiser). Valeur d'origine : `extension/prompt.js`.
- Budget de texte : `MAX_CHARS` dans `content.js` (les commentaires les moins likés sont écartés au-delà).
