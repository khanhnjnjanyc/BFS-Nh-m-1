const canvas = document.getElementById("graph");
const ctx = canvas.getContext("2d");

let nodes = {};
let edges = new Set();
let adj = {};

let simulationSteps = [];
let bfsParent = {};
let bfsVisitedOrder = [];
let bfsVisitedSet = new Set();

let currentStep = 0;
let stepCount = 0;
let autoInterval = null;

let activeNode = null;
let activeEdge = null;
let highlightedPath = [];
let currentStartNode = null;
let currentEndNode = null;

let currentChallenge = null;
let challengeBaselinePathLength = null;

// ========= LOAD INITIAL GRAPH FROM step.txt =========
window.onload = function () {
  fetch("step.txt")
    .then(res => res.text())
    .then(text => {
      loadInitialGraphFromStepFile(text);
      rebuildLayout();
      refreshSelectors();
      refreshGraphStats();
      resetRuntimeDisplay();
      drawGraph();
    })
    .catch(err => {
      console.error("Không thể đọc step.txt:", err);
      alert("Không thể đọc file step.txt. Hãy kiểm tra Live Server và file step.txt.");
    });
};

function loadInitialGraphFromStepFile(text) {
  nodes = {};
  edges = new Set();
  adj = {};

  const lines = text.split("\n").map(x => x.trim()).filter(x => x !== "");

  for (const line of lines) {
    if (line.startsWith("EDGE")) {
      const parts = line.split(" ").map(Number);
      const u = parts[1];
      const v = parts[2];

      if (!isNaN(u) && !isNaN(v)) {
        addEdgeInternal(u, v);
      }
    }
  }

  buildAdj();
}

// ========= GRAPH CORE =========
function normalizeEdge(u, v) {
  return `${Math.min(u, v)}-${Math.max(u, v)}`;
}

function ensureNodeExists(id) {
  if (!nodes[id]) {
    nodes[id] = { x: 0, y: 0 };
  }
}

function addEdgeInternal(u, v) {
  if (u === v) return;
  ensureNodeExists(u);
  ensureNodeExists(v);
  edges.add(normalizeEdge(u, v));
}

function deleteEdgeInternal(u, v) {
  edges.delete(normalizeEdge(u, v));
}

function buildAdj() {
  adj = {};

  Object.keys(nodes).map(Number).forEach(id => {
    adj[id] = [];
  });

  edges.forEach(e => {
    const [u, v] = e.split("-").map(Number);
    if (!adj[u]) adj[u] = [];
    if (!adj[v]) adj[v] = [];
    adj[u].push(v);
    adj[v].push(u);
  });

  for (let u in adj) {
    adj[u].sort((a, b) => a - b);
  }
}

function rebuildLayout() {
  const arr = Object.keys(nodes).map(Number).sort((a, b) => a - b);
  const cx = canvas.width / 2;
  const cy = canvas.height / 2 - 10;
  const r = Math.min(canvas.width, canvas.height) / 2 - 70;

  arr.forEach((id, i) => {
    const angle = 2 * Math.PI * i / Math.max(arr.length, 1);
    nodes[id] = {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle)
    };
  });

  drawGraph();
}

// ========= BFS SIMULATION =========
function prepareSimulation() {
  stopAutoPlay();
  clearTables();

  const startSelect = document.getElementById("startNodeSelect");
  const targetSelect = document.getElementById("targetNodeSelect");

  const start = parseInt(startSelect.value);
  const target = parseInt(targetSelect.value);

  if (isNaN(start)) {
    alert("Hãy chọn đỉnh bắt đầu.");
    return;
  }

  currentStartNode = start;
  currentEndNode = isNaN(target) ? null : target;

  document.getElementById("startNodeInfo").innerText = "Đỉnh bắt đầu: " + currentStartNode;
  document.getElementById("endNodeInfo").innerText =
    "Đỉnh kết thúc: " + (currentEndNode !== null ? currentEndNode : "Chưa xác định");

  const result = generateBFSSteps(start);
  simulationSteps = result.steps;
  bfsParent = result.parent;
  bfsVisitedOrder = [];
  bfsVisitedSet = new Set();

  resetRuntimeStateOnly();
  setGameStatus("running", "Trạng thái: Running");
  drawGraph();
}

