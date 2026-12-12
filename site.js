// Theme switch
(() => {
  const root = document.documentElement;
  const button = document.getElementById("theme");
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function sync() {
    const dark = root.dataset.theme === "dark";
    button.setAttribute("aria-pressed", String(dark));
    themeColor.content = dark ? "#16291F" : "#E6F4EA";
    document.dispatchEvent(new Event("themechange"));
  }

  button.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    sync();
  });

  button.hidden = false;
  sync();
})();

// Highlight the section being read
(() => {
  const nav = document.querySelector(".site-header nav");
  const links = new Map([...nav.querySelectorAll("a")].map(a => [a.hash.slice(1), a]));

  const sections = [...document.querySelectorAll("main > section")];
  let current;

  function update() {
    // The last section is short, so reaching the end of the page counts as reading it
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const section = atEnd ? sections.at(-1) : sections.findLast(s => s.getBoundingClientRect().top <= innerHeight * 0.4);
    const link = section && links.get(section.id);
    if (link === current) return;
    current?.removeAttribute("aria-current");
    current = link;
    if (!link) return;
    link.setAttribute("aria-current", "true");
    // Keep it in view when the links scroll sideways on a phone
    nav.scrollLeft = link.offsetLeft - nav.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
  }

  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();
