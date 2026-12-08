import * as THREE from 'three';

export function createGameScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#7ca3b8');
  scene.fog = new THREE.Fog('#7ca3b8', 35, 95);

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    180
  );

  const hemiLight = new THREE.HemisphereLight('#dceeff', '#46543b', 0.85);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight('#fff5e0', 1.3);
  dirLight.position.set(18, 28, 14);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);

  const areaGroup = new THREE.Group();
  scene.add(areaGroup);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return {
    renderer,
    scene,
    camera,
    areaGroup,
    render() {
      renderer.render(scene, camera);
    },
  };
}