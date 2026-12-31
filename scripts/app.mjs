import { ENVS, OBSTACLES } from "./obstacles.mjs";
import { SIDES, canRoll, checkOver, drawObstacle, hasRolled, leadOf, newChase, nextTurn, parsePool, running, setObstacle, startChase } from "./rules.mjs";
import { MODULE_ID, actorOf, addParticipants, contestEdge, damageText, mutate, readState, rollFor, sayObstacle } from "./chase.mjs";

const esc = text => foundry.utils.escapeHTML(String(text ?? ""));
const option = (value, label, selected) => `<option value="${esc(value)}" ${String(value) === String(selected) ? "selected" : ""}>${esc(label)}</option>`;
const STATUS = { escaped: "S’est échappé", won: "A rattrapé sa proie", caught: "Rattrapé" };
const plural = n => `${n} succès`;

const leadLabel = lead => (lead === null ? "" : lead > 0 ? `${plural(lead)} d’avance` : lead < 0 ? `${plural(-lead)} de retard` : "À égalité");

function row(state, p, gm) {
  const lead = leadOf(state, p), percent = Math.min(100, Math.round(100 * p.successes / p.target));
  const mine = actorOf(p)?.isOwner;
  const chip = p.status === "run" ? leadLabel(lead) : STATUS[p.status];
  const tone = p.status === "caught" || lead < 0 ? "late" : p.status !== "run" || lead > 0 ? "ahead" : "even";
  const rollButton = state.started && p.status === "run" && mine
    ? `<button type="button" data-action="roll" ${canRoll(state, p) ? "" : "disabled"}><i class="fa-solid fa-dice-d10" inert></i> ${p.rolled ? "Jet fait" : canRoll(state, p) ? "Lancer" : state.over ? "Terminé" : "En attente"}</button>` : "";
  const settings = gm ? `<details ${openRows.has(p.id) ? "open" : ""}><summary>Réglages</summary><div class="cofd-chase-fields">
      <label>Succès<input type="number" name="successes" value="${p.successes}" min="0" step="1"></label>
      <label>Vitesse<input type="number" name="speed" value="${p.speed ?? ""}" min="0" step="1" placeholder="${p.stats.speed}"></label>
      <label>Terrain<select name="territory">${option(0, "Inconnu", p.territory)}${option(-1, "Connu (−1)", p.territory)}${option(-3, "Par cœur (−3)", p.territory)}</select></label>
      <label class="cofd-chase-check"><input type="checkbox" name="tireless" ${p.tireless ? "checked" : ""}> Infatigable</label>
      ${p.status === "run" ? "" : `<button type="button" data-action="revive">Remettre en course</button>`}
      <button type="button" data-action="remove"><i class="fa-solid fa-trash" inert></i> Retirer</button>
    </div></details>` : "";
  return `<article class="cofd-chase-row" data-id="${p.id}">
    <img src="${esc(p.img)}" alt="">
    <div class="cofd-chase-main">
      <header><strong>${esc(p.name)}</strong><span class="cofd-chase-chip ${tone}">${chip}</span></header>
      <div class="cofd-chase-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.target}" aria-valuenow="${Math.min(p.successes, p.target)}" aria-label="Progression de ${esc(p.name)}"
        ${gm ? `data-tooltip="${esc(p.detail)}"` : ""}><span class="${p.side}" style="width:${percent}%"></span><b>${p.successes} / ${p.target}</b></div>
      ${settings}
    </div>${rollButton}
  </article>`;
}

