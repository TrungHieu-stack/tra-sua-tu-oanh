// ============================================================================
// PHẦN 1: CẤU HÌNH HẰNG SỐ & BIẾN QUẢN LÝ TRẠNG THÁI ĐƠN HÀNG
// ============================================================================
const AUTO_CANCEL_MINUTES = 30;
const AUTO_CANCEL_MS = AUTO_CANCEL_MINUTES * 60 * 1000;

// Danh sách các trạng thái tính là quán đã hoàn tất / giao món xong
const ORDER_COMPLETED_STATUSES = [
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
];

// Danh sách các trạng thái đang chờ quán xác nhận (dùng để đếm ngược 30 phút tự hủy)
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
let alreadyShownOrderDoneKey = null;

// ============================================================================
// PHẦN 2: CÁC HÀM KIỂM TRA TRẠNG THÁI & THỜI GIAN TẠO ĐƠN
// ============================================================================

// Chuẩn hóa chuỗi trạng thái về chữ thường để so sánh chính xác
function normalizeOrderStatusText(val) {
  return String(val || "")
    .trim()
    .toLowerCase();
}

// Kiểm tra xem dữ liệu đơn hàng đã chuyển sang trạng thái hoàn tất chưa
function isOrderCompletedStatus(data) {
  if (!data || typeof data !== "object") return false;
  const candidates = [
    data.status,
    data.state,
    data.trangThai,
    data.orderStatus
  ];
  return candidates.some((val) => {
    const norm = normalizeOrderStatusText(val);
    if (!norm) return false;
    return ORDER_COMPLETED_STATUSES.some(
      (kw) => norm === kw || norm.includes(kw)
    );
  });
}

// Lấy mốc thời gian tạo đơn (tính bằng mili-giây) từ Firestore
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

// Dừng bộ đếm thời gian tự động hủy đơn
function stopAutoCancelWatcher() {
  if (autoCancelIntervalId) {
    clearInterval(autoCancelIntervalId);
    autoCancelIntervalId = null;
  }
}

// Đặt lại toàn bộ biến theo dõi đơn hàng hiện tại
function resetTrackedOrderState() {
  stopAutoCancelWatcher();
  latestOrderId = null;
  latestOrderSnapshotData = null;
}

// ============================================================================
// PHẦN 3: ĐÓNG MODAL ĐƠN HÀNG & HIỂN THỊ POPUP CẢM ƠN KHÁCH HÀNG
// ============================================================================

// Tự động đóng tất cả modal đặt món / hộp chờ đang mở trên màn hình khách
function closeActiveOrderModals() {
  const possibleCloseFnNames = [
    "closeOrderModal",
    "closeModal",
    "closeCartModal",
    "hideOrderModal",
    "closeCheckoutModal"
  ];
  possibleCloseFnNames.forEach((fnName) => {
    if (typeof window[fnName] === "function") {
      try {
        window[fnName]();
      } catch (_) {}
    }
  });

  document.querySelectorAll(".modal-backdrop, .modal, [role='dialog']").forEach((el) => {
    if (el.id === "orderThankYouModal") return;
    const style = window.getComputedStyle(el);
    const isVisible =
      el.classList.contains("show") ||
      el.classList.contains("open") ||
      el.classList.contains("active") ||
      style.display !== "none";

    if (isVisible) {
      const closeBtn = el.querySelector(
        ".modal-close, .close-btn, .btn-close, [data-close-modal]"
      );
      if (closeBtn && typeof closeBtn.click === "function") {
        try {
          closeBtn.click();
        } catch (_) {}
      }
      el.classList.remove("show", "open", "active");
      el.style.display = "none";
    }
  });

  const waitingBox = document.getElementById("waitingShopBox");
  if (waitingBox) {
    waitingBox.style.display = "none";
  }
}

// Tạo khung popup Cảm ơn (nếu chưa có trong DOM)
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

// Ẩn popup Cảm ơn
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

// Cập nhật giao diện khi đơn bị tự hủy do quá 30 phút quán chưa phản hồi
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

// Đóng modal đơn hàng và bật popup Cảm ơn khi quán xác nhận hoàn tất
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
  // Tự đóng thông báo cảm ơn sau 10 giây nếu khách không bấm nút
  thankYouTimeoutId = setTimeout(() => {
    hideThankYouModal();
  }, 10000);
}

