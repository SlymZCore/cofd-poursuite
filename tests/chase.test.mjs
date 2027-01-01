import test from "node:test";
import assert from "node:assert/strict";
import { ENVS, OBSTACLES } from "../scripts/obstacles.mjs";
import * as R from "../scripts/rules.mjs";

/* ---------- Faux Foundry ---------- */
let stored, answers = [], rolls = [], pools = [], messages = [], warnings = [], emitted = [];
const actors = new Map(), gm = { id: "gm", isGM: true }, player = { id: "p", isGM: false };
globalThis.foundry = {
  utils: { escapeHTML: s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), deepClone: structuredClone, randomID: () => Math.random().toString(36).slice(2) },
  applications: { api: { DialogV2: { wait: async ({ buttons }) => {
    assert.ok(answers.length, "fenêtre inattendue");
    const answer = answers.shift();
    if (answer === null) return null;
    const button = buttons.find(b => b.action === answer.action);
    assert.ok(button, `bouton ${answer.action} absent`);
    return button.callback(null, { form: answer.form ?? { elements: {} } }) ?? button.action;
  } } } }
};
globalThis.ui = { notifications: { warn: m => { warnings.push(m); }, info: () => {} } };
globalThis.game = {
  user: gm, users: Object.assign(new Map([["gm", gm], ["p", player]]), { activeGM: gm }),
  settings: { get: () => stored, set: async (_m, _k, value) => { stored = structuredClone(value); } },
  socket: { emit: (_channel, data) => emitted.push(structuredClone(data)) }
};
globalThis.fromUuidSync = uuid => actors.get(uuid);
globalThis.ChatMessage = { getSpeaker: () => ({}), create: async m => { messages.push(m.content); } };
globalThis.COFD = { DiceRollerDialogue: { rollToChat: async ({ dicePool, tenAgain, rollReturn }) => {
  pools.push([dicePool, tenAgain]);
  const n = rolls.shift();
  rollReturn.roll = { total: Math.max(0, n), exceptionalSuccess: n >= 5, dramaticFailure: n < 0 };
  return { id: "m" };
} } };
const C = await import("../scripts/chase.mjs");

function actor(uuid, { speed = 10, init = 5, size = 5, dice = 6, owner = null } = {}) {
  const a = { uuid, name: uuid, img: "", type: "character", isOwner: true, hurt: [],
    system: { derivedTraits: { speed: { final: speed }, initiativeMod: { final: init }, size: { final: size } }, willpower: { value: 2 } },
    assembleDicePool: ({ diceBonus }) => ({ dicePool: dice + diceBonus }),
    testUserPermission: user => user === owner, damage: async (n, type) => { a.hurt.push([n, type]); },
    update: async data => { a.system.willpower.value = data["system.willpower.value"]; } };
  actors.set(uuid, a);
  return a;
}
const rollForm = ({ pool, guess = NaN, extra = 0, willpower = false }) => ({ action: "roll", form: {
  querySelector: () => ({ value: pool }),
  elements: { attr: { value: "dex" }, skill: { value: "athletics" }, extra: { valueAsNumber: extra }, willpower: { checked: willpower }, guess: { valueAsNumber: guess } }
} });
async function setup({ preys = [["A"]], pursuers = [["B"]], edge = "prey" } = {}) {
  actors.clear(); answers = []; rolls = []; pools = []; messages = []; warnings = []; emitted = []; stored = R.newChase(); game.user = gm;
  for (const [uuid, data] of [...preys, ...pursuers]) actor(uuid, data);
  await C.addParticipants("prey", preys.map(([id]) => ({ actor: actors.get(id) })));
  await C.addParticipants("pursuer", pursuers.map(([id]) => ({ actor: actors.get(id) })));
  await C.mutate(s => { R.startChase(s); s.edge = edge; R.setObstacle(s, "urbain:0"); });
}
const get = uuid => stored.participants.find(p => p.uuid === uuid);
const go = uuid => C.rollFor(get(uuid).id);
const P = (side, stats = {}, extra = {}) => R.newParticipant({ id: side + Math.random(), side, stats: { speed: 10, init: 5, size: 5, ...stats }, ...extra });

