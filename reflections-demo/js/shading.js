// shading.js
// The one lighting function every method uses. Lit colours then match exactly between
// methods, so the image comparison only measures differences in the reflections.
//
// GLSL can't include other files, so shared shader code gets pasted together as text:
//   const source = fragmentHeader + shadeGLSL + `...your main()...`;
// fragmentHeader has to go first (#version 300 es must be the very first line)
// and shade() has to come before main() uses it.
// env.drawObjects() sets uLightDirection and uAmbient for you.
//
// Lambert (diffuse) light only, no shiny highlights. Screen-space reflections copy the colour
// the camera saw, so a highlight would end up in the wrong place in its reflection.

const shadeGLSL = `
uniform vec3 uLightDirection;   // world space, length 1, pointing towards the light
uniform float uAmbient;

vec3 shade(vec3 baseColour, vec3 worldNormal) {
    float diffuse = max(dot(normalize(worldNormal), uLightDirection), 0.0);
    return baseColour * (uAmbient + (1.0 - uAmbient) * diffuse);
}
`;

// The first lines every fragment shader in the project starts with.
const fragmentHeader = `#version 300 es
precision highp float;
`;
