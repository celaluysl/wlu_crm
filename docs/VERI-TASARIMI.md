# Welistup CRM: Veri Tasarımı

Durum: **tasarım kararları verildi** (4 Aralık 2026). Aşama 1 ve 2'nin tabloları kuruldu.

Bu belge bütün bölümlerin tablolarını ve değişmez kurallarını tek yerde toplar. Amaç, şemanın parça parça büyümesini önlemek: ilk canlı sürümün bütün tabloları burada, tek başlangıç dosyasıyla kurulur.

Kaynaklar: bugünkü Welistup sistemi (58 tablo) ve Mobitek CRM (yaklaşık 150 tablo). İkisinden de kod alınmadı; kurallar alındı.

## 1. Genel kurallar

Her tablo için geçerlidir.

| Kural | Açıklama |
| --- | --- |
| Kimlik | Her tabloda `id uuid`, `created_at`, `updated_at`, `created_by` |
| Silme yok | Kayıt silinmez, `archived_at` ile arşivlenir. Para kayıtları arşivlenmez, ters kayıtla düzeltilir |
| Para | `numeric(14,2)` tutar ve yanında `currency` sütunu. Ondalıklı sayı (float) hiçbir yerde yok |
| Para birimi | Şimdilik yalnızca `TRY`. Sütun baştan var; döviz eklenince tablo değişmez |
| Farklı para birimleri | Asla aynı toplamda toplanmaz; her rapor para birimi başına ayrı satır verir |
| Listeler | Tür, kaynak, kategori gibi seçenekler kodda değil tabloda durur ve ayarlardan yönetilir |
| Durum alanları | Elle yazılan durum yok; hesaplanabilen her durum (ödendi, gecikti) kayıtlardan türetilir |
| Yetki | Her tabloda veritabanı kuralı (RLS) açık. Kural rol adına değil izin anahtarına bakar |
| Okuma izni silme izni vermez | Her işlem (okuma, ekleme, değiştirme) için ayrı kural yazılır |
| Fonksiyonlar | Her veritabanı fonksiyonunun kimin çağırabileceği açıkça verilir; varsayılan herkese kapalıdır |
| Sistem kayıtları | Kasa veya rol adıyla aranmaz; değişmeyen bir `key` sütunuyla bulunur |
| İşlem kaydı | Her ekleme ve değişiklik `activity_logs` tablosuna düşer |

## 2. Temel (Aşama 1)

| Tablo | Ne tutar? |
| --- | --- |
| `profiles` | Kullanıcı: ad, e-posta, telefon, aktif mi |
| `roles` | Rol: `key`, ad |
| `permissions` | İzin anahtarı: `key`, bölüm, açıklama |
| `role_permissions` | Rolün izinleri |
| `profile_roles` | Kişinin rolleri; bir kişide birden fazla rol olabilir |
| `partners` | Ortak: hangi kullanıcı, aktif mi |
| `activity_logs` | Kim, ne zaman, hangi kayıtta, ne yaptı |
| `files`, `file_categories` | Dosya ve hangi kayda bağlı olduğu |
| `notifications` | Kişiye giden bildirim, okundu mu |
| `app_settings` | Şirket bilgisi, belge numara düzeni, genel ayarlar |
| `document_counters` | Teklif, proforma numara sayaçları |
| `cron_runs` | Her otomatik işin her çalışması: başladı, bitti, hata |

Kurallar:

- Kullanıcı yalnızca davetle oluşur; açık kayıt kapalıdır.
- Kimse kendi rolünü değiştiremez.
- Rol verme ve şifre sıfırlama ayrı izinlerdir; ekip yönetme izni bunları içermez.
- Başlangıç rolleri: ortak, yönetici, muhasebe, satış, operasyon, ekip üyesi.

Uygulama notları (`supabase/migrations/20261202221331_temel.sql`):

- `activity_logs` ve `cron_runs` genel kuraldaki `created_by` sütununu taşımaz. İşlem kaydında yapan kişi `actor_id` sütunundadır; otomatik işleri sunucu yazar.
- Bildirimler, belge sayaçları ve otomatik iş kayıtları işlem kaydına düşmez.
- Rol ve izin eşleştirmeleri (`role_permissions`, `profile_roles`) arşivlenmez, silinir; silme işlem kaydına düşer.
- `activity_logs` ve `files` satırı bir izin anahtarı taşıyabilir (`required_permission`); doluysa satırı yalnızca o izne sahip olanlar görür. Faturasız kayıtların işlem kaydı ve dosyaları böyle gizlenecek.
- Dosyanın kendisi özel `files` kovasında durur (en çok 20 MB). Depodaki nesneyi yalnızca `files` satırını görebilen kişi okur; indirme bir dakikalık imzalı adresle yapılır. Depodan silme ve üzerine yazma kuralı yoktur: dosya kaldırılınca kaydı arşivlenir ve indirilemez olur. Göreve bağlı dosyayı yalnızca görevi görebilen kişi görür. Şimdilik müşteriye ve göreve dosya bağlanabiliyor.
- Bu aşamanın izin anahtarları: `team.manage`, `roles.manage`, `users.reset_password`, `partners.manage`, `settings.manage`, `activity.view`, `system.view`, `files.view`, `files.manage`.

## 3. Müşteri ve hizmet (Aşama 2)

Proje katmanı yok. Ana kayıt, müşterinin aldığı hizmettir.

| Tablo | Ne tutar? |
| --- | --- |
| `clients` | Müşteri: ad, unvan, vergi bilgisi, tür, kaynak, sorumlu, müşteriye özel KDV oranı |
| `client_types`, `client_sources` | Ayarlardan yönetilen listeler |
| `client_contacts` | Müşterinin yetkilileri |
| `services`, `service_categories` | Hizmet kataloğu |
| `client_services` | Müşterinin aldığı hizmet: başlangıç, bitiş, dönem (aylık, tek seferlik, yıllık, özel), sorumlu |
| `client_service_prices` | Tarihli fiyat: tutar, para birimi, geçerlilik başlangıcı, hesap türü (faturalı veya faturasız), KDV oranı, tutarın KDV dahil olup olmadığı |
| `client_service_members` | Hizmette çalışan ekip |
| `client_service_pauses` | Durdurma ve yeniden başlatma aralıkları |
| `hosting_details` | Hosting hizmetinin ek bilgisi: alan adı, sağlayıcı, yenileme tarihi |

Kurallar:

- Fiyat değişince eski satır değişmez, yeni tarihli satır eklenir.
- Fiyat ayrı tabloda durduğu için fiyatı görme izni ayrı verilebilir.
- Hizmetin durumu (aktif, durduruldu, bitti) tarihlerden hesaplanır.
- Durdurulan dönem için alacak üretilmez.

Uygulama notları (`supabase/migrations/20261202224233_musteri_hizmet_satis.sql`):

