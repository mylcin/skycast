import type { Messages } from './types.ts';

/** Turkish capital letters, for a sentence that starts with a variable. */
const sentence = (text: string): string =>
  text.charAt(0).toLocaleUpperCase('tr') + text.slice(1);

export const tr: Messages = {
  lang: 'tr',
  locale: 'tr',
  decimalSeparator: ',',
  percent: value => `%${value}`,

  weekdays: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
  months: [
    'Oca',
    'Şub',
    'Mar',
    'Nis',
    'May',
    'Haz',
    'Tem',
    'Ağu',
    'Eyl',
    'Eki',
    'Kas',
    'Ara',
  ],
  today: 'Bugün',
  tomorrow: 'Yarın',
  dataCredit: sources => `Veri: ${sources}`,

  conditions: {
    0: 'Açık',
    1: 'Az bulutlu',
    2: 'Parçalı bulutlu',
    3: 'Kapalı',
    45: 'Sis',
    48: 'Kırağılı sis',
    51: 'Hafif çisenti',
    53: 'Çisenti',
    55: 'Yoğun çisenti',
    56: 'Hafif donan çisenti',
    57: 'Donan çisenti',
    61: 'Hafif yağmur',
    63: 'Yağmur',
    65: 'Şiddetli yağmur',
    66: 'Hafif donan yağmur',
    67: 'Donan yağmur',
    71: 'Hafif kar',
    73: 'Kar',
    75: 'Yoğun kar',
    77: 'Kar taneleri',
    80: 'Hafif sağanak',
    81: 'Sağanak',
    82: 'Şiddetli sağanak',
    85: 'Hafif kar sağanağı',
    86: 'Kar sağanağı',
    95: 'Gök gürültülü sağanak',
    96: 'Gök gürültülü, dolu',
    99: 'Gök gürültülü, yoğun dolu',
  },
  unknownCondition: 'Bilinmiyor',
  compass: ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'],
  moonPhases: {
    new: 'Yeni ay',
    'waxing-crescent': 'Büyüyen hilal',
    'first-quarter': 'İlk dördün',
    'waxing-gibbous': 'Büyüyen şişkin ay',
    full: 'Dolunay',
    'waning-gibbous': 'Küçülen şişkin ay',
    'last-quarter': 'Son dördün',
    'waning-crescent': 'Küçülen hilal',
  },
  uv: {
    low: 'düşük',
    moderate: 'orta',
    high: 'yüksek',
    veryHigh: 'çok yüksek',
    extreme: 'aşırı',
  },
  units: {
    kmh: 'km/sa',
    mph: 'mil/sa',
    mm: 'mm',
    cm: 'cm',
    in: 'inç',
    hPa: 'hPa',
    inHg: 'inHg',
    microgram: 'µg/m³',
    grains: 'tane/m³',
  },

  weather: {
    feelsLike: value => `hissedilen ${value}`,
    humidity: 'Nem',
    wind: 'Rüzgâr',
    gusts: value => `hamle ${value}`,
    uv: 'UV',
    sunrise: 'Gün doğumu',
    sunset: 'Gün batımı',
    polarNight: 'Kutup gecesi',
    midnightSun: 'Gece yarısı güneşi',
    todayRange: (low, high) => `Bugün ${low} ile ${high} arası`,
    warmerThanYesterday: difference => `dünden ${difference} sıcak`,
    colderThanYesterday: difference => `dünden ${difference} soğuk`,
    daylight: 'Gün ışığı',
    duration: (hours, minutes) =>
      hours === 0 ? `${minutes} dk` : `${hours} sa ${minutes} dk`,
    durationChange: (sign, minutes, seconds) =>
      minutes === 0
        ? `${sign}${seconds} sn`
        : `${sign}${minutes} dk ${seconds} sn`,
    moon: 'Ay',
    moonLit: percent => `${percent} aydınlık`,
    chanceOfRain: value => `yağış ${value}`,
    chanceOfSnow: value => `yağış ${value}`,
    noData: 'Bu dönem için henüz veri yok.',
  },

  changes: {
    precipitation: {
      rain: 'yağmur',
      snow: 'kar',
      storm: 'gök gürültülü sağanak',
      freezing: 'donan yağmur',
    },
    likely: (what, when, probability) =>
      `${sentence(when)} itibarıyla ${what} olası (${probability})`,
    easing: (what, when, probability) =>
      `${sentence(when)} itibarıyla ${what} azalıyor (sonra ${probability})`,
    gusts: (speed, when) =>
      `${sentence(when)} itibarıyla kuvvetli hamleler, en çok ${speed}`,
    warmer: (high, difference) => `Yarın daha sıcak: ${high} (${difference})`,
    colder: (high, difference) => `Yarın daha soğuk: ${high} (${difference})`,
    tomorrowAt: time => `yarın ${time}`,
    shortestDay: 'Yılın en kısa günü: yarından itibaren günler uzuyor',
    longestDay: 'Yılın en uzun günü: yarından itibaren günler kısalıyor',
  },

  forecast: {
    title: days => (days === 1 ? 'Bugün' : `${days} günlük tahmin`),
    day: 'Gün',
    condition: 'Durum',
    low: 'Min',
    high: 'Maks',
    rain: 'Yağış',
    precip: 'Yağış',
    precipitation: 'Miktar',
    wind: 'Rüzgâr',
    gusts: 'Hamle',
  },

  hourly: {
    title: hours => `Önümüzdeki ${hours} saat`,
    day: 'Gün',
    time: 'Saat',
    temperature: 'Sıcaklık',
    rain: 'Yağış',
    precip: 'Yağış',
    condition: 'Durum',
    wind: 'Rüzgâr',
    rainPeak: value => `en fazla ${value}`,
    dry: 'yağışsız',
  },

  compare: {
    place: 'Yer',
    now: 'Şimdi',
    feelsLike: 'Hissedilen',
    condition: 'Durum',
    wind: 'Rüzgâr',
    humidity: 'Nem',
    today: 'Bugün',
  },

  notes: {
    umbrellaNow: 'Şemsiye alın.',
    umbrellaFrom: time => `${time} sonrasında dışarıdaysanız şemsiye alın.`,
    sunscreen: uv => `Güneş kremi sürün: UV bugün ${uv} seviyesine çıkıyor.`,
    jacket: value => `Mont giyin: hissedilen ${value}.`,
    frost: (day, low) => `${day}: don bekleniyor, en düşük ${low}`,
    ice: day => `${day}: buzlanma olabilir`,
    heat: (day, high) => `${day}: aşırı sıcak, en yüksek ${high}`,
    dust: value => `Havada çöl tozu: ${value}`,
    unofficial: 'resmî uyarı değildir',
    officialWarnings: url => `Resmî uyarılar: ${url}`,
  },

  air: {
    title: 'Hava kalitesi',
    label: 'Hava kalitesi',
    europeanAqiLevels: {
      good: 'İyi',
      fair: 'Makul',
      moderate: 'Orta',
      poor: 'Kötü',
      'very-poor': 'Çok kötü',
      'extremely-poor': 'Son derece kötü',
    },
    usAqiLevels: {
      good: 'İyi',
      moderate: 'Orta',
      sensitive: 'Hassas gruplar için sağlıksız',
      unhealthy: 'Sağlıksız',
      'very-unhealthy': 'Çok sağlıksız',
      hazardous: 'Tehlikeli',
    },
    europeanAqi: value => `EAQI ${value}`,
    usAqi: value => `ABD AQI ${value}`,
    peak: (index, time) => `en yüksek ${index}${time ? `, saat ${time}` : ''}`,
    pm25: 'PM2,5',
    pm10: 'PM10',
    ozone: 'Ozon',
    nitrogenDioxide: 'NO₂',
    dust: 'Toz',
    pollen: 'Polen',
    pollenKinds: {
      alder: 'Kızılağaç',
      birch: 'Huş',
      grass: 'Çimen',
      mugwort: 'Pelin',
      olive: 'Zeytin',
      ragweed: 'Ambrosia',
    },
    pollenLevels: {
      none: 'yok',
      low: 'düşük',
      moderate: 'orta',
      high: 'yüksek',
      'very-high': 'çok yüksek',
    },
    pollenLine: (kind, level) => `${kind} poleni ${level}`,
    noPollen:
      'Burada polen tahmini yok: CAMS polen tahminini yalnızca Avrupa için, mevsiminde yapıyor.',
    pollenNone: 'Havada polen yok.',
    noData: 'Bu yer için hava kalitesi verisi yok.',
    noReading: 'Bu saat için henüz ölçüm yok.',
  },

  live: {
    quit: 'q çıkış',
    asOf: time => `${time} itibarıyla`,
    offline: time => `çevrimdışı · ${time} verisi`,
    tooSmall: 'Pencereyi büyütün.',
  },

  cli: {
    description:
      'Terminal, durum çubuğu ve yapay zekâ asistanları için hava durumu: verilerden çizilen gökyüzü, tahminler, hava kalitesi ve yerleri yan yana karşılaştırma. API anahtarı gerekmez.',
    headings: {
      'Usage:': 'Kullanım:',
      'Arguments:': 'Argümanlar:',
      'Options:': 'Seçenekler:',
      'Global Options:': 'Genel seçenekler:',
      'Commands:': 'Komutlar:',
    },
    examples: 'Örnekler:',
    helpChoices: choices => `şunlardan biri: ${choices}`,
    helpDefault: value => `varsayılan: ${value}`,
    options: {
      help: 'yardımı göster',
      helpCommand: 'bir komutun yardımını göster',
      version: 'sürümü göster',
      units: 'birim sistemi',
      lang: 'dil',
      json: 'betikler için JSON çıktısı',
      noColor: 'renksiz düz metin',
      compact: 'kısa çıktı',
      verbose: 'yapılanları stderr’e yaz',
      ascii: 'yalnızca ASCII, Unicode sembolleri yok',
      noCache: 'veriyi her seferinde yeniden çek',
      lat: 'şehir yerine enlem',
      lon: 'şehir yerine boylam',
      country: 'yalnızca bu ülkedeki yerler (ISO kodu, ör. TR)',
      days: 'gün sayısı, 1–16',
      hours: 'saat sayısı, 1–168',
      format:
        'durum çubukları için tek satır: wttr.in’in % kodları (%c %t %w …) ya da 1–4 hazır biçimleri',
      waybar:
        'Waybar özel modülü için JSON: --format satırı, ipucu metni ve CSS sınıfları',
      animate:
        'hava ya da ayar ne olursa olsun resmi canlandır (yalnızca terminalde)',
      noAnimate: 'ayar ne derse desin canlandırma',
      noPicture: 'yalnızca değerler, resim yok',
      simulate: 'gerçek durum yerine bunu göster, demo için',
      night: 'geceymiş gibi göster',
    },
    arguments: {
      city: 'yer adı; kesin olmak için ülkeyi ekleyin: "Paris, Fransa"',
      cities: 'iki ya da daha fazla yer; boşluk içerenleri tırnak içine alın',
      shell: 'bash, zsh ya da fish',
      key: 'city, units, lang, animation, theme ya da picture',
      value: 'yeni değer',
      favorite: '"fav list" çıktısındaki ad ya da numara',
    },
    commands: {
      now: 'şu anki hava durumu',
      forecast: 'günlük tahmin',
      hourly: 'grafikli saatlik tahmin',
      compare: 'yerleri yan yana karşılaştır',
      air: 'hava kalitesi ve polen',
      live: 'tam ekran canlı hava durumu; q ile çıkılır',
      mcp: 'yapay zekâ asistanlarına hava durumu araçları sun (Model Context Protocol, stdio)',
      config: 'ayarları göster ya da değiştir',
      configList: 'tüm ayarları göster',
      configGet: 'bir ayarı göster',
      configSet: 'bir ayarı değiştir',
      configUnset: 'bir ayarı varsayılana döndür',
      configReset: 'tüm ayarları varsayılana döndür',
      configPath: 'ayarların nerede saklandığını göster',
      fav: 'favori yerleri yönet',
      favAdd: 'favori ekle',
      favRemove: 'favori sil',
      favList: 'favorileri listele',
      completion: 'kabuk tamamlama betiğini yazdır',
      cache: 'önbelleği yönet',
      cacheInfo: 'önbellekte kaç yanıt olduğunu ve yaşlarını göster',
      cacheClear: 'önbelleği temizle',
      cachePath: 'önbelleğin nerede saklandığını göster',
    },

    fetching: 'Hava durumu alınıyor…',
    choosePlace: query => `Hangi “${query}”?`,
    bestGuess: (place, query, example) =>
      `${place} gösteriliyor. “${query}” adında başka yerler de var: “${example}” gibi bir ülke ya da bölge ekleyin.`,
    orUseCountry: 'Ya da --country kullanın.',
    invalidEnvUrl: (variable, value) =>
      `${variable} şifre içermeyen tam bir http(s) adresi olmalı; “${value}” değil.`,
    staleService: (time, age) =>
      `Hava durumu servisi yanıt vermiyor: ${time} verisi gösteriliyor (${age}).`,
    argumentNames: {
      command: 'komut',
      place: 'yer adı',
      places: 'yer adları',
      shell: 'kabuk',
      key: 'ayar adı',
      value: 'değer',
      favorite: 'favori',
    },
    staleData: (time, age) =>
      `Çevrimdışı: ${time} verisi gösteriliyor (${age}).`,
    minutesAgo: minutes => `${minutes} dakika önce`,
    hoursAgo: hours => `${hours} saat önce`,
    daysAgo: days => `${days} gün önce`,
    noCity:
      'Hangi yer? “skycast now İstanbul” deneyin ya da varsayılan bir yer seçin: “skycast config set city İstanbul”.',
    placeFromTimeZone: (place, zone) =>
      `Yer verilmedi: saat diliminize (${zone}) göre ${place} gösteriliyor. Kendi yerinizi “skycast config set city <yer>” ile seçin.`,
    noPlaceInTimeZone: zone =>
      `${zone} saat dilimi için gösterilecek bir yer yok`,
    latLonPair: '--lat ve --lon birlikte kullanılır.',
    cityOrCoordinates:
      'Ya bir yer adı ya da --lat/--lon verin, ikisini birden değil.',
    invalidLatitude: value => `“${value}” -90 ile 90 arasında bir enlem değil.`,
    invalidLongitude: value =>
      `“${value}” -180 ile 180 arasında bir boylam değil.`,
    invalidInteger: (value, min, max) =>
      `“${value}” ${min} ile ${max} arasında bir tam sayı değil.`,
    invalidCountry: value =>
      `“${value}” iki harfli bir ülke kodu değil (TR, DE, US…).`,
    formatUnknown: (code, codes) =>
      `“%${code}” bir biçim kodu değil. Kodlar: ${codes}; yüzde işareti için %% yazın.`,
    simulateUnknown: (value, conditions) =>
      `“${value}”, --simulate için bir durum değil. Durumlar: ${conditions}.`,
    liveNeedsTerminal:
      'skycast live bir terminal ister: boru ya da yönlendirme olmadan çalıştırın.',
    formatWithJson: '--format ile --json birlikte kullanılamaz.',
    waybarWithJson: '--waybar ile --json birlikte kullanılamaz.',
    compareNeedsTwo: 'Karşılaştırma için en az iki yer gerekir.',
    compareTooMany: max =>
      `Tek seferde en fazla ${max} yer karşılaştırılabilir.`,
    compareFailed: (query, reason) => `${query}: ${reason}`,
    didYouMean: command => `“skycast ${command}” mı demek istediniz?`,

    errors: {
      notFound: query =>
        `“${query}” adında bir yer bulunamadı. Yazımı kontrol edin ya da ülkeyi ekleyin: “${query}, TR”.`,
      network: host =>
        `${host} adresine ulaşılamadı. Bağlantınızı kontrol edin; son sonuçlar çevrimdışı kullanım için saklanır.`,
      timeout: host =>
        `${host} zamanında yanıt vermedi. Biraz sonra yeniden deneyin.`,
      upstream: (status, reason) =>
        `Hava durumu servisi bir hata döndürdü (${status}): ${reason}`,
      rateLimited:
        'Hava durumu servisine çok fazla istek gönderildi. Bir dakika bekleyip yeniden deneyin.',
      invalidResponse:
        'Hava durumu servisi skycast’in anlamadığı bir yanıt gönderdi. Daha sonra yeniden deneyin.',
      configInvalidJson: path =>
        `${path} ayar dosyası geçerli bir JSON değil. Dosyayı düzeltin ya da “skycast config reset” çalıştırın; eski dosya yedek olarak saklanır.`,
      configInvalidValue: (path, key) =>
        `${path} içindeki “${key}” ayarı geçerli değil. “skycast config set” ile değiştirin ya da “skycast config reset” çalıştırın; favoriler korunur.`,
      configUnreadable: (path, code) =>
        `skycast ${path} dosyasını okuyamıyor (${code}). Dosya izinlerini kontrol edin.`,
      configNotAFile: path =>
        `${path} bir dosya olmalı ama bir klasör. Başka bir yere taşıyın.`,
      storage: (path, reason) =>
        `skycast ${path} dosyasına yazamadı (${reason}). Klasörün var olduğunu ve yazılabilir olduğunu kontrol edin.`,
      notFoundQualified: query =>
        `“${query}” adında bir yer bulunamadı. Yazımı kontrol edin.`,
      internal: message => `Bir şeyler ters gitti: ${message}`,
      verboseHint:
        'Ayrıntılar için --verbose ile yeniden çalıştırın ve lütfen bildirin: https://github.com/mylcin/skycast/issues',
      unknownOption: option => `bilinmeyen seçenek: ${option}`,
      unknownCommand: command => `bilinmeyen komut: “${command}”`,
      missingArgument: name => `${name} eksik`,
      optionMissingValue: option => `${option} için bir değer gerekli`,
      tooManyArguments: 'fazla argüman',
      invalidChoice: (value, choices) =>
        `“${value}” geçerli değil, şunlardan biri olmalı: ${choices}`,
      suggestion: options => `${options} mı demek istediniz?`,
    },

    config: {
      notSet: 'ayarlanmadı',
      automatic: value => `${value} (otomatik)`,
      fromEnv: (value, variable) => `${value} (${variable} değişkeninden)`,
      saved: (key, value) => `${key} artık ${value}.`,
      cleared: key => `${key} varsayılana döndü.`,
      reset: favorites =>
        favorites === 0
          ? 'Ayarlar varsayılana döndü.'
          : `Ayarlar varsayılana döndü; ${favorites} favori korundu.`,
      resetBackup: path => `Ayarlar varsayılana döndü. Eski dosya: ${path}`,
      invalidValue: (key, value, allowed) =>
        `“${value}”, ${key} için geçerli değil. Şunlardan birini kullanın: ${allowed}.`,
    },

    favorites: {
      added: place => `${place} favorilere eklendi.`,
      alreadyAdded: place => `${place} zaten favorilerde.`,
      removed: place => `${place} favorilerden çıkarıldı.`,
      notFound: ref =>
        `“${ref}” ile eşleşen bir favori yok. “skycast fav list” ile bakın.`,
      ambiguous: ref =>
        `“${ref}” birden fazla favoriyle eşleşiyor. “skycast fav list” çıktısındaki numarasıyla silin.`,
      empty:
        'Henüz favori yok. “skycast fav add İstanbul” ile ekleyebilirsiniz.',
    },

    home: {
      empty:
        '“skycast config set city İstanbul” ile varsayılan bir yer seçin ya da “skycast fav add Paris” ile favori ekleyin; sonra yalnızca “skycast” yazmanız yeterli.',
    },

    cacheCleared: count => `Önbellekten ${count} yanıt silindi.`,
    cacheInfo: {
      location: 'Konum',
      responses: 'Yanıtlar',
      none: 'yok',
      newest: 'En yeni',
      oldest: 'En eski',
    },
  },

  coordinates: (latitude, longitude) => `${latitude}, ${longitude}`,
  north: 'K',
  south: 'G',
  east: 'D',
  west: 'B',
};
