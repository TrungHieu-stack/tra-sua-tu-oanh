// ============================================================================
// 1. CẤU HÌNH TRẠNG THÁI ĐƠN HÀNG & BỘ ĐẾM TỰ HỦY 30 PHÚT
// ============================================================================
const AUTO_CANCEL_MINUTES = 30;
const AUTO_CANCEL_MS = AUTO_CANCEL_MINUTES * 60 * 1000;

const COMPLETED_ORDER_STATUSES = new Set([
  "hoan_tat",
  "hoan tat",
  "hoàn tất",
  "da_xong",
  "da xong",
  "đã xong",
  "da_gui_mon",
  "da gui mon",
  "đã gửi món",
  "da_giao",
  "da giao",
  "đã giao",
  "completed",
  "done",
  "finished"
]);

const PENDING_ORDER_STATUSES = new Set([
  "cho_xac_nhan_mon"
]);

let autoCancelTimerId = null;
let trackedOrderId = null;
let trackedOrderData = null;
let thankYouAutoHideId = null;
let shownCompletedOrderKey = null;

function normalizeStatus(value) {
  return String(value || "").trim().toLowerCase();
}

function isOrderCompleted(orderData) {
  if (!orderData || typeof orderData !== "object") return false;
  const fields = [
    orderData.status,
    orderData.state,
    orderData.trangThai,
    orderData.orderStatus
  ];
  return fields.some((val) => {
    const norm = normalizeStatus(val);
    if (!norm) return false;
    if (COMPLETED_ORDER_STATUSES.has(norm)) return true;
    for (const kw of COMPLETED_ORDER_STATUSES) {
      if (norm.includes(kw)) return true;
    }
    return false;
  });
}

function getCreatedAtMillis(orderData) {
  if (!orderData) return null;
  if (orderData.createdAt && typeof orderData.createdAt.toMillis === "function") {
    return orderData.createdAt.toMillis();
  }
  if (typeof orderData.createdAtMs === "number") {
    return orderData.createdAtMs;
  }
  if (orderData.createdAt) {
    const ms = new Date(orderData.createdAt).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

function stopAutoCancelTimer() {
  if (autoCancelTimerId) {
    clearInterval(autoCancelTimerId);
    autoCancelTimerId = null;
  }
}

function clearTrackedOrder() {
  stopAutoCancelTimer();
  trackedOrderId = null;
  trackedOrderData = null;
}

// ============================================================================
// 2. ĐÓNG MODAL ĐƠN HÀNG & HIỂN THỊ THÔNG BÁO CẢM ƠN
// ============================================================================
function closeOrderModalView() {
  const closeFnCandidates = [
    "closeOrderModal",
    "closeCartModal",
    "closeModal",
    "hideOrderModal",
    "closeCheckoutModal"
  ];
  closeFnCandidates.forEach((fnName) => {
    if (typeof window[fnName] === "function") {
      try {
        window[fnName]();
      } catch (_) {}
    }
  });

  const cartModal = document.getElementById("cartModal");
  if (cartModal) {
    cartModal.classList.remove("show", "open", "active");
  }

  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    if (backdrop.id === "orderThankYouModal") return;
    backdrop.classList.remove("show", "open", "active");
  });

  const waitingBox = document.getElementById("waitingShopBox");
  if (waitingBox) {
    waitingBox.style.display = "none";
  }
}