/* ---------- Règles ---------- */
test("chaque obstacle est complet et ses réserves existent", () => {
  assert.deepEqual(Object.keys(OBSTACLES), Object.keys(ENVS));
  const names = new Set();
  for (const [env, rows] of Object.entries(OBSTACLES)) for (const [name, text, list, mod, fail, damage = ""] of rows) {
    assert.ok(text && fail && Number.isInteger(mod), `${env}/${name}`);
    assert.ok(!names.has(name), `doublon ${name}`); names.add(name);
    assert.match(damage, /^([cl][1-9])?$/);
    const pools = list.split(" ");
    assert.equal(new Set(pools).size, pools.length);
    for (const pool of pools) assert.ok(R.parsePool(pool), `${name} : ${pool}`);
  }
  assert.equal(R.parsePool("dex+__proto__"), null);
  assert.equal(R.parsePool("dex+athletics+<b>"), null);
});

test("cible : modificateurs du livre, un seul par catégorie", () => {
  const t = (p, foes, options) => R.targetOf(p, foes, options).target;
  assert.equal(t(P("prey"), [P("pursuer")]), 5);
  assert.equal(t(P("prey"), [P("pursuer", { speed: 11 })]), 6);
  assert.equal(t(P("prey"), [P("pursuer", { speed: 20 })]), 8);
  assert.equal(t(P("prey"), [P("pursuer", { speed: 100 })]), 10);
  assert.equal(t(P("prey", { init: 6 }), [P("pursuer")]), 4);
  assert.equal(t(P("prey", { init: 10 }), [P("pursuer")]), 3);
  assert.equal(t(P("prey", { init: 15 }), [P("pursuer")]), 2);
  assert.equal(t(P("prey", { size: 4 }), [P("pursuer")]), 4);
  assert.equal(t(P("prey"), [P("pursuer", {}, { tireless: true })], { danger: 2 }), 9);
  assert.equal(t(P("prey", {}, { territory: -3 }), [P("pursuer")], { headStart: 2 }), 2);
  assert.equal(t(P("pursuer"), [P("prey")], { headStart: 2 }), 7);
  assert.equal(t(P("prey", { init: 15, size: 3 }, { territory: -3 }), [P("pursuer")]), 1);
  assert.equal(t(P("prey", {}, { speed: 60 }), [P("pursuer", { speed: 20 })]), 5);
});

test("le générateur respecte les décors et ne répète rien avant d'avoir tout sorti", () => {
  const state = { ...R.newChase(), envs: ["nature"] }, seen = new Set();
  for (let i = 0; i < OBSTACLES.nature.length; i++) seen.add(R.drawObstacle(state).key);
  assert.equal(seen.size, OBSTACLES.nature.length);
  assert.ok([...seen].every(key => key.startsWith("nature:")));
  assert.ok(R.drawObstacle(state));
  assert.equal(R.drawObstacle({ ...state, envs: [] }), null);
});

/* ---------- Déroulement ---------- */
test("le camp avec l'Avantage lance d'abord et impose sa réserve ; s'en écarter coûte de plus en plus", async () => {
  await setup();
  await go("B");
  assert.equal(pools.length, 0);
  answers = [rollForm({ pool: "wit+streetwise" })]; rolls = [2];
  await go("A");
  assert.equal(stored.imposed, "wit+streetwise");
  assert.equal(get("A").successes, 2);
  answers = [rollForm({ pool: "str+athletics" })]; rolls = [1];
  await go("B");
  assert.deepEqual(pools, [[6, true], [5, false]]);
  assert.equal(R.leadOf(stored, get("A")), 1);
  assert.equal(R.leadOf(stored, get("B")), -1);
  await C.mutate(s => { R.nextTurn(s); });
  assert.equal(R.deviation(stored, get("B"), "str+brawl").penalty, -2);
});

test("échec : perdre 1 succès, ou subir la conséquence et ses dégâts", async () => {
  await setup();
  await C.mutate(s => { s.participants[0].successes = 2; });
  answers = [rollForm({ pool: "str+athletics" }), { action: "lose" }]; rolls = [0];
  await go("A");
  assert.equal(get("A").successes, 1);
  answers = [rollForm({ pool: "str+athletics" }), { action: "suffer" }]; rolls = [-1];
  await go("B");
  assert.deepEqual(actors.get("B").hurt, [[1, "lethal"]]);
  assert.match(messages.at(-1), /échec critique/);
});

test("proie : atteindre sa cible met fin à la poursuite avant le jet adverse ; Volonté dépensée", async () => {
  await setup();
  answers = [rollForm({ pool: "str+athletics", willpower: true }), null]; rolls = [5];
  await go("A");
  assert.equal(get("A").status, "escaped");
  assert.equal(stored.over, true);
  assert.equal(actors.get("A").system.willpower.value, 1);
  assert.equal(pools[0][0], 9);
  await go("B");
  assert.equal(pools.length, 1);
});

