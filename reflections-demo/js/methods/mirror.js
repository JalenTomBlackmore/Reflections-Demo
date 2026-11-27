// mirror.js
// Dawson's mirrored copies. How it works is up to Dawson.
//

// Method-specific vertex source with mirror matrix
const mirrorVertexSource = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 colour;

uniform mat4 uModel;          // set per object by env.drawObjects()
uniform mat3 uNormalModel;    // set per object by env.drawObjects()
uniform mat4 uView;           // set by the method
uniform mat4 uProjection;     // set by the method
uniform mat4 uMirror;

out vec3 vWorldNormal;
out vec3 vColour;

void main() {
    vec4 worldPosition = uModel * vec4(position, 1.0);
    vWorldNormal = uNormalModel * normal;
    vColour = colour;
    gl_Position = uProjection * uView * uMirror * uModel * vec4(position, 1.0);
}`;

// Method-specific fragment source with alpha component (for the floor)
const mirrorFragmentSource = fragmentHeader + shadeGLSL + `
in vec3 vWorldNormal;
in vec3 vColour;
out vec4 outColour;
uniform float uAlpha;

void main() {
    outColour = vec4(shade(vColour, vWorldNormal), uAlpha);
}`;

const mirrorMethod = {
    name: "Mirrored copies (stub)",
    shortName: "mirror",   // used in the names of saved files

    // Optional sliders (a 0 to 1 slider with step 1 works as an on/off switch).
    // Read the current values in render() as env.values.<key>.
    params: [
        // { key: "exampleSwitch", label: "Example switch", min: 0, max: 1, step: 1, value: 1 },
    ],


    init: function (gl, env) {
        // TODO: compile shaders, make any buffers or textures
        mirrorProgram = createProgram(gl, mirrorVertexSource, mirrorFragmentSource);  
    },

    resize: function (gl, env, width, height) {
        // TODO: remake anything sized to the canvas (if there is anything)
    },

    render: function (gl, env) {
        // TODO: draw one whole frame with the reflection
        const sky = env.scene.skyColour;
        gl.clearColor(sky[0], sky[1], sky[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

        // Drawing regular objects first
        gl.useProgram(baselineProgram);

        gl.uniformMatrix4fv(uniformLocation(gl, baselineProgram, "uView"), false, env.camera.view);
        gl.uniformMatrix4fv(uniformLocation(gl, baselineProgram, "uProjection"), false, env.camera.projection);
        gl.uniform1f(uniformLocation(gl, mirrorProgram, "uAlpha"), 1.0);

        env.drawObjects(baselineProgram, env.notFloor);
    
        // Now drawing mirrored objects
        gl.useProgram(mirrorProgram);
        
        // Could have used mirrorProgram for all of this and just set uMirror scale at this point but unsure if it makes a difference
        let uMirror = mat4.create();
        uMirror = mat4.scale(uMirror, mat4.create(), [1.0, -1.0, 1.0]);
        gl.uniformMatrix4fv(uniformLocation(gl, mirrorProgram, "uMirror"), false, uMirror);
        gl.uniformMatrix4fv(uniformLocation(gl, mirrorProgram, "uView"), false, env.camera.view);
        gl.uniformMatrix4fv(uniformLocation(gl, mirrorProgram, "uProjection"), false, env.camera.projection);
        
        // Changing back-face culling so mirrored objects do not render inside-out
        gl.frontFace(gl.CW);

        env.drawObjects(mirrorProgram, env.notFloor);

        gl.frontFace(gl.CCW);

        // Changing alpha to create a translucent floor
        let floorOpacity = 1.0 - env.scene.floorReflectivity;
        
        gl.uniform1f(uniformLocation(gl, mirrorProgram, "uAlpha"), floorOpacity);

        // Enabling transparency blending
        gl.enable(gl.BLEND);

        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        env.drawObjects(mirrorProgram, env.floor);

        gl.disable(gl.BLEND);


        
    },

    memoryBytes: function (width, height) {
        return 0;   // TODO: extra GPU memory this method uses, in bytes
    }
};
