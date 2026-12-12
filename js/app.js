const AUTO_CANCEL_MINUTES = 30;
const AUTO_CANCEL_MS = AUTO_CANCEL_MINUTES * 60 * 1000;

let autoCancelIntervalId = null;
let latestOrderSnapshotData = null;
let latestOrderId = null;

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

function handleOrderAutoCancelledUI() {
  stopAutoCancelWatcher();

  // Đổi các ID dưới đây cho khớp với HTML của Hiếu nếu khác
  const waitingBox = document.getElementById("waitingShopBox");
  if (waitingBox) waitingBox.style.display = "none";

  const statusBox = document.getElementById("orderStatusText");
  if (statusBox) {
    statusBox.textContent =
      "Đơn hàng đã tự động hủy vì sau 30 phút quán chưa phản hồi. Vui lòng đặt lại hoặc gọi 0333.955.323.";
  } else {
    alert(
      "Đơn hàng đã tự động hủy vì sau 30 phút quán chưa phản hồi. Vui lòng đặt lại hoặc liên hệ 0333.955.323 nhé!"
    );
  }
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

// Gọi hàm này ngay khi bắt đầu theo dõi đơn hiện tại (trong onSnapshot)
function startAutoCancelWatcher(orderId, orderData) {
  latestOrderId = orderId;
  latestOrderSnapshotData = orderData;

  if (orderData && orderData.status === "da_huy_het_han") {
    handleOrderAutoCancelledUI();
    return;
  }

  stopAutoCancelWatcher();

  // Kiểm tra ngay lập tức
  cancelExpiredWaitingOrderIfNeeded(latestOrderId, latestOrderSnapshotData).then((cancelled) => {
    if (cancelled) handleOrderAutoCancelledUI();
  });

  // Kiểm tra định kỳ mỗi 15 giây khi khách vẫn đang mở trang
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