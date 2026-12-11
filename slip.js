// อ่านสลิปโอนเงินในเครื่อง ด้วย Tesseract.js (OCR ภาษาไทย) ไม่ส่งรูปออกไปไหน
const BASE = new URL("./ocr/", import.meta.url).href;
let workerP = null;

async function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      const T = await import(BASE + "tesseract.esm.min.js");
      const createWorker = T.createWorker || T.default?.createWorker;
      const w = await createWorker("tha", 1, {
        workerPath: BASE + "worker.min.js",
        corePath: BASE,
        langPath: BASE + "lang",
        gzip: true,
        workerBlobURL: false,
      });
      await w.setParameters({ preserve_interword_spaces: "1" });
      return w;
    })().catch(e => { workerP = null; throw e; });
  }
  return workerP;
}

// ทำรูปให้อ่านง่าย: ขาวดำ ยืดคอนทราสต์ ทำตัวอักษรสีเทาให้เข้มขึ้น
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  let w = bmp.width, h = bmp.height;
  const k = w < 900 ? 900 / w : w > 1800 ? 1800 / w : 1;
  w = Math.round(w * k); h = Math.round(h * k);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data, hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = v; hist[v]++; }
  const n = w * h; let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } }
  acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.05) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    let t = (d[i] - lo) / span; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const v = Math.round(255 * Math.pow(t, 2.2)); d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export async function ocrSlip(file, onStage) {
  onStage && onStage("load");
  const w = await getWorker();
  onStage && onStage("read");
  const canvas = await prepare(file);
  const { data } = await w.recognize(canvas);
  return data.text || "";
}

const TH_DIGITS = "๐๑๒๓๔๕๖๗๘๙";
const MONTHS = [
  [1, /ม\.?\s?ค\.?|มกรา|jan/i], [2, /ก\.?\s?พ\.?|กุมภา|feb/i], [3, /มี\.?\s?ค\.?|มีนา|mar/i], [4, /เม\.?\s?ย\.?|เมษา|apr/i],
  [5, /พ\.?\s?ค\.?|พฤษภา|may/i], [6, /มิ\.?\s?ย\.?|มิถุนา|jun/i], [7, /ก\.?\s?ค\.?|กรกฎา|jul/i], [8, /ส\.?\s?ค\.?|สิงหา|aug/i],
  [9, /ก\.?\s?ย\.?|กันยา|sep/i], [10, /ต\.?\s?ค\.?|ตุลา|oct/i], [11, /พ\.?\s?ย\.?|พฤศจิกา|nov/i], [12, /ธ\.?\s?ค\.?|ธันวา|dec/i],
];
const BANKS = [
  ["กสิกรไทย", /กสิกร|kasikorn|k\s?plus|kbank/i], ["ไทยพาณิชย์", /ไทยพาณิชย์|\bscb\b/i], ["กรุงเทพ", /กรุงเทพ|bangkok bank|bualuang/i],
  ["กรุงไทย", /กรุงไทย|krungthai|\bktb\b/i], ["กรุงศรี", /กรุงศรี|krungsri|\bbay\b/i], ["ttb", /ทีทีบี|ttb|ทหารไทย/i],
  ["ออมสิน", /ออมสิน|\bgsb\b|mymo/i], ["ธ.ก.ส.", /ธ\.\s?ก\.\s?ส|baac/i], ["ยูโอบี", /ยูโอบี|\buob\b/i],
  ["ซีไอเอ็มบี", /ซีไอเอ็มบี|cimb/i], ["เกียรตินาคินภัทร", /เกียรตินาคิน|kkp/i], ["แลนด์ แอนด์ เฮ้าส์", /แลนด์ แอนด์ เฮ้าส์|lh bank/i],
  ["TrueMoney", /truemoney|ทรูมันนี่/i],
];
const NAME = /^(นาย|นาง|น\.ส\.|นางสาว|ด\.ช\.|ด\.ญ\.|mr\.?|mrs\.?|ms\.?|miss|บจก|บริษัท|บมจ|หจก|ร้าน|คุณ)/i;

function norm(t) {
  return String(t || "")
    .replace(/[๐-๙]/g, c => String(TH_DIGITS.indexOf(c)))
    .replace(/ํา/g, "ำ") // ํา -> ำ
    .replace(/\t/g, "  ").replace(/ {3,}/g, "  ");
}

function money(line) {
  const out = [];
  const re = /(\d{1,3}(?:\s?,\s?\d{3})+|\d+)\s?\.\s?(\d{2})(?!\d)/g;
  let m;
  while ((m = re.exec(line))) {
    const v = parseFloat(m[1].replace(/[\s,]/g, "") + "." + m[2]);
    if (v > 0 && v < 1e8) out.push(v);
  }
  return out;
}