- **Hesap türü fiyat satırındadır, hizmet satırında değil.** Hizmeti gören ekip üyesi faturalı ve faturasız ayrımını görememelidir; bu yüzden hesap türü fiyatla birlikte, ayrı izin isteyen tabloda durur. Faturasız fiyat satırını ve işlem kaydını yalnızca `finance.uninvoiced` sahibi görür. Hesap türü değişince yeni tarihli fiyat satırı eklenir.
- **Fiyat girmek için KDV ayarı seçilmiş olmalıdır.** Satır, girildiği andaki `prices_include_vat` ayarını kendi üzerine yazar; ayar sonradan değişse de eski satırların anlamı değişmez. Faturasız fiyatta KDV oranı sıfırdır.
- **Hosting maliyeti `hosting_details` içinde durmaz;** Aşama 3'te tedarikçi tablolarından geçer.
- **Ekip üyesi** müşteri listesini görmez; yalnızca ekibinde olduğu hizmeti, o hizmetin müşterisini ve yetkililerini görür.
- Durdurma aralıkları çakışamaz. Hizmetin durumu `client_service_statuses`, bugünkü fiyatı `client_service_current_prices` görünümünden okunur.
- Müşteri türleri, kaynakları ve hizmet kategorileri boş başlar; ayarlardan doldurulur.

Bugünkü sistemden fark: hosting ayrı bir bölüm değil, yıllık dönemli bir hizmettir. Alacağı, tahsilatı ve tedarikçi maliyeti diğer hizmetlerle aynı tablolardan geçer; üç ayrı hosting tablosu kalkar.

## 4. Satış (Aşama 2)

| Tablo | Ne tutar? |
| --- | --- |
| `leads` | Potansiyel müşteri: iletişim, kaynak, aşama, sorumlu |
| `lead_stages` | Ayarlardan yönetilen aşamalar |
| `lead_activities` | Arama, toplantı, not |
| `lead_services` | İlgilendiği hizmetler |
| `offers` | Teklif: numara, lead veya müşteri, durum |
| `offer_revisions` | Teklifin her sürümü; gönderilen sürüm değişmez |
| `offer_revision_items` | Kalemler: hizmet, tutar, dönem |
| `proformas`, `proforma_items` | Proforma; müşterisi olmayan kişiye de kesilebilir |

Kurallar:

- Kazanılan teklif tek işlemle müşteriye ve hizmetlere dönüşür; veri yeniden girilmez.
- Gönderilmiş bir teklif sürümü değiştirilemez, yeni sürüm açılır.

Uygulama notları:

- Teklifin durumu (taslak, gönderildi, kazanıldı, kaybedildi) elle yazılmaz; `offer_statuses` görünümünde tarihlerden türetilir.
- Teklif ve proforma numarası veritabanında verilir (ör. `TKL-2026-0001`); elle yazılamaz.
- Çevirme işlemi `convert_offer` fonksiyonudur ve çağıranın kendi yetkisiyle çalışır. Hizmetler faturalı açılır; hesap türünü sonradan yalnızca ortak değiştirir. Katalogdaki bir hizmete bağlı olmayan teklif kalemi hizmete dönüşmez; sayısı sonuçta bildirilir.
- Kesinleştirilen proforma ve kalemleri değişmez.
- Lead'in kaynağı için müşteri kaynakları listesi (`client_sources`) kullanılır.

## 5. Para (Aşama 3 ve 4)

### 5.1. Temel fikir: kasa defteri

Bugünkü sistemde bakiyeler birkaç tablodan ve bir geçiş tarihinden hesaplanıyor. Yeni sistemde tek kaynak vardır: **kasa defteri**.

- Bir kasaya giren ve çıkan her kuruş `ledger_entries` tablosunda bir satırdır.
- Kasa bakiyesi bu satırların toplamıdır; başka yerde bakiye tutulmaz.
- Satır değiştirilmez ve silinmez. Hata, ters satırla düzeltilir.
- Tahsilat, gider, maaş, tedarikçi ödemesi, transfer ve kâr dağıtımı kendi tablosuna yazılır ve aynı işlemde deftere satır düşer.

### 5.2. İki hesap: faturalı ve faturasız

- Her kasa bir hesap türüne aittir: `invoiced` (faturalı) veya `uninvoiced` (faturasız).
- Her hizmet, alacak, gider ve ödeme de bir hesap türü taşır.
- Para yalnızca kendi türündeki kasaya girer. Faturalı bir alacağın tahsilatı faturasız kasaya yazılamaz.
- Türler arası para geçişi yalnızca açık bir transfer kaydıyla olur ve ortak izni ister.
- Faturasız kayıtları yalnızca ortaklar görür. Bu kural veritabanında uygulanır; ekranda gizlemek yeterli sayılmaz.
- Her rapor iki türü ayrı gösterir. Birleşik toplamı yalnızca ortaklar görür.

### 5.3. Tablolar

| Tablo | Ne tutar? |
| --- | --- |
| `accounts` | Kasa: `key`, ad, tür (banka, nakit, kart), hesap türü, para birimi, aktif mi |
| `ledger_entries` | Defter satırı: kasa, tarih, tutar (artı giriş, eksi çıkış), tür, kaynak kayıt, hangi satırın tersi olduğu |
| `transfers` | Kasalar arası transfer; deftere iki satır düşer |
| `receivables` | Alacak: hizmet, dönem, vade, hesap türü, KDV'siz tutar, KDV oranı, KDV, toplam |
| `invoices` | Fatura: numara, tarih, KDV'siz tutar, KDV oranı, KDV, toplam |
| `invoice_receivables` | Faturanın karşıladığı alacaklar |
| `payments` | Tahsilat: müşteri, kasa, tarih, tutar |
| `payment_allocations` | Tahsilatın hangi alacağa ne kadar sayıldığı |
| `collection_activities` | Tahsilat takibi: arama, söz, not |
| `expenses`, `expense_categories` | Gider |
| `recurring_expense_templates` | Tekrarlayan gider |
| `other_incomes` | Hizmet dışı gelir |
| `vendors` | Tedarikçi |
| `vendor_assignments` | Hangi hizmette hangi tedarikçi, hangi tutarla |
| `vendor_accruals` | Tedarikçinin dönemlik hakedişi |
| `vendor_payments`, `vendor_payment_allocations` | Tedarikçi ödemesi ve hangi hakedişe sayıldığı |
| `salary_configs` | Kişinin tarihli maaşı |
| `payroll_entries` | Dönemlik maaş borcu |
| `payroll_payments` | Maaş ödemesi |
| `partner_shares` | Ortağın tarihli kâr payı yüzdesi |
| `periods` | Ay: açık veya kapalı |
| `period_closes` | Her kapanış çalışması: kim, ne zaman, hesaplanan tutarlar, geçerli mi |
| `profit_distributions` | Kapanışta her ortağa, hesap türü başına düşen pay |

### 5.4. Değişmez kurallar

Veritabanında uygulanır; uygulama koduna bırakılmaz.

1. Bir hizmet için aynı döneme iki alacak üretilemez.
2. Bir alacağa sayılan tahsilatların toplamı alacağı aşamaz.
3. Bir tahsilatın dağıtılan kısmı tahsilat tutarını aşamaz. Dağıtılmayan kısım müşterinin alacak bakiyesidir; ayrı tabloda tutulmaz, hesaplanır.
4. Alacağın durumu (bekliyor, kısmi, ödendi, gecikti) hesaplanır, elle yazılmaz.
5. Kapalı bir aya tarihli hiçbir defter satırı eklenemez. İstisna yok; bütün ödeme işlemleri aynı kontrolden geçer.
6. Defter satırı değiştirilemez ve silinemez.
7. Kasa ile satırın para birimi ve hesap türü aynı olmalıdır.
8. Ortak paylarının toplamı her tarihte tam 100 olmalıdır. Sistem payları kendiliğinden düzeltmez; toplam tutmuyorsa kayıt reddedilir.