function generateBFSSteps(start) {
  const visited = new Set();
  const parent = {};
  const steps = [];
  const q = [];

  visited.add(start);
  parent[start] = undefined;
  q.push(start);

  while (q.length) {
    const queueSnapshot = [...q];
    const u = q.shift();

    steps.push({
      type: "visit",
      visit: u,
      queue: queueSnapshot,
      edge: null
    });

    for (const v of (adj[u] || [])) {
      steps.push({
        type: "edge",
        visit: u,
        queue: [...q],
        edge: [u, v]
      });

      if (!visited.has(v)) {
        visited.add(v);
        parent[v] = u;
        q.push(v);

        steps.push({
          type: "push",
          visit: u,
          queue: [...q],
          pushed: v,
          edge: [u, v]
        });
      }
    }
  }

  return { steps, parent };
}

function nextStep() {
  if (simulationSteps.length === 0) {
    alert("Hãy bấm 'Tạo mô phỏng BFS' trước.");
    return;
  }

  if (currentStep >= simulationSteps.length) {
    setGameStatus("completed", "Trạng thái: Completed");
    return;
  }

  stepCount++;
  const step = simulationSteps[currentStep];

  updateCurrentStepInfo("Bước hiện tại: " + stepCount);
  updateCurrentNodeInfo("Đỉnh đang xét: " + step.visit);

  if (step.type === "visit") {
    activeNode = step.visit;
    activeEdge = null;

    if (!bfsVisitedSet.has(step.visit)) {
      bfsVisitedSet.add(step.visit);
      bfsVisitedOrder.push(step.visit);
    }

    drawGraph();
    updateQueueTable(step.queue);
    updatePathTable(step.visit);
  }
  else if (step.type === "edge") {
    activeNode = step.visit;
    activeEdge = step.edge;
    drawGraph();
  }
  else if (step.type === "push") {
    activeNode = step.visit;
    activeEdge = step.edge;
    drawGraph();
    updateQueueTable(step.queue);
  }

  currentStep++;

  if (currentStep >= simulationSteps.length) {
    setGameStatus("completed", "Trạng thái: Completed");
  }
}

function startAutoPlay(speed = 1000) {
  if (simulationSteps.length === 0) {
    alert("Hãy bấm 'Tạo mô phỏng BFS' trước.");
    return;
  }

  stopAutoPlay();
  setGameStatus("running", "Trạng thái: Running");

  autoInterval = setInterval(() => {
    if (currentStep >= simulationSteps.length) {
      stopAutoPlay();
      setGameStatus("completed", "Trạng thái: Completed");
    } else {
      nextStep();
    }
  }, speed);
}

function stopAutoPlay() {
  if (autoInterval) {
    clearInterval(autoInterval);
    autoInterval = null;
  }
}

function resetRuntimeStateOnly() {
  currentStep = 0;
  stepCount = 0;
  activeNode = null;
  activeEdge = null;
  highlightedPath = [];
  bfsVisitedOrder = [];
  bfsVisitedSet = new Set();
  updateCurrentStepInfo("Bước hiện tại: 0");
  updateCurrentNodeInfo("Đỉnh đang xét: Chưa bắt đầu");
}

function resetRuntimeDisplay() {
  stopAutoPlay();
  clearTables();
  resetRuntimeStateOnly();
  document.getElementById("startNodeInfo").innerText = "Đỉnh bắt đầu: Chưa xác định";
  document.getElementById("endNodeInfo").innerText = "Đỉnh kết thúc: Chưa xác định";
  setGameStatus("ready", "Trạng thái: Ready");
}

function resetGraphState() {
  stopAutoPlay();
  clearTables();
  resetRuntimeStateOnly();
  highlightedPath = [];
  setGameStatus("ready", "Trạng thái: Ready");
  drawGraph();
}

