import "./style.css";
import { completeLoginFromUrl, isLoggedIn, logout, startLogin } from "./dropbox-auth";
import { fetchLinkPreview } from "./link-preview";
import { loadRecipes, newRecipeId, saveRecipes, type Recipe } from "./recipes";

const app = document.querySelector<HTMLDivElement>("#app")!;

type View = { name: "list" } | { name: "form"; editingId: string | null; sourceUrl?: string };

type Filter = "toTry" | "tried" | "all";

let recipes: Recipe[] = [];
let view: View = { name: "list" };
let search = "";
let filter: Filter = "toTry";
let status: "loading" | "ready" | "error" = "loading";
let errorMessage = "";

function linesToList(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function persist() {
  await saveRecipes(recipes);
}

function render() {
  if (!isLoggedIn()) {
    app.innerHTML = `
      <div class="centered">
        <h1>🍲 Recipes</h1>
        <p>Log in with Dropbox to load your recipe collection.</p>
        <button id="login-btn">Log in with Dropbox</button>
      </div>
    `;
    document.querySelector("#login-btn")!.addEventListener("click", () => startLogin());
    return;
  }

  if (status === "loading") {
    app.innerHTML = `<div class="centered"><p>Loading recipes…</p></div>`;
    return;
  }

  if (status === "error") {
    app.innerHTML = `
      <div class="centered">
        <p class="error">Something went wrong: ${escapeHtml(errorMessage)}</p>
        <button id="retry-btn">Retry</button>
        <button id="logout-btn" class="secondary">Log out</button>
      </div>
    `;
    document.querySelector("#retry-btn")!.addEventListener("click", () => init());
    document.querySelector("#logout-btn")!.addEventListener("click", () => {
      logout();
      render();
    });
    return;
  }

  if (view.name === "form") {
    renderForm(view.editingId, view.sourceUrl);
    return;
  }

  renderList();
}

function renderList() {
  const filtered = recipes
    .filter((r) => !r.deletedAt)
    .filter((r) => r.title.toLowerCase().includes(search.toLowerCase()))
    .filter((r) => filter === "all" || (filter === "tried") === r.tried)
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));

  app.innerHTML = `
    <header class="app-header">
      <h1>🍲 Recipes</h1>
      <button id="logout-btn" class="icon-btn" title="Log out">⎋</button>
    </header>
    <div class="toolbar">
      <input id="search" type="search" placeholder="Search or paste a recipe link…" />
      <button id="add-btn">+ Add</button>
    </div>
    <div class="chips">
      <button class="chip ${filter === "toTry" ? "active" : ""}" data-filter="toTry">To try</button>
      <button class="chip ${filter === "tried" ? "active" : ""}" data-filter="tried">Tried</button>
      <button class="chip ${filter === "all" ? "active" : ""}" data-filter="all">All</button>
    </div>
    <div class="recipe-list">
      ${
        filtered.length === 0
          ? `<p class="empty">${recipes.every((r) => r.deletedAt) ? "No recipes yet. Found something online? Add it!" : "Nothing here."}</p>`
          : filtered.map((r) => recipeCard(r)).join("")
      }
    </div>
  `;

  document.querySelector("#logout-btn")!.addEventListener("click", () => {
    logout();
    recipes = [];
    render();
  });

  document.querySelector("#add-btn")!.addEventListener("click", () => {
    const candidate = search.trim();
    const sourceUrl = /^https?:\/\//i.test(candidate) && domainOf(candidate) ? candidate : undefined;
    if (sourceUrl) search = "";
    view = { name: "form", editingId: null, sourceUrl };
    render();
  });

  for (const chip of document.querySelectorAll<HTMLButtonElement>(".chip")) {
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter as Filter;
      render();
    });
  }

  const searchInput = document.querySelector<HTMLInputElement>("#search")!;
  searchInput.value = search;
  searchInput.addEventListener("input", () => {
    const caret = searchInput.selectionStart;
    search = searchInput.value;
    render();
    const newInput = document.querySelector<HTMLInputElement>("#search")!;
    newInput.focus();
    if (caret !== null) newInput.setSelectionRange(caret, caret);
  });

  for (const r of filtered) {
    document.querySelector(`[data-id="${r.id}"] .card-body`)!.addEventListener("click", () => {
      view = { name: "form", editingId: r.id };
      render();
    });

    const checkbox = document.querySelector<HTMLInputElement>(`[data-id="${r.id}"] .tried-checkbox`);
    checkbox?.addEventListener("click", async (e) => {
      e.stopPropagation();
      r.tried = !r.tried;
      r.updatedAt = new Date().toISOString();
      render();
      await persist();
    });

    const link = document.querySelector(`[data-id="${r.id}"] .source-link`);
    link?.addEventListener("click", (e) => e.stopPropagation());
  }
}

