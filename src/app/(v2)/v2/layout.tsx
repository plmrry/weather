export default function Version2Layout(props: { children: React.ReactNode }) {
  return (
    <main className="grid w-dvw justify-center gap-y-6">
      <header className="flex flex-col items-center justify-center gap-3 text-center mbs-10">
        <span aria-label="Coffee" className="text-9xl leading-none" role="img">
          ☕
        </span>
        <h1 className="font-pixel text-5xl leading-none text-balance text-primary">
          Weather Café
        </h1>
      </header>
      {props.children}
    </main>
  );
}