export function parseSlip(raw) {
  const text = norm(raw);
  const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
  const r = { amount: 0, date: "", time: "", to: "", from: "", memo: "", channel: "", ref: "" };

  // ยอดเงิน: บรรทัดที่มีคำว่า จำนวน/ยอด ก่อน แล้วค่อยเลือกตัวเลขเงินที่ใหญ่ที่สุดที่ไม่ใช่ค่าธรรมเนียมหรือยอดคงเหลือ
  const skip = /ธรรมเนียม|fee|คงเหลือ|balance|ส่วนลด|discount/i;
  for (const l of lines) {
    if (skip.test(l)) continue;
    if (/จำนวน|ยอด|amount|total|รวม/i.test(l)) { const v = money(l); if (v.length) { r.amount = v[v.length - 1]; break; } }
  }
  if (!r.amount) {
    let best = 0;
    for (const l of lines) {
      if (skip.test(l) || /\d{9,}/.test(l.replace(/[\s-]/g, "").replace(/\.\d{2}\b/, ""))) continue;
      for (const v of money(l)) {
        const withBaht = /บาท|thb|฿/i.test(l);
        if (v > best || (withBaht && v === best)) best = v;
      }
    }
    r.amount = best;
  }

  // วันที่และเวลา
  for (const l of lines) {
    const tm = l.match(/(\d{1,2})\s?[:.]\s?(\d{2})(?:\s?[:.]\s?\d{2})?\s?(?:น\.?|am|pm)?/i);
    const dm = l.match(/(\d{1,2})\s*([ก-๙a-z.\s]{2,12}?)\s*(\d{4}|\d{2})(?!\d)/i);
    if (dm) {
      const mon = MONTHS.find(([, re]) => re.test(dm[2]));
      if (mon) {
        let y = parseInt(dm[3], 10);
        if (y < 100) y += 2500;
        if (y > 2400) y -= 543;
        const d = parseInt(dm[1], 10);
        if (d >= 1 && d <= 31 && y > 2000 && y < 2100) {
          r.date = `${y}-${String(mon[0]).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          if (tm && tm.index > dm.index) r.time = tm[1].padStart(2, "0") + ":" + tm[2];
          break;
        }
      }
    }
    const nd = l.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
    if (nd) {
      let y = parseInt(nd[3], 10); if (y < 100) y += y > 50 ? 2500 : 2000; if (y > 2400) y -= 543;
      const mo = parseInt(nd[2], 10), d = parseInt(nd[1], 10);
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) { r.date = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; break; }
    }
  }

  // ผู้รับ: บรรทัดหลังคำว่า ไปยัง/ถึง หรือชื่อคนที่สอง
  const cleanName = s => s.replace(/^(ไปยัง|ถึง|to|ผู้รับ|จาก|from)\s*:?\s*/i, "").replace(/\s{2,}.*/, "").trim();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^(ไปยัง|ถึง|to\b|ผู้รับ)/i.test(l)) {
      const same = cleanName(l);
      r.to = /[ก-๙a-z0-9]/i.test(same) ? same : (lines[i + 1] || "");
      break;
    }
  }
  const names = lines.filter(l => NAME.test(l.replace(/^(ไปยัง|ถึง|to|จาก|from)\s*:?\s*/i, "")));
  if (!r.to && names.length >= 2) r.to = cleanName(names[1]);
  else if (!r.to && names.length === 1 && !/^(จาก|from)/i.test(names[0])) r.to = "";
  if (!r.to) {
    // สลิปที่ไม่มีคำนำหน้าชื่อ: ใช้บรรทัดก่อนหน้า "พร้อมเพย์" หรือเลขบัญชีชุดที่สอง
    const acct = lines.map((l, i) => [l, i]).filter(([l]) => /[x×*]{2,}|\d{3}-\d/i.test(l));
    if (acct.length >= 2) { const i = acct[1][1]; let j = i - 1; while (j > 0 && /พร้อมเพย์|promptpay|ธ\.|bank|ธนาคาร/i.test(lines[j])) j--; r.to = lines[j] || ""; }
  }
  r.from = names[0] ? cleanName(names[0]) : "";
  r.to = r.to.replace(/\s+/g, " ").slice(0, 60);

  // บันทึกช่วยจำ
  for (const l of lines) {
    const m = l.match(/(?:บันทึกช่วยจำ|บันทึก|หมายเหตุ|memo|note)\s*:?\s*(.+)/i);
    if (m) { r.memo = m[1].replace(/\s{2,}.*/, "").replace(/[^ก-๙a-z0-9 ./()-]/gi, "").trim().slice(0, 80); if (r.memo.length < 2) r.memo = ""; break; }
  }

  // ธนาคารต้นทาง: ธนาคารแรกที่เจอในสลิป
  let pos = Infinity;
  for (const [name, re] of BANKS) { const m = text.match(re); if (m && m.index < pos) { pos = m.index; r.channel = name; } }

  // เลขอ้างอิง ใช้กันจดสลิปซ้ำ
  for (const l of lines) {
    if (/เลขที่|อ้างอิง|ref|transaction/i.test(l)) { const m = l.replace(/\s/g, "").match(/[A-Z0-9]{10,}/i); if (m) { r.ref = m[0].toUpperCase(); break; } }
  }
  return r;
}
