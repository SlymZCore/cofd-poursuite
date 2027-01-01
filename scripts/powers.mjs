// Atouts, formes, États et pouvoirs qui comptent dans une poursuite. Aucune dépendance à Foundry ici.
//
// Un effet : { key, label, speed, mul, half, setSpeed, init, dice: [[n, portée]], target, foeTarget, foeDice, foeSpeed,
//   foot (seulement à pied), pursuersOnly, exceptional, ignore, edge, noWill, noTeam, speedPool, turns (null = toute la poursuite) }
// Portée d'un bonus de dés : null (tout jet), "physical", un Attribut ou une Compétence.

export const VEHICLES = {
  moto: ["Moto", 100, -1, 7], compact: ["Citadine", 90, -2, 8], family: ["Berline", 80, -3, 12], sport: ["Voiture de sport", 140, -1, 10],
  limo: ["Limousine", 60, -4, 20], van: ["Fourgonnette", 80, -3, 18], pickup: ["Pick-up", 80, -2, 15], suv: ["SUV", 100, -2, 15],
  boat: ["Bateau à moteur", 60, -2, 10], horse: ["Cheval (lié)", 20, 0, 8], wildHorse: ["Cheval (non lié)", 20, -3, 8]
};

const plain = text => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'").toLowerCase().trim();
const read = (actor, path) => {
  const value = path.split(".").reduce((o, key) => o?.[key], actor.system);
  return Number(value?.final ?? value?.value ?? value) || 0;
};
const renown = (actor, key) => read(actor, `werewolf_renown.${key}`);
const itemsOf = actor => [...(actor.items ?? [])];

/** Objet de la fiche reconnu par sa clé de compendium, sinon par son nom français ou anglais. */
function find(actor, types, key, ...names) {
  const wanted = names.map(plain);
  return itemsOf(actor).find(item => {
    if (!types.split(" ").includes(item.type)) return false;
    const own = item.flags?.["cofd-wtf-fr-compendia"]?.key;
    if (own) return [].concat(key).includes(own);
    const name = plain(item.name);
    return wanted.some(w => name === w || name.startsWith(`${w} (`) || name.startsWith(`${w} •`));
  });
}
const dots = item => Math.max(1, Number(item?.system?.rating) || 0);
const isOn = item => !!(item.system?.effectsActive || item.system?.equipped);
/** Vrai si la fiche compte déjà ce bonus grâce aux effets actifs de l'objet. */
const counted = (item, trait) => isOn(item) && (item.system.effects ?? []).some(effect => effect.name === trait);
const SPEED = "derivedTraits.speed", INIT = "derivedTraits.initiativeMod";
const FORMS = ["Hishu", "Dalu", "Gauru", "Urshul", "Urhan"];
const isWolf = actor => actor.system.characterType === "werewolf";
export function formOf(actor) {
  if (!isWolf(actor)) return null;
  const form = itemsOf(actor).find(item => item.type === "form" && item.system?.effectsActive);
  return form ? FORMS.find(name => plain(form.name).startsWith(plain(name))) ?? null : "Hishu";
}
const onSacredHunt = actor => itemsOf(actor).some(item => item.type === "condition"
  && (/siskur-dah/.test(item.flags?.["cofd-wtf-fr-compendia"]?.key ?? "") || plain(item.name).startsWith("siskur-dah")));
const bullets = n => "•".repeat(n);

/* ---------- Toujours actifs ---------- */