function recipeCard(r: Recipe): string {
  const domain = r.sourceUrl ? domainOf(r.sourceUrl) : "";
  return `
    <div class="recipe-card" data-id="${r.id}">
      <input type="checkbox" class="tried-checkbox" title="Mark as tried" ${r.tried ? "checked" : ""} />
      ${r.imageUrl ? `<img class="card-thumb" src="${escapeHtml(r.imageUrl)}" alt="" />` : ""}
      <div class="card-body">
        <h3>${escapeHtml(r.title)}</h3>
        ${r.tags.length ? `<div class="tags">${r.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
        ${
          domain
            ? `<a class="source-link" href="${escapeHtml(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(domain)} ↗</a>`
            : ""
        }
        ${r.ingredients.length ? `<p class="ingredient-preview">${escapeHtml(r.ingredients.slice(0, 3).join(", "))}${r.ingredients.length > 3 ? "…" : ""}</p>` : ""}
      </div>
    </div>
  `;
}

function renderForm(editingId: string | null, sourceUrl = "") {
  const existing = editingId ? recipes.find((r) => r.id === editingId) : null;
  let imageUrl = existing?.imageUrl ?? "";

  app.innerHTML = `
    <header class="app-header">
      <button id="back-btn" class="icon-btn" title="Back">←</button>
      <h1>${existing ? "Edit Recipe" : "New Recipe"}</h1>
      ${existing ? `<button id="delete-btn" class="icon-btn" title="Delete">🗑</button>` : `<span></span>`}
    </header>
    <form id="recipe-form" class="recipe-form">
      <label>
        Recipe link <span class="hint">(paste the URL where you found it)</span>
        <div class="url-row">
          <input name="sourceUrl" type="url" placeholder="https://…" />
          <button type="button" id="fetch-preview-btn" class="secondary">Fetch details</button>
        </div>
      </label>
      <p id="fetch-status" class="hint"></p>
      <img id="image-preview" class="image-preview" src="${escapeHtml(imageUrl)}" alt="" style="${imageUrl ? "" : "display:none"}" />
      <label>
        Title
        <input name="title" required value="${escapeHtml(existing?.title ?? "")}" />
      </label>
      <label>
        Tags <span class="hint">(comma-separated)</span>
        <input name="tags" value="${escapeHtml((existing?.tags ?? []).join(", "))}" />
      </label>
      <label class="checkbox-row">
        <input type="checkbox" name="tried" ${existing?.tried ? "checked" : ""} />
        I've made this already
      </label>
      <label>
        Notes
        <textarea name="notes" rows="3" placeholder="Anything worth remembering">${escapeHtml(existing?.notes ?? "")}</textarea>
      </label>
      <details ${existing && (existing.ingredients.length || existing.steps.length) ? "open" : ""}>
        <summary>Ingredients / steps <span class="hint">(optional — only if you want a copy here instead of the link)</span></summary>
        <label>
          Ingredients <span class="hint">(one per line)</span>
          <textarea name="ingredients" rows="6">${escapeHtml((existing?.ingredients ?? []).join("\n"))}</textarea>
        </label>
        <label>
          Steps <span class="hint">(one per line)</span>
          <textarea name="steps" rows="8">${escapeHtml((existing?.steps ?? []).join("\n"))}</textarea>
        </label>
      </details>
      <button type="submit">Save</button>
    </form>
  `;

  document.querySelector("#back-btn")!.addEventListener("click", () => {
    view = { name: "list" };
    render();
  });

  if (existing) {
    document.querySelector("#delete-btn")!.addEventListener("click", async () => {
      if (!confirm(`Delete "${existing.title}"?`)) return;
      existing.deletedAt = new Date().toISOString();
      view = { name: "list" };
      render();
      await persist();
    });
  }

  const urlInput = document.querySelector<HTMLInputElement>('[name="sourceUrl"]')!;
  urlInput.value = existing?.sourceUrl ?? sourceUrl;
  const titleInput = document.querySelector<HTMLInputElement>('[name="title"]')!;
  const imagePreview = document.querySelector<HTMLImageElement>("#image-preview")!;
  const fetchStatus = document.querySelector<HTMLParagraphElement>("#fetch-status")!;
  const fetchBtn = document.querySelector<HTMLButtonElement>("#fetch-preview-btn")!;

  fetchBtn.addEventListener("click", async () => {
    const url = urlInput.value.trim();
    if (!url) {
      fetchStatus.textContent = "Paste a link first.";
      return;
    }
    fetchBtn.disabled = true;
    fetchStatus.textContent = "Fetching…";
    try {
      const preview = await fetchLinkPreview(url);
      if (preview.title && !titleInput.value.trim()) {
        titleInput.value = preview.title;
      }
      if (preview.imageUrl) {
        imageUrl = preview.imageUrl;
        imagePreview.src = imageUrl;
        imagePreview.style.display = "";
      }
      fetchStatus.textContent = preview.title || preview.imageUrl ? "" : "Couldn't find a title or photo for that link.";
    } catch (err) {
      fetchStatus.textContent = err instanceof Error ? err.message : "Couldn't fetch that link.";
    } finally {
      fetchBtn.disabled = false;
    }
  });

  const form = document.querySelector<HTMLFormElement>("#recipe-form")!;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const title = (data.get("title") as string).trim();
    if (!title) return;

    const now = new Date().toISOString();
    const sourceUrl = (data.get("sourceUrl") as string).trim();
    const tags = linesToList((data.get("tags") as string).split(",").join("\n"));
    const ingredients = linesToList(data.get("ingredients") as string);
    const steps = linesToList(data.get("steps") as string);
    const notes = (data.get("notes") as string).trim();
    const tried = data.get("tried") === "on";

    if (existing) {
      Object.assign(existing, { title, sourceUrl, imageUrl, tags, ingredients, steps, notes, tried, updatedAt: now });
    } else {
      recipes.push({
        id: newRecipeId(),
        title,
        sourceUrl,
        imageUrl,
        tags,
        ingredients,
        steps,
        notes,
        tried,
        createdAt: now,
        updatedAt: now,
      });
    }

    view = { name: "list" };
    render();
    await persist();
  });
}

async function init() {
  status = "loading";
  render();

  try {
    await completeLoginFromUrl();
  } catch (err) {
    console.error("Dropbox login failed", err);
  }

  if (!isLoggedIn()) {
    status = "ready";
    render();
    return;
  }

  try {
    recipes = await loadRecipes();
    status = "ready";
  } catch (err) {
    status = "error";
    errorMessage = err instanceof Error ? err.message : String(err);
  }
  render();
}

init();
