const AUTO_CANCEL_MINUTES = 30;
const AUTO_CANCEL_MS = AUTO_CANCEL_MINUTES * 60 * 1000;

// Đổi các trạng thái dưới đây cho khớp với giá trị quán cập nhật ở admin.html
const ORDER_SENT_STATUSES = [
  "da_gui_mon",
  "da_giao",
  "hoan_tat",
  "completed"
];

let autoCancelIntervalId = null;
let latestOrderSnapshotData = null;
let latestOrderId = null;
let thankYouTimeoutId = null;

function getOrderCreatedTimeMs(orderData) {
  if (!orderData) return null;
  if (orderData.createdAt && typeof orderData.createdAt.toMillis === "function") {
    return orderData.createdAt.toMillis();
  }
  if (typeof orderData.createdAtMs === "number") {
    return orderData.createdAtMs;
  }
  if (orderData.createdAt) {
    const parsed = new Date(orderData.createdAt).getTime();
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function stopAutoCancelWatcher() {
  if (autoCancelIntervalId) {
    clearInterval(autoCancelIntervalId);
    autoCancelIntervalId = null;
  }
}

function closeActiveOrderModals() {
  document.querySelectorAll(".modal-backdrop.show, .modal-backdrop").forEach((backdrop) => {
    backdrop.classList.remove("show");
    backdrop.style.display = "none";
  });

  // Đổi ID dưới đây nếu hộp chờ của Hiếu đặt tên khác
  const waitingBox = document.getElementById("waitingShopBox");
  if (waitingBox) waitingBox.style.display = "none";
}

function handleOrderAutoCancelledUI() {
  stopAutoCancelWatcher();
  closeActiveOrderModals();

  const statusBox = document.getElementById("orderStatusText");
  const message =
    "Đơn hàng đã tự động hủy vì sau 30 phút quán chưa phản hồi. Vui lòng đặt lại hoặc gọi 0333.955.323.";

  if (statusBox) {
    statusBox.textContent = message;
  } else {
    alert(message);
  }
}

function showCustomerThankYouAndCloseModal(orderData) {
  stopAutoCancelWatcher();
  closeActiveOrderModals();

  let thankBox = document.getElementById("orderThankYouBanner");
  if (!thankBox) {
    thankBox = document.createElement("div");
    thankBox.id = "orderThankYouBanner";
    thankBox.style.cssText = [
      "position: fixed",
      "left: 14px",
      "right: 14px",
      "bottom: 92px",
      "z-index: 1100",
      "background: #16a34a",
      "color: #fff",
      "padding: 14px 16px",
      "border-radius: 14px",
      "box-shadow: 0 10px 26px rgba(0, 0, 0, 0.22)",
      "font-size: 14px",
      "line-height: 1.45",
      "text-align: center"
    ].join(";");
    document.body.appendChild(thankBox);
  }

  const customerName = orderData && orderData.customerName ? ` ${orderData.customerName}` : "";
  thankBox.innerHTML = `
    <div style="font-weight: 700; font-size: 15px; margin-bottom: 4px;">
      Trà Sữa Tú Oanh cảm ơn${customerName} đã đặt món!
    </div>
    <div>Quán đã gửi món cho bạn. Chúc bạn thưởng thức ngon miệng nhé!</div>
  `;
  thankBox.style.display = "block";

  if (thankYouTimeoutId) {
    clearTimeout(thankYouTimeoutId);
  }
  thankYouTimeoutId = setTimeout(() => {
    thankBox.style.display = "none";
  }, 8000);
}

async function cancelExpiredWaitingOrderIfNeeded(orderId, orderData) {
  if (!orderId || !orderData) return false;

  const isPendingReview =
    orderData.status === "cho_xac_nhan" ||
    orderData.status === "pending" ||
    orderData.status === "waiting";

  if (!isPendingReview) return false;

  const createdMs = getOrderCreatedTimeMs(orderData);
  if (!createdMs) return false;

  const elapsedMs = Date.now() - createdMs;
  if (elapsedMs < AUTO_CANCEL_MS) return false;

  await db.collection("orders").doc(orderId).update({
    status: "da_huy_het_han",
    cancelReason: "Quán không phản hồi sau 30 phút",
    autoCancelledAt: firebase.firestore.FieldValue.serverTimestamp()
  });

  return true;
}

function startAutoCancelWatcher(orderId, orderData) {
  latestOrderId = orderId;
  latestOrderSnapshotData = orderData;

  if (orderData && orderData.status === "da_huy_het_han") {
    handleOrderAutoCancelledUI();
    return;
  }

  stopAutoCancelWatcher();

  cancelExpiredWaitingOrderIfNeeded(latestOrderId, latestOrderSnapshotData).then((cancelled) => {
    if (cancelled) handleOrderAutoCancelledUI();
  });

  autoCancelIntervalId = setInterval(async () => {
    if (!latestOrderId || !latestOrderSnapshotData) return;
    if (latestOrderSnapshotData.status === "da_huy_het_han") {
      handleOrderAutoCancelledUI();
      return;
    }
    const cancelled = await cancelExpiredWaitingOrderIfNeeded(
      latestOrderId,
      latestOrderSnapshotData
    );
    if (cancelled) {
      handleOrderAutoCancelledUI();
    }
  }, 15000);
}

// Gọi hàm này trong onSnapshot của đơn hàng hiện tại
function handleOrderSnapshotUpdate(orderId, orderData) {
  if (!orderData) return;

  if (ORDER_SENT_STATUSES.includes(orderData.status)) {
    showCustomerThankYouAndCloseModal(orderData);
    return;
  }

  startAutoCancelWatcher(orderId, orderData);
}