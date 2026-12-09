import { redirect } from "next/navigation";

export default function Version2Page() {
  redirect("/v2/stations");
}
export type Version2Page = typeof Version2Page;
