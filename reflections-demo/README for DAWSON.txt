README FOR DAWSON
Mirrored copies in the reflections demo
=======================================

This is a starting point for working with the demo files, not a set of instructions.
How mirrored copies works is your call. If your approach needs something the shared
files don't do, say so and we change the shared files or the plan to fit.


1. RUNNING IT
-------------

- Extract the zip and double-click index.html (Chrome or Edge works best).
  Nothing to install and no server needed.
- The panel at the top right has Method, Pose, Resolution, Scene and Run tests.
- Keys: click the picture first, then M = next method, 1 to 3 = camera pose.
- The log under the picture shows the graphics card and browser, and any errors.
- Right now all three methods draw the same picture, because mirror.js and ssr.js
  are stubs that draw the plain scene (no reflection) until they're written.


2. HOW THE FILES FIT TOGETHER
-----------------------------

index.html loads the scripts at the bottom of the page, top to bottom. Each file
can use names from the files above it. When the page has loaded, main.js runs
start(), which sets up WebGL, builds the scene, calls every method's init()
and draws the first frame. Any change in the panel draws a new frame.

  lib/gl-matrix-min.js     maths library (mat4, mat3, vec3)
  lib/lil-gui.umd.min.js   the control panel library
  js/glHelpers.js          createProgram, uniformLocation, the shared vertex shaders, GL state reset
  js/meshes.js             box and floor meshes
  js/scene.js              the shared scene: positions, colours, light, sky colour
  js/camera.js             the three camera poses
  js/shading.js            shade(), the lighting function both methods use
  js/methods/noReflection.js   the plain scene, written as a worked example of a method
  js/methods/ssr.js        Jay's screen-space reflections
  js/methods/mirror.js     yours
  js/tests.js              Run tests
  js/main.js               start-up, the env object, the control panel

The main README.md has the full details if you want them.


3. WHERE YOUR CODE GOES
-----------------------

mirror.js holds one object, mirrorMethod, with these parts:

  name, shortName   what shows in the Method menu, and a short id
  params            optional sliders (they show in the panel's Method settings folder)
  init(gl, env)     runs once at start-up: compile shaders, make buffers or textures
  resize(gl, env, width, height)
                    runs after init() and whenever the resolution changes
  render(gl, env)   draws one whole frame on the canvas
  memoryBytes(width, height)
                    the extra GPU memory your method uses, worked out by hand

The environment calls init(), resize() and render() for you. Before every render()
it resets the WebGL settings (depth test on, back-face culling on, counter-clockwise
front faces, no blending, no stencil test), so you can change any setting freely.
If one of your functions throws an error, the picture goes dark red and the log says why.

Extra files are fine: add a <script> tag for them in index.html above mirror.js.

When it works, take " (stub)" out of the name and delete the stand-in line in render().


4. WHAT YOUR METHOD GETS
------------------------

From env (the things that change):

  env.scene.objects        every object: mesh, model, normalModel, reflectivity, isFloor
  env.scene.skyColour      what a reflection shows when there's nothing to reflect
  env.camera.view, env.camera.projection
  env.values               your slider values, by key
  env.width, env.height    canvas size
  env.drawObjects(program, which)
                           draws env.all, env.floor or env.notFloor with your program.
                           It sets uModel, uNormalModel, uReflectivity and the light
                           uniforms for each object. You set uView and uProjection.

Globals (the fixed things):

  fragmentHeader + shadeGLSL     paste these at the start of a fragment shader to get shade()
  standardVertexSource           a vertex shader you can use or copy
  createProgram, uniformLocation shader helpers
  mat4, mat3, vec3               gl-matrix

Shader attributes are at locations 0 (position), 1 (normal) and 2 (colour).
The floor is the only object with reflectivity above 0 (it's 0.8).
The canvas has an 8-bit stencil buffer if you want one.


5. THE FEW THINGS BOTH METHODS KEEP THE SAME
--------------------------------------------

These are only so the comparison between our methods is fair:

  1. render() draws the whole scene from env.camera, the same picture every time.
  2. Lit colour comes from shade(), so both methods light things the same way.
  3. The floor ends up as 0.2 x floor colour + 0.8 x reflection, with the sky
     colour wherever nothing is reflected.
  4. Draw env.scene.objects (env.drawObjects does this), so a change to the scene
     reaches both methods.
  5. memoryBytes() gives the extra GPU memory your method uses.
  6. Changes to the shared files (scene.js, camera.js, shading.js, main.js, tests.js)
     get agreed between us first, so neither method breaks without the other knowing.


6. IDEAS, IF THEY'RE USEFUL
---------------------------

The usual idea: draw the scene a second time, flipped through the floor
(a scale by (1, -1, 1) for a floor at y = 0), then draw the floor over it
at 20% opacity.

How that could sit on these files:
- env.drawObjects(program, env.notFloor) draws everything except the floor, and
  env.drawObjects(program, env.floor) draws just the floor, which helps with the
  draw-twice-then-floor order.
- An extra uniform in your own vertex shader (for example a mirror matrix) can flip
  the copy without touching the shared files.
- Clearing to env.scene.skyColour gives the sky colour where nothing is reflected.

Things that commonly go wrong with mirrored copies:
- The flip reverses the triangle winding, so back-face culling shows the inside faces.
- Lighting the copy with flipped normals lights box A's blue underside, which the
  real light never reaches.
- Parts of objects below the floor come up through it once flipped.

The stencil: the 20 by 20 floor covers every mirrored copy in this scene, so a stencil
changes nothing on screen here. Some options: skip it and explain in the report why
it matters for smaller mirrors, use it anyway, or draw the copy into a texture
instead. All of them work with the files as they are. If you'd like a small reflective
patch so a stencil's effect shows, that's a change to scene.js we can make.

Reading, if you want it:
- Kilgard, "Rendering fast reflections with OpenGL" (S7 in our proposal)
  https://www.opengl.org/archives/resources/code/samples/mjktips/Reflect.html
- Kilgard, "Improving Shadows and Reflections via the Stencil Buffer"
  https://cgvr.informatik.uni-bremen.de/teaching/cg_literatur/Stencil%20Buffer%20Tutorial.pdf


7. CHECKING YOUR WORK
---------------------

- Pick Mirrored copies in the Method menu and look at all three poses.
  Pose 1: the green box is hidden behind the red box but should show in the floor.
  Pose 2: the objects sit just above the top edge, so only their reflections show.
  Pose 3: box A's blue underside is never seen directly, only in the floor.
- Run tests shows mirrored copies and screen-space side by side at each pose with
  their times, a difference picture, and lines for scene complexity and memory.
  Change the Resolution and run it again for other sizes.
- F12 opens the browser console. Typing env or state there shows what's going on,
  and errors show up there and in the log.


8. WORKING TOGETHER
-------------------

- Your code lives in mirror.js (plus any new files you add), so we shouldn't get in
  each other's way. ssr.js is Jay's.
- If you need a shared file changed, or want to try something in one, just let Jay know.
- When you've picked a stencil approach, let Jay know so the plan and report match
  (the plan pencilled in Nov 24 for that).
- Rough timing in the plan: both methods working by Nov 27, tests Nov 27 to 29,
  presentation Dec 1, report due Dec 6.
- The shared repo isn't set up yet; until then, sending mirror.js back and forth works.
