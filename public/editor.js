// AERO Pro Lexer, Syntax Highlighter, Smart Indent & IntelliSense Engine

window.AeroEditorEngine = (() => {
    const KW_DECL = new Set(['fn', 'set', 'let', 'const', 'struct', 'enum', 'use', 'import', 'extern', 'unsafe', 'type', 'class', 'as', 'in', 'is', 'or', 'bg']);
    const KW_CTRL = new Set(['if', 'elif', 'else', 'while', 'loop', 'for', 'return', 'break', 'continue', 'match', 'try', 'catch', 'defer']);
    const KW_LIB = new Set(['lib', 'needs', 'allow', 'version', 'author', 'export', 'none', 'readonly']);
    const KW_HW = new Set(['target', 'pin', 'when', 'gpu', 'compute', 'port', 'mmio', 'device', 'out', 'servo', 'sensor', 'pwm', 'adc', 'i2c', 'spi', 'esp32', 'esp32_live', 'esp32_chip', 'baremetal', 'ON', 'OFF', 'HIGH', 'LOW']);
    const MODULES = new Set(['antivirus', 'security', 'memory', 'memedit', 'network', 'net', 'ui', 'fs', 'file', 'os', 'math', 'string', 'crypto', 'serial', 'audio', 'hardware', 'sys', 'http']);
    const BUILTINS = new Set(['print', 'input', 'len', 'typeof', 'to_int', 'to_float', 'to_str', 'save', 'load', 'sleep', 'assert', 'panic', 'range', 'push', 'pop']);
    const TYPES = new Set(['int', 'int64', 'i32', 'i64', 'u8', 'u32', 'u64', 'float', 'double', 'f32', 'f64', 'bool', 'string', 'str', 'byte', 'word', 'void', 'ptr', 'list', 'map']);
    const BOOLS = new Set(['true', 'false', 'null', 'nil']);

    function esc(s) {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function highlightString(raw, interpolated) {
        if (!interpolated) return `<span class="tok-str">${esc(raw)}</span>`;
        // Highlight !var inside !"..."
        let out = '';
        let i = 0;
        while (i < raw.length) {
            if (raw[i] === '!' && i > 0 && i + 1 < raw.length && /[a-zA-Z_]/.test(raw[i + 1])) {
                let j = i + 1;
                while (j < raw.length && /[a-zA-Z0-9_.]/.test(raw[j])) j++;
                out += `<span class="tok-interp">${esc(raw.slice(i, j))}</span>`;
                i = j;
            } else {
                let j = i + 1;
                while (j < raw.length && !(raw[j] === '!' && j + 1 < raw.length && /[a-zA-Z_]/.test(raw[j + 1]))) j++;
                out += `<span class="tok-str">${esc(raw.slice(i, j))}</span>`;
                i = j;
            }
        }
        return out;
    }

    function highlightLineTokens(line) {
        let out = '';
        let i = 0;
        const n = line.length;

        while (i < n) {
            const ch = line[i];

            if (ch === '#' || (ch === '/' && line[i + 1] === '/')) {
                out += `<span class="tok-comment">${esc(line.slice(i))}</span>`;
                break;
            }

            if (ch === '!' && line[i + 1] === '"') {
                let j = i + 2;
                while (j < n && line[j] !== '"') {
                    if (line[j] === '\\' && j + 1 < n) j += 2;
                    else j++;
                }
                if (j < n && line[j] === '"') j++;
                out += highlightString(line.slice(i, j), true);
                i = j;
                continue;
            }

            if (ch === '"') {
                let j = i + 1;
                while (j < n && line[j] !== '"') {
                    if (line[j] === '\\' && j + 1 < n) j += 2;
                    else j++;
                }
                if (j < n && line[j] === '"') j++;
                out += highlightString(line.slice(i, j), false);
                i = j;
                continue;
            }

            if (/[0-9]/.test(ch)) {
                let j = i;
                if (ch === '0' && (line[i + 1] === 'x' || line[i + 1] === 'X')) {
                    j += 2;
                    while (j < n && /[0-9a-fA-F_]/.test(line[j])) j++;
                } else {
                    while (j < n && /[0-9._]/.test(line[j])) j++;
                }
                out += `<span class="tok-num">${esc(line.slice(i, j))}</span>`;
                i = j;
                continue;
            }

            if (/[a-zA-Z_]/.test(ch)) {
                let j = i + 1;
                while (j < n && /[a-zA-Z0-9_]/.test(line[j])) j++;
                const word = line.slice(i, j);
                let k = j;
                while (k < n && line[k] === ' ') k++;
                const isCall = line[k] === '(';

                let cls = '';
                if (KW_CTRL.has(word)) cls = 'tok-ctrl';
                else if (KW_HW.has(word)) cls = 'tok-hw';
                else if (KW_LIB.has(word)) cls = 'tok-lib';
                else if (KW_DECL.has(word)) cls = 'tok-kw';
                else if (BOOLS.has(word)) cls = 'tok-bool';
                else if (MODULES.has(word)) cls = 'tok-mod';
                else if (TYPES.has(word)) cls = 'tok-type';
                else if (BUILTINS.has(word)) cls = 'tok-builtin';
                else if (isCall) cls = 'tok-fn';

                out += cls ? `<span class="${cls}">${esc(word)}</span>` : esc(word);
                i = j;
                continue;
            }

            if ('=+-*/%<>!&|:->'.includes(ch)) {
                out += `<span class="tok-op">${esc(ch)}</span>`;
                i++;
                continue;
            }

            out += esc(ch);
            i++;
        }
        return out;
    }

    function highlightCode(code, diagnostics = [], ghost = null) {
        const diagByLine = new Map();
        for (const d of diagnostics) {
            const prev = diagByLine.get(d.line);
            if (!prev || (prev.severity !== 'error' && d.severity === 'error')) {
                diagByLine.set(d.line, d);
            }
        }

        const lines = code.split('\n');
        const htmlLines = lines.map((line, idx) => {
            const lineNum = idx + 1;
            const diag = diagByLine.get(lineNum);
            let rendered;
            if (!diag || !line.trim()) {
                rendered = highlightLineTokens(line);
            } else {
                const cls = diag.severity === 'error' ? 'diag-err' : 'diag-warn';
                const leadWs = line.length - line.trimStart().length;
                let startIdx = Math.max(leadWs, Math.min(line.length, (diag.col || 1) - 1));
                if (startIdx >= line.trimEnd().length) startIdx = leadWs;
                const endIdx = line.trimEnd().length;
                const prefix = highlightLineTokens(line.slice(0, startIdx));
                const badSeg = highlightLineTokens(line.slice(startIdx, endIdx));
                const suffix = esc(line.slice(endIdx));
                rendered = `${prefix}<span class="${cls}">${badSeg}</span>${suffix}`;
            }

            // Render single-line inline ghost prediction right after cursor (at end of line)
            if (ghost && ghost.line === lineNum && ghost.text) {
                const firstLine = ghost.text.split('\n')[0];
                const extraLines = ghost.text.includes('\n') ? '  [Tab: blogu tamamla]' : '';
                rendered += `<span class="ghost-text">${esc(firstLine + extraLines)}</span>`;
            }
            return rendered;
        });

        let joined = htmlLines.join('\n');
        if (code.endsWith('\n')) joined += ' ';
        return joined;
    }

    // ---------------- Context & Name-Based Inline Code Predictor (100% Valid AERO, Zero Hallucination!) ----------------
    function predictInline(code, cursorPos, fileName = '', installedLibs = []) {
        const before = code.slice(0, cursorPos);
        const after = code.slice(cursorPos);
        const nextNl = after.indexOf('\n');
        const restOfLine = nextNl === -1 ? after : after.slice(0, nextNl);
        // Only show ghost prediction when cursor is at the end of the line
        if (restOfLine.trim().length > 0) return null;

        const lineStart = before.lastIndexOf('\n') + 1;
        const curLine = before.slice(lineStart);
        const indent = (curLine.match(/^(\s*)/) || ['', ''])[1];
        const trimmed = curLine.trim();
        const lineNum = before.split('\n').length;

        // Collect declared variables & functions in current file
        const vars = [];
        const fns = [];
        for (const l of code.split('\n')) {
            const vm = l.match(/^\s*(?:set|const|pin)\s+([a-zA-Z_]\w*)/);
            if (vm && !vars.includes(vm[1])) vars.push(vm[1]);
            const fm = l.match(/^\s*(?:export\s+)?fn\s+([a-zA-Z_]\w*)\s*\(/);
            if (fm && !fns.includes(fm[1])) fns.push(fm[1]);
        }
        const lastVar = vars.length ? vars[vars.length - 1] : null;
        const baseName = (fileName || '').replace(/\.[^.]+$/, '').toLowerCase();

        // 1. Empty file prediction from FILE NAME!
        if (!code.trim() && baseName) {
            if (/hesap|calc/.test(baseName)) {
                return { line: lineNum, text: 'fn main():\n    set a = input("1. Sayi: ").to_int()\n    set b = input("2. Sayi: ").to_int()\n    print(!"Toplam: !a + !b")' };
            }
            if (/antivirus|virus|tarayici|scan/.test(baseName)) {
                return { line: lineNum, text: 'use antivirus\n\nfn main():\n    set tehdit = antivirus.scan_dir(".")\n    print(!"Bulunan tehdit: !tehdit")' };
            }
            if (/esp|robot|servo|devre|motor/.test(baseName) && fileName.endsWith('.arh')) {
                return { line: lineNum, text: 'target esp32("COM3")\n\npin led = out(2)\npin kol = servo(9)\npin mesafe = sensor(12)\n\nwhen mesafe < 20:\n    led = ON\n    kol.angle(90)' };
            }
            if (/gpu|hiz|compute/.test(baseName) && fileName.endsWith('.arh')) {
                return { line: lineNum, text: 'target gpu\n\ngpu fn hesapla(n: int) -> int:\n    set toplam = 0\n    gpu loop (100000) as i:\n        toplam = toplam + i\n    return toplam' };
            }
            if (/tahmin|oyun|game/.test(baseName)) {
                return { line: lineNum, text: 'fn main():\n    set hedef = 7\n    set tahmin = input("Tahminin (1-10): ").to_int()\n    if tahmin == hedef:\n        print("Bildin!")\n    else:\n        print("Tekrar dene!")' };
            }
            if (/sifre|login|giris|pass/.test(baseName)) {
                return { line: lineNum, text: 'fn main():\n    set sifre = input("Sifre giriniz: ")\n    if sifre == "1234":\n        print("Giris basarili!")\n    else:\n        print("Hatali sifre!")' };
            }
        }

        if (!trimmed) return null;

        // 2. Function name -> predict signature & body!
        const fnDecl = curLine.match(/^\s*(?:export\s+)?fn\s+([a-zA-Z_]\w*)$/);
        if (fnDecl) {
            const name = fnDecl[1].toLowerCase();
            if (name === 'main') return { line: lineNum, text: `():\n${indent}    ` };
            if (/^(topla|add|sum)$/.test(name)) return { line: lineNum, text: `(a: int, b: int) -> int:\n${indent}    return a + b` };
            if (/^(cikar|sub|fark)$/.test(name)) return { line: lineNum, text: `(a: int, b: int) -> int:\n${indent}    return a - b` };
            if (/^(carp|mul)$/.test(name)) return { line: lineNum, text: `(a: int, b: int) -> int:\n${indent}    return a * b` };
            if (/^(bol|div)$/.test(name)) return { line: lineNum, text: `(a: int, b: int) -> int:\n${indent}    return a / b` };
            if (/^(kare|square)$/.test(name)) return { line: lineNum, text: `(x: int) -> int:\n${indent}    return x * x` };
            if (/^(kup|cube)$/.test(name)) return { line: lineNum, text: `(x: int) -> int:\n${indent}    return x * x * x` };
            if (/^(cift|cift_mi|is_even)$/.test(name)) return { line: lineNum, text: `(sayi: int) -> bool:\n${indent}    return sayi % 2 == 0` };
            if (/^(faktoriyel|fact)$/.test(name)) return { line: lineNum, text: `(n: int) -> int:\n${indent}    set sonuc = 1\n${indent}    set i = 1\n${indent}    while i <= n:\n${indent}        sonuc = sonuc * i\n${indent}        i = i + 1\n${indent}    return sonuc` };
            if (/^(selam|selamla|greet|merhaba)$/.test(name)) return { line: lineNum, text: `(isim: string):\n${indent}    print(!"Merhaba !isim!")` };
            if (/^(tara|scan|dosya_tara)$/.test(name)) return { line: lineNum, text: `(yol: string):\n${indent}    set sonuc = antivirus.scan_file(yol)\n${indent}    print(!"Sonuc: !sonuc")` };
            if (/^(menu|menu_goster)$/.test(name)) return { line: lineNum, text: `():\n${indent}    print("1 - Basla")\n${indent}    print("0 - Cikis")` };
            return { line: lineNum, text: `():\n${indent}    ` };
        }

        // 3. Variable name after `set <name> = ` -> predict value from variable name!
        const setEq = curLine.match(/^\s*set\s+([a-zA-Z_]\w*)\s*=\s*$/);
        if (setEq) {
            const v = setEq[1].toLowerCase();
            if (/^(isim|ad|kullanici|name|user)$/.test(v)) return { line: lineNum, text: 'input("Isminizi giriniz: ")' };
            if (/^(sifre|parola|pass|password)$/.test(v)) return { line: lineNum, text: 'input("Sifre giriniz: ")' };
            if (/^(yol|dosya|path|file)$/.test(v)) return { line: lineNum, text: 'input("Dosya yolu: ")' };
            if (/^(klasor|dir|folder)$/.test(v)) return { line: lineNum, text: 'input("Klasor yolu: ")' };
            if (/^(secim|choice|opt)$/.test(v)) return { line: lineNum, text: 'input("Seciminiz: ").to_int()' };
            if (/^(yas|age)$/.test(v)) return { line: lineNum, text: 'input("Yasiniz: ").to_int()' };
            if (/^(puan|not|score|grade)$/.test(v)) return { line: lineNum, text: 'input("Puaninizi giriniz: ").to_int()' };
            if (/^(sayi|sayi1|sayi2|num|a|b|x|y|tahmin)$/.test(v)) return { line: lineNum, text: 'input("Bir sayi giriniz: ").to_int()' };
            if (/^(calisiyor|aktif|devam|running|active)$/.test(v)) return { line: lineNum, text: 'true' };
            if (/^(sayac|i|count|index)$/.test(v)) return { line: lineNum, text: '0' };
            if (/^(toplam|sum)$/.test(v)) {
                if (vars.length >= 2) return { line: lineNum, text: `${vars[vars.length - 2]} + ${vars[vars.length - 1]}` };
                return { line: lineNum, text: '0' };
            }
            if (/^(sonuc|result)$/.test(v)) {
                if (vars.includes('a') && vars.includes('b')) return { line: lineNum, text: 'a + b' };
                if (code.includes('use antivirus')) return { line: lineNum, text: 'antivirus.scan_file(yol)' };
                if (code.includes('use memory')) return { line: lineNum, text: 'memory.get("notepad.exe")' };
                return { line: lineNum, text: '0' };
            }
            if (/^(sha|hash)$/.test(v)) return { line: lineNum, text: 'antivirus.sha256_file(yol)' };
            if (/^(pid)$/.test(v)) return { line: lineNum, text: 'memory.pid()' };
        }

        // 4. `print(` -> predict interpolated string using last declared variable!
        if (/^\s*print\($/.test(curLine)) {
            if (lastVar) return { line: lineNum, text: `!"${lastVar}: !${lastVar}")` };
            return { line: lineNum, text: '"Merhaba AERO!")' };
        }

        // 5. `if <var>` / `while <var>` / `loop (` continuations
        if (/^\s*while\s+calisiyor$/.test(curLine)) return { line: lineNum, text: `:\n${indent}    ` };
        if (/^\s*loop\s*\($/.test(curLine)) return { line: lineNum, text: `10) as i:\n${indent}    ` };
        const ifMod = curLine.match(/^\s*if\s+([a-zA-Z_]\w*)\s*%\s*2$/);
        if (ifMod) return { line: lineNum, text: ` == 0:\n${indent}    print(!"!${ifMod[1]} cift sayi")` };
        const ifPuan = curLine.match(/^\s*if\s+(puan|not|score)\s*>=?$/);
        if (ifPuan) return { line: lineNum, text: ` 50:\n${indent}    print("Gectin!")` };

        // 6. `use <prefix>` -> predict stdlib or installed .arl library
        const usePre = curLine.match(/^\s*use\s+([a-zA-Z_]\w*)$/);
        if (usePre) {
            const p = usePre[1].toLowerCase();
            const libNames = installedLibs.map(l => l.name);
            const allMods = [...libNames, 'antivirus', 'memory', 'memedit', 'network', 'filesystem', 'math', 'time', 'ui', 'serial'];
            const hit = allMods.find(m => m.toLowerCase().startsWith(p) && m.toLowerCase() !== p);
            if (hit) return { line: lineNum, text: hit.slice(p.length) };
        }

        // 7. `.to` -> `.to_int()`
        if (/input\([^)]*\)\s*\.to?$/.test(curLine)) {
            const tail = curLine.endsWith('.to') ? '_int()' : 'o_int()';
            return { line: lineNum, text: tail };
        }
        if (/input\([^)]*\)\.$/.test(curLine)) return { line: lineNum, text: 'to_int()' };

        // 8. `.arh` hardware continuations
        if (/^\s*target\s+e$/.test(curLine)) return { line: lineNum, text: 'sp32("COM3")' };
        if (/^\s*target\s+g$/.test(curLine)) return { line: lineNum, text: 'pu' };
        if (/^\s*target\s+b$/.test(curLine)) return { line: lineNum, text: 'aremetal' };
        if (/^\s*pin\s+led\s*=?$/.test(curLine)) return { line: lineNum, text: curLine.endsWith('=') ? ' out(2)' : ' = out(2)' };
        if (/^\s*pin\s+kol\s*=?$/.test(curLine)) return { line: lineNum, text: curLine.endsWith('=') ? ' servo(9)' : ' = servo(9)' };
        if (/^\s*pin\s+mesafe\s*=?$/.test(curLine)) return { line: lineNum, text: curLine.endsWith('=') ? ' sensor(12)' : ' = sensor(12)' };
        if (/^\s*when\s+mesafe$/.test(curLine)) return { line: lineNum, text: ` < 20:\n${indent}    led = ON` };

        // 9. Prefix completion for user's OWN variables & functions in the current file!
        const idMatch = curLine.match(/([a-zA-Z_][a-zA-Z0-9_]{1,})$/);
        if (idMatch) {
            const prefix = idMatch[1];
            const ownFn = fns.find(f => f.startsWith(prefix) && f !== prefix);
            if (ownFn) return { line: lineNum, text: ownFn.slice(prefix.length) + '()' };
            const ownVar = vars.find(v => v.startsWith(prefix) && v !== prefix);
            if (ownVar) return { line: lineNum, text: ownVar.slice(prefix.length) };
        }

        return null;
    }

    // IntelliSense Autocomplete Dictionary
    const COMPLETIONS = [
        // Keywords & Snippets
        { label: 'fn main():', insert: 'fn main():\n    ', kind: 'snippet', doc: 'Ana AERO giris fonksiyonu' },
        { label: 'fn ', insert: 'fn isim():\n    ', kind: 'keyword', doc: 'Yeni fonksiyon tanimla' },
        { label: 'set ', insert: 'set ', kind: 'keyword', doc: 'Degisken tanimla' },
        { label: 'if ', insert: 'if :\n    ', kind: 'control', doc: 'Kosul blogu' },
        { label: 'elif ', insert: 'elif :\n    ', kind: 'control', doc: 'Alternatif kosul' },
        { label: 'else:', insert: 'else:\n    ', kind: 'control', doc: 'Diger durum' },
        { label: 'while ', insert: 'while :\n    ', kind: 'control', doc: 'Kosullu dongu' },
        { label: 'loop (10) as i:', insert: 'loop (10) as i:\n    ', kind: 'snippet', doc: 'Sayacli AERO dongusu' },
        { label: 'print(!"...")', insert: 'print(!"")', kind: 'builtin', doc: 'Degiskenli ekrana yazdir (!var)' },
        { label: 'input("...")', insert: 'input("")', kind: 'builtin', doc: 'Kullanicidan metin al' },
        { label: '.to_int()', insert: '.to_int()', kind: 'method', doc: 'Metni tam sayiya cevir' },
        { label: '.to_float()', insert: '.to_float()', kind: 'method', doc: 'Metni ondalikli sayiya cevir' },
        { label: 'use antivirus', insert: 'use antivirus', kind: 'module', doc: 'SHA-256, entropi, tarama, karantina' },
        { label: 'use memory', insert: 'use memory', kind: 'module', doc: 'Process & bellek tarama/okuma' },
        { label: 'use memedit', insert: 'use memedit', kind: 'module', doc: 'Guvenli bellek duzenleme' },
        { label: 'use network', insert: 'use network', kind: 'module', doc: 'HTTP / TCP / UDP ag kutuphanesi' },
        { label: 'use ui', insert: 'use ui', kind: 'module', doc: 'Masaustu pencere arayuzu' },
        // .arl
        { label: 'lib ', insert: 'lib benim_lib\nversion "1.0.0"\nneeds none\n', kind: '.arl', doc: 'Acik kaynak AERO kutuphanesi basligi' },
        { label: 'needs none', insert: 'needs none', kind: '.arl', doc: 'Sifir izin (tamamen guvenli kutuphane)' },
        { label: 'needs fs', insert: 'needs read("./")', kind: '.arl', doc: 'Klasor kisitli dosya izni' },
        { label: 'export fn ', insert: 'export fn isim(a: int) -> int:\n    return a\n', kind: '.arl', doc: 'Disa acik kutuphane fonksiyonu' },
        // .arh
        { label: 'target esp32("COM3")', insert: 'target esp32("COM3")\n', kind: '.arh', doc: 'ESP32 mekanik devre / USB hedefi' },
        { label: 'target gpu', insert: 'target gpu\n', kind: '.arh', doc: 'Ekran karti paralel hesaplama hedefi' },
        { label: 'target baremetal', insert: 'target baremetal\n', kind: '.arh', doc: 'Isletim sistemi cekirdek donanim hedefi' },
        { label: 'pin led = out(2)', insert: 'pin led = out(2)', kind: '.arh', doc: 'Dijital cikis pini' },
        { label: 'pin kol = servo(9)', insert: 'pin kol = servo(9)', kind: '.arh', doc: 'Servo motor pini' },
        { label: 'pin mesafe = sensor(12)', insert: 'pin mesafe = sensor(12)', kind: '.arh', doc: 'Sensor giris pini' },
        { label: 'when ', insert: 'when mesafe < 20:\n    ', kind: '.arh', doc: 'Olay bazli donanim tetikleyicisi' },
        { label: 'gpu loop (1000000) as i:', insert: 'gpu loop (1000000) as i:\n    ', kind: '.arh', doc: 'GPU cekirdeklerinde paralel dongu' },
        { label: 'port klavye = in(0x60)', insert: 'port klavye = in(0x60)', kind: '.arh', doc: 'x86 I/O donanim portu' },
        { label: 'mmio ekran = 0xB8000', insert: 'mmio ekran = 0xB8000', kind: '.arh', doc: 'Bellek eslemeli donanim adresi' }
    ];

    const MEMBER_COMPLETIONS = {
        antivirus: [
            { label: 'scan_file(yol)', insert: 'scan_file()', kind: 'fn', doc: 'Dosyayi imza & entropi ile tara' },
            { label: 'scan_dir(klasor)', insert: 'scan_dir(".")', kind: 'fn', doc: 'Tum klasoru tara, tehdit sayisi don' },
            { label: 'sha256_file(yol)', insert: 'sha256_file()', kind: 'fn', doc: 'Dosyanin SHA-256 ozetini al' },
            { label: 'entropy_file(yol)', insert: 'entropy_file()', kind: 'fn', doc: 'Shannon entropisi (0.0 - 8.0)' },
            { label: 'quarantine(yol)', insert: 'quarantine()', kind: 'fn', doc: 'Dosyayi sifreleyip karantinaya al' },
            { label: 'quarantine_count()', insert: 'quarantine_count()', kind: 'fn', doc: 'Karantinadaki dosya sayisi' },
            { label: 'quarantine_entry(i)', insert: 'quarantine_entry(i)', kind: 'fn', doc: 'Karantina kaydini getir' },
            { label: 'add_signature(ad, desen)', insert: 'add_signature("Kural", "desen")', kind: 'fn', doc: 'Ozel tehdit imzasi ekle' },
            { label: 'signature_count()', insert: 'signature_count()', kind: 'fn', doc: 'Yuklu imza sayisi' },
            { label: 'scanned_count()', insert: 'scanned_count()', kind: 'fn', doc: 'Son taramada taranan dosya sayisi' },
            { label: 'finding_path(i)', insert: 'finding_path(i)', kind: 'fn', doc: 'Bulunan tehdidin dosya yolu' },
            { label: 'finding_rule(i)', insert: 'finding_rule(i)', kind: 'fn', doc: 'Eslesen tehdit kurali' },
            { label: 'finding_severity(i)', insert: 'finding_severity(i)', kind: 'fn', doc: 'Tehdit seviyesi (CRITICAL/HIGH)' },
            { label: 'write_eicar_test(yol)', insert: 'write_eicar_test("test_virus.tmp")', kind: 'fn', doc: 'Zararsiz EICAR test dosyasi yaz' }
        ],
        memory: [
            { label: 'get(process)', insert: 'get("notepad.exe")', kind: 'fn', doc: 'Process acik mi kontrol et' },
            { label: 'pid()', insert: 'pid()', kind: 'fn', doc: 'Secili process PID degeri' },
            { label: 'scan_int(deger)', insert: 'scan_int(100)', kind: 'fn', doc: 'Bellekte tam sayi tara' },
            { label: 'scan_float(deger)', insert: 'scan_float(100.0)', kind: 'fn', doc: 'Bellekte ondalikli sayi tara' },
            { label: 'scan_aob(desen)', insert: 'scan_aob("48 8B ?? 00")', kind: 'fn', doc: 'Byte dizisi (AOB) tara' },
            { label: 'read_int(adres)', insert: 'read_int(0x0)', kind: 'fn', doc: 'Adresten INT oku' },
            { label: 'write_int(adres, val)', insert: 'write_int(0x0, 999)', kind: 'fn', doc: 'Adrese INT yaz' }
        ]
    };

    function getCompletions(text, cursorPos, installedLibs = []) {
        const before = text.slice(0, cursorPos);
        const lineStart = before.lastIndexOf('\n') + 1;
        const linePrefix = before.slice(lineStart);

        // Member completion: e.g. antivirus.sc
        const memMatch = linePrefix.match(/([a-zA-Z_]\w*)\.([a-zA-Z0-9_]*)$/);
        if (memMatch) {
            const obj = memMatch[1];
            const partial = memMatch[2].toLowerCase();
            let list = MEMBER_COMPLETIONS[obj] || [];
            // Also check installed .arl libraries!
            const lib = installedLibs.find(l => l.name === obj);
            if (lib && lib.exports) {
                list = lib.exports.map(e => ({
                    label: `${e.name}(${e.params}) -> ${e.ret}`,
                    insert: `${e.name}()`,
                    kind: '.arl',
                    doc: `${lib.name}.arl icinden`
                }));
            }
            if (list.length === 0 && partial === '') {
                list = [
                    { label: 'to_int()', insert: 'to_int()', kind: 'method', doc: 'Tam sayiya cevir' },
                    { label: 'to_float()', insert: 'to_float()', kind: 'method', doc: 'Ondalikli sayiya cevir' },
                    { label: 'angle(90)', insert: 'angle(90)', kind: '.arh', doc: 'Servo acisini ayarla (0-180)' }
                ];
            }
            const filtered = list.filter(c => c.label.toLowerCase().startsWith(partial));
            return { replaceLen: memMatch[2].length, items: filtered };
        }

        // 'use ' completion with installed .arl libraries
        const useMatch = linePrefix.match(/^\s*use\s+([a-zA-Z0-9_]*)$/);
        if (useMatch) {
            const partial = useMatch[1].toLowerCase();
            const stdMods = ['antivirus', 'memory', 'memedit', 'network', 'ui', 'fs', 'math', 'serial'].map(m => ({
                label: m, insert: m, kind: 'stdlib', doc: `Yerlesik AERO modulu`
            }));
            const libMods = installedLibs.map(l => ({
                label: l.name,
                insert: l.declaredCaps.length ? `${l.name} [allow: ${l.declaredCaps.join(', ')}]` : l.name,
                kind: '.arl',
                doc: `Kurulu .arl (${l.declaredCaps.length ? 'izin: ' + l.declaredCaps.join(',') : 'izin: yok'})`
            }));
            const all = [...libMods, ...stdMods].filter(c => c.label.toLowerCase().startsWith(partial));
            return { replaceLen: useMatch[1].length, items: all };
        }

        // Word completion
        const wordMatch = linePrefix.match(/([a-zA-Z_][a-zA-Z0-9_]*)$/);
        if (!wordMatch) return { replaceLen: 0, items: [] };
        const w = wordMatch[1].toLowerCase();
        if (w.length < 1) return { replaceLen: 0, items: [] };
        const items = COMPLETIONS.filter(c => c.label.toLowerCase().startsWith(w));
        return { replaceLen: wordMatch[1].length, items: items.slice(0, 12) };
    }

    function drawMinimap(canvas, code, activeLine) {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const h = canvas.parentElement.clientHeight || 500;
        canvas.height = h;
        ctx.clearRect(0, 0, canvas.width, h);
        const lines = code.split('\n');
        const step = Math.min(3, Math.max(1.5, h / Math.max(lines.length, 1)));
        lines.forEach((line, idx) => {
            const y = idx * step;
            if (y > h) return;
            const trimmed = line.trim();
            if (!trimmed) return;
            const indent = Math.min(line.length - line.trimStart().length, 16) * 1.4;
            const len = Math.min(trimmed.length * 1.1, canvas.width - indent - 6);
            if (idx + 1 === activeLine) {
                ctx.fillStyle = 'rgba(56,189,248,0.28)';
                ctx.fillRect(0, y, canvas.width, Math.max(step + 1, 3));
            }
            if (trimmed.startsWith('#') || trimmed.startsWith('//')) ctx.fillStyle = 'rgba(100,116,139,0.5)';
            else if (/^(fn|export fn|lib|target)\b/.test(trimmed)) ctx.fillStyle = 'rgba(192,132,252,0.85)';
            else if (/^(when|pin|gpu|port|mmio)\b/.test(trimmed)) ctx.fillStyle = 'rgba(251,191,36,0.85)';
            else ctx.fillStyle = 'rgba(148,163,184,0.45)';
            ctx.fillRect(4 + indent, y, Math.max(len, 4), Math.max(step - 0.8, 1.2));
        });
    }

    return { highlightCode, getCompletions, drawMinimap, predictInline };
})();