### 5.5. Ay kapanışı

Kapanış tek bir veritabanı işlemidir ve dört adımdan oluşur:

1. **Kontrol:** Dönemin alacakları üretilmiş mi, maaşlar girilmiş mi, tedarikçi hakedişleri tamam mı. Eksik varsa kapanış başlamaz.
2. **Önizleme:** Gelir, gider, maaş, kâr ve ortak payları hesap türü başına hesaplanır ve gösterilir. Hiçbir şey yazılmaz.
3. **Kapatma:** Sonuç `period_closes` tablosuna yazılır, kâr dağıtımı kaydedilir, ay kilitlenir.
4. **Kilit:** Ay kapalıyken o aya hiçbir para kaydı girilemez.

Yeniden açma:

- Ayrı bir izindir ve yalnızca ortaklarda bulunur.
- Kapanışın deftere yazdığı her satır ters satırla geri alınır. Bugünkü sistemde yeniden açma yalnızca durumu değiştiriyor, transferleri geri almıyor; bu hata buradan kaynaklanıyordu.
- Eski kapanış kaydı silinmez, geçersiz işaretlenir. Tekrar kapatınca yeni kayıt oluşur.

Ortaklar için:

- Üç ortak var; kâr payları eşit, maaşları farklı.
- Ortağın maaşı diğer maaşlar gibi giderdir ve kârdan önce düşülür.
- Kâr payı kapanışta hesaplanır; ortağa ödenmesi ayrı bir defter kaydıdır.

## 6. Operasyon (Aşama 5)

| Tablo | Ne tutar? |
| --- | --- |
| `tasks` | Görev: başlık, hizmet veya müşteri, durum, öncelik, bitiş tarihi |
| `task_assignees` | Görevliler |
| `task_comments` | Yorumlar |
| `task_checklist_items` | Kontrol listesi |
| `labels`, `task_labels` | Etiketler |
| `recurring_task_templates` | Tekrarlayan görev şablonu ve görevlileri |
| `reports` | Müşteri raporu takibi: hizmet, dönem, durum, gönderim tarihi |
| `time_entries` | Çalışılan süre |

Kurallar:

- Tekrarlayan görev aynı dönem için bir kez üretilir.
- Ekip üyesi yalnızca atandığı hizmetlerin görevlerini ve raporlarını görür.

## 7. İlk sürümde olmayan tablolar

SEO (kelime, Google verileri, backlink, içerik), müşteri girişi, lead havuzu, site analizi, teslimat ve kontenjan, toplantı, sohbet. Bunlar ilk canlı sürümden sonra kendi tasarım belgesiyle eklenir. Şimdiki tablolar bunlara engel olmayacak şekilde kuruldu: hepsi `client_services` kaydına bağlanır.

## 8. İzin anahtarları

Her bölümde `görme` ve `yönetme` ayrıdır. Para tarafında ek anahtarlar:

| Anahtar | Ne sağlar? | Başlangıçta kimde? |
| --- | --- | --- |
| `clients.view` | Bütün müşterileri ve hizmetleri görme | Ortak, yönetici, muhasebe, satış, operasyon |
| `clients.manage` | Müşteri ve hizmet ekleme, düzenleme | Ortak, yönetici, satış |
| `sales.view`, `sales.manage` | Lead, teklif, proforma | Ortak, yönetici, satış |
| `prices.view` | Hizmet fiyatlarını görme | Ortak, yönetici, muhasebe, satış |
| `prices.manage` | Hizmet fiyatı girme | Ortak, yönetici, satış |
| `finance.view` | Faturalı para kayıtlarını görme | Ortak, yönetici, muhasebe |
| `finance.manage` | Tahsilat, gider, ödeme girme | Ortak, muhasebe |
| `finance.uninvoiced` | Faturasız kayıtları görme ve girme | Yalnızca ortak |
| `receivables.convert_type` | Tek bir alacağı diğer hesap türüne çevirme | Ortak |
| `accounts.manage` | Kasa açma, transfer | Ortak |
| `payroll.view`, `payroll.manage` | Maaşlar | Ortak |
| `period.close` | Ay kapatma | Ortak |
| `period.reopen` | Ay yeniden açma | Ortak |
| `team.manage` | Davet, kişi bilgisi | Ortak, yönetici |
| `roles.manage` | Rol ve izin verme | Ortak |

## 9. Verilen tasarım kararları

3 Aralık 2026'da verildi.

