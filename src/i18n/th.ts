import type { Dictionary } from './en.ts'

/** Thai UI text. App-style Thai: short, friendly, no formal-document phrasing. */
export const th: Dictionary = {
  'app.name': 'Vocab SRS',

  'common.loading': 'กำลังโหลด…',
  'common.retry': 'ลองอีกครั้ง',

  'nav.main': 'เมนูหลัก',
  'nav.home': 'หน้าหลัก',
  'nav.browse': 'คลังคำ',
  'nav.stats': 'สถิติ',
  'nav.settings': 'ตั้งค่า',

  'gate.errorTitle': 'บันทึกความคืบหน้าที่นี่ไม่ได้',
  'gate.errorBody':
    'Vocab SRS เก็บความคืบหน้าการเรียนไว้ในที่เก็บข้อมูลของเบราว์เซอร์ (IndexedDB) แต่ตอนนี้ใช้งานไม่ได้ ซึ่งอาจเกิดขึ้นในโหมดส่วนตัวของบางเบราว์เซอร์',
  'gate.errorHint': 'ลองเปิดในหน้าต่างปกติ (ไม่ใช่โหมดส่วนตัว) หรือเปลี่ยนไปใช้เบราว์เซอร์อื่นดูนะ',
  'gate.errorDetails': 'รายละเอียด: {message}',

  'home.today': 'วันนี้',
  'home.today.newLeft': 'คำใหม่ที่เหลือ',
  'home.today.reviewsDue': 'ต้องทบทวน',
  'home.today.studied': 'เรียนไปแล้ว',
  'home.today.shared':
    'โควตารายวันใช้ร่วมกันทุกสำรับ ตัวเลขในแต่ละสำรับคือจำนวนที่สำรับนั้นให้เรียนได้วันนี้ จึงเอามารวมกันไม่ได้นะ',
  'home.decks': 'สำรับคำ',
  'home.customDecks': 'สำรับของฉัน',
  'home.loadErrorTitle': 'โหลดรายการคำศัพท์ไม่สำเร็จ',
  'home.stat.total': 'ทั้งหมด',
  'home.stat.new': 'คำใหม่',
  'home.stat.learning': 'กำลังเรียน',
  'home.stat.review': 'ทบทวน',
  'home.awaitingOne': 'รอแปลอีก {count} คำ',
  'home.awaiting': 'รอแปลอีก {count} คำ',
  'home.loadTranslationsErrorTitle': 'โหลดคำแปลไม่สำเร็จ',
  'home.study': 'เริ่มเรียน',
  'home.studyDeck': 'เริ่มเรียน {deck}',

  'notFound.title': 'ไม่พบหน้านี้',
  'notFound.back': 'กลับหน้าหลัก',

  'placeholder.comingSoon': 'เร็ว ๆ นี้ใน Phase {phase} ตอนนี้เป็นหน้าชั่วคราวไปก่อน',
  'review.title': 'ทบทวน',
  'review.deck': 'สำรับ:',
  'browse.title': 'คลังคำ',
  'stats.title': 'สถิติ',
  'settings.title': 'ตั้งค่า',
}
