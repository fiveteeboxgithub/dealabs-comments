(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const MAX_CHARS = 350000; // budget de caractères pour les commentaires

  const threadIdFromUrl = () => {
    const m = location.pathname.match(/-(\d+)\/?$/);
    return m ? m[1] : null;
  };

  const FIELDS = `commentId mainCommentId preparedHtmlContent createdAt
    user{username} reactionCounts{type count} popular`;
  const QUERY = `query c($filter: CommentFilter!, $limit: Int, $page: Int){
    comments(filter:$filter,limit:$limit,page:$page){
      items{ ${FIELDS} replyCount repliesPreview{ ${FIELDS} } }
      pagination{ count current last size }
    } }`;

  async function gql(filter, page) {
    const res = await fetch("/graphql", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([{ query: QUERY, variables: { filter, page, limit: 50 } }]),
    });
    if (!res.ok) throw new Error("Dealabs a répondu " + res.status);
    const j = (await res.json())[0];
    if (j.errors?.length) throw new Error(j.errors[0].message);
    return j.data.comments;
  }

  function htmlToText(html) {
    const d = new DOMParser().parseFromString(html || "", "text/html");
    d.querySelectorAll("i.emoji, img.emoji").forEach((e) => e.replaceWith(e.title || ""));
    d.querySelectorAll("blockquote").forEach((q) => {
      q.textContent = "> " + q.textContent.trim().replace(/\s+/g, " ") + "\n";
    });
    d.querySelectorAll("br, p").forEach((e) => e.after("\n"));
    // liens de redirection Dealabs (/visit/...) : sans intérêt, on garde le texte
    return d.body.textContent.replace(/\n{2,}/g, "\n").replace(/[ \t]+/g, " ").trim();
  }

  const likes = (c) => (c.reactionCounts || []).reduce((n, r) => n + (r.type === "LIKE" ? r.count : 0), 0);

  async function fetchAll(threadId, onProgress) {
    const order = { by: "approved_at", direction: "Ascending" };
    const base = { threadId: { eq: threadId }, order };
    const top = [];
    let page = 1, last = 1;
    do {
      const c = await gql(base, page);
      last = c.pagination.last;
      top.push(...c.items);
      onProgress?.(`Commentaires : page ${page}/${last}`);
      page++;
    } while (page <= last);

    const all = new Map();
    for (const t of top) all.set(t.commentId, t);
    // Réponses : l'aperçu ne contient que les premières, on charge le reste
    let done = 0;
    const withReplies = top.filter((t) => t.replyCount > 0);
    for (const t of withReplies) {
      const known = t.repliesPreview?.length || 0;
      if (known >= t.replyCount) {
        t.repliesPreview.forEach((r) => all.set(r.commentId, r));
      } else {
        let p = 1, lastR = 1;
        do {
          const c = await gql({ ...base, mainCommentId: t.commentId }, p);
          lastR = c.pagination.last;
          c.items.forEach((r) => all.set(r.commentId, r));
          p++;
        } while (p <= lastR);
      }
      onProgress?.(`Réponses : ${++done}/${withReplies.length}`);
    }
    return [...all.values()];
  }

  function formatComments(list) {
    // budget : on retire d'abord les commentaires les moins likés
    let items = list.map((c) => {
      const isReply = c.mainCommentId && c.mainCommentId !== c.commentId;
      const text = htmlToText(c.preparedHtmlContent);
      return { c, isReply, text, likes: likes(c) };
    }).filter((i) => i.text);
    const size = (arr) => arr.reduce((n, i) => n + i.text.length + 60, 0);
    let dropped = 0;
    if (size(items) > MAX_CHARS) {
      const sorted = [...items].sort((a, b) => a.likes - b.likes || a.text.length - b.text.length);
      const drop = new Set();
      let total = size(items);
      for (const i of sorted) {
        if (total <= MAX_CHARS) break;
        drop.add(i); total -= i.text.length + 60;
      }
      items = items.filter((i) => !drop.has(i));
      dropped = drop.size;
    }
    const lines = items.map(({ c, isReply, text, likes }) => {
      const head = `#${c.commentId} ${c.user?.username ?? "?"} · ${c.createdAt} · 👍${likes}` +
        (isReply ? ` ↳ réponse à #${c.mainCommentId}` : "");
      const body = text.split("\n").map((l) => (isReply ? "    " : "") + l).join("\n");
      return (isReply ? "    " : "") + head + "\n" + body;
    });
    return { text: lines.join("\n\n"), count: items.length, dropped };
  }

  function dealInfo() {
    const q = (s) => document.querySelector(s);
    const title = q("h1")?.innerText.trim() ?? document.title;
    const root = q("h1")?.closest("article") ?? document;
    const temp = root.querySelector(".vote-box, .cept-vote-temp")?.innerText.trim();
    const descEl = [...document.querySelectorAll(".userHtml-content")].find((e) => !e.closest(".commentList"));
    const description = descEl ? htmlToText(descEl.innerHTML) : "";
    return { title, temp, description, url: location.origin + location.pathname };
  }

  async function extract(onProgress) {
    const threadId = threadIdFromUrl();
    if (!threadId) throw new Error("Ce n'est pas une page de deal Dealabs (id introuvable dans l'URL).");
    const d = dealInfo();
    const comments = await fetchAll(threadId, onProgress);
    const f = formatComments(comments);
    const header = [
      `# DEAL : ${d.title}`,
      d.temp && `Température : ${d.temp}`,
      `URL : ${d.url}`,
      "",
      "## Description",
      d.description || "(vide)",
      "",
      `## Commentaires (${f.count} analysés sur ${comments.length}${f.dropped ? `, ${f.dropped} commentaires peu likés écartés pour tenir dans la limite` : ""})`,
      "",
    ].filter((x) => x !== undefined && x !== false && x !== null).join("\n");
    return { title: d.title, text: header + f.text, count: f.count, total: comments.length };
  }

  // ---- Bouton flottant dans la page ----
  const URL_LIMIT = 5000;
  let host = null, btn = null, msg = null, ready = null;

  function mountButton() {
    host = document.createElement("div");
    host.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483647;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      .w{font:14px system-ui,sans-serif;display:flex;flex-direction:column;align-items:flex-end;gap:6px}
      button{padding:11px 16px;border:0;border-radius:24px;background:#d97757;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.3)}
      button:disabled{opacity:.7;cursor:wait}
      .m{max-width:260px;background:#222;color:#fff;border-radius:8px;padding:6px 10px;font-size:12px;display:none}
      .m.e{background:#b00020}
    </style><div class="w"><div class="m"></div><button></button></div>`;
    btn = root.querySelector("button");
    btn.textContent = label();
    msg = root.querySelector(".m");
    btn.addEventListener("click", onClick);
    document.documentElement.appendChild(host);
  }

  const say = (t, err) => { msg.textContent = t || ""; msg.style.display = t ? "block" : "none"; msg.className = "m" + (err ? " e" : ""); };
  let prov = "claude";
  const label = () => `✨ Analyser avec ${PROVIDERS[prov].name}`;
  const openAI = (q) => { const p = PROVIDERS[prov]; window.open(q && p.q ? p.q + encodeURIComponent(q) : p.home, "_blank"); };
  getProvider().then((p) => { prov = p; if (btn && !ready) btn.textContent = label(); });
  api.storage.onChanged.addListener((ch) => {
    if (ch.provider) { prov = PROVIDERS[ch.provider.newValue] ? ch.provider.newValue : "claude"; if (btn && !ready) btn.textContent = label(); }
  });

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return; } catch (_) { /* repli */ }
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (!ok) throw new Error("Copie impossible dans le presse-papiers.");
  }

  async function onClick() {
    btn.disabled = true;
    try {
      if (ready) { // 2e clic : geste utilisateur frais
        await copy(ready);
        openAI("");
        say(`Copié ! Colle avec Ctrl/Cmd+V dans ${PROVIDERS[prov].name}.`);
        ready = null; btn.textContent = label();
        return;
      }
      say("Extraction…");
      const r = await extract(say);
      const full = (await getPrompt()) + "\n\n---\n\n" + r.text;
      if (PROVIDERS[prov].q && full.length <= URL_LIMIT) {
        openAI(full); say(`OK (${r.count} commentaires).`);
      } else {
        ready = full;
        btn.textContent = `📋 Copier et ouvrir ${PROVIDERS[prov].name}`;
        say(`${r.count} commentaires prêts (${Math.round(full.length / 1000)} k car.). Clique à nouveau.`);
      }
    } catch (e) {
      say(e.message, true);
    } finally {
      btn.disabled = false;
    }
  }

  // Affiche le bouton seulement sur une page de deal (suit les changements d'URL)
  setInterval(() => {
    const isDeal = !!threadIdFromUrl() && /\/(bons-plans|discussions|codes-promo)\//.test(location.pathname);
    if (isDeal && !host) mountButton();
    else if (!isDeal && host) { host.remove(); host = null; ready = null; }
  }, 1000);

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== "extract") return;
    extract((p) => api.runtime.sendMessage({ type: "progress", p }).catch?.(() => {}))
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true; // réponse asynchrone
  });
})();