/** Effets permanents de la fiche. */
export function passivesOf(actor) {
  const list = [], add = (key, label, effect) => list.push({ key, label, ...effect });
  const merit = (key, ...names) => find(actor, "merit", key, ...names);

  const fleet = merit("cofd-merit-fleet-of-foot", "Vif à la course", "Pied léger", "Fleet of Foot");
  if (fleet) add("fleet", `${fleet.name} ${bullets(dots(fleet))}`, { speed: counted(fleet, SPEED) ? 0 : dots(fleet), foeDice: -dots(fleet), pursuersOnly: true, foot: true });
  const parkour = merit("cofd-merit-parkour", "Parkour");
  if (parkour) add("parkour", `Parkour ${bullets(dots(parkour))}`, { target: -dots(parkour), ignore: dots(parkour), rating: dots(parkour), foot: true });
  const greyhound = merit("cofd-merit-greyhound", "Lévrier", "Greyhound");
  if (greyhound) add("greyhound", greyhound.name, { exceptional: 3 });
  const relentless = merit("cofd-merit-relentless", "Implacable", "Relentless");
  if (relentless) add("relentless", relentless.name, { foeTarget: 2 });
  const edge = merit("cofd-merit-seizing-the-edge", "Prendre l'avantage", "Seizing the Edge");
  if (edge) add("edge", edge.name, { edge: true });
  const augmented = merit("hl-merit-augmented-speed", "Vitesse augmentée", "Augmented Speed");
  if (augmented && !(counted(augmented, SPEED) && counted(augmented, INIT))) add("augmented", augmented.name, {
    speed: counted(augmented, SPEED) ? 0 : dots(augmented), init: counted(augmented, INIT) ? 0 : dots(augmented), foot: true });

  const vigor = read(actor, "disciplines_common.vigor");
  if (vigor && !itemsOf(actor).some(item => counted(item, "attributes_physical.strength") && /puissance|vigor/.test(plain(item.name))))
    add("vigor", `Puissance ${bullets(vigor)}`, { speed: vigor, dice: [[vigor, "str"]], foot: true });

  if (formOf(actor) === "Urhan") add("urhan", "Forme Urhan", { speedPool: true, foot: true });

  const active = (key, ...names) => { const item = find(actor, "formAbility", key, ...names); return item && isOn(item) ? item : null; };
  const limbs = active("dtd-form-longs-membres", "Longs membres");
  if (limbs) add("limbs", limbs.name, { speed: counted(limbs, SPEED) ? 0 : 5, dice: [[2, "athletics"]], foot: true });
  const reflexes = active("dtd-form-reflexes-surhumains", "Réflexes surhumains");
  if (reflexes) add("reflexes", reflexes.name, { dice: counted(reflexes, "attributes_physical.dexterity") ? [] : [[2, "dex"]] });
  const wings = active("dtd-form-ailes", "Ailes");
  if (wings) add("wings", wings.name, { speed: counted(wings, SPEED) ? 0 : 10, foot: true });

  const leg = find(actor, "tilt condition", ["cofd-tilt-leg-wrack", "hl-condition-leg-disability"], "Jambe hors d'usage", "Leg Wrack", "Handicap de la jambe");
  if (leg) add("leg", leg.name, { half: !counted(leg, SPEED), dice: [[-2, "physical"]], foot: true });
  const crippled = find(actor, "condition", ["cofd-condition-crippled", "mta-condition-disabled"], "Estropié", "Handicapé", "Crippled", "Disabled");
  if (crippled) add("crippled", crippled.name, { setSpeed: 1, foot: true });
  const resigned = find(actor, "condition", "wtf-condition-resigned", "Résigné", "Resigned");
  if (resigned) add("resigned", resigned.name, { noWill: true });
  const isolated = find(actor, "condition", "wtf-condition-isolated", "Isolé", "Isolated");
  if (isolated) add("isolated", isolated.name, { noTeam: true });
  return list;
}

/** Rappels : des capacités qui servent en poursuite mais se règlent avec le Conteur. */
export function remindersOf(actor, vehicle) {
  const list = [], on = (types, key, names, text, min = 0) => {
    const item = find(actor, types, key, ...names);
    if (item && dots(item) >= min) list.push(`${item.name} : ${text}`);
  };
  on("merit", "shunned-merits-legacy-of-the-hunt", ["Héritage de la chasse", "Legacy of the Hunt"], "Confrontation de volontés contre tout effet surnaturel qui vous ralentit ou vous entrave.");
  on("facet", "wtf-facet-hit-and-run", ["Frapper et fuir", "Hit and Run"], "1 Essence pour rompre le combat ; les ennemis peuvent perdre votre trace.");
  on("facet", "wtf-facet-running-silent", ["Course silencieuse", "Running Silent"], "1 Essence pour rester furtif à pleine vitesse.");
  on("facet", "wtf-facet-heavens-unleashed", ["Cieux déchaînés", "Heavens Unleashed"], "l’orage retire votre Gloire à la Vitesse et à l’Initiative de tous ceux qu’il touche.");
  on("dreadPower", ["cofd-dread-reality-stutter", "wtf-dread-reality-stutter"], ["Saccade de réalité", "Reality Stutter"], "1 Volonté pour se transloquer, utile pour passer un obstacle.");
  if (vehicle) {
    const aggressive = ["hl-merit-aggressive-driving", ["Conduite agressive", "Aggressive Driving"]];
    on("merit", "cofd-merit-stunt-driver", ["Pilote cascadeur", "Stunt Driver"], "aucun jet pour tourner à grande vitesse.", 3);
    on("merit", ...aggressive, "Bump and Run, Dextérité + Conduite contre la Défense ; sur un succès, l’autre réussit Dextérité + Conduite ou perd le contrôle.", 2);
    on("merit", ...aggressive, "J-turn, si l’on vous rattrape : 1 Volonté et Dextérité + Conduite −2 pour relancer la poursuite en sens inverse, une fois par scène.", 3);
    on("merit", ...aggressive, "Swoop and Squat, si vos succès dépassent l’Astuce de la victime : elle réussit Résolution + Calme ou percute votre véhicule.", 4);
  }
  return list;
}

