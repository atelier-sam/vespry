Vespry, Discord sohbetlerini kendi bilgisayarındaki bir .zip dosyasına kaydeder: sunucular, kanallar, konular, forumlar, özel mesajlar ve grup sohbetleri; görselleri, videoları, sesli mesajları ve dosyalarıyla birlikte.

Discord'un kendi veri talebi yalnızca senin yazdığın mesajları içerir. Vespry sohbetin tamamını, yanıtlar dahil, saklar.

**Nasıl çalışır**

1. {{browser}} içinde discord.com'u aç ve her zamanki gibi giriş yap.
2. Discord'un sağ üstündeki Vespry düğmesine tıkla. Sayfanın üzerinde bir panel açılır.
3. Kaydetmek istediğin kanalları veya sohbetleri işaretle, istersen önce oku.
4. Biçimleri seç ve başlat. .zip dosyası indirilenlerine düşer.

Hesap oluşturman ya da jeton kopyalaman gerekmez. İlk seferde kısa bir tur sana her şeyi gösterir.

**Ne elde edersin**

- Orijinal sohbet gibi düzenlenmiş, görseller dahil her tarayıcıda çevrimdışı açılan HTML sayfaları
- Betikler ve yapay zekâ araçları için belgelenmiş biçimde JSON
- Tablolar için CSV, düz okuma için TXT
- Excel çalışma kitapları, HTML sayfasından tek tıkla PDF, yalnızca medya dışa aktarımı ve bir sunucunun tüm emojileri ile çıkartmaları
- Tek bir dışa aktarmada birden çok biçim, medya klasörlere ayrılmış hâlde

**Uzun dışa aktarmalar için tasarlandı**

- Her mesaj grubu gelir gelmez diske yazılır. Bir sekme kapanırsa veya tarayıcı çökerse dışa aktarma son gruptan devam eder.
- Aynı sunucunun yeni bir dışa aktarması yalnızca bir öncekinden sonra paylaşılanları alır.
- Bir Discord sekmesi açık olduğu sürece günlük veya haftalık yedekler kendiliğinden çalışır.
- Çok büyük kanallar 5.000, 10.000 veya 25.000 mesajlık dosyalara bölünebilir.

**Yalnızca önemli olanı tut**

- Tarihe, yazara, anahtar kelimeye, bahsetmeye, sabitlenmiş mesajlara, görsellere, videolara, çıkartmalara veya bağlantılara göre filtrele
- Filtreleri VE, VEYA ve DEĞİL ile birleştir
- Önizlemede mesajları tek tek işaretle
- .zip dosyasına AES-256 parolası koy

**Kendi mesajlarını toplu sil**

- Bir sunucuda, seçtiğin kanallarda veya özel mesajlarında mesajlarını sil ya da yeniden yaz, tepkilerini kaldır
- Tarih, kelime, ek veya bağlantıya göre süz; sabitlenenler varsayılan olarak korunur
- Önizlemeyi (en fazla 20 mesaj) ve toplamı görüp onay kelimesini yazmadan hiçbir şey değişmez
- İstersen önce bir .zip kopyası: bir mesaj veya ek eksikse hiçbir şey silinmez. Emojiler, çıkartmalar ve küçük resimler eksik olabilir
- Bilerek yavaş. Discord'un en yakından izlediği şey toplu silmedir

**Vespry bu izinleri neden istiyor**

{{permissions}}

**Verilerine ne olur**

Mesajların indirdiğin dosyaya gider, başka hiçbir yere gitmez. Hiçbir Vespry sunucusu onları almaz. Discord oturumun tarayıcında kalır. Reklam, analiz ya da takip yoktur.

Panel açıldığında Vespry, destekçilerin herkese açık listesini ve katkı bilgilerini yükler. Bu isteklerde senin veya Discord hesabın hakkında hiçbir şey yoktur. Kontrol etmek istersen kaynak kodu herkese açıktır ve gizlilik politikası eklentinin kurduğu her bağlantıyı listeler.

**Dışa aktarmadan önce bunu oku**

Discord'un kullanım şartları bir kullanıcı hesabının otomatikleştirilmesine izin vermez. Mart 2026'dan beri bazı kişiler, dışa aktarma araçlarını kullandıktan sonra zorla oturumun kapatılmasından hesabın askıya alınmasına kadar yaptırımlarla karşılaştıklarını bildirdi. Vespry varsayılan olarak yavaş çalışır: aynı anda tek kanal, okumalar arasında 1,5 ile 3,5 saniye ve her 40 ile 50 dakikada bir yaklaşık on dakikalık mola. İlk reddedilişte durur ve nedenini söyler.

Bu riski azaltır, ortadan kaldırmaz ve hiçbir araç bunu garanti edemez. Vespry ilk dışa aktarmandan önce onayını ister. Hiçbir riski göze alamıyorsan Discord'un kendi talebini kullan: Ayarlar, Veri & Gizlilik, Verilerini iste.

**Sorular**

*Ne kadar sürer?* 10.000 mesaj için yaklaşık dört dakika, bir de görseller ve videolar. Bilerek yavaştır.

*Silinmiş mesajları geri getirebilir mi?* Hayır. Çalıştırdığın anda Discord'da ne varsa onu kaydeder.

*Rolleri ve izinleri kaydeder mi?* Hayır. Mesajları ve dosyaları kaydeder, sunucunun yapısını değil.

*PDF üretebilir mi?* Evet. HTML sayfasını aç ve üstteki “Yazdır veya PDF olarak kaydet” düğmesine bas.

*Ücretsiz mi?* Evet, tamamı ve mesaj sınırı olmadan. İşine yaradıysa bağış bırakabilirsin. Hiçbir şeyin kilidini açmaz.

**Kim yapıyor**

Vespry'yi Fransa'da bağımsız bir geliştirici olan Samuel Muselet yazıyor ve şirketi L'Atelier de Sam yayımlıyor. Kod, MIT lisansıyla açık kaynaklıdır. Bir şey çalışmazsa bana GitHub'dan yaz, okurum.

- Web sitesi ve rehberler: https://vespry.atelier-sam.fr
- Hesap yasakları hakkında bildiklerimiz: https://vespry.atelier-sam.fr/guides/discord-export-ban-risk/
- Gizlilik politikası: https://vespry.atelier-sam.fr/privacy/
- Kaynak kodu: https://github.com/atelier-sam/vespry
- Sorun bildir: https://github.com/atelier-sam/vespry/issues

Arayüz 15 dilde: İngilizce, Fransızca, Almanca, İspanyolca, İtalyanca, Portekizce, Felemenkçe, Lehçe, Fince, Türkçe, Rusça, Japonca, Korece, Çince ve Hintçe.

Vespry bağımsızdır. Discord Inc. ile bir bağlantısı yoktur ve Discord Inc. tarafından onaylanmamıştır.