// ============================================================================
// PHẦN 4: TỰ ĐỘNG HỦY ĐƠN SAU 30 PHÚT & LẮNG NGHE REALTIME TỪ FIRESTORE
// ============================================================================

// Kiểm tra và cập nhật trạng thái hủy lên Firestore nếu đơn chờ quá 30 phút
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

// Bắt đầu vòng lặp kiểm tra 15 giây/lần cho đơn hàng đang chờ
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

    if (isOrderCompletedStatus(latestOrderSnapshotData)) {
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

// Hàm điều phối chính mỗi khi dữ liệu đơn hàng thay đổi trên Firestore
function handleOrderSnapshotUpdate(orderId, orderData) {
  if (!orderData) return;

  if (isOrderCompletedStatus(orderData)) {
    const doneKey = `${orderId || ""}_${normalizeOrderStatusText(
      orderData.status || orderData.trangThai || "done"
    )}`;
    if (alreadyShownOrderDoneKey !== doneKey) {
      alreadyShownOrderDoneKey = doneKey;
      showCustomerThankYouAndCloseModal(orderData);
    }
    return;
  }

  if (orderData.status === "da_huy_het_han") {
    handleOrderAutoCancelledUI();
    return;
  }

  startAutoCancelWatcher(orderId, orderData);
}

// Tự động móc vào hàm onSnapshot của Firestore v8 để theo dõi trạng thái đơn
(function attachOrderSnapshotHook() {
  if (isOrderListenerHooked) return;
  if (typeof firebase === "undefined" || !firebase.firestore) {
    return;
  }

  const docProto =
    firebase.firestore.DocumentReference &&
    firebase.firestore.DocumentReference.prototype;
  if (docProto && typeof docProto.onSnapshot === "function" && !docProto._tuoanhHooked) {
    const origDocSnap = docProto.onSnapshot;
    docProto.onSnapshot = function (...args) {
      const path = this.path || "";
      const docId = this.id;
      if (path.startsWith("orders/")) {
        const cbIdx = args.findIndex((a) => typeof a === "function");
        if (cbIdx !== -1) {
          const origCb = args[cbIdx];
          args[cbIdx] = function (snap, ...rest) {
            const res = origCb.call(this, snap, ...rest);
            if (snap && snap.exists) {
              handleOrderSnapshotUpdate(docId, snap.data());
            }
            return res;
          };
        }
      }
      return origDocSnap.apply(this, args);
    };
    docProto._tuoanhHooked = true;
  }

  const queryProto =
    firebase.firestore.Query && firebase.firestore.Query.prototype;
  if (queryProto && typeof queryProto.onSnapshot === "function" && !queryProto._tuoanhHooked) {
    const origQuerySnap = queryProto.onSnapshot;
    queryProto.onSnapshot = function (...args) {
      const cbIdx = args.findIndex((a) => typeof a === "function");
      if (cbIdx !== -1) {
        const origCb = args[cbIdx];
        args[cbIdx] = function (querySnap, ...rest) {
          const res = origCb.call(this, querySnap, ...rest);
          if (querySnap && Array.isArray(querySnap.docs)) {
            querySnap.docs.forEach((d) => {
              const data = d.data && d.data();
              if (data && isOrderCompletedStatus(data)) {
                handleOrderSnapshotUpdate(d.id, data);
              }
            });
          }
          return res;
        };
      }
      return origQuerySnap.apply(this, args);
    };
    queryProto._tuoanhHooked = true;
  }

  isOrderListenerHooked = true;
})();

// ============================================================================
// PHẦN 5: CHỌN HÌNH THỨC "UỐNG TẠI QUÁN" HOẶC "ĐẶT HÀNG (GIAO NHANH)"
// ============================================================================
(function initOrderModeAndDeliveryFields() {
  // Mặc định ban đầu là uống tại quán ("tai_quan" | "dat_hang")
  let selectedOrderMode = "tai_quan";

  // Tìm khung nội dung modal đang mở
  function getModalSheet() {
    return (
      document.querySelector(".modal-backdrop.show .modal-sheet") ||
      document.querySelector(".modal-sheet") ||
      document.querySelector(".modal-backdrop")
    );
  }

  // Đồng bộ giá trị từ ô "Tên người đặt" sang ô tên có sẵn của modal
  function syncExistingNameInput(val) {
    const sheet = getModalSheet();
    if (!sheet) return;
    const inputs = Array.from(sheet.querySelectorAll("input[type='text'], input:not([type])"));
    const nameInput = inputs.find(
      (inp) =>
        inp.id !== "tuoanhReceiverName" &&
        inp.id !== "tuoanhReceiverAddress" &&
        inp.id !== "tuoanhReceiverPhone" &&
        !String(inp.placeholder || "").toLowerCase().includes("ghi chú")
    );
    if (nameInput && typeof val === "string") {
      nameInput.value = val;
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  // Lấy tên khách hiện có trong modal (nếu khách đã nhập sẵn)
  function getExistingNameValue() {
    const sheet = getModalSheet();
    if (!sheet) return "";
    const inputs = Array.from(sheet.querySelectorAll("input[type='text'], input:not([type])"));
    const nameInput = inputs.find(
      (inp) =>
        inp.id !== "tuoanhReceiverName" &&
        inp.id !== "tuoanhReceiverAddress" &&
        inp.id !== "tuoanhReceiverPhone" &&
        !String(inp.placeholder || "").toLowerCase().includes("ghi chú")
    );
    return nameInput ? nameInput.value.trim() : "";
  }

  // Chèn giao diện 2 nút chọn hình thức và 3 ô nhập thông tin giao hàng vào modal
  function ensureOrderModeUI() {
    const sheet = getModalSheet();
    if (!sheet) return;
    if (sheet.querySelector("#tuoanhOrderModeBox")) return;

    const noteInput =
      sheet.querySelector(".note-input") ||
      Array.from(sheet.querySelectorAll("input")).find((inp) =>
        String(inp.placeholder || "").toLowerCase().includes("ghi chú")
      );

    const container = document.createElement("div");
    container.id = "tuoanhOrderModeBox";
    container.style.cssText = "margin-top: 12px; margin-bottom: 6px;";

    container.innerHTML = `
      <div style="font-size: 13px; font-weight: 700; color: #333; margin-bottom: 8px;">
        Hình thức nhận món
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
        <button id="btnModeTaiQuan" type="button" style="
          padding: 10px 10px;
          border-radius: 10px;
          border: 1.5px solid #ee4d2d;
          background: #ee4d2d;
          color: #fff;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        ">Uống tại quán</button>
        <button id="btnModeDatHang" type="button" style="
          padding: 10px 10px;
          border-radius: 10px;
          border: 1.5px solid #ddd;
          background: #fff;
          color: #333;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        ">Đặt hàng (giao nhanh)</button>
      </div>

      <div id="tuoanhDeliveryFields" style="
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
          id="tuoanhReceiverName"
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
          "
        />
        <input
          id="tuoanhReceiverAddress"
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
          "
        />
        <input
          id="tuoanhReceiverPhone"
          type="tel"
          placeholder="SĐT liên lạc *"
          style="
            width: 100%;
            padding: 10px 12px;
            border: 1px solid #ddd;
            border-radius: 10px;
            font-size: 14px;
            background: #fff;
          "
        />
      </div>
    `;

    if (noteInput && noteInput.parentNode) {
      noteInput.parentNode.insertBefore(container, noteInput);
    } else {
      sheet.appendChild(container);
    }

    const btnTaiQuan = container.querySelector("#btnModeTaiQuan");
    const btnDatHang = container.querySelector("#btnModeDatHang");
    const deliveryBox = container.querySelector("#tuoanhDeliveryFields");
    const receiverNameInp = container.querySelector("#tuoanhReceiverName");

    // Chuyển đổi giao diện khi bấm "Uống tại quán" hoặc "Đặt hàng"
    function applyModeUI(mode) {
      selectedOrderMode = mode;
      if (mode === "dat_hang") {
        btnDatHang.style.borderColor = "#ee4d2d";
        btnDatHang.style.background = "#ee4d2d";
        btnDatHang.style.color = "#fff";

        btnTaiQuan.style.borderColor = "#ddd";
        btnTaiQuan.style.background = "#fff";
        btnTaiQuan.style.color = "#333";

        deliveryBox.style.display = "block";
        if (receiverNameInp && !receiverNameInp.value.trim()) {
          receiverNameInp.value = getExistingNameValue();
        }
      } else {
        btnTaiQuan.style.borderColor = "#ee4d2d";
        btnTaiQuan.style.background = "#ee4d2d";
        btnTaiQuan.style.color = "#fff";

        btnDatHang.style.borderColor = "#ddd";
        btnDatHang.style.background = "#fff";
        btnDatHang.style.color = "#333";

        deliveryBox.style.display = "none";
      }
    }

    btnTaiQuan.addEventListener("click", () => applyModeUI("tai_quan"));
    btnDatHang.addEventListener("click", () => applyModeUI("dat_hang"));

    if (receiverNameInp) {
      receiverNameInp.addEventListener("input", () => {
        syncExistingNameInput(receiverNameInp.value);
      });
    }
  }

  // Lấy toàn bộ thông tin hình thức nhận món & giao hàng khách đã nhập
  function getDeliveryInfo() {
    const nameEl = document.getElementById("tuoanhReceiverName");
    const addrEl = document.getElementById("tuoanhReceiverAddress");
    const phoneEl = document.getElementById("tuoanhReceiverPhone");

    const receiverName = nameEl ? nameEl.value.trim() : getExistingNameValue();
    const address = addrEl ? addrEl.value.trim() : "";
    const phone = phoneEl ? phoneEl.value.trim() : "";

    return {
      orderType: selectedOrderMode,
      orderTypeLabel: selectedOrderMode === "dat_hang" ? "Đặt hàng (giao nhanh)" : "Uống tại quán",
      receiverName,
      address,
      phone
    };
  }

  // Kiểm tra bắt buộc nhập đủ Tên, Địa chỉ, SĐT nếu khách chọn "Đặt hàng"
  function validateDeliveryBeforeSubmit(e) {
    if (selectedOrderMode !== "dat_hang") return true;

    const info = getDeliveryInfo();
    if (!info.receiverName || !info.address || !info.phone) {
      if (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      alert("Vui lòng nhập đầy đủ Tên người đặt, Địa chỉ giao hàng và SĐT liên lạc!");
      if (!info.receiverName && document.getElementById("tuoanhReceiverName")) {
        document.getElementById("tuoanhReceiverName").focus();
      } else if (!info.address && document.getElementById("tuoanhReceiverAddress")) {
        document.getElementById("tuoanhReceiverAddress").focus();
      } else if (!info.phone && document.getElementById("tuoanhReceiverPhone")) {
        document.getElementById("tuoanhReceiverPhone").focus();
      }
      return false;
    }

    // Gắn kèm thông tin giao hàng vào ô ghi chú để màn hình admin luôn hiển thị rõ
    const sheet = getModalSheet();
    const noteInput = sheet
      ? sheet.querySelector(".note-input") ||
        Array.from(sheet.querySelectorAll("input")).find((inp) =>
          String(inp.placeholder || "").toLowerCase().includes("ghi chú")
        )
      : null;

    if (noteInput) {
      const deliveryTag = `[Giao hàng - ${info.receiverName} - SĐT: ${info.phone} - ĐC: ${info.address}]`;
      if (!noteInput.value.includes(deliveryTag)) {
        noteInput.value = noteInput.value.trim()
          ? `${noteInput.value.trim()} | ${deliveryTag}`
          : deliveryTag;
        noteInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }

    syncExistingNameInput(info.receiverName);
    return true;
  }

  // Tự động lưu thêm thông tin giao hàng khi tạo đơn mới lên Firestore (collection "orders")
  if (typeof firebase !== "undefined" && firebase.firestore) {
    const colProto =
      firebase.firestore.CollectionReference &&
      firebase.firestore.CollectionReference.prototype;
    if (colProto && typeof colProto.add === "function" && !colProto._tuoanhDeliveryHooked) {
      const origAdd = colProto.add;
      colProto.add = function (data, ...rest) {
        if ((this.path || "") === "orders" && data && typeof data === "object") {
          const info = getDeliveryInfo();
          const enriched = Object.assign({}, data, {
            orderType: info.orderType,
            orderTypeLabel: info.orderTypeLabel,
            customerName: info.receiverName || data.customerName || "",
            deliveryAddress: info.orderType === "dat_hang" ? info.address : "",
            contactPhone: info.orderType === "dat_hang" ? info.phone : ""
          });
          return origAdd.call(this, enriched, ...rest);
        }
        return origAdd.call(this, data, ...rest);
      };
      colProto._tuoanhDeliveryHooked = true;
    }
  }

  // Bắt sự kiện bấm nút gửi đơn để kiểm tra thông tin giao hàng trước khi gửi
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const txt = String(btn.textContent || "").toLowerCase();
      if (txt.includes("gửi đơn") || txt.includes("đặt đơn")) {
        validateDeliveryBeforeSubmit(e);
      }
    },
    true
  );

  // Theo dõi thay đổi DOM để tự động chèn UI mỗi khi modal đơn hàng mở ra
  const observer = new MutationObserver(() => {
    ensureOrderModeUI();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureOrderModeUI);
  } else {
    ensureOrderModeUI();
  }
})();

// ============================================================================
// PHẦN 6: CHUYỂN NÚT "GỬI ĐƠN" THÀNH "ĐÃ GỬI ĐƠN VÀ CHỜ THANH TOÁN" KHI MỞ QR
// ============================================================================
(function initQrWaitingPaymentState() {
  const WAITING_BADGE_ID = "tuoanhWaitingPaymentBadge";

  // Tìm khối chứa mã QR / thông tin chuyển khoản đang hiển thị trong modal
  function findQrContainer(root) {
    const scope = root || document.body;
    const candidates = Array.from(scope.querySelectorAll("div, section"));
    return candidates.find((el) => {
      if (el.id === WAITING_BADGE_ID || el.closest(`#${WAITING_BADGE_ID}`)) return false;
      const text = String(el.textContent || "");
      const hasQrText =
        text.includes("Quét mã QR để thanh toán") ||
        text.includes("Tôi đã chuyển khoản") ||
        text.includes("Đã báo chuyển khoản");
      const hasQrImg = Boolean(el.querySelector("img[src*='qr'], img[alt*='QR'], canvas"));
      const style = window.getComputedStyle(el);
      const isVisible =
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        el.offsetHeight > 40;
      return isVisible && (hasQrText || hasQrImg);
    });
  }

  // Tìm nút "Gửi đơn để quán kiểm tra món"
  function findSubmitOrderButton(root) {
    const scope = root || document.body;
    const buttons = Array.from(scope.querySelectorAll("button"));
    return buttons.find((btn) => {
      if (btn.id === "tuoanhThankYouCloseBtn") return false;
      const txt = String(btn.textContent || "").trim().toLowerCase();
      return txt.includes("gửi đơn để quán kiểm tra món") || txt === "gửi đơn";
    });
  }

  // Ẩn nút gửi đơn và hiện dòng "Đã gửi đơn và chờ thanh toán" khi mã QR mở
  function syncQrWaitingPaymentUI() {
    const qrBox = findQrContainer(document.body);
    const submitBtn = findSubmitOrderButton(document.body);
    let waitingBadge = document.getElementById(WAITING_BADGE_ID);

    if (qrBox) {
      if (submitBtn) {
        submitBtn.style.display = "none";
      }

      if (!waitingBadge) {
        waitingBadge = document.createElement("div");
        waitingBadge.id = WAITING_BADGE_ID;
        waitingBadge.style.cssText = [
          "width: 100%",
          "padding: 12px 14px",
          "margin: 10px 0 6px",
          "border-radius: 10px",
          "background: #fff7ed",
          "border: 1.5px solid #fdba74",
          "color: #c2410c",
          "font-size: 14px",
          "font-weight: 700",
          "text-align: center",
          "line-height: 1.45"
        ].join(";");
        waitingBadge.textContent = "Đã gửi đơn và chờ thanh toán";

        if (submitBtn && submitBtn.parentNode) {
          submitBtn.parentNode.insertBefore(waitingBadge, submitBtn.nextSibling);
        } else if (qrBox.parentNode) {
          qrBox.parentNode.insertBefore(waitingBadge, qrBox);
        }
      }

      waitingBadge.style.display = "block";
    } else {
      if (waitingBadge) {
        waitingBadge.style.display = "none";
      }
      if (submitBtn) {
        submitBtn.style.display = "";
      }
    }
  }

  // Theo dõi thay đổi giao diện để cập nhật ngay lập tức khi khung QR xuất hiện hoặc ẩn đi
  const qrObserver = new MutationObserver(() => {
    syncQrWaitingPaymentUI();
  });

  qrObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"]
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncQrWaitingPaymentUI);
  } else {
    syncQrWaitingPaymentUI();
  }
})();