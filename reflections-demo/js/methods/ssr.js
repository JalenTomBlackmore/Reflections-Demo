// ssr.js
// Jay's screen-space reflections.
//
// Two passes every frame:
//   1. Geometry pass: draw the scene into a G-buffer (three textures instead of the screen),
//      storing each pixel's lit colour and reflectivity, its view-space normal and its depth.
//   2. Reflection pass: draw one triangle over the whole screen. For every reflective pixel,
//      step a ray along the reflection direction and use the stored depth to find what it hits,
//      then copy that pixel's colour as the reflection.
//
// References:
// - McGuire and Mara (2014), "Efficient GPU Screen-Space Ray Tracing", Journal of Computer Graphics
//   Techniques 3(4), https://jcgt.org/published/0003/04/04/ (the ray march, thickness test and its limits)
// - Wronski (2014), "The future of screenspace reflections",
//   https://bartwronski.com/2014/01/25/the-future-of-screenspace-reflections/ (where the method fails)
// - Rendering to textures with a framebuffer: https://webgl2fundamentals.org/webgl/lessons/webgl-render-to-texture.html
// - Several outputs at once (drawBuffers): https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/drawBuffers
// - Matrix maths: gl-matrix (lib/gl-matrix-min.js), https://glmatrix.net

// ---------- pass 1: geometry into the G-buffer ----------

// Same as standardVertexSource, plus the view-space normal the reflection pass needs.
const gBufferVertexSource = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 colour;

uniform mat4 uModel;
uniform mat3 uNormalModel;
uniform mat4 uView;
uniform mat4 uProjection;

out vec3 vWorldNormal;
out vec3 vViewNormal;
out vec3 vColour;

void main() {
    vWorldNormal = uNormalModel * normal;
    vViewNormal = mat3(uView) * vWorldNormal;   // the view matrix only turns and moves, so this is safe for normals
    vColour = colour;
    gl_Position = uProjection * uView * uModel * vec4(position, 1.0);
}`;

// Writes two outputs at once (one per G-buffer texture).
const gBufferFragmentSource = fragmentHeader + shadeGLSL + `
uniform float uReflectivity;
in vec3 vWorldNormal;
in vec3 vViewNormal;
in vec3 vColour;
layout(location = 0) out vec4 outColour;   // rgb = lit colour, a = reflectivity
layout(location = 1) out vec4 outNormal;   // xyz = view-space normal

void main() {
    outColour = vec4(shade(vColour, vWorldNormal), uReflectivity);
    outNormal = vec4(normalize(vViewNormal), 0.0);
}`;

// ---------- pass 2: reflections onto the canvas ----------

const ssrFragmentSource = fragmentHeader + `
uniform sampler2D uColourTexture;
uniform sampler2D uNormalTexture;
uniform sampler2D uDepthTexture;
uniform mat4 uProjection;
uniform mat4 uInverseProjection;
uniform vec3 uSkyColour;
uniform int uMaxSteps;
uniform float uStepSize;
uniform float uThickness;
uniform int uRefine;       // 1 = binary search for the exact hit
uniform int uEdgeFade;     // 1 = fade reflections near the screen edges and the end of the ray
uniform int uDebugView;    // 0 = final picture, 1 = colour, 2 = normals, 3 = depth, 4 = reflectivity

in vec2 vUv;
out vec4 outColour;

// Rebuild a pixel's 3D position (view space, camera at the origin looking down -z)
// from its screen position and stored depth.
vec3 viewPositionAt(vec2 uv) {
    float depth = texture(uDepthTexture, uv).r;
    vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec4 view = uInverseProjection * clip;
    return view.xyz / view.w;
}

// Where a view-space point lands on the screen (0 to 1 on each axis).
vec2 screenPositionOf(vec3 viewPosition) {
    vec4 clip = uProjection * vec4(viewPosition, 1.0);
    return (clip.xy / clip.w) * 0.5 + 0.5;
}

bool onScreen(vec2 uv) {
    return uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0;
}

// How far the ray point is behind the surface stored at its pixel (above 0 = behind).
float behindBy(vec3 rayPosition) {
    vec2 uv = screenPositionOf(rayPosition);
    return viewPositionAt(uv).z - rayPosition.z;
}

