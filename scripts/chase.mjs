import { ACTIONS, ATTRS, DEFAULT_POOL, SIDES, SKILLS, canRoll, checkOver, effectsOf, matesOf, newChase, newParticipant, other, parsePool,
  poolBonus, refresh, resolveRoll, running, setsPool, speedOf } from "./rules.mjs";
import { costLabel, effectOf, passivesOf, payment, powersOf, remindersOf, toleranceOf } from "./powers.mjs";

export const MODULE_ID = "cofd-poursuite";
export const SETTING = "chase";
const esc = text => foundry.utils.escapeHTML(String(text ?? ""));
const signed = n => (n > 0 ? `+${n}` : `${n}`);

export const actorOf = p => fromUuidSync(p.uuid);

/** L'état enregistré, avec les Traits, Atouts et pouvoirs que les fiches ont maintenant. */
export function readState() {
  const state = { ...newChase(), ...foundry.utils.deepClone(game.settings.get(MODULE_ID, SETTING)) };
  state.participants = state.participants.map(p => {
    const actor = actorOf(p);
    return newParticipant(actor ? { ...p, stats: statsOf(actor), traits: passivesOf(actor) } : p);
  });
  refresh(state);
  return state;
}

/* ---------- État (écrit par un MJ, une modification à la fois) ---------- */

let queue = Promise.resolve();
/** Applique change(état) puis enregistre ; rend ce que change a rendu. */
export function mutate(change) {
  const run = async () => {
    const state = readState();
    const result = change(state);
    refresh(state);
    await game.settings.set(MODULE_ID, SETTING, state);
    return result;
  };
  const task = queue.then(run);
  queue = task.catch(() => {});
  return task;
}

const derived = (actor, key) => Number(actor.system.derivedTraits?.[key]?.final ?? actor.system.derivedTraits?.[key]?.value) || 0;
const statsOf = actor => ({ speed: derived(actor, "speed"), init: derived(actor, "initiativeMod"), size: derived(actor, "size") });

/** entries : [{ actor, name, img }]. Un même acteur n'est ajouté qu'une fois. */
export const addParticipants = (side, entries) => mutate(state => {
  for (const { actor, name, img } of entries) {
    if (state.participants.some(p => p.uuid === actor.uuid)) continue;
    state.participants.push(newParticipant({
      id: foundry.utils.randomID(), uuid: actor.uuid, name: name || actor.name, img: img || actor.img, side, stats: statsOf(actor), traits: passivesOf(actor)
    }));
  }
  checkOver(state);
});

/* ---------- Réserves ---------- */

/** Dés d'un acteur pour ces Traits. Les antagonistes sans compétences utilisent ce que leur fiche possède. */
function traitDice(actor, traits, bonus = 0) {
  if (actor.type === "character") return actor.assembleDicePool({ traits, diceBonus: bonus }).dicePool;
  if (actor.type === "simple_antagonist") return actor.assembleDicePool({ traits: traits.slice(0, 1), diceBonus: bonus }).dicePool;
  if (actor.type === "ephemeral") return actor.assembleDicePool({ traits: ["eph_physical.power", "eph_social.finesse"], diceBonus: bonus }).dicePool;
  return actor.getTraitValue("best_dice_pool") + bonus;
}
export const dicePoolOf = (actor, pool, bonus = 0) => traitDice(actor, parsePool(pool).traits, bonus);

/** Dés que l'adversaire oppose à un pouvoir : l'Attribut, plus la Tolérance surnaturelle ; la Résistance pour un être éphémère. */
function resistDice(actor, attribute, tolerance) {
  if (actor.type === "ephemeral") return actor.getTraitValue("eph_mental.resistance");
  return traitDice(actor, [attribute, tolerance && toleranceOf(actor)].filter(Boolean));
}

