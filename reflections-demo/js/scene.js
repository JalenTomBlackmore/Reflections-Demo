// scene.js
// The one shared scene. Both methods draw exactly these objects.
// To move or recolour something, change its numbers here and reload.

const sceneSettings = {
    skyColour: [0.62, 0.80, 0.95],      // what a reflection shows when it finds nothing
    lightDirection: [0.4, 1.0, 0.3],    // points towards the light (made length 1 in createScene)
    ambient: 0.35,                      // light every surface gets, even facing away from the light
    floorHalfSize: 10,                  // the floor runs from -10 to 10 on x and z
    floorReflectivity: 0.8
};

// position = centre of the box, size = width (x), height (y), depth (z)
const sceneLayout = {
    boxA: { position: [0, 1.5, 0], size: [1, 1, 1] },             // floats (bottom face at y = 1)
    boxB: { position: [0, 0.475, -1.0], size: [0.6, 0.95, 0.6] },  // short, hidden behind box A from pose 1
    boxC: { position: [5, 1.5, -6], size: [1, 3, 1] },             // tall pillar for the off-screen case
    pole: { position: [-2.5, 1, -1], size: [0.05, 2, 0.05] }       // thin object case
};

const sceneColours = {
    floor: [0.55, 0.55, 0.60],
    boxASides: [0.85, 0.20, 0.20],     // red
    boxAUnderside: [0.20, 0.45, 1.00], // blue (the hidden face test)
    boxB: [0.25, 0.75, 0.35],          // green
    boxC: [0.95, 0.65, 0.15],          // orange
    pole: [0.10, 0.10, 0.10],
    extraBox: [0.60, 0.40, 0.85]       // purple (the scene complexity boxes)
};

// The Scene menu choices. The tests time pose 1 with the first and the last.
const complexityLevels = [0, 100];

// The extra boxes sit in rows of 25 behind everything else.
const extraBoxSize = 0.35;
const extraBoxSpacing = 0.6;
const extraBoxesPerRow = 25;

// We make each mesh once. Objects share them, so 100 extra boxes still only need one box mesh.
function createSceneMeshes(gl) {
    return {
        floor: createFloorMesh(gl, sceneSettings.floorHalfSize, sceneColours.floor),
        boxA: createBoxMesh(gl, sceneColours.boxASides, sceneColours.boxAUnderside),
        boxB: createBoxMesh(gl, sceneColours.boxB, sceneColours.boxB),
        boxC: createBoxMesh(gl, sceneColours.boxC, sceneColours.boxC),
        pole: createBoxMesh(gl, sceneColours.pole, sceneColours.pole),
        extraBox: createBoxMesh(gl, sceneColours.extraBox, sceneColours.extraBox)
    };
}

// One object = a mesh plus where it is.
// model moves and stretches the unit mesh into place. Stretching by different amounts
// (like the thin pole) would tilt the normals the wrong way, so normals get their own
// matrix (the inverse-transpose of model, which normalFromMat4 works out for us).
// Only the floor has a reflectivity above 0, so that also decides isFloor.
function createObject(mesh, position, size, reflectivity) {
    const model = mat4.create();
    mat4.translate(model, model, position);
    mat4.scale(model, model, size);
    const normalModel = mat3.create();
    mat3.normalFromMat4(normalModel, model);
    return {
        mesh: mesh,
        model: model,
        normalModel: normalModel,
        reflectivity: reflectivity,
        isFloor: reflectivity > 0
    };
}

// Build the list of objects. extraBoxCount is 0 except in the scene complexity test.
function createScene(meshes, extraBoxCount) {
    const objects = [];
    objects.push(createObject(meshes.floor, [0, 0, 0], [1, 1, 1], sceneSettings.floorReflectivity));
    objects.push(createObject(meshes.boxA, sceneLayout.boxA.position, sceneLayout.boxA.size, 0));
    objects.push(createObject(meshes.boxB, sceneLayout.boxB.position, sceneLayout.boxB.size, 0));
    objects.push(createObject(meshes.boxC, sceneLayout.boxC.position, sceneLayout.boxC.size, 0));
    objects.push(createObject(meshes.pole, sceneLayout.pole.position, sceneLayout.pole.size, 0));

    // Extra boxes go on a fixed grid (never random) so every run puts them in the same spots.
    for (let i = 0; i < extraBoxCount; i++) {
        const column = i % extraBoxesPerRow;
        const row = Math.floor(i / extraBoxesPerRow);
        const x = -7.2 + column * extraBoxSpacing;
        const z = -7.4 - row * extraBoxSpacing;
        const y = extraBoxSize / 2;   // so the box sits on the floor
        objects.push(createObject(meshes.extraBox, [x, y, z], [extraBoxSize, extraBoxSize, extraBoxSize], 0));
    }

    const lightDirection = vec3.create();
    vec3.normalize(lightDirection, sceneSettings.lightDirection);

    return {
        objects: objects,
        skyColour: sceneSettings.skyColour,
        lightDirection: lightDirection,
        ambient: sceneSettings.ambient,
        floorReflectivity: sceneSettings.floorReflectivity,
        extraBoxCount: extraBoxCount
    };
}
