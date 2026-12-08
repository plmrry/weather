import React from "react";
import { WeatherPage } from "#/app/(v1)/weather-page.tsx";

export default function Page({
  params,
}: PageProps<"/latitude/[latitude]/longitude/[longitude]">): React.JSX.Element {
  return <WeatherPage params={params} />;
}