async function throwDice(actor, dicePool, flavor, { tenAgain = true, roteAction = false, exceptionalTarget = 5 } = {}) {
  const rollReturn = {};
  const message = await COFD.DiceRollerDialogue.rollToChat({ dicePool, flavor, tenAgain, roteAction, exceptionalTarget, actorOverride: actor, rollReturn });
  await game.dice3d?.waitFor3DAnimationByMessageID(message.id);
  const { total, dramaticFailure, exceptionalSuccess } = rollReturn.roll;
  return { successes: Math.max(0, total), dramatic: !!dramaticFailure, exceptional: !!exceptionalSuccess };
}

/* ---------- Jet d'un participant ---------- */

export const wait = (title, content, buttons, render) => foundry.applications.api.DialogV2.wait({
  window: { title }, position: { width: 480 }, content, buttons, render, rejectClose: false
});
const options = entries => entries.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");

const parkourOf = p => effectsOf(p).find(e => e.key === "parkour")?.rating ?? 0;
/** Usages de la Volonté ouverts à ce participant : [valeur, libellé]. */
function willOptions(p) {
  if (effectsOf(p).some(e => e.noWill)) return [["", "Impossible : Résigné"]];
  const list = [["", "Non"], ["dice", "+3 dés"]];
  if (parkourOf(p) >= 4) list.push(["rote", "Parkour •••• : jet d’Athlétisme routinier"]);
  if (parkourOf(p) >= 5) list.push(["flow", "Parkour ••••• : +3 succès en Athlétisme, après méditation"]);
  return list;
}

/** Le jet tel qu'il sera lancé, une fois les pouvoirs choisis en place. */
function planRoll(state, id, actor, { pool, extra, willpower, powers }) {
  const draft = foundry.utils.deepClone(state), p = draft.participants.find(q => q.id === id);
  // Seuls les pouvoirs sans jet sont acquis avant de lancer.
  for (const { key } of powers) {
    const power = powersOf(actor, p, draft).find(q => q.key === key);
    if (power && !power.pool && !power.onFoe) p.boosts.push(effectOf(actor, key));
  }
  const plan = poolBonus(draft, p, pool), athletic = pool.endsWith("+athletics");
  const will = ["rote", "flow"].includes(willpower) && !athletic ? "dice" : willpower;
  if (extra) plan.parts.push(["autre", extra]);
  if (will === "dice") plan.parts.push(["Volonté", 3]);
  const bonus = plan.bonus + extra + (will === "dice" ? 3 : 0);
  return {
    ...plan, rote: will === "rote", flow: will === "flow" ? 3 : 0, overdrive: effectsOf(p).some(e => e.overdrive),
    dice: plan.bySpeed ? speedOf(p) + bonus : dicePoolOf(actor, pool, bonus)
  };
}

function readChoice(form) {
  const { attr, skill, extra, willpower, guess, help } = form.elements;
  const picked = form.querySelector("[name=pool]:checked").value;
  return {
    pool: picked === "free" ? `${attr.value}+${skill.value}` : picked, extra: extra.valueAsNumber || 0, willpower: willpower.value, help: help?.value || null,
    guess: Number.isNaN(guess.valueAsNumber) ? null : guess.valueAsNumber,
    powers: Array.from(form.querySelectorAll("[name=power]:checked"), box => ({ key: box.value, target: form.elements[`target-${box.value}`]?.value ?? null }))
  };
}

const diceLabel = plan => `${plan.dice < 1 ? "dé de chance" : `${plan.dice} dé${plan.dice > 1 ? "s" : ""}`}${plan.tenAgain ? "" : ", sans 10 relancé"}`;

