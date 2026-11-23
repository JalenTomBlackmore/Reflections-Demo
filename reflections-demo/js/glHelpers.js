// glHelpers.js
// Small WebGL2 helpers used by the environment and by every method.
// Nothing in here knows about reflections.

// gl-matrix (lib/gl-matrix-min.js) puts everything inside one global object called glMatrix.
// We pull out the three parts we use so every file after this one can just write mat4, mat3 or vec3.
const mat4 = glMatrix.mat4;
const mat3 = glMatrix.mat3;
const vec3 = glMatrix.vec3;

// Attribute locations used by every shader in the project.
// Shaders ask for them with layout(location = N).
const positionLocation = 0;
const normalLocation = 1;
const colourLocation = 2;

// ---------- shaders ----------

// The GPU can't run shader text directly. Each shader is compiled on its own first.
// If it fails we throw the GPU's error log so it shows up in the log box.
function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error("Shader compile failed:\n" + log);
    }
    return shader;
}

// Compile a vertex and a fragment shader, then link them into one program (same error handling).
function createProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program);
        throw new Error("Program link failed:\n" + log);
    }
    // The program keeps its own copy once linked, so the separate shaders aren't needed anymore.
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    program.locations = {};   // filled in by uniformLocation()
    return program;
}

// Look up where a uniform lives in a program. Looking it up is slow, so we do it
// once per program and remember the answer (this keeps lookups out of the timed renders).
// Gives null if the shader doesn't use that uniform, and setting null does nothing.
function uniformLocation(gl, program, name) {
    if (program.locations[name] === undefined) {
        program.locations[name] = gl.getUniformLocation(program, name);
    }
    return program.locations[name];
}

// A standard vertex shader for drawing the scene. The baseline and the tests use it,
// and the methods can copy it as a starting point.
const standardVertexSource = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 colour;

uniform mat4 uModel;          // set per object by env.drawObjects()
uniform mat3 uNormalModel;    // set per object by env.drawObjects()
uniform mat4 uView;           // set by the method
uniform mat4 uProjection;     // set by the method

out vec3 vWorldNormal;
out vec3 vColour;

void main() {
    vec4 worldPosition = uModel * vec4(position, 1.0);
    vWorldNormal = uNormalModel * normal;
    vColour = colour;
    gl_Position = uProjection * uView * worldPosition;
}`;

// ---------- meshes ----------

// Put one list of numbers in a GPU buffer and tell the shader to read it at this location,
// size numbers per vertex (3 for x, y, z).
function addAttribute(gl, location, data, size) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
}

// Build a mesh from flat lists (3 numbers per vertex for positions, normals and colours,
// 3 indices per triangle). The vertex array (VAO) remembers all the buffer settings,
// so drawing the mesh later only needs bindVertexArray.
function createMesh(gl, positions, normals, colours, indices) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    addAttribute(gl, positionLocation, positions, 3);
    addAttribute(gl, normalLocation, normals, 3);
    addAttribute(gl, colourLocation, colours, 3);
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao: vao, indexCount: indices.length };
}

// ---------- fullscreen pass ----------

// One triangle with corners at (-1,-1), (3,-1) and (-1,3) covers the whole screen
// (the screen is -1 to 1 and the GPU clips off the rest). Drawing it runs the
// fragment shader once per pixel.
function createFullscreenTriangle(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    addAttribute(gl, positionLocation, [-1, -1, 0, 3, -1, 0, -1, 3, 0], 3);
    gl.bindVertexArray(null);
    return vao;
}

// Vertex shader for any fullscreen pass. vUv turns screen space (-1 to 1)
// into texture space (0 to 1) for reading textures.
const fullscreenVertexSource = `#version 300 es
layout(location = 0) in vec3 position;
out vec2 vUv;
void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// ---------- state ----------

// WebGL settings stay set until something changes them, so one method's leftover settings
// could change the next method's picture. The environment calls this before every render()
// to put everything back to the defaults.
function resetGlState(gl, width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    gl.disable(gl.BLEND);
    gl.disable(gl.STENCIL_TEST);
    gl.stencilMask(0xFF);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(null);
    gl.bindVertexArray(null);
}