/* ---------- À activer au moment du jet ---------- */

const AUSPICES = { cahalith: ["glory", "Résigné", { noWill: true }], elodoth: ["honor", "Isolé", { noTeam: true }],
  irraka: ["cunning", "Inconscient du danger", null], ithaeur: ["wisdom", "Mystifié", {}], rahu: ["purity", "Fanfaronnant", {}] };
const facet = (key, ...names) => actor => find(actor, "facet", key, ...names);
/** Tolérance surnaturelle, selon le type de personnage ; aucune pour un mortel. */
const TOLERANCE = { werewolf: "werewolf_traits.primalUrge", vampire: "vampire_traits.bloodPotency", mage: "mage_traits.gnosis", changeling: "changeling_traits.wyrd",
  demon: "demon_traits.primum", sineater: "sineater_traits.synergy", mummy: "mummy_traits.sekhem", promethean: "promethean_traits.azoth" };
export const toleranceOf = actor => TOLERANCE[String(actor.system.characterType ?? "").toLowerCase()] ?? null;
const COMPOSURE = "attributes_social.composure";

/**
 * has(actor) → l'objet ou la valeur qui donne accès au pouvoir ; when({ actor, p, state }) → condition du moment.
 * effect(actor, succès) agit sur le lanceur, foe(actor, succès) sur l'adversaire choisi. extra : jet dont les succès s'ajoutent.
 * pool : réserve du pouvoir ; resist : Attribut adverse (+ Tolérance surnaturelle), lancé chez le MJ ; minus : Trait adverse retiré de la réserve.
 */