function askRoll(state, p, actor) {
  const { obstacle } = state, pools = [...new Set([state.imposed, ...(obstacle?.pools ?? [])])];
  const foes = running(state, other(p.side)), mates = matesOf(state, p), reminders = remindersOf(actor, p.vehicle);
  const rule = setsPool(state, p) ? "Ce camp a l’Avantage : votre choix devient la réserve du tour pour tous."
    : p.side === state.edge ? "Votre camp a l’Avantage : aucun malus à changer de réserve."
      : `Réserve imposée : ${parsePool(state.imposed).label}. Une autre réserve coûte des dés.`;
  const powers = powersOf(actor, p, state).map(power => {
    const cost = costLabel(power.cost), open = foes.filter(q => !q.boosts.some(b => b.key === power.key));
    if (power.onFoe && !open.length) return "";
    return `<div class="cofd-chase-power"><label><input type="checkbox" name="power" value="${power.key}"> <strong>${esc(power.label)}</strong>${cost ? ` (${cost})` : ""} : ${esc(power.text)}${power.pool ? " (sur un jet)" : ""}</label>
      ${power.onFoe ? `<select name="target-${power.key}" aria-label="Cible">${options(open.map(q => [q.id, esc(q.name)]))}</select>` : ""}</div>`;
  }).join("");
  return wait(`Poursuite — ${p.name}`, `
    ${obstacle ? `<p><strong>${esc(obstacle.name)}</strong> (${signed(obstacle.mod)}). ${esc(obstacle.text)}</p>` : ""}
    <p>${rule}</p>
    ${pools.map((pool, index) => `<label class="cofd-chase-pool"><input type="radio" name="pool" value="${pool}" ${index ? "" : "checked"}> ${parsePool(pool).label} <span data-pool="${pool}"></span></label>`).join("")}
    <label class="cofd-chase-pool"><input type="radio" name="pool" value="free"> Autre réserve <span data-pool="free"></span></label>
    <div class="form-group"><div class="form-fields">
      <select name="action" aria-label="Action">${options([["", "Action…"], ...Object.entries(ACTIONS)])}</select>
      <select name="attr" aria-label="Attribut">${options(Object.entries(ATTRS).map(([key, [, label]]) => [key, label]))}</select>
      <select name="skill" aria-label="Compétence">${options(Object.entries(SKILLS).map(([key, [, label]]) => [key, label]))}</select>
    </div></div>
    <p class="cofd-chase-parts" aria-live="polite"></p>
    ${powers ? `<fieldset><legend>Pouvoirs</legend><div class="cofd-chase-powers">${powers}</div></fieldset>` : ""}
    <div class="form-group"><label>Dépenser 1 Volonté</label><select name="willpower">${options(willOptions(p))}</select></div>
    ${mates.length ? `<div class="form-group"><label>Travail d’équipe</label><select name="help">${options([["", "Lancer pour soi"], ...mates.map(q => [q.id, `Aider ${esc(q.name)} : vos succès deviennent ses dés`])])}</select></div>` : ""}
    <div class="form-group"><label>Autre modificateur</label><input type="number" name="extra" value="0" step="1"></div>
    <div class="form-group"><label>Saisir l’Avantage : pari sur vos succès</label><input type="number" name="guess" min="0" step="1" placeholder="facultatif"></div>
    ${reminders.length ? `<details><summary>À voir avec le Conteur</summary>${reminders.map(text => `<p>${esc(text)}</p>`).join("")}</details>` : ""}`,
  [{ action: "roll", label: "Lancer", default: true, callback: (_event, button) => readChoice(button.form) }], (_event, dialog) => {
    const root = dialog.element, form = root.querySelector("form") ?? root, field = name => root.querySelector(`[name=${name}]`);
    const update = () => {
      const choice = readChoice(form), free = `${field("attr").value}+${field("skill").value}`;
      for (const span of root.querySelectorAll("[data-pool]"))
        span.textContent = `: ${diceLabel(planRoll(state, p.id, actor, { ...choice, pool: span.dataset.pool === "free" ? free : span.dataset.pool }))}`;
      const { parts, bySpeed } = planRoll(state, p.id, actor, choice);
      const text = [...(bySpeed ? ["Urhan : la Vitesse remplace la réserve"] : []), ...parts.map(([label, n]) => `${label} ${signed(n)}`)].join(", ");
      root.querySelector(".cofd-chase-parts").textContent = text && `Compris : ${text}.`;
    };
    root.addEventListener("change", ({ target }) => {
      if (target.name === "action" && target.value) [field("attr").value, field("skill").value] = target.value.split("+");
      // Choisir une action, un Attribut ou une Compétence coche « Autre réserve ».
      if (["action", "attr", "skill"].includes(target.name)) root.querySelector("[name=pool][value=free]").checked = true;
      update();
    });
    update();
  });
}

