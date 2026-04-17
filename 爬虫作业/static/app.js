const state = {
  challengeId: null,
  target: 0,
  pieceTop: 28,
  trackHeight: 160,
  blockWidth: 42,
  trackWidth: 280,
  verified: false,
  dragging: false,
  dragStartX: 0,
  handleStartX: 0,
  handleX: 0,
  dragStartTime: 0,
  trace: [],
};

const loginForm = document.getElementById("login-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const humanCheckbox = document.getElementById("human-checkbox");
const sliderArea = document.getElementById("slider-area");
const refreshBtn = document.getElementById("refresh-slider");
const messageEl = document.getElementById("message");

const captchaBg = document.getElementById("captcha-bg");
const captchaPiece = document.getElementById("captcha-piece");
const captchaGap = document.getElementById("captcha-gap");
const sliderTrack = document.getElementById("slider-track");
const sliderProgress = document.getElementById("slider-progress");
const sliderHandle = document.getElementById("slider-handle");

function setMessage(text, type = "") {
  messageEl.textContent = text;
  messageEl.className = `message ${type}`.trim();
}

function resetSliderVisual() {
  state.handleX = 0;
  sliderHandle.style.left = "0px";
  sliderProgress.style.width = `${state.blockWidth / 2}px`;
  captchaPiece.style.left = "0px";
}

function getPointerX(event) {
  if (event.touches && event.touches.length) {
    return event.touches[0].clientX;
  }
  return event.clientX;
}

function updateHandle(x) {
  const maxX = state.trackWidth - state.blockWidth;
  state.handleX = Math.max(0, Math.min(x, maxX));
  sliderHandle.style.left = `${state.handleX}px`;
  sliderProgress.style.width = `${state.handleX + state.blockWidth / 2}px`;
  captchaPiece.style.left = `${state.handleX}px`;
}

async function callJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || "请求失败");
  }
  return payload;
}

async function loadSliderCaptcha() {
  const data = await callJson("/captcha/slider");
  state.challengeId = data.challenge_id;
  state.target = data.target;
  state.pieceTop = data.piece_top;
  state.trackHeight = data.track_height;
  state.blockWidth = data.block_width;
  state.trackWidth = data.track_width;
  state.verified = false;

  captchaBg.style.width = `${state.trackWidth}px`;
  captchaBg.style.height = `${state.trackHeight}px`;
  captchaBg.style.backgroundSize = `${state.trackWidth}px ${state.trackHeight}px`;
  sliderTrack.style.width = `${state.trackWidth}px`;
  captchaGap.style.left = `${state.target}px`;
  captchaGap.style.top = `${state.pieceTop}px`;
  captchaGap.style.width = `${state.blockWidth}px`;
  captchaGap.style.height = `${state.blockWidth}px`;
  captchaPiece.style.top = `${state.pieceTop}px`;
  captchaPiece.style.width = `${state.blockWidth}px`;
  captchaPiece.style.height = `${state.blockWidth}px`;

  if (data.image_url) {
    captchaBg.style.backgroundImage = `url(${data.image_url})`;
    captchaPiece.style.backgroundImage = `url(${data.image_url})`;
  } else {
    captchaBg.style.backgroundImage =
      "linear-gradient(120deg, #eff6ff 0%, #dbeafe 40%, #e0f2fe 100%)";
    captchaPiece.style.backgroundImage =
      "linear-gradient(120deg, #eff6ff 0%, #dbeafe 40%, #e0f2fe 100%)";
  }

  captchaPiece.style.backgroundSize = `${state.trackWidth}px ${state.trackHeight}px`;
  captchaPiece.style.backgroundPosition = `${-state.target}px ${-state.pieceTop}px`;

  resetSliderVisual();
  setMessage(data.message || "请完成滑块验证");
}

async function verifySlider() {
  const durationMs = Date.now() - state.dragStartTime;
  const traceCount = state.trace.length;
  const payload = {
    challenge_id: state.challengeId,
    position: state.handleX,
    duration_ms: durationMs,
    trace_count: traceCount,
  };
  const data = await callJson("/verify_slider", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  state.verified = true;
  setMessage(data.message || "滑块验证成功", "success");
}

function onDragStart(event) {
  if (state.verified || !state.challengeId) {
    return;
  }
  state.dragging = true;
  state.dragStartX = getPointerX(event);
  state.handleStartX = state.handleX;
  state.dragStartTime = Date.now();
  state.trace = [{ t: 0, x: state.handleX }];
}

function onDragMove(event) {
  if (!state.dragging) {
    return;
  }
  const currentX = getPointerX(event);
  const delta = currentX - state.dragStartX;
  updateHandle(state.handleStartX + delta);
  state.trace.push({ t: Date.now() - state.dragStartTime, x: state.handleX });
}

async function onDragEnd() {
  if (!state.dragging) {
    return;
  }
  state.dragging = false;

  try {
    await verifySlider();
  } catch (error) {
    state.verified = false;
    setMessage(error.message || "滑块验证失败", "error");
    resetSliderVisual();
  }
}

humanCheckbox.addEventListener("change", async () => {
  if (!humanCheckbox.checked) {
    try {
      await callJson("/verify_checkbox", {
        method: "POST",
        body: JSON.stringify({ checked: false }),
      });
    } catch (error) {}
    sliderArea.classList.add("hidden");
    state.challengeId = null;
    state.verified = false;
    setMessage("请先勾选我不是机器人");
    return;
  }

  try {
    await callJson("/verify_checkbox", {
      method: "POST",
      body: JSON.stringify({ checked: true }),
    });
    sliderArea.classList.remove("hidden");
    await loadSliderCaptcha();
  } catch (error) {
    humanCheckbox.checked = false;
    sliderArea.classList.add("hidden");
    setMessage(error.message || "第一层验证失败", "error");
  }
});

refreshBtn.addEventListener("click", async () => {
  try {
    await loadSliderCaptcha();
  } catch (error) {
    setMessage(error.message || "刷新失败", "error");
  }
});

sliderHandle.addEventListener("mousedown", onDragStart);
sliderHandle.addEventListener("touchstart", onDragStart, { passive: true });

window.addEventListener("mousemove", onDragMove);
window.addEventListener("touchmove", onDragMove, { passive: true });

window.addEventListener("mouseup", onDragEnd);
window.addEventListener("touchend", onDragEnd);

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const username = usernameInput.value.trim();
  const password = passwordInput.value.trim();

  if (!username || !password) {
    setMessage("用户名和密码不能为空", "error");
    return;
  }

  try {
    const data = await callJson("/do_login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setMessage(data.message || "登录成功", "success");
    window.location.href = data.redirect || "/home";
  } catch (error) {
    setMessage(error.message || "登录失败", "error");
  }
});

resetSliderVisual();
setMessage("请输入账号密码后完成双层验证");