const POWERS = [
  { key: "celerity", has: a => read(a, "disciplines_common.celerity"), label: () => "Célérité", cost: { vitae: 1 }, foot: true,
    text: a => `Vitesse × ${read(a, "disciplines_common.celerity") + 1} ce tour`, effect: a => ({ mul: read(a, "disciplines_common.celerity") + 1, turns: 1 }) },
  { key: "predator-aspect", has: a => find(a, "discipline_power", "vtr-discipline-proteisme-aspect-du-predateur", "Aspect du prédateur", "Predatory Aspect") || read(a, "disciplines_unique.protean") >= 2,
    label: () => "Aspect du prédateur", cost: { vitae: 1 }, foot: true, text: () => "+4 Vitesse, si vous avez la mutation Quadrupède", effect: () => ({ speed: 4 }) },

  { key: "pursuit", has: facet("wtf-facet-predators-unmatched-pursuit", "Poursuite inégalée du prédateur", "Predator's Unmatched Pursuit"), cost: { essence: 1 }, foot: true,
    text: a => `+${renown(a, "glory")} Vitesse en Urhan et Urshul, puis doublement possible`,
    effect: a => ({ speed: ["Urhan", "Urshul"].includes(formOf(a)) ? renown(a, "glory") : 0 }) },
  { key: "pursuit-double", has: facet("wtf-facet-predators-unmatched-pursuit", "Poursuite inégalée du prédateur", "Predator's Unmatched Pursuit"), cost: { essence: 1 }, foot: true,
    label: item => `${item.name} (doubler)`, when: ({ p }) => p.boosts.some(b => b.key === "pursuit"), text: () => "Vitesse × 2 ce tour", effect: () => ({ mul: 2, turns: 1 }) },
  { key: "quicksilver", has: facet("wtf-facet-quicksilver-flesh", "Chair de vif-argent", "Quicksilver Flesh"), cost: { essence: 1 }, foot: true,
    when: ({ actor }) => ["Hishu", "Dalu", "Gauru"].includes(formOf(actor)), text: () => "Foulée rapide : +2 Vitesse", effect: () => ({ speed: 2 }) },
  { key: "springload", has: a => find(a, "merit", "wtf-merit-tactical-shifting", "Métamorphose tactique", "Tactical Shifting"), foot: true,
    text: () => "Ressort : +5 Vitesse et +2 Initiative ce tour, si vous venez de prendre une forme plus petite", effect: () => ({ speed: 5, init: 2, turns: 1 }) },
  { key: "shadow-hunter", has: facet("wtf-facet-shadow-hunter", "Chasseur de l'Ombre", "Shadow Hunter"), cost: { essence: 1 },
    when: ({ actor, p }) => p.side === "pursuer" && onSacredHunt(actor), text: a => `+${renown(a, "wisdom")} dés dans l’Ombre contre la proie du Siskur-Dah`, effect: a => ({ dice: [[renown(a, "wisdom"), null]] }) },
  { key: "relentless-hunter", has: facet("wtf-facet-relentless-hunter", "Chasseur implacable", "Relentless Hunter"), cost: { essence: 1 },
    when: ({ actor, p }) => p.side === "pursuer" && onSacredHunt(actor), text: a => `+${renown(a, "cunning")} dés pour franchir les obstacles qui vous séparent de la proie`,
    effect: a => ({ dice: [[renown(a, "cunning"), null]], obstacleOnly: true }) },
  { key: "exit-strategy", has: facet("wtf-facet-exit-strategy", "Stratégie de sortie", "Exit Strategy"), cost: { essence: 1 },
    when: ({ p }) => p.side === "prey", pool: a => ["attributes_mental.wits", "skills_social.streetwise", "werewolf_renown.wisdom"],
    text: a => `voie de fuite encombrée : −${renown(a, "wisdom")} dés aux poursuivants à pied`, effect: a => ({ foeDice: -renown(a, "wisdom"), pursuersOnly: true }) },
  { key: "maze-ward", has: facet("wtf-facet-maze-ward", "Protection labyrinthique", "Maze Ward"),
    text: a => `vous traversez la zone déjà protégée : −${renown(a, "cunning")} dés aux adversaires à pied ce tour`, effect: a => ({ foeDice: -renown(a, "cunning"), turns: 1 }) },
  { key: "howling-winds", has: facet("wtf-facet-grasp-of-howling-winds", "Étreinte des vents hurlants", "Grasp of Howling Winds"), cost: { essence: 2 },
    pool: () => ["attributes_social.manipulation", "skills_physical.survival", "werewolf_renown.purity"], minus: "attributes_physical.stamina",
    text: a => `−${renown(a, "purity")} Vitesse et dés Physiques à un adversaire, 1 tour par succès`,
    foe: (a, n) => ({ speed: -renown(a, "purity"), dice: [[-renown(a, "purity"), "physical"]], turns: n }) },
  { key: "end-of-story", has: facet("wtf-facet-end-of-story", "Fin de l'histoire", "End of Story"), cost: { essence: 3 }, when: ({ p }) => p.side === "pursuer",
    pool: () => ["attributes_social.presence", "skills_social.persuasion", "werewolf_renown.glory"], resist: COMPOSURE,
    text: a => `−${renown(a, "glory")} Vitesse et dés de poursuite à la proie`, foe: a => ({ speed: -renown(a, "glory"), dice: [[-renown(a, "glory"), null]] }) },
  { key: "wrack", has: facet("shunned-facets-wrack", "Supplice", "Wrack"), cost: { essence: 1 },
    text: a => `proie touchée par une attaque de Bagarre : −${renown(a, "cunning")} dés de poursuite à pied`, foe: a => ({ dice: [[-renown(a, "cunning"), null]], foot: true }) },
  { key: "hunters-aspect", has: a => isWolf(a) && AUSPICES[plain(a.system.auspice)], label: () => "Aspect du chasseur",
    when: ({ p }) => p.side === "pursuer",
    pool: a => ["attributes_physical.strength", ["skills_social.intimidation", "skills_social.streetwise", "skills_physical.stealth", "skills_physical.survival"]
      .reduce((best, skill) => (read(a, skill) > read(a, best) ? skill : best)), `werewolf_renown.${AUSPICES[plain(a.system.auspice)][0]}`],
    resist: COMPOSURE, text: a => `État ${AUSPICES[plain(a.system.auspice)][1]} à la proie`,
    foe: a => {
      const [, state, effect] = AUSPICES[plain(a.system.auspice)];
      return { aspect: true, condition: state, ...(effect ?? { dice: [[-Math.max(1, renown(a, "cunning") - 1), "com"]] }) };
    } },
  { key: "byway", has: a => find(a, "equipment melee firearm", "shadow-bestiary-fetish-fastest-byway", "Raccourci le plus rapide", "Fastest Byway"),
    cost: { essence: 1 }, when: ({ p, state }) => p.side !== state.edge, text: () => "votre camp prend l’Avantage au tour suivant", effect: () => ({ claim: true, turns: 1 }) },

  { key: "burst", has: a => find(a, "merit", "hl-merit-burst-of-speed", "Pointe de vitesse", "Burst of Speed"), foot: true,
    text: () => "+5 Vitesse et Initiative ce tour (retirez vous-même 1 Éphémère)", effect: () => ({ speed: 5, init: 5, turns: 1 }) },
  { key: "swift", has: a => find(a, "dreadPower", "wtf-dread-swift", "Fulgurant", "Swift"), cost: { essence: 1 }, text: () => "Vitesse × 2 ce tour", effect: () => ({ mul: 2, turns: 1 }) },
  ...[[2, 2], [4, 3]].map(([essence, mul]) => ({ key: `speed-${mul}`, group: "speed", has: a => find(a, "numen", ["cofd-numen-speed", "wtf-numen-speed"], "Vitesse", "Speed"),
    label: () => `Vitesse × ${mul}`, cost: { essence }, text: () => "jusqu’à la fin de la poursuite", effect: () => ({ mul }) })),

  { key: "powerslide", has: a => find(a, "merit", "hl-merit-aggressive-driving", "Conduite agressive", "Aggressive Driving"), vehicle: true, extra: true,
    label: () => "Dérapage contrôlé", pool: () => ["attributes_physical.dexterity", "skills_physical.drive"],
    text: () => "dans un virage : les succès s’ajoutent à ce tour, le véhicule perd 1 Structure" },
  { key: "overdrive", has: () => true, vehicle: true, when: ({ p }) => !/horse/i.test(p.vehicle), label: () => "Pousser le véhicule",
    text: p => "Vitesse × 1,5 ce tour, malus du véhicule doublé, tout échec est critique", effect: () => ({ mul: 1.5, overdrive: true, turns: 1 }) }
];

