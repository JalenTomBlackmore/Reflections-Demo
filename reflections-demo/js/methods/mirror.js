// mirror.js
// Dawson's mirrored copies. How it works is up to Dawson.
//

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
    },

    resize: function (gl, env, width, height) {
        // TODO: remake anything sized to the canvas (if there is anything)
    },

    render: function (gl, env) {
        // TODO: draw one whole frame with the reflection
        noReflectionMethod.render(gl, env);   // stand-in: delete this line when yours works
    },

    memoryBytes: function (width, height) {
        return 0;   // TODO: extra GPU memory this method uses, in bytes
    }
};
