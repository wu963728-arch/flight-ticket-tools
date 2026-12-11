"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlightDialog, type FlightTarget } from "./flight-dialog";
import { PlanEditor, type PlanDraft } from "./plan-editor";

type AppContextValue = {
  toast: (text: string) => void;
  openFlights: (target: FlightTarget) => void;
  openPlanEditor: (draft?: PlanDraft) => void;
  /** Departure airport chosen on the budget page; new plans start from it. */
  origin: string;
  setOrigin: (code: string) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside <AppProvider>");
  return value;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);
  const [flightTarget, setFlightTarget] = useState<FlightTarget | null>(null);
  const [draft, setDraft] = useState<{ value: PlanDraft; id: number } | null>(null);
  const [origin, setOrigin] = useState("TPE");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage({ text, id: Date.now() });
    timer.current = setTimeout(() => setMessage(null), 4500);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      toast,
      openFlights: setFlightTarget,
      openPlanEditor: (value = {}) => setDraft({ value, id: Date.now() }),
      origin,
      setOrigin,
    }),
    [toast, origin],
  );

  // A click on a system notification asks an open tab to show the tracking page.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "OPEN_TRACKING") router.push("/tracking");
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return (
    <AppContext.Provider value={value}>
      {children}
      {flightTarget && (
        <FlightDialog
          target={flightTarget}
          onClose={() => setFlightTarget(null)}
          onUseOffer={(planDraft) => {
            setFlightTarget(null);
            setDraft({ value: planDraft, id: Date.now() });
          }}
        />
      )}
      {draft && <PlanEditor key={draft.id} draft={draft.value} onClose={() => setDraft(null)} />}
      {message && (
        <div
          key={message.id}
          role="status"
          className="fixed bottom-5 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 bg-ink px-6 py-3 text-white"
        >
          {message.text}
        </div>
      )}
    </AppContext.Provider>
  );
}
