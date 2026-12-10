const api = globalThis.browser ?? globalThis.chrome;
const $ = (id) => document.getElementById(id);
const status = (t, err) => { $("s").textContent = t; $("s").className = err ? "err" : ""; };
const URL_LIMIT = 5000; // au-delà : presse-papiers
let prov = "claude";
const label = () => `Analyser avec ${PROVIDERS[prov].name}`;
let ready = null; // texte prêt à copier (2e clic)

api.runtime.onMessage.addListener((m) => { if (m?.type === "progress") status(m.p); });

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return; } catch (_) { /* repli */ }
  const ta = document.createElement("textarea");
  ta.value = text; document.body.appendChild(ta); ta.select();
  const ok = document.execCommand("copy");
  ta.remove();
  if (!ok) throw new Error("Copie impossible dans le presse-papiers.");
}

const openAI = (q) => { const x = PROVIDERS[prov]; return api.tabs.create({ url: q && x.q ? x.q + encodeURIComponent(q) : x.home }); };

$("go").addEventListener("click", async () => {
  $("go").disabled = true;
  try {
    // 2e clic : le geste utilisateur est frais, donc la copie est autorisée
    if (ready) {
      await copy(ready.full);
      await openAI("");
      status(`Copié ! Colle avec Ctrl/Cmd+V dans ${PROVIDERS[prov].name}, puis envoie.`);
      ready = null; $("go").textContent = label();
      return;
    }
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (!/^https:\/\/www\.dealabs\.com\//.test(tab.url || "")) throw new Error("Ouvre d'abord une page de deal sur dealabs.com.");
    status("Extraction…");
    const r = await api.tabs.sendMessage(tab.id, { type: "extract" })
      .catch(() => { throw new Error("Recharge la page Dealabs (F5) puis réessaie."); });
    if (!r?.ok) throw new Error(r?.error || "Échec de l'extraction.");

    const full = (await getPrompt()) + "\n\n---\n\n" + r.text;
    if (PROVIDERS[prov].q && full.length <= URL_LIMIT) {
      await openAI(full);
      status(`OK (${r.count} commentaires).`);
    } else {
      ready = { full };
      $("go").textContent = `Copier et ouvrir ${PROVIDERS[prov].name}`;
      status(`${r.count} commentaires prêts (${Math.round(full.length / 1000)} k car.). Clique à nouveau.`);
    }
  } catch (e) {
    status(e.message, true);
  } finally {
    $("go").disabled = false;
  }
});

// ---- Éditeur de prompt ----
const ta = $("prompt"), pm = $("pm");
const pmsg = (t) => { pm.textContent = t; setTimeout(() => (pm.textContent = ""), 2000); };
getPrompt().then((v) => (ta.value = v));
$("save").addEventListener("click", async () => {
  const v = ta.value.trim();
  if (!v || v === DEFAULT_PROMPT) await api.storage.local.remove("customPrompt");
  else await api.storage.local.set({ customPrompt: ta.value });
  pmsg("Enregistré ✓");
});
$("reset").addEventListener("click", async () => {
  await api.storage.local.remove("customPrompt");
  ta.value = DEFAULT_PROMPT;
  pmsg("Prompt d'origine restauré ✓");
});

// ---- Choix de l'IA ----
const sel = $("provider");
for (const [k, v] of Object.entries(PROVIDERS)) sel.add(new Option(v.name, k));
getProvider().then((k) => { prov = k; sel.value = k; $("go").textContent = label(); });
sel.addEventListener("change", async () => {
  prov = sel.value; ready = null;
  await api.storage.local.set({ provider: prov });
  $("go").textContent = label();
  status(prov === "gemini" ? "Gemini : pas de pré-remplissage, tu colleras le texte." : "");
});
