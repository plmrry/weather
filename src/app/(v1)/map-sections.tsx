import { Map as MapIcon } from "lucide-react";
import React from "react";
import { MapCountries } from "#/app/(v1)/map-layers/map-countries";
import { MapRoads } from "#/app/(v1)/map-layers/map-roads";
import { MapStates } from "#/app/(v1)/map-layers/map-states";
import { NexradFrame } from "#/app/(v1)/nexrad-layer/nexrad-frame";
import { NexradTimestamp } from "#/app/(v1)/nexrad-layer/nexrad-timestamp";
import { getCoordinates } from "#/app/(v1)/sections/find-station/geocode";
import { MapSection } from "#/app/(v1)/sections/map-section";

const otherLocations = [
  "Anchorage, Alaska",
  "Austin, Texas",
  "Burlington, Vermont",
  "Manhattan, New York",
  "Spokane, Washington",
  "Tampa, Florida",
] as const;

export async function MapSections({
  params,
}: {
  params?: PageProps<"/latitude/[latitude]/longitude/[longitude]">["params"];
}): Promise<React.JSX.Element> {
  return (
    <>
      <MapSection
        icon={<MapIcon />}
        mapLayers={[
          <MapCountries key="countries" params={params} />,
          <MapStates key="states" params={params} />,
          <MapRoads key="roads" params={params} />,
        ]}
        radarFrames={[
          <NexradFrame key={0} offsetMinutes={0} params={params} />,
        ]}
        radarTimestamps={[
          <NexradTimestamp key={0} offsetMinutes={0} params={params} />,
        ]}
        title="NEXRAD Data"
      />
      <MapSection
        icon={<MapIcon />}
        mapLayers={[
          <MapCountries key="countries" params={params} />,
          <MapStates key="states" params={params} />,
          <MapRoads key="roads" params={params} />,
        ]}
        radarFrames={[
          <NexradFrame key={0} offsetMinutes={0} params={params} />,
          <NexradFrame key={15} offsetMinutes={15} params={params} />,
          <NexradFrame key={30} offsetMinutes={30} params={params} />,
          <NexradFrame key={45} offsetMinutes={45} params={params} />,
          <NexradFrame key={60} offsetMinutes={60} params={params} />,
          <NexradFrame key={75} offsetMinutes={75} params={params} />,
        ]}
        radarTimestamps={[
          <NexradTimestamp key={0} offsetMinutes={0} params={params} />,
          <NexradTimestamp key={15} offsetMinutes={15} params={params} />,
          <NexradTimestamp key={30} offsetMinutes={30} params={params} />,
          <NexradTimestamp key={45} offsetMinutes={45} params={params} />,
          <NexradTimestamp key={60} offsetMinutes={60} params={params} />,
          <NexradTimestamp key={75} offsetMinutes={75} params={params} />,
        ]}
        title="NEXRAD Data Animated"
      />
      <h1 className="w-full text-center text-2xl font-bold">Other Locations</h1>
      {otherLocations.map((location) => {
        const params = getCoordinates(location);
        return (
          <MapSection
            icon={<MapIcon />}
            key={location}
            mapLayers={[
              <MapCountries key="countries" params={params} />,
              <MapStates key="states" params={params} />,
              <MapRoads key="roads" params={params} />,
            ]}
            radarFrames={[
              <NexradFrame key={0} offsetMinutes={0} params={params} />,
            ]}
            radarTimestamps={[
              <NexradTimestamp key={0} offsetMinutes={0} params={params} />,
            ]}
            title={location}
          />
        );
      })}
    </>
  );
}
