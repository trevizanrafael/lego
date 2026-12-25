import * as THREE from 'three';

/**
 * Ambiente de reflexo (IBL) de céu nublado: claridade suave vinda de cima, sem painéis de estúdio.
 * O ambiente de estúdio antigo estourava de branco qualquer parede clara, de dia e de noite.
 * A intensidade ao longo do dia fica em `LEGO_SHADER_GLOBALS.uLegoEnvScale`.
 */
export function createOvercastEnvironmentScene() {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 ground = vec3(0.10, 0.10, 0.11);
        vec3 horizon = vec3(0.62, 0.66, 0.70);
        vec3 zenith = vec3(0.86, 0.93, 1.00);
        vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.7, d.y));
        col = mix(ground, col, smoothstep(-0.22, 0.06, d.y));
        // Clarão largo do sol atrás das nuvens: dá brilho ao plástico e ao metal
        col += vec3(1.9, 1.8, 1.65) * pow(max(dot(d, normalize(vec3(0.45, 0.8, 0.35))), 0.0), 14.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const geometry = new THREE.SphereGeometry(10, 32, 16);
  scene.add(new THREE.Mesh(geometry, material));
  scene.dispose = () => { geometry.dispose(); material.dispose(); };
  return scene;
}
