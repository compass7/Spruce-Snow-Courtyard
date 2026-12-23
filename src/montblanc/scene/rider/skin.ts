import * as THREE from 'three';
import { clothing, type Outfit } from './clothing';
import { equipment, headgear } from './equipment';
import { Finish, Surface } from './surface';

export function riderGeometry(outfit: Outfit, far = false) {
  const skin = new Surface();
  clothing(skin, outfit, far);
  equipment(skin, outfit, far);
  headgear(skin, outfit, far);
  return skin.geometry();
}

// One draw per rider. Finish is constant over each garment, with fine detail sampled
// from the unposed vertex coordinates, so the weave never slides across the skin.
export function riderMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const bounce = { value: new THREE.Color() };
  const rim = { value: new THREE.Color() };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { snowBounce: bounce, edgeLight: rim });
    shader.vertexShader =
      `
      attribute float finish;
      varying float vFinish;
      varying vec3 vCloth;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vFinish = finish;
      vCloth = position;
    `,
      );
    shader.fragmentShader =
      `
      varying float vFinish;
      varying vec3 vCloth;
      uniform vec3 snowBounce;
      uniform vec3 edgeLight;
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        bool fleece = abs(vFinish - ${Finish.Fleece}.0) < .4;
        bool lens = abs(vFinish - ${Finish.Lens}.0) < .4;
        bool metal = abs(vFinish - ${Finish.Metal}.0) < .4;
        bool hair = abs(vFinish - ${Finish.Hair}.0) < .4;
        bool shell = vFinish > 6.5;
        if (vFinish > 7.5) {
          vec2 cell = (vCloth.xy + vec2(.37,.23) * vCloth.z) * 10.;
          vec2 tile = floor(cell);
          if (fract(cell.x) + fract(cell.y) > 1.) tile += .49;
          float colorway = fract(dot(tile,vec2(.36,.728)));
          diffuseColor.rgb *= .31 + colorway * 1.6;
          if (colorway > .88) diffuseColor.rgb = vec3(.52,.214,.069);
        }
        roughnessFactor = lens ? .13 : metal ? .29 : hair ? .49 : abs(vFinish-6.) < .4 ? .48 : .82;
        vec3 clothFw = fwidth(vCloth);
        float clothMaxFw = max(clothFw.x, max(clothFw.y, clothFw.z));
        if ((vFinish < 1.5 || shell) && vViewPosition.z < 6.5) {
          float weaveScale = fleece ? 220. : 300.;
          float weaveAA = (1. - smoothstep(0.45, 1.35, clothMaxFw * weaveScale))
            * (1. - smoothstep(3.2, 6.5, vViewPosition.z));
          if (weaveAA > 0.01) {
            vec3 q = fract(floor(vCloth * weaveScale) * .1031);
            q += dot(q, q.yzx + 33.33);
            float noise = fract((q.x + q.y) * q.z) - .5;
            diffuseColor.rgb *= 1. + noise * (fleece ? .22 : .065) * weaveAA;
          }
        }
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor = metal ? .52 : lens ? .28 : .0;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 eye = normalize(vViewPosition);
        float edge = pow(max(0.0001, 1. - clamp(dot(normal,eye),0.,1.)), fleece ? 1.65 : 3.);
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        float key = smoothstep(-.38, .58, dot(worldN, normalize(vec3(-.6, .68, -.36))));
        float sky = max(0.,dot(worldN,normalize(vec3(-.52,.86,.34))));
        if(shell) {
          // Small bias folds cut diagonally across the larger sculpted ones.
          vec3 f = vCloth;
          float fold = (f.y + .032*sin(25.*f.x + 14.*f.y) + .24*f.z)*99.;
          float trough = pow(max(0.0001, .5+.5*sin(fold)), 4.);
          float zone = smoothstep(.1,.95, .5+.5*cos(32.*f.y+18.*f.x-12.*f.z));
          outgoingLight += diffuseColor.rgb*snowBounce*(.34+.69*sky);
          outgoingLight *= 1.+zone*(.118*cos(fold)-.265*trough);
        } else {
          outgoingLight += diffuseColor.rgb * snowBounce * (.62 + .38 * worldN.y);
        }
        outgoingLight += edgeLight * edge * key * (fleece ? 1.35 : hair ? .18 : shell ? .78 : .19);
        if (hair) outgoingLight *= vec3(.56,.42,.39);
        if (abs(vFinish-6.) < .4) outgoingLight *= .68;
        if (lens) outgoingLight += edgeLight * (.05 + .58 * smoothstep(.08,.22, worldN.y));
        #include <opaque_fragment>
      `,
        );
  };
  material.customProgramCacheKey = () => 'alpine-rider-skin-v2';
  return { material, bounce, rim };
}

export function updateLighting(skin: ReturnType<typeof riderMaterial>, night: boolean, shade: number) {
  skin.bounce.value.setRGB(0.36, 0.39, 0.46).multiplyScalar(night ? 0.27 : 1);
  skin.rim.value.setRGB(1.24, 0.59, 0.32).lerp(skin.bounce.value, night ? 1 : shade);
}
