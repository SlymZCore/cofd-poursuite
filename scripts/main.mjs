import { MODULE_ID, SETTING, onSocket, readState } from "./chase.mjs";
import { newChase } from "./rules.mjs";
import { openTracker, refreshTracker } from "./app.mjs";

let wasStarted = false;

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, SETTING, {
    scope: "world", config: false, type: Object, default: newChase(),
    onChange: () => {
      const { started } = readState();
      if (started && !wasStarted) openTracker();
      else refreshTracker();
      wasStarted = started;
    }
  });
});

Hooks.once("ready", () => {
  game.socket.on(`module.${MODULE_ID}`, onSocket);
  const state = readState();
  wasStarted = state.started;
  if (state.started && !state.over) openTracker();
});

Hooks.on("getSceneControlButtons", controls => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools[MODULE_ID] = {
    name: MODULE_ID, title: "Poursuite", icon: "fa-solid fa-person-running", order: Object.keys(tools).length,
    button: true, onChange: () => openTracker()
  };
});
