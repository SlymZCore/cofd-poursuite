import { ENVS, OBSTACLES, TWISTS } from "./obstacles.mjs";

// CofD, p. 84-86. Aucune dépendance à Foundry ici.
export const ATTRS = {
  int: ["attributes_mental.intelligence", "Intelligence"], wit: ["attributes_mental.wits", "Astuce"], res: ["attributes_mental.resolve", "Résolution"],
  str: ["attributes_physical.strength", "Force"], dex: ["attributes_physical.dexterity", "Dextérité"], sta: ["attributes_physical.stamina", "Vigueur"],
  pre: ["attributes_social.presence", "Présence"], man: ["attributes_social.manipulation", "Manipulation"], com: ["attributes_social.composure", "Calme"]
};
const skills = (group, labels) => Object.entries(labels).map(([key, label]) => [key, [`${group}.${key}`, label]]);
export const SKILLS = Object.fromEntries([
  ...skills("skills_physical", { athletics: "Athlétisme", brawl: "Bagarre", drive: "Conduite", firearms: "Armes à feu", larceny: "Larcin", stealth: "Discrétion", survival: "Survie", weaponry: "Armes blanches" }),
  ...skills("skills_social", { animalKen: "Animaux", empathy: "Empathie", expression: "Expression", intimidation: "Intimidation", persuasion: "Persuasion", socialize: "Entregent", streetwise: "Conn. de la rue", subterfuge: "Subterfuge" }),
  ...skills("skills_mental", { academics: "Érudition", computer: "Informatique", crafts: "Artisanat", investigation: "Investigation", medicine: "Médecine", occult: "Occultisme", politics: "Politique", science: "Science" })
]);
export const SIDES = { prey: "Proie", pursuer: "Poursuivant" };
export const DEFAULT_POOL = "dex+athletics";
export const other = side => (side === "prey" ? "pursuer" : "prey");

/** "dex+athletics" → { traits, label }, ou null si la réserve n'existe pas. */
export function parsePool(pool) {
  const [attr, skill, ...rest] = String(pool).split("+");
  if (rest.length || !Object.hasOwn(ATTRS, attr) || !Object.hasOwn(SKILLS, skill)) return null;
  return { traits: [ATTRS[attr][0], SKILLS[skill][0]], label: `${ATTRS[attr][1]} + ${SKILLS[skill][1]}` };
}

export const newChase = () => ({
  started: false, over: false, turn: 1, edge: "prey", headStart: 0, danger: 0,
  envs: ["urbain", "humains"], obstacle: null, imposed: DEFAULT_POOL, seen: [], participants: []
});
export const newParticipant = data => ({
  territory: 0, tireless: false, speed: null, successes: 0, target: 5, detail: "", off: 0,
  rolled: false, guessed: false, status: "run", ...data
});

export const running = (state, side) => state.participants.filter(p => p.status === "run" && (!side || p.side === side));
const speedOf = p => p.speed ?? p.stats.speed;

/** Succès à réunir : 5, plus le modificateur le plus fort de chaque catégorie. */
export function targetOf(p, opponents, { headStart = 0, danger = 0 } = {}) {
  const parts = [];
  const add = (label, value) => { if (value) parts.push([label, value]); };
  if (opponents.length) {
    const mine = speedOf(p), theirs = Math.max(...opponents.map(speedOf));
    if (theirs > mine) {
      const ratio = theirs / Math.max(1, mine);
      add("adversaire plus rapide", ratio >= 10 ? 5 : ratio >= 2 ? 3 : 1);
    }
    const init = p.stats.init, foe = Math.max(...opponents.map(o => o.stats.init));
    if (init > foe) {
      const ratio = init / Math.max(1, foe);
      add("meilleure Initiative", ratio >= 3 ? -3 : ratio >= 2 ? -2 : -1);
    }
    if (opponents.every(o => p.stats.size < o.stats.size)) add("plus petit", -1);
    if (opponents.some(o => o.tireless)) add("adversaire infatigable", 2);
  }
  add("connaît le terrain", p.territory);
  add("lieu dangereux", danger);
  if (p.side === "pursuer") add("avance de la proie", headStart);
  return { target: Math.max(1, parts.reduce((sum, [, value]) => sum + value, 5)), parts };
}

export function refresh(state) {
  for (const p of running(state)) {
    const { target, parts } = targetOf(p, running(state, other(p.side)), state);
    p.target = target;
    p.detail = ["Base 5", ...parts.map(([label, value]) => `${label} ${value > 0 ? "+" : ""}${value}`)].join(", ");
  }
}

const remaining = p => p.target - p.successes;

