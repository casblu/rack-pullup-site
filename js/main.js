// Site glue: brand config, reveal-on-scroll, mailto, lazy-load of the 3D viewer.
const S = window.SITE || {};
const brand = S.brand || "PERCH";
const fill = (t) => (t || "").replaceAll("{brand}", brand);

document.querySelectorAll("[data-brand]").forEach((el) => (el.textContent = brand));
document.querySelectorAll("[data-tagline]").forEach((el) => (el.textContent = S.tagline || ""));
document.title = `${brand} — the clothes rack that doubles as a pull-up bar (concept)`;
const og = document.querySelector('meta[property="og:title"]');
if (og) og.content = `${brand} — the clothes rack that pulls its weight (concept)`;

const mailto = `mailto:${S.email || ""}?subject=${encodeURIComponent(fill(S.notifySubject))}&body=${encodeURIComponent(fill(S.notifyBody))}`;
const nb = document.getElementById("notify-btn");
if (nb) nb.href = mailto;
document.querySelectorAll("[data-notify]").forEach((a) => a.addEventListener("click", () => {
  // header/hero buttons scroll to the notify section; the final button opens the email app
}));

// nav border on scroll
const nav = document.getElementById("nav");
const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 8);
onScroll();
addEventListener("scroll", onScroll, { passive: true });

// reveal on scroll
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const els = document.querySelectorAll(".reveal");
if (reduce || !("IntersectionObserver" in window)) {
  els.forEach((e) => e.classList.add("in"));
} else {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  els.forEach((e) => io.observe(e));
}

// lazy-load the 3D viewer when its section is near the viewport
const viewer = document.getElementById("viewer");
let started = false;
async function startViewer() {
  if (started) return; started = true;
  try {
    const mod = await import("./viewer.js");
    await mod.initViewer({ reduceMotion: reduce });
  } catch (err) {
    console.error(err);
    const msg = document.getElementById("stagemsg");
    if (msg) msg.textContent = "The 3D viewer could not start on this device. The renders above show the design.";
  }
}
if ("IntersectionObserver" in window) {
  const vio = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { vio.disconnect(); startViewer(); } }, { rootMargin: "600px 0px" });
  vio.observe(viewer);
} else startViewer();
if (location.hash === "#explore") startViewer();
