/**
 * Words of the "ผลจากรูปหน้าจอ" panel. Kept out of th.ts because every page loads th.ts, while
 * this panel loads only after a picture is given (home page JS budget, Constitution XI).
 */
export const thImageSearch = {
  privacy: "อ่านรูปในเครื่องนี้เท่านั้น ไม่ส่งรูปออกไปที่ไหน",
  title: "ผลจากรูปหน้าจอ",
  preparing: "กำลังเตรียมตัวอ่าน (ครั้งแรกอาจใช้เวลาสักครู่)…",
  reading: (pct: number) => `กำลังอ่านข้อความในรูป… ${pct}%`,
  found: (n: number) => `พบ ${n} หัวข้อที่น่าจะตรงกับหน้าจอนี้`,
  noMatch: "ยังไม่พบหัวข้อที่ตรงกับข้อความในรูป",
  noText: "อ่านข้อความในรูปไม่ได้ — ลองแคปเฉพาะส่วนที่มีข้อความแจ้งเตือน ให้ตัวหนังสือใหญ่และชัด",
  readText: "ข้อความที่อ่านได้",
  useText: "ใช้ข้อความนี้ค้นหา",
  report: "แจ้งทีมพร้อมข้อความนี้",
  open: "ดูวิธีแก้",
  close: "ปิดผลจากรูป",
  errors: {
    notImage: "ไฟล์นี้ไม่ใช่รูปภาพ — ใช้ไฟล์ PNG หรือ JPG",
    failed: "อ่านรูปไม่สำเร็จ ลองใหม่อีกครั้ง หรือพิมพ์ข้อความที่เห็นแทน",
  },
  tip: "ได้ผลดีที่สุดเมื่อแคปเฉพาะกล่องข้อความแจ้งเตือน",
} as const;