/** Avance (positive) ou retard (négatif), en succès, sur le meilleur adversaire ; null sans adversaire. */
export function leadOf(state, p) {
  const foes = running(state, other(p.side));
  return foes.length && p.status === "run" ? Math.min(...foes.map(remaining)) - remaining(p) : null;
}

export const hasRolled = state => state.participants.some(p => p.rolled);

export function canRoll(state, p) {
  if (!state.started || state.over || !p || p.status !== "run" || p.rolled) return false;
  return p.side === state.edge || running(state, state.edge).every(q => q.rolled);
}

/** Le premier à lancer dans le camp qui a l'Avantage fixe la réserve du tour. */
export const setsPool = (state, p) => p.side === state.edge && !hasRolled(state);

/** Malus et perte du 10 relancé pour qui s'écarte de la réserve imposée. */
export function deviation(state, p, pool) {
  return p.side !== state.edge && pool !== state.imposed ? { penalty: -(p.off + 1), tenAgain: false } : { penalty: 0, tenAgain: true };
}

function setback(state, p, effect, events) {
  if (effect === "lose" && p.successes > 0) {
    p.successes -= 1;
    events.push({ type: "lose", id: p.id });
  } else events.push({ type: "suffer", id: p.id, text: state.obstacle?.fail ?? "", damage: state.obstacle?.damage ?? "" });
}

/** Applique un jet. result : { pool, successes, exceptional, dramatic, guess, effect, setback: { id, effect } }. */
export function resolveRoll(state, id, result) {
  const p = state.participants.find(q => q.id === id);
  if (!canRoll(state, p)) return [];
  const events = [], successes = Math.max(0, Math.trunc(Number(result.successes)) || 0);
  if (setsPool(state, p)) state.imposed = result.pool;
  else if (deviation(state, p, result.pool).penalty) p.off += 1;
  p.rolled = true;
  p.guessed = result.guess === successes;

  if (!successes) {
    if (result.dramatic) events.push({ type: "dramatic", id });
    setback(state, p, result.effect, events);
    return events;
  }
  p.successes += successes;
  events.push({ type: "gain", id, successes });
  const victim = result.exceptional && state.participants.find(q => q.id === result.setback?.id);
  if (victim && victim.side !== p.side && victim.status === "run") setback(state, victim, result.setback.effect, events);
  if (p.successes >= p.target) {
    if (p.side === "prey") {
      p.status = "escaped";
      events.push({ type: "escape", id });
    } else {
      // Plusieurs proies : c'est la plus en retard qui est rattrapée.
      const caught = running(state, "prey").sort((a, b) => remaining(b) - remaining(a))[0];
      p.status = "won";
      if (caught) {
        caught.status = "caught";
        events.push({ type: "catch", id, preyId: caught.id });
      }
    }
    checkOver(state);
    if (state.over) events.push({ type: "over" });
  }
  refresh(state);
  return events;
}

export function checkOver(state) {
  state.over = state.started && !(running(state, "prey").length && running(state, "pursuer").length);
}

export function drawObstacle(state, random = Math.random) {
  const all = state.envs.flatMap(env => (OBSTACLES[env] ?? []).map((_, index) => `${env}:${index}`));
  if (!all.length) return null;
  let free = all.filter(key => !state.seen.includes(key));
  if (!free.length) {
    state.seen = [];
    free = all;
  }
  const pick = list => list[Math.floor(random() * list.length)];
  const key = pick(free);
  state.seen.push(key);
  return setObstacle(state, key, random() < 0.35 ? pick(TWISTS) : null);
}

export function setObstacle(state, key, twist = null) {
  const [env, index] = key.split(":"), row = OBSTACLES[env]?.[index];
  if (!row) return null;
  const [name, text, pools, mod, fail, damage = ""] = row;
  state.obstacle = {
    key, env: ENVS[env], name, text: twist ? `${text} ${twist[0]}` : text, pools: pools.split(" "),
    mod: mod + (twist?.[1] ?? 0), fail, damage
  };
  state.imposed = state.obstacle.pools[0];
  return state.obstacle;
}

export function startChase(state) {
  refresh(state);
  const fastest = side => Math.max(...running(state, side).map(speedOf));
  state.edge = fastest("pursuer") > fastest("prey") ? "pursuer" : "prey";
  Object.assign(state, { started: true, over: false, turn: 1 });
}

export function nextTurn(state) {
  // « Saisir l'Avantage » : si les deux camps (ou aucun) ont vu juste, il ne change pas de mains.
  const right = side => state.participants.some(p => p.side === side && p.guessed);
  if (right("prey") !== right("pursuer")) state.edge = right("prey") ? "prey" : "pursuer";
  for (const p of state.participants) p.rolled = p.guessed = false;
  state.obstacle = null;
  state.imposed = DEFAULT_POOL;
  state.turn += 1;
  refresh(state);
}
