// DachaLux narxlar jadvali — Google Apps Script
// Har 5 daqiqada Mini App'dagi faol dachalarni tekshiradi va jadvalda yo'q dachani oxiriga qo'shadi.
// Bor qatorlarga tegmaydi. Birinchi marta "ornatish" funksiyasini bir marta ishga tushiring.

var API = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list";

function dachaQoshish() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var res = UrlFetchApp.fetch(API, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return;
  var items = (JSON.parse(res.getContentText()).items || []).slice().sort(function (a, b) { return a.id - b.id; });
  var last = sh.getLastRow();
  var bor = {};
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) {
      var id = Number(String(r[0]).replace(/\D/g, ""));
      if (id) bor[id] = true;
    });
  }
  var yangi = items.filter(function (e) { return !bor[e.id]; }).map(function (e) {
    var sorov = !e.dam_kelishuv && e.narx_ish_kuni == null && e.narx_dam_olish == null;
    var sana = "";
    if (e.narx_muddati) { var p = e.narx_muddati.split("-"); sana = p[2] + "." + p[1] + "." + p[0]; }
    return [e.id, e.nomi || "", e.hudud || "", sorov ? "so'rov" : (e.narx_ish_kuni == null ? "" : e.narx_ish_kuni),
      e.dam_kelishuv ? "kelishuv" : (e.narx_dam_olish == null ? "" : e.narx_dam_olish), sana];
  });
  if (yangi.length) sh.getRange(Math.max(last, 1) + 1, 1, yangi.length, 6).setValues(yangi);
}

function ornatish() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "dachaQoshish") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("dachaQoshish").timeBased().everyMinutes(5).create();
  dachaQoshish();
}
