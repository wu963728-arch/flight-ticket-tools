"use client";

import { useRef, useState, type FormEvent } from "react";
import { commonAirports } from "@/data/reference";
import type { Airport } from "@/lib/flights/types";
import { Modal } from "./ui";

export function AirportDialog({ onClose, onChoose }: { onClose: () => void; onChoose: (code: string) => void }) {
  const [status, setStatus] = useState("台灣、日本、韓國常用機場");
  const [results, setResults] = useState<Airport[] | null>(null);
  const generation = useRef(0);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = ++generation.current;
    const keyword = String(new FormData(event.currentTarget).get("keyword") ?? "").trim();
    if (keyword.length < 2) {
      setStatus("請輸入至少兩個英文字母。");
      return;
    }
    setStatus("正在搜尋機場…");
    try {
      const response = await fetch("/api/airports?keyword=" + encodeURIComponent(keyword), {
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("機場搜尋服務暫時無法使用。");
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "機場查詢失敗。");
      if (current !== generation.current) return;
      setResults(data.airports);
      setStatus(
        data.airports.length ? "選擇一個機場，帶入查價條件。" : "資料來源沒有符合機場，可改用英文名稱或機場代碼。",
      );
    } catch (error) {
      if (current === generation.current) setStatus((error as Error).message);
    }
  }

  return (
    <Modal title="選擇機場" onClose={onClose}>
      <form onSubmit={search} className="my-4 flex flex-col gap-3">
        <label className="field-label">
          機場代碼或英文城市名稱
          <input className="field" name="keyword" maxLength={40} placeholder="例如 LHR、London、Singapore" />
        </label>
        <div>
          <button className="btn-primary" type="submit">
            搜尋全球機場
          </button>
        </div>
      </form>
      <p role="status">{status}</p>
      <div>
        {results
          ? results.map((a) => (
              <button key={a.code} type="button" className="btn-secondary my-1 mr-2" onClick={() => onChoose(a.code)}>
                {a.code} · {a.name} · {a.city} {a.country}
              </button>
            ))
          : commonAirports.map(([country, airports]) => (
              <div key={country}>
                <h3 className="mt-3 mb-1 text-lg font-bold">{country}</h3>
                {airports.map(([code, name]) => (
                  <button key={code} type="button" className="btn-secondary my-1 mr-2" onClick={() => onChoose(code)}>
                    {name} {code}
                  </button>
                ))}
              </div>
            ))}
      </div>
    </Modal>
  );
}
