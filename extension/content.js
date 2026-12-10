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

  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== "extract") return;
    extract((p) => api.runtime.sendMessage({ type: "progress", p }).catch?.(() => {}))
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true; // réponse asynchrone
  });
})();
