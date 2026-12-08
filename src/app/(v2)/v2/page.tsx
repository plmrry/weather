import React from "react";
import { NexradFileClient } from "./nexrad-client";

export default async function Version2() {
  return (
    <React.Suspense name="NexradList">
      <Nexrad />
    </React.Suspense>
  );
}

async function Nexrad() {
  return (
    <div>
      <h2>Nexrad File</h2>
      <React.Suspense name="NexradFile">
        <NexradFileClient />
      </React.Suspense>
    </div>
  );
}
