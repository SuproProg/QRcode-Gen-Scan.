const inp = document.querySelector("#qrInput");
const genBtn = document.querySelector("#generateBtn");
const qrPopup = document.querySelector("#qrPopup");
const qrImg = document.querySelector("#qrImg");
const downloadBtn = document.querySelector("#downloadBtn");
const closeBtn = document.querySelector("#closeBtn");

const startCameraBtn = document.querySelector("#startCameraBtn");
const stopCameraBtn = document.querySelector("#stopCameraBtn");
const qrVideo = document.querySelector("#qrVideo");
const qrCanvas = document.querySelector("#qrCanvas");
const dropZone = document.querySelector("#dropZone");
const fileInput = document.querySelector("#fileInput");
const chooseFileBtn = document.querySelector("#chooseFileBtn");
const scanResult = document.querySelector("#scanResult");

let currentStream = null;
let scanning = false;
let codeReader = null;

const apiBaseUrl =
  "https://api.qrserver.com/v1/create-qr-code/?size=500x500&format=png&data=";

function isProbablyUrl(text) {
  if (!text) return false;
  const t = String(text).trim();
  return /^https?:\/\//i.test(t);
}

function handleDecodedText(text) {
  const decoded = String(text || "").trim();
  if (!decoded) return;

  scanResult.innerHTML = "";
  const p = document.createElement("p");

  if (isProbablyUrl(decoded)) {
    p.innerHTML = `Redirecting to: <a href="${decoded}" target="_blank" style="color: #6366f1; text-decoration: underline;">${decoded}</a>`;
    scanResult.appendChild(p);

    stopCamera();
    setTimeout(() => {
      window.location.href = decoded;
    }, 1500);
  } else {
    p.textContent = decoded;
    scanResult.appendChild(p);
  }
}

async function startCamera() {
  if (scanning) return;
  scanResult.innerHTML = '<p class="muted">Requesting camera access...</p>';

  try {
    currentStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });

    qrVideo.srcObject = currentStream;
    startCameraBtn.disabled = true;
    stopCameraBtn.disabled = false;
    scanning = true;

    codeReader = new ZXing.BrowserMultiFormatReader();
    codeReader.decodeFromVideoElement(qrVideo, (result, err) => {
      if (result && scanning) {
        scanning = false;
        handleDecodedText(result.text);
      }
      if (err && !(err instanceof ZXing.NotFoundException)) {
        console.error(err);
      }
    });
  } catch (err) {
    console.error(err);
    scanResult.innerHTML =
      '<p class="muted" style="color: #ef4444;">Camera unavailable or permission denied.</p>';
    startCameraBtn.disabled = false;
    stopCameraBtn.disabled = true;
  }
}

function stopCamera() {
  scanning = false;
  startCameraBtn.disabled = false;
  stopCameraBtn.disabled = true;

  if (codeReader) {
    codeReader.reset();
    codeReader = null;
  }

  if (currentStream) {
    currentStream.getTracks().forEach((track) => track.stop());
    currentStream = null;
  }

  qrVideo.srcObject = null;
}

async function decodeFromImageFile(file) {
  if (!file) return;
  scanResult.innerHTML = '<p class="muted">Processing image layout...</p>';

  const reader = new ZXing.BrowserMultiFormatReader();
  try {
    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = imgUrl;

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;

    let scale = 1;
    if (originalWidth < 200 || originalHeight < 200) {
      scale = Math.max(200 / originalWidth, 200 / originalHeight);
    }

    const targetWidth = Math.round(originalWidth * scale);
    const targetHeight = Math.round(originalHeight * scale);

    qrCanvas.width = targetWidth;
    qrCanvas.height = targetHeight;

    const ctx = qrCanvas.getContext("2d");

    ctx.imageSmoothingEnabled = false;
    ctx.mozImageSmoothingEnabled = false;
    ctx.webkitImageSmoothingEnabled = false;
    ctx.msImageSmoothingEnabled = false;

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
      const color = brightness < 120 ? 0 : 255;
      data[i] = color;
      data[i + 1] = color;
      data[i + 2] = color;
    }
    ctx.putImageData(imgData, 0, 0);

    let result = null;
    try {
      result = await reader.decodeFromCanvas(qrCanvas);
    } catch (e) {
      result = await reader.decodeFromImageUrl(imgUrl);
    }

    if (result && result.text) {
      handleDecodedText(result.text);
    } else {
      scanResult.innerHTML =
        '<p class="muted" style="color: #ef4444;">No valid QR code found.</p>';
    }

    URL.revokeObjectURL(imgUrl);
  } catch (err) {
    console.error(err);
    scanResult.innerHTML =
      '<p class="muted" style="color: #ef4444;">No valid QR code found.</p>';
  } finally {
    reader.reset();
  }
}

genBtn.addEventListener("click", () => {
  if (!inp.value.trim()) {
    alert("Please enter some text or a URL first!");
    return;
  }
  const imgURL = apiBaseUrl + encodeURIComponent(inp.value.trim());
  qrImg.setAttribute("src", imgURL);

  qrImg.onload = () => {
    qrPopup.classList.add("show");
  };
});

downloadBtn.addEventListener("click", () => {
  const imgURL = apiBaseUrl + encodeURIComponent(inp.value.trim());
  fetch(imgURL)
    .then((res) => res.blob())
    .then((blob) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "qrcode.png";
      link.click();
    })
    .catch(() => alert("Failed to download image."));
});

closeBtn.addEventListener("click", () => {
  qrPopup.classList.remove("show");
});

if (startCameraBtn) startCameraBtn.addEventListener("click", startCamera);
if (stopCameraBtn) stopCameraBtn.addEventListener("click", stopCamera);

if (chooseFileBtn && fileInput) {
  chooseFileBtn.addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });
}

fileInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) {
    decodeFromImageFile(file);
  }
});

const preventDefaults = (e) => {
  e.preventDefault();
  e.stopPropagation();
};

["dragenter", "dragover"].forEach((eventName) => {
  dropZone?.addEventListener(eventName, (e) => {
    preventDefaults(e);
    dropZone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone?.addEventListener(eventName, (e) => {
    preventDefaults(e);
    dropZone.classList.remove("dragover");
  });
});

dropZone?.addEventListener("drop", (e) => {
  const file = e.dataTransfer.files?.[0];
  if (file) {
    decodeFromImageFile(file);
  }
});

const tabButtons = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.classList.contains("active")) return;

    tabButtons.forEach((b) => b.classList.remove("active"));
    tabContents.forEach((c) => c.classList.remove("active"));

    btn.classList.add("active");
    const targetTab = btn.getAttribute("data-tab");
    document.getElementById(targetTab).classList.add("active");

    if (targetTab !== "scanner") {
      stopCamera();
    }
  });
});

window.addEventListener("beforeunload", () => stopCamera());
