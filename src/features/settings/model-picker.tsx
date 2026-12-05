"use client";

import { useState } from "react";

type Model = { id: string; name: string; inputPrice: number; outputPrice: number };

// Kaba tahmin için varsayımlar: Türkçe bir kelime ortalama 3 token tutar; her istekte yazım talimatı ve
// kısa notlar için yaklaşık 1.000 token girdi gider.
const TOKENS_PER_WORD = 3;
const INPUT_TOKENS = 1000;

const inputClass =
  "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900";

function dollars(value: number) {
  const digits = value > 0 && value < 0.1 ? 4 : 2;
  return `${value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: digits })} $`;
}

// Listede: "2,00 / 10,00 $" biçiminde, milyon token başına.
function listPrice(value: number) {
  return value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: value > 0 && value < 0.1 ? 3 : 2 });
}

function lira(value: number) {
  return `${value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
}

// Hesap alanlarında Enter formu göndermesin (modeli kaydetmesin).
function ignoreEnter(event: { key: string; preventDefault: () => void }) {
  if (event.key === "Enter") event.preventDefault();
}

function positive(text: string) {
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

// Model seçimi ve seçilen modelle bir yazının kabaca kaça geleceğini gösteren küçük hesap.
// Seçim formun "model" alanıdır; hesap yalnızca bilgi içindir, kaydedilmez.
export function ModelPicker({ models, current }: { models: Model[]; current: string }) {
  const [selected, setSelected] = useState(current);
  const [words, setWords] = useState("1000");
  const [count, setCount] = useState("20");
  const [rate, setRate] = useState("");
  const listed = models.some((m) => m.id === current);
  const model = models.find((m) => m.id === selected);

  const outputTokens = positive(words) * TOKENS_PER_WORD;
  const perPiece = model ? (INPUT_TOKENS * model.inputPrice + outputTokens * model.outputPrice) / 1_000_000 : 0;
  const monthly = perPiece * positive(count);
  const usdTry = positive(rate);
  const free = model ? model.inputPrice === 0 && model.outputPrice === 0 : false;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="model" className="text-sm font-medium text-slate-800">
          Model ({models.length} seçenek)
        </label>
        <select id="model" name="model" value={selected} onChange={(event) => setSelected(event.target.value)} className={`${inputClass} px-2`}>
          {listed ? null : <option value={current}>{current} · artık listede yok</option>}
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {m.inputPrice === 0 && m.outputPrice === 0 ? "ücretsiz" : `${listPrice(m.inputPrice)} / ${listPrice(m.outputPrice)} $`}
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-500">Fiyat 1 milyon giriş / çıkış token&apos;ı içindir. Seçtiğiniz modelin bir yazıda kaça geldiği aşağıda.</p>
      </div>

      <div className="rounded-md bg-slate-50 p-3">
        <h3 className="text-sm font-semibold text-slate-900">Bu model kaça gelir?</h3>
        {model ? (
          <>
            <p className="mt-1 text-xs text-slate-600">
              {model.name}: modele gönderdiğimiz metnin (girdi) milyon tokeni {dollars(model.inputPrice)}, modelin yazdığı metnin (çıktı) milyon
              tokeni {dollars(model.outputPrice)}. Token, modelin metni saydığı birimdir; Türkçe bir kelime yaklaşık {TOKENS_PER_WORD} token
              tutar. Asıl parayı çıktı, yani yazının uzunluğu belirler.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="calc-words" className="text-xs font-medium text-slate-700">
                  Yazı uzunluğu (kelime)
                </label>
                <input id="calc-words" inputMode="numeric" value={words} onChange={(event) => setWords(event.target.value)} onKeyDown={ignoreEnter} className={inputClass} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="calc-count" className="text-xs font-medium text-slate-700">
                  Ayda kaç yazı
                </label>
                <input id="calc-count" inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} onKeyDown={ignoreEnter} className={inputClass} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="calc-rate" className="text-xs font-medium text-slate-700">
                  Dolar kuru (isteğe bağlı)
                </label>
                <input
                  id="calc-rate"
                  inputMode="decimal"
                  value={rate}
                  onChange={(event) => setRate(event.target.value)} onKeyDown={ignoreEnter}
                  placeholder="TL karşılığı için kuru yazın"
                  className={inputClass}
                />
              </div>
            </div>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2" aria-live="polite">
              <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
                <dt className="text-xs text-slate-500">Bir yazı yaklaşık</dt>
                <dd className="text-lg font-semibold text-slate-900">
                  {free ? "Ücretsiz" : dollars(perPiece)}
                  {!free && usdTry ? <span className="ml-2 text-sm font-normal text-slate-600">≈ {lira(perPiece * usdTry)}</span> : null}
                </dd>
              </div>
              <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
                <dt className="text-xs text-slate-500">Ayda yaklaşık</dt>
                <dd className="text-lg font-semibold text-slate-900">
                  {free ? "Ücretsiz" : dollars(monthly)}
                  {!free && usdTry ? <span className="ml-2 text-sm font-normal text-slate-600">≈ {lira(monthly * usdTry)}</span> : null}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-slate-500">
              Kaba tahmindir: her istekte yaklaşık {INPUT_TOKENS.toLocaleString("tr-TR")} token girdi (yazım talimatı ve kısa notlar) varsayılır;
              uzun not yazarsanız girdi artar. Yanıtlamadan önce düşünen modellerde düşünme de çıktı sayılır ve tutar birkaç katına çıkabilir.
              Gerçek kullanım her taslağın altında token olarak yazar.
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs text-slate-600">Seçili model listede olmadığı için fiyatı bilinmiyor.</p>
        )}
      </div>
    </div>
  );
}
