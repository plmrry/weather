"use client";
import React from "react";
import { formatTime } from "./[stationCode]/time";

const subscribe = () => () => {};

/** The server doesn't know the reader's time zone, so the browser fills it in. */
export function LocalTime(props: { timestamp: number }) {
  const text = React.useSyncExternalStore(
    subscribe,
    () => formatTime(props.timestamp),
    () => null,
  );
  return <time dateTime={new Date(props.timestamp).toISOString()}>{text}</time>;
}
export type LocalTime = typeof LocalTime;
