// src/world/areaLoader.js
export function createAreaLoader(areaGroup) {
  let currentArea = null;

  function load(areaModule, spawnId = 'default') {
    if (currentArea?.unload) {
      currentArea.unload();
    }
    areaGroup.clear();
    currentArea = areaModule.build(areaGroup, spawnId);
    return currentArea;
  }

  return {
    load,
    getCurrent: () => currentArea,
  };
}