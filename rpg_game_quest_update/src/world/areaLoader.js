// src/world/areaLoader.js
export function createAreaLoader(areaGroup) {
  let currentArea = null;

  // ctx carries game hooks into the area (e.g. onEnemyKilled)
  function load(areaModule, spawnId = 'default', ctx = {}) {
    if (currentArea?.unload) {
      currentArea.unload();
    }
    areaGroup.clear();
    currentArea = areaModule.build(areaGroup, spawnId, ctx);
    return currentArea;
  }

  return {
    load,
    getCurrent: () => currentArea,
  };
}
