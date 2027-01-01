import { MODULE_ID, SETTING, newTurns, onSocket, readState, rollFor } from "./chase.mjs";
import { newChase } from "./rules.mjs";
import { openTracker, refreshTracker } from "./app.mjs";

let wasStarted = false;

/** Ouvre la poursuite et le jet chez le joueur dont c'est le tour. Les autres joueurs ne reçoivent rien. */
async function promptTurns() {
  const ids = newTurns();
  if (!ids.length) return;
  await openTracker();
  for (const id of ids) rollFor(id).catch(error => ui.notifications.error(error.message));
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, SETTING, {
    scope: "world", config: false, type: Object, default: newChase(),
    onChange: () => {
      const { started } = readState();
      if (started && !wasStarted && game.user.isGM) openTracker();
      else refreshTracker();
      wasStarted = started;
      promptTurns();
    }
  });
});

Hooks.once("ready", () => {
  game.socket.on(`module.${MODULE_ID}`, onSocket);
  const state = readState();
  wasStarted = state.started;
  if (state.started && !state.over && game.user.isGM) openTracker();
  promptTurns();
});

// Une forme, un État ou un Atout qui change en pleine course change la Vitesse et les bonus affichés.
const onSheet = document => {
  const actor = document.documentName === "Actor" ? document : document.parent;
  if (readState().participants.some(p => p.uuid === actor?.uuid)) refreshTracker();
};
for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem"]) Hooks.on(hook, onSheet);

Hooks.on("getSceneControlButtons", controls => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools[MODULE_ID] = {
    name: MODULE_ID, title: "Poursuite", icon: "fa-solid fa-person-running", order: Object.keys(tools).length,
    button: true, onChange: () => openTracker()
  };
});
