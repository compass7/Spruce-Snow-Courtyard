import { footX, Pattern } from './surface';

// All distances are in the original pattern pieces' meters. Use the screen footprint
// to keep fine stripes and piping from shimmering as the follow camera pulls away.
export const garmentPrints = /* glsl */ `
float band(float d, float halfWidth, float aa) {
  return 1.0 - smoothstep(halfWidth-aa, halfWidth+aa, abs(d));
}

float fleck(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec3 printGarment(vec3 dye, int panel, vec3 p, float aa) {
  vec3 chalk = vec3(.92,.85,.76);
  vec3 charcoal = vec3(.014,.014,.024);
  vec3 silver = vec3(.81,.74,.98);
  float x = p.x, y = p.y, z = p.z;
  if (panel == ${Pattern.Comet}) {
    // Two tapering arcs meeting at the outside of the turn.
    float u = (x + .145) / .30;
    float t = clamp(u, .0, 1.);
    float center = .147 + t * .105;
    float curl = .043 * sqrt(max(.0, 1. - t*t));
    float stroke = min(abs(y-center+curl), abs(y-center-curl-.105*(1.-t)));
    float mask = band(stroke, .022 * smoothstep(.0,.45,t), aa);
    if (u > 1.) mask = 1. - smoothstep(.022-aa,.022+aa,length(vec2(x-.155,y-.269)));
    dye = mix(dye, silver, mask * smoothstep(.0,.09,u));
    dye *= 1. - .34 * band(y-.094, .018, aa);
  } else if (panel == ${Pattern.CometSleeve}) {
    float arc = x - .061 * sin(y * 12. - .3);
    dye = mix(dye, silver, band(arc, .021, aa) * smoothstep(-.55,-.31,y) * smoothstep(.01,.04,z));
  } else if (panel == ${Pattern.CometPants}) {
    float line = abs(z) + .025 * sin(13.*y) - .094;
    float slash = smoothstep(.0,.018,line) * (1.-smoothstep(-.34,-.29,y+.36*x));
    dye = mix(dye, vec3(.174,.017,.38), slash);
  } else if (panel == ${Pattern.Pine} || panel == ${Pattern.Race}) {
    bool pine = panel == ${Pattern.Pine};
    float seam = y - (pine ? .37 : .394) + .19*abs(x);
    dye = mix(dye, pine ? chalk : charcoal, smoothstep(-aa,aa,seam));
    dye *= 1. - .42 * band(seam+.003,.0025,aa);
  } else if (panel == ${Pattern.RaceSleeve}) {
    dye = mix(dye, charcoal, smoothstep(-.09,-.076,y));
    float tape = abs(x-.008)-.025;
    dye = mix(dye, chalk, band(tape,.012,aa) * smoothstep(.01,.04,z) * smoothstep(-.56,-.53,y));
  } else if (panel == ${Pattern.Ice}) {
    float princess = abs(x) - .135 - .039*sin((y-.24)*8.);
    dye *= 1. - .28*band(princess,.0025,aa);
  } else if (panel == ${Pattern.GoldRails}) {
    float rail = .087 + .025*z*z;
    dye = mix(dye, vec3(.94,.68,.36), band(abs(x)-rail,.004,aa));
  } else if (panel == ${Pattern.Pinstripe}) {
    float center = abs(x) - ${footX};
    dye = mix(dye, vec3(.94,.68,.36), band(abs(center)-.024,.0028,aa));
  } else if (panel == ${Pattern.Carbon}) {
    float slash = z + .7*x - .563;
    dye *= 1. + .18*cos(310.*(x+z))*(1.-smoothstep(.003,.009,aa));
    dye = mix(dye, vec3(.91,.025,.013), smoothstep(-aa,aa,slash));
  } else if (panel == ${Pattern.Stardust} || panel == ${Pattern.Cream}) {
    vec2 cell = p.xz*56.;
    float star = fleck(floor(cell));
    float spark = 1. - smoothstep(.035,.15+aa*20.,length(fract(cell)-.5));
    if (panel == ${Pattern.Stardust}) {
      float cloud = .52+.32*sin(z*15.+6.*x)+.16*cos(x*36.-z*12.);
      dye += vec3(.38,.053,.75)*cloud*cloud;
      dye += vec3(.9,.76,1.) * spark * smoothstep(.76,.98,star);
    } else {
      dye += .52 * spark * smoothstep(.8,.98,star);
      dye *= 1.-.095*band(abs(z)-.684,.002,aa);
    }
  }
  if (z < -.065 && (panel == ${Pattern.Ice} || panel == ${Pattern.Race} ||
      (panel == ${Pattern.Pine} && y > .29))) {
    dye *= 1. - .68*band(x,.005,aa);
  }
  return dye;
}
`;
