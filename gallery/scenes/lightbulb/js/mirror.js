// Planar reflection: the scene drawn once from below the ground, for the pond and the glossy swirl floor to mirror.
import * as THREE from 'three';
import { mirrorMap, mirrorMatrix } from './common.js';

export function makeMirror(renderer, scene) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  mirrorMap.value = target.texture;
  const cam = new THREE.PerspectiveCamera(), dir = new THREE.Vector3(), up = new THREE.Vector3(), aim = new THREE.Vector3(), hidden = [];
  scene.traverse(o => { if (o.userData.noMirror) hidden.push(o); });
  return {
    size(w, h) { target.setSize(w >> 1, h >> 1); },
    render(camera) {
      camera.updateMatrixWorld();
      cam.position.copy(camera.position); cam.position.y *= -1;
      camera.getWorldDirection(dir); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      dir.y *= -1; up.y *= -1;
      cam.up.copy(up); cam.lookAt(aim.copy(cam.position).add(dir)); cam.updateMatrixWorld();
      cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirrorMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      const shown = hidden.map(o => o.visible);
      hidden.forEach(o => o.visible = false);
      renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(null);
      hidden.forEach((o, i) => o.visible = shown[i]);
    },
  };
}
