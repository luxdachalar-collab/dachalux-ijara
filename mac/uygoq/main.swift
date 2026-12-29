// DachaLux "Uyg'oq": qopqoq yopiq bo'lsa ham Mac'ni uxlatmaydigan kichik menyu dasturi.
// Qopqoq yopiqda faqat tizimning "pmset disablesleep" sozlamasi ishlaydi, unga ruxsat bir marta Mac paroli bilan beriladi.
// Dastur yopilsa, qotib qolsa yoki Mac o'chib yonsa, qorovul (root, har daqiqada) uxlashni odatiy holatga qaytaradi.
// Yig'ish: mac/uygoq/yig.sh
import AppKit
import IOKit.ps

let NOM = "uz.dachalux.uygoq"
let UY = NSHomeDirectory() + "/Library/Application Support/DachaLux-Uygoq"
let YURAK = UY + "/yurak" // yoqiq paytda har 15 soniyada yangilanadi, qorovul shunga qaraydi
let QOROVUL = "/Library/Application Support/DachaLux-Uygoq/qorovul.sh"
let SUDOERS = "/etc/sudoers.d/dachalux-uygoq"

// ----- Qaror (tizimga tegmaydi, --sinov shu yerni tekshiradi) -----
enum Rejim: Equatable { case ochiq, cheksiz, gacha(Date), video(Date) } // video: yuklab bo'linguncha, ko'pi bilan shu vaqtgacha
enum Himoya { case batareya, issiq }
enum Issiqlik: Int { case normal, issiq, xavfli }
struct Muhit { var tokda: Bool; var foiz: Int?; var issiqlik: Issiqlik }

struct Mantiq {
    static let engKam = 20, issiqKut = 120.0, sovish = 600.0
    var rejim = Rejim.ochiq
    var himoya: Himoya?
    var issiqdan: Date?, sovuqdan: Date?

    mutating func tanla(_ r: Rejim) { self = Mantiq(); rejim = r }

    /// Mac hozir uyg'oq turishi kerakmi. Himoya sababi yo'qolsa (tok ulansa, sovisa), tanlangan rejim o'zi davom etadi.
    mutating func qadam(_ m: Muhit, _ hozir: Date) -> Bool {
        switch rejim {
        case .gacha(let t), .video(let t): if hozir >= t { tanla(.ochiq) }
        default: break
        }
        if rejim == .ochiq { return false }
        if m.issiqlik == .normal { issiqdan = nil; sovuqdan = sovuqdan ?? hozir } else { sovuqdan = nil; issiqdan = issiqdan ?? hozir }
        if himoya == .batareya, m.tokda { himoya = nil }
        if himoya == .issiq, let s = sovuqdan, hozir.timeIntervalSince(s) >= Mantiq.sovish { himoya = nil }
        if himoya == nil {
            if m.issiqlik == .xavfli || (issiqdan.map { hozir.timeIntervalSince($0) >= Mantiq.issiqKut } ?? false) { himoya = .issiq }
            else if !m.tokda, let f = m.foiz, f < Mantiq.engKam { himoya = .batareya }
        }
        return himoya == nil
    }
}

/// Har kuni 20:00 da Mac o'zi uyg'onadi (pmset repeat). Zaryadda bo'lsa va rejim o'chiq bo'lsa, videolar yuklanguncha uyg'oq turadi.
/// Zaryadsiz emas: Mac sumkada bo'lishi mumkin.
let UYGONISH = 20
func kunlikVaqti(_ hozir: Date, _ oxirgi: String, _ m: Muhit, _ r: Rejim, _ kal: Calendar = .current) -> String? {
    let k = kal.dateComponents([.year, .month, .day, .hour, .minute], from: hozir)
    let kun = "\(k.year!)-\(k.month!)-\(k.day!)"
    return k.hour == UYGONISH && k.minute! < 15 && kun != oxirgi && m.tokda && r == .ochiq ? kun : nil
}

