// camera.js
// The three fixed still poses. To change one, edit its numbers here and reload.
// What each pose is for is in the README (Poses).

const cameraSettings = {
    fieldOfViewDegrees: 50,
    near: 0.1,
    far: 100
};

const cameraPoses = [
    // 1: high overview. Box B is hidden right behind box A and the pole is in the middle distance.
    { label: "1 Overview", position: [0, 6, 6], target: [0, 0.5, -1.5] },
    // 2: tilted down so pillar C (and boxes A and B) sit just above the top of the picture.
    { label: "2 Off-screen", position: [3, 3, 4], target: [3.95, 0, 0.99] },
    // 3: low and side-on to box A (just above its bottom face, so the blue underside is never in view).
    { label: "3 Low side-on", position: [-7, 1.25, 0.5], target: [0, 0.9, 0] }
];

function createCamera() {
    return {
        view: mat4.create(),
        projection: mat4.create(),
        inverseProjection: mat4.create(),
        position: vec3.create(),
        near: cameraSettings.near,
        far: cameraSettings.far
    };
}

// Fill in the camera's matrices for one pose and one canvas size.
// view moves the world so the camera sits at the origin looking down -z.
// projection squeezes what the camera sees into the -1 to 1 box, with perspective.
// inverseProjection undoes that (screen-space reflections use it to get 3D positions back from depth).
function updateCamera(camera, poseIndex, width, height) {
    const pose = cameraPoses[poseIndex];
    vec3.copy(camera.position, pose.position);
    mat4.lookAt(camera.view, pose.position, pose.target, [0, 1, 0]);
    const fieldOfView = cameraSettings.fieldOfViewDegrees * Math.PI / 180;
    mat4.perspective(camera.projection, fieldOfView, width / height, camera.near, camera.far);
    mat4.invert(camera.inverseProjection, camera.projection);
}
