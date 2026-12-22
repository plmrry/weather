import type React from "react";

// The <geolocation> element is newer than TypeScript's DOM types.
declare global {
  interface HTMLGeolocationElement extends HTMLElement {
    readonly error: GeolocationPositionError | null;
    readonly position: GeolocationPosition | null;
  }
}

declare module "react" {
  // oxlint-disable-next-line typescript/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      geolocation: {
        accuracymode?: "approximate" | "precise";
        // React only writes attributes it doesn't know when they are strings.
        autolocate?: "";
        watch?: "";
      } & React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLGeolocationElement>,
        HTMLGeolocationElement
      >;
    }
  }
}
