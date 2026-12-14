/* Espace administrateur : liste des rendez-vous et des candidatures */
const $ = (selector) => document.querySelector(selector);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(Boolean));
  return node;
};
const TYPES = {
  rendezvous: { label: "Rendez-vous", empty: "Aucun rendez-vous à afficher.",
    fields: [["Téléphone", "telephone"], ["Courriel", "courriel"], ["Spécialité", "specialite"], ["Date souhaitée", "date"], ["Moment", "creneau"], ["Précisions", "message"]] },
  candidatures: { label: "Candidatures", empty: "Aucune candidature à afficher.",
    fields: [["Courriel", "courriel"], ["Téléphone", "telephone"], ["Profil", "profil"], ["Message", "message"]] },
};
const state = { tab: "rendezvous", filter: "tous", query: "", data: { rendezvous: [], candidatures: [] } };
let refreshTimer;

/* ----- Communication avec le serveur ----- */
async function api(path, options = {}) {
  const res = await fetch("/admin/api/" + path, { ...options, headers: { "Content-Type": "application/json", "X-Admin": "1" } });
  if (res.status === 401 && path !== "login") { showLogin(); throw new Error("Session expirée"); }
  return res;
}
async function load() {
  const res = await api("items");
  state.data = await res.json();
  render();
}

/* ----- Connexion / déconnexion ----- */
function showLogin() { clearInterval(refreshTimer); $("#app").hidden = true; $("#loginBox").hidden = false; $("#password").focus(); }
function showApp() { $("#loginBox").hidden = true; $("#app").hidden = false; load(); refreshTimer = setInterval(load, 30000); }

$("#login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await api("login", { method: "POST", body: JSON.stringify({ password: $("#password").value }) });
  if (res.ok) { $("#password").value = ""; $("#loginError").textContent = ""; showApp(); }
  else $("#loginError").textContent = (await res.json()).error;
});
$("#logout").addEventListener("click", async () => { await api("logout", { method: "POST" }); showLogin(); });

/* ----- Affichage ----- */
const formatDate = (iso) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
const countNew = (type) => state.data[type].filter((x) => x.status === "nouveau").length;

function render() {
  const type = state.tab, info = TYPES[type];

  $("#tabs").replaceChildren(...Object.entries(TYPES).map(([key, t]) => {
    const n = countNew(key);
    const button = el("button", { type: "button", textContent: t.label }, n ? el("span", { className: "pill", textContent: n }) : "");
    button.setAttribute("aria-pressed", String(key === type));
    button.onclick = () => { state.tab = key; render(); };
    return button;
  }));
  document.title = `${countNew("rendezvous") + countNew("candidatures") ? `(${countNew("rendezvous") + countNew("candidatures")}) ` : ""}Administration – AKDITAL`;
  $("#export").href = `/admin/api/export/${type}.csv`;

  const items = state.data[type]
    .filter((x) => state.filter === "tous" || x.status === state.filter)
    .filter((x) => !state.query || JSON.stringify(Object.values(x)).toLowerCase().includes(state.query))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  $("#count").textContent = items.length ? `${items.length} résultat${items.length > 1 ? "s" : ""}` : info.empty;
  $("#list").replaceChildren(...items.map((item) => card(type, item)));
}

function card(type, item) {
  const isNew = item.status === "nouveau";
  const rows = TYPES[type].fields.filter(([, key]) => item[key]).flatMap(([label, key]) => [el("dt", { textContent: label }), el("dd", { textContent: item[key] })]);
  const actions = [];
  if (item.telephone) actions.push(el("a", { className: "more", href: "tel:" + item.telephone.replace(/[^\d+]/g, ""), textContent: "Appeler" }));
  if (item.courriel) actions.push(el("a", { className: "more", href: "mailto:" + item.courriel, textContent: "Écrire" }));
  if (item.cv) actions.push(el("a", { className: "more", href: `/admin/api/cv/${item.id}`, textContent: "Télécharger le CV" }));
  actions.push(el("button", { type: "button", className: "more", textContent: isNew ? "Marquer comme traité" : "Remettre en nouveau", onclick: () => toggleStatus(type, item) }));
  actions.push(el("button", { type: "button", className: "more danger", textContent: "Supprimer", onclick: () => remove(type, item) }));

  return el("article", { className: `item ${item.status}` },
    el("div", { className: "item-head" },
      el("strong", { textContent: item.nom }),
      el("span", { className: `badge ${item.status}`, textContent: isNew ? "Nouveau" : "Traité" }),
      el("time", { textContent: formatDate(item.createdAt) }),
      el("span", { className: "ref", textContent: item.id })),
    el("dl", {}, rows),
    el("div", { className: "actions" }, actions));
}

/* ----- Actions ----- */
async function toggleStatus(type, item) {
  const status = item.status === "nouveau" ? "traite" : "nouveau";
  await api(`${type}/${item.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
  item.status = status; render();
}
async function remove(type, item) {
  if (!confirm(`Supprimer définitivement ${item.id} (${item.nom}) ?`)) return;
  await api(`${type}/${item.id}`, { method: "DELETE" });
  state.data[type] = state.data[type].filter((x) => x !== item); render();
}
$("#q").addEventListener("input", (e) => { state.query = e.target.value.trim().toLowerCase(); render(); });
$("#f").addEventListener("change", (e) => { state.filter = e.target.value; render(); });

/* ----- Démarrage : session déjà ouverte ? ----- */
api("items").then((res) => { if (res.ok) showApp(); }).catch(() => {});
