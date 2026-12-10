import "d3-format";

declare module "d3-format" {
  export interface FormatOptions {
    prefix?: string;
    suffix?: string;
  }

  export interface FormatLocaleObject {
    format(
      specifier: string,
      options?: FormatOptions,
    ): (n?: { valueOf(): number } | number) => string;
  }

  export function format(
    specifier: string,
    options?: FormatOptions,
  ): (n?: { valueOf(): number } | number) => string;
}

declare module "d3" {
  export function format(
    specifier: string,
    options?: import("d3-format").FormatOptions,
  ): (n?: { valueOf(): number } | number) => string;
}
