import type { Metadata } from "next";
import { Monitor } from "@/components/monitor/Monitor";

export const metadata: Metadata = { title: "Monitor - classeq2 UI" };

export default function Page() {
  return <Monitor />;
}
