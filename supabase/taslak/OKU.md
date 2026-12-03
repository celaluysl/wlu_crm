# Taslak: uygulanmamış veritabanı değişiklikleri

Buradaki dosyalar **hiçbir veritabanına uygulanmadı** ve test betiği bunları çalıştırmaz.

## aylik_otomatik_uretim.sql

Alacak, tedarikçi hakedişi, maaş borcu ve tekrarlayan görevleri her ayın 1'inde kendiliğinden üretir.
Yerelde testten geçti (otomatik_uretim_test.sql), ama canlıya uygulanmadı; çünkü iki şeyi değiştiriyor
ve ikisi de açık onay ister:

1. `private.has_permission`: oturumsuz ve veritabanı sahibi olarak bağlanan iş her izne sahip sayılır.
2. Sistem, kimse düğmeye basmadan borç ve alacak kaydı açmaya başlar.

Uygulamak için: dosyayı `supabase/migrations/` altına, testi `supabase/tests/` altına taşı,
`sh supabase/tests/calistir.sh` ile sına, sonra canlıya uygula.
