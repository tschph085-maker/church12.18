const LOG_TAB = '遊戲紀錄';
const HEADERS = ['紀錄識別碼', '提交時間', '模式', '房間代碼', '組別', '暱稱', '角色', '輪次', '證據卡', '選擇與推論'];

function doPost(event) {
  const reply = value => ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
  let lock;
  try {
    const body = JSON.parse(event.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty('SHEETS_SYNC_SECRET');
    if (!expected || body.secret !== expected || !/^[-\w:]{1,150}$/.test(body.key) ||
        !Number.isSafeInteger(body.timestamp) || ![1,2,3].includes(body.round) ||
        !Array.isArray(body.evidence)) return reply({ok:false});
    lock = LockService.getScriptLock();
    lock.waitLock(10000);
    const book = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'));
    const sheet = book.getSheetByName(LOG_TAB) || book.insertSheet(LOG_TAB);
    if (!sheet.getLastRow()) {
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
    }
    const last = sheet.getLastRow();
    const row = last > 1 && sheet.getRange(2,1,last-1,1).createTextFinder(body.key)
      .matchEntireCell(true).findNext();
    const at = row ? row.getRow() : last + 1;
    const previous = row && sheet.getRange(at,2).getValue();
    if (previous instanceof Date && previous.getTime() > body.timestamp) return reply({ok:true});
    const safe = value => {
      const text = String(value == null ? '' : value);
      return /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
    };
    sheet.getRange(at,1,1,HEADERS.length).setValues([[
      body.key,new Date(body.timestamp),safe(body.mode),safe(body.code),safe(body.group),
      safe(body.nickname),safe(body.role),body.round,safe(body.evidence.join('、')),safe(body.choice)
    ]]);
    SpreadsheetApp.flush();
    return reply({ok:true});
  } catch (error) {
    return reply({ok:false});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
