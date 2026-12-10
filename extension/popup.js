const api = globalThis.browser ?? globalThis.chrome;
const $ = (id) => document.getElementById(id);
const status = (t, err) => { $("s").textContent = t; $("s").className = err ? "err" : ""; };
const URL_LIMIT = 5000; // au-delà : presse-papiers

api.runtime.onMessage.addListener((m) => { if (m?.type === "progress") status(m.p); });

$("go").addEventListener("click", async () => {
  $("go").disabled = true;
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (!/^https:\/\/www\.dealabs\.com\//.test(tab.url || "")) throw new Error("Ouvre d'abord une page de deal sur dealabs.com.");
    status("Extraction…");
    const r = await api.tabs.sendMessage(tab.id, { type: "extract" })
      .catch(() => { throw new Error("Recharge la page Dealabs (F5) puis réessaie."); });
    if (!r?.ok) throw new Error(r?.error || "Échec de l'extraction.");

    const full = CLAUDE_PROMPT + "\n\n---\n\n" + r.text;
    let url;
    if (full.length <= URL_LIMIT) {
      url = "https://claude.ai/new?q=" + encodeURIComponent(full);
      status(`OK (${r.count} commentaires). Ouverture de Claude…`);
    } else {
      await navigator.clipboard.writeText(full);
      const stub = "Le prompt et les commentaires du deal sont dans mon presse-papiers : je les colle juste en dessous.";
      url = "https://claude.ai/new?q=" + encodeURIComponent(stub);
      status(`${r.count} commentaires copiés (${Math.round(full.length / 1000)} k car.). Colle avec Ctrl/Cmd+V dans Claude.`);
    }
    await api.tabs.create({ url });
  } catch (e) {
    status(e.message, true);
  } finally {
    $("go").disabled = false;
  }
});
