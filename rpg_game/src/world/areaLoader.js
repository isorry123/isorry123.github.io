export function createAreaLoader(areaGroup, scene, renderer) {
  const registry = new Map();
  let currentArea = null;

  function register(areaId, areaModule) {
    registry.set(areaId, areaModule);
  }

  function load(areaId, spawnId = 'default') {
    const areaModule = registry.get(areaId);
    if (!areaModule) {
      throw new Error(`Unknown area: ${areaId}`);
    }

    if (currentArea?.unload) {
      currentArea.unload();
    }
    areaGroup.clear();

    currentArea = areaModule.build(areaGroup, spawnId);

    if (currentArea.skyColor && scene?.background) {
      scene.background.set(currentArea.skyColor);
      if (scene.fog) {
        scene.fog.color.set(currentArea.skyColor);
      }
    }

    if (renderer?.info?.memory) {
      const { geometries, textures } = renderer.info.memory;
      console.log(
        `[Area: ${currentArea.id}] GPU memory -> geometries: ${geometries}, textures: ${textures}`
      );
    }

    return currentArea;
  }

  return {
    register,
    load,
    getCurrent: () => currentArea,
  };
}
