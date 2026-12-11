import React from "react";

export function TestComponent(props: {
  params?: Promise<{ fileKey?: string[]; stationCode?: string }>;
}) {
  const params = props.params ? React.use(props.params) : undefined;
  const fileKey = params?.fileKey?.join("/");
  const stationCode = params?.stationCode;

  return (
    <div>
      <div>Test Component</div>
      <p>File Key: {fileKey ?? "—"}</p>
      <p>Station Code: {stationCode ?? "—"}</p>
    </div>
  );
}

export type TestComponent = typeof TestComponent;
