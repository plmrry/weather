import { redirect } from "next/navigation";

export default function Version2Page() {
  redirect("/v2/station");
}
export type Version2Page = typeof Version2Page;