void main() {
    vec4 base = texture(uColourTexture, vUv);

    if (uDebugView == 1) { outColour = vec4(base.rgb, 1.0); return; }
    if (uDebugView == 2) { outColour = vec4(texture(uNormalTexture, vUv).xyz * 0.5 + 0.5, 1.0); return; }
    if (uDebugView == 3) { float z = -viewPositionAt(vUv).z; outColour = vec4(vec3(z / 30.0), 1.0); return; }
    if (uDebugView == 4) { outColour = vec4(vec3(base.a), 1.0); return; }

    float reflectivity = base.a;
    if (reflectivity == 0.0) {   // not reflective (or sky): keep the colour as it is
        outColour = vec4(base.rgb, 1.0);
        return;
    }

    vec3 position = viewPositionAt(vUv);
    vec3 normal = normalize(texture(uNormalTexture, vUv).xyz);
    vec3 viewDirection = normalize(position);                 // from the camera to this pixel
    vec3 rayDirection = normalize(reflect(viewDirection, normal));

    // Step the ray through view space until it goes behind something stored in the depth buffer.
    vec3 rayPosition = position + normal * 0.01;   // start just off the surface so it doesn't hit itself
    vec3 previousPosition = rayPosition;
    bool hit = false;
    float stepsTaken = 0.0;
    for (int i = 0; i < 512; i++) {               // GLSL needs a fixed loop size, so we break early
        if (i >= uMaxSteps) { break; }
        previousPosition = rayPosition;
        rayPosition = rayPosition + rayDirection * uStepSize;
        stepsTaken = float(i);
        if (rayPosition.z > 0.0) { break; }                       // went behind the camera
        if (!onScreen(screenPositionOf(rayPosition))) { break; }  // left the screen: nothing stored there
        float difference = behindBy(rayPosition);
        if (difference > 0.0 && difference < uThickness) {
            hit = true;
            break;
        }
    }

    vec3 reflection = uSkyColour;
    float weight = 0.0;
    if (hit) {
        // Binary search between the last point in front and the first point behind.
        if (uRefine == 1) {
            vec3 front = previousPosition;
            vec3 back = rayPosition;
            for (int j = 0; j < 6; j++) {
                vec3 middle = (front + back) * 0.5;
                if (behindBy(middle) > 0.0) { back = middle; } else { front = middle; }
            }
            rayPosition = back;
        }
        vec2 hitUv = screenPositionOf(rayPosition);
        reflection = texture(uColourTexture, hitUv).rgb;
        weight = 1.0;
        if (uEdgeFade == 1) {
            float edge = min(min(hitUv.x, 1.0 - hitUv.x), min(hitUv.y, 1.0 - hitUv.y));
            // fade near the screen edge, and over the last quarter of the ray's steps
            weight = smoothstep(0.0, 0.08, edge) * (1.0 - smoothstep(0.75, 1.0, stepsTaken / float(uMaxSteps)));
        }
    }

    // Where the reflection fades out, the sky colour takes over (same fallback as mirrored copies).
    vec3 reflected = mix(uSkyColour, reflection, weight);
    outColour = vec4(mix(base.rgb, reflected, reflectivity), 1.0);
}`;

// ---------- the method ----------

let gBufferProgram = null;
let ssrProgram = null;
let gBuffer = null;   // { framebuffer, colourTexture, normalTexture, depthTexture }

function createScreenTexture(gl, internalFormat, format, type, width, height) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);
    // NEAREST: read exact pixels, no blending between neighbours (depth textures need this)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
}

function deleteGBuffer(gl) {
    if (gBuffer === null) {
        return;
    }
    gl.deleteFramebuffer(gBuffer.framebuffer);
    gl.deleteTexture(gBuffer.colourTexture);
    gl.deleteTexture(gBuffer.normalTexture);
    gl.deleteTexture(gBuffer.depthTexture);
    gBuffer = null;
}

// One framebuffer with three textures: colour + reflectivity, normal, depth
// (render to texture, as in the webgl2fundamentals lesson above).
function createGBuffer(gl, width, height) {
    const colourTexture = createScreenTexture(gl, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, width, height);
    const normalTexture = createScreenTexture(gl, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, width, height);
    const depthTexture = createScreenTexture(gl, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, width, height);

    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colourTexture, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, normalTexture, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTexture, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);   // write both outputs (MDN drawBuffers)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("G-buffer framebuffer is not complete (float textures may not be supported)");
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gBuffer = {
        framebuffer: framebuffer,
        colourTexture: colourTexture,
        normalTexture: normalTexture,
        depthTexture: depthTexture
    };
}

function bindTexture(gl, program, unit, texture, name) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniformLocation(gl, program, name), unit);
}

const ssrMethod = {
    name: "Screen-space reflections",
    shortName: "ssr",

    // Sliders in the panel's Method settings folder. 0 to 1 with step 1 works as on/off.
    params: [
        { key: "maxSteps", label: "Max steps", min: 16, max: 512, step: 16, value: 128 },
        { key: "stepSize", label: "Step size", min: 0.02, max: 0.5, step: 0.01, value: 0.1 },
        { key: "thickness", label: "Thickness", min: 0.05, max: 2, step: 0.05, value: 0.3 },
        { key: "refine", label: "Refine hit", min: 0, max: 1, step: 1, value: 1 },
        { key: "edgeFade", label: "Edge fade", min: 0, max: 1, step: 1, value: 1 },
        { key: "debugView", label: "Debug view", min: 0, max: 4, step: 1, value: 0 }
    ],

    init: function (gl, env) {
        gBufferProgram = createProgram(gl, gBufferVertexSource, gBufferFragmentSource);
        ssrProgram = createProgram(gl, fullscreenVertexSource, ssrFragmentSource);
    },

    // The G-buffer textures are the size of the canvas, so they get remade when it changes.
    resize: function (gl, env, width, height) {
        deleteGBuffer(gl);
        createGBuffer(gl, width, height);
    },

    render: function (gl, env) {
        const sky = env.scene.skyColour;

        // Pass 1: geometry into the G-buffer. Clearing to reflectivity 0 marks the sky as "not reflective".
        gl.bindFramebuffer(gl.FRAMEBUFFER, gBuffer.framebuffer);
        gl.viewport(0, 0, env.width, env.height);
        gl.clearBufferfv(gl.COLOR, 0, [sky[0], sky[1], sky[2], 0]);
        gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(gBufferProgram);
        gl.uniformMatrix4fv(uniformLocation(gl, gBufferProgram, "uView"), false, env.camera.view);
        gl.uniformMatrix4fv(uniformLocation(gl, gBufferProgram, "uProjection"), false, env.camera.projection);
        env.drawObjects(gBufferProgram, env.all);

        // Pass 2: reflections onto the canvas. A fullscreen pass needs no depth test.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(ssrProgram);
        bindTexture(gl, ssrProgram, 0, gBuffer.colourTexture, "uColourTexture");
        bindTexture(gl, ssrProgram, 1, gBuffer.normalTexture, "uNormalTexture");
        bindTexture(gl, ssrProgram, 2, gBuffer.depthTexture, "uDepthTexture");
        gl.uniformMatrix4fv(uniformLocation(gl, ssrProgram, "uProjection"), false, env.camera.projection);
        gl.uniformMatrix4fv(uniformLocation(gl, ssrProgram, "uInverseProjection"), false, env.camera.inverseProjection);
        gl.uniform3fv(uniformLocation(gl, ssrProgram, "uSkyColour"), sky);
        gl.uniform1i(uniformLocation(gl, ssrProgram, "uMaxSteps"), env.values.maxSteps);
        gl.uniform1f(uniformLocation(gl, ssrProgram, "uStepSize"), env.values.stepSize);
        gl.uniform1f(uniformLocation(gl, ssrProgram, "uThickness"), env.values.thickness);
        gl.uniform1i(uniformLocation(gl, ssrProgram, "uRefine"), env.values.refine);
        gl.uniform1i(uniformLocation(gl, ssrProgram, "uEdgeFade"), env.values.edgeFade);
        gl.uniform1i(uniformLocation(gl, ssrProgram, "uDebugView"), env.values.debugView);
        env.drawFullscreen();

        // Unbind the G-buffer textures so the next geometry pass can write to them.
        for (let unit = 0; unit < 3; unit++) {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, null);
        }
    },

    // Per pixel: colour RGBA8 (4 bytes) + normal RGBA16F (8 bytes) + depth 24-bit (stored in 4 bytes)
    memoryBytes: function (width, height) {
        return width * height * (4 + 8 + 4);
    }
};
