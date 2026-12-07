// Styled dropdowns for every <select> on mouse/trackpad devices. The native <select> stays in the
// page (hidden) as the source of truth, so forms, `.value` and "change" listeners keep working.
// Touch devices keep the native picker, which is the better experience there.

const FINE_POINTER = window.matchMedia("(pointer: fine)").matches;
const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
const indexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex");
let openMenu = null;
let uid = 0;

const CHEVRON = '<svg class="dd__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg class="dd__check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

function labelText(select) {
  if (select.getAttribute("aria-label")) return select.getAttribute("aria-label");
  if (select.id) {
    const forLabel = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
    if (forLabel) return forLabel.textContent.trim();
  }
  const wrap = select.closest("label");
  const span = wrap?.querySelector("span");
  return (span || wrap)?.textContent.trim() || "";
}

function closeOpen() {
  if (openMenu) openMenu.close();
}

function enhance(select) {
  if (select.dataset.dd || select.multiple || select.size > 1) return;
  select.dataset.dd = "1";
  const id = `dd-${++uid}`;
  const mini = select.classList.contains("select-mini");

  const button = document.createElement("button");
  button.type = "button";
  button.className = `dd ${mini ? "dd--mini" : "dd--field"}`;
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", `${id}-list`);
  const name = labelText(select);
  if (name) button.setAttribute("aria-label", name);
  button.innerHTML = `<span class="dd__value"></span>${CHEVRON}`;
  if (select.style.maxWidth) button.style.maxWidth = select.style.maxWidth;

  const list = document.createElement("ul");
  list.className = "dd-menu";
  list.id = `${id}-list`;
  list.setAttribute("role", "listbox");
  list.hidden = true;

  select.classList.add("dd-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  select.after(button);
  document.body.append(list);

  let active = -1;

  const options = () => [...select.options];
  const sync = () => {
    const opt = select.options[indexDesc.get.call(select)];
    button.querySelector(".dd__value").textContent = opt ? opt.textContent : "";
    button.disabled = select.disabled;
  };

  // keep the label right when page code sets .value / .selectedIndex directly
  Object.defineProperty(select, "value", {
    configurable: true,
    get() { return valueDesc.get.call(this); },
    set(v) { valueDesc.set.call(this, v); sync(); },
  });
  Object.defineProperty(select, "selectedIndex", {
    configurable: true,
    get() { return indexDesc.get.call(this); },
    set(v) { indexDesc.set.call(this, v); sync(); },
  });

  const render = () => {
    const current = indexDesc.get.call(select);
    list.innerHTML = options().map((o, i) => `
      <li role="option" id="${id}-o${i}" class="dd-option${i === active ? " is-active" : ""}"
        aria-selected="${i === current}" aria-disabled="${o.disabled}" data-index="${i}">
        <span>${o.textContent.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))}</span>${CHECK}</li>`).join("");
    button.setAttribute("aria-activedescendant", active >= 0 ? `${id}-o${active}` : "");
    list.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
  };

  const place = () => {
    const r = button.getBoundingClientRect();
    const width = Math.max(r.width, mini ? 180 : 0);
    list.style.minWidth = `${width}px`;
    list.style.left = `${Math.min(r.left, window.innerWidth - width - 8)}px`;
    const below = window.innerHeight - r.bottom;
    const height = Math.min(list.scrollHeight, 320);
    if (below < height + 12 && r.top > below) {
      list.style.top = "";
      list.style.bottom = `${window.innerHeight - r.top + 6}px`;
    } else {
      list.style.bottom = "";
      list.style.top = `${r.bottom + 6}px`;
    }
  };

  const api = {
    open() {
      if (button.disabled) return;
      closeOpen();
      active = indexDesc.get.call(select);
      // a modal <dialog> sits in the top layer above <body>, so the menu has to live inside it to be seen
      const host = button.closest("dialog[open]") || document.body;
      if (list.parentElement !== host) host.append(list);
      render();
      list.hidden = false;
      place();
      const current = list.querySelector(".is-active");
      if (current) list.scrollTop = current.offsetTop - list.clientHeight / 2 + current.offsetHeight / 2;
      button.setAttribute("aria-expanded", "true");
      button.classList.add("is-open");
      openMenu = api;
    },
    close(focus = false) {
      list.hidden = true;
      button.setAttribute("aria-expanded", "false");
      button.classList.remove("is-open");
      if (openMenu === api) openMenu = null;
      if (focus) button.focus();
    },
    choose(i) {
      const opt = select.options[i];
      if (!opt || opt.disabled) return;
      const changed = indexDesc.get.call(select) !== i;
      indexDesc.set.call(select, i);
      sync();
      api.close(true);
      if (changed) {
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    },
    move(delta) {
      const opts = options();
      let i = active;
      for (let n = 0; n < opts.length; n += 1) {
        i = Math.max(0, Math.min(opts.length - 1, i + delta));
        if (!opts[i].disabled) break;
      }
      active = i;
      render();
    },
  };

  button.addEventListener("click", () => (list.hidden ? api.open() : api.close()));
  button.addEventListener("keydown", (e) => {
    const isOpen = !list.hidden;
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      if (!isOpen) api.open();
      else api.move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Home" && isOpen) {
      e.preventDefault(); active = 0; render();
    } else if (e.key === "End" && isOpen) {
      e.preventDefault(); active = options().length - 1; render();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (isOpen) api.choose(active);
      else api.open();
    } else if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      api.close(true);
    } else if (e.key === "Tab" && isOpen) {
      api.close();
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      // type-ahead: jump to the next option starting with that letter
      const opts = options();
      const from = isOpen ? active : indexDesc.get.call(select);
      for (let n = 1; n <= opts.length; n += 1) {
        const i = (from + n) % opts.length;
        if (opts[i].textContent.trim().toLowerCase().startsWith(e.key.toLowerCase())) {
          if (isOpen) { active = i; render(); } else api.choose(i);
          break;
        }
      }
    }
  });
  list.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus on the button
  list.addEventListener("click", (e) => {
    const li = e.target.closest("[data-index]");
    if (li) api.choose(Number(li.dataset.index));
  });
  list.addEventListener("mousemove", (e) => {
    const li = e.target.closest("[data-index]");
    if (li && Number(li.dataset.index) !== active) {
      active = Number(li.dataset.index);
      list.querySelectorAll(".is-active").forEach((x) => x.classList.remove("is-active"));
      li.classList.add("is-active");
    }
  });

  // options filled in later (genres, studios, playlists…) or changed by page code
  new MutationObserver(() => { sync(); if (!list.hidden) render(); })
    .observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  select.form?.addEventListener("reset", () => setTimeout(sync));
  select.addEventListener("change", sync);
  sync();
}

function enhanceAll(root = document) {
  root.querySelectorAll?.("select").forEach(enhance);
}

if (FINE_POINTER) {
  document.addEventListener("mousedown", (e) => {
    if (openMenu && !e.target.closest(".dd-menu, .dd")) closeOpen();
  });
  window.addEventListener("resize", closeOpen);
  document.addEventListener("scroll", (e) => {
    if (openMenu && !(e.target instanceof Element && e.target.closest(".dd-menu"))) closeOpen();
  }, true);

  const start = () => {
    enhanceAll();
    new MutationObserver((records) => {
      for (const r of records) {
        for (const node of r.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.tagName === "SELECT") enhance(node);
          else enhanceAll(node);
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