1. **Hosting ayrı bölüm değil**, yıllık dönemli hizmettir (bölüm 3).
2. **Hesap türü hizmette belirlenir**, alacak onu devralır. Tek bir alacak, hizmetin türü değişmeden diğer türe çevrilebilir. Koşullar: yalnızca ortak yapabilir (`receivables.convert_type`), alacağa tahsilat veya fatura bağlanmamış olmalıdır, çevirme işlem kaydına düşer.
3. **Ortak maaşı gider sayılır**, kârdan önce düşülür (bölüm 5.5).
4. **KDV (4 Aralık 2026'da verildi):**
   - Fiyatlar **KDV hariç** girilir (`prices_include_vat = false`).
   - **Ay sonu hesabı baştan sona KDV dahil tutarlarla yapılır.** Alacak, tahsilat, gelir ve kâr KDV dahil hesaplanır. Devlete ödenen KDV ayrı bir gider olarak girilir ve kârdan o yolla düşer. KDV'siz tutar ve KDV yine de saklanır; raporda ayrı gösterilebilir.
   - **KDV oranı müşteriye göre değişebilir.** Oran müşteride bir kez yazılır (`clients.default_vat_rate`); o müşterinin yeni fiyat satırları oranı kendiliğinden alır. Müşteride oran yoksa hizmet kataloğundaki oran geçerlidir. Fiyat satırında açıkça verilen oran hepsinden önce gelir. Oran fiyat satırına yazıldığı için müşterinin oranı sonradan değişse de eski dönemler değişmez.
   - Tablolar `net_amount`, `vat_rate`, `vat_amount`, `gross_amount` sütunlarının dördünü de tutar. Faturasız kayıtlarda KDV oranı sıfırdır.
5. **Muhasebeci faturasız kayıtları görmez** (yalnızca ortaklar). Muhasebeci eklendiğinde yeniden sorulacak.

Açık kalan tasarım kararı yok. Kâr hesabı kullanıcı kararıyla **nakit esasına** çevrildi (4 Aralık 2026); ayrıntısı bölüm 11'de.

## 10. Aşama 3 uygulama notları (4 Aralık 2026)

Kuruldu: `accounts`, `periods`, `ledger_entries`, `transfers`, `receivables`, `invoices`, `invoice_receivables`, `payments`, `payment_allocations`, `collection_activities`, `expense_categories`, `expenses`, `other_incomes`. Sonradan eklenenler: `vendors`, `vendor_assignments`, `vendor_accruals`, `vendor_payments`, `vendor_payment_allocations`, `salary_configs`, `payroll_entries`, `payroll_payments`, `recurring_expense_templates`.

Kullanıcıya sorulmadan verilen kararlar. Yanlışsa değiştirilir; hiçbiri veri kaybettirmez.

1. **Alacak üretimi.** Aylık hizmet her ay, yıllık hizmet başlangıç ayının yıl dönümünde, özel dönemli hizmet N ayda bir, tek seferlik hizmet yalnızca başladığı ay alacak üretir. İlk ay için gün hesabı (kıst) yapılmaz; tam tutar yazılır.
2. **Vade.** Üretilen alacağın vadesi dönemin ilk günüdür; sonradan değiştirilebilir.
3. **Durdurma.** Yalnızca ayın tamamında durdurulmuş hizmete alacak üretilmez. Ay içinde kısmen durdurulan hizmet tam tutarla alacak üretir.
4. **Tahsilat eşleştirme.** Girilen tahsilat, müşterinin aynı hesap türündeki açık alacaklarına vadesi en eski olandan başlayarak kendiliğinden sayılır. Artan kısım müşterinin alacak bakiyesi olarak görünür.
5. **Düzeltme.** Tahsilat, gider, gelir ve transferin tutarı, tarihi ve kasası sonradan değiştirilemez. Hata, kayıt iptal edilip yeniden girilerek düzeltilir; iptal deftere ters satır düşer. Ters satır, özgün kaydın ayı açıksa aynı tarihe, kapalıysa bugüne yazılır.
6. **Fatura.** Fatura numarası dışarıda kesilen e-faturanın numarasıdır; sistem numara üretmez. Tutar bağlı alacaklardan gelir. Bir alacak en fazla bir faturaya bağlanır.
7. **Hesap türü çevirme.** Faturalı alacak faturasıza çevrilince KDV kalkar, KDV'siz tutar aynı kalır. Faturasızdan faturalıya çevrilince müşterinin özel oranı, yoksa hizmetin katalog oranı uygulanır.
8. **Gider.** Kasadan çıkan tutarla (KDV dahil) girilir; içindeki KDV isteğe bağlı ayrı yazılır. Giderin müşteriye ya da hizmete bağlanması henüz yok.
9. **Yönetici** para kayıtlarını görür ama giremez; **satış** rolü para kayıtlarını hiç görmez.
10. **Tedarikçi.** Tedarikçiyle aylık iş tutarı sabittir; tutar değişince eski iş bitirilir, yenisi açılır. Hakediş ay başına bir kez üretilir, ayrıca elle de girilebilir. Ödeme tek bir hakedişe sayılır; hakedişi aşamaz. Ödeme sayılmış hakediş iptal edilemez.
11. **Maaş.** Maaş tarihli satırdır; değişince yeni tarihli satır eklenir. Faturalı ve faturasız kısım ayrı satırdır. Aylık maaş borcu ay başına bir kez üretilir; prim ve avans "ek ödeme" olarak elle girilir. Maaşları, maaş ödemelerini ve bunların defter satırını yalnızca ortaklar görür (`payroll.view`); kasa bakiyesi yine de herkes için doğru hesaplanır.
12. **Tekrarlayan gider.** Şablon gideri kendiliğinden girmez; gider sayfasında tek tıkla o aya yazılır. Aynı şablon aynı aya iki kez yazılamaz.

## 11. Aşama 4 uygulama notları: ay kapanışı (4 Aralık 2026)

Kuruldu: `partner_shares`, `period_closes`, `profit_distributions`, `profit_payouts`; fonksiyonlar `preview_period_close`, `close_period`, `reopen_period`, `set_partner_shares`.

Kararlar (ilki kullanıcının, diğerleri sorulmadan verildi):

1. **Kâr kasaya girene göre hesaplanır (kullanıcı kararı).** Müşterinin henüz ödemediği para kâra sayılmaz. Gelir = ay içinde kasaya giren tahsilat (KDV dahil; hangi ayın alacağına ait olduğuna bakılmaz, avans da girdiği ayda sayılır) + ay içindeki hizmet dışı gelir. Gider = ay içindeki giderler + ayın maaş borçları + ayın tedarikçi hakedişleri; maaş ve hakediş ödenmemiş olsa da ait olduğu ayda düşülür (bu kısım sorulmadan, temkinli taraf seçilerek kararlaştırıldı). Ayın alacak toplamı önizlemede yalnızca bilgi olarak gösterilir. Kapalı aydaki bir tahsilatın sonradan iptali, ters satırın yazıldığı ayın hesabına girer.
2. **Hesap türü ayrı.** Faturalı ve faturasız kâr ayrı hesaplanır, ayrı dağıtılır ve kendi türündeki kasadan ödenir.
3. **Kapanış deftere satır yazmaz.** Yalnızca sonucu ve payları kaydeder, ayı kilitler. Kâr payının ortağa ödenmesi ayrı bir kayıttır (`profit_payouts`) ve deftere o zaman düşer. Bu yüzden yeniden açmada geri alınacak defter satırı yoktur; ödenmiş kâr payı varsa ay açılmaz, önce ödeme iptal edilir.
4. **Kontroller.** Ay bitmiş olmalı; dönem alacakları, tedarikçi hakedişleri ve maaş borçları üretilmiş olmalı; ortak payları tanımlı olmalı. Fiyatı olmayan aktif hizmet kapanışı engellemez, uyarı olarak gösterilir.
5. **Kilit.** Kapalı ayın alacağı, maaş borcu ve hakedişi eklenemez, tutarı ya da türü değiştirilemez, iptal edilemez; vadesi ve açıklaması değişebilir. Kapalı aya tarihli gider, gelir, tahsilat ve ödeme de girilemez. Kapalı aydaki bir giderin sonradan iptali, ters satırın yazıldığı ayın hesabına girer.
6. **Ortak payları.** Pay yalnızca ortak olarak kayıtlı kişiye verilir, seçilen aydan itibaren geçerlidir ve toplamı tam 100 olmalıdır. Kapalı ay ve öncesi için değiştirilemez. Pay satırı silinmez: aynı ay için yüzdeler güncellenebilir, ortak çıkarmak için sonraki bir aydan itibaren yeni paylar tanımlanır. Kuruş farkı payı en büyük ortağa yazılır; payların toplamı kâra tam eşittir.
7. **Görünürlük.** Kapanışı, payları, kâr payı ödemelerini ve bunların defter satırını yalnızca ortaklar görür. Muhasebe ve yönetici yalnızca ayın kapalı olduğunu görür.
8. **Zarar.** Zarar ayında pay eksi yazılır; eksi pay ödenmez ve sonraki aya kendiliğinden devretmez.

## 12. Aşama 5 uygulama notları: operasyon (4 Aralık 2026)

Kuruldu: `tasks`, `task_assignees`, `task_comments`, `task_checklist_items`, `labels`, `task_labels`, `recurring_task_templates`, `recurring_task_template_assignees`, `reports`, `time_entries`; fonksiyon `generate_recurring_tasks`.

Kullanıcıya sorulmadan verilen kararlar:

1. **İzinler.** `tasks.view` bütün görevleri, raporları ve süreleri görür; `tasks.manage` hepsini yönetir. Başlangıçta ortak, yönetici ve operasyon rollerinde.
2. **Görevi kim görür.** İzinli kişi, görevi açan, görevli olan ve görevin bağlı olduğu hizmetin ekibindeki kişi. Bunlar görevin durumunu, kontrol listesini, görevlilerini ve etiketlerini de değiştirebilir. Yorum, görevi gören herkese açıktır ve sonradan değiştirilemez.
3. **Görev açma.** Hizmet ekibi kendi hizmetine, herkes hiçbir müşteriye bağlı olmayan kişisel görev açabilir. Görevi başka bir hizmete taşımak yönetme izni ya da yeni hizmetin ekibinde olmayı ister.
4. **Durumlar.** Yapılacak, sürüyor, kontrolde, bitti, iptal. Biten görev 14 gün sonra panodan düşer; görev silinmez, arşivlenir.
5. **Tekrarlayan görev.** Şablon ayda bir görev üretir (ayın 1–28. günü). Üretim düğmeyle yapılır, aynı ay için ikinci kez üretmez. Zamanlanmış otomatik üretim henüz yok.
6. **Rapor.** Bir hizmetin bir ay için tek rapor kaydı olur: bekliyor, hazırlanıyor, gönderildi. Hangi hizmetin rapor gerektirdiği sistemde işaretli değil; rapor kaydı elle açılır.
7. **Süre.** Kişi yalnızca kendi süresini yazar ve görür; `tasks.view` izni olan hepsini görür. Süre kaydı silinmez, kaldırılınca arşivlenir.
8. **Bildirim.** Bir kişiye görev verilince `notifications` tablosuna kayıt düşer; "Bildirimler" sayfasında görünür, menüde okunmamış sayısı çıkar.

## 13. Henüz yapılmayanlar

- Ay başında otomatik üretim (alacak, maaş, hakediş, tekrarlayan görev): yazıldı ve yerelde sınandı ama canlıya uygulanmadı; `supabase/taslak/` altında onay bekliyor.
- Bildirim e-postaları yazıldı ama kapalı: Resend anahtarı ve gönderen adresi Ayarlar > Bağlantılar sayfasından girilince çalışır (bkz. bölüm 20).
- Yapay zekâ ile taslak üretimi yazıldı ama kapalı: OpenRouter anahtarı aynı sayfadan girilince açılır (bkz. bölüm 22). Gerçek bir üretim henüz denenmedi.
- Günü gelen hatırlatma için e-posta ve bildirim satırı: zamanlanmış iş gerektirir; otomatik üretimle birlikte yapılacak.
- Arif ve Abdurrahman'ın gerçek e-postaları (Ekip sayfasındaki "E-postayı değiştir" ile girilir); sızdırılmış şifre koruması (Supabase panosundan açılır).
- Dalın `main` ile birleştirilmesi ve canlıya alma.

## 14. Veri aktarımı (4 Aralık 2026)

Eski sistemden (ayrı Supabase projesi, yalnızca okundu) bir kez aktarıldı: 20 müşteri ve yetkilileri, 15 hizmet türü, 29 müşteri hizmeti ve fiyatları, 20 hosting kaydı. Geçmiş para hareketleri, görevler ve teklifler aktarılmadı.

**Kullanıcı kararı (5 Aralık 2026):** eski sistemdeki para kayıtları (Ağustos–Eylül 2026 tahsilat, gider, maaş) aktarılmayacak. Yeni sistem 2027'de temiz başlar; eski kayıtlar eski sistemde kalır.

- Müşterisi olmayan 13 hosting kaydı için alan adını taşıyan müşteri açıldı (kullanıcı kararı). Hosting yıllık ve faturasız yazıldı (kullanıcı kararı); başlangıç tarihi yenileme ayına denk gelir.
- Hizmetin adı alan adıdır; türü (SEO, reklam) hizmet kataloğundan gelir ve adın yanında gösterilir.
- KDV oranları fiyat satırında korundu; Üsküdar Üniversitesi (%2) ve Rocs Homes (%0) için oran müşteri kartına da yazıldı.
- Eski sistemde "beklemede" olan ve bitiş tarihi olmayan tek hizmet (Protek Zaman reklam) 1 Aralık 2026'dan itibaren durdurulmuş yazıldı.
- "Tutarı her ay değişen" hizmet (Terra Medya komisyon) aylık sabit tutarla yazıldı; tutar alacak üzerinde elle düzeltilir.
- Eski sistemdeki ekip üyesi hizmetin sorumlusu ve ekibi olarak yazıldı.

## 15. Hizmetler ve Hosting sayfaları

- Menüde ayrı bir "Hizmetler" bölümü vardır: Tüm hizmetler, süren hizmeti olan her tür (SEO, reklam…) ve Hosting ayrı satırlardır. Satırlar veriden üretilir; elle tutulmaz.
- Hizmetler sayfası bütün müşterilerin hizmetlerini türe göre listeler; fiyatı yalnızca görme izni olan görür (veritabanı kuralı).
- Hosting sayfası kayıtları yenileme tarihine göre sıralar. "Yenilendi" tarihi bir yıl ileri alır; para kaydı açmaz. Hosting alacağı, öteki hizmetler gibi alacak üretimiyle (yıllık, başlangıç ayında) oluşur.

## 16. Eski sistemden alınan kurallar (5 Aralık 2026)

Eski Welistup sistemi gezilip yenisinde eksik kalanlar eklendi. İlk karar kullanıcının onayladığı listeden gelir; ayrıntılar sorulmadan kararlaştırıldı.

1. **Kasa hedefi.** Kasaya isteğe bağlı bir hedef tutar yazılır (`accounts.target_balance`); Kasa sayfasında hedef ve eksik görünür. Hedefi `accounts.manage` izni olan değiştirir.
2. **Kapanışta önce kasa.** Hesap türü başına: kasanın bu ayın kârından önceki durumu = ay sonu kasa toplamı − ödenmemiş borçlar (maaş, tedarikçi hakedişi, önceki ayların ödenmemiş kâr payı) − bu ayın kârı. Bu tutar hedefin altındaysa aradaki fark, kârı aşmamak üzere kasada bırakılır (`reserve`); kalan ortaklara bölünür (`distributable`). Zarar ayında kasada bir şey bırakılmaz, zarar önceki gibi eksi pay olarak yazılır. Hedefi olmayan türde hesap eskisiyle aynıdır. Kasada bırakılan tutar ayrı bir kayıt açmaz; kasada durur ve sonraki ayın hesabında kasanın parçasıdır.
3. **Ortağın alacağı.** Kapanış sayfası her ortak için ayın maaşını ve kâr payını yan yana gösterir. Yalnızca gösterimdir; maaş Maaşlar sayfasından, kâr payı kapanış sayfasından ödenir.
4. **Hizmette ödeme vadesi.** Hizmete ödeme vadesi (gün) ve alacağın dönem başında mı sonunda mı doğduğu yazılır. Üretilen alacağın vadesi = dönem başı (ya da sonu) + vade günü. Varsayılan: dönem başı, 0 gün (önceki davranış). Var olan alacakların vadesi değişmez.
5. **Gider kalemi.** Tekrarlayan gider şablonu “gider kalemi” oldu: aylık tekrar ya da ihtiyaca göre; etkin ya da pasif. İhtiyaca göre kalemde tutar ve tarih girilirken yazılır. Bir kalem bir aya bir kez yazılır; aynı ay ikinci ödeme normal gider olarak girilir.
6. **Yıllık tablolar.** Alacak, gider ve maaş için satırda kayıt, sütunda 12 ay olan tablolar (`/alacaklar/yillik`, `/giderler/yillik`, `/maaslar/yillik`). Hücre o ayın sayfasına götürür; kayıt girişi aylık sayfada yapılır. Gider tablosunda kaleme bağlı olmayan giderler kategorisiyle toplanır; etkin aylık kalemin girilmediği ay işaretlenir.
7. **Finans raporu** (`/finans`). Yılın ay ay kârlılığı ve nakit akışı. Kâr kapanışla aynı tanımdadır. Kârlılık tablosunu yalnızca faturasız kayıtları ve maaşları gören (ortak) görür; nakit akışında herkes görebildiği kayıtların toplamını görür.
8. **Aylık özet görünümleri.** `ledger_monthly_totals` ve `expense_monthly_totals`; okuyanın yetkisiyle çalışır.
9. **Diğer.** Panoda bu ayın para kutuları; kapanışta “ödemesi gelmeyen müşteri” ve “geçmiş aylardan kalan” kutuları; hostingde kalan gün; hizmette white-label işareti.

## 17. Mobitek karşılaştırmasından gelenler (5 Aralık 2026)

Kullanıcı 13 maddelik listeyi onayladı; ayrıntılar sorulmadan kararlaştırıldı.

1. **Hatırlatma** (`reminders`). Kişiye, belirli bir güne kurulur; müşteriye, hizmete ya da göreve bağlanabilir. Herkes kendine ya da bir başkasına kurabilir; yalnızca hatırlatılacak kişi ve kuran kişi görür. Günü gelen hatırlatma Bildirimler sayfasında ve menüdeki sayıda görünür; ayrı bildirim satırı yazılmaz. “Tamam”, “Yarına ertele”, “Kaldır”.
2. **Bahsetme.** Görev yorumunda `@Ad`, `@Soyad` ya da `@AdSoyad` yazılan etkin kişilere bildirim düşer (`notify_mentions`; yalnızca yorumu yazan çağırabilir, yorum başına en çok 20 kişi). Aynı adı taşıyan birden çok kişi varsa hepsine gider. Bahsedilen kişi görevi göremiyorsa bağlantı ona erişim vermez.
3. **Rapor günü.** Hizmette “aylık rapor gerekir” işareti ve rapor günü (1–28). Raporlar sayfasındaki takvim, işaretli ve o ay süren hizmetleri rapor gününe göre dizer; gönderilmemiş ve günü geçmiş olan “Gecikti” görünür. Gün yazılmamışsa ayın 1'i sayılır.
4. **Süre sayacı** (`task_timers`). Kişi başına aynı anda tek sayaç çalışır. Durdurunca süre dakikaya yukarı yuvarlanıp süre kaydına yazılır (en az 1 dakika, en çok 24 saat). Sayaç satırı silinmez; durma zamanı ve bağlı süre kaydı yazılır. Çalışan sayaç menüde görünür.
5. **Görüşme kaydı** (`client_interactions`). Toplantı, telefon, e-posta, diğer; tarih, kim görüştü, ne konuşuldu, sonraki adım. Müşteriyi gören herkes ekler; yazan kişi ya da müşteri yöneten kaldırır. Hatırlatma tarihi girilirse görüşen kişiye hatırlatma kurulur.
6. **Müşteri alanları.** Seviye (A, B, C) ve sektör (serbest metin). Temsilci için ayrı alan açılmadı; var olan “Sorumlu” kullanılır. Müşteri listesi seviye, sektör ve sorumluya göre süzülür.
7. **Kart doluluğu.** 12 bilgi üzerinden hesaplanır: unvan, vergi dairesi, vergi no, e-posta, telefon, adres, sorumlu, tür, seviye, sektör, en az bir yetkili, en az bir hizmet. Saklanmaz, gösterilirken hesaplanır.
8. **Excel'e aktarma.** Müşteri listesi, uygulanan süzgeçle birlikte, Excel'in açtığı CSV olarak iner (`/musteriler/disa-aktar`). Yalnızca kişinin görebildiği müşteriler yazılır; formül gibi başlayan hücreler düz metne çevrilir.
9. **Özet şeritleri.** Müşteriler, Görevler, Satış ve Hizmetler sayfalarının üstünde sayılar ve uyarılar.
10. **Hızlı oluşturma.** Menüde “+ Yeni”: görev, hatırlatma, müşteri, satış fırsatı, tahsilat, gider (izne göre). İlgili sayfadaki forma götürür.
11. **Hizmette çalışılan süre.** Hizmet sayfasında bu ay ve geçen ay kimin ne kadar çalıştığı; fiyatı gören için aylık hizmette saat başına tutar.
12. **Bildirim e-postası.** Görev verilince ve yorumda bahsedilince e-posta gider. Gönderim Resend üzerindendir ve `RESEND_API_KEY` ile `MAIL_FROM` tanımlı değilse hiçbir şey gönderilmez. Gönderim hatası işlemi bozmaz.
13. **Hız.** Görev, hizmet, müşteri ve lead sayfalarında ana kayıt ile parçaları tek seferde istenir; alacak, maaş ve hakediş listelerinde bakiye görünümü ana sorguyla birlikte gider.

## 18. Mobitek listesinin ikinci bölümü (5 Aralık 2026)

Kullanıcı altı maddeyi onayladı: satış hattı uyarıları, fatura kayıtları, şifre kasası, SEO takibi, site denetimi ve yapay zekâ içerik, müşteri portalı. Ayrıntılar sorulmadan kararlaştırıldı.

1. **Satış hattı uyarıları.** Süren aşamadaki lead 10 gündür dokunulmadıysa (son görüşme notu ya da kaydın son değişikliği) uyarı verir. Teklif gönderilip 7 gündür cevaplanmadıysa, taslakta 7 gündür bekliyorsa ya da geçerlilik süresi dolduysa uyarı verir. Eşikler `src/features/sales/queries.ts` içindedir. Saklanmaz, gösterilirken hesaplanır.
2. **Faturalar sayfası** (`/faturalar`). Ayın faturaları, bağlı alacakları ve toplamları; numara, tarih ve not düzeltilir; fatura iptal edilince alacakları serbest kalır (var olan kural). Altında faturası kesilmemiş faturalı alacaklar listelenir. Fatura yine Alacaklar sayfasında numara yazılarak açılır.
3. **Şifre kasası** (`client_credentials`). Şifre, uygulamada AES-256-GCM ile şifrelenip veritabanına öyle yazılır; anahtar (`CREDENTIALS_KEY`) yalnızca sunucudadır. Şifreli metin müşteriye bağlıdır. Şifreli sütun doğrudan okunamaz; yalnızca `reveal_credential` verir ve her bakışı `credential_access_logs` tablosuna yazar. İzinler: `credentials.view`, `credentials.manage` (ortak ve yönetici rolünde). **Anahtar kaybolursa şifreler açılamaz**; canlıda aynı anahtar kullanılmalıdır.
4. **SEO takibi** (`seo_keywords`, `seo_rankings`, `seo_backlinks`). Hizmet sayfasından açılır. Sıralar elle girilir ya da "kelime;sıra" listesi yapıştırılır; bir kelime için günde tek ölçüm, boş sıra "ilk 100'de yok". Hizmet ekibi ve müşteri yöneten yazar. Search Console ve otomatik sıra ölçümü yapılmadı: Google hesabı izni ya da ücretli bir servis gerektirir.
5. **Site denetimi** (`site_audits`). Verilen adresten başlayıp aynı sitenin en çok 15 sayfasını okur, 19 kurala bakar, 100 üzerinden puan verir. Sonuç bir kez yazılır, sonradan değişmez. Sunucu dışarıya istek attığı için yalnızca http/https, olağan kapı ve herkese açık IP kabul edilir; yönlendirmeler tek tek doğrulanır. Bilinen sınır: ad çözümleme ile istek arasında adresin değişmesi (DNS rebinding) ayrıca engellenmedi; özelliği yalnızca oturum açmış ekip kullanır.
6. **İçerik taslağı** (`content_drafts`). Elle ya da yapay zekâyla (Claude; model ayardan seçilir, bölüm 19) üretilir; taslak yayınlanmaz, editör düzeltir. Yapay zekâ için `ai.use` izni ve `ANTHROPIC_API_KEY` gerekir; kural veritabanında da denetlenir. Müşterinin adı, sektörü ve yazılan notlar Anthropic'e gönderilir. Verilmeyen müşteri bilgisi uydurulmaz, `[BİLGİ GEREKİYOR]` notu konur. Token sayısı taslakta saklanır.
7. **Müşteri portalı** — *giriş biçimi bölüm 19'da değişti; aşağıdaki bağlantı anlatımı geçersizdir, gösterilen veri aynıdır.* (`portal_links`, `portal_visits`; sayfa `/portal/<anahtar>`). Müşteri hesap açmaz; kendisine verilen bağlantıyla girer. Bağlantıdaki anahtar 256 bit rastgeledir, yalnızca SHA-256 özeti saklanır ve bir kez gösterilir. Süre varsayılan 90 gün (en çok 365), istenince kapatılır. Portal süren hizmetleri ve gönderilmiş raporları gösterir; bağlantıda işaretlenirse faturalı alacakların durumunu da gösterir. **Faturasız kayıtlar hiçbir durumda gösterilmez.** Veriyi `portal_view` verir; bu fonksiyonu yalnızca uygulama sunucusu çağırabilir (tarayıcıdan ve oturum açmış kullanıcıdan çağrılamaz). Müşteri Supabase kullanıcısı olmadığı için öteki tabloların kuralları portala açılmadı. Sayfa arama motorlarına kapalıdır ve dış bağlantılara adres bilgisi göndermez. İzin: `portal.manage`.

## 19. Hizmet sayfaları, portal hesabı, yapay zekâ modeli (5 Aralık 2026)

Kullanıcı üç düzeltme istedi: hizmet sayfaları işe yarar olsun ("SEO hizmetine girince saçma bir sayfa var"), portala kullanıcı adı ve şifreyle girilsin (kayıt yok, hesabı kendisi açar), yapay zekâ modeli ayarlardan seçilsin.

1. **Hizmetin çalışma sayfası.** Hizmet sayfası artık sekmelidir; bütün sekmelerde aynı başlık görünür (`ServiceHeader`).
   - *Özet:* açık görevler ve hızlı görev ekleme, son raporlar, çalışılan süre, ekip; SEO hizmetinde sıra özeti ve son denetim puanı.
   - *Anahtar kelimeler, Backlinkler, Site denetimi:* yalnızca katalogda **SEO hizmeti** işaretli türlerde (`services.is_seo`; başlangıçta SEO, Backlink, İçerik). İşaret Ayarlar > Hizmet kataloğu'ndan değişir.
   - *İçerik:* hosting dışındaki bütün hizmetlerde; o hizmetin taslaklarını gösterir.
   - *Ücret ve ayarlar:* fiyat geçmişi, durdurma, hosting bilgisi, hizmet bilgisi (eski sayfanın içeriği).
   Site denetimi ve içerik müşteri sayfasından da açılır; denetimler müşteriye aittir, iki yerde aynı liste görünür.
2. **Hizmetler listesi.** Her satırda açık görev (gecikmiş olanla) ve bu ayın raporu görünür. Seçilen türün hizmetleri SEO ise liste kelime sayısı, ilk 3 / ilk 10, ortalama sıra, son ölçüm ve son denetim puanıyla gösterilir; 35 gündür sıra girilmeyen hizmet uyarı sayılır.
3. **Portal hesabı** (`portal_accounts`). Müşteri `/portal/giris` adresinden kullanıcı adı ve şifreyle girer. Hesabı `portal.manage` izni olan açar; dışarıdan kayıt ve "şifremi unuttum" yoktur, şifreyi ekip yeniler.
   - Şifre saklanmaz; uygulamada scrypt ile özetlenir, özet sütunu okunamaz ve işlem kaydına yazılmaz. En az 10 karakter.
   - Giriş yalnızca sunucudan çağrılan iki fonksiyonla yapılır (`portal_login_lookup`, `portal_login_finish`). Art arda 5 hatalı denemede hesap 15 dakika kilitlenir; şifre yenilenince kilit kalkar. Hata iletisi kullanıcı adının var olup olmadığını söylemez.
   - Oturum 7 gündür; anahtarı yalnızca tarayıcı çerezindedir (httpOnly, `/portal` yolu), veritabanında özeti durur (`portal_links.account_id` dolu satır). Hesap kapatılınca ya da şifre yenilenince açık oturumlar geçersiz olur.
   - Para bilgisini görme hesaba bağlıdır ve anında geçerlidir. Faturasız kayıtlar yine hiçbir durumda gösterilmez.
   - Adresteki anahtarla açılan eski bağlantılar kaldırıldı: hesaba bağlı olmayan satır açılmaz, eski adres giriş sayfasına yönlenir. Ekip `portal_links` tablosuna artık yazamaz.
   - Bilinen sınır: deneme sınırı hesap başınadır, IP başına sınır yoktur; biri başkasının kullanıcı adını bilerek hesabı 15 dakikalığına kilitleyebilir.
4. **Yapay zekâ modeli.** Ayarlar > Yapay zekâ sayfasından seçilir (`app_settings.ai_model`; `settings.manage` izni). Seçenekler Claude Fable 5.2, Opus 5.5 (başlangıç), Sonnet 5.5, Haiku 5.5. Başka sağlayıcı eklenmedi. Her taslakta üretildiği model yazar.

## 20. Bağlantı anahtarları ayar ekranı (5 Aralık 2026)

Kullanıcı isteği: API anahtarları sunucu dosyasına değil, Ayarlar'daki bir ekrana girilsin.

1. **Ekran.** Ayarlar > Bağlantılar (`settings.manage` izni). Anthropic anahtarı, Resend anahtarı ve bildirim e-postalarının gönderen adresi buradan girilir. Anahtar kaydedildikten sonra gösterilmez; yalnızca son dört karakteri, kimin ne zaman değiştirdiği görünür. Değiştirilebilir ve kaldırılabilir.
2. **Saklama.** `integration_secrets` tablosu; hangi anahtarların olduğu sabittir (satırlar migration ile gelir, ekrandan satır eklenmez, silinmez). Anahtar uygulamada AES-256-GCM ile şifrelenir (şifre kasasıyla aynı `CREDENTIALS_KEY`; şifreli metin anahtarın adına bağlıdır). Şifreli metin sütununu hiçbir kullanıcı okuyamaz; yalnızca sunucu `integration_secret_cipher` işleviyle okur. İşlem kaydına anahtar da şifreli hâli de yazılmaz. Gönderen adresi gizli olmadığı için `app_settings.mail_from` içindedir.
3. **Öncelik.** Panelde girilen değer geçerlidir; girilmemişse sunucudaki ortam değişkenine (`ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `MAIL_FROM`) bakılır.
4. **Deneme.** Anthropic için ücretsiz bir model listesi isteği; Resend için deneyen kişinin kendi adresine bir e-posta.
5. **Denetim.** Yanlış alana yapıştırmayı önlemek için önek denetlenir (`sk-ant-`, `re_`).
6. **Bağımlılık ve sınır.** Ekran `CREDENTIALS_KEY` ve `SUPABASE_SECRET_KEY` olmadan anahtar saklayamaz. `CREDENTIALS_KEY` değişirse kayıtlı anahtarlar açılamaz ve yeniden girilmeleri gerekir. Supabase ve `CREDENTIALS_KEY` anahtarları bu ekrana taşınamaz; sunucu ayarında kalır.

## 21. Anthropic ve yapay zekâ ile üretim kaldırıldı (5 Aralık 2026)

Kullanıcı kararı: Anthropic kullanılmayacak. Bu, 18. bölümdeki yapay zekâ ile içerik taslağını, 19. bölümdeki model ayarını ve 20. bölümdeki Anthropic anahtarını geçersiz kılar.

1. **Kaldırılanlar.** Yapay zekâ ile taslak üretimi, Ayarlar > Yapay zekâ sayfası, Bağlantılar'daki Anthropic anahtarı ve denemesi, `@anthropic-ai/sdk` bağımlılığı, `ANTHROPIC_API_KEY` değişkeni.
2. **Kalanlar.** İçerik taslakları ekranı durur; taslak elle eklenir ve düzenlenir. Bağlantılar sayfasında Resend anahtarı ve gönderen adresi kalır.
3. **Veritabanında kullanılmadan duranlar** (hiçbir şey silinmediği için): `app_settings.ai_model`, `integration_secrets` tablosundaki `anthropic_api_key` satırı (boş), `ai.use` izni, `content_drafts` tablosundaki `model`, `input_tokens`, `output_tokens`, `instructions` sütunları. `ai.use` izni roller ekranında görünmeye devam eder ama hiçbir şeyi açmaz.

## 22. Yapay zekâ ile üretim OpenRouter üzerinden geri geldi (5 Aralık 2026)

Kullanıcı kararı: yapay zekâ ile içerik üretimi olacak; Claude API'si doğrudan kullanılmayacak, işlemler yalnızca OpenRouter üzerinden yapılacak. 21. bölümdeki "üretim kaldırıldı" kararının yerini alır; Anthropic SDK'sı ve Anthropic anahtarı kaldırılmış olarak kalır.

1. **Sağlayıcı.** OpenRouter'ın sohbet uç noktası (`/api/v1/chat/completions`) doğrudan `fetch` ile çağrılır; ek kitaplık yoktur. İstek başına en çok 16.000 çıktı tokeni, 270 saniye bekleme.
2. **Anahtar.** Ayarlar > Bağlantılar'da "OpenRouter anahtarı" (`integration_secrets.openrouter_api_key`, şifreli; önek `sk-or-`). "Anahtarı dene" düğmesi ücretsiz anahtar bilgisi isteği atar. Panelde yoksa `OPENROUTER_API_KEY` ortam değişkenine bakılır.
3. **Model.** Ayarlar > Yapay zekâ sayfası OpenRouter'ın o anki model listesini çeker (metin üreten modeller, fiyatlarıyla) ve seçileni `app_settings.ai_model` içine model adı olarak yazar. Liste alınamazsa ad elle yazılır. Başlangıç değeri `anthropic/claude-sonnet-5.5`; kullanıcı istediği sağlayıcının modelini seçebilir.
4. **Hatalar.** Geçersiz anahtar (401), yetersiz bakiye (402), bulunamayan model (400/404), yoğunluk (429) ve zaman aşımı ayrı ayrı, anlaşılır mesajla gösterilir.
5. **Değişmeyenler.** `ai.use` izni, taslağa model adı ve token sayılarının yazılması, yazım talimatı (verilmeyen müşteri bilgisi uydurulmaz, [BİLGİ GEREKİYOR] konur).
6. **Veritabanında kullanılmadan duran:** `integration_secrets` tablosundaki `anthropic_api_key` satırı.

## 23. Genel denetim (5 Aralık 2026)

Sistem baştan sona gözden geçirildi: 691 veritabanı testi, tip denetimi, lint ve üretim derlemesi temiz; 20 migration'ın hepsi canlı veritabanında; bütün sayfalar tarayıcıda açıldı.

- **Hata ve bulunamadı ekranları eklendi.** Beklenmeyen hatada Next'in çıplak sayfası yerine Türkçe bir ekran ve "Yeniden dene" düğmesi çıkar; hatanın ayrıntısı gösterilmez, yalnızca sunucu kaydıyla eşleşen hata kodu yazar (`error.tsx`, ortak parça `components/layout/error-view.tsx`). Olmayan ya da izin dışı kayıt açılınca menü yerinde kalır, "Sayfa bulunamadı" çıkar (`not-found.tsx`).
- Güvenlik denetçisinin uyarı verdiği 11 `security definer` fonksiyon bilerek açıktır: her biri gövdesinde izin denetler.
- Canlı veritabanında para tarafı boş: kasa hesabı, ortak payı, maaş tanımı, tedarikçi yok. Bunlar kullanıcı tarafından girilecek ilk kayıtlardır.

## 24. Google bağlantısı: Search Console ve Analytics (5 Aralık 2026)

Ajansın Google hesabı Ayarlar > Bağlantılar sayfasından bir kez bağlanır (OAuth); o hesabın eriştiği Search Console siteleri ve Analytics (GA4) mülkleri okunur. Kararlar sorulmadan verildi.

- **Tek hesap, hizmet hesabı değil.** Hizmet hesabında her müşterinin mülküne ayrı kullanıcı eklemek gerekirdi; ajans hesabı müşteri mülklerine zaten erişiyor.
- **Yalnızca okuma izni:** `webmasters.readonly`, `analytics.readonly` ve hesabın adresini göstermek için `userinfo.email`. İkisinden biri izin ekranında işaretlenmezse bağlantı kurulmaz.
- **Saklanan üç değer** `integration_secrets` tablosunda şifreli durur: `google_client_id`, `google_client_secret` (panelden girilir) ve `google_refresh_token` (bağlanınca Google verir, elle girilemez). Bağlanan hesabın adresi `app_settings.google_account`. Erişim anahtarı her istekte üretilir, saklanmaz.
- **Akış:** `/ayarlar/baglantilar/google` izin ekranına yönlendirir ve tek kullanımlık bir değeri çereze yazar; `/ayarlar/baglantilar/google/donus` bu değeri doğrular, kodu yenileme anahtarına çevirir. İkisi de `settings.manage` ister. `proxy.ts` içindeki Supabase kod aktarımı bu dönüş adresine dokunmaz.
- **Bağlantıyı kes** Google'daki izni de geri alır.
- Bağlanınca kartta hesabın eriştiği siteler ve mülkler listelenir. **Müşteri hizmetiyle eşleme ve verinin gösterimi henüz yok**; sıradaki iş.
- Google Cloud projesini, üç API'nin etkinleştirilmesini ve OAuth istemcisini kullanıcı kurar; adımlar kartın içinde yazar.

