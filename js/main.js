/* Menu, sous-menus, formulaires et galerie (commun à toutes les pages) */
const burger = document.querySelector(".burger");
const menu = document.getElementById("menu");

// Menu mobile
burger.addEventListener("click", () => {
  burger.setAttribute("aria-expanded", String(menu.classList.toggle("open")));
});

// Sous-menus (clic / clavier ; au survol sur ordinateur via le CSS)
function closeSubmenus() {
  document.querySelectorAll(".has-sub").forEach((li) => {
    li.classList.remove("open");
    li.firstElementChild.setAttribute("aria-expanded", "false");
  });
}
document.querySelectorAll(".has-sub > button").forEach((button) => {
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = !button.parentElement.classList.contains("open");
    closeSubmenus();
    button.parentElement.classList.toggle("open", willOpen);
    button.setAttribute("aria-expanded", String(willOpen));
  });
});
document.addEventListener("click", closeSubmenus);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSubmenus(); });

// ===== Formulaires par étapes : envoi direct au serveur, sans messagerie =====
const PHONE = "0523 582 828";
const h = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter(Boolean));
  return node;
};
const toBase64 = (file) => new Promise((ok, ko) => {
  const reader = new FileReader();
  reader.onload = () => ok(reader.result.split(",")[1]);
  reader.onerror = ko;
  reader.readAsDataURL(file);
});
const validStep = (step) => [...step.querySelectorAll("input, select, textarea")].every((field) => field.checkValidity() || (field.reportValidity(), false));
const callLink = () => h("a", { className: "more", href: "tel:+212523582828", textContent: `Appeler le ${PHONE}` });

/* Choix rapide de la date : les 5 prochains jours */
function setupDates(form) {
  const box = form.querySelector(".dates"), input = form.elements.date;
  if (!box || !input) return;
  const iso = (d) => d.toLocaleDateString("sv-SE");
  input.min = iso(new Date());
  const buttons = Array.from({ length: Number(box.dataset.days) }, (_, i) => {
    const day = new Date(); day.setDate(day.getDate() + i + 1);
    const label = i === 0 ? "Demain" : day.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    return h("button", { type: "button", className: "chip", textContent: label, onclick: () => { input.value = iso(day); sync(); } });
  });
  const sync = () => buttons.forEach((b, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); b.setAttribute("aria-pressed", String(input.value === iso(d))); });
  input.addEventListener("input", sync);
  box.append(...buttons);
}

/* Zone de dépôt du CV */
function setupDropzone(form) {
  const zone = form.querySelector(".dropzone");
  if (!zone) return;
  const input = zone.querySelector("input"), name = zone.querySelector(".dz-name");
  const show = () => { const f = input.files[0]; name.textContent = f ? `${f.name} (${Math.round(f.size / 1024)} Ko)` : ""; };
  input.addEventListener("change", show);
  ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, () => zone.classList.add("over")));
  ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, () => zone.classList.remove("over")));
  input.addEventListener("drop", () => setTimeout(show));
}

/* Récapitulatif avant l'envoi */
function fillRecap(form) {
  const box = form.querySelector(".recap"), data = new FormData(form);
  if (!box) return;
  box.replaceChildren(...box.dataset.keys.split(",").map((pair) => pair.split(":")).filter(([key]) => data.get(key))
    .map(([key, label]) => { const value = key === "date" ? new Date(data.get(key) + "T12:00").toLocaleDateString("fr-FR", { dateStyle: "full" }) : data.get(key); return h("div", {}, h("dt", { textContent: label }), h("dd", { textContent: value })); }));
}