function ensureThankYouPopup() {
  let popup = document.getElementById("orderThankYouModal");
  if (popup) return popup;

  popup = document.createElement("div");
  popup.id = "orderThankYouModal";
  popup.className = "modal-backdrop";
  popup.style.cssText = [
    "position: fixed",
    "inset: 0",
    "background: rgba(0, 0, 0, 0.62)",
    "display: none",
    "align-items: center",
    "justify-content: center",
    "padding: 18px",
    "z-index: 1200"
  ].join(";");

  popup.innerHTML = `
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
      <div id="tuoanhThankTitle" style="
        font-size: 20px;
        font-weight: 800;
        color: #16a34a;
        margin-bottom: 8px;
      ">Cảm ơn bạn đã đặt món!</div>
      <div id="tuoanhThankMessage" style="
        font-size: 14px;
        color: #374151;
        line-height: 1.55;
        margin-bottom: 18px;
      ">Trà Sữa Tú Oanh đã hoàn tất đơn hàng của bạn. Chúc bạn thưởng thức ngon miệng nhé!</div>
      <button id="tuoanhThankCloseBtn" type="button" style="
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

  document.body.appendChild(popup);

  popup.querySelector("#tuoanhThankCloseBtn").addEventListener("click", () => {
    if (thankYouAutoHideId) {
      clearTimeout(thankYouAutoHideId);
      thankYouAutoHideId = null;
    }
    popup.classList.remove("show");
    popup.style.display = "none";
  });

  popup.addEventListener("click", (event) => {
    if (event.target === popup) {
      popup.classList.remove("show");
      popup.style.display = "none";
    }
  });

  return popup;
}

function showThankYouAfterCompleted(orderData) {
  clearTrackedOrder();
  closeOrderModalView();

  const customerName =
    orderData && orderData.customerName ? ` ${String(orderData.customerName).trim()}` : "";
  const orderCode =
    orderData && (orderData.orderId || orderData.orderCode || orderData.code)
      ? ` (#${orderData.orderId || orderData.orderCode || orderData.code})`
      : "";
  const message = `Trà Sữa Tú Oanh đã hoàn tất đơn${orderCode}. Chúc${customerName || " bạn"} thưởng thức ngon miệng nhé!`;

  const toast = document.getElementById("thankYouToast");
  if (toast) {
    toast.textContent = `Cảm ơn${customerName} đã đặt món! ${message}`;
    toast.style.display = "block";
    clearTimeout(thankYouAutoHideId);
    thankYouAutoHideId = setTimeout(() => {
      toast.style.display = "none";
    }, 9000);
    return;
  }

  const popup = ensureThankYouPopup();
  const titleEl = popup.querySelector("#tuoanhThankTitle");
  const msgEl = popup.querySelector("#tuoanhThankMessage");
  if (titleEl) titleEl.textContent = `Cảm ơn${customerName} đã đặt món!`;
  if (msgEl) msgEl.textContent = message;

  popup.classList.add("show");
  popup.style.display = "flex";

  if (thankYouAutoHideId) {
    clearTimeout(thankYouAutoHideId);
  }
  thankYouAutoHideId = setTimeout(() => {
    popup.classList.remove("show");
    popup.style.display = "none";
  }, 10000);
}

function handleAutoCancelledOrder() {
  clearTrackedOrder();
  closeOrderModalView();

  const statusBox = document.getElementById("orderStatusText");
  const msg =
    "Đơn hàng đã tự động hủy vì sau 30 phút quán chưa phản hồi. Vui lòng đặt lại hoặc gọi 0333.955.323.";

  if (statusBox) {
    statusBox.textContent = msg;
  } else {
    alert(msg);
  }
}

// ============================================================================
// 3. TỰ ĐỘNG HỦY ĐƠN QUÁ 30 PHÚT & CẬP NHẬT KHI CÓ SNAPSHOT ĐƠN HÀNG
// ============================================================================
async function cancelIfOrderExpired(orderId, orderData) {
  if (!orderId || !orderData) return false;
  if (!PENDING_ORDER_STATUSES.has(normalizeStatus(orderData.status))) return false;
  const firestoreDb =
    typeof db !== "undefined" && db && typeof db.collection === "function"
      ? db
      : typeof firebase !== "undefined" && firebase.firestore
        ? firebase.firestore()
        : null;
  if (!firestoreDb || typeof firestoreDb.collection !== "function") return false;

  const createdMs = getCreatedAtMillis(orderData);
  if (!createdMs) return false;

  if (Date.now() - createdMs < AUTO_CANCEL_MS) return false;

  await firestoreDb.collection("orders").doc(orderId).update({
    status: "da_huy_het_han",
    cancelReason: "Quán không phản hồi sau 30 phút",
    autoCancelledAt:
      typeof firebase !== "undefined" &&
      firebase.firestore &&
      firebase.firestore.FieldValue
        ? firebase.firestore.FieldValue.serverTimestamp()
        : new Date().toISOString()
  });

  return true;
}

function watchOrderExpiration(orderId, orderData) {
  trackedOrderId = orderId;
  trackedOrderData = orderData;

  if (normalizeStatus(orderData.status) === "da_huy_het_han") {
    handleAutoCancelledOrder();
    return;
  }

  stopAutoCancelTimer();

  cancelIfOrderExpired(trackedOrderId, trackedOrderData).then((cancelled) => {
    if (cancelled) handleAutoCancelledOrder();
  });

  autoCancelTimerId = setInterval(async () => {
    if (!trackedOrderId || !trackedOrderData) return;
    if (isOrderCompleted(trackedOrderData)) {
      showThankYouAfterCompleted(trackedOrderData);
      return;
    }
    if (normalizeStatus(trackedOrderData.status) === "da_huy_het_han") {
      handleAutoCancelledOrder();
      return;
    }
    const cancelled = await cancelIfOrderExpired(trackedOrderId, trackedOrderData);
    if (cancelled) handleAutoCancelledOrder();
  }, 15000);
}

// Gọi hàm này từ listener đơn hàng của Hiếu (hoặc tự động khi hook Firestore v8 chạy)
function handleOrderSnapshotUpdate(orderId, orderData) {
  if (!orderData) return;

  if (isOrderCompleted(orderData)) {
    const doneKey = `${orderId || ""}_${normalizeStatus(
      orderData.status || orderData.trangThai || "done"
    )}`;
    if (shownCompletedOrderKey !== doneKey) {
      shownCompletedOrderKey = doneKey;
      showThankYouAfterCompleted(orderData);
    }
    return;
  }

  if (normalizeStatus(orderData.status) === "da_huy_het_han") {
    handleAutoCancelledOrder();
    return;
  }

  watchOrderExpiration(orderId, orderData);
}

(function hookFirestoreOrderDocSnapshot() {
  if (
    typeof firebase === "undefined" ||
    !firebase.firestore ||
    !firebase.firestore.DocumentReference
  ) {
    return;
  }

  const proto = firebase.firestore.DocumentReference.prototype;
  if (typeof proto.onSnapshot !== "function" || proto._tuoanhDocHooked) return;

  const originalOnSnapshot = proto.onSnapshot;
  proto.onSnapshot = function (...args) {
    const path = this.path || "";
    const docId = this.id;
    if (path.startsWith("orders/")) {
      const cbIndex = args.findIndex((item) => typeof item === "function");
      if (cbIndex !== -1) {
        const originalCb = args[cbIndex];
        args[cbIndex] = function (snap, ...rest) {
          const result = originalCb.call(this, snap, ...rest);
          if (snap && snap.exists) {
            handleOrderSnapshotUpdate(docId, snap.data());
          }
          return result;
        };
      }
    }
    return originalOnSnapshot.apply(this, args);
  };

  proto._tuoanhDocHooked = true;
})();

// ============================================================================
// 4. HÌNH THỨC NHẬN MÓN ("UỐNG TẠI QUÁN" / "ĐẶT HÀNG") & THÔNG TIN GIAO HÀNG
// ============================================================================
(function initOrderFulfillmentMode() {
  let orderMode = "tai_quan"; // "tai_quan" | "dat_hang"

  function getOrderModalContainer() {
    return (
      document.getElementById("cartModalSheet") ||
      document.querySelector("#cartModal .modal-sheet") ||
      document.getElementById("cartModal") ||
      document.querySelector(".modal-backdrop.show .modal-sheet") ||
      document.querySelector(".modal-sheet")
    );
  }

  function findExistingNameInput(container) {
    if (!container) return null;
    const explicit = container.querySelector("#customerNameInput");
    if (explicit) return explicit;
    const inputs = Array.from(container.querySelectorAll("input[type='text'], input:not([type])"));
    return (
      inputs.find(
        (inp) =>
          !inp.id.startsWith("tuoanhShip") &&
          !String(inp.placeholder || "").toLowerCase().includes("ghi chú")
      ) || null
    );
  }

  function sanitizeCustomerName(str) {
    return String(str || "")
      .replace(/\s*\|\s*\[Giao hàng\s*-[^\]]*\]/gi, "")
      .replace(/\[Giao hàng\s*-[^\]]*\]/gi, "")
      .trim();
  }

  function findNoteInput(container) {
    if (!container) return null;
    return (
      container.querySelector("#orderNoteInput") ||
      Array.from(container.querySelectorAll("input, textarea")).find(
        (inp) =>
          inp.id !== "customerNameInput" &&
          !inp.id.startsWith("tuoanhShip") &&
          String(inp.placeholder || "").toLowerCase().includes("ghi chú")
      ) ||
      null
    );
  }

  function mountFulfillmentControls() {
    const tableBadgeEl = document.getElementById("tableBadge");
    if (tableBadgeEl) {
      tableBadgeEl.remove();
    }
    const container = getOrderModalContainer();
    if (!container || container.querySelector("#tuoanhFulfillmentBox")) return;

    const noteInput = findNoteInput(container);
    const box = document.createElement("div");
    box.id = "tuoanhFulfillmentBox";
    box.style.cssText = "margin: 10px 0 6px;";

    box.innerHTML = `
      <div style="font-size: 13px; font-weight: 700; color: #333; margin-bottom: 8px;">
        Hình thức nhận món
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button id="btnFulfillmentTaiQuan" type="button" style="
          padding: 10px;
          border-radius: 10px;
          border: 1.5px solid #ee4d2d;
          background: #ee4d2d;
          color: #fff;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        ">Uống tại quán</button>
        <button id="btnFulfillmentDatHang" type="button" style="
          padding: 10px;
          border-radius: 10px;
          border: 1.5px solid #ddd;
          background: #fff;
          color: #333;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        ">Đặt hàng (giao nhanh)</button>
      </div>

      <div id="tuoanhShipDetails" style="
        display: none;
        background: #fafafa;
        border: 1px solid #ececec;
        border-radius: 12px;
        padding: 12px;
        margin-bottom: 10px;
      ">
        <div style="font-size: 12.5px; font-weight: 700; color: #ee4d2d; margin-bottom: 8px;">
          Thông tin giao hàng
        </div>
        <input
          id="tuoanhShipName"
          type="text"
          placeholder="Tên người đặt *"
          style="
            width: 100%;
            padding: 10px 12px;
            border: 1px solid #ddd;
            border-radius: 10px;
            font-size: 14px;
            background: #fff;
            margin-bottom: 8px;
            box-sizing: border-box;
          "
        />
        <input
          id="tuoanhShipAddress"
          type="text"
          placeholder="Địa chỉ giao hàng *"
          style="
            width: 100%;
            padding: 10px 12px;
            border: 1px solid #ddd;
            border-radius: 10px;
            font-size: 14px;
            background: #fff;
            margin-bottom: 8px;
            box-sizing: border-box;
          "
        />
        <input
          id="tuoanhShipPhone"
          type="tel"
          placeholder="SĐT liên lạc *"
          style="
            width: 100%;
            padding: 10px 12px;
            border: 1px solid #ddd;
            border-radius: 10px;
            font-size: 14px;
            background: #fff;
            box-sizing: border-box;
          "
        />
        <div style="
          margin-top: 8px;
          font-size: 12px;
          color: #666;
          line-height: 1.45;
        ">
          (Ghi chú: nếu gấp hoặc gặp sự cố liên hệ hotline <a href="tel:0333955323" style="color: #ee4d2d; font-weight: 700; text-decoration: none;">0333955323</a>)
        </div>
      </div>
    `;

    if (noteInput && noteInput.parentNode) {
      noteInput.parentNode.insertBefore(box, noteInput);
    } else {
      container.appendChild(box);
    }

    const btnTaiQuan = box.querySelector("#btnFulfillmentTaiQuan");
    const btnDatHang = box.querySelector("#btnFulfillmentDatHang");
    const shipDetails = box.querySelector("#tuoanhShipDetails");
    const shipNameInput = box.querySelector("#tuoanhShipName");
    const existingNameInput = findExistingNameInput(container);

    function applyMode(nextMode) {
      orderMode = nextMode;
      const isDelivery = nextMode === "dat_hang";

      btnDatHang.style.borderColor = isDelivery ? "#ee4d2d" : "#ddd";
      btnDatHang.style.background = isDelivery ? "#ee4d2d" : "#fff";
      btnDatHang.style.color = isDelivery ? "#fff" : "#333";

      btnTaiQuan.style.borderColor = !isDelivery ? "#ee4d2d" : "#ddd";
      btnTaiQuan.style.background = !isDelivery ? "#ee4d2d" : "#fff";
      btnTaiQuan.style.color = !isDelivery ? "#fff" : "#333";

      shipDetails.style.display = isDelivery ? "block" : "none";

      if (existingNameInput) {
        const cleanExisting = sanitizeCustomerName(existingNameInput.value);
        if (existingNameInput.value !== cleanExisting) {
          existingNameInput.value = cleanExisting;
        }
        if (isDelivery && shipNameInput && !shipNameInput.value.trim()) {
          shipNameInput.value = cleanExisting;
        }
      }
    }

    window.resetTuoanhFulfillmentMode = function () {
      const addrEl = box.querySelector("#tuoanhShipAddress");
      const phoneEl = box.querySelector("#tuoanhShipPhone");
      if (shipNameInput) shipNameInput.value = "";
      if (addrEl) addrEl.value = "";
      if (phoneEl) phoneEl.value = "";
      applyMode("tai_quan");
    };

    btnTaiQuan.addEventListener("click", () => applyMode("tai_quan"));
    btnDatHang.addEventListener("click", () => applyMode("dat_hang"));

    if (shipNameInput && existingNameInput) {
      shipNameInput.addEventListener("input", () => {
        const cleanShipName = sanitizeCustomerName(shipNameInput.value);
        existingNameInput.value = cleanShipName;
        existingNameInput.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
  }

  function collectFulfillmentInfo() {
    const container = getOrderModalContainer();
    const existingNameInput = findExistingNameInput(container);
    const nameEl = document.getElementById("tuoanhShipName");
    const addrEl = document.getElementById("tuoanhShipAddress");
    const phoneEl = document.getElementById("tuoanhShipPhone");

    const receiverName = sanitizeCustomerName(
      nameEl
        ? nameEl.value
        : existingNameInput
          ? existingNameInput.value
          : ""
    );
    const address = addrEl ? addrEl.value.trim() : "";
    const phone = phoneEl ? phoneEl.value.trim() : "";

    return {
      orderType: orderMode,
      orderTypeLabel: orderMode === "dat_hang" ? "Đặt hàng (giao nhanh)" : "Uống tại quán",
      receiverName,
      address,
      phone
    };
  }

  function validateAndAttachDelivery(event) {
    if (orderMode !== "dat_hang") return true;

    const info = collectFulfillmentInfo();
    if (!info.receiverName || !info.address || !info.phone) {
      if (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      alert("Vui lòng nhập đầy đủ Tên người đặt, Địa chỉ giao hàng và SĐT liên lạc!");
      if (!info.receiverName) {
        document.getElementById("tuoanhShipName")?.focus();
      } else if (!info.address) {
        document.getElementById("tuoanhShipAddress")?.focus();
      } else {
        document.getElementById("tuoanhShipPhone")?.focus();
      }
      return false;
    }

    const container = getOrderModalContainer();
    const existingNameInput = findExistingNameInput(container);
    if (existingNameInput) {
      existingNameInput.value = sanitizeCustomerName(info.receiverName);
      existingNameInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    return true;
  }

  function attachDeliveryPayload(data) {
    const info = collectFulfillmentInfo();
    const isDelivery = info.orderType === "dat_hang";
    return Object.assign({}, data, {
      orderType: info.orderType,
      orderTypeLabel: info.orderTypeLabel,
      receiverName: isDelivery ? info.receiverName : "",
      customerName:
        isDelivery && info.receiverName
          ? info.receiverName
          : data.customerName || "",
      tableCode: isDelivery
        ? "Khách đặt hàng"
        : data.tableCode || "Khách tại quán",
      deliveryAddress: isDelivery ? info.address : "",
      contactPhone: isDelivery ? info.phone : ""
    });
  }

  if (typeof firebase !== "undefined" && firebase.firestore) {
    const colProto =
      firebase.firestore.CollectionReference &&
      firebase.firestore.CollectionReference.prototype;
    if (colProto && typeof colProto.add === "function" && !colProto._tuoanhOrderMetaHooked) {
      const origAdd = colProto.add;
      colProto.add = function (data, ...rest) {
        if ((this.path || "") === "orders" && data && typeof data === "object") {
          return origAdd.call(this, attachDeliveryPayload(data), ...rest);
        }
        return origAdd.call(this, data, ...rest);
      };
      colProto._tuoanhOrderMetaHooked = true;
    }

    const docProto =
      firebase.firestore.DocumentReference &&
      firebase.firestore.DocumentReference.prototype;
    if (docProto && typeof docProto.set === "function" && !docProto._tuoanhOrderSetHooked) {
      const origSet = docProto.set;
      docProto.set = function (data, ...rest) {
        const path = this.path || "";
        if (path.startsWith("orders/") && data && typeof data === "object") {
          return origSet.call(this, attachDeliveryPayload(data), ...rest);
        }
        return origSet.call(this, data, ...rest);
      };
      docProto._tuoanhOrderSetHooked = true;
    }
  }

  document.addEventListener(
    "click",
    (event) => {
      const btn = event.target.closest("button");
      if (!btn || btn.disabled) return;
      const label = String(btn.textContent || "").toLowerCase();
      const isSubmitBtn =
        btn.id === "confirmOrderBtn" ||
        label.includes("gửi đơn để quán kiểm tra") ||
        label.includes("đặt đơn");
      if (isSubmitBtn) {
        validateAndAttachDelivery(event);
      }
    },
    true
  );

  // Chèn giao diện khi mở modal/giỏ hàng mà không can thiệp vào luồng QR
  document.addEventListener("click", () => {
    setTimeout(mountFulfillmentControls, 30);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountFulfillmentControls);
  } else {
    mountFulfillmentControls();
  }
})();

// ============================================================================
// 5. ĐỔI NÚT "GỬI ĐƠN..." THÀNH "ĐÃ GỬI ĐƠN VÀ CHỜ THANH TOÁN" KHI CÓ MÃ QR
// ============================================================================
(function syncSubmitButtonWhenQrVisible() {
  const ORIGINAL_TEXT_KEY = "tuoanhOrigBtnText";

  function isQrCurrentlyShown() {
    const qrBox = document.getElementById("qrResultBox");
    if (qrBox) {
      return qrBox.style.display !== "none" && qrBox.offsetParent !== null;
    }
    const text = String(document.body ? document.body.innerText : "");
    return (
      text.includes("Quét mã QR để thanh toán") ||
      text.includes("Đã báo chuyển khoản")
    );
  }

  function findSubmitBtn() {
    const explicit = document.getElementById("confirmOrderBtn");
    if (explicit) return explicit;
    const buttons = Array.from(document.querySelectorAll("button"));
    return buttons.find((btn) => {
      if (btn.id === "tuoanhThankCloseBtn") return false;
      const saved = btn.dataset ? btn.dataset[ORIGINAL_TEXT_KEY] : "";
      const current = String(btn.textContent || "").trim().toLowerCase();
      return (
        current.includes("gửi đơn để quán kiểm tra món") ||
        String(saved || "").toLowerCase().includes("gửi đơn để quán kiểm tra món")
      );
    });
  }

  function updateSubmitButtonState() {
    const btn = findSubmitBtn();
    if (!btn) return;

    if (!btn.dataset[ORIGINAL_TEXT_KEY]) {
      btn.dataset[ORIGINAL_TEXT_KEY] = String(btn.textContent || "").trim();
    }

    if (isQrCurrentlyShown()) {
      btn.textContent = "Đã gửi đơn và chờ thanh toán";
      btn.disabled = true;
      btn.style.opacity = "0.85";
      btn.style.cursor = "default";
    } else if (btn.textContent.trim() === "Đã gửi đơn và chờ thanh toán") {
      btn.textContent = btn.dataset[ORIGINAL_TEXT_KEY];
      btn.disabled = false;
      btn.style.opacity = "";
      btn.style.cursor = "pointer";
    }
  }

  document.addEventListener("click", () => {
    setTimeout(updateSubmitButtonState, 80);
    setTimeout(updateSubmitButtonState, 400);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", updateSubmitButtonState);
  } else {
    updateSubmitButtonState();
  }
})();