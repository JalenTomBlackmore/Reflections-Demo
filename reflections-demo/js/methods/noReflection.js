// noReflection.js
// The baseline: the scene with a plain floor and no reflection.
// It's also the worked example of the method interface that ssr.js and mirror.js follow.

const baselineFragmentSource = fragmentHeader + shadeGLSL + `
in vec3 vWorldNormal;
in vec3 vColour;
out vec4 outColour;

void main() {
    outColour = vec4(shade(vColour, vWorldNormal), 1.0);
}`;

let baselineProgram = null;

const noReflectionMethod = {
    name: "No reflection (baseline)",
    shortName: "baseline",   // used in the names of saved files
    params: [],              // no sliders

    // Once at start-up: compile shaders, make buffers and textures.
    init: function (gl, env) {
        baselineProgram = createProgram(gl, standardVertexSource, baselineFragmentSource);
    },

    // After init() and whenever the resolution changes. Nothing here is sized to the canvas.
    resize: function (gl, env, width, height) {
    },

    // Draw one whole frame on the canvas.
    render: function (gl, env) {
        const sky = env.scene.skyColour;
        gl.clearColor(sky[0], sky[1], sky[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

        gl.useProgram(baselineProgram);
        gl.uniformMatrix4fv(uniformLocation(gl, baselineProgram, "uView"), false, env.camera.view);
        gl.uniformMatrix4fv(uniformLocation(gl, baselineProgram, "uProjection"), false, env.camera.projection);
        env.drawObjects(baselineProgram, env.all);
    },

    // Extra GPU memory on top of the baseline. This is the baseline, so none.
    memoryBytes: function (width, height) {
        return 0;
    }
};