const effectButtons = (target, obstacle, extra = () => ({})) => {
  const suffer = { action: "suffer", label: "Subir la conséquence", callback: (_event, button) => ({ effect: "suffer", ...extra(button) }) };
  return target && target.successes < 1 ? [suffer]
    : [{ action: "lose", label: "Perdre 1 succès", default: true, callback: (_event, button) => ({ effect: "lose", ...extra(button) }) }, suffer];
};
const consequence = obstacle => (obstacle ? `<p>Conséquence : ${esc(obstacle.fail)}${damageText(obstacle.damage)}</p>` : "<p>Conséquence : au choix du Conteur.</p>");
export const damageText = code => (code ? ` (${code.slice(1)} dégât${code[1] > 1 ? "s" : ""} ${code[0] === "l" ? "létal" : "contondant"}${code[1] > 1 ? "s" : ""})`.replace("létals", "létaux") : "");

const busy = new Set();

export async function rollFor(id) {
  if (busy.has(id)) return;
  busy.add(id);
  try { while (await attemptRoll(id) === "again"); }
  finally { busy.delete(id); }
}

/** Rend "again" si la poursuite a changé pendant le choix et que ce participant peut toujours lancer. */
async function attemptRoll(id) {
  const state = readState(), p = state.participants.find(q => q.id === id), actor = p && actorOf(p);
  if (!actor?.isOwner || !canRoll(state, p)) return;
  if (!game.user.isGM && !game.users.activeGM) return ui.notifications.warn("Un MJ doit être connecté pour enregistrer le jet.");
  const choice = await askRoll(state, p, actor);
  if (!choice?.pool) return;

  // L'état a pu changer pendant que la fenêtre était ouverte.
  const now = readState(), me = now.participants.find(q => q.id === id);
  if (now.turn !== state.turn || now.edge !== state.edge || now.obstacle?.key !== state.obstacle?.key || !canRoll(now, me)
    // Un équipier qui fixe la réserve du tour ne change rien pour le camp qui a l'Avantage.
    || (now.imposed !== state.imposed && me.side !== now.edge)) {
    ui.notifications.warn("La poursuite a changé entre-temps.");
    return canRoll(now, me) ? "again" : undefined;
  }
  const known = powersOf(actor, me, now), chosen = choice.powers.map(pick => ({ ...pick, power: known.find(q => q.key === pick.key) })).filter(pick => pick.power);
  const { missing, update } = payment(actor, [...chosen.map(pick => pick.power.cost), choice.willpower ? { willpower: 1 } : {}]);
  if (missing) return ui.notifications.warn(`${p.name} n’a plus assez de ${missing}.`);
  if (Object.keys(update).length) await actor.update(update);

  const powers = [];
  let added = 0;
  for (const { key, target, power } of chosen) {
    let successes = 1;
    if (power.pool) {
      const foe = actorOf(now.participants.find(q => q.id === target) ?? {});
      const malus = power.minus && foe ? -resistDice(foe, power.minus, false) : 0;
      ({ successes } = await throwDice(actor, traitDice(actor, power.pool, malus), esc(power.label)));
      if (power.extra) added += successes;
    }
    powers.push({ key, target, successes });
  }
  const plan = planRoll(now, id, actor, { ...choice, powers });
  const rolled = await throwDice(actor, plan.dice,
    `Poursuite${now.obstacle ? ` — ${esc(now.obstacle.name)}` : ""} : ${parsePool(choice.pool).label}`, { tenAgain: plan.tenAgain, roteAction: plan.rote, exceptionalTarget: plan.exceptional });
  rolled.successes += added + plan.flow;
  rolled.exceptional ||= rolled.successes >= plan.exceptional;
  rolled.dramatic = !rolled.successes && (rolled.dramatic || plan.overdrive);

  const result = { ...rolled, pool: choice.pool, guess: choice.guess, effect: "lose", setback: null, powers, help: choice.help };
  const foes = running(now, other(me.side));
  // Qui aide un équipier ne joue pas sa propre course ce tour-ci.
  if (choice.help) { /* rien à choisir */ } else if (!rolled.successes) {
    const picked = await wait(`Échec — ${p.name}`, consequence(now.obstacle), effectButtons(me));
    if (picked) result.effect = picked.effect;
  } else if (rolled.exceptional && foes.length) {
    const target = foes.length > 1
      ? `<div class="form-group"><label>Adversaire freiné</label><select name="target">${options(foes.map(q => [q.id, esc(q.name)]))}</select></div>` : `<p>${esc(foes[0].name)} est freiné.</p>`;
    result.setback = await wait(`Succès exceptionnel — ${p.name}`, target + consequence(now.obstacle), effectButtons(foes.length > 1 ? null : foes[0], now.obstacle,
      button => ({ id: button.form.elements.target?.value ?? foes[0].id }))) || null;
  }
  if (game.user.isGM) await applyResult(id, now.turn, result);
  else game.socket.emit(`module.${MODULE_ID}`, { type: "roll", id, turn: now.turn, result });
}