func sinov() {
    var son = 0
    func t(_ ok: Bool, _ nom: String) { son += 1; if !ok { print("XATO: \(nom)"); exit(1) } }
    let t0 = Date(timeIntervalSince1970: 1_000_000), s = { (x: Double) in t0.addingTimeInterval(x) }
    let tok = Muhit(tokda: true, foiz: 80, issiqlik: .normal), bat = Muhit(tokda: false, foiz: 50, issiqlik: .normal)
    var m = Mantiq()
    t(!m.qadam(tok, t0), "boshida o'chiq")
    m.tanla(.cheksiz)
    t(m.qadam(tok, t0) && m.qadam(bat, s(1e7)), "cheksiz: tokda ham, batareyada ham")
    var past = bat; past.foiz = 20
    t(m.qadam(past, t0), "20% hali yetarli")
    past.foiz = 19
    t(!m.qadam(past, t0) && m.himoya == .batareya && m.rejim == .cheksiz, "19% himoya")
    t(!m.qadam(bat, t0), "foiz sakrasa ham tok ulanmaguncha kutadi")
    past.tokda = true
    t(m.qadam(past, t0), "tok ulandi: davom etadi")
    var issiq = tok; issiq.issiqlik = .issiq
    t(m.qadam(issiq, s(0)) && m.qadam(issiq, s(100)), "qisqa issiqlik mumkin")
    t(!m.qadam(issiq, s(130)) && m.himoya == .issiq, "2 daqiqa issiq: himoya")
    t(!m.qadam(tok, s(140)) && !m.qadam(tok, s(700)) && m.qadam(tok, s(741)), "10 daqiqa sovigach davom")
    issiq.issiqlik = .xavfli
    t(!m.qadam(issiq, s(800)), "xavfli issiqlik darrov")
    m.tanla(.gacha(s(3600)))
    t(m.qadam(tok, s(3599)) && !m.qadam(tok, s(3600)) && m.rejim == .ochiq, "vaqt tugadi")
    m.tanla(.video(s(3600)))
    t(m.qadam(tok, s(10)) && !m.qadam(tok, s(3600)), "video rejimi abadiy qolmaydi")
    var kal = Calendar(identifier: .gregorian)
    kal.timeZone = TimeZone(identifier: "Asia/Tashkent")!
    let kech = Date(timeIntervalSince1970: 1_798_556_700) // 2026-12-29 20:05 Toshkent
    t(kunlikVaqti(kech, "", tok, .ochiq, kal) == "2026-12-29", "20:05 da boshlanadi")
    t(kunlikVaqti(kech, "2026-12-29", tok, .ochiq, kal) == nil && kunlikVaqti(kech, "", bat, .ochiq, kal) == nil
        && kunlikVaqti(kech, "", tok, .cheksiz, kal) == nil && kunlikVaqti(kech.addingTimeInterval(900), "", tok, .ochiq, kal) == nil, "20:00 shartlari")
    print("\(son) ta tekshiruv o'tdi")
}

// ----- Tizim -----
@discardableResult
func ishga(_ yol: String, _ arg: [String]) -> (kod: Int32, matn: String) {
    let p = Process(), chiq = Pipe()
    p.executableURL = URL(fileURLWithPath: yol)
    p.arguments = arg
    p.standardOutput = chiq
    p.standardError = FileHandle.nullDevice
    p.standardInput = FileHandle.nullDevice
    do { try p.run() } catch { return (-1, "") }
    let d = chiq.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()
    return (p.terminationStatus, String(decoding: d, as: UTF8.self))
}

