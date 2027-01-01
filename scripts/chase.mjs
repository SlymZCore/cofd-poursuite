import { ATTRS, DEFAULT_POOL, SIDES, SKILLS, canRoll, checkOver, deviation, newChase, newParticipant, other, parsePool,
  refresh, resolveRoll, running, setsPool } from "./rules.mjs";

export const MODULE_ID = "cofd-poursuite";
export const SETTING = "chase";
const esc = text => foundry.utils.escapeHTML(String(text ?? ""));
const signed = n => (n > 0 ? `+${n}` : `${n}`);

export const readState = () => ({ ...newChase(), ...foundry.utils.deepClone(game.settings.get(MODULE_ID, SETTING)) });
export const actorOf = p => fromUuidSync(p.uuid);

/* ---------- État (écrit par un MJ, une modification à la fois) ---------- */

let queue = Promise.resolve();
/** Applique change(état) puis enregistre ; rend ce que change a rendu. */
export function mutate(change) {
  const run = async () => {
    const state = readState();
    for (const p of state.participants) {
      const actor = actorOf(p);
      if (actor) p.stats = statsOf(actor);
    }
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
      id: foundry.utils.randomID(), uuid: actor.uuid, name: name || actor.name, img: img || actor.img, side, stats: statsOf(actor)
    }));
  }
  checkOver(state);
});

/* ---------- Réserves ---------- */

/** Réserve d'un acteur. Les antagonistes sans compétences utilisent ce que leur fiche possède. */
export function dicePoolOf(actor, pool, bonus = 0) {
  const { traits } = parsePool(pool);
  const value = key => actor.getTraitValue(key);
  if (actor.type === "character") return actor.assembleDicePool({ traits, diceBonus: bonus }).dicePool;
  if (actor.type === "simple_antagonist") return actor.assembleDicePool({ traits: traits.slice(0, 1), diceBonus: bonus }).dicePool;
  if (actor.type === "ephemeral") return actor.assembleDicePool({ traits: ["eph_physical.power", "eph_social.finesse"], diceBonus: bonus }).dicePool;
  return value("best_dice_pool") + bonus;
}

async function throwDice(actor, dicePool, flavor, tenAgain = true) {
  const rollReturn = {};
  const message = await COFD.DiceRollerDialogue.rollToChat({ dicePool, flavor, tenAgain, actorOverride: actor, rollReturn });
  await game.dice3d?.waitFor3DAnimationByMessageID(message.id);
  const { total, dramaticFailure, exceptionalSuccess } = rollReturn.roll;
  return { successes: Math.max(0, total), dramatic: !!dramaticFailure, exceptional: !!exceptionalSuccess };
}

/* ---------- Jet d'un participant ---------- */

export const wait = (title, content, buttons, render) => foundry.applications.api.DialogV2.wait({
  window: { title }, position: { width: 480 }, content, buttons, render, rejectClose: false
});
const options = entries => entries.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");

function askRoll(state, p, actor) {
  const leader = setsPool(state, p), { obstacle } = state;
  const pools = [...new Set([state.imposed, ...(obstacle?.pools ?? [])])];
  const mod = obstacle?.mod ?? 0;
  const rows = pools.map((pool, index) => {
    const { penalty } = leader ? { penalty: 0 } : deviation(state, p, pool);
    return `<label class="cofd-chase-pool"><input type="radio" name="pool" value="${pool}" ${index ? "" : "checked"}>
      ${parsePool(pool).label} : ${dicePoolOf(actor, pool, mod + penalty)} dés${penalty ? ` (${penalty}, sans 10 relancé)` : ""}</label>`;
  });
  const freePenalty = p.side === state.edge ? 0 : -(p.off + 1);
  const rule = leader ? "Ce camp a l’Avantage : votre choix devient la réserve du tour pour tous."
    : p.side === state.edge ? "Votre camp a l’Avantage : aucun malus à changer de réserve."
      : `Réserve imposée : ${parsePool(state.imposed).label}. Une autre réserve coûte des dés.`;
  return wait(`Poursuite — ${p.name}`, `
    ${obstacle ? `<p><strong>${esc(obstacle.name)}</strong> (${signed(mod)}). ${esc(obstacle.text)}</p>` : ""}
    <p>${rule}</p>${rows.join("")}
    <label class="cofd-chase-pool"><input type="radio" name="pool" value="free"> Autre réserve${freePenalty ? ` (${freePenalty}, sans 10 relancé)` : ""}</label>
    <div class="form-group"><div class="form-fields">
      <select name="attr" aria-label="Attribut">${options(Object.entries(ATTRS).map(([key, [, label]]) => [key, label]))}</select>
      <select name="skill" aria-label="Compétence">${options(Object.entries(SKILLS).map(([key, [, label]]) => [key, label]))}</select>
    </div></div>
    <div class="form-group"><label>Autre modificateur</label><input type="number" name="extra" value="0" step="1"></div>
    <label><input type="checkbox" name="willpower"> Dépenser 1 Volonté (+3)</label>
    <div class="form-group"><label>Saisir l’Avantage : pari sur vos succès</label><input type="number" name="guess" min="0" step="1" placeholder="facultatif"></div>`,
  [{ action: "roll", label: "Lancer", default: true, callback: (_event, button) => {
    const { attr, skill, extra, willpower, guess } = button.form.elements;
    const picked = button.form.querySelector("[name=pool]:checked").value;
    return {
      pool: picked === "free" ? `${attr.value}+${skill.value}` : picked, extra: extra.valueAsNumber || 0,
      willpower: willpower.checked, guess: Number.isNaN(guess.valueAsNumber) ? null : guess.valueAsNumber
    };
  } }], (_event, dialog) => {
    // Choisir un attribut ou une compétence coche « Autre réserve ».
    for (const select of dialog.element.querySelectorAll("[name=attr], [name=skill]"))
      select.addEventListener("change", () => { dialog.element.querySelector("[name=pool][value=free]").checked = true; });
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
  if (choice.willpower) {
    const will = Number(actor.system.willpower?.value) || 0;
    if (will < 1) return ui.notifications.warn(`${p.name} n’a plus de Volonté.`);
    await actor.update({ "system.willpower.value": will - 1 });
  }
  const { penalty, tenAgain } = setsPool(now, me) ? { penalty: 0, tenAgain: true } : deviation(now, me, choice.pool);
  const bonus = (now.obstacle?.mod ?? 0) + penalty + choice.extra + (choice.willpower ? 3 : 0);
  const rolled = await throwDice(actor, dicePoolOf(actor, choice.pool, bonus),
    `Poursuite${now.obstacle ? ` — ${esc(now.obstacle.name)}` : ""} : ${parsePool(choice.pool).label}`, tenAgain);

  const result = { ...rolled, pool: choice.pool, guess: choice.guess, effect: "lose", setback: null };
  const foes = running(now, other(me.side));
  if (!rolled.successes) {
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

async function applyResult(id, turn, result) {
  let names;
  const events = await mutate(state => {
    names = new Map(state.participants.map(p => [p.id, p]));
    return state.turn === turn ? resolveRoll(state, id, result) : [];
  });
  const lines = [];
  for (const event of events) {
    const who = names.get(event.id), name = `<strong>${esc(who?.name)}</strong>`;
    if (event.type === "gain") lines.push(`${name} progresse de ${event.successes} (${who.successes} / ${who.target}).`);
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