function clearTables() {
  const queueTable = document.getElementById("queueTable");
  queueTable.innerHTML = "<tr><th>Bước</th><th>Hàng đợi</th></tr>";

  const pathTable = document.getElementById("pathTable");
  pathTable.innerHTML = "<tr><th>Đỉnh</th><th>Đường đi ngắn nhất từ đỉnh bắt đầu</th></tr>";
}

// ========= PATH =========
function getPathTo(node) {
  if (currentStartNode === null) return [];
  if (node !== currentStartNode && bfsParent[node] === undefined) return [];

  const res = [];
  let cur = node;

  while (cur !== undefined) {
    res.push(cur);
    cur = bfsParent[cur];
  }

  return res.reverse();
}

function showSelectedPath() {
  const select = document.getElementById("targetNodeSelect");
  const selectedNode = parseInt(select.value);

  if (currentStartNode === null) {
    alert("Hãy tạo mô phỏng BFS trước.");
    return;
  }

  if (isNaN(selectedNode)) return;

  currentEndNode = selectedNode;
  document.getElementById("endNodeInfo").innerText = "Đỉnh kết thúc: " + currentEndNode;

  const shortest = getPathTo(selectedNode);

  if (shortest.length === 0) {
    alert("Không có đường đi từ đỉnh bắt đầu tới đỉnh này.");
    highlightedPath = [];
    drawGraph();
    return;
  }

  highlightedPath = shortest;
  drawGraph();
}

// ========= CONNECTED COMPONENTS =========
function refreshGraphStats() {
  buildAdj();
  countComponents();
  refreshSelectors();
  drawGraph();
}

function countComponents() {
  const visited = new Set();
  let count = 0;

  const nodeIds = Object.keys(nodes).map(Number).sort((a, b) => a - b);

  nodeIds.forEach(node => {
    if (!visited.has(node)) {
      bfsComponent(node, visited);
      count++;
    }
  });

  document.getElementById("tplt").innerText = "Số thành phần liên thông: " + count;
  return count;
}

function bfsComponent(start, visited) {
  const q = [start];
  visited.add(start);

  while (q.length) {
    const u = q.shift();
    for (const v of (adj[u] || [])) {
      if (!visited.has(v)) {
        visited.add(v);
        q.push(v);
      }
    }
  }
}

// ========= DRAW =========
function isEdgeInPath(u, v, pathArr) {
  const i = pathArr.indexOf(u);
  const j = pathArr.indexOf(v);
  return i !== -1 && j !== -1 && Math.abs(i - j) === 1;
}

function drawGraph() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "16px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  edges.forEach(e => {
    const [u, v] = e.split("-").map(Number);

    ctx.beginPath();

    if (isEdgeInPath(u, v, highlightedPath)) {
      ctx.strokeStyle = "green";
      ctx.lineWidth = 3;
    } else if (
      activeEdge &&
      (
        (u === activeEdge[0] && v === activeEdge[1]) ||
        (u === activeEdge[1] && v === activeEdge[0])
      )
    ) {
      ctx.strokeStyle = "red";
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = "#999";
      ctx.lineWidth = 1.5;
    }

    ctx.moveTo(nodes[u].x, nodes[u].y);
    ctx.lineTo(nodes[v].x, nodes[v].y);
    ctx.stroke();
  });

  Object.keys(nodes).map(Number).sort((a, b) => a - b).forEach(id => {
    ctx.beginPath();
    ctx.arc(nodes[id].x, nodes[id].y, 22, 0, Math.PI * 2);

    if (highlightedPath.includes(id)) {
      ctx.fillStyle = "green";
    } else if (id === activeNode) {
      ctx.fillStyle = "orange";
    } else if (bfsVisitedOrder.includes(id)) {
      ctx.fillStyle = "lightgreen";
    } else {
      ctx.fillStyle = "lightblue";
    }

    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#000";
    ctx.fillText(String(id), nodes[id].x, nodes[id].y);
  });
}

// ========= TABLES =========
function updateQueueTable(q) {
  const table = document.getElementById("queueTable");
  const row = table.insertRow();
  row.insertCell().innerText = stepCount;
  row.insertCell().innerText = q.join(" ");
}

