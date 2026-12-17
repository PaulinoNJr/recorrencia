"use client";
import { useEffect, useState } from "react";
import { saoPauloToday } from "@/lib/delivery-date";

export function useToday() {
  const [today, setToday] = useState(saoPauloToday);
  useEffect(() => {
    const refresh = () => setToday(saoPauloToday());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  return today;
}
