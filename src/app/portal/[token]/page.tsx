import { redirect } from "next/navigation";

// Portal eskiden adresteki anahtarla açılıyordu. Artık kullanıcı adı ve şifreyle girilir;
// eski bağlantılar giriş sayfasına düşer.
export default function OldPortalLinkPage() {
  redirect("/portal/giris");
}
