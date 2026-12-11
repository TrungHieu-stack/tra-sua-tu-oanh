const MENU_CATEGORIES = [
  { id: "tra-sua", name: "Trà sữa" },
  { id: "cacao", name: "Cacao" },
  { id: "khoai-mon", name: "Khoai môn" },
  { id: "matcha", name: "Matcha" },
  { id: "tra-trai-cay", name: "Trà trái cây & Các loại trà" },
  { id: "sua-chua", name: "Sữa chua" },
  { id: "soda", name: "Soda" },
  { id: "ca-phe", name: "Cà phê" },
  { id: "nuoc-ep", name: "Nước ép" }
];

function createDrinkSvg(bgColor, cupColor, toppingColor, accentColor) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">
      <rect width="140" height="140" rx="18" fill="${bgColor}"/>
      <circle cx="108" cy="30" r="14" fill="${accentColor}" opacity="0.22"/>
      <circle cx="28" cy="112" r="10" fill="${accentColor}" opacity="0.18"/>
      <path d="M46 48h48l-6 56H52l-6-56z" fill="${cupColor}"/>
      <path d="M48 64h44l-2 18H50l-2-18z" fill="#ffffff" opacity="0.24"/>
      <rect x="42" y="38" width="56" height="11" rx="5.5" fill="${accentColor}"/>
      <path d="M74 38 L86 16" stroke="${accentColor}" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="58" cy="94" r="3.5" fill="${toppingColor}"/>
      <circle cx="70" cy="96" r="3.5" fill="${toppingColor}"/>
      <circle cx="82" cy="93" r="3.5" fill="${toppingColor}"/>
    </svg>
  `.trim();
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

const CATEGORY_ART = {
  "tra-sua": createDrinkSvg("#fff3e6", "#d99b66", "#3b2314", "#c47435"),
  "cacao": createDrinkSvg("#f7efe9", "#5c3317", "#2b1608", "#3e200d"),
  "khoai-mon": createDrinkSvg("#f4eefb", "#9b72cf", "#5a388a", "#7b4fb8"),
  "matcha": createDrinkSvg("#eef8eb", "#7cb342", "#33691e", "#558b2f"),
  "tra-trai-cay": createDrinkSvg("#fff0ec", "#ff6b4a", "#ffd166", "#ee4d2d"),
  "sua-chua": createDrinkSvg("#fff9e6", "#fff1c1", "#ff8fa3", "#f4a261"),
  "soda": createDrinkSvg("#e8f7fc", "#29b6f6", "#e0f7fa", "#0288d1"),
  "ca-phe": createDrinkSvg("#f3ece7", "#4e342e", "#d7ccc8", "#3e2723"),
  "nuoc-ep": createDrinkSvg("#fff8e1", "#ffa726", "#ffe082", "#fb8c00")
};

const MENU_ITEMS = [
  // TRÀ SỮA
  { id: "ts-1", cat: "tra-sua", name: "Trà sữa truyền thống", price: 25000, img: "images/ts-truyen-thong.webp" },
  { id: "ts-2", cat: "tra-sua", name: "Trà sữa khoai môn", price: 25000, img: "images/ts-khoai-mon.png" },
  { id: "ts-3", cat: "tra-sua", name: "Trà sữa Thái xanh", price: 25000, img: "images/ts-thai-xanh.png" },
  { id: "ts-4", cat: "tra-sua", name: "Trà sữa kem trứng", price: 25000, img: "images/ts-kem-trung.png" },
  { id: "ts-5", cat: "tra-sua", name: "Trà sữa full topping", price: 30000, img: "images/ts-full-topping.webp" },

  // CACAO
  { id: "cc-1", cat: "cacao", name: "Cacao latte", price: 22000, img: "images/cc-latte.webp" },
  { id: "cc-2", cat: "cacao", name: "Cacao kem muối", price: 25000, img: "images/cc-kem-muoi.webp" },
  { id: "cc-3", cat: "cacao", name: "Cacao kem trứng", price: 25000, img: "images/cc-kem-trung.webp" },
  { id: "cc-4", cat: "cacao", name: "Cacao kem phô mai", price: 25000, img: "images/cc-kem-pho-mai.webp" },

  // KHOAI MÔN
  { id: "km-1", cat: "khoai-mon", name: "Khoai môn latte", price: 22000, img: "images/km-latte.webp" },
  { id: "km-2", cat: "khoai-mon", name: "Khoai môn kem muối", price: 25000, img: "images/km-kem-muoi.webp" },
  { id: "km-3", cat: "khoai-mon", name: "Khoai môn kem trứng", price: 25000, img: "images/km-kem-trung.webp" },
  { id: "km-4", cat: "khoai-mon", name: "Khoai môn kem phô mai", price: 25000, img: "images/km-kem-pho-mai.webp" },

  // MATCHA
  { id: "mc-1", cat: "matcha", name: "Matcha latte", price: 22000, img: "images/mc-latte.webp" },
  { id: "mc-2", cat: "matcha", name: "Matcha kem muối", price: 25000, img: "images/mc-kem-muoi.webp" },
  { id: "mc-3", cat: "matcha", name: "Matcha kem trứng", price: 25000, img: "images/mc-kem-trung.webp" },
  { id: "mc-4", cat: "matcha", name: "Matcha kem phô mai", price: 25000, img: "images/mc-kem-pho-mai.webp" },

  // TRÀ TRÁI CÂY & CÁC LOẠI TRÀ
  { id: "ttc-1", cat: "tra-trai-cay", name: "Trà đào", price: 20000, img: "images/ttc-dao.webp" },
  { id: "ttc-2", cat: "tra-trai-cay", name: "Trà vải", price: 20000, img: "images/ttc-vai.webp" },
  { id: "ttc-3", cat: "tra-trai-cay", name: "Trà ổi", price: 20000, img: "images/ttc-oi.webp" },
  { id: "ttc-4", cat: "tra-trai-cay", name: "Trà trái cây", price: 25000, img: "images/ttc-trai-cay.webp" },
  { id: "ttc-5", cat: "tra-trai-cay", name: "Trà mãng cầu", price: 25000, img: "images/ttc-mang-cau.webp" },
  { id: "ttc-6", cat: "tra-trai-cay", name: "Trà lài đác thơm", price: 25000, img: "images/ttc-lai-dac-thom.webp" },
  { id: "ttc-7", cat: "tra-trai-cay", name: "Trà xoài chanh dây", price: 25000, img: "images/ttc-xoai-chanh-day.webp" },
  { id: "ttc-8", cat: "tra-trai-cay", name: "Trà dâu", price: 25000, img: "images/ttc-dau.webp" },
  { id: "ttc-9", cat: "tra-trai-cay", name: "Trà mít chanh dây", price: 25000, img: "images/ttc-mit-chanh-day.webp" },
  { id: "ttc-10", cat: "tra-trai-cay", name: "Trà dưa lưới", price: 25000, img: "images/ttc-dua-luoi.webp" },
  { id: "ttc-11", cat: "tra-trai-cay", name: "Trà dừa chanh dây", price: 25000, img: "images/ttc-dua-chanh-day.webp" },

  // SỮA CHUA
  { id: "sc-1", cat: "sua-chua", name: "Sữa chua chanh dây", price: 25000, img: "images/sc-chanh-day.webp" },
  { id: "sc-2", cat: "sua-chua", name: "Sữa chua việt quất", price: 25000, img: "images/sc-viet-quat.webp" },
  { id: "sc-3", cat: "sua-chua", name: "Sữa chua dâu", price: 25000, img: "images/sc-dau.webp" },
  { id: "sc-4", cat: "sua-chua", name: "Sữa chua xoài", price: 25000, img: "images/sc-xoai.webp" },
  { id: "sc-5", cat: "sua-chua", name: "Sữa chua dưa lưới", price: 25000, img: "images/sc-dua-luoi.webp" },
  { id: "sc-6", cat: "sua-chua", name: "Sữa chua đào", price: 25000, img: "images/sc-dao.webp" },
  { id: "sc-7", cat: "sua-chua", name: "Sữa chua hạt đác", price: 25000, img: "images/sc-hat-dac.webp" },

  // SODA
  { id: "sd-1", cat: "soda", name: "Soda việt quất", price: 20000, img: "images/sd-viet-quat.webp" },
  { id: "sd-2", cat: "soda", name: "Soda blue", price: 20000, img: "images/sd-blue.webp" },
  { id: "sd-3", cat: "soda", name: "Soda ổi", price: 20000, img: "images/sd-oi.webp" },
  { id: "sd-4", cat: "soda", name: "Soda dâu", price: 20000, img: "images/sd-dau.webp" },

  // CÀ PHÊ
  { id: "cp-1", cat: "ca-phe", name: "Cà phê đen", price: 12000, img: "images/cp-den.webp" },
  { id: "cp-2", cat: "ca-phe", name: "Cà phê sữa", price: 15000, img: "images/cp-sua.webp" },
  { id: "cp-3", cat: "ca-phe", name: "Cà phê kem muối", price: 20000, img: "images/cp-kem-muoi.webp" },
  { id: "cp-4", cat: "ca-phe", name: "Cà phê sữa tươi kem muối", price: 25000, img: "images/cp-sua-tuoi-kem-muoi.webp" },

  // NƯỚC ÉP
  { id: "ne-1", cat: "nuoc-ep", name: "Nước ép thơm", price: 20000, img: "images/ne-thom.png" },
  { id: "ne-2", cat: "nuoc-ep", name: "Nước ép dưa hấu", price: 20000, img: "images/ne-dua-hau.webp" },
  { id: "ne-3", cat: "nuoc-ep", name: "Nước ép ổi", price: 20000, img: "images/ne-oi.webp" },
  { id: "ne-4", cat: "nuoc-ep", name: "Nước ép cà rốt", price: 25000, img: "images/ne-ca-rot.webp" },
  { id: "ne-5", cat: "nuoc-ep", name: "Mix 2 vị lại tự chọn", price: 25000, img: "images/ne-mix-2-vi.webp" }
];