export function renderTopNav({
  title = "Flash USDT",
  leading = null,
  actions = [],
} = {}) {
  const barEl = document.getElementById("custom-top-nav");
  const titleEl = document.getElementById("custom-nav-title");
  const leadingEl = document.getElementById("custom-nav-leading");
  const actionsEl = document.getElementById("custom-nav-actions");

  if (!barEl || !titleEl || !leadingEl || !actionsEl) return;

  titleEl.textContent = title;

  leadingEl.innerHTML = "";
  if (leading && leading.label) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "top-nav-btn";
    btn.textContent = leading.label;
    if (leading.ariaLabel) btn.setAttribute("aria-label", leading.ariaLabel);
    btn.addEventListener("click", () => {
      if (typeof leading.onClick === "function") leading.onClick();
    });
    leadingEl.appendChild(btn);
  }

  actionsEl.innerHTML = "";
  if (Array.isArray(actions) && actions.length > 0) {
    actions.forEach((act) => {
      if (!act || !act.label) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "top-nav-btn";
      btn.textContent = act.label;
      if (act.ariaLabel) btn.setAttribute("aria-label", act.ariaLabel);
      btn.addEventListener("click", () => {
        if (typeof act.onClick === "function") act.onClick();
      });
      actionsEl.appendChild(btn);
    });
  }
}