function obstaclePanel(state, gm) {
  const { obstacle: o } = state, locked = hasRolled(state) || state.over ? "disabled" : "";
  const mod = o ? (o.mod > 0 ? `+${o.mod}` : o.mod || "aucun") : "";
  const card = o ? `<h3>${esc(o.name)} <small>${esc(o.env)}</small></h3><p>${esc(o.text)}</p>
      <p>Modificateur : <strong>${mod}</strong>. Réserve du tour : <strong>${parsePool(state.imposed)?.label ?? ""}</strong>.</p>
      ${gm ? `<p class="cofd-chase-fail">En cas d’échec : ${esc(o.fail)}${damageText(o.damage)}</p>` : ""}`
    : `<p>${state.started ? "La voie est libre pour l’instant." : "Aucun obstacle."} Réserve : <strong>${parsePool(state.imposed)?.label ?? ""}</strong>.</p>`;
  if (!gm) return `<section class="cofd-chase-obstacle">${card}</section>`;
  const envs = Object.entries(ENVS).map(([key, label]) => `<label class="cofd-chase-check"><input type="checkbox" name="env" value="${key}" ${state.envs.includes(key) ? "checked" : ""}> ${label}</label>`).join("");
  const list = Object.entries(OBSTACLES).map(([env, rows]) => `<optgroup label="${ENVS[env]}">${rows.map(([name], index) => option(`${env}:${index}`, name, o?.key)).join("")}</optgroup>`).join("");
  return `<section class="cofd-chase-obstacle">${card}
    <div class="cofd-chase-envs">${envs}</div>
    <div class="cofd-chase-tools">
      <button type="button" data-action="draw" ${locked}><i class="fa-solid fa-shuffle" inert></i> Obstacle au hasard</button>
      <select name="obstacle" aria-label="Choisir un obstacle" ${locked}>${option("", "Choisir un obstacle…", o?.key ?? "")}${list}</select>
      ${o ? `<button type="button" data-action="announce"><i class="fa-solid fa-comment" inert></i> Annoncer</button>` : ""}
    </div></section>`;
}

const openRows = new Set();

class ChaseTracker extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: MODULE_ID, classes: ["cofd-chase"], tag: "section",
    window: { title: "Poursuite", icon: "fa-solid fa-person-running", resizable: true },
    position: { width: 820, height: 640 },
    actions: {
      roll: (_event, target) => rollFor(idOf(target)),
      add: (_event, target) => addSelected(target.dataset.side),
      remove: (_event, target) => mutate(state => { state.participants = state.participants.filter(p => p.id !== idOf(target)); checkOver(state); }),
      revive: (_event, target) => change(idOf(target), p => { p.status = "run"; }),
      draw: () => mutate(state => hasRolled(state) ? null : drawObstacle(state) ?? ui.notifications.warn("Cochez au moins un décor.")),
      announce: () => sayObstacle(readState().obstacle),
      edge: (_event, target) => mutate(state => { if (!hasRolled(state)) state.edge = target.dataset.side; }),
      contest: () => contestEdge(),
      start: () => start(),
      next: () => mutate(state => { nextTurn(state); drawObstacle(state); }),
      reset: () => reset()
    }
  };

  async _renderHTML() {
    const state = readState(), gm = game.user.isGM;
    const locked = hasRolled(state) || state.over ? "disabled" : "";
    const column = side => {
      const list = state.participants.filter(p => p.side === side), edge = state.edge === side;
      return `<section class="cofd-chase-side" data-side="${side}">
        <header><h2>${SIDES[side]}s</h2>${state.started && edge ? `<span class="cofd-chase-edge">A l’Avantage</span>` : ""}
          ${gm && state.started && !edge ? `<button type="button" data-action="edge" data-side="${side}" ${locked}>Donner l’Avantage</button>` : ""}</header>
        ${list.map(p => row(state, p, gm)).join("") || `<p class="cofd-chase-empty">${gm ? "Glissez un acteur ici, ou ajoutez les tokens sélectionnés." : "Personne."}</p>`}
        ${gm ? `<button type="button" data-action="add" data-side="${side}"><i class="fa-solid fa-plus" inert></i> Ajouter les tokens sélectionnés</button>` : ""}
      </section>`;
    };
    const leads = running(state, "prey").map(p => leadOf(state, p)).filter(lead => lead !== null), worst = Math.min(...leads);
    const headline = !state.started ? "Préparation" : state.over ? "Poursuite terminée"
      : `Tour ${state.turn} · ${worst > 0 ? `la proie garde ${plural(worst)} d’avance` : worst < 0 ? `la proie a ${plural(-worst)} de retard` : "les deux camps sont à égalité"}`;
    const allRolled = running(state).every(p => p.rolled);
    const controls = gm ? `<div class="cofd-chase-tools">
        <label>Avance de départ<select name="headStart">${option(0, "Aucune", state.headStart)}${option(1, "1 tour", state.headStart)}${option(2, "2 tours ou plus", state.headStart)}</select></label>
        <label>Danger du lieu<select name="danger">${[0, 1, 2, 3].map(n => option(n, n ? `+${n}` : "Aucun", state.danger)).join("")}</select></label>
        ${state.started ? `<button type="button" data-action="contest" ${locked}>Tirer l’Avantage aux dés</button>
          <button type="button" class="${allRolled ? "cofd-chase-primary" : ""}" data-action="next" ${state.over ? "disabled" : ""}>Tour suivant</button>`
    : `<button type="button" class="cofd-chase-primary" data-action="start">Lancer la poursuite</button>`}
        <button type="button" data-action="reset">Nouvelle poursuite</button>
      </div>` : "";
    return `<h1 class="cofd-chase-headline" aria-live="polite">${headline}</h1>${controls}
      ${obstaclePanel(state, gm)}<div class="cofd-chase-sides">${column("prey")}${column("pursuer")}</div>`;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    if (!game.user.isGM) return;
    this.element.addEventListener("change", event => onChange(event).catch(error => ui.notifications.error(error.message)));
    // « toggle » ne remonte pas : écoute en capture.
    this.element.addEventListener("toggle", event => {
      const row = event.target.closest?.("[data-id]");
      if (row) openRows[event.target.open ? "add" : "delete"](row.dataset.id);
    }, true);
    this.element.addEventListener("dragover", event => { if (event.target.closest("[data-side]")) event.preventDefault(); });
    this.element.addEventListener("drop", event => onDrop(event).catch(error => ui.notifications.error(error.message)));
  }
}

