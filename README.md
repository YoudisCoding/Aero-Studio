<p align="center">
  <img src="assets/aero-studio-logo.png" width="130" alt="AERO Studio IDE Logo">
</p>

# AERO Studio — Dedicated Code Editor & IDE

**AERO Studio**, [AERO programlama dili](https://github.com/YoudisCoding/AERO) ekosistemi (`.ar`, `.arl`, `.arh`, `.arc`) için sıfırdan tasarlanmış, sıfır npm bağımlılıklı, hafif ve hızlı masaüstü kod editörüdür.

---

## Özellikler

- **Resmi AERO Dosya İkonları (36 Özel `.ico` Seti):** `.ar`, `.arl`, `.arh` ve `.arc` dosyaları resmi AERO yusufçuk ikonuyla gösterilir — sıfır emoji, sade ve profesyonel koyu arayüz (`Koyu`, `Slate Mavi`, `Acik Tema`).
- **Dosya Gezgini & Sürükle-Bırak:** Klasör Aç penceresi (tüm alt klasör ve dosyaları gösterir), doğrudan pencereye **sürükle-bırak** ile klasör/dosya açma, satır içi yeni dosya/klasör oluşturma, yeniden adlandırma ve silme.
- **Canlı Kırmızı & Turuncu Dalgalı Hata Çizgileri:** Yazarken arka planda canlı `aero check` çalışır; derleme hataları kırmızı, uyarılar turuncu dalgalı çizgiyle gösterilir.
- **İsimden Devamını Tahmin Eden Satır İçi Sistem (`Tab`):** Dosya isminden, fonksiyon isminden (`fn topla`, `fn kare`, `fn tara`), değişken isminden (`set isim =`, `set sayi =`, `set sonuc =`) ve dosyadaki kendi değişkenlerinden devamını gri metin olarak tahmin eder.
- **Akıllı Auto-Fix (`Alt+F`):** Eksik `fn`, `set`, `:`, `use`, `int(input(...))` -> `.to_int()`, Luau (`local`, `then`, `do`, `end`, `~=`) ve Python/JS/C++ alışkanlıklarını tek tıkla AERO sözdizimine çevirir.
- **Dahili PowerShell Terminali & Otomatik Çalıştırma (`F5` / `Oto-Run`):** Çoklu terminal sekmesi, etkileşimli `input(...)` desteği ve kaydedince otomatik çalıştırma modu.
- **`.arl` Güvenlik Kalkanı & `.arh` Donanım Stüdyosu:** `.arl` dosyalarında açık kaynak/SHA-256 ve izin denetimi + `C:\AERO\Libraries` tek tık kurulum; `.arh` dosyalarında etkileşimli **Sanal ESP32 DevKit + Servo + Sensör Simülatörü** ve **CPU vs GPU Hız Testi**.

---

## Başlatma

Gereksinimler: **Node.js** (v18+), **Microsoft Edge** (Windows yerleşik) ve kurulu **[AERO Compiler v0.6.0+](https://github.com/YoudisCoding/AERO/releases)**.

```powershell
git clone https://github.com/YoudisCoding/Aero-Studio.git
cd Aero-Studio
.\aero-studio.cmd
```

Veya AERO kuruluysa herhangi bir terminalden:
```powershell
aero studio
```