function updatePathTable(node) {
  const table = document.getElementById("pathTable");
  const row = table.insertRow();
  const shortest = getPathTo(node);
  row.insertCell().innerText = node;
  row.insertCell().innerText = shortest.length ? shortest.join(" → ") : "Không có đường đi";
}

// ========= INFO =========
function updateCurrentStepInfo(text) {
  document.getElementById("currentStepInfo").innerText = text;
}

function updateCurrentNodeInfo(text) {
  document.getElementById("currentNodeInfo").innerText = text;
}

function setGameStatus(type, text) {
  const el = document.getElementById("gameStatus");
  el.className = type;
  el.innerText = text;
}

// ========= CONTROLS =========
function startWithSelectedSpeed() {
  const speedInput = document.getElementById("speedControl");
  let speed = parseInt(speedInput.value);

  if (isNaN(speed) || speed < 200) speed = 200;
  if (speed > 3000) speed = 3000;

  speedInput.value = speed;
  startAutoPlay(speed);
}

function refreshSelectors() {
  const nodeIds = Object.keys(nodes).map(Number).sort((a, b) => a - b);

  const startSelect = document.getElementById("startNodeSelect");
  const targetSelect = document.getElementById("targetNodeSelect");

  startSelect.innerHTML = "";
  targetSelect.innerHTML = "";

  nodeIds.forEach(id => {
    const op1 = document.createElement("option");
    op1.value = id;
    op1.text = id;
    startSelect.appendChild(op1);

    const op2 = document.createElement("option");
    op2.value = id;
    op2.text = id;
    targetSelect.appendChild(op2);
  });
}

// ========= ADD / DELETE =========
function addVertex() {
  const input = document.getElementById("newVertexInput");
  const id = parseInt(input.value);

  if (isNaN(id) || id <= 0) {
    alert("Nhập đỉnh hợp lệ.");
    return;
  }

  if (nodes[id]) {
    alert("Đỉnh đã tồn tại.");
    return;
  }

  nodes[id] = { x: 0, y: 0 };
  buildAdj();
  rebuildLayout();
  refreshSelectors();
  refreshGraphStats();
  input.value = "";
}

function deleteVertex() {
  const input = document.getElementById("deleteVertexInput");
  const id = parseInt(input.value);

  if (isNaN(id) || !nodes[id]) {
    alert("Đỉnh không tồn tại.");
    return;
  }

  delete nodes[id];

  const newEdges = new Set();
  edges.forEach(e => {
    const [u, v] = e.split("-").map(Number);
    if (u !== id && v !== id) newEdges.add(e);
  });
  edges = newEdges;

  buildAdj();
  refreshSelectors();
  refreshGraphStats();
  resetGraphState();
  rebuildLayout();
  input.value = "";
}

function addEdge() {
  const u = parseInt(document.getElementById("edgeUInput").value);
  const v = parseInt(document.getElementById("edgeVInput").value);

  if (isNaN(u) || isNaN(v)) {
    alert("Nhập hai đỉnh hợp lệ.");
    return;
  }

  if (!nodes[u] || !nodes[v]) {
    alert("Hai đỉnh phải tồn tại trước khi thêm cạnh.");
    return;
  }

  if (u === v) {
    alert("Không thêm cạnh khuyên.");
    return;
  }

  addEdgeInternal(u, v);
  buildAdj();
  refreshGraphStats();
  resetGraphState();
  drawGraph();
}

function deleteEdge() {
  const u = parseInt(document.getElementById("edgeUInput").value);
  const v = parseInt(document.getElementById("edgeVInput").value);

  if (isNaN(u) || isNaN(v)) {
    alert("Nhập hai đỉnh hợp lệ.");
    return;
  }

  deleteEdgeInternal(u, v);
  buildAdj();
  refreshGraphStats();
  resetGraphState();
  drawGraph();
}

