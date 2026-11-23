// main.js
// Starts everything: the WebGL2 context, the shared environment, the methods and the control panel.
//
// References:
// - The control panel uses lil-gui, a small library for menus, sliders and buttons
//   (guide: https://lil-gui.georgealways.com/#Guide). gui.add(object, "property", options) makes a control
//   that changes object.property, and .onChange() runs our code after each change.
// - We only draw a frame when something changes ("rendering on demand", as in
//   https://threejs.org/manual/en/rendering-on-demand.html) since every test uses still poses.

// The methods the app can switch between, in the same order as the Method menu.
const methods = [noReflectionMethod, ssrMethod, mirrorMethod];

// Canvas sizes, in pixels.
const resolutions = [[640, 360], [1280, 720], [1920, 1080]];

let gl = null;
let env = null;
let sceneMeshes = null;
let fullscreenTriangle = null;

// What is on screen right now. Each value is a position in one of the lists
// (methods, cameraPoses, resolutions, complexityLevels). The control panel changes these directly.
const state = {
    methodIndex: 0,
    poseIndex: 0,
    resolutionIndex: 1,
    complexityIndex: 0
};

// The control panel and its parts (filled in by buildControls)
let gui = null;
let controls = {};
let settingsFolder = null;

// ---------- the environment every method gets ----------

// env holds the things that change (scene, camera, slider values, size) and the two draw helpers.
// Fixed things like shader text and helper functions are plain globals (listed in the README).
function createEnvironment() {
    sceneMeshes = createSceneMeshes(gl);
    fullscreenTriangle = createFullscreenTriangle(gl);

    env = {
        scene: createScene(sceneMeshes, 0),
        camera: createCamera(),
        values: {},   // the current method's slider values, by key
        width: resolutions[state.resolutionIndex][0],
        height: resolutions[state.resolutionIndex][1],
        extensions: {},

        // which objects env.drawObjects() draws
        all: 0,
        floor: 1,
        notFloor: 2,

        drawObjects: drawObjects,
        drawFullscreen: drawFullscreen
    };
}

