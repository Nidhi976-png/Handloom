// ---------- 1. Grab our HTML elements ----------
const videoElement = document.getElementsByClassName('input_video')[0];
const canvasElement = document.getElementsByClassName('output_canvas')[0];
const canvasCtx = canvasElement.getContext('2d');

// ---------- 2. Small helper: distance between two landmarks ----------
// MediaPipe gives each hand landmark as {x, y, z} in 0..1 (fraction of frame size)
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Maps a value from one range to another, and clamps it to 0..1
function mapClamp(value, inMin, inMax) {
  const t = (value - inMin) / (inMax - inMin);
  return Math.min(Math.max(t, 0), 1);
}

// ---------- 3. Draw one flower at (x, y), sized by grow/bloom ----------
// x, y are in 0..1 (normalized), w/h are the canvas pixel size
function drawFlower(ctx, x, y, grow, bloom, w, h) {
  const petalCount = 6;
  const maxLen = 140 * grow;          // "grow" = how long the petals reach
  const curveSpread = 15 + bloom * 35; // "bloom" = how wide/open the petals fan out

  ctx.save();
  ctx.translate(x * w, y * h);

  for (let i = 0; i < petalCount; i++) {
    const angle = (Math.PI * 2 * i) / petalCount;
    const len = maxLen;

    const endX = Math.cos(angle) * len;
    const endY = Math.sin(angle) * len;
    const perpX = Math.cos(angle + Math.PI / 2) * curveSpread;
    const perpY = Math.sin(angle + Math.PI / 2) * curveSpread;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(endX * 0.5 + perpX, endY * 0.5 + perpY, endX, endY);
    ctx.quadraticCurveTo(endX * 0.5 - perpX, endY * 0.5 - perpY, 0, 0);
    ctx.fillStyle = `rgba(255, ${40 + bloom * 60}, 20, 0.85)`;
    ctx.fill();
  }

  // little center dot
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffdd55';
  ctx.fill();

  ctx.restore();
}

// ---------- 4. Called every time MediaPipe finishes analyzing a frame ----------
function onResults(results) {
  canvasCtx.save();
  canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  // draw the webcam frame itself first
  canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

  if (results.multiHandLandmarks) {
    for (const landmarks of results.multiHandLandmarks) {
      // Draw the hand skeleton (like the green lines in the reference video)
      drawConnectors(canvasCtx, landmarks, Hands.HAND_CONNECTIONS, {
        color: '#00FF88',
        lineWidth: 2,
      });
      drawLandmarks(canvasCtx, landmarks, { color: '#FFFFFF', radius: 2 });

      // Landmark indices (MediaPipe Hands):
      // 0 = wrist, 4 = thumb tip, 8 = index tip, 12 = middle tip
      const pinchDist = distance(landmarks[4], landmarks[8]);
      const openness = distance(landmarks[0], landmarks[12]);

      // "bloom" = how pinched together thumb + index are (pinch in -> bloom opens)
      const bloom = mapClamp(pinchDist, 0.25, 0.03);
      // "grow" = how open/extended the hand is overall
      const grow = mapClamp(openness, 0.1, 0.45);

      // Draw the flower rooted at the index fingertip
      drawFlower(canvasCtx, landmarks[8].x, landmarks[8].y, grow, bloom, canvasElement.width, canvasElement.height);

      // Show the live numbers, like in the reference video
      canvasCtx.save();
      canvasCtx.scale(-1, 1); // un-mirror text so it reads correctly
      canvasCtx.fillStyle = 'white';
      canvasCtx.font = '16px monospace';
      const labelX = -landmarks[8].x * canvasElement.width - 60;
      canvasCtx.fillText(`grow  ${grow.toFixed(2)}`, labelX, landmarks[8].y * canvasElement.height - 20);
      canvasCtx.fillText(`bloom ${bloom.toFixed(2)}`, labelX, landmarks[8].y * canvasElement.height);
      canvasCtx.restore();
    }
  }
  canvasCtx.restore();
}

// ---------- 5. Set up MediaPipe Hands ----------
const hands = new Hands({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
});

hands.setOptions({
  maxNumHands: 2,
  modelComplexity: 1,
  minDetectionConfidence: 0.6,
  minTrackingConfidence: 0.6,
});

hands.onResults(onResults);

// ---------- 6. Set up the webcam feed and pipe frames into MediaPipe ----------
const camera = new Camera(videoElement, {
  onFrame: async () => {
    await hands.send({ image: videoElement });
  },
  width: 1280,
  height: 720,
});

camera.start();