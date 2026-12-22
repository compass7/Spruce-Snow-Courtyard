import * as THREE from 'three';
import { postX } from './courtyardHeight';
import { getDirectionalWoodTextures } from './courtyardTextures';

export function cedarMaterial(lit: { value: number }, structure: 'gazebo' | 'pergola' | 'fence') {
  const { map, normalMap } = getDirectionalWoodTextures('vertical');
  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.53, 0.53),
    vertexColors: true,
    roughness: 0.79,
  });
  mat.customProgramCacheKey = () => 'cedar-' + structure;
  // Local, texture-modulated bounce under the eaves, without adding a point light per bulb.
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.lamps = lit;
    shader.vertexShader =
      'attribute vec3 section; varying vec3 vSection; varying vec3 localWood;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n localWood = position; vSection=section;',
      );
    shader.fragmentShader =
      'uniform float lamps; varying vec3 vSection; varying vec3 localWood;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        float grain=dot(diffuseColor.rgb,vec3(.36,.5,.14));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grain),.48)*vec3(.85,.745,.64);
        float rings=length(vSection.xy*vec2(1.,.86)+vec2(.17,-.08));
        float lateWood=smoothstep(.42,.95,sin(114.*rings+grain*6.));
        diffuseColor.rgb*=1.-.35*lateWood*smoothstep(.8,1.,vSection.z);
        float contact=length(vec2(max(0.,abs(localWood.x)-1.16),max(0.,abs(localWood.z)-1.18)));
        if(localWood.y<.245) diffuseColor.rgb*=1.-.49*exp(-3.*contact*contact);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        vec3 p=abs(localWood);
        ${
          structure === 'fence'
            ? 'float glow = 0.16;'
            : structure === 'gazebo'
              ? `
        float ledge=min(abs(p.x-1.92),abs(p.z-1.55));
        float eaves=exp(-3.*ledge*ledge-2.3*(p.y-2.48)*(p.y-2.48));
        float gate=exp(-2.8*(p.x-1.96)*(p.x-1.96)-2.*(p.y-3.26)*(p.y-3.26));
        float glow=.074+.77*eaves+.125*gate;
        `
              : `
        // Reflected light from the pavilion on the west face, fading across the open bays.
        float glow=.12+.51*exp(-.58*max(0.,localWood.x+${postX})-.29*(localWood.y-2.)*(localWood.y-2.));
        `
        }
        float ground=smoothstep(.18,.45,p.y);
        totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.045,.061,.103)+
          lamps*vec3(1.,.73,.37)*glow*(.5+.5*ground));
      `,
        );
  };
  return mat;
}