// Draw some or all of the scene with the given program.
// The method sets uView and uProjection on the program first.
// This sets the light uniforms used by shade() once, then each object's uModel,
// uNormalModel and uReflectivity, and draws it.
function drawObjects(program, which) {
    gl.useProgram(program);
    gl.uniform3fv(uniformLocation(gl, program, "uLightDirection"), env.scene.lightDirection);
    gl.uniform1f(uniformLocation(gl, program, "uAmbient"), env.scene.ambient);

    const modelLocation = uniformLocation(gl, program, "uModel");
    const normalModelLocation = uniformLocation(gl, program, "uNormalModel");
    const reflectivityLocation = uniformLocation(gl, program, "uReflectivity");

    const objects = env.scene.objects;
    for (let i = 0; i < objects.length; i++) {
        const object = objects[i];
        if (which === env.floor && !object.isFloor) {
            continue;
        }
        if (which === env.notFloor && object.isFloor) {
            continue;
        }
        gl.uniformMatrix4fv(modelLocation, false, object.model);
        gl.uniformMatrix3fv(normalModelLocation, false, object.normalModel);
        gl.uniform1f(reflectivityLocation, object.reflectivity);
        gl.bindVertexArray(object.mesh.vao);
        gl.drawElements(gl.TRIANGLES, object.mesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
}

// Draw the one triangle that covers the screen, so the fragment shader runs once per pixel.
// Use it with fullscreenVertexSource (glHelpers.js).
function drawFullscreen() {
    gl.bindVertexArray(fullscreenTriangle);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
}

// ---------- changing what is on screen ----------

// When a method's init(), resize() or render() throws an error we turn it off until
// the page is reloaded. Its picture goes dark red and the log says why.
function markFailed(method, stepName, error) {
    method.failed = true;
    showMessage("Error in " + method.name + " " + stepName + "():\n" + error.message);
}

// Draw one frame with the current method. The tests use this too.
function renderFrame() {
    const method = methods[state.methodIndex];
    env.values = method.values;
    resetGlState(gl, env.width, env.height);
    if (method.failed) {
        gl.clearColor(0.3, 0, 0, 1);   // dark red
        gl.clear(gl.COLOR_BUFFER_BIT);
        return;
    }
    try {
        method.render(gl, env);
    } catch (error) {
        markFailed(method, "render", error);
    }
}

// Each set function changes one thing, updates its control in the panel
// (for when the change came from a key or a test) and draws a new frame.

function setMethod(index) {
    state.methodIndex = index;
    controls.method.updateDisplay();
    buildSettingsFolder();
    renderFrame();
}

function setPose(index) {
    state.poseIndex = index;
    controls.pose.updateDisplay();
    updateCamera(env.camera, index, env.width, env.height);
    renderFrame();
}

// Changing the size also tells every method, so it can remake anything sized to the canvas.
function setResolution(index) {
    state.resolutionIndex = index;
    controls.resolution.updateDisplay();
    const canvas = document.getElementById("view");
    env.width = resolutions[index][0];
    env.height = resolutions[index][1];
    canvas.width = env.width;
    canvas.height = env.height;
    updateCamera(env.camera, state.poseIndex, env.width, env.height);
    for (let i = 0; i < methods.length; i++) {
        if (methods[i].failed) {
            continue;
        }
        try {
            methods[i].resize(gl, env, env.width, env.height);
        } catch (error) {
            markFailed(methods[i], "resize", error);
        }
    }
    renderFrame();
}

function setComplexity(index) {
    state.complexityIndex = index;
    controls.scene.updateDisplay();
    env.scene = createScene(sceneMeshes, complexityLevels[index]);
    renderFrame();
}

// ---------- control panel ----------

// lil-gui menus take an object of { "label shown": value }. We build each one from
// the same list the code uses, so every list only lives in one place.
function buildControls() {
    const methodOptions = {};
    for (let i = 0; i < methods.length; i++) {
        methodOptions[methods[i].name] = i;
    }
    const poseOptions = {};
    for (let i = 0; i < cameraPoses.length; i++) {
        poseOptions[cameraPoses[i].label] = i;
    }
    const resolutionOptions = {};
    for (let i = 0; i < resolutions.length; i++) {
        resolutionOptions[resolutions[i][0] + " x " + resolutions[i][1]] = i;
    }
    const sceneOptions = {};
    for (let i = 0; i < complexityLevels.length; i++) {
        sceneOptions[complexityLevels[i] + " extra boxes"] = i;
    }

    gui = new lil.GUI({ title: "Reflections demo" });
    controls.method = gui.add(state, "methodIndex", methodOptions).name("Method").onChange(setMethod);
    controls.pose = gui.add(state, "poseIndex", poseOptions).name("Pose").onChange(setPose);
    controls.resolution = gui.add(state, "resolutionIndex", resolutionOptions).name("Resolution").onChange(setResolution);
    controls.scene = gui.add(state, "complexityIndex", sceneOptions).name("Scene").onChange(setComplexity);
    // A function in an object becomes a button (lil-gui guide).
    gui.add({ runTests: startTests }, "runTests").name("Run tests");

    // Keys: M = next method, 1 to 3 = pose. Ignored while typing in the panel and during tests.
    window.addEventListener("keydown", function (event) {
        if (testRunning || event.target.tagName === "INPUT" || event.target.tagName === "SELECT") {
            return;
        }
        if (event.code === "KeyM") {
            setMethod((state.methodIndex + 1) % methods.length);
        }
        const poseNumber = Number(event.key);   // NaN for keys that aren't digits
        if (poseNumber >= 1 && poseNumber <= cameraPoses.length) {
            setPose(poseNumber - 1);
        }
    });
}

// A folder of sliders for the current method's params. It's rebuilt each time the method changes
// (destroy() removes the old folder, as in the lil-gui guide). No params means no folder.
function buildSettingsFolder() {
    if (settingsFolder !== null) {
        settingsFolder.destroy();
        settingsFolder = null;
    }
    const method = methods[state.methodIndex];
    if (method.params.length === 0) {
        return;
    }
    settingsFolder = gui.addFolder("Method settings");
    for (let i = 0; i < method.params.length; i++) {
        const param = method.params[i];
        settingsFolder.add(method.values, param.key, param.min, param.max, param.step)
            .name(param.label)
            .onChange(renderFrame);
    }
}

function showMessage(text) {
    const log = document.getElementById("log");
    log.textContent = log.textContent + text + "\n";
    log.scrollTop = log.scrollHeight;
}

// The graphics card and browser, for the timing notes. Chrome gives a generic name
// unless we ask through this extension.
function describeMachine() {
    let renderer = gl.getParameter(gl.RENDERER);
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (debugInfo) {
        renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    }
    return "GPU: " + renderer + "\nBrowser: " + navigator.userAgent;
}

// ---------- start-up ----------

function start() {
    const canvas = document.getElementById("view");
    // Antialiasing is off, otherwise only methods that draw straight to the canvas would get
    // smoothed edges (and that would show up as a difference in the tests).
    // The stencil buffer is on so any method can use one.
    gl = canvas.getContext("webgl2", {
        antialias: false,
        stencil: true,
        depth: true,
        alpha: false
    });
    if (!gl) {
        showMessage("This browser has no WebGL2.");
        return;
    }

    createEnvironment();

    // Turn on float textures (screen-space needs them for its G-buffer) and warn if they're missing.
    env.extensions.colourBufferFloat = gl.getExtension("EXT_color_buffer_float");
    if (!env.extensions.colourBufferFloat) {
        showMessage("Warning: EXT_color_buffer_float is missing, so float G-buffer textures won't work.");
    }
    showMessage(describeMachine());

    // Give every method its default slider values, then let it set itself up.
    // (values and failed are added here, so methods shouldn't use those names themselves.)
    for (let i = 0; i < methods.length; i++) {
        const method = methods[i];
        method.values = {};
        for (let p = 0; p < method.params.length; p++) {
            method.values[method.params[p].key] = method.params[p].value;
        }
        method.failed = false;
        try {
            method.init(gl, env);
        } catch (error) {
            markFailed(method, "init", error);
        }
    }

    buildControls();
    setResolution(state.resolutionIndex);   // sizes the canvas and camera, and calls every method's resize()
    setMethod(0);
}

window.addEventListener("load", start);
