import * as THREE from 'three';
import { needleMap } from './heroSpruceGeometry';

const wind = `
  uniform float time, shake;
  vec3 bend(vec3 p) {
    float r = length(p.xz);
    float breeze = sin(time*1.1 + p.y*1.8 + p.x) * .009;
    float wobble = sin(25.*shake - p.y*.7)*shake;
    p.y += r*(breeze+.065*wobble);
    p.x += .0016*p.y*p.y*(breeze*1.7+.82*wobble);
    return p;
  }
`;
const palette = `
  uniform float night, dusk, mode, time, lit;
  uniform bool natural;
  vec3 hue(float a) {
    return .56+.44*cos(vec3(0.,-2.094,2.094)+a);
  }
  vec3 lampColor(float y) {
    return mode > 1.5 ? hue(y*1.9-time*1.5) : vec3(1.,.46,.125);
  }
`;
const project = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(bend(p),1.);';

export function canopyMaterials(natural = false) {
  const uniforms = {
    natural: { value: natural },
    time: { value: 0 },
    shake: { value: 0 },
    night: { value: 1 },
    dusk: { value: 0 },
    mode: { value: 0 },
    lit: { value: 1 },
    scale: { value: 800 },
    sun: { value: new THREE.Vector3() },
    map: { value: needleMap() },
  };
  const foliage = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader:
      wind +
      `
      attribute mat4 sprayMatrix;
      attribute vec2 light;
      varying vec2 vUv, vLight;
      varying float height;
      uniform vec3 sun;
      uniform bool natural;
      void main(){
        vec3 p = (sprayMatrix*vec4(position,1.)).xyz;
        vUv=uv;
        vLight=light;
        if(natural){
          vec3 dir=normalize(vec3(p.x,.6,p.z));
          vLight.x *= .78 + .57*max(dot(dir,sun),0.) + .18*dir.x;
        }
        height=p.y;
        ${project}
      }`,
    fragmentShader:
      palette +
      `
      varying vec2 vUv, vLight;
      varying float height;
      uniform sampler2D map;
      void main(){
        vec4 tex=texture2D(map,vUv);
        if(tex.a<.36) discard;
        float tip=.58+.52*vUv.y;
        vec3 pine=mix(vec3(.066,.139,.09),vec3(.013,.026,.023),night);
        pine+=vec3(.046,.018,.005)*dusk;
        if(natural) pine+=mix(vec3(.012,.026,.021),vec3(.011,.023,.035),night);
        else pine+=lampColor(height)*vLight.y*(.041+.17*night)*lit;
        gl_FragColor=vec4(pine*tex.r*tip*vLight.x,1.);
        #include <colorspace_fragment>
      }`,
  });
  const powder = new THREE.ShaderMaterial({
    uniforms,
    vertexShader:
      wind +
      `
      attribute float shade, glow;
      varying vec3 n, vPos;
      varying vec2 light;
      void main(){
        vec3 p=position;
        n=normal;
        vPos=p;
        light=vec2(shade,glow);
        ${project}
      }`,
    fragmentShader:
      palette +
      `
      uniform vec3 sun;
      varying vec3 n, vPos;
      varying vec2 light;
      void main(){
        vec3 normal=normalize(n);
        float top=clamp(.5+normal.y*.5,0.,1.);
        float key=max(0.,dot(normal,sun));
        vec3 sky=mix(vec3(.46,.62,.88),vec3(.26,.31,.47),night);
        vec3 direct=mix(vec3(.56,.52,.46),vec3(.13,.135,.18),night);
        sky=mix(sky,vec3(.49,.43,.57),.52*dusk);
        direct+=vec3(.48,.21,.07)*dusk;
        vec3 col=(sky*(.24+.73*top)+key*direct)*light.x;
        float radius=natural ? 2.15-1.95*pow(max(0.,(vPos.y-2.)/7.5),1.75) : 3.1-.34*vPos.y;
        float outside=smoothstep(.04,1.,length(vPos.xz)/max(.25,radius));
        col*=.42+.58*outside;
        if(natural){
          col *= mix(vec3(1.),vec3(.69,.78,.94),night);
          col += vec3(.12,.062,.024)*night*max(normal.x,0.)*outside*exp(-.36*vPos.y);
        } else {
          col+=lampColor(vPos.y)*(.07+.85*night)*light.y*lit;
          col+=vec3(.19,.068,.014)*night*max(normal.x,0.)*outside;
        }
        float grain=fract(sin(dot(floor(vPos*185.),vec3(12.9,78.23,36.1)))*4375.54);
        gl_FragColor=vec4(col*(.96+.08*grain),1.);
        #include <colorspace_fragment>
      }`,
  });
  return { uniforms, foliage, powder };
}

export function spruceMaterials() {
  const {uniforms, foliage, powder} = canopyMaterials();
  const cord = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: wind + 'void main(){vec3 p=position;' + project + '}',
    fragmentShader: 'void main(){gl_FragColor=vec4(.027,.021,.009,1.);}',
  });
  const bulbs = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader:
      wind +
      `
      attribute float phase;
      uniform float scale;
      varying float seed, height;
      void main(){
        seed=phase;
        height=position.y;
        vec4 mv=modelViewMatrix*vec4(bend(position),1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(scale*(.295+.067*sin(phase*7.))/-mv.z,11.,80.);
      }`,
    fragmentShader:
      palette +
      `
      varying float seed,height;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float d=length(q);
        if(d>1.) discard;
        float pulse=mode==1. ? .23+.77*pow(.5+.5*sin(3.7*time+seed),2.) : .91+.09*sin(time*1.8+seed);
        vec3 gold=lampColor(height);
        if(mode<1.5) gold+=vec3(0.,.12,.095)*sin(seed);
        float halo=exp(-d*4.4)*.83*(1.-d);
        float core=1.-smoothstep(.056,.164,d);
        vec3 c=gold*halo+mix(gold,vec3(1.),.18)*core*3.1;
        gl_FragColor=vec4(c*pulse*(.33+night*.94)*lit,1.);
        #include <colorspace_fragment>
      }`,
  });
  // Reflected sky, snowline and pin lights on a polished, tinted glass shell.
  const glass = new THREE.ShaderMaterial({
    uniforms,
    vertexShader:
      wind +
      `
      varying vec3 n, eye, tint;
      void main(){
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        eye=-(modelViewMatrix*vec4(p,1.)).xyz;
        tint=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:
      palette +
      `
      varying vec3 n, eye, tint;
      void main(){
        vec3 N=normalize(n), V=normalize(eye);
        vec3 R=reflect(-V,N);
        float rim=pow(1.-max(0.,dot(N,V)),3.);
        float horizon=smoothstep(.09,.25,abs(R.y+.08));
        vec3 c=tint*(.28+.68*horizon+max(0.,N.y)*.34);
        c+=vec3(.22,.34,.55)*(.35*rim+.16*max(R.y,0.));
        c+=vec3(1.,.84,.48)*(pow(max(dot(R,normalize(vec3(-.6,.8,.4))),0.),44.)*2.
            +pow(max(dot(R,normalize(vec3(.9,.15,.45))),0.),74.));
        gl_FragColor=vec4(c*(1.-.22*night),1.);
        #include <colorspace_fragment>
      }`,
  });
  return { uniforms, foliage, powder, cord, bulbs, glass };
}
