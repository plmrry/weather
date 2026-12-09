import { redirect } from "next/navigation";

export default async function StationPage() {
  redirect("/v2/stations");
}