const idOf = element => element.closest("[data-id]").dataset.id;
const change = (id, edit) => mutate(state => {
  const p = state.participants.find(q => q.id === id);
  if (p) edit(p);
  checkOver(state);
});

async function onChange({ target }) {
  const { name, value } = target, id = target.closest("[data-id]")?.dataset.id;
  const count = Math.max(0, Math.trunc(target.valueAsNumber) || 0);
  if (id) return change(id, p => {
    if (name === "successes") p.successes = count;
    if (name === "speed") p.speed = value === "" ? null : count;
    if (name === "territory") p.territory = Number(value);
    if (name === "tireless") p.tireless = target.checked;
  });
  if (name === "env") return mutate(state => { state.envs = Object.keys(ENVS).filter(key => (key === value ? target.checked : state.envs.includes(key))); });
  if (name === "obstacle" && value) return mutate(state => { if (!hasRolled(state)) setObstacle(state, value); });
  if (name === "headStart" || name === "danger") return mutate(state => { state[name] = Number(value); });
}

async function onDrop(event) {
  const side = event.target.closest("[data-side]")?.dataset.side;
  if (!side) return;
  event.preventDefault();
  const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
  const actor = data?.type === "Actor" ? await fromUuid(data.uuid) : null;
  if (!actor) return;
  if (actor.pack) return ui.notifications.warn("Importez d’abord cet acteur dans le monde.");
  await addParticipants(side, [{ actor }]);
}

function addSelected(side) {
  const tokens = canvas.tokens?.controlled.filter(token => token.actor) ?? [];
  if (!tokens.length) return ui.notifications.warn("Sélectionnez au moins un token.");
  return addParticipants(side, tokens.map(({ actor, document }) => ({ actor, name: document.name, img: document.texture.src })));
}

async function start() {
  const state = readState();
  if (!running(state, "prey").length || !running(state, "pursuer").length) return ui.notifications.warn("Il faut au moins une proie et un poursuivant.");
  await mutate(current => { startChase(current); if (!current.obstacle) drawObstacle(current); });
}

async function reset() {
  const state = readState();
  if (state.participants.length && !await foundry.applications.api.DialogV2.confirm({
    window: { title: "Nouvelle poursuite" }, content: "<p>Effacer la poursuite en cours et ses participants ?</p>", rejectClose: false
  })) return;
  openRows.clear();
  await mutate(current => { Object.assign(current, newChase(), { envs: current.envs }); });
}

let tracker;
export function openTracker() {
  tracker ??= new ChaseTracker();
  return tracker.render({ force: true });
}
export function refreshTracker() {
  if (tracker?.rendered) tracker.render();
}