// ========= MINI GAME =========
function startChallenge() {
  const mode = document.getElementById("challengeSelect").value;
  currentChallenge = mode;
  challengeBaselinePathLength = null;

  if (mode === "path") {
    document.getElementById("challengeText").innerText =
      "Quest 1: Chọn start và end, tạo mô phỏng BFS rồi hiển thị đúng đường đi.";
  } else if (mode === "components2") {
    document.getElementById("challengeText").innerText =
      "Quest 2: Hãy chỉnh đồ thị sao cho có đúng 2 thành phần liên thông.";
  } else if (mode === "stepdemo") {
    document.getElementById("challengeText").innerText =
      "Quest 3: Chạy BFS từng bước bằng nút Step và quan sát sự thay đổi của queue.";
  } else if (mode === "shorterpath") {
    document.getElementById("challengeText").innerText =
      "Quest 4: Tạo mô phỏng BFS trước, ghi nhớ đường đi hiện tại, sau đó thêm cạnh để làm đường đi ngắn hơn.";
  }

  setGameStatus("ready", "Trạng thái: Ready");
}

function checkChallenge() {
  if (!currentChallenge) {
    alert("Hãy bấm 'Bắt đầu thử thách' trước.");
    return;
  }

  if (currentChallenge === "components2") {
    const count = countComponents();
    if (count === 2) {
      setGameStatus("completed", "Trạng thái: Completed - Đúng 2 thành phần liên thông");
      alert("Hoàn thành thử thách.");
    } else {
      setGameStatus("failed", "Trạng thái: Failed - Chưa đúng 2 thành phần liên thông");
      alert("Chưa đúng. Hiện tại đồ thị có " + count + " thành phần liên thông.");
    }
    return;
  }

  if (currentChallenge === "path") {
    if (currentStartNode === null || currentEndNode === null) {
      setGameStatus("failed", "Trạng thái: Failed - Chưa chọn đủ start/end");
      alert("Hãy chọn start/end và tạo mô phỏng BFS trước.");
      return;
    }

    const p = getPathTo(currentEndNode);
    if (p.length > 0) {
      setGameStatus("completed", "Trạng thái: Completed - Tìm được đường đi");
      alert("Hoàn thành thử thách. Đường đi: " + p.join(" → "));
    } else {
      setGameStatus("failed", "Trạng thái: Failed - Không tìm thấy đường đi");
      alert("Chưa hoàn thành. Không có đường đi từ start đến end.");
    }
    return;
  }

  if (currentChallenge === "stepdemo") {
    if (stepCount > 0) {
      setGameStatus("completed", "Trạng thái: Completed - Đã chạy BFS từng bước");
      alert("Hoàn thành thử thách. Bạn đã chạy BFS từng bước.");
    } else {
      setGameStatus("failed", "Trạng thái: Failed - Chưa chạy bước nào");
      alert("Hãy dùng nút Step để chạy ít nhất một bước.");
    }
    return;
  }

  if (currentChallenge === "shorterpath") {
    if (currentStartNode === null || currentEndNode === null) {
      setGameStatus("failed", "Trạng thái: Failed - Chưa chọn đủ start/end");
      alert("Hãy chọn start/end và tạo mô phỏng BFS trước.");
      return;
    }

    const p = getPathTo(currentEndNode);

    if (p.length === 0) {
      setGameStatus("failed", "Trạng thái: Failed - Không có đường đi");
      alert("Hiện chưa có đường đi từ start đến end.");
      return;
    }

    if (challengeBaselinePathLength === null) {
      challengeBaselinePathLength = p.length;
      setGameStatus("running", "Trạng thái: Running - Đã lưu độ dài đường đi ban đầu");
      alert("Đã lưu độ dài đường đi ban đầu là " + challengeBaselinePathLength + ". Hãy thêm cạnh rồi kiểm tra lại.");
      return;
    }

    if (p.length < challengeBaselinePathLength) {
      setGameStatus("completed", "Trạng thái: Completed - Đường đi đã ngắn hơn");
      alert("Hoàn thành thử thách. Đường đi đã ngắn hơn: " + p.join(" → "));
    } else {
      setGameStatus("failed", "Trạng thái: Failed - Đường đi chưa ngắn hơn");
      alert("Chưa hoàn thành. Đường đi hiện tại chưa ngắn hơn trước.");
    }
  }
}