import test from "node:test";
import assert from "node:assert/strict";
import { ENVS, OBSTACLES } from "../scripts/obstacles.mjs";
import * as R from "../scripts/rules.mjs";

/* ---------- Faux Foundry ---------- */
let stored, thrown = [], answers = [], rolls = [], pools = [], messages = [], warnings = [], emitted = [];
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
Math.clamp ??= (n, min, max) => Math.min(Math.max(n, min), max);
globalThis.ui = { notifications: { warn: m => { warnings.push(m); }, info: () => {} } };
globalThis.game = {
  user: gm, users: Object.assign(new Map([["gm", gm], ["p", player]]), { activeGM: gm }),
  settings: { get: () => stored, set: async (_m, _k, value) => { stored = structuredClone(value); } },
  socket: { emit: (_channel, data) => emitted.push(structuredClone(data)) }
};
globalThis.fromUuidSync = uuid => actors.get(uuid);
globalThis.ChatMessage = { getSpeaker: () => ({}), create: async m => { messages.push(m.content); } };
globalThis.COFD = { DiceRollerDialogue: { rollToChat: async ({ dicePool, tenAgain, roteAction, exceptionalTarget = 5, rollReturn }) => {
  pools.push([dicePool, tenAgain]);
  thrown.push({ dicePool, roteAction, exceptionalTarget });
  const n = rolls.shift();
  rollReturn.roll = { total: Math.max(0, n), exceptionalSuccess: n >= exceptionalTarget, dramaticFailure: n < 0 };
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
const rollForm = ({ pool, guess = NaN, extra = 0, willpower = false, powers = [], help }) => ({ action: "roll", form: {
  querySelector: () => ({ value: pool }), querySelectorAll: () => powers.map(([key]) => ({ value: key })),
  elements: { attr: { value: "dex" }, skill: { value: "athletics" }, extra: { valueAsNumber: extra }, willpower: { value: willpower ? "dice" : "" }, guess: { valueAsNumber: guess },
    ...(help ? { help: { value: help } } : {}), ...Object.fromEntries(powers.map(([key, target]) => [`target-${key}`, { value: target }])) }
} });
async function setup({ preys = [["A"]], pursuers = [["B"]], edge = "prey" } = {}) {
  actors.clear(); answers = []; rolls = []; pools = []; thrown = []; messages = []; warnings = []; emitted = []; stored = R.newChase(); game.user = gm;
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

/* ---------- Atouts et pouvoirs ---------- */
const W = await import("../scripts/powers.mjs");
const item = (type, name, system = {}, key) => ({ type, name, system, flags: key ? { "cofd-wtf-fr-compendia": { key } } : {} });
const merit = (name, rating, key) => item("merit", name, { rating }, key);
/** Donne des objets et des valeurs de fiche à un acteur ; les Traits lus dans ses réserves valent 2 chacun. */
function equip(uuid, { items = [], ...system }) {
  const a = actors.get(uuid);
  a.items = items;
  Object.assign(a.system, system);
  const assemble = a.assembleDicePool;
  a.assembleDicePool = o => { a.asked = o.traits; return assemble(o); };
  a.update = async data => { for (const [path, value] of Object.entries(data)) { const [, key] = path.split("."); a.system[key].value = value; } };
}
const val = value => ({ value, final: value });
const glory = n => ({ glory: val(n), cunning: val(n), purity: val(n), wisdom: val(n), honor: val(n) });

test("Atouts : reconnus par clé, nom français ou anglais ; rien pour qui ne les a pas", async () => {
  await setup();
  assert.deepEqual(C.readState().participants.map(p => p.traits), [[], []]);
  equip("A", { items: [merit("Autre nom", 2, "cofd-merit-parkour"), merit("Fleet of Foot", 3), merit("Implacable", 1), merit("Parkour", 4, "autre-cle")] });
  const [a, b] = C.readState().participants;
  assert.deepEqual(a.traits.map(t => t.key), ["fleet", "parkour", "relentless"]);
  assert.equal(R.speedOf(a), 13);
  assert.equal(a.target, 3);  // 5 − Parkour 2
  assert.equal(b.target, 8);  // 5 + 1 (Vitesse 13 contre 10) + 2 (Implacable)
  const state = C.readState();
  const bonus = pool => R.poolBonus(state, state.participants[1], pool).parts;
  assert.deepEqual(bonus(state.imposed).find(([label]) => label.startsWith("Fleet")), ["Fleet of Foot •••", -3]);
  // Un véhicule fait taire les Atouts de course à pied, pas Implacable.
  stored.participants[0].vehicle = "sport";
  const [car] = C.readState().participants;
  assert.deepEqual([R.speedOf(car), car.target], [140, 5]);
});

test("Vitesse déjà comptée par la fiche : jamais ajoutée deux fois", async () => {
  await setup();
  const on = trait => ({ rating: 2, effectsActive: true, effects: [{ name: trait, value: 2 }] });
  equip("A", { items: [item("merit", "Vif à la course", on("derivedTraits.speed")), item("discipline_power", "Puissance", on("attributes_physical.strength"))], disciplines_common: { vigor: val(2), celerity: val(0) } });
  equip("B", { disciplines_common: { vigor: val(2) } });
  const [a, b] = C.readState().participants;
  assert.deepEqual([R.speedOf(a), a.traits.map(t => t.key)], [10, ["fleet"]]);
  assert.deepEqual([R.speedOf(b), b.traits.map(t => t.key)], [12, ["vigor"]]);
  await C.mutate(s => { s.participants[1].speed = 4; });
  assert.equal(R.speedOf(get("B")), 4);  // la valeur du MJ l'emporte
});

test("Parkour ignore les malus d'obstacle en Athlétisme ; Lévrier : exceptionnel à trois succès", async () => {
  await setup({ edge: "pursuer" });
  equip("A", { items: [merit("Parkour", 1), merit("Lévrier", 1)] });
  await C.mutate(s => { s.obstacle.mod = -2; s.participants[0].successes = 0; s.danger = 3; });
  const state = C.readState(), me = state.participants[0];
  assert.deepEqual(["str+athletics", "str+brawl"].map(pool => R.poolBonus(state, me, pool).parts.find(([label]) => label === "obstacle")[1]), [-1, -2]);
  await C.mutate(s => { s.edge = "prey"; });
  answers = [rollForm({ pool: "str+athletics" }), { action: "suffer" }]; rolls = [3];
  await go("A");
  assert.equal(thrown[0].exceptionalTarget, 3);
  assert.equal(answers.length, 0);
});

test("Parkour •••• et ••••• : usages de la Volonté, seulement en Athlétisme", async () => {
  await setup();
  equip("A", { items: [merit("Parkour", 5)] });
  const form = (pool, value) => { const f = rollForm({ pool }); f.form.elements.willpower.value = value; return f; };
  await C.mutate(s => { s.danger = 3; s.participants[1].tireless = true; s.participants[1].speed = 200; });
  answers = [form("str+athletics", "rote")]; rolls = [1];
  await go("A");
  assert.equal(thrown[0].roteAction, true);
  await C.mutate(s => { s.participants[0].rolled = false; s.participants[0].successes = 0; });
  answers = [form("str+athletics", "flow")]; rolls = [0];
  await go("A");
  assert.equal(get("A").successes, 3);
  assert.equal(actors.get("A").system.willpower.value, 0);
  await C.mutate(s => { s.participants[0].rolled = false; });
  answers = [form("str+athletics", "dice")];
  await go("A");
  assert.match(warnings.at(-1), /Volonté/);
});

test("Célérité : 1 Vitae, Vitesse multipliée pour ce tour seulement", async () => {
  await setup();
  equip("B", { disciplines_common: { celerity: val(2) }, vitae: val(1) });
  await C.mutate(s => { s.edge = "pursuer"; });
  const key = "celerity";
  assert.ok(W.powersOf(actors.get("B"), get("B"), stored).some(q => q.key === key));
  assert.ok(!W.powersOf(actors.get("A"), get("A"), stored).length);
  answers = [rollForm({ pool: "str+athletics", powers: [[key]] })]; rolls = [1];
  await go("B");
  assert.equal(actors.get("B").system.vitae.value, 0);
  assert.deepEqual([R.speedOf(get("B")), get("A").target], [30, 8]);
  await C.mutate(s => R.nextTurn(s));
  assert.deepEqual([R.speedOf(get("B")), get("A").target], [10, 5]);
  await C.mutate(s => { s.edge = "pursuer"; });
  answers = [rollForm({ pool: "str+athletics", powers: [[key]] })];
  await go("B");
  assert.match(warnings.at(-1), /Vitae/);
  assert.equal(get("B").rolled, false);
});

test("Loup-garou : Urhan court avec sa Vitesse, Poursuite inégalée puis doublement, territoire +2", async () => {
  await setup();
  const urhan = item("form", "Urhan", { effectsActive: true });
  equip("B", { characterType: "werewolf", items: [urhan, item("facet", "Predator’s Unmatched Pursuit")], werewolf_renown: glory(3), essence: val(5) });
  await C.mutate(s => { s.edge = "pursuer"; s.participants[1].sacred = true; });
  const { mod } = stored.obstacle;
  answers = [rollForm({ pool: "sta+athletics", powers: [["pursuit"]] })]; rolls = [1];
  await go("B");
  assert.equal(thrown[0].dicePool, 13 + 2 + mod);
  await C.mutate(s => { R.nextTurn(s); s.edge = "pursuer"; });
  answers = [rollForm({ pool: "sta+athletics", powers: [["pursuit-double"]] })]; rolls = [1];
  await go("B");
  assert.equal(thrown[1].dicePool, 26 + 2);
  assert.equal(actors.get("B").system.essence.value, 3);
  urhan.name = "Urshul";
  const state = C.readState();
  assert.equal(R.poolBonus(state, state.participants[1], "sta+athletics").bySpeed, false);
});

test("pouvoir contesté : l'adversaire résiste chez le MJ, l'effet dure et se voit sur la proie", async () => {
  await setup({ edge: "pursuer" });
  equip("A", { characterType: "vampire" });
  equip("B", { characterType: "werewolf", items: [item("facet", "Fin de l’histoire")], werewolf_renown: glory(2), essence: val(6) });
  answers = [rollForm({ pool: "str+athletics", powers: [["end-of-story", get("A").id]] })]; rolls = [2, 1, 2];  // pouvoir, course, résistance
  await go("B");
  assert.deepEqual(actors.get("A").asked, ["attributes_social.composure", "vampire_traits.bloodPotency"]);
  assert.deepEqual([get("A").boosts.length, actors.get("B").system.essence.value], [0, 3]);
  await C.mutate(s => { s.participants[1].rolled = false; });
  answers = [rollForm({ pool: "str+athletics", powers: [["end-of-story", get("A").id]] })]; rolls = [3, 1, 2];
  await go("B");
  assert.equal(R.speedOf(get("A")), 8);
  assert.ok(R.poolBonus(stored, get("A"), "str+athletics").parts.some(([label, n]) => label.startsWith("Fin") && n === -2));
  await C.mutate(s => R.nextTurn(s));
  assert.equal(get("A").boosts.length, 1);
  // Aspect du chasseur d'un Cahalith : la proie ne dépense plus de Volonté.
  actors.get("B").system.auspice = "Cahalith";
  assert.equal(W.effectOf(actors.get("B"), "hunters-aspect", 1).noWill, true);
});

test("un joueur ne peut ni s'inventer un pouvoir ni viser n'importe qui", async () => {
  await setup({ edge: "pursuer" });
  equip("B", { characterType: "werewolf", items: [item("facet", "Supplice")], werewolf_renown: glory(3), essence: val(3) });
  actors.get("B").testUserPermission = user => user === player;
  const send = powers => C.onSocket({ type: "roll", id: get("B").id, turn: stored.turn, result: { pool: "str+athletics", successes: 1, powers } }, "p");
  await send([{ key: "celerity", successes: 1 }, { key: "wrack", target: get("B").id, successes: 1 }, { key: "wrack", target: "x", successes: 1 }, null].filter(Boolean));
  assert.deepEqual(stored.participants.map(p => p.boosts.length), [0, 0]);
  await C.mutate(s => { s.participants[1].rolled = false; });
  await send([{ key: "wrack", target: get("A").id, successes: 1 }]);
  assert.deepEqual(stored.participants.map(p => p.boosts.length), [1, 0]);
});

test("Prendre l'avantage : premier tour acquis, et la Vitesse d'un adversaire surpris ne compte pas", async () => {
  await setup({ pursuers: [["B", { speed: 30 }]] });
  equip("A", { items: [merit("Prendre l’avantage", 2)] });
  rolls = [0];
  const startled = await C.rollStartled();
  await C.mutate(s => { s.startled = startled; R.startChase(s); });
  assert.deepEqual([stored.edge, get("A").target], ["prey", 5]);
  await C.mutate(s => R.nextTurn(s));
  assert.equal(get("A").target, 8);
});

test("travail d'équipe : les succès deviennent des dés, l'échec critique coûte quatre dés", async () => {
  await setup({ preys: [["A"], ["C"]] });
  answers = [rollForm({ pool: "str+athletics", help: get("A").id })]; rolls = [2];
  await go("C");
  assert.deepEqual([get("C").rolled, get("C").successes, get("A").boosts[0].dice], [true, 0, [[2, null]]]);
  answers = [rollForm({ pool: "str+athletics" })]; rolls = [1];
  await go("A");
  assert.equal(thrown[1].dicePool, 6 + 2 + stored.obstacle.mod);
  await C.mutate(s => R.nextTurn(s));
  assert.equal(get("A").boosts.length, 0);
  answers = [rollForm({ pool: "str+athletics", help: get("A").id })]; rolls = [-1];
  await go("C");
  assert.equal(get("A").boosts[0].dice[0][0], -4);
});

test("véhicules : malus de maniabilité, doublé si on le pousse, et tout échec devient critique", async () => {
  await setup();
  await C.mutate(s => { s.participants[0].vehicle = "compact"; s.obstacle.mod = 0; });
  assert.equal(R.speedOf(get("A")), 90);
  assert.deepEqual(R.poolBonus(stored, get("A"), "dex+drive").parts, [["véhicule", -2]]);
  answers = [rollForm({ pool: "dex+drive", powers: [["overdrive"]] }), { action: "suffer" }]; rolls = [0];
  await go("A");
  assert.equal(thrown[0].dicePool, 6 - 4);
  assert.equal(R.speedOf(get("A")), 135);
  assert.ok(messages.some(m => /échec critique/.test(m)));
});

test("blessure à la jambe, temps écoulé et incident suivant", async () => {
  await setup();
  equip("A", { items: [item("tilt", "Jambe hors d’usage")] });
  const state = C.readState();
  assert.equal(R.speedOf(state.participants[0]), 5);
  assert.ok(R.poolBonus(state, state.participants[0], "str+athletics").parts.some(([, n]) => n === -2));
  assert.deepEqual([1, 2, 5].map(R.durationOf), ["30 s à 1 min", "1 à 2 min", "2 min 30 à 5 min"]);
  await C.mutate(s => { Object.assign(s.participants[0], { status: "caught", successes: 3, off: 2 }); R.checkOver(s); });
  assert.equal(stored.over, true);
  await C.mutate(R.nextIncident);
  assert.deepEqual([stored.started, stored.over, get("A").status, get("A").successes, get("A").off], [false, false, "run", 0, 0]);
});
