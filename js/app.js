const AUTO_CANCEL_MINUTES = 30;
const AUTO_CANCEL_MS = AUTO_CANCEL_MINUTES * 60 * 1000;

const ORDER_COMPLETED_STATUSES = [
  "hoan_tat",
  "da_gui_mon",
  "da_giao",
  "completed"
];

const ORDER_PENDING_STATUSES = [
  "cho_xac_nhan",
  "pending",
  "waiting"
];

let autoCancelIntervalId = null;
let latestOrderSnapshotData = null;
let latestOrderId = null;
let thankYouTimeoutId = null;
let thankYouModalElement = null;
let isOrderListenerHooked = false;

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

function resetTrackedOrderState() {
  stopAutoCancelWatcher();
  latestOrderId = null;
  latestOrderSnapshotData = null;
}

function closeActiveOrderModals() {
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    if (backdrop.id === "orderThankYouModal") return;
    backdrop.classList.remove("show");
    backdrop.style.display = "none";
  });

  const waitingBox = document.getElementById("waitingShopBox");
  if (waitingBox) {
    waitingBox.style.display = "none";
  }
}

function ensureThankYouModal() {
  if (thankYouModalElement) return thankYouModalElement;

  const modal = document.createElement("div");
  modal.id = "orderThankYouModal";
  modal.className = "modal-backdrop";
  modal.style.cssText = [
    "position: fixed",
    "inset: 0",
    "background: rgba(0, 0, 0, 0.62)",
    "display: none",
    "align-items: center",
    "justify-content: center",
    "padding: 18px",
    "z-index: 1200"
  ].join(";");

  modal.innerHTML = `
    <div style="
      width: 100%;
      max-width: 390px;
      background: #ffffff;
      border-radius: 18px;
      padding: 24px 20px;
      text-align: center;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
    ">
      <div style="
        width: 56px;
        height: 56px;
        margin: 0 auto 12px;
        border-radius: 50%;
        background: #dcfce7;
        color: #16a34a;
        font-size: 30px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
      ">✓</div>
      <div id="tuoanhThankYouTitle" style="
        font-size: 20px;
        font-weight: 800;
        color: #16a34a;
        margin-bottom: 8px;
      ">Cảm ơn bạn đã đặt món!</div>
      <div id="tuoanhThankYouMessage" style="
        font-size: 14px;
        color: #374151;
        line-height: 1.55;
        margin-bottom: 18px;
      ">Trà Sữa Tú Oanh đã hoàn tất đơn hàng của bạn. Chúc bạn thưởng thức ngon miệng nhé!</div>
      <button id="tuoanhThankYouCloseBtn" type="button" style="
        width: 100%;
        border: none;
        border-radius: 10px;
        background: #ee4d2d;
        color: #ffffff;
        font-size: 15px;
        font-weight: 700;
        padding: 12px 16px;
        cursor: pointer;
      ">Đã hiểu</button>
    </div>
  `;

  document.body.appendChild(modal);

  const closeBtn = modal.querySelector("#tuoanhThankYouCloseBtn");
  closeBtn.addEventListener("click", () => {
    hideThankYouModal();
  });

  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      hideThankYouModal();
    }
  });

  thankYouModalElement = modal;
  return modal;
}

function hideThankYouModal() {
  if (thankYouTimeoutId) {
    clearTimeout(thankYouTimeoutId);
    thankYouTimeoutId = null;
  }
  if (thankYouModalElement) {
    thankYouModalElement.classList.remove("show");
    thankYouModalElement.style.display = "none";
  }
}

function handleOrderAutoCancelledUI() {
  resetTrackedOrderState();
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
  resetTrackedOrderState();
  closeActiveOrderModals();

  const modal = ensureThankYouModal();
  const titleEl = modal.querySelector("#tuoanhThankYouTitle");
  const msgEl = modal.querySelector("#tuoanhThankYouMessage");

  const customerName =
    orderData && orderData.customerName ? ` ${String(orderData.customerName).trim()}` : "";
  const orderCode =
    orderData && (orderData.orderCode || orderData.code)
      ? ` (#${orderData.orderCode || orderData.code})`
      : "";

  if (titleEl) {
    titleEl.textContent = `Cảm ơn${customerName} đã đặt món!`;
  }
  if (msgEl) {
    msgEl.textContent = `Trà Sữa Tú Oanh đã hoàn tất đơn${orderCode}. Chúc bạn thưởng thức ngon miệng nhé!`;
  }

  modal.classList.add("show");
  modal.style.display = "flex";

  if (thankYouTimeoutId) {
    clearTimeout(thankYouTimeoutId);
  }
  thankYouTimeoutId = setTimeout(() => {
    hideThankYouModal();
  }, 10000);
}

async function cancelExpiredWaitingOrderIfNeeded(orderId, orderData) {
  if (!orderId || !orderData) return false;
  if (!ORDER_PENDING_STATUSES.includes(orderData.status)) return false;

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
    if (cancelled) {
      handleOrderAutoCancelledUI();
    }
  });

  autoCancelIntervalId = setInterval(async () => {
    if (!latestOrderId || !latestOrderSnapshotData) return;

    if (ORDER_COMPLETED_STATUSES.includes(latestOrderSnapshotData.status)) {
      showCustomerThankYouAndCloseModal(latestOrderSnapshotData);
      return;
    }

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

function handleOrderSnapshotUpdate(orderId, orderData) {
  if (!orderData) return;

  if (ORDER_COMPLETED_STATUSES.includes(orderData.status)) {
    showCustomerThankYouAndCloseModal(orderData);
    return;
  }

  if (orderData.status === "da_huy_het_han") {
    handleOrderAutoCancelledUI();
    return;
  }

  startAutoCancelWatcher(orderId, orderData);
}

// Tự bọc thêm vào .onSnapshot của DocumentReference (Firestore v8) để không cần sửa tay trong code cũ
(function attachOrderSnapshotHook() {
  if (isOrderListenerHooked) return;
  if (
    typeof firebase === "undefined" ||
    !firebase.firestore ||
    !firebase.firestore.DocumentReference
  ) {
    return;
  }

  const proto = firebase.firestore.DocumentReference.prototype;
  const originalOnSnapshot = proto.onSnapshot;

  proto.onSnapshot = function (...args) {
    const path = this.path || "";
    if (path.startsWith("orders/")) {
      const orderId = this.id;
      const callback = args.find((arg) => typeof arg === "function");
      if (callback) {
        const wrappedCallback = function (snapshot, ...rest) {
          if (snapshot && snapshot.exists) {
            handleOrderSnapshotUpdate(orderId, snapshot.data());
          }
          return callback.call(this, snapshot, ...rest);
        };

        const nextArgs = args.map((arg) => (arg === callback ? wrappedCallback : arg));
        return originalOnSnapshot.apply(this, nextArgs);
      }
    }
    return originalOnSnapshot.apply(this, args);
  };

  isOrderListenerHooked = true;
})();