/* Rappel pour le calendrier (fichier .ics) */
function downloadReminder(body, reference) {
  const day = body.date.replaceAll("-", ""), afternoon = body.creneau === "Après-midi";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AKDITAL//FR", "BEGIN:VEVENT", `UID:${reference}@akdital`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, `DTSTART:${day}T${afternoon ? "140000" : "090000"}`, `DTEND:${day}T${afternoon ? "150000" : "100000"}`,
    "SUMMARY:Rendez-vous souhaité – AKDITAL (à confirmer)", `DESCRIPTION:Référence ${reference}. La clinique vous confirmera l'heure par téléphone : ${PHONE}.`,
    "LOCATION:Hay Dakhla\\, Route Nationale 12\\, 25000 Khouribga", "END:VEVENT", "END:VCALENDAR"];
  const link = h("a", { href: URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" })), download: "rendez-vous-akdital.ics" });
  link.click();
}

const SUCCESS = {
  rendezvous: { title: "Demande envoyée !", text: "Notre équipe vous rappelle rapidement pour confirmer l’heure du rendez-vous." },
  candidature: { title: "Candidature reçue !", text: "Merci pour votre intérêt. Notre équipe étudie votre dossier et vous répondra." },
};

function showSuccess(form, reference, body) {
  const info = SUCCESS[form.dataset.endpoint];
  const acts = [];
  if (body.date) acts.push(h("button", { type: "button", className: "btn b", textContent: "Ajouter un rappel à mon calendrier", onclick: () => downloadReminder(body, reference) }));
  acts.push(callLink());
  const panel = h("div", { className: "success", role: "status" },
    h("div", { innerHTML: '<svg viewBox="0 0 52 52" width="76" height="76" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" stroke-width="3"/><path d="M15 27l8 8 14-16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
    h("h3", { textContent: info.title }), h("p", { textContent: info.text }),
    h("span", { className: "ref", textContent: reference }), h("div", { className: "acts" }, acts));
  form.replaceWith(panel);
  panel.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setupWizard(form) {
  const steps = [...form.querySelectorAll(".step")], bar = form.querySelector(".progress");
  const prev = form.querySelector("[data-prev]"), next = form.querySelector("[data-next]"), send = form.querySelector("[data-send]");
  const status = form.querySelector("[role=status]"), last = steps.length - 1;
  let index = 0;
  form.classList.add("js");
  bar.replaceChildren(...steps.map((step) => h("li", { textContent: step.dataset.title })));
  setupDates(form); setupDropzone(form);

  function show(i) {
    index = i;
    steps.forEach((step, n) => step.classList.toggle("on", n === i));
    [...bar.children].forEach((li, n) => { li.classList.toggle("on", n === i); li.classList.toggle("done", n < i); });
    prev.hidden = i === 0; next.hidden = i === last; send.hidden = i !== last;
    if (i === last) fillRecap(form);
    status.textContent = "";
  }
  next.onclick = () => { if (validStep(steps[index])) show(index + 1); };
  prev.onclick = () => show(index - 1);
  show(0);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (index < last) return next.click();
    if (!validStep(steps[index])) return;
    send.classList.add("loading");
    status.className = "note"; status.textContent = "";
    try {
      const body = Object.fromEntries([...new FormData(form)].filter(([, value]) => typeof value === "string"));
      const file = form.elements.cv && form.elements.cv.files[0];
      if (file) {
        if (file.size > 2e6) throw new Error("Le CV dépasse 2 Mo.");
        body.cv = { name: file.name, data: await toBase64(file) };
      }
      const res = await fetch(`/api/${form.dataset.endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 404 || res.status === 405 || res.status >= 500) throw new TypeError("indisponible");
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      showSuccess(form, result.reference, body);
    } catch (err) {
      status.className = "note err";
      if (err instanceof TypeError) status.replaceChildren("L’envoi est momentanément impossible. Vos informations sont conservées : réessayez ou appelez-nous. ", callLink());
      else status.textContent = err.message;
    } finally { send.classList.remove("loading"); }
  });
}
document.querySelectorAll("form.wizard").forEach(setupWizard);

// Galerie photo : visionneuse plein écran
const lightbox = document.getElementById("lightbox");
if (lightbox) {
  document.querySelectorAll(".shot").forEach((shot) => {
    shot.addEventListener("click", () => {
      const img = lightbox.querySelector("img");
      img.src = shot.dataset.full;
      img.alt = shot.dataset.cap;
      lightbox.querySelector("figcaption").textContent = shot.dataset.cap;
      lightbox.showModal();
    });
  });
  lightbox.addEventListener("click", (e) => { if (e.target === lightbox || e.target.closest(".close")) lightbox.close(); });
}
