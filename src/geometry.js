import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function bakeParts(parts, {unlit = false, castShadow = false, receiveShadow = true} = {}) {
  const geometries = [];
  for (const {geometry, matrix, color} of parts) {
    const copy = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    copy.applyMatrix4(matrix);
    copy.deleteAttribute('uv');
    const shade = new T.Color(color);
    const colors = new Float32Array(copy.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = shade.r;
      colors[i + 1] = shade.g;
      colors[i + 2] = shade.b;
    }
    copy.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometries.push(copy);
  }
  const combined = mergeGeometries(geometries);
  geometries.forEach(geometry => geometry.dispose());
  const Material = unlit ? T.MeshBasicMaterial : T.MeshLambertMaterial;
  const mesh = new T.Mesh(combined, new Material({vertexColors:true,flatShading:true}));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}