func uxlashYopiq() -> Bool {
    ishga("/usr/bin/pmset", ["-g"]).matn.range(of: #"SleepDisabled\s+1"#, options: .regularExpression) != nil
}
func uxlashniYop(_ ha: Bool) -> Bool {
    ishga("/usr/bin/sudo", ["-n", "/usr/bin/pmset", "-a", "disablesleep", ha ? "1" : "0"]).kod == 0
}

func muhit() -> Muhit {
    var m = Muhit(tokda: true, foiz: nil, issiqlik: .normal)
    if let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue() {
        m.tokda = (IOPSGetProvidingPowerSourceType(info)?.takeUnretainedValue() as String?) != kIOPSBatteryPowerValue
        for x in (IOPSCopyPowerSourcesList(info)?.takeRetainedValue() as? [CFTypeRef]) ?? [] {
            guard let d = IOPSGetPowerSourceDescription(info, x)?.takeUnretainedValue() as? [String: Any],
                  d[kIOPSTypeKey] as? String == kIOPSInternalBatteryType,
                  let bor = d[kIOPSCurrentCapacityKey] as? Int, let max = d[kIOPSMaxCapacityKey] as? Int, max > 0 else { continue }
            m.foiz = bor * 100 / max
        }
    }
    switch ProcessInfo.processInfo.thermalState {
    case .critical: m.issiqlik = .xavfli
    case .serious: m.issiqlik = .issiq
    default: break
    }
    return m
}

func qopqoqYopiq() -> Bool {
    let s = IOServiceGetMatchingService(kIOMasterPortDefault, IOServiceMatching("IOPMrootDomain"))
    guard s != 0 else { return false }
    defer { IOObjectRelease(s) }
    return IORegistryEntryCreateCFProperty(s, "AppleClamshellState" as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? Bool ?? false
}
func tashqiEkranBor() -> Bool {
    var ids = [CGDirectDisplayID](repeating: 0, count: 16), n: UInt32 = 0
    CGGetOnlineDisplayList(16, &ids, &n)
    return ids.prefix(Int(n)).contains { CGDisplayIsBuiltin($0) == 0 }
}

// ----- Ruxsat: bir marta, Mac'ning o'z parol oynasi orqali (parol dasturga ko'rinmaydi) -----
let QOROVUL_MATNI = """
#!/bin/bash
# DachaLux Uyg'oq qorovuli: dastur ishlamay qolgan yoki batareya juda kam bo'lsa, uxlashni odatiy holatga qaytaradi. Ruxsat 2-versiya
PATH=/usr/bin:/bin:/usr/sbin:/sbin
pmset -g | grep -Eq 'SleepDisabled[[:space:]]+1' || exit 0
yosh=$(( $(date +%s) - $(stat -f %m "$1" 2>/dev/null || echo 0) ))
if [ "$yosh" -gt 180 ]; then pmset -a disablesleep 0; exit 0; fi
b="$(pmset -g batt)"
f="$(printf '%s' "$b" | grep -Eo '[0-9]+%' | head -1 | tr -d '%')"
case "$b" in *"'Battery Power'"*) if [ -n "$f" ] && [ "$f" -lt 15 ]; then pmset -a disablesleep 0; pmset sleepnow; fi ;; esac
exit 0

"""
func ornatishSkripti() -> String {
    let yurak = YURAK.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
    return """
    set -e
    umask 022
    D='/Library/Application Support/DachaLux-Uygoq'
    P=/Library/LaunchDaemons/\(NOM)-qorovul.plist
    rm -rf "$D"
    mkdir "$D"
    cat > "$D/qorovul.sh" <<'QOROVUL'
    \(QOROVUL_MATNI)QOROVUL
    cat > "$P" <<'PLIST'
    <?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
    <plist version="1.0"><dict>
      <key>Label</key><string>\(NOM)-qorovul</string>
      <key>ProgramArguments</key><array><string>/bin/bash</string><string>\(QOROVUL)</string><string>\(yurak)</string></array>
      <key>StartInterval</key><integer>60</integer>
      <key>RunAtLoad</key><true/>
    </dict></plist>
    PLIST
    cat > "$D/ruxsat" <<'RUXSAT'
    #\(getuid()) ALL=(root) NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a disablesleep 1, /sbin/shutdown -h now
    RUXSAT
    chown -R root:wheel "$D" "$P"
    chmod 755 "$D/qorovul.sh"
    chmod 644 "$P"
    chmod 440 "$D/ruxsat"
    /usr/sbin/visudo -cf "$D/ruxsat" >/dev/null
    mkdir -p /etc/sudoers.d
    mv -f "$D/ruxsat" \(SUDOERS)
    /bin/launchctl bootout system/\(NOM)-qorovul 2>/dev/null || true
    /bin/launchctl bootstrap system "$P"
    /usr/bin/pmset repeat wakeorpoweron MTWRFSU \(UYGONISH):00:00

    """
}
/// "sudo -l <buyruq>" admin uchun parolsiz ruxsat bo'lmasa ham 0 qaytaradi, shuning uchun ro'yxatdagi o'z qatorimiz qidiriladi.
/// Ruxsat o'zgarsa, qorovul matnidagi versiyani oshiring: dastur parolni qayta so'raydi.
func ruxsatBor() -> Bool {
    guard (try? String(contentsOfFile: QOROVUL, encoding: .utf8)) == QOROVUL_MATNI else { return false }
    let l = ishga("/usr/bin/sudo", ["-n", "-l"]).matn.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    return l.contains("NOPASSWD: /usr/bin/pmset -a disablesleep 0, /usr/bin/pmset -a disablesleep 1, /sbin/shutdown -h now")
}
func ruxsatSora() -> Bool {
    let s = ornatishSkripti().replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
    var xato: NSDictionary?
    NSAppleScript(source: "do shell script \"\(s)\" with prompt \"Qopqoq yopiqda ham uxlamaslik uchun Mac parolingiz bir marta kerak.\" with administrator privileges")?
        .executeAndReturnError(&xato)
    if let x = xato { NSLog("ruxsat: %@", "\(x[NSAppleScript.errorNumber] ?? "")") }
    return ruxsatBor()
}

/// Mac yonganda dastur o'zi ochilsin, kutilmaganda yopilsa qayta ishga tushsin.
func ozOzidanOchilsin() {
    let papka = NSHomeDirectory() + "/Library/LaunchAgents"
    let d: [String: Any] = ["Label": NOM, "ProgramArguments": [Bundle.main.executablePath ?? ""], "RunAtLoad": true,
                            "KeepAlive": ["SuccessfulExit": false], "ProcessType": "Interactive"]
    try? FileManager.default.createDirectory(atPath: papka, withIntermediateDirectories: true)
    try? PropertyListSerialization.data(fromPropertyList: d, format: .xml, options: 0).write(to: URL(fileURLWithPath: "\(papka)/\(NOM).plist"))
}

// ----- Telegram bot bilan aloqa (/mac): holatni yuboradi, buyruqni oladi. Kalit video dasturiniki, jurnalga yozilmaydi -----
let BOT = URL(string: ProcessInfo.processInfo.environment["UYGOQ_BOT"] ?? "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?machol")!
func macKaliti() -> String? {
    (try? String(contentsOfFile: NSHomeDirectory() + "/Library/Application Support/DachaLux/kalit", encoding: .utf8))?
        .trimmingCharacters(in: .whitespacesAndNewlines)
}
func videoDasturiBand() -> Bool { ishga("/usr/bin/pgrep", ["-f", "joylovchi.py"]).kod == 0 }

// ----- Menyu -----
final class Dastur: NSObject, NSApplicationDelegate, NSMenuDelegate {
    var mantiq = Mantiq(), m = muhit()
    var yoniq = false, xato = false
    let belgi = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    let menyu = NSMenu()
    var faollik: NSObjectProtocol?, signallar: [DispatchSourceSignal] = []
    let xotira = UserDefaults.standard

    func applicationDidFinishLaunching(_ n: Notification) {
        try? FileManager.default.createDirectory(atPath: UY, withIntermediateDirectories: true)
        ozOzidanOchilsin()
        switch xotira.string(forKey: "rejim") {
        case "cheksiz": mantiq.tanla(.cheksiz)
        case "gacha": mantiq.tanla(.gacha(Date(timeIntervalSince1970: xotira.double(forKey: "gacha"))))
        case "video": mantiq.tanla(.video(Date(timeIntervalSince1970: xotira.double(forKey: "gacha"))))
        default: break
        }
        menyu.delegate = self
        belgi.menu = menyu
        for s in [SIGTERM, SIGINT] {
            signal(s, SIG_IGN)
            let x = DispatchSource.makeSignalSource(signal: s, queue: .main)
            x.setEventHandler { NSApp.terminate(nil) }
            x.resume()
            signallar.append(x)
        }
        let t = Timer(timeInterval: 15, repeats: true) { [weak self] _ in self?.yangila() }
        RunLoop.main.add(t, forMode: .common) // menyu ochiq turganda ham ishlasin
        let a = Timer(timeInterval: 30, repeats: true) { [weak self] _ in self?.aloqa() }
        RunLoop.main.add(a, forMode: .common)
        // Zaryad ulanganda yoki uzilganda kutmasdan tekshiradi
        if let manba = IOPSNotificationCreateRunLoopSource({ _ in (NSApp.delegate as? Dastur)?.yangila() }, nil)?.takeRetainedValue() {
            CFRunLoopAddSource(CFRunLoopGetMain(), manba, .commonModes)
        }
        yangila()
        if !ruxsatBor() { ruxsatOynasi() }
    }

    // Chiqishda (Mac o'chayotganda ham) uxlash odatiy holatga qaytadi; tanlangan rejim eslab qolinadi
    func applicationWillTerminate(_ n: Notification) { qoy(false) }

    func yangila() {
        m = muhit()
        if let kun = kunlikVaqti(Date(), xotira.string(forKey: "kunlik") ?? "", m, mantiq.rejim) {
            xotira.set(kun, forKey: "kunlik")
            mantiq.tanla(videoRejimi())
        }
        qoy(mantiq.qadam(m, Date()))
        saqla()
        chiz()
    }

    func qoy(_ kerak: Bool) {
        if kerak { FileManager.default.createFile(atPath: YURAK, contents: nil) }
        let edi = uxlashYopiq()
        if edi != kerak { _ = uxlashniYop(kerak) }
        yoniq = edi == kerak ? edi : uxlashYopiq()
        xato = yoniq != kerak
        if !kerak { try? FileManager.default.removeItem(atPath: YURAK) }
        if kerak, faollik == nil {
            faollik = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleSystemSleepDisabled], reason: "Uyg'oq tur")
        } else if !kerak, let f = faollik {
            ProcessInfo.processInfo.endActivity(f)
            faollik = nil
        }
        // Qopqoq allaqachon yopiq bo'lsa, Mac buni qayta tekshirmasligi mumkin: o'zimiz uxlatamiz
        if edi, !yoniq, qopqoqYopiq(), !tashqiEkranBor() { ishga("/usr/bin/pmset", ["sleepnow"]) }
    }

    func saqla() {
        switch mantiq.rejim {
        case .ochiq: xotira.set("ochiq", forKey: "rejim")
        case .cheksiz: xotira.set("cheksiz", forKey: "rejim")
        case .gacha(let t): xotira.set("gacha", forKey: "rejim"); xotira.set(t.timeIntervalSince1970, forKey: "gacha")
        case .video(let t): xotira.set("video", forKey: "rejim"); xotira.set(t.timeIntervalSince1970, forKey: "gacha")
        }
    }

    func videoRejimi() -> Rejim { .video(Date().addingTimeInterval(4 * 3600)) }

    func aloqa(keyin: (() -> Void)? = nil) {
        guard let kalit = macKaliti(), !kalit.isEmpty else { return }
        var h: [String: Any] = ["foiz": m.foiz ?? 0, "tokda": m.tokda, "qopqoq": qopqoqYopiq(), "band": videoDasturiBand(),
                                "bajarildi": xotira.string(forKey: "buyruq") ?? "", "rejim": "ochiq",
                                "himoya": mantiq.himoya == .issiq ? "issiq" : mantiq.himoya == .batareya ? "batareya" : ""]
        switch mantiq.rejim {
        case .ochiq: break
        case .cheksiz: h["rejim"] = "cheksiz"
        case .gacha(let t): h["rejim"] = "gacha"; h["gacha"] = Int(t.timeIntervalSince1970 * 1000)
        case .video: h["rejim"] = "video"
        }
        var s = URLRequest(url: BOT, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        s.httpMethod = "POST"
        s.setValue(kalit, forHTTPHeaderField: "x-mac-key")
        s.setValue("application/json", forHTTPHeaderField: "content-type")
        s.httpBody = try? JSONSerialization.data(withJSONObject: h)
        URLSession.shared.dataTask(with: s) { [weak self] d, r, _ in
            let j = (r as? HTTPURLResponse)?.statusCode == 200 ? d.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } : nil
            DispatchQueue.main.async {
                if let keyin = keyin { return keyin() }
                if let j = j { self?.javob(j) }
            }
        }.resume()
    }

    func javob(_ j: [String: Any]) {
        if case .video = mantiq.rejim, j["videoTayyor"] as? Bool == true, !videoDasturiBand() { mantiq.tanla(.ochiq); yangila() }
        guard let b = j["buyruq"] as? [String: Any], let id = b["id"] as? String, id != xotira.string(forKey: "buyruq") else { return }
        var oxiri: (() -> Void)?
        switch b["amal"] as? String {
        case "cheksiz": mantiq.tanla(.cheksiz)
        case "video": mantiq.tanla(videoRejimi())
        case "soat1": mantiq.tanla(.gacha(Date().addingTimeInterval(3600)))
        case "soat3": mantiq.tanla(.gacha(Date().addingTimeInterval(3 * 3600)))
        case "odatiy": break
        case "uxlat", "ochir":
            if videoDasturiBand() { return } // keyingi so'rovda bot "yuklanyapti" deb kutadi
            let ochir = b["amal"] as? String == "ochir"
            oxiri = { [weak self] in
                if !ochir { self?.mantiq.tanla(.ochiq); self?.yangila() }
                if ochir { ishga("/usr/bin/sudo", ["-n", "/sbin/shutdown", "-h", "now"]) } else { ishga("/usr/bin/pmset", ["sleepnow"]) }
            }
        default: return
        }
        xotira.set(id, forKey: "buyruq") // bajarishdan oldin: o'chib yonganda takrorlanmasin
        if b["amal"] as? String == "odatiy" { oxiri = { [weak self] in self?.mantiq.tanla(.ochiq); self?.yangila() } } // uxlab qolishdan oldin javob ketsin
        yangila()
        aloqa(keyin: oxiri ?? {})
    }

    func holatMatni() -> String {
        if xato { return mantiq.rejim == .ochiq ? "⚠️ Odatiy holatga qaytmadi, 1 daqiqa kuting" : "⚠️ Ishlamayapti: ruxsat kerak" }
        switch mantiq.himoya {
        case .batareya: return "⏸ Batareya kam, zaryad ulansa davom etadi"
        case .issiq: return "⏸ Mac qizib ketdi, sovisa davom etadi"
        case nil: break
        }
        switch mantiq.rejim {
        case .ochiq: return "🌙 O'chiq: Mac odatdagidek uxlaydi"
        case .cheksiz: return "🟢 Uyg'oq: cheksiz"
        case .video: return "🟢 Uyg'oq: videolar tayyor bo'lguncha"
        case .gacha(let t):
            let f = DateFormatter()
            f.dateFormat = "HH:mm"
            return "🟢 Uyg'oq: soat \(f.string(from: t)) gacha"
        }
    }

    func chiz() {
        let nom = xato ? "exclamationmark.triangle" : yoniq ? "cup.and.saucer.fill" : mantiq.himoya != nil ? "pause.circle" : "moon.zzz"
        let rasm = NSImage(systemSymbolName: nom, accessibilityDescription: "Uyg'oq")
        rasm?.isTemplate = true
        belgi.button?.image = rasm
        belgi.button?.toolTip = holatMatni()
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        yangila()
        menu.removeAllItems()
        func yoz(_ s: String) { menu.addItem(withTitle: s, action: nil, keyEquivalent: "") }
        func tugma(_ s: String, _ a: Selector, _ tanlangan: Bool = false) {
            let x = menu.addItem(withTitle: s, action: a, keyEquivalent: "")
            x.target = self
            x.state = tanlangan ? .on : .off
        }
        yoz(holatMatni())
        yoz([m.foiz.map { "🔋 \($0)%, \(m.tokda ? "zaryadga ulangan" : "batareyada")" }, m.issiqlik == .normal ? "harorat yaxshi" : "Mac qizigan"]
            .compactMap { $0 }.joined(separator: " · "))
        menu.addItem(.separator())
        tugma("Uyg'oq tur: cheksiz", #selector(cheksiz), mantiq.rejim == .cheksiz)
        var video = false
        if case .video = mantiq.rejim { video = true }
        tugma("Uyg'oq tur: videolar tayyor bo'lguncha", #selector(videogacha), video)
        tugma("Uyg'oq tur: 1 soat", #selector(birSoat))
        tugma("Uyg'oq tur: 3 soat", #selector(uchSoat))
        tugma("O'chirish (Mac uxlasin)", #selector(ochir), mantiq.rejim == .ochiq)
        menu.addItem(.separator())
        if !ruxsatBor() { tugma("🔑 Ruxsat berish…", #selector(ruxsat)) }
        tugma("Dasturdan chiqish", #selector(chiq))
    }

    func boshla(_ r: Rejim) {
        if !ruxsatBor() {
            NSApp.activate(ignoringOtherApps: true)
            guard ruxsatSora() else { return }
        }
        mantiq.tanla(r)
        yangila()
    }
    func ruxsatOynasi() {
        NSApp.activate(ignoringOtherApps: true)
        let a = NSAlert()
        a.messageText = "Uyg'oq tayyor, faqat ruxsat kerak"
        a.informativeText = "Qopqoq yopiq bo'lsa ham Mac uxlamasligi uchun hozir Mac parolingizni bir marta kiriting. Keyin so'ralmaydi.\n\nYoqiq paytda Mac'ni sumkaga solmang."
        a.addButton(withTitle: "Davom etish")
        a.addButton(withTitle: "Keyinroq")
        if a.runModal() == .alertFirstButtonReturn { boshla(.cheksiz) }
    }
    @objc func cheksiz() { boshla(.cheksiz) }
    @objc func videogacha() { boshla(videoRejimi()) }
    @objc func birSoat() { boshla(.gacha(Date().addingTimeInterval(3600))) }
    @objc func uchSoat() { boshla(.gacha(Date().addingTimeInterval(3 * 3600))) }
    @objc func ochir() { mantiq.tanla(.ochiq); yangila() }
    @objc func ruxsat() { NSApp.activate(ignoringOtherApps: true); _ = ruxsatSora(); yangila() }
    @objc func chiq() { mantiq.tanla(.ochiq); saqla(); NSApp.terminate(nil) }
}

if CommandLine.arguments.contains("--sinov") { sinov(); exit(0) }
if CommandLine.arguments.contains("--ruxsat") { print(ruxsatBor() ? "ruxsat bor" : "ruxsat yo'q"); exit(0) }
if CommandLine.arguments.contains("--ornatish-skripti") { print(ornatishSkripti(), terminator: ""); exit(0) }
if NSRunningApplication.runningApplications(withBundleIdentifier: NOM).contains(where: { $0.processIdentifier != getpid() }) { exit(0) }
_ = NSApplication.shared // menyu belgisidan oldin tayyor bo'lishi shart
let dastur = Dastur()
NSApp.delegate = dastur
NSApp.setActivationPolicy(.accessory)
NSApp.run()