/** Le joueur connecté dont c'est le personnage, sinon un autre propriétaire connecté. */
function playerOf(actor) {
  const players = game.users.filter(u => u.active && !u.isGM);
  return players.find(u => u.character?.uuid === actor.uuid) ?? players.find(u => actor.testUserPermission(u, "OWNER"));
}

let prompted = new Set();
/** Participants de ce joueur dont le tour d'agir vient de commencer. Chacun n'est signalé qu'une fois par tour. */
export function newTurns(state = readState()) {
  const ready = state.participants.filter(p => canRoll(state, p)), seen = prompted;
  prompted = new Set(ready.map(p => `${state.turn}:${p.id}`));
  return ready.filter(p => {
    const actor = actorOf(p);
    return !seen.has(`${state.turn}:${p.id}`) && actor && playerOf(actor) === game.user;
  }).map(p => p.id);
}

export async function onSocket({ type, id, turn, result } = {}, senderId) {
  if (type !== "roll" || game.user !== game.users.activeGM) return;
  const p = readState().participants.find(q => q.id === id), sender = game.users.get(senderId);
  if (!p || !sender || !actorOf(p)?.testUserPermission(sender, "OWNER") || !parsePool(result?.pool)) return;
  await applyResult(id, turn, result);
}

/** Vérifie les pouvoirs annoncés, lance la résistance des adversaires et rend leurs effets. */
async function applyPowers(id, turn, used) {
  const state = readState(), p = state.participants.find(q => q.id === id), actor = p && actorOf(p), boosts = [], lines = [];
  if (!actor || state.turn !== turn || !canRoll(state, p) || !Array.isArray(used)) return { boosts, lines };
  const known = powersOf(actor, p, state);
  for (const { key, target, successes: sent } of used.slice(0, known.length)) {
    const power = known.find(q => q.key === key), foe = state.participants.find(q => q.id === target);
    const successes = Math.clamp(Math.trunc(Number(sent)) || 0, 0, 50);
    if (!power || boosts.some(b => b.effect.key === key)) continue;
    if (power.onFoe && (foe?.side !== other(p.side) || foe.status !== "run")) continue;
    const name = `<strong>${esc(p.name)}</strong> — ${esc(power.label)}`;
    let won = successes > 0;
    if (won && power.resist && actorOf(foe)) won = successes > (await throwDice(actorOf(foe), resistDice(actorOf(foe), power.resist, true), `Résiste à ${esc(power.label)}`)).successes;
    if (power.extra) lines.push(`${name} : ${successes} succès de plus, le véhicule perd 1 Structure.`);
    else if (!won) lines.push(`${name} : sans effet.`);
    else {
      const effect = effectOf(actor, key, successes);
      boosts.push({ to: power.onFoe ? foe.id : id, effect });
      lines.push(`${name} : ${esc(power.text)}${power.onFoe ? ` (${esc(foe.name)})` : ""}.`);
    }
  }
  return { boosts, lines };
}

