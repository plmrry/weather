import "geojson";

declare module "geojson" {
  export function parse<T>(
    data: T[],
    options?: {
      GeometryCollection?: string;
    },
  ): any;
}
