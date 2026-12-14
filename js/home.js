/* CODE DU SITE (normalement pas besoin de modifier)
   ================================================================ */
const $ = (id) => document.getElementById(id);
const getImage = (key) => IMG[key] || `images/clinics/${key}.jpg`;
const regionOf = (clinic) => clinic.region || "Groupe AKDITAL";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Cartes d'établissement ---------- */
function clinicCard(clinic) {
  return `
    <img class="im" loading="lazy" src="${getImage(clinic.id)}" alt="Façade de ${clinic.name}">
    <div class="body">
      <small>${regionOf(clinic)}</small>
      <h3>${clinic.name}</h3>
      <p>${clinic.text}</p>
      <button type="button" class="more" data-clinic="${clinic.id}" aria-label="En savoir plus sur ${clinic.name}">En savoir plus</button>
    </div>`;
}

function addCard(container, clinic) {
  const card = document.createElement("article");
  card.className = "card";
  card.innerHTML = clinicCard(clinic);
  container.appendChild(card);
}

/* ---------- Annuaire : recherche + filtre par région ---------- */
let selectedRegion = null; // null = toutes les régions
let searchText = "";

function drawGrid() {
  const grid = $("grid");
  grid.innerHTML = "";

  const shown = CLINICS.filter((c) => {
    const inRegion = selectedRegion === null || c.region === selectedRegion;
    const inSearch = `${c.name} ${c.text} ${regionOf(c)}`.toLowerCase().includes(searchText);
    return inRegion && inSearch;
  });
  shown.forEach((c) => addCard(grid, c));

  $("count").textContent = shown.length
    ? `${shown.length} établissement${shown.length > 1 ? "s" : ""}`
    : "Aucun établissement ne correspond. Essayez un autre nom ou une autre région.";

  // Met en évidence le bouton de région actif
  [...$("tabs").children].forEach((button) => {
    const isAll = button.dataset.region === "";
    const active = isAll ? selectedRegion === null : button.dataset.region === selectedRegion;
    button.setAttribute("aria-pressed", String(active));
  });
}

function setupDirectory() {
  // Boutons de région ("" = toutes)
  ["", ...REGIONS].forEach((region) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.region = region;
    button.textContent = region || "Toutes les régions";
    button.onclick = () => { selectedRegion = region || null; drawGrid(); };
    $("tabs").appendChild(button);
  });

  $("search").oninput = (e) => { searchText = e.target.value.trim().toLowerCase(); drawGrid(); };
  drawGrid();
}

/* ---------- À la une ---------- */
function setupFeatured() {
  CLINICS.filter((c) => c.featured).forEach((c) => addCard($("rail"), c));
  $("railLeft").onclick = () => $("rail").scrollBy({ left: -340, behavior: "smooth" });
  $("railRight").onclick = () => $("rail").scrollBy({ left: 340, behavior: "smooth" });
}

/* ---------- Fenêtre « En savoir plus » ---------- */
function setupDialog() {
  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-clinic]");
    if (!button) return;
    const clinic = CLINICS.find((c) => c.id === button.dataset.clinic);
    $("dialogImg").src = getImage(clinic.id);
    $("dialogImg").alt = `Façade de ${clinic.name}`;
    $("dialogTitle").textContent = clinic.name;
    $("dialogRegion").textContent = regionOf(clinic);
    $("dialogText").textContent = clinic.text;
    $("dialog").showModal();
  });
  $("dialogClose").onclick = () => $("dialog").close();
  $("dialog").addEventListener("click", (e) => { if (e.target === $("dialog")) $("dialog").close(); });
}

/* ---------- Carrousel d'accueil ---------- */
let current = 0;
let playing = !reducedMotion;
let timer = null;

function setupCarousel() {
  const slidesBox = $("slides");
  const dots = $("dots");

  SLIDES.forEach((s, i) => {
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-roledescription", "diapositive");
    slide.setAttribute("aria-label", `${i + 1} sur ${SLIDES.length}`);
    const tag = i === 0 ? "h1" : "h2"; // un seul h1 sur la page
    slide.innerHTML = `
      <div class="text">
        <${tag}>${s.title}</${tag}>
        <p>${s.text}</p>
        <a class="btn" href="${s.link}">${s.button}</a>
      </div>
      <div class="photo"><img src="${getImage(s.image)}" alt="${s.alt}"></div>`;
    slidesBox.appendChild(slide);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.setAttribute("aria-label", `Aller à la diapositive ${i + 1}`);
    dot.innerHTML = "<i></i>";
    dot.onclick = () => showSlide(i);
    dots.appendChild(dot);
  });

  $("slidePrev").onclick = () => showSlide(current - 1);
  $("slideNext").onclick = () => showSlide(current + 1);
  $("slidePause").onclick = () => { playing = !playing; updatePauseButton(); restartTimer(); };

  // Clavier et balayage tactile
  $("carousel").addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") showSlide(current + 1);
    if (e.key === "ArrowLeft") showSlide(current - 1);
  });
  let touchStartX = null;
  slidesBox.addEventListener("touchstart", (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
  slidesBox.addEventListener("touchend", (e) => {
    if (touchStartX === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 50) showSlide(current + (dx < 0 ? 1 : -1));
    touchStartX = null;
  });

  updatePauseButton();
  showSlide(0);
}

function showSlide(index) {
  current = (index + SLIDES.length) % SLIDES.length;
  [...$("slides").children].forEach((el, i) => el.classList.toggle("on", i === current));
  [...$("dots").children].forEach((el, i) => el.setAttribute("aria-current", String(i === current)));
  restartTimer();
}

function restartTimer() {
  clearTimeout(timer);
  const bar = $("progress");
  bar.style.transition = "none";
  bar.style.width = "0";
  if (!playing) return;
  // Double requestAnimationFrame : laisse le navigateur appliquer width:0 avant d'animer
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bar.style.transition = `width ${SLIDE_DURATION}ms linear`;
    bar.style.width = "100%";
  }));
  timer = setTimeout(() => showSlide(current + 1), SLIDE_DURATION);
}

function updatePauseButton() {
  const button = $("slidePause");
  button.textContent = playing ? "❚❚" : "▶";
  button.setAttribute("aria-label", playing ? "Mettre en pause le défilement" : "Reprendre le défilement");
  $("slides").setAttribute("aria-live", playing ? "off" : "polite");
}

/* ---------- Chiffres clés animés ---------- */
function setupCounters() {
  if (reducedMotion) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      countUp(entry.target);
    });
  }, { threshold: 0.6 });
  document.querySelectorAll("[data-n]").forEach((el) => observer.observe(el));
}

function countUp(el) {
  const target = Number(el.dataset.n);
  const prefix = el.dataset.p || "";
  const suffix = el.dataset.s || "";
  const duration = 1400;
  const start = performance.now();
  function frame(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = prefix + Math.round(target * eased).toLocaleString("fr-FR") + suffix;
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------- Démarrage (après chargement des images, plus bas) ---------- */
document.addEventListener("DOMContentLoaded", () => {
  setupDirectory();
  setupFeatured();
  setupDialog();
  setupCarousel();
  setupCounters();
});
