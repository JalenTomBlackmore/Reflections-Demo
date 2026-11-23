// tests.js
// One button (Run tests) compares mirrored copies with screen-space reflections at the current size.
// For each pose it shows three pictures with a short caption under each:
// mirrored copies with its time, screen-space with its time, and the difference between them.
// Then a few lines of text: scene complexity and extra memory.
//
// References:
// - A WebGL canvas is cleared after the browser shows it, so a copy has to be taken straight after
//   drawing (webgl2fundamentals, "WebGL Tips", https://webgl2fundamentals.org/webgl/lessons/webgl-tips.html).
// - The copy is made by drawing the WebGL canvas into a 2D canvas with drawImage
//   (https://webgl2fundamentals.org/webgl/lessons/webgl-qna-rendering-slowly-over-time.html).
// - Reading and writing pixels uses getImageData, createImageData and putImageData from MDN's
//   "Pixel manipulation with canvas" (https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Pixel_manipulation_with_canvas).
// - MDN's "WebGL best practices" notes that readPixels() to the CPU waits for the GPU to finish
//   (https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices), which is what the timing uses.

const warmUpRenders = 30;
const timedBatches = 10;
const rendersPerBatch = 20;

let testRunning = false;

// ---------- pictures ----------

// Draw one method, then copy the canvas into a new 2D canvas we can keep and read.
function captureMethod(methodIndex) {
    state.methodIndex = methodIndex;
    renderFrame();
    const copy = document.createElement("canvas");
    copy.width = env.width;
    copy.height = env.height;
    copy.getContext("2d").drawImage(document.getElementById("view"), 0, 0);
    return copy;
}

// Make a difference picture of two copies and count the pixels that are more than 10% apart.
// A pixel's error is the sum of the red, green and blue differences (0 to 765), so
// "more than 10%" is error * 10 > 765, which keeps it in whole numbers.
// The difference picture shows each pixel's average error 4 times brighter so small differences show up.
function compareCopies(referenceCopy, testCopy) {
    const width = referenceCopy.width;
    const height = referenceCopy.height;
    const a = referenceCopy.getContext("2d").getImageData(0, 0, width, height).data;
    const b = testCopy.getContext("2d").getImageData(0, 0, width, height).data;

    const diffCopy = document.createElement("canvas");
    diffCopy.width = width;
    diffCopy.height = height;
    const context = diffCopy.getContext("2d");
    const diff = context.createImageData(width, height);

    let differentPixels = 0;
    for (let i = 0; i < a.length; i = i + 4) {   // 4 numbers per pixel: r, g, b, a
        const error = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        if (error * 10 > 765) {
            differentPixels = differentPixels + 1;
        }
        const brightness = Math.min(255, Math.floor(error * 4 / 3));
        diff.data[i] = brightness;
        diff.data[i + 1] = brightness;
        diff.data[i + 2] = brightness;
        diff.data[i + 3] = 255;   // fully solid
    }
    context.putImageData(diff, 0, 0);
    return { canvas: diffCopy, percent: differentPixels * 100 / (width * height) };
}

// ---------- time ----------

// WebGL calls only queue up work for the GPU. Reading back one pixel makes the CPU wait
// until the GPU has finished everything so far. (gl.finish() doesn't actually wait in Chrome,
// so we can't use it for timing.)
const syncPixel = new Uint8Array(4);
function waitForGpu() {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPixel);
}

// The middle value (with an even count, the higher of the two middle ones).
// We copy the list first so the original order is kept.
// sort() on its own compares as text (10 would come before 9), so we give it a number compare.
function median(times) {
    const sorted = times.slice();
    sorted.sort(function (a, b) {
        return a - b;
    });
    return sorted[Math.floor(sorted.length / 2)];
}

// Time per render in ms for one method at the current pose, size and scene.
// We time 20 renders between waits so the browser's clock (0.1 ms steps) and the cost
// of the wait are shared across 20 renders, then take the median of 10 batches
// (so one slow batch, like a pause from the browser, doesn't count).
function timeMethod(methodIndex) {
    state.methodIndex = methodIndex;
    for (let i = 0; i < warmUpRenders; i++) {
        renderFrame();
    }
    waitForGpu();
    const times = [];
    for (let b = 0; b < timedBatches; b++) {
        const startTime = performance.now();
        for (let i = 0; i < rendersPerBatch; i++) {
            renderFrame();
        }
        waitForGpu();
        times.push((performance.now() - startTime) / rendersPerBatch);
    }
    return median(times);
}

