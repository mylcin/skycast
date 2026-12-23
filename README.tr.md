# skycast

Kendi bilgisayarında çalışan, wttr.in tarzı hava durumu: API anahtarı yok,
çalışma zamanı bağımlılığı yok, ağ kesikken bile cevap veriyor. Hareket
edebilen ASCII gökyüzü, günlük ve saatlik tahmin, hava kalitesi ve polen,
durum çubuğu satırı ve yapay zekâ asistanları için hava durumu araçları.
Türkçe ve İngilizce.

[![CI](https://github.com/mylcin/skycast/actions/workflows/ci.yml/badge.svg)](https://github.com/mylcin/skycast/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/skycast)](https://www.npmjs.com/package/skycast)
[![Node](https://img.shields.io/node/v/skycast)](https://nodejs.org)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/mylcin/skycast/badge)](https://scorecard.dev/viewer/?uri=github.com/mylcin/skycast)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18241/badge)](https://www.bestpractices.dev/projects/18241)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

```sh
npx skycast İstanbul --lang tr
```

<p align="center">
  <img src="docs/now-tr.svg" alt="skycast now İstanbul --lang tr: yıldızlı, dolunaylı açık bir gece gökyüzü ve yanında anlık sıcaklık, rüzgâr, nem, hava kalitesi, günün aralığı ve gün doğumu-batımı saatleri" width="740">
</p>

[English README](README.md). Bu sayfa kısa tutuldu; ayrıntılı başvuru
belgeleri (durum çubuğu kodları, JSON alanları, MCP araçları) İngilizce.

## Neler yapıyor

- **Dünyanın her yeri.** Şehir, ilçe ve köyleri her dilde arar; kesin olmak
  için "Şehir, Ülke" ya da "Şehir, Bölge" yazabilirsiniz. Ad birden çok
  yere uyuyorsa (Paris, Londra) listeden seçersiniz.
- **Şimdi, günlük ve saatlik.** Ölçümlerden çizilen bir gökyüzü (güneş ya
  da ay olduğu yerde, ay evresiyle, bildirilen bulut, yağmur ya da kar),
  renk ölçeğinde sıcaklıklar, rüzgâr okları, UV, gün doğumu ve batımı. 16 güne ve 168
  saate kadar, aralık çubukları ve küçük grafiklerle.
- **Sırada ne değişiyor.** `now`, önümüzdeki 12 saatte ya da yarın bir
  değişiklik varsa tek satır ekler: yağmurun ya da karın başlaması veya
  dinmesi, sert rüzgâr, belirgin biçimde ısınan ya da soğuyan bir gün.
- **İpuçları ve resmi olmayan uyarılar.** Şemsiye, güneş kremi ya da mont
  için tek bir ipucu; zirai don, buzlanma, aşırı sıcak ve toz taşınımı
  için notlar. Her biri "resmi uyarı değildir" etiketi taşır; Türkiye'deki
  yerlerde MGM'nin resmi uyarılarına bağlantı verilir. Bir not, durum
  kötüleşmedikçe ertesi gün yinelenmez; her günü donlu geçen bir kışta
  asıl önemli gün gözden kaçmaz.
- **Hava kalitesi ve polen.** `now` hava kalitesi bandını ve günün en
  yüksek polenini tek satırda gösterir; `skycast air` endeksleri,
  kirleticileri, bugünü, yarını ve türlere göre poleni gösterir. Eşikler
  EEA, ABD EPA ve MeteoSwiss'ten gelir:
  [docs/thresholds.md](docs/thresholds.md).
- **Hareketli hava.** Terminalde `now` bu gökyüzünü kısa bir süre hareket
  ettirir (rüzgârla eğilen yağmur ve sulu sepken, yere biriken kar, akan
  sis, şimşek) ve durağan resimde durur; herhangi bir tuş onu erken
  bitirir. `skycast live`, `q`'ya basana kadar terminali gökyüzü ve
  ölçümlerle doldurur. İkisi de boruda ya da CI'da hiç çalışmaz.
- **Yapay zekâ asistanları için.** `skycast mcp`, Claude, Cursor, VS Code ve
  diğerleri için altı salt okunur araç sunan bir Model Context Protocol
  sunucusudur.
- **Durum çubukları.** `now --format`, wttr.in'in `%` kodlarıyla tek satır
  yazar; tmux ya da Waybar satırınız olduğu gibi çalışır. Önbellekten
  hemen cevap verir, arka planda tazeler.
- **Betikler için.** Dar pencerelere uyar, boruda ve `NO_COLOR` ile rengi
  kapatır, `--json` ile sürümlü JSON yazar, anlamlı çıkış kodları döndürür,
  bash, zsh ve fish'te tamamlanır.
- **Sizi hatırlar.** Varsayılan yer, favoriler, birimler ve dil. Yalnızca
  `skycast` yazmak yerlerinizi, henüz yer kaydetmediyseniz saat diliminizin
  adını taşıyan yeri gösterir.
- **Kısa süre çevrimdışı da çalışır.** Cevaplar 10 dakika önbellekte kalır;
  ağ kesikse bir güne kadar bir notla gösterilir.
- **Telemetri yok.** skycast yalnızca hava durumu isteklerini gönderir:
  koordinatlar ve aradığınız yer adları Open-Meteo'ya gider. Analitik yok,
  hesap yok, IP'den konum bulma yok.

## Benzerleriyle karşılaştırma

Hiçbiri API anahtarı istemez. Her birinin ötekilerden iyi yaptığı bir şey
var:

|                         | skycast                                           | [wttr.in](https://github.com/chubin/wttr.in) | [weathr](https://github.com/Veirt/weathr) | [linecast](https://github.com/ashuttl/linecast) |
| ----------------------- | ------------------------------------------------- | -------------------------------------------- | ----------------------------------------- | ----------------------------------------------- |
| Ne                      | npm komut satırı aracı (Node.js 22.13+)           | `curl` ile sorulan web servisi               | Rust uygulaması                           | Python terminal arayüzü                         |
| Kurulum                 | npm, npx                                          | Kurulum yok                                  | cargo, Homebrew, winget, AUR, Nix         | Homebrew, pipx, AUR, nixpkgs                    |
| Hareketli resim         | `now`'da kendiliğinden, `skycast live`            | –                                            | Tam ekran hareketli sahne                 | Hareketli radar                                 |
| Durum çubuğu satırı     | wttr.in'in `%` kodları ve ön ayarları, `--waybar` | `format=1`…`4`, `%` kodları                  | –                                         | `--oneline`                                     |
| Programlar için çıktı   | Sürümlü JSON, MCP sunucusu                        | JSON, Prometheus, PNG                        | –                                         | JSON                                            |
| Hava kalitesi, uyarılar | Hava kalitesi ve polen; resmi olmayan notlar      | –                                            | –                                         | 46 ülkede resmi uyarılar                        |
| Ay evresi               | Var                                               | Var                                          | –                                         | Var                                             |
| Diller                  | İngilizce ve Türkçe, elle yazılmış                | 74                                           | İngilizce                                 | 48                                              |

Bilgiler Aralık 2026'da her projenin kendi README'sinden alındı; –, orada
geçmediğini gösterir.

## Kurulum

```sh
npm install --global skycast
```

Node.js 22.13 ya da üstü gerekir. `npx skycast` kurmadan da çalışır, ama
durum çubukları için kurun: `npx` her çalışmada npm'e sorar.

Dili kalıcı olarak Türkçe yapmak için:

```sh
skycast config set lang tr
```

Sistem diliniz Türkçeyse buna gerek yok, skycast onu kendiliğinden izler.

## Kullanım

### Şimdi

```sh
skycast now İstanbul
skycast İstanbul                 # aynısı: tek başına bir yer "şimdi" demek
skycast now "Paris, Fransa"
skycast now --lat 41.01 --lon 28.95
skycast now İstanbul --compact   # İstanbul, TR  19°C  Kapalı  ↙ 18 km/sa KD  %78
skycast now İstanbul --no-picture   # yalnızca değerler
```

`--no-picture` resmi ve animasyonunu çıkarır, değerler bütün genişliği
kullanır; ekran okuyucuyla da böylesi rahattır. Her çalıştırmada geçerli
olsun isterseniz `config set picture off` ya da `SKYCAST_PICTURE=0`.
`skycast live` baştan sona resimdir; ayar ne olursa olsun onu çizer.

### Günlük ve saatlik tahmin

```sh
skycast forecast İstanbul --days 7
skycast hourly İstanbul --hours 24
skycast hourly İstanbul --compact   # tablo olmadan yalnızca grafikler
```

### Yerleri karşılaştırma

```sh
skycast compare İstanbul Ankara
```

```text
Yer           Şimdi  Hissedilen  Durum   Rüzgâr         Nem      Bugün
İstanbul, TR   19°C         19°  Kapalı  ↙ 18 km/sa KD  %78  18° – 20°
Ankara, TR     18°C         19°  Kapalı  ↙ 5 km/sa KD   %70  16° – 22°
```

### Hava kalitesi

```sh
skycast air İstanbul
```

```text
İstanbul, Türkiye
41,01°K, 28,95°D · Pzt 14 Ara 09:00 · Hava kalitesi

Orta
EAQI 52 · ABD AQI 119 Hassas gruplar için sağlıksız
PM2,5 32,0 µg/m³ · PM10 45,6 µg/m³ · NO₂ 46,7 µg/m³ · Ozon 10,0 µg/m³ · Toz 0,0 µg/m³

Bugün  Son derece kötü · en yüksek EAQI 122, saat 23:00
Yarın  Son derece kötü · en yüksek EAQI 116, saat 00:00
```

Bugünün en yüksek değeri kalan saatlerden hesaplanır. Polen tahmini
yalnızca Avrupa için ve mevsiminde var. `now` hava kalitesini
tahminle aynı anda ister; bu istek başarısız olursa satırı atlar
(`--verbose` nedenini yazar).

### Animasyon

<img src="docs/demo.gif" alt="Bir terminal oturumu: ölçümlerin yanındaki küçük piksel gökyüzünden yağmurun yağdığı skycast now, beş günlük tahmin, hava kalitesi, üç şehrin karşılaştırması, durum çubuğu satırları, Türkçe tek satır ve jq'ya aktarılan JSON" width="740">

```sh
skycast now İstanbul                  # hava yeniyse oynar; herhangi bir tuş bitirir
skycast now İstanbul --animate        # yeni olsun olmasın bu kez oynar
skycast now İstanbul --no-animate     # bir kezlik animasyonsuz
skycast config set animation always   # her seferinde; off ile hiç
skycast live İstanbul                 # tam ekran; q, Esc ya da Ctrl+C ile çıkılır
```

256 ya da daha fazla renk ve Unicode destekleyen bir terminalde resim,
yarım blok piksellerle (karakter başına iki piksel) çizilmiş 30 × 8'lik
bir gökyüzüdür. Hazır resimlerden seçilmez, rapordan çizilir: güneş ya da
ay o saatte ve o yerde gerçekten bulunduğu yükseklikte (manzara ekvatora
bakar; kuzey yarımkürede güneş soldan, güneyde sağdan doğar), ay
evresiyle, bulut örtüsü, yağmurun ya da karın şiddeti, dolu, sis ve
yerdeki kar. Daha az renkte, `--ascii` ya da `NO_COLOR` ile veya 73
sütundan dar pencerede ASCII resim gelir.

Hava sizin için yeniyse oynar: bir yere o yerin takvim gününde ilk kez
baktığınızda ve havanın türü değiştiğinde; yağmurun başlaması ya da
dinmesi, kar, sis gibi. Gecenin çökmesi yenilik sayılmaz. `now`'ın her yer
için en son gösterdiği önbellek klasöründe tutulur, `cache clear` bunu da
unutur. `--simulate` her seferinde oynar.

Animasyon önce raporun tamamını yazar, sonra resmin yalnızca değişen
hücrelerini yerinde, saniyede 20 kez, iki saniyeden kısa bir süre çizer ve
son karede ya da bir tuşa bastığınız anda durur (Ctrl+C dahil; burada hata
sayılmaz); ekranda kalan, animasyonsuz hâliyle aynıdır. Bu sırada
yazdıklarınız resmin üstüne basılmaz. Boruda, klavyesiz (stdin terminal
değilken), CI'da, `TERM=dumb` ile ya da `--json`, `--compact`, `--format`,
`--waybar` ile hiç çalışmaz. Tek seferlik kapatmak için `--no-animate` ya
da `SKYCAST_ANIMATION=0`, kalıcı olarak `config set animation off`; her
seferinde oynatmak için `--animate`, `SKYCAST_ANIMATION=always` ya da
`config set animation always`.

Bugün gökyüzünde olmayan bir durumu görmek için (demo ya da ekran
görüntüsü) ikisi de `--simulate <durum>` ve `--night` alır. Ölçümler
gerçek kalır, yalnızca durum değişir. Bu ikisi `--help`'te görünmez.
Durumlar: `clear`, `partly-cloudy`, `cloudy`, `fog`, `drizzle`, `rain`,
`heavy-rain`, `freezing-rain`, `showers`, `snow`, `heavy-snow`,
`snow-showers`, `thunderstorm` ve `hail`.

### Yapay zekâ asistanları (MCP)

```sh
claude mcp add skycast -- npx -y skycast mcp
```

`skycast mcp`, asistanlara Model Context Protocol üzerinden anlık durum,
tahminler, karşılaştırma, hava kalitesi ve yer arama sunar. Her araç kısa
bir özet ve `--json` ile aynı JSON'u döndürür. Claude Desktop, Cursor ve
VS Code ayarları [docs/mcp.md](docs/mcp.md)'de.

### Komutlar

| Komut                                                 | Ne yapar                                                       |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| `skycast [yer]`                                       | Anlık hava; yer verilmezse varsayılan yeriniz ve favorileriniz |
| `skycast now [yer]`                                   | Gökyüzü resimli anlık durum; `--format` ile tek satır          |
| `skycast forecast [yer] --days <1-16>`                | Günlük tahmin, varsayılan 7 gün                                |
| `skycast hourly [yer] --hours <1-168>`                | Grafikli saatlik tahmin, varsayılan 24 saat                    |
| `skycast compare <yer> <yer>…`                        | 10 yere kadar yan yana                                         |
| `skycast air [yer]`                                   | Şimdi, bugün ve yarın hava kalitesi, polen                     |
| `skycast live [yer]`                                  | `q`'ya basana kadar tam ekran hareketli hava                   |
| `skycast mcp`                                         | Yapay zekâ asistanları için hava durumu araçları (MCP, stdio)  |
| `skycast config [list\|get\|set\|unset\|reset\|path]` | Varsayılan yer, birimler, dil, animasyon, tema ve resim        |
| `skycast fav [add\|remove\|list]`                     | Favori yerler                                                  |
| `skycast cache [info\|clear\|path]`                   | Önbellekteki cevaplar: kaç tane, ne kadar eski; silme; yeri    |
| `skycast completion <bash\|zsh\|fish>`                | Kabuk tamamlama betiği                                         |

Her komutun örnekli bir `--help`'i var. Genel seçenekler: `--units
metric|imperial`, `--lang tr|en`, `--json`, `--compact`, `--no-color`,
`--ascii`, `--no-cache`, `--verbose`.

## Ayarlar

```sh
skycast config set city İstanbul
skycast config set units metric
skycast config set theme light   # açık renkli terminal arka planı için
skycast config set picture off   # yalnızca değerler, resim yok
skycast fav add "Paris, Fransa"
skycast fav add Tokyo

skycast            # varsayılan yeriniz, ardından favoriler yan yana
skycast config     # neyin ayarlı, neyin otomatik olduğu
```

Yer kaydetmediyseniz skycast saat diliminizin adını taşıyan yeri kullanır:
Europe/Istanbul İstanbul'dur, America/New_York New York. Bunu stderr'e
yazar ve yalnızca saat diliminin saatini tutan bir yeri kabul eder. `UTC`
gibi bir yer adı taşımayan dilimlerde yalnızca `skycast` yazmak nasıl yer
seçileceğini anlatır. `--json`, `--format`, `--waybar` ve MCP tahmin yapmaz;
bir program yerini kendisi söyler.

Bir ayar şu sırayla seçilir: bayrak, ortam değişkeni (`SKYCAST_LANG`,
`SKYCAST_UNITS`, `SKYCAST_ANIMATION`, `SKYCAST_THEME`,
`SKYCAST_PICTURE`), kaydedilmiş değer, otomatik varsayılan. Dosyaların
yeri ve bütün değişkenler [İngilizce README'de](README.md#settings).

Renkler koyu arka plan için seçildi. Açık renkli bir arka planda
`config set theme light` daha koyu renklere geçer: metin beyazda da
Solarized Light'ta da 4,5:1, resim 3:1 karşıtlıkla okunur, 256 renkte de.
Arka planını `COLORFGBG` ile bildiren terminallerde (rxvt, Konsole) tema
ayarsız da doğru seçilir; bildirmeyenlerde skycast koyu arka plan varsayar.

## Durum çubukları

`now --format`,
[wttr.in'in tek satır biçimini](https://github.com/chubin/wttr.in#one-line-output)
konuşur: `1`–`4` ön ayarları ve bütün `%` kodları. `now --waybar` bir
Waybar modülünün okuduğu JSON'u yazar. İkisi de önbellekten hemen cevap
verir ve arka planda tazeler; çubuk asla ağı beklemez.

```sh
skycast now İstanbul --format 3                # İstanbul: ☁️ 19°C
skycast now İstanbul --format '%C, %h' --lang tr   # Kapalı, %78
```

tmux:

```sh
set -g status-interval 60
set -g status-right '#(skycast now İstanbul --format "%%c %%t") %H:%M'
```

Bütün kodlar ve Waybar, polybar, starship, Home Assistant örnekleri:
[docs/status-bars.md](docs/status-bars.md).

## Betikler

```sh
skycast now İstanbul --json | jq '.current.temperature'
```

JSON alanları [docs/json.md](docs/json.md)'de. Çıkış kodları: 0 başarı
(çevrimdışıyken gösterilen önbellek dahil), 2 geçersiz komut ya da değer,
3 yer bulunamadı, 4 ağ yok ve önbellekte bir şey yok, 5 hava durumu servisi
hata döndürdü, 130 Ctrl+C.

## Kabuk tamamlama

```sh
# bash: ~/.bashrc içine
eval "$(skycast completion bash)"

# zsh: ~/.zshrc içine ya da $fpath'teki bir dosyaya
source <(skycast completion zsh)

# fish
skycast completion fish > ~/.config/fish/completions/skycast.fish
```

Betikler komut ağacından üretilir; komutları, seçenekleri ve değerlerini
tamamlar. TAB'a her basışta bir şey çalışmaz; bash betiği macOS ile gelen
bash 3.2'de de çalışır.

## Veri ve atıf

Hava durumu verisi [Open-Meteo](https://open-meteo.com/)'dan, hava kalitesi
ve polen Open-Meteo üzerinden Copernicus Atmosfer İzleme Servisi'nden
(CAMS), yer adları [GeoNames](https://www.geonames.org/)'ten gelir; hepsi
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) lisanslı. skycast
kaynakları her sonucun altında tek kısa satırda (Open-Meteo atfın verinin
yanında olmasını istiyor), JSON'daki `attribution` alanında da tam hâliyle
belirtir.
Open-Meteo API'si ticari olmayan kullanım için ücretsizdir; ayrıntılar
[İngilizce README'de](README.md#data-and-attribution).

## Katkı

Hata bildirimi ve katkı için [CONTRIBUTING.md](CONTRIBUTING.md). Yeni bir
dil eklemek de orada anlatılıyor.

## Lisans

[MIT](LICENSE) © 2026 Mustafa Yalçın
