// ssr.js
// Jay's screen-space reflections.
//
// STUB: until it's written, render() draws the baseline so the app still runs.
// Follow the plan's "Jay: screen-space reflections in ssr.js" section and
// steps 2 to 4 of the Screen-Space Reflections Plan doc.
// When it works, take " (stub)" out of the name and delete the stand-in line in render().

const ssrMethod = {
    name: "Screen-space reflections (stub)",
    shortName: "ssr",   // used in the names of saved files

    // Each entry becomes a slider (a 0 to 1 slider with step 1 works as an on/off switch).
    // Read the current values in render() as env.values.maxSteps, env.values.thickness and so on.
    params: [
        // { key: "maxSteps", label: "Max steps", min: 8, max: 256, step: 8, value: 64 },
    ],


    init: function (gl, env) {
        // TODO: compile the geometry pass program and the SSR pass program
        // (fullscreenVertexSource in glHelpers.js is ready for the SSR pass)
    },

    resize: function (gl, env, width, height) {
        // TODO: delete the old G-buffer textures and framebuffer if there are any,
        // then make new ones at this size (SSR plan, step 2)
    },

    render: function (gl, env) {
        // TODO: pass 1 draws the geometry into the G-buffer, pass 2 draws the reflections onto the canvas
        noReflectionMethod.render(gl, env);   // stand-in: delete this line when yours works
    },

    memoryBytes: function (width, height) {
        return 0;   // TODO: width * height * (bytes per pixel of your G-buffer)
    }
};
