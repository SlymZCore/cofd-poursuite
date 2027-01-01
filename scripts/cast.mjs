import { SIDES } from "./rules.mjs";
import { addParticipants, readState, wait } from "./chase.mjs";

const esc = text => foundry.utils.escapeHTML(String(text ?? ""));
const plain = text => String(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const option = (value, label) => `<option value="${esc(value)}">${esc(label)}</option>`;

/* ---------- Choisir des personnages du monde ---------- */

/** Acteurs qui ne courent pas encore : ceux des joueurs d'abord, puis par nom. */
export function candidates(state) {
  const taken = new Set(state.participants.map(p => p.uuid));
  return game.actors.filter(actor => !taken.has(actor.uuid))
    .sort((a, b) => Number(!!b.hasPlayerOwner) - Number(!!a.hasPlayerOwner) || a.name.localeCompare(b.name, "fr"));
}

export async function pickActors(side) {
  const actors = candidates(readState());
  if (!actors.length) return ui.notifications.warn("Tous les personnages du monde sont déjà dans la poursuite.");
  const rows = actors.map(actor => `<label class="cofd-chase-pick" data-name="${esc(plain(`${actor.name} ${actor.folder?.name ?? ""}`))}">
      <input type="checkbox" name="actor" value="${actor.uuid}"><img src="${esc(actor.img)}" alt="" loading="lazy"><span>${esc(actor.name)}</span>
      <small>${esc(actor.hasPlayerOwner ? "Joueur" : actor.folder?.name ?? "")}</small></label>`).join("");
  const picked = await wait(`Ajouter — ${SIDES[side]}s`, `
    <input type="search" class="cofd-chase-search" placeholder="Rechercher un nom ou un dossier…" aria-label="Rechercher" autofocus>
    <div class="cofd-chase-list">${rows}</div>`,
  [{ action: "add", label: "Ajouter", default: true, callback: (_event, button) => ({ uuids: Array.from(button.form.querySelectorAll("[name=actor]:checked"), box => box.value) }) }],
  (_event, dialog) => {
    const search = dialog.element.querySelector(".cofd-chase-search");
    search.addEventListener("input", () => {
      const text = plain(search.value.trim());
      for (const row of dialog.element.querySelectorAll(".cofd-chase-pick")) row.hidden = !row.dataset.name.includes(text);
    });
  });
  const chosen = actors.filter(actor => picked?.uuids?.includes(actor.uuid));
  if (chosen.length) await addParticipants(side, chosen.map(actor => ({ actor })));
}

/* ---------- Créer un PNJ avec PNJ Express ---------- */

const NATURES = {
  mortal: "Humain", hunter: "Chasseur de monstres", wolfblooded: "Sang-de-Loup", ghoul: "Goule", werewolf: "Uratha", vampire: "Vampire",
  mage: "Mage", demon: "Déchu", spirit: "Esprit", ghost: "Fantôme", angel: "Ange", nightmare: "Cauchemar bref"
};
export function npcExpress() {
  const module = game.modules.get("cofd-npc-express");
  return module?.active && module.api?.createNPC ? module.api : null;
}
const tierOptions = (api, nature) => Object.entries(api.powerOptionsFor(nature)).map(([id, label]) => option(id, label)).join("");
const archetypeOptions = (api, nature) => option("", "Au hasard") + Object.entries(api.archetypesFor(nature))
  .sort(([, a], [, b]) => a.label.localeCompare(b.label, "fr")).map(([id, role]) => option(id, role.label)).join("");

let creating = false;
export async function createQuick(side) {
  const api = npcExpress();
  if (!api || creating) return;
  const choice = await wait(`PNJ rapide — ${SIDES[side]}s`, `
    <div class="form-group"><label>Nature</label><select name="nature">${Object.entries(NATURES).map(([id, label]) => option(id, label)).join("")}</select></div>
    <div class="form-group"><label>Puissance</label><select name="tier">${tierOptions(api, "mortal")}</select></div>
    <div class="form-group"><label>Archétype</label><select name="archetype">${archetypeOptions(api, "mortal")}</select></div>
    <div class="form-group"><label>Nom</label><input type="text" name="name" maxlength="90" placeholder="Nom automatique"></div>
    <div class="form-group"><label>Combien</label><input type="number" name="count" value="1" min="1" max="6" step="1"></div>
    <p>Les fiches sont créées dans l’onglet Acteurs.</p>`,
  [{ action: "create", label: "Créer et ajouter", default: true, callback: (_event, button) => {
    const { nature, tier, archetype, name, count } = button.form.elements;
    return { nature: nature.value, tier: tier.value, archetype: archetype.value, name: name.value.trim(), count: Math.min(6, Math.max(1, Math.trunc(count.valueAsNumber) || 1)) };
  } }], (_event, dialog) => {
    const field = name => dialog.element.querySelector(`[name=${name}]`);
    field("nature").addEventListener("change", ({ target }) => {
      field("tier").innerHTML = tierOptions(api, target.value);
      field("archetype").innerHTML = archetypeOptions(api, target.value);
    });
  });
  if (!choice?.nature) return;
  creating = true;
  const made = [];
  try {
    ui.notifications.info("PNJ Express prépare la fiche…");
    const { nature, tier, name, count } = choice, roles = Object.keys(api.archetypesFor(nature));
    for (let i = 1; i <= count; i++) made.push(await api.createNPC({
      nature, tier, archetype: choice.archetype || roles[Math.floor(Math.random() * roles.length)], name: name && count > 1 ? `${name} ${i}` : name
    }));
  } catch (error) {
    console.error("cofd-poursuite", error);
    ui.notifications.error(`PNJ Express : ${error.message}`);
  } finally {
    creating = false;
  }
  // Une fiche déjà créée rejoint la course même si la suivante a échoué.
  if (made.length) await addParticipants(side, made.map(actor => ({ actor })));
}
