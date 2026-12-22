export default function RadarLayout(props: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-black text-white">{props.children}</div>;
}
export type RadarLayout = typeof RadarLayout;
