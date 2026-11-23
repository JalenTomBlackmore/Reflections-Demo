// meshes.js
// The two shapes the scene is built from: a box and a flat floor.
// Every box starts as a unit cube (-0.5 to 0.5 on each axis) and scene.js scales and moves it.

// Add one face: 4 corners, all with the same normal and colour.
// Corners go counter-clockwise when you look at the face from outside. The GPU uses that
// order to tell the front of a triangle from the back (so it can skip the inside of a box).
function addFace(lists, corners, normal, colour) {
    const firstIndex = lists.positions.length / 3;
    for (let i = 0; i < 4; i++) {
        lists.positions.push(corners[i][0], corners[i][1], corners[i][2]);
        lists.normals.push(normal[0], normal[1], normal[2]);
        lists.colours.push(colour[0], colour[1], colour[2]);
    }
    // two triangles: corners 0, 1, 2 and 0, 2, 3
    lists.indices.push(firstIndex, firstIndex + 1, firstIndex + 2);
    lists.indices.push(firstIndex, firstIndex + 2, firstIndex + 3);
}

// colour is [r, g, b] (0 to 1) for five faces and bottomColour is for the underside
// (only box A has a different one). Each face gets its own 4 corners (24 in total)
// so it can have its own normal and colour.
function createBoxMesh(gl, colour, bottomColour) {
    const h = 0.5;
    const lists = { positions: [], normals: [], colours: [], indices: [] };
    addFace(lists, [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]], [0, 1, 0], colour);           // top
    addFace(lists, [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]], [0, -1, 0], bottomColour); // bottom
    addFace(lists, [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]], [0, 0, 1], colour);           // front
    addFace(lists, [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]], [0, 0, -1], colour);      // back
    addFace(lists, [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]], [1, 0, 0], colour);           // right
    addFace(lists, [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]], [-1, 0, 0], colour);      // left
    return createMesh(gl, lists.positions, lists.normals, lists.colours, lists.indices);
}

// A flat square at y = 0 facing up, from -halfSize to +halfSize on x and z.
function createFloorMesh(gl, halfSize, colour) {
    const s = halfSize;
    const lists = { positions: [], normals: [], colours: [], indices: [] };
    addFace(lists, [[-s, 0, s], [s, 0, s], [s, 0, -s], [-s, 0, -s]], [0, 1, 0], colour);
    return createMesh(gl, lists.positions, lists.normals, lists.colours, lists.indices);
}