/** Pouvoirs que ce participant peut activer maintenant. */
export function powersOf(actor, p, state) {
  return POWERS.flatMap(power => {
    const source = power.has(actor);
    if (!source || (power.foot && p.vehicle) || (power.vehicle && !p.vehicle)) return [];
    if (power.when && !power.when({ actor, p, state })) return [];
    if (p.boosts.some(b => b.key === power.key || (power.group && b.key.startsWith(`${power.group}-`)))) return [];
    return [{ key: power.key, label: power.label?.(source) ?? source.name, text: power.text(actor), cost: power.cost ?? {},
      pool: power.pool?.(actor) ?? null, resist: power.resist ?? null, minus: power.minus ?? null, extra: !!power.extra, onFoe: !!power.foe }];
  });
}

/** Effet d'un pouvoir activé. */
export function effectOf(actor, key, successes) {
  const power = POWERS.find(q => q.key === key), make = power?.foe ?? power?.effect;
  return make ? { turns: null, ...make(actor, successes), key, label: power.label?.(power.has(actor)) ?? power.has(actor).name } : null;
}

const RESOURCES = { vitae: "Vitae", essence: "Essence", willpower: "Volonté" };
export const costLabel = cost => Object.entries(cost).map(([key, n]) => `${n} ${RESOURCES[key]}`).join(", ");
/** Mise à jour de la fiche qui paie ces coûts, ou le nom de la ressource qui manque. */
export function payment(actor, costs) {
  const total = {}, update = {};
  for (const cost of costs) for (const [key, n] of Object.entries(cost)) total[key] = (total[key] ?? 0) + n;
  for (const [key, n] of Object.entries(total)) {
    const left = (Number(actor.system[key]?.value) || 0) - n;
    if (left < 0) return { missing: RESOURCES[key] };
    update[`system.${key}.value`] = left;
  }
  return { update };
}