// ---------- showing results ----------

// "2.41 ms", or "failed" if the method was turned off by an error
function timeText(methodIndex, ms) {
    if (methods[methodIndex].failed) {
        return "failed (see log)";
    }
    return ms.toFixed(2) + " ms";
}

function addPicture(row, canvas, caption) {
    const figure = document.createElement("figure");
    const text = document.createElement("figcaption");
    text.textContent = caption;
    figure.appendChild(canvas);
    figure.appendChild(text);
    row.appendChild(figure);
}

function addLine(text) {
    const line = document.createElement("p");
    line.textContent = text;
    document.getElementById("results").appendChild(line);
}

// ---------- running the tests ----------

function runTests() {
    const results = document.getElementById("results");
    results.innerHTML = "";
    const mirror = methods.indexOf(mirrorMethod);
    const ssr = methods.indexOf(ssrMethod);

    // One row of pictures per pose
    for (let pose = 0; pose < cameraPoses.length; pose++) {
        setPose(pose);
        const mirrorCopy = captureMethod(mirror);
        const ssrCopy = captureMethod(ssr);
        const difference = compareCopies(mirrorCopy, ssrCopy);
        const mirrorTime = timeMethod(mirror);
        const ssrTime = timeMethod(ssr);

        const row = document.createElement("div");
        row.className = "pictures";
        addPicture(row, mirrorCopy, "Pose " + (pose + 1) + ", mirrored copies: " + timeText(mirror, mirrorTime));
        addPicture(row, ssrCopy, "Pose " + (pose + 1) + ", screen-space: " + timeText(ssr, ssrTime));
        addPicture(row, difference.canvas, "Difference: " + difference.percent.toFixed(1) + "% of pixels");
        results.appendChild(row);
    }

    // Scene complexity: pose 1 with no extra boxes, then with the most
    setPose(0);
    setComplexity(0);
    const mirrorPlain = timeMethod(mirror);
    const ssrPlain = timeMethod(ssr);
    const busiest = complexityLevels.length - 1;
    setComplexity(busiest);
    const mirrorBusy = timeMethod(mirror);
    const ssrBusy = timeMethod(ssr);
    addLine("With " + complexityLevels[busiest] + " extra boxes (pose 1): mirrored copies " +
        mirrorPlain.toFixed(2) + " to " + mirrorBusy.toFixed(2) + " ms, screen-space " +
        ssrPlain.toFixed(2) + " to " + ssrBusy.toFixed(2) + " ms.");

    // Memory, worked out by each method (WebGL can't measure it)
    const mirrorMB = mirrorMethod.memoryBytes(env.width, env.height) / (1024 * 1024);
    const ssrMB = ssrMethod.memoryBytes(env.width, env.height) / (1024 * 1024);
    addLine("Extra GPU memory at " + env.width + " x " + env.height + ": mirrored copies " +
        mirrorMB.toFixed(1) + " MB, screen-space " + ssrMB.toFixed(1) + " MB.");

    addLine("Times are per render (median of " + timedBatches + " batches of " + rendersPerBatch +
        "). Difference counts pixels more than 10% apart, shown 4 times brighter.");
}

// Called by the Run tests button. setTimeout gives the browser a moment to show the
// "Running" message first, since the page is busy (and can't update) while the tests run.
function startTests() {
    if (testRunning) {
        return;
    }
    testRunning = true;
    showMessage("Running tests at " + env.width + " x " + env.height + " (the page pauses for a few seconds) ...");
    const saved = {
        methodIndex: state.methodIndex,
        poseIndex: state.poseIndex,
        complexityIndex: state.complexityIndex
    };
    setTimeout(function () {
        try {
            runTests();
            showMessage("Tests done.");
        } catch (error) {
            showMessage("Tests stopped with an error:\n" + error.message);
        }
        // put the view back the way it was
        setComplexity(saved.complexityIndex);
        setPose(saved.poseIndex);
        setMethod(saved.methodIndex);
        document.activeElement.blur();   // take focus off the button so the keys work again
        testRunning = false;
    }, 50);
}