test("poursuivant : la proie la plus en retard est rattrapée, l'autre continue", async () => {
  await setup({ preys: [["A"], ["A2"]], pursuers: [["B"], ["B2"]], edge: "pursuer" });
  await C.mutate(s => { s.participants.find(p => p.uuid === "A").successes = 3; s.participants.find(p => p.uuid === "B").successes = 4; });
  answers = [rollForm({ pool: "str+athletics" })]; rolls = [1];
  await go("B");
  assert.equal(get("A2").status, "caught");
  assert.equal(get("A").status, "run");
  assert.equal(stored.over, false);
});

test("succès exceptionnel : freine l'adversaire choisi", async () => {
  await setup({ pursuers: [["B"], ["B2"]] });
  await C.mutate(s => { s.danger = 3; s.participants.find(p => p.uuid === "B2").successes = 2; });
  answers = [rollForm({ pool: "str+athletics" }), { action: "lose", form: { elements: { target: { value: get("B2").id } } } }]; rolls = [5];
  await go("A");
  assert.equal(get("B2").successes, 1);
  assert.equal(get("A").status, "run");
});

test("Saisir l'Avantage : le pari juste d'un seul camp le fait changer de mains", async () => {
  await setup();
  answers = [rollForm({ pool: "str+athletics", guess: 3 }), rollForm({ pool: "str+athletics", guess: 1 })]; rolls = [2, 1];
  await go("A"); await go("B");
  await C.mutate(s => { R.nextTurn(s); });
  assert.equal(stored.edge, "pursuer");
  assert.ok(stored.participants.every(p => !p.rolled));
});

test("joueur : le jet passe par le MJ, qui refuse les acteurs d'autrui, les réserves inventées et les tours passés", async () => {
  await setup();
  actors.get("A").testUserPermission = user => user === player;
  game.user = player;
  answers = [rollForm({ pool: "str+athletics" })]; rolls = [2];
  await go("A");
  assert.equal(get("A").successes, 0);
  game.user = gm;
  const [data] = emitted;
  await C.onSocket({ ...data, id: get("B").id }, "p");
  await C.onSocket({ ...data, result: { ...data.result, pool: "<img>" } }, "p");
  await C.onSocket({ ...data, turn: 9 }, "p");
  assert.ok(stored.participants.every(p => !p.rolled));
  await C.onSocket(data, "p");
  await C.onSocket(data, "p");
  assert.equal(get("A").successes, 2);
});

test("tous les types d'acteurs du système ont une réserve", () => {
  const traits = [];
  const make = type => ({ type, getTraitValue: () => 5, assembleDicePool: o => { traits.push(o.traits); return { dicePool: 4 + o.diceBonus }; } });
  for (const type of ["character", "simple_antagonist", "ephemeral", "brief_nightmare"]) assert.ok(C.dicePoolOf(make(type), "dex+athletics", 1) > 0);
  assert.deepEqual(traits, [["attributes_physical.dexterity", "skills_physical.athletics"], ["attributes_physical.dexterity"], ["eph_physical.power", "eph_social.finesse"]]);
});

/* ---------- Choix des participants ---------- */
const { candidates, createQuick, npcExpress, pickActors } = await import("../scripts/cast.mjs");

test("liste : joueurs d'abord, sans ceux qui courent déjà", async () => {
  await setup();
  game.actors = [["Zoé", true], ["Émile", false], ["A", true], ["Bob", false], ["Ana", true]].map(([name, hasPlayerOwner]) => Object.assign(actor(name), { hasPlayerOwner }));
  assert.deepEqual(candidates(stored).map(a => a.name), ["Ana", "Zoé", "Bob", "Émile"]);
  answers = [{ action: "add", form: { querySelectorAll: () => [{ value: "Zoé" }, { value: "Bob" }] } }, null];
  await pickActors("prey");
  assert.deepEqual(stored.participants.map(p => [p.name, p.side]), [["A", "prey"], ["B", "pursuer"], ["Zoé", "prey"], ["Bob", "prey"]]);
  await pickActors("prey");
  assert.equal(stored.participants.length, 4);
});

