# สมุดบัญชีร่วม เวอร์ชันเว็บไซต์

หน้าเว็บนิ่ง (static) ใช้ Firebase Authentication (Google) และ Cloud Firestore

## ไฟล์
- `index.html` แอปทั้งหมด (ES module, Firebase JS SDK 13.4.0 จาก gstatic)
- `config.js` ค่า firebaseConfig ของโปรเจกต์ (ไม่ใช่รหัสลับ)
- `firestore.rules` กฎความปลอดภัย ต้องวางใน Firebase console > Firestore > Rules แล้วกด Publish
- `manifest.webmanifest`, `app-icon.png/svg`, `khaitun.svg` ไอคอนและการติดตั้งลงหน้าจอมือถือ

## โครงข้อมูล
- `users/{uid}` {name, photo, updatedAt}
- `books/{id}` {name, type, owner, members[], inviteCode, createdAt, joinCode?}
- `books/{id}/tx/{id}` {kind, amount, category, date, note, channel, slipId?, by, createdAt, via?}
- `books/{id}/slips/{id}` {data (JPEG data URL < 900KB), by, createdAt}
- `invites/{code}` {bookId} อ่านได้ทีละรหัส ใช้เข้าร่วมสมุด

## ตั้งค่าครั้งแรก
1. สร้างโปรเจกต์ Firebase เปิด Authentication > Google และสร้าง Firestore (asia-southeast1)
2. วาง firebaseConfig ลงใน `config.js`
3. วาง `firestore.rules` ใน Firestore > Rules แล้ว Publish
4. Authentication > Settings > Authorized domains เพิ่มโดเมนเว็บ (เช่น `ชื่อ.github.io`)
5. อัปโหลดทั้งโฟลเดอร์ขึ้นโฮสต์ static (GitHub Pages)

## ทดสอบแล้ว (2026-12-08, Firebase emulator)
- กฎความปลอดภัย 30 กรณีผ่านทั้งหมด
- สองบัญชี: สร้างสมุด, เข้าร่วมด้วยลิงก์ `?join=รหัส`, จดผ่านแชท, แนบสลิป, เห็นรายการของกันและกันแบบเรียลไทม์, รหัสผิดถูกปฏิเสธ
