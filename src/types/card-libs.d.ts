declare module "qrcode" {
  export function toBuffer(
    text: string,
    options?: {
      type?: "png";
      margin?: number;
      width?: number;
      errorCorrectionLevel?: "L" | "M" | "Q" | "H";
      color?: { dark?: string; light?: string };
    },
  ): Promise<Buffer>;
}

declare module "opentype.js" {
  type Font = {
    getAdvanceWidth(text: string, fontSize: number): number;
    getPath(text: string, x: number, y: number, fontSize: number): { toPathData(decimals?: number): string };
  };
  const opentype: {
    parse(buffer: ArrayBuffer): Font;
  };
  export default opentype;
}