async function applyResult(id, turn, result) {
  let names;
  const { boosts, lines } = await applyPowers(id, turn, result.powers ?? []);
  const events = await mutate(state => {
    names = new Map(state.participants.map(p => [p.id, p]));
    return state.turn === turn ? resolveRoll(state, id, result, boosts) : [];
  });
  for (const event of events) {
    const who = names.get(event.id), name = `<strong>${esc(who?.name)}</strong>`;
    if (event.type === "gain") lines.push(`${name} progresse de ${event.successes} (${who.successes} / ${who.target}).`);
    if (event.type === "help") lines.push(`${name} aide <strong>${esc(names.get(event.mateId).name)}</strong> : ${event.dice ? `${signed(event.dice)} dés à son jet` : "sans résultat"}.`);
    if (event.type === "lose") lines.push(`${name} perd 1 succès.`);
    if (event.type === "dramatic") lines.push(`${name} : échec critique, le Conteur ajoute un État.`);
    if (event.type === "suffer") {
      lines.push(`${name} : ${esc(event.text) || "une complication, au choix du Conteur."}${damageText(event.damage)}`);
      if (event.damage) await actorOf(who)?.damage(Number(event.damage.slice(1)), event.damage[0] === "l" ? "lethal" : "bashing");
    }
    if (event.type === "escape") lines.push(`${name} sème ses poursuivants !`);
    if (event.type === "catch") lines.push(`${name} rattrape <strong>${esc(names.get(event.preyId).name)}</strong> et a droit à une action instantanée avant l’Initiative.`);
    if (event.type === "over") lines.push("<em>La poursuite est terminée.</em>");
  }
  if (lines.length) await say(lines.map(line => `<p>${line}</p>`).join(""));
}

export const say = content => ChatMessage.create({ speaker: { alias: "Poursuite" }, content });
export const sayObstacle = ({ name, text, env }) => say(`<p><strong>${esc(name)}</strong> (${esc(env)})</p><p>${esc(text)}</p>`);

/** Jet opposé pour l'Avantage : le meilleur de chaque camp, avec la réserve du moment. */
export async function contestEdge() {
  const state = readState(), scores = {};
  const pool = state.imposed ?? DEFAULT_POOL;
  for (const side of Object.keys(SIDES)) {
    const best = running(state, side).map(actorOf).filter(Boolean).map(actor => [actor, dicePoolOf(actor, pool)]).sort((a, b) => b[1] - a[1])[0];
    if (!best) return ui.notifications.warn("Il faut au moins une proie et un poursuivant.");
    scores[side] = (await throwDice(best[0], best[1], `Avantage : ${parsePool(pool).label}`)).successes;
  }
  if (scores.prey === scores.pursuer) return ui.notifications.info("Égalité : l’Avantage ne change pas de camp.");
  return mutate(current => { current.edge = scores.prey > scores.pursuer ? "prey" : "pursuer"; });
}

/** « Prendre l'avantage » : au départ, chaque adversaire lance Astuce + Calme. Rend ceux qui se laissent surprendre. */
export async function rollStartled() {
  const state = readState(), startled = [];
  for (const side of Object.keys(SIDES)) {
    if (!running(state, side).some(p => effectsOf(p).some(e => e.edge))) continue;
    for (const foe of running(state, other(side))) {
      const actor = actorOf(foe);
      if (actor && !(await throwDice(actor, traitDice(actor, [ATTRS.wit[0], ATTRS.com[0]]), "Surpris par la poursuite ? Astuce + Calme")).successes) startled.push(foe.id);
    }
  }
  return startled;
}