test("PNJ rapide : options transmises, et les fiches créées courent même si la suivante échoue", async () => {
  await setup();
  game.modules = new Map();
  assert.equal(npcExpress(), null);
  const asked = [], errors = [];
  ui.notifications.error = m => errors.push(m);
  const api = { powerOptionsFor: () => ({ extra: "Figurant" }), archetypesFor: () => ({ thug: { label: "Brute" }, cop: { label: "Agent" } }),
    createNPC: async options => { asked.push(options); if (asked.length === 3) throw new Error("panne"); return actor(`N${asked.length}`); } };
  game.modules.set("cofd-npc-express", { active: true, api });
  const form = (archetype, name, count) => ({ action: "create", form: { elements: { nature: { value: "mortal" }, tier: { value: "extra" }, archetype: { value: archetype }, name: { value: name }, count: { valueAsNumber: count } } } });
  const log = console.error;
  console.error = () => {};
  answers = [form("thug", " Vigile ", 3)];
  await createQuick("pursuer");
  console.error = log;
  assert.deepEqual(asked.map(o => [o.nature, o.tier, o.archetype, o.name]), [1, 2, 3].map(i => ["mortal", "extra", "thug", `Vigile ${i}`]));
  assert.deepEqual(stored.participants.filter(p => p.side === "pursuer").map(p => p.name), ["B", "N1", "N2"]);
  assert.equal(errors.length, 1);
  asked.length = 0; answers = [form("", "", 1)];
  await createQuick("prey");
  assert.ok(["thug", "cop"].includes(asked[0].archetype));
  assert.equal(asked[0].name, "");
});

test("tour d'agir : seul le joueur concerné est prévenu, une fois, et au bon moment", async () => {
  const lou = { id: "lou", isGM: false, active: true }, val = { id: "val", isGM: false, active: true }, eve = { id: "eve", isGM: false, active: true }, absent = { id: "abs", isGM: false, active: false };
  await setup({ preys: [["A", { owner: lou }], ["C", { owner: val }]], pursuers: [["B", { owner: val }], ["D", { owner: absent }]] });
  const users = game.users;
  game.users = Object.assign([gm, lou, val, eve, absent], { activeGM: gm });
  // Chaque joueur a son propre Foundry : on relit le module pour chacun.
  const seenBy = async user => { const fresh = await import(`../scripts/chase.mjs?${user.id}`); return () => { game.user = user; const ids = fresh.newTurns().map(id => stored.participants.find(p => p.id === id).uuid); game.user = gm; return ids; }; };
  const [asLou, asVal, asEve, asGm] = await Promise.all([lou, val, eve, gm].map(seenBy));
  assert.deepEqual([asLou(), asVal(), asEve(), asGm()], [["A"], ["C"], [], []]);
  assert.deepEqual([asLou(), asVal()], [[], []]); // pas deux fois
  await C.mutate(s => { s.participants[0].rolled = true; });
  assert.deepEqual([asLou(), asVal()], [[], []]); // C doit encore lancer avant les poursuivants
  await C.mutate(s => { s.participants[1].rolled = true; });
  assert.deepEqual([asLou(), asVal()], [[], ["B"]]);
  await C.mutate(s => R.nextTurn(s));
  assert.deepEqual([asLou(), asVal()], [["A"], ["C"]]);
  // Le joueur dont c'est le personnage attitré passe avant un autre propriétaire.
  eve.character = { uuid: "A" };
  await C.mutate(s => R.nextTurn(s));
  assert.deepEqual([asLou(), asEve()], [[], ["A"]]);
  game.users = users;
});

test("deux équipiers lancent en même temps : le second garde son jet ; un nouvel obstacle rouvre la fenêtre", async () => {
  await setup({ preys: [["A"], ["C"]] });
  const { wait } = foundry.applications.api.DialogV2;
  let opened = 0;
  foundry.applications.api.DialogV2.wait = async o => {
    const answer = await wait(o);
    if (++opened === 1) await C.mutate(s => { s.participants[0].rolled = true; s.imposed = "str+athletics"; });
    return answer;
  };
  rolls = [1]; answers = [rollForm({ pool: "dex+athletics" })];
  await go("C");
  assert.deepEqual([get("C").rolled, warnings.length, pools[0][0]], [true, 0, 6 + (stored.obstacle.mod ?? 0)]);
  opened = 0;
  foundry.applications.api.DialogV2.wait = async o => {
    const answer = await wait(o);
    if (++opened === 1) await C.mutate(s => R.setObstacle(s, "urbain:1"));
    return answer;
  };
  rolls = [1]; answers = [rollForm({ pool: "dex+athletics" }), rollForm({ pool: "dex+athletics" })];
  await go("B");
  foundry.applications.api.DialogV2.wait = wait;
  assert.deepEqual([opened, get("B").rolled, warnings.length], [2, true, 1]);
});